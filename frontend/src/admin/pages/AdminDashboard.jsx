
import { useEffect, useState } from "react";
import CatalogManagementPage from "./catalog/CatalogManagementPage.jsx";
import ProductManagementPage from "./catalog/ProductManagementPage.jsx";
import InventoryManagementPage from "./inventory/InventoryManagementPage.jsx";
import OrderManagementPage from "./orders/OrderManagementPage.jsx";
import VoucherManagementPage from "./vouchers/VoucherManagementPage.jsx";
import MemberManagementPage from "./members/MemberManagementPage.jsx";
import AdminChatPage from "./chat/AdminChatPage.jsx";
import { refreshAdminSession } from "../services/admin-auth.service.js";
import { adminChatService } from "../services/admin-chat.service.js";

const navigation = [
  {
    label: "TỔNG QUAN",
    items: [
      { title: "Tổng quan", path: "/admin", icon: "▦" },
    ],
  },
  {
    label: "QUẢN LÝ CỬA HÀNG",
    items: [
      { title: "Danh mục", path: "/admin/categories", icon: "▤" },
      { title: "Thương hiệu", path: "/admin/brands", icon: "◇" },
      { title: "Sản phẩm", path: "/admin/products", icon: "□" },
      { title: "Kho hàng", path: "/admin/inventory", icon: "▥" },
    ],
  },
  {
    label: "GIAO DỊCH",
    items: [
      { title: "Đơn hàng", path: "/admin/orders", icon: "▧" },
      { title: "Voucher", path: "/admin/vouchers", icon: "％" },
    ],
  },
  {
    label: "KHÁCH HÀNG",
    items: [
      { title: "Thành viên", path: "/admin/members", icon: "♙" },
    ],
  },
  {
    label: "HỖ TRỢ KHÁCH HÀNG",
    items: [
      {
        title: "Chat hỗ trợ",
        path: "/admin/chat",
        icon: "✉",
      },
    ],
  },
];

function getCurrentPath() {
  return window.location.pathname.replace(/\/+$/, "") || "/admin";
}

export default function AdminDashboard({
  user,
  accessToken,
  onSessionUpdate,
  onLogout,
  logoutLoading,
  error,
}) {
  const [currentPath, setCurrentPath] = useState(getCurrentPath());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState("");
  const [overviewReload, setOverviewReload] = useState(0);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);

  useEffect(() => {
    function handlePopState() {
      setCurrentPath(getCurrentPath());
      setSidebarOpen(false);
    }

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    if (currentPath !== "/admin") return;
    let cancelled = false;
    async function loadOverview() {
      await Promise.resolve();
      setOverviewLoading(true);
      setOverviewError("");
      async function request(token) {
        const response = await fetch("/api/admin/dashboard/overview", {
          credentials: "include",
          headers: { Authorization: "Bearer " + token },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(result.message || "Không tải được dữ liệu tổng quan.");
          error.status = response.status;
          throw error;
        }
        return result.data;
      }
      try {
        let data;
        try { data = await request(accessToken); }
        catch (error) {
          if (error.status !== 401) throw error;
          const refreshed = await refreshAdminSession();
          const token = refreshed && refreshed.tokens && refreshed.tokens.accessToken;
          if (!token || !refreshed.user || refreshed.user.role !== "ADMIN") throw new Error("Phiên quản trị đã hết hạn.", { cause: error });
          onSessionUpdate && onSessionUpdate({ user: refreshed.user, accessToken: token });
          data = await request(token);
        }
        if (!cancelled) setOverview(data);
      } catch (error) {
        if (!cancelled) setOverviewError(error.message || "Không thể tải thống kê.");
      } finally {
        if (!cancelled) setOverviewLoading(false);
      }
    }
    loadOverview();
    return () => { cancelled = true; };
  }, [currentPath, accessToken, onSessionUpdate, overviewReload]);

  // Refresh after navigation and every 15 seconds while the admin tab is visible.
  useEffect(() => {
    if (!accessToken) return;
    const controller = new AbortController();
    let timer;

    async function pollSupportUnreadCount() {
      if (controller.signal.aborted) return;
      try {
        if (document.visibilityState !== "hidden") {
          const result = await adminChatService.getUnreadCount(
            accessToken,
            (session) => {
              if (!controller.signal.aborted) onSessionUpdate?.(session);
            },
            controller.signal
          );
          const total = result?.data?.total;
          if (!controller.signal.aborted && Number.isSafeInteger(total) && total >= 0) {
            setSupportUnreadCount(total);
          }
        }
      } catch {
        // Keep the last known count on temporary network or database errors.
      } finally {
        if (!controller.signal.aborted) {
          timer = window.setTimeout(pollSupportUnreadCount, 15000);
        }
      }
    }

    void pollSupportUnreadCount();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [accessToken, currentPath, onSessionUpdate]);

  function navigate(path) {
    if (path === currentPath) {
      setSidebarOpen(false);
      return;
    }

    window.history.pushState({}, "", path);
    setCurrentPath(path);
    setSidebarOpen(false);
  }

  const currentItem = navigation
    .flatMap((group) => group.items)
    .find((item) => item.path === currentPath);

  return (
    <main className="admin-shell">
      {sidebarOpen && (
        <button
          className="admin-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-label="Đóng menu"
        />
      )}

      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <a
          href="/admin"
          className="admin-brand"
          onClick={(event) => {
            event.preventDefault();
            navigate("/admin");
          }}
        >
          <span className="admin-brand-mark">LA</span>
          <span>
            <strong>Lan Anh Sports</strong>
            <small>QUẢN TRỊ CỬA HÀNG THỂ THAO</small>
          </span>
        </a>

        <div className="admin-sidebar-body">
          {navigation.map((group) => (
            <section className="admin-nav-group" key={group.label}>
              <p className="admin-nav-label">{group.label}</p>

              {group.items.map((item) => (
                <button
                  key={item.path}
                  className={`admin-nav-item ${currentPath === item.path ? "active" : ""
                    }`}
                  disabled={item.disabled}
                  onClick={() => navigate(item.path)}
                  title={item.disabled ? "Chưa triển khai" : item.title}
                >
                  <span className="admin-nav-icon">{item.icon}</span>
                  <span>{item.title}</span>
                  {item.path === "/admin/chat" && supportUnreadCount > 0 && (
                    <span
                      className="admin-nav-unread"
                      aria-label={`${supportUnreadCount} thông báo hỗ trợ cần xem`}
                      title={`${supportUnreadCount} thông báo hỗ trợ cần xem`}
                    >
                      {supportUnreadCount > 99 ? "99+" : supportUnreadCount}
                    </span>
                  )}
                  {item.disabled && (
                    <span className="admin-nav-soon">Sắp có</span>
                  )}
                </button>
              ))}
            </section>
          ))}
        </div>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">
              {(user?.fullName || "A").charAt(0).toUpperCase()}
            </div>
            <div className="admin-profile-info">
              <strong>{user?.fullName || "Quản trị viên"}</strong>
              <small>Quản trị viên</small>
            </div>
          </div>

          <button
            className="admin-logout"
            onClick={onLogout}
            disabled={logoutLoading}
          >
            <span>↪</span>
            {logoutLoading ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-header">
          <div className="admin-header-left">
            <button
              className="admin-menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu"
            >
              ☰
            </button>

            <div>
              <span className="admin-breadcrumb">
                QUẢN TRỊ / Lan Anh Sports
              </span>
              <h1>{currentItem?.title || "Tổng quan"}</h1>
            </div>
          </div>

          <div className="admin-header-right">
            <span className="admin-online-dot" />
            <span>Hệ thống hoạt động</span>
          </div>
        </header>

        <div className="admin-page-content">
          {error && (
            <div className="admin-alert admin-alert-error" role="alert">
              {error}
            </div>
          )}

          {currentPath === "/admin" ? (
            <section className="admin-dashboard-overview">
              <div className="admin-dashboard-heading">
                <div><span className="admin-eyebrow">LAN ANH SPORTS / TỔNG QUAN KINH DOANH</span><h2>Tổng quan kinh doanh</h2><p>Số liệu cập nhật từ dữ liệu hệ thống.</p></div>
              <button className="admin-dashboard-refresh" type="button" onClick={() => setOverviewReload(value => value + 1)}>Cập nhật</button>
              </div>
              {overviewError && <div className="admin-alert admin-alert-error" role="alert">{overviewError}</div>}
              {overviewLoading && !overview && <div className="admin-dashboard-loading" role="status">Đang tải số liệu…</div>}
              {overview && <>
                <div className="admin-dashboard-kpis">
                  <article><span>DOANH THU ĐÃ GIAO</span><strong>{new Intl.NumberFormat("vi-VN").format(overview.revenue || 0)} ₫</strong><small>Đơn đã giao / hoàn tất</small></article>
                  <article><span>TỔNG ĐƠN HÀNG</span><strong>{overview.ordersCount || 0}</strong><small>Đơn hàng toàn hệ thống</small></article>
                  <article><span>KHÁCH HÀNG ĐANG HOẠT ĐỘNG</span><strong>{overview.customersCount || 0}</strong><small>Tài khoản đang hoạt động</small></article>
                  <article><span>SẢN PHẨM ĐANG KINH DOANH</span><strong>{overview.productsCount || 0}</strong><small>Sản phẩm kinh doanh</small></article>
                  <article className={(overview.lowStockCount || 0) ? "is-warning" : ""}><span>CẢNH BÁO TỒN KHO</span><strong>{overview.lowStockCount || 0}</strong><small>Mã sản phẩm có tồn ≤ 5</small></article>
                </div>
                <div className="admin-dashboard-charts">
                  <section className="admin-dashboard-chart-card"><header><div><span>HIỆU QUẢ DOANH THU</span><h3>Doanh thu 6 tháng</h3></div><small>VND</small></header>
                    <div className="admin-revenue-chart" role="img" aria-label="Biểu đồ doanh thu theo tháng">
                      {(overview.monthlyRevenue || []).map((item) => { const max = Math.max(1, ...(overview.monthlyRevenue || []).map(x => x.revenue || 0)); const height = Math.max(3, Math.round((item.revenue || 0) / max * 100)); return <div className="admin-revenue-column" key={item.label}><strong>{new Intl.NumberFormat("vi-VN", { notation: "compact" }).format(item.revenue || 0)}</strong><div className="admin-revenue-bar-track"><span style={{ height: height + "%" }} /></div><small>{item.label}</small></div>; })}
                    </div>
                  </section>
                  <section className="admin-dashboard-chart-card"><header><div><span>PHÂN BỐ ĐƠN HÀNG</span><h3>Trạng thái đơn hàng</h3></div><small>ĐƠN</small></header>
                    <div className="admin-order-status-chart">
                      {(overview.orderStatuses || []).map(item => { const max = Math.max(1, ...(overview.orderStatuses || []).map(x => x.count || 0)); return <div className="admin-status-chart-row" key={item.status}><div><span>{item.status.replaceAll("_", " ")}</span><strong>{item.count}</strong></div><div className="admin-status-chart-track"><span style={{ width: Math.round((item.count || 0) / max * 100) + "%" }} /></div></div>; })}
                    </div>
                  </section>
                </div>
              </>}
              <div className="admin-dashboard-shortcuts">
                <button onClick={() => navigate("/admin/products")}>Quản lý sản phẩm ↗</button><button onClick={() => navigate("/admin/orders")}>Theo dõi đơn hàng ↗</button><button onClick={() => navigate("/admin/inventory")}>Kiểm tra kho hàng ↗</button><button onClick={() => navigate("/admin/vouchers")}>Quản lý Voucher ↗</button>
              </div>
            </section>
          ) : currentPath === "/admin/categories" ? (
            <CatalogManagementPage
              key="categories"
              type="categories"
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/brands" ? (
            <CatalogManagementPage
              key="brands"
              type="brands"
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/products" ? (
            <ProductManagementPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/inventory" ? (
            <InventoryManagementPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/orders" ? (
            <OrderManagementPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/vouchers" ? (
            <VoucherManagementPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/members" ? (
            <MemberManagementPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : currentPath === "/admin/chat" ? (
            <AdminChatPage
              accessToken={accessToken}
              onSessionUpdate={onSessionUpdate}
              onSessionExpired={onLogout}
            />
          ) : (
            <section className="admin-coming-soon">
              <span>SẮP RA MẮT</span>
              <h2>{currentItem?.title || "Trang quản lý"}</h2>
              <p>Giao diện quản lý đang được triển khai.</p>
            </section>
          )}
        </div>

        <footer className="admin-footer">
          <span>© 2026 Lan Anh Sports</span>
          <span>HỆ THỐNG QUẢN LÝ CỬA HÀNG THỂ THAO</span>
        </footer>
      </section>
    </main>
  );
}
