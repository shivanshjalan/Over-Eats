import { MemoryReviewStore } from "./memoryReviewStore.js";
import { RedisReviewStore } from "./redisReviewStore.js";

export async function createReviewStore(config) {
  if (!config.redisUrl) {
    return {
      store: new MemoryReviewStore({ ttlMs: config.reviewTtlMs }),
      mode: "memory"
    };
  }

  const store = new RedisReviewStore({
    ttlMs: config.reviewTtlMs,
    redisUrl: config.redisUrl
  });

  try {
    await store.command(["PING"]);
    return { store, mode: "redis" };
  } catch (error) {
    console.warn(`Redis unavailable, falling back to memory store: ${error.message}`);
    return {
      store: new MemoryReviewStore({ ttlMs: config.reviewTtlMs }),
      mode: "memory-fallback"
    };
  }
}
