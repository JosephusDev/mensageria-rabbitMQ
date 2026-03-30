import Fastify from "fastify";
import { serializerCompiler, validatorCompiler, ZodTypeProvider } from "fastify-type-provider-zod";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { SmsMessage } from "../shared/types"
import { connectRabbit, getChannel, QUEUE } from "../shared/rabbit"

// API HTTP responsável por receber requisições de envio de SMS.
const app = Fastify({ logger: true });
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

const sendSmsBodySchema = z.object({
  phone: z.string("Telefone é obrigatório").min(1),
  message: z.string("Mensagem é obrigatória").min(1),
});

app.withTypeProvider<ZodTypeProvider>().post("/send-sms", {
  schema: {
    body: sendSmsBodySchema,
  },
}, async (req) => {
  const { phone, message } = req.body;

  // Mensagem padronizada que será enfileirada para processamento assíncrono.
  const sms: SmsMessage = {
    id: uuidv4(),
    phone,
    message,
    createdAt: new Date().toISOString(),
  };

  const channel = getChannel();

  // Publica no RabbitMQ com persistência para reduzir perda em restart do broker.
  channel.sendToQueue(
    QUEUE,
    Buffer.from(JSON.stringify(sms)),
    { persistent: true }
  );

  return {
    status: "queued",
    smsId: sms.id,
  };
});

async function start() {
  // Garante conexão com o broker antes de expor a API.
  await connectRabbit();

  app.listen({ port: 3000, host: "0.0.0.0" });

  console.log("API rodando em http://localhost:3000");
}

start();