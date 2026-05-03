export class AgentBetaThresholdGuardian {
  constructor({ orderSkill, notificationSkill, bus }) {
    this.orderSkill = orderSkill;
    this.notificationSkill = notificationSkill;
    this.bus = bus;
    this.name = "Agent-Beta";
    this.lastStatus = new Map();
  }

  async inspect(vendorStates) {
    for (const vendor of vendorStates) {
      const previous = this.lastStatus.get(vendor.id);
      if (vendor.liveRating < 3 && previous !== vendor.status) {
        this.bus.emit("agent:event", {
          agent: this.name,
          type: "warning",
          vendorId: vendor.id,
          message: `${vendor.name} entered ${vendor.status}: live rating ${vendor.liveRating}.`
        });
      }

      if (vendor.liveRating < 2.5 && vendor.orderAcceptance !== false) {
        await this.orderSkill.setOrderAcceptance(vendor.id, false);
        vendor.orderAcceptance = false;
        await this.notificationSkill.locationProximityAlert({
          zone: vendor.zone,
          vendorId: vendor.id
        });
        this.bus.emit("agent:event", {
          agent: this.name,
          type: "orders_paused",
          vendorId: vendor.id,
          message: `${vendor.name} order_acceptance toggled false.`
        });
      }

      if (vendor.liveRating >= 3 && vendor.orderAcceptance === false) {
        await this.orderSkill.setOrderAcceptance(vendor.id, true);
        vendor.orderAcceptance = true;
        this.bus.emit("agent:event", {
          agent: this.name,
          type: "orders_resumed",
          vendorId: vendor.id,
          message: `${vendor.name} recovered; order_acceptance restored.`
        });
      }

      this.lastStatus.set(vendor.id, vendor.status);
    }
  }
}
