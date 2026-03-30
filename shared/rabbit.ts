import amqp, { Channel } from "amqplib";

// Nome da fila compartilhado entre API (producer) e worker (consumer).
export const QUEUE = "sms_queue";

// Canal singleton reutilizado pelos módulos.
let channel: Channel;

export async function connectRabbit(): Promise<void> {
  // Conecta no RabbitMQ local e garante que a fila exista antes de usar.
  const connection = await amqp.connect("amqp://localhost");
  channel = await connection.createChannel();

  await channel.assertQueue(QUEUE, {
    durable: true,
  });
}

export function getChannel(): Channel {
  // Evita uso do canal antes da inicialização.
  if (!channel) {
    throw new Error("RabbitMQ não conectado");
  }
  return channel;
}