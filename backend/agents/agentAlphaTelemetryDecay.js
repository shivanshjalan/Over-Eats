export class AgentAlphaTelemetryDecay {
  constructor({ store, bus }) {
    this.store = store;
    this.bus = bus;
    this.name = "Agent-Alpha";
  }

  async tick() {
    const purged = await this.store.purgeExpired(Date.now());
    if (purged > 0) {
      this.bus.emit("agent:event", {
        agent: this.name,
        type: "reviews_purged",
        message: `Purged ${purged} expired review${purged === 1 ? "" : "s"} beyond the 15-minute TTL.`
      });
    }
  }
}
