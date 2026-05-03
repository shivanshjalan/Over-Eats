export const config = {
  port: Number(process.env.PORT || 4173),
  reviewTtlMs: Number(process.env.REVIEW_TTL_MS || 15 * 60 * 1000),
  agentTickMs: Number(process.env.AGENT_TICK_MS || 2500),
  vibeBatchSize: Number(process.env.VIBE_BATCH_SIZE || 100),
  redisUrl: process.env.REDIS_URL || "",
  posApiUrl: process.env.POS_API_URL || "mock://stadium-pos",
  pushApiUrl: process.env.PUSH_API_URL || "mock://push-notifications"
};
