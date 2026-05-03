export class OrderManagementSkill {
  constructor({ posApiUrl }) {
    this.posApiUrl = posApiUrl;
    this.acceptance = new Map();
    this.orders = new Map();
  }

  async setOrderAcceptance(vendorId, enabled) {
    this.acceptance.set(vendorId, enabled);
    return {
      vendorId,
      order_acceptance: enabled,
      source: this.posApiUrl.startsWith("mock://") ? "mock-pos" : this.posApiUrl
    };
  }

  async orderFood({ vendorId, itemName, seat }) {
    if (this.acceptance.get(vendorId) === false) {
      return { accepted: false, reason: "Orders paused by Threshold Guardian" };
    }
    const order = {
      id: `ORD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      vendorId,
      itemName,
      seat,
      status: "accepted",
      etaMinutes: 6 + Math.floor(Math.random() * 9)
    };
    this.orders.set(order.id, order);
    return { accepted: true, order };
  }

  async trackWaitTime(vendorId, vendorState) {
    return {
      vendorId,
      wait_minutes: vendorState?.waitTime ?? 8
    };
  }
}
