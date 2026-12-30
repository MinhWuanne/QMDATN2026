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
  const search = keywords.find((keyword) => String(keyword || "").trim());
  const params = new URLSearchParams();
  if (category) params.set("categoryId", category.id);
  else if (search) params.set("search", search);
  const query = params.toString();
  return query ? "/products?" + query : "/products";
}
