
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

async function parseResponse(response) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.success === false) {
    const error = new Error(
      result.message || "Không thể thực hiện yêu cầu đơn hàng."
    );

    error.status = response.status;
    error.code = result.code || result.message;

    const detail = Array.isArray(result.details)
      ? result.details[0]?.message
      : null;

    if (detail) error.message = detail;
    throw error;
  }

  return result.data ?? result;
}

async function orderRequest(
  path,
  options,
  accessToken,
  onSessionRefresh,
  onSessionExpired
) {
  const request = async (token) => {
    const response = await fetch(`${API_BASE_URL}/api/orders${path}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
    });

    return parseResponse(response);
  };

  try {
    return await request(accessToken);
  } catch (error) {
    if (error.status !== 401) throw error;

    try {
      const session = await onSessionRefresh();

      if (!session?.accessToken) {
        throw new Error("Không thể làm mới phiên đăng nhập.", { cause: error });
      }

      return await request(session.accessToken);
    } catch (refreshError) {
      onSessionExpired?.();
      throw refreshError;
    }
  }
}

export function getMemberOrders({
  accessToken,
  onSessionRefresh,
  onSessionExpired,
  page = 1,
  limit = 20,
  status,
}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (status) params.set("status", status);

  return orderRequest(
    `?${params.toString()}`,
    { method: "GET" },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function getMemberOrderDetail({
  orderId,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!orderId) {
    throw new Error("Thiếu mã đơn hàng.");
  }

  return orderRequest(
    `/${encodeURIComponent(orderId)}`,
    { method: "GET" },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function createMemberOrder({
  payload,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Thông tin đặt hàng không hợp lệ.");
  }

  return orderRequest(
    "",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function createMemberBuyNowOrder({
  payload,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Thông tin đặt hàng không hợp lệ.");
  }

  return orderRequest(
    "/buy-now",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function startMemberCheckout({
  orderId,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!orderId) {
    throw new Error("Thiếu mã đơn hàng để bắt đầu thanh toán.");
  }

  return orderRequest(
    `/${encodeURIComponent(orderId)}/checkout`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function cancelMemberOrder({
  orderId,
  note,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!orderId) {
    throw new Error("Thiếu mã đơn hàng cần hủy.");
  }

  return orderRequest(
    `/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({
        note: note?.trim() || undefined,
      }),
    },
    accessToken,
    onSessionRefresh,
    onSessionExpired
  );
}

export function validateMemberVoucher({
  payload,
  accessToken,
  onSessionRefresh,
  onSessionExpired,
}) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Thông tin mã giảm giá không hợp lệ.");
  }

  const request = async (token) => {
    const response = await fetch(
      `${API_BASE_URL}/api/member/vouchers/validate`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      }
    );

    return parseResponse(response);
  };

  return (async () => {
    try {
      return await request(accessToken);
    } catch (error) {
      if (error.status !== 401) throw error;

      try {
        const session = await onSessionRefresh();

        if (!session?.accessToken) {
          throw new Error("Không thể làm mới phiên đăng nhập.", { cause: error });
        }

        return await request(session.accessToken);
      } catch (refreshError) {
        onSessionExpired?.();
        throw refreshError;
      }
    }
  })();
}