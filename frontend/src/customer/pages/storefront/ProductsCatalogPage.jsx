import { useEffect, useMemo, useState } from "react";
import {
  getCustomerCatalogBrands,
  getCustomerCatalogCategories,
  getCustomerCatalogProducts,
} from "../../services/catalog.service.js";
import "./products-catalog.css";
import { findCatalogCategory } from "../../utils/catalog-navigation.js";

const money = (value) => new Intl.NumberFormat("vi-VN").format(Number(value || 0)) + " ₫";

function readFilters(search = window.location.search) {
  const params = new URLSearchParams(search);
  const requestedPage = Number(params.get("page") || 1);
  const allowedSorts = new Set(["newest", "oldest", "price_asc", "price_desc", "name_asc", "name_desc"]);
  const requestedSort = params.get("sort") || "newest";
  return {
    search: params.get("search") || "",
    categoryId: params.get("categoryId") || "",
    brandId: params.get("brandId") || "",
    minPrice: params.get("minPrice") || "",
    maxPrice: params.get("maxPrice") || "",
    color: params.get("color") || "",
    variant: params.get("variant") || "",
    inStock: params.get("inStock") === "true",
    sort: allowedSorts.has(requestedSort) ? requestedSort : "newest",
    page: Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
  };
}

export default function ProductsCatalogPage({ user, locationSearch = "", onNavigate, onRequireLogin, onOpenSupport }) {
  const [filters, setFilters] = useState(() => readFilters(locationSearch));
  const [draft, setDraft] = useState(() => readFilters(locationSearch));
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0, limit: 12 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const next = readFilters(locationSearch);

    queueMicrotask(() => {
      if (!active) return;
      setFilters(next);
      setDraft(next);
    });

    return () => {
      active = false;
    };
  }, [locationSearch]);

  useEffect(() => {
    let active = true;
    Promise.all([getCustomerCatalogCategories(), getCustomerCatalogBrands()])
      .then(([categoryResult, brandResult]) => {
        if (!active) return;
        setCategories(categoryResult.data || []);
        setBrands(brandResult.data || []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const categoryQuery = new URLSearchParams(locationSearch).get("category");
    if (!categoryQuery || !categories.length) return;

    const matched = findCatalogCategory(categories, [categoryQuery]);
    if (!matched) return;

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setFilters((current) => current.categoryId ? current : { ...current, categoryId: matched.id });
      setDraft((current) => current.categoryId ? current : { ...current, categoryId: matched.id });
    });

    return () => {
      active = false;
    };
  }, [locationSearch, categories]);

  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError("");
        return getCustomerCatalogProducts({
          page: filters.page, limit: 12, sort: filters.sort,
          search: filters.search, categoryId: filters.categoryId,
          brandId: filters.brandId, minPrice: filters.minPrice || undefined,
          maxPrice: filters.maxPrice || undefined,
          color: filters.color || undefined,
          variant: filters.variant || undefined,
          inStock: filters.inStock ? true : undefined,
        });
      })
      .then((result) => {
        if (!active || !result) return;
        setProducts(result.data || []);
        setPagination(result.pagination || { page: 1, total: 0, totalPages: 0, limit: 12 });
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Không thể tải danh sách sản phẩm.");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [filters]);

  function applyFilters(next = draft) {
    const normalized = { ...next, page: 1 };
    setDraft(normalized);
    setFilters(normalized);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(normalized)) {
      if (value !== "" && value !== false && value !== 1) params.set(key, String(value));
    }
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
  }

  function changePage(page) {
    const next = { ...filters, page };
    setFilters(next);
    setDraft(next);
    const params = new URLSearchParams(window.location.search);
    params.set("page", String(page));
    window.history.replaceState({}, "", window.location.pathname + "?" + params.toString());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetFilters() {
    const clean = { search: "", categoryId: "", brandId: "", minPrice: "", maxPrice: "", color: "", variant: "", inStock: false, sort: "newest", page: 1 };
    setDraft(clean);
    applyFilters(clean);
  }

  const activeCategory = useMemo(
    () => categories.find((item) => item.id === filters.categoryId),
    [categories, filters.categoryId]
  );

  return (
    <main className="premium-catalog">
      <header className="catalog-masthead">
        <button className="catalog-wordmark" onClick={() => onNavigate?.("/")}>LAN ANH <span>SPORTS</span></button>
        <nav aria-label="Điều hướng cửa hàng">
          <button onClick={() => onNavigate?.("/")}>Trang chủ</button>
          <button className="is-current" onClick={() => onNavigate?.("/products")}>Sản phẩm</button>
          <button onClick={() => onNavigate?.("/cart")}>Giỏ hàng</button>
          <button onClick={() => user ? onNavigate?.("/account") : onRequireLogin?.()}>Tài khoản</button>
        </nav>
      </header>

      <section className="catalog-hero">
        <div>
          <span className="catalog-kicker">BỘ SƯU TẬP HIỆU NĂNG / 2026</span>
          <h1>Tìm kiếm<br /><em>trận đấu tiếp theo.</em></h1>
          <p>Trang bị phù hợp. Tập trung vào cuộc chơi.</p>
        </div>
        <span className="catalog-hero-index">01 — COLLECTION</span>
      </section>

      <div className="catalog-breadcrumb">LAN ANH SPORTS <span>/</span> CỬA HÀNG <span>/</span> {activeCategory?.name || "TẤT CẢ SẢN PHẨM"}</div>

      <section className="catalog-layout">
        <aside className="catalog-filter-panel">
          <div className="catalog-filter-heading">
            <span>TÙY CHỈNH TÌM KIẾM</span>
            <button onClick={resetFilters}>Xóa tất cả</button>
          </div>

          <label className="catalog-field">
            <span>Tìm kiếm</span>
            <input value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") applyFilters(); }} placeholder="Tên, mã hoặc thương hiệu..." />
          </label>

          <div className="catalog-filter-group">
            <h3>Danh mục</h3>
            <button className={!draft.categoryId ? "selected" : ""} onClick={() => setDraft({ ...draft, categoryId: "" })}>Tất cả sản phẩm</button>
            {categories.map((item) => <button key={item.id} className={draft.categoryId === item.id ? "selected" : ""} onClick={() => setDraft({ ...draft, categoryId: item.id })}>{item.name}</button>)}
          </div>

          <label className="catalog-field">
            <span>Thương hiệu</span>
            <select value={draft.brandId} onChange={(event) => setDraft({ ...draft, brandId: event.target.value })}>
              <option value="">Tất cả thương hiệu</option>
              {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>

          <label className="catalog-field">
            <span>Màu sắc</span>
            <input value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })} placeholder="Nhập màu sắc..." />
          </label>

          <label className="catalog-field">
            <span>Kích cỡ / mã sản phẩm</span>
            <input value={draft.variant} onChange={(event) => setDraft({ ...draft, variant: event.target.value })} placeholder="Ví dụ: M, L, mã sản phẩm..." />
          </label>

          <div className="catalog-filter-group">
            <h3>Khoảng giá (VNĐ)</h3>
            <div className="catalog-price-fields">
              <input type="number" min="0" value={draft.minPrice} onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })} placeholder="Từ" />
              <input type="number" min="0" value={draft.maxPrice} onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })} placeholder="Đến" />
            </div>
          </div>

          <label className="catalog-stock-toggle">
            <input type="checkbox" checked={draft.inStock} onChange={(event) => setDraft({ ...draft, inStock: event.target.checked })} />
            <span>Chỉ hiển thị sản phẩm còn hàng</span>
          </label>

          <button className="catalog-apply-button" onClick={() => applyFilters()}>ÁP DỤNG BỘ LỌC <span>↗</span></button>
        </aside>

        <div className="catalog-results">
          <div className="catalog-results-top">
            <div>
              <span className="catalog-kicker">ĐƯỢC TUYỂN CHỌN CHO BẠN</span>
              <h2>{activeCategory?.name || "Tất cả sản phẩm"}</h2>
              <p>{pagination.total} sản phẩm được tìm thấy</p>
            </div>
            <label className="catalog-sort">
              <span>SẮP XẾP</span>
              <select value={filters.sort} onChange={(event) => applyFilters({ ...filters, sort: event.target.value })}>
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
                <option value="name_asc">Tên A – Z</option>
                <option value="name_desc">Tên Z – A</option>
              </select>
            </label>
          </div>

          {loading ? <div className="catalog-state">ĐANG TẢI SẢN PHẨM...</div> : error ? <div className="catalog-state is-error">{error}</div> : products.length ? (
            <div className="catalog-product-grid">
              {products.map((product) => {
                const image = product.images?.find((item) => item.isPrimary)?.imageUrl || product.images?.[0]?.imageUrl;
                const available = product.variants?.some((variant) => variant.inStock);
                return (
                  <article className="catalog-product-card" key={product.id}>
                    <button className="catalog-product-image" onClick={() => onNavigate?.("/products/" + encodeURIComponent(product.slug || product.id))}>
                      {image ? <img src={image} alt={product.name} loading="lazy" /> : <span>LAN ANH SPORTS</span>}
                      {product.isFeatured && <b>NỔI BẬT</b>}
                      {!available && <i>HẾT HÀNG</i>}
                    </button>
                    <div className="catalog-product-meta"><span>{product.brand?.name || product.category?.name || "SPORTS"}</span><span>{available ? "AVAILABLE" : "SOLD OUT"}</span></div>
                    <button className="catalog-product-name" onClick={() => onNavigate?.("/products/" + encodeURIComponent(product.slug || product.id))}>{product.name}</button>
                    <strong className="catalog-product-price">{money(product.price)}</strong>
                  </article>
                );
              })}
            </div>
          ) : <div className="catalog-empty"><span>KHÔNG TÌM THẤY SẢN PHẨM</span><h3>Chưa tìm thấy sản phẩm phù hợp.</h3><p>Hãy thay đổi từ khóa hoặc điều kiện lọc để tiếp tục khám phá.</p><button onClick={resetFilters}>XÓA BỘ LỌC</button></div>}

          {!loading && !error && pagination.totalPages > 1 && (
            <div className="catalog-pagination">
              <span>TRANG {pagination.page} / {pagination.totalPages}</span>
              <div>
                <button disabled={pagination.page <= 1} onClick={() => changePage(pagination.page - 1)}>← TRƯỚC</button>
                <button disabled={pagination.page >= pagination.totalPages} onClick={() => changePage(pagination.page + 1)}>TIẾP THEO →</button>
              </div>
            </div>
          )}
        </div>
      </section>
      <footer className="catalog-footer"><strong>LAN ANH SPORTS</strong><span>CHƠI THEO CÁCH CỦA BẠN.</span><button onClick={() => onOpenSupport?.()}>HỖ TRỢ KHÁCH HÀNG ↗</button></footer>
    </main>
  );
}
