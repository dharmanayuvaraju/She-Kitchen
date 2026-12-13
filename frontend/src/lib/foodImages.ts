const FALLBACK_BY_CUISINE: Record<string, string> = {
  "south indian": "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
  "north indian": "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
  biryani: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
  thali: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
  snacks: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
  sweets: "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80",
  breakfast: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
  curry: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
};

const DEFAULT_FOOD = "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80";

export function getFoodFallback(cuisinesOrCategory?: string[] | string): string {
  if (!cuisinesOrCategory) return DEFAULT_FOOD;
  const list = Array.isArray(cuisinesOrCategory) ? cuisinesOrCategory : [cuisinesOrCategory];
  for (const item of list) {
    const key = item.toLowerCase().trim();
    if (FALLBACK_BY_CUISINE[key]) return FALLBACK_BY_CUISINE[key];
  }
  return DEFAULT_FOOD;
}
