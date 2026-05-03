const notes = [
  "crispy and quick",
  "counter line moving",
  "sauce was cold",
  "great value",
  "pickup got delayed",
  "fresh batch landed",
  "portion felt fair",
  "too salty today"
];

export function generateReview(vendors) {
  const vendor = vendors[Math.floor(Math.random() * vendors.length)];
  const wobble = Math.random();
  const rating = wobble < 0.12
    ? 2 + Math.random() * 0.8
    : wobble < 0.28
      ? 2.8 + Math.random() * 0.7
      : 3.6 + Math.random() * 1.3;
  return {
    id: `REV-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    vendorId: vendor.id,
    rating: Number(Math.min(5, rating).toFixed(1)),
    freshness: Number((2.3 + Math.random() * 2.7).toFixed(1)),
    waitMinutes: 4 + Math.floor(Math.random() * 18),
    text: notes[Math.floor(Math.random() * notes.length)],
    createdAt: Date.now()
  };
}
