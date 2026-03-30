# mensageria

Projeto didático de arquitetura assíncrona para envio de SMS com:

- API HTTP (`Fastify`) como camada de entrada
- `RabbitMQ` como broker de mensagens
- Worker dedicado ao processamento
- `Redis` para idempotência e rate limit

---

## Visão geral da arquitetura

Fluxo ponta a ponta:

1. O cliente chama `POST /send-sms`.
2. A API valida payload e gera um `id` único para a mensagem.
3. A API publica o evento na fila `sms_queue` (RabbitMQ).
4. O worker consome a fila em background.
5. Antes de enviar, o worker verifica no Redis:
   - se já processou o `id` (idempotência)
   - se o telefone está dentro do limite de taxa (rate limit)
6. Se estiver tudo certo, simula o envio e confirma (`ack`) a mensagem.
7. Em bloqueio temporário (ex.: rate limit), a mensagem volta para fila (`nack` com requeue).

---

## Por que usar mensageria neste cenário

### Vantagens práticas

- **Desacoplamento:** a API não depende do tempo de envio do SMS para responder.
- **Escalabilidade:** é possível aumentar workers sem alterar o contrato da API.
- **Resiliência:** mensagens ficam persistidas na fila (`durable` + `persistent`).
- **Controle operacional:** retries e reprocessamento ficam centralizados no consumidor.
- **Proteção de negócio:** idempotência evita duplicidade e rate limit evita abuso/spam.

### Problemas que teríamos sem essa estratégia

Sem fila e sem processamento assíncrono:

- A API ficaria **lenta e bloqueante**, aguardando envio direto do SMS.
- Um pico de requisições causaria **timeouts** e degradação geral.
- Falhas temporárias do provedor poderiam gerar **perda de envio** sem retry confiável.
- Escalar exigiria replicar lógica de envio em vários pontos, aumentando complexidade.
- Sem idempotência e rate limit, haveria maior risco de **mensagens duplicadas** e **spam**.

Em resumo: mensageria transforma um fluxo frágil e síncrono em um fluxo mais previsível, escalável e seguro.

---

## Passo a passo técnico

### 1) Pré-requisitos

- [Bun](https://bun.com)
- [Docker](https://www.docker.com/)

### 2) Instalar dependências

```bash
bun install
```

### 3) Subir infraestrutura local

```bash
docker compose up -d
```

Serviços disponíveis:

- RabbitMQ AMQP: `localhost:5672`
- RabbitMQ UI: `http://localhost:15672`
- Redis: `localhost:6379`
- RedisInsight: `http://localhost:5540`

### 4) Iniciar a API

```bash
bun run dev:api
```

API em: `http://localhost:3000`

### 5) Iniciar o worker (novo terminal)

```bash
bun run dev:worker
```

### 6) Publicar uma mensagem de teste

```bash
curl -X POST http://localhost:3000/send-sms \
  -H "Content-Type: application/json" \
  -d '{"phone":"+5511999999999","message":"Teste de SMS"}'
```

Resposta esperada:

```json
{
  "status": "queued",
  "smsId": "..."
}
```

No terminal do worker, você deve ver logs de envio e confirmação.

### 7) Validar comportamento de proteção

- Reenviar rapidamente para o mesmo telefone para observar o `rate limit`.
- Reprocessar o mesmo `id` (quando aplicável em cenário real) para validar idempotência.

---

## Estrutura do projeto

- `api/server.ts`: recebe `POST /send-sms`, valida e publica na fila.
- `worker/smsWorker.ts`: consome mensagens, aplica idempotência/rate limit e processa.
- `shared/rabbit.ts`: conexão e canal compartilhado do RabbitMQ.
- `shared/redis.ts`: cliente Redis único.
- `shared/types.ts`: contrato `SmsMessage`.
- `docker-compose.yml`: stack local de RabbitMQ e Redis.

---

## Conceitos-chave (teoria)

- **Producer/Consumer:** API produz mensagens; worker consome.
- **Fila durável:** a fila sobrevive ao restart do broker.
- **Mensagem persistente:** reduz perda em reinícios/falhas do RabbitMQ.
- **ACK/NACK:** confirmação explícita de sucesso ou reprocessamento.
- **Idempotência:** mesma operação não gera efeito duplicado.
- **Rate limit:** limite temporal por chave de negócio (telefone).

Esses conceitos são base para sistemas distribuídos que priorizam disponibilidade, elasticidade e robustez operacional.
