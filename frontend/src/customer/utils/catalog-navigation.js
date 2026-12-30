// Match both Vietnamese category names and URL slugs (e.g. Vợt Pickle-ball).
function normalizeCategory(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
}

export function findCatalogCategory(categories, keywords) {
  const candidates = categories.filter((category) => category.id);
  const normalizedKeywords = keywords.map(normalizeCategory).filter(Boolean);
  for (const keyword of normalizedKeywords) {
    const exact = candidates.find((category) =>
      [category.name, category.slug].some((value) => normalizeCategory(value) === keyword)
    );
    if (exact) return exact;
  }
  for (const keyword of normalizedKeywords) {
    const partial = candidates.find((category) =>
      [category.name, category.slug].some((value) => normalizeCategory(value).includes(keyword))
    );
    if (partial) return partial;
  }
  return null;
}

export function buildCatalogPath(categories, keywords = []) {
  const category = findCatalogCategory(categories, keywords);
  const params = new URLSearchParams();
  if (category) {
    params.set("categoryId", category.id);
  } else {
    // Categories may still be loading on the storefront. Preserve the category
    // intent and all aliases so the catalog can resolve the real ID later.
    for (const keyword of keywords) {
      if (String(keyword || "").trim()) params.append("category", keyword);
    }
  }
  const query = params.toString();
  return query ? "/products?" + query : "/products";
}

// Resolve category-only navigation without silently switching to text search.
export function resolveCatalogCategory(categories, keywords, status) {
  if (!keywords.length) return { state: "none", category: null };
  if (status === "loading") return { state: "loading", category: null };
  if (status === "error") return { state: "error", category: null };
  const category = findCatalogCategory(categories, keywords);
  return { state: category ? "resolved" : "not-found", category };
}
