import test from "node:test";
import assert from "node:assert/strict";
import { adminChatService } from "../src/admin/services/admin-chat.service.js";

test("sidebar alert count uses the authenticated no-cache endpoint", async (t) => {
  const signal = new AbortController().signal;
  const data = { unreadConversations: 1, pendingReturns: 2, pendingProfileRequests: 0, total: 3 };
  const mockFetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/admin/chat/unread-count");
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    assert.equal(options.signal, signal);
    return new Response(JSON.stringify({ success: true, data }), { status: 200 });
  });
  assert.deepEqual((await adminChatService.getUnreadCount("test-token", null, signal)).data, data);
  assert.equal(mockFetch.mock.callCount(), 1);
});

test("expired token refreshes then retries the count", async (t) => {
  const signal = new AbortController().signal;
  const calls = [];
  const session = { user: { role: "ADMIN" }, tokens: { accessToken: "fresh" } };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(url);
    if (url === "/api/admin/auth/refresh") {
      return new Response(JSON.stringify(session), { status: 200 });
    }
    if (options.headers.Authorization === "Bearer expired") {
      return new Response("{}", { status: 401 });
    }
    assert.equal(options.headers.Authorization, "Bearer fresh");
    assert.equal(options.signal, signal);
    return new Response(JSON.stringify({ success: true, data: { total: 0 } }), { status: 200 });
  });
  let refreshed;
  const result = await adminChatService.getUnreadCount("expired", (value) => { refreshed = value; }, signal);
  assert.deepEqual(refreshed, { user: session.user, accessToken: "fresh" });
  assert.equal(result.data.total, 0);
  assert.deepEqual(calls, ["/api/admin/chat/unread-count", "/api/admin/auth/refresh", "/api/admin/chat/unread-count"]);
});
