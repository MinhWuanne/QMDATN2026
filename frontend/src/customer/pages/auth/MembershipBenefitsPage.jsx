import { useEffect, useState } from "react";
import { getMyMembership } from "../../services/membership.service.js";
import "./membership-benefits.css";

const money = (value) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value || 0));
const voucherStatusLabel = {
  AVAILABLE: "CÓ THỂ SỬ DỤNG",
  USED: "ĐÃ SỬ DỤNG",
  EXPIRED: "ĐÃ HẾT HẠN",
  UPCOMING: "SẮP DIỄN RA",
  UNAVAILABLE: "HẾT LƯỢT",
};

export default function MembershipBenefitsPage({ accessToken, onSessionRefresh, onSessionExpired }) {
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedCode, setCopiedCode] = useState("");

  useEffect(() => {
    let active = true;

    async function loadMembership() {
      await Promise.resolve();
      if (!active) return;

      setLoading(true);
      setError("");

      try {
        const data = await getMyMembership({
          accessToken,
          onSessionRefresh,
          onSessionExpired,
        });
        if (active) setMembership(data);
      } catch (requestError) {
        if (active) {
          setError(
            requestError.message || "Không thể tải quyền lợi thành viên."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMembership();

    return () => {
      active = false;
    };
  }, [accessToken, onSessionRefresh, onSessionExpired]);

  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(""), 1800);
    } catch {
      setError("Không thể sao chép mã voucher trên trình duyệt này.");
    }
  }

  if (loading) return <section className="membership-page"><div className="membership-loading">ĐANG TẢI QUYỀN LỢI THÀNH VIÊN...</div></section>;
  if (error && !membership) return <section className="membership-page"><div className="membership-error" role="alert">{error}</div></section>;
  if (!membership) return null;

  return (
    <section className="membership-page">
      <header className="membership-page-heading">
        <div><span>LAN ANH SPORTS / CHƯƠNG TRÌNH KHÁCH HÀNG THÂN THIẾT</span><h2>Quyền lợi thành viên</h2><p>Đặc quyền được tích lũy từ hành trình mua sắm của bạn.</p></div>
        <span className="membership-live-label">QUYỀN LỢI THÀNH VIÊN</span>
      </header>

      <div className={`membership-tier-card tier-${membership.currentTier?.key?.toLowerCase() || "silver"}`}>
        <div className="membership-tier-copy">
          <span>HẠNG THÀNH VIÊN CỦA BẠN</span>
          <h3>{membership.currentTier?.name || "Silver"}</h3>
          <p>Hạng thành viên được xác định dựa trên chi tiêu hợp lệ từ các đơn hàng hoàn tất.</p>
          <div className="membership-tier-progress"><span style={{ width: `${membership.progress || 0}%` }} /></div>
          <small>{membership.isMaxTier ? "Bạn đang ở hạng cao nhất." : `Còn ${money(membership.remainingAmount)} để đạt ${membership.nextTier?.name}.`}</small>
        </div>
        <div className="membership-tier-stamp"><span>LA</span><strong>{membership.currentTier?.key || "SILVER"}</strong><small>THÀNH VIÊN THỂ THAO</small></div>
      </div>

      <div className="membership-metrics">
        <article><span>ĐIỂM TÍCH LŨY</span><strong>{Number(membership.points || 0).toLocaleString("vi-VN")}</strong><small>1 điểm / 10.000đ chi tiêu hợp lệ</small></article>
        <article><span>TỔNG CHI TIÊU</span><strong>{money(membership.totalSpend)}</strong><small>Đã tính các khoản hoàn tiền</small></article>
        <article><span>ĐƠN HÀNG THÀNH CÔNG</span><strong>{membership.purchaseCount || 0}</strong><small>Đơn đã hoàn tất và thanh toán</small></article>
      </div>

      <section className="membership-section">
        <div className="membership-section-heading"><div><span>ĐẶC QUYỀN DÀNH RIÊNG</span><h3>Đặc quyền của bạn</h3></div></div>
        <div className="membership-benefit-grid">
          {(membership.benefits || []).map((benefit) => <article key={benefit.title}><span className="membership-benefit-mark">✦</span><div><strong>{benefit.title}</strong><p>{benefit.description}</p></div><small>{benefit.status === "ACTIVE" ? "ĐANG ÁP DỤNG" : "SẮP RA MẮT"}</small></article>)}
        </div>
      </section>

      <section className="membership-section">
        <div className="membership-section-heading"><div><span>ƯU ĐÃI CỦA BẠN</span><h3>Ví voucher</h3><p>Voucher công khai và voucher riêng được Admin cấp trực tiếp cho tài khoản của bạn. Điều kiện sử dụng được xác thực khi thanh toán.</p></div><strong>{(membership.vouchers || []).filter((voucher) => voucher.isAvailable).length} MÃ CÓ THỂ DÙNG</strong></div>
        {error && <div className="membership-error" role="alert">{error}</div>}
        {membership.vouchers?.length ? <div className="membership-voucher-grid">
          {membership.vouchers.map((voucher) => <article className={`membership-voucher ${voucher.isAvailable ? "is-available" : "is-unavailable"}`} key={voucher.id}>
            <div className="membership-voucher-value">{voucher.discountType === "PERCENTAGE" ? `${Number(voucher.discountValue)}%` : money(voucher.discountValue)}</div>
            <div className="membership-voucher-info"><strong>{voucher.code}</strong><p>{voucher.description || "Ưu đãi dành cho thành viên"}</p><small>{voucher.audienceType === "TARGETED" ? `ƯU ĐÃI RIÊNG${voucher.grantedTier ? ` · HẠNG ${voucher.grantedTier}` : ""} · ` : ""}Đơn tối thiểu {money(voucher.minOrderAmount)} · HSD {new Date(voucher.endsAt).toLocaleDateString("vi-VN")}</small></div>
            <button disabled={!voucher.isAvailable} onClick={() => copyCode(voucher.code)}>{copiedCode === voucher.code ? "ĐÃ SAO CHÉP" : voucher.isAvailable ? "SAO CHÉP MÃ" : (voucherStatusLabel[voucher.status] || "CHƯA KHẢ DỤNG")}</button>
          </article>)}
        </div> : <div className="membership-empty"><strong>Ví voucher đang trống</strong><p>Những ưu đãi đang diễn ra sẽ xuất hiện tại đây.</p></div>}
      </section>
      <p className="membership-points-policy">{membership.pointsPolicy}</p>
    </section>
  );
}
