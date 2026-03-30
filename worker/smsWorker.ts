import { connectRabbit, getChannel, QUEUE } from "../shared/rabbit";
import redis from "../shared/redis";
import { SmsMessage } from "../shared/types";
import { ConsumeMessage } from "amqplib";

// Processa uma mensagem da fila, aplicando idempotência e rate limit.
async function processMessage(msg: ConsumeMessage) {
  const data = JSON.parse(msg.content.toString()) as SmsMessage;

  const { id, phone, message } = data;

  // 🔒 idempotência
  const exists = await redis.get(`sms:${id}`);
  if (exists) {
    console.log("Duplicado ignorado:", id);
    return "ack";
  }

  // ⏱️ rate limit
  const rateKey = `rate:${phone}`;
  const lastSent = await redis.get(rateKey);

  if (lastSent) {
    console.log("Rate limit:", phone);
    return "retry";
  }

  // marca envio
  await redis.set(`sms:${id}`, "1", "EX", 60 * 60);
  await redis.set(rateKey, "1", "EX", 60);

  // simulação envio SMS
  console.log("📲 Enviando SMS...");
  console.log({ phone, message });

  await new Promise((r) => setTimeout(r, 1000 * 60));

  console.log("✅ SMS enviado:", id);

  return "ack";
}

async function startWorker() {
  // Abre canal com o RabbitMQ e começa a consumir a fila principal.
  await connectRabbit();
  const channel = getChannel();

  channel.consume(QUEUE, async (msg) => {
    if (!msg) return;

    try {
      const result = await processMessage(msg);

      // Confirma a mensagem quando processada com sucesso.
      if (result === "ack") {
        channel.ack(msg);
      } else {
        // Reenvia para fila em caso de bloqueio temporário (ex.: rate limit).
        channel.nack(msg, false, true);
      }
    } catch (err) {
      console.error("Erro:", err);
      // Em erro inesperado, volta para fila para nova tentativa.
      channel.nack(msg, false, true);
    }
  });

  console.log("Worker rodando...");
}

startWorker();