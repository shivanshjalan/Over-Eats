export class MemoryReviewStore {
  constructor({ ttlMs }) {
    this.ttlMs = ttlMs;
    this.reviews = [];
  }

  async add(review) {
    this.reviews.push(review);
    await this.purgeExpired(Date.now());
    return review;
  }

  async listLive(now = Date.now()) {
    await this.purgeExpired(now);
    return [...this.reviews];
  }

  async purgeExpired(now = Date.now()) {
    const cutoff = now - this.ttlMs;
    const before = this.reviews.length;
    this.reviews = this.reviews.filter((review) => review.createdAt >= cutoff);
    return before - this.reviews.length;
  }
}
