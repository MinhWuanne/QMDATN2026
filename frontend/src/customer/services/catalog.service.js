const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(/\/+$/, "");

async function catalogRequest(path) {
  const response = await fetch(`${API_BASE_URL}/api/catalog${path}`, {
    method: "GET", credentials: "include", headers: { Accept: "application/json" },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    const error = new Error(result.message || "Không thể tải dữ liệu cửa hàng.");
    error.status = response.status; error.code = result.code; throw error;
  }
  return result;
}

export function getCustomerCatalogProducts({
  page = 1, limit = 12, sort = "newest", search, categoryId, brandId,
  minPrice, maxPrice, color, variant, inStock, featured,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit), sort });
  for (const [key, value] of Object.entries({ search, categoryId, brandId, minPrice, maxPrice, color, variant, inStock, featured })) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return catalogRequest(`/products?${params.toString()}`);
}
export function getCustomerCatalogProduct(identifier) {
  if (!identifier) throw new Error("Thiếu mã hoặc slug sản phẩm.");
  return catalogRequest(`/products/${encodeURIComponent(identifier)}`);
}
export function getCustomerCatalogCategories() { return catalogRequest("/categories"); }
export function getCustomerCatalogBrands() { return catalogRequest("/brands"); }
