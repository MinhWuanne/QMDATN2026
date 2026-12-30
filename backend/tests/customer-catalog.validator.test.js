const test = require("node:test");
const assert = require("node:assert/strict");
const { validateListQuery } = require("../modules/catalog/customer/customer-catalog.validator");

function runValidation(query) {
  const req = { query };
  const res = {
    locals: {},
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
  let nextCalled = false;
  validateListQuery(req, res, () => { nextCalled = true; });
  return { res, nextCalled };
}

test("Customer catalog accepts full search, filter, sort and pagination query", () => {
  const { res, nextCalled } = runValidation({
    page: "2",
    limit: "12",
    sort: "price_asc",
    search: "  Yonex  ",
    categoryId: "550e8400-e29b-41d4-a716-446655440000",
    brandId: "550e8400-e29b-41d4-a716-446655440001",
    minPrice: "100000",
    maxPrice: "5000000",
    color: "Black",
    variant: "M",
    inStock: "true",
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.locals.customerCatalogQuery, {
    page: 2,
    limit: 12,
    sort: "price_asc",
    search: "Yonex",
    categoryId: "550e8400-e29b-41d4-a716-446655440000",
    brandId: "550e8400-e29b-41d4-a716-446655440001",
    minPrice: 100000,
    maxPrice: 5000000,
    color: "Black",
    variant: "M",
    inStock: true,
    featured: undefined,
  });
});

test("Customer catalog rejects unsupported sort", () => {
  const { res, nextCalled } = runValidation({ sort: "random" });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
  assert.equal(res.payload.message, "sort không hợp lệ.");
});

test("Customer catalog rejects inverted price range", () => {
  const { res, nextCalled } = runValidation({ minPrice: "900", maxPrice: "100" });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
  assert.match(res.payload.message, /Giá tối thiểu/);
});

test("Customer catalog rejects invalid variant filter length", () => {
  const { res, nextCalled } = runValidation({ variant: "x".repeat(81) });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
  assert.match(res.payload.message, /variant không hợp lệ/);
});
