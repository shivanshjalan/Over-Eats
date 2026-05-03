export class FigmaSkill {
  constructor() {
    this.designName = "Stadium_Map_v2";
  }

  async getHeatmap(vendorStates) {
    return {
      design: this.designName,
      legend: {
        green: "High Rating",
        amber: "Warning",
        red: "Below Threshold"
      },
      overlays: vendorStates.map((vendor) => ({
        vendorId: vendor.id,
        x: vendor.x,
        y: vendor.y,
        color: vendor.liveRating < 3 ? "red" : vendor.liveRating < 3.5 ? "amber" : "green",
        label: `${vendor.stand} ${vendor.liveRating.toFixed(1)}`
      }))
    };
  }
}
