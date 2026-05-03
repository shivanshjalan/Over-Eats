export function summarizeVendors(vendors, reviews, previousState = {}) {
  return vendors.map((vendor) => {
    const vendorReviews = reviews.filter((review) => review.vendorId === vendor.id);
    const weighted = vendorReviews.map((review) => {
      const ageMs = Date.now() - review.createdAt;
      const weight = Math.max(0.2, 1 - ageMs / (15 * 60 * 1000));
      return { ...review, weight };
    });
    const totalWeight = weighted.reduce((sum, review) => sum + review.weight, 0);
    const liveRating = totalWeight
      ? weighted.reduce((sum, review) => sum + review.rating * review.weight, 0) / totalWeight
      : 4.2;
    const waitTime = Math.round(
      weighted.length
        ? weighted.reduce((sum, review) => sum + review.waitMinutes, 0) / weighted.length
        : 8
    );
    const status = liveRating < 2.5 ? "BLOCKED" : liveRating < 3 ? "WARNING" : "HEALTHY";

    return {
      ...vendor,
      liveRating: Number(liveRating.toFixed(2)),
      reviewCount: vendorReviews.length,
      waitTime,
      status,
      orderAcceptance: status === "BLOCKED" ? false : previousState[vendor.id]?.orderAcceptance ?? true,
      vibe: previousState[vendor.id]?.vibe || "Fresh start | Wait time steady | Budget pick ready"
    };
  });
}
