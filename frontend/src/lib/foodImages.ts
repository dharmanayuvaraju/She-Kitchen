const GENERAL_INDIAN_FOOD = [
  "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1517244683847-7456b63c5969?auto=format&fit=crop&w=800&q=80",
];

const CUISINE_IMAGES: Record<string, string[]> = {
  "south indian": [
    "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
  ],
  "north indian": [
    "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
  ],
  biryani: [
    "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80",
  ],
  thali: [
    "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80",
  ],
  snacks: [
    "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
  ],
  sweets: [
    "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80",
  ],
  breakfast: [
    "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
  ],
  curry: [
    "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80",
  ],
};

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getFoodFallback(cuisinesOrCategory?: string[] | string): string {
  if (!cuisinesOrCategory) return GENERAL_INDIAN_FOOD[0];
  const list = Array.isArray(cuisinesOrCategory) ? cuisinesOrCategory : [cuisinesOrCategory];
  for (const item of list) {
    const imgs = CUISINE_IMAGES[item.toLowerCase().trim()];
    if (imgs && imgs.length > 0) return imgs[0];
  }
  return GENERAL_INDIAN_FOOD[0];
}

export function getKitchenCover(id: string, cuisines?: string[]): string {
  const h = hashString(id || "kitchen");
  if (cuisines && cuisines.length > 0) {
    for (const c of cuisines) {
      const imgs = CUISINE_IMAGES[c.toLowerCase().trim()];
      if (imgs && imgs.length > 0) return imgs[h % imgs.length];
    }
  }
  return GENERAL_INDIAN_FOOD[h % GENERAL_INDIAN_FOOD.length];
}

export function getDishImage(dishId: string, name: string, category?: string): string {
  const lower = `${name} ${category || ""}`.toLowerCase();
  if (lower.includes("dosa") || lower.includes("idli") || lower.includes("pongal")) {
    return CUISINE_IMAGES["south indian"][0];
  }
  if (lower.includes("biryani") || lower.includes("pulao")) {
    return CUISINE_IMAGES.biryani[0];
  }
  if (lower.includes("paneer") || lower.includes("butter") || lower.includes("dal")) {
    return CUISINE_IMAGES["north indian"][0];
  }
  if (lower.includes("halwa") || lower.includes("pak") || lower.includes("tukda") || lower.includes("poli")) {
    return CUISINE_IMAGES.sweets[0];
  }
  if (lower.includes("samosa") || lower.includes("dhokla") || lower.includes("kebab")) {
    return CUISINE_IMAGES.snacks[0];
  }
  if (lower.includes("thali")) {
    return CUISINE_IMAGES.thali[0];
  }
  if (lower.includes("curry") || lower.includes("roast") || lower.includes("moilee")) {
    return CUISINE_IMAGES.curry[0];
  }
  return GENERAL_INDIAN_FOOD[hashString(dishId || name) % GENERAL_INDIAN_FOOD.length];
}
