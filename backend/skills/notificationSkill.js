export class NotificationSkill {
  constructor({ pushApiUrl }) {
    this.pushApiUrl = pushApiUrl;
    this.notifications = [];
  }

  async push(type, payload) {
    const notification = {
      id: `PUSH-${Date.now()}-${this.notifications.length}`,
      type,
      payload,
      sentAt: new Date().toISOString(),
      channel: this.pushApiUrl.startsWith("mock://") ? "mock-mobile-push" : this.pushApiUrl
    };
    this.notifications.unshift(notification);
    this.notifications = this.notifications.slice(0, 20);
    return notification;
  }

  async orderReady(order) {
    return this.push("order_ready", {
      orderId: order.id,
      vendorId: order.vendorId,
      message: `Order ${order.id} is ready for pickup.`
    });
  }

  async locationProximityAlert({ zone, vendorId }) {
    return this.push("location_proximity_alert", {
      zone,
      vendorId,
      message: `You are near ${zone}. Check nearby live wait times before ordering.`
    });
  }
}
