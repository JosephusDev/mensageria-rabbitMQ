import Redis from "ioredis";

// Cliente Redis único para controle de idempotência e rate limit.
const redis = new Redis("redis://localhost:6379");

export default redis;