const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Execute the actual CommonJS source with an isolated, database-free dependency stub.
function loadModule(relativePath, dependencies, env = {}) {
  const filename = path.join(__dirname, "..", relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const module = { exports: {} };
  const stubRequire = (name) => {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected import: ${name}`);
    return dependencies[name];
  };
  new Function("require", "module", "exports", "process", source)(
    stubRequire, module, module.exports, { env }
  );
  return module.exports;
}

test("support badge counts unread customer conversations and only new requests", async () => {
  const calls = [];
  const mockCount = (model, count) => async (query) => {
    calls.push([model, query]);
    return count;
  };
  const prisma = {
    chatConversation: { count: mockCount("chat", 2) },
    returnRequest: { count: mockCount("return", 1) },
    memberProfileRequest: { count: mockCount("profile", 3) },
  };
  const service = loadModule("modules/chat/chat.service.js", {
    "../../core/database/prisma": prisma,
    "@prisma/client": { Prisma: {} },
  });
  assert.deepEqual(await service.getAdminUnreadCount(), {
    unreadConversations: 2, pendingReturns: 1, pendingProfileRequests: 3, total: 6,
  });
  assert.deepEqual(calls, [
    ["chat", { where: { messages: { some: { sender: { is: { role: "CUSTOMER" } }, readAt: null } } } }],
    ["return", { where: { status: "REQUESTED" } }],
    ["profile", { where: { status: "REQUESTED" } }],
  ]);
  prisma.chatConversation.count = async () => 0;
  prisma.returnRequest.count = async () => 0;
  prisma.memberProfileRequest.count = async () => 0;
  assert.equal((await service.getAdminUnreadCount()).total, 0);
});

test("dashboard queries run serially and retain the response contract", async () => {
  let inFlight = 0;
  let peak = 0;
  const aggregateQueries = [];
  const respond = (value) => async () => {
    peak = Math.max(peak, ++inFlight);
    await new Promise((resolve) => setImmediate(resolve));
    inFlight--;
    return value;
  };
  const prisma = {
    order: {
      count: respond(9),
      aggregate: async (query) => {
        aggregateQueries.push(query);
        return respond({ _sum: { totalAmount: "500" } })();
      },
      groupBy: respond([{ status: "COMPLETED", _count: { _all: 9 } }]),
    },
    user: { count: respond(3) },
    product: { count: respond(4) },
    inventory: { count: respond(2) },
  };
  const controller = loadModule("modules/admin/dashboard.controller.js", {
    "../../core/database/prisma": prisma,
  });
  let result;
  await controller.getDashboardOverview({}, {
    status(code) { assert.equal(code, 200); return this; },
    json(body) { result = body; },
  }, (error) => { throw error; });
  assert.equal(peak, 1);
  assert.equal(aggregateQueries.length, 7);
  assert.deepEqual(aggregateQueries[0].where.status.in, ["DELIVERED", "COMPLETED"]);
  assert.equal(result.data.ordersCount, 9);
  assert.equal(result.data.revenue, 500);
  assert.equal(result.data.customersCount, 3);
  assert.equal(result.data.productsCount, 4);
  assert.equal(result.data.lowStockCount, 2);
  assert.deepEqual(result.data.orderStatuses, [{ status: "COMPLETED", count: 9 }]);
  assert.equal(result.data.monthlyRevenue.length, 6);
  assert.ok(result.data.monthlyRevenue.every(({ revenue, label }) => revenue === 500 && label));
  for (let index = 1; index < 7; index++) {
    const { gte, lt } = aggregateQueries[index].where.createdAt;
    assert.ok(gte < lt);
    if (index > 1) assert.equal(+gte, +aggregateQueries[index - 1].where.createdAt.lt);
  }
});

test("production direct PostgreSQL pool has conservative defaults and preserves overrides", () => {
  function options(url, nodeEnv = "production") {
    return loadModule("core/database/prisma.js", {
      "@prisma/client": { PrismaClient: class { constructor(config) { this.config = config; } } },
    }, { PRISMA_DATABASE_URL: url, NODE_ENV: nodeEnv }).config;
  }
  const base = "postgresql://user:password@host:5432/database?sslmode=require";
  const defaults = new URL(options(base).datasourceUrl);
  assert.equal(defaults.searchParams.get("connection_limit"), "2");
  assert.equal(defaults.searchParams.get("pool_timeout"), "15");
  assert.equal(defaults.searchParams.get("sslmode"), "require");
  const explicit = new URL(options(base + "&connection_limit=5&pool_timeout=20").datasourceUrl);
  assert.equal(explicit.searchParams.get("connection_limit"), "5");
  assert.equal(explicit.searchParams.get("pool_timeout"), "20");
  assert.equal(options(base, "development").datasourceUrl, undefined);
  assert.equal(options("prisma://example.invalid").datasourceUrl, undefined);
  assert.equal(options(base).transactionOptions.timeout, 20000);
});
