export class AgentGammaVibeSummarizer {
  constructor({ batchSize, bus }) {
    this.batchSize = batchSize;
    this.bus = bus;
    this.name = "Agent-Gamma";
    this.processed = new Map();
  }

  async summarize(vendorStates, reviews) {
    for (const vendor of vendorStates) {
      const vendorReviews = reviews.filter((review) => review.vendorId === vendor.id);
      const processed = this.processed.get(vendor.id) || 0;
      if (vendorReviews.length < processed + this.batchSize) continue;

      vendor.vibe = this.buildVibe(vendor, vendorReviews.slice(-this.batchSize));
      this.processed.set(vendor.id, vendorReviews.length);
      this.bus.emit("agent:event", {
        agent: this.name,
        type: "vibe_check",
        vendorId: vendor.id,
        message: `${vendor.name}: ${vendor.vibe}`
      });
    }
  }

  buildVibe(vendor, reviews) {
    const freshness = average(reviews.map((review) => review.freshness));
    const wait = average(reviews.map((review) => review.waitMinutes));
    const freshnessLabel = vendor.liveRating < 3 ? "Avoid" : freshness >= 4 ? "Fresh" : freshness >= 3 ? "Okay" : "Avoid";
    const waitLabel = wait <= 8 ? "Fast" : wait <= 14 ? "Moderate" : "Slow";
    return trimTo120(`${freshnessLabel} ${freshness.toFixed(1)}/5 | ${waitLabel} ${Math.round(wait)}m | ${vendor.budgetPick}`);
  }
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function trimTo120(value) {
  return value.length <= 120 ? value : `${value.slice(0, 117).trim()}...`;
}
