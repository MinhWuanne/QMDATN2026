import test from "node:test";
import assert from "node:assert/strict";
import { buildCatalogPath, findCatalogCategory, resolveCatalogCategory } from "../src/customer/utils/catalog-navigation.js";
import { getCartSelection, getBuyNowCartPath } from "../src/customer/utils/cart-selection.js";
import { addCustomerCartItemWithRefresh } from "../src/customer/services/cart.service.js";

const categories = [
  { id: null, name: "Tất cả" },
  { id: "badminton", name: "Vợt cầu lông", slug: "vot-cau-long" },
  { id: "pickle", name: "Vợt Pickle-ball", slug: "vot-pickle-ball" },
  { id: "other-shoes", name: "Giày cầu lông" },
  { id: "shoes", name: "Giày thể thao", slug: "giay-the-thao" },
];

test("Pickleball uses a normalized real category ID", () => {
  assert.equal(buildCatalogPath(categories, ["pickleball"]), "/products?categoryId=pickle");
  assert.equal(findCatalogCategory(categories, ["VỢT PICKLE BALL"]).id, "pickle");
});

test("Sports shoes prefer the specific category; Vietnamese accents and slugs work", () => {
  assert.equal(buildCatalogPath(categories, ["giày thể thao", "giày"]), "/products?categoryId=shoes");
  assert.equal(buildCatalogPath(categories, ["vot-cau-long"]), "/products?categoryId=badminton");
});

test("Category clicks before loading preserve category intent, not search", () => {
  const url = new URL(buildCatalogPath([], ["vợt pickleball", "pickleball"]), "https://example.test");
  assert.equal(url.pathname, "/products");
  assert.equal(url.searchParams.has("search"), false);
  assert.deepEqual(url.searchParams.getAll("category"), ["vợt pickleball", "pickleball"]);
  assert.equal(resolveCatalogCategory([], ["pickleball"], "loading").state, "loading");
  assert.deepEqual(resolveCatalogCategory(categories, url.searchParams.getAll("category"), "ready"), {
    state: "resolved", category: categories[2],
  });
  assert.equal(resolveCatalogCategory(categories, ["không có"], "ready").state, "not-found");
  assert.equal(resolveCatalogCategory([], ["pickleball"], "error").state, "error");
  assert.equal(resolveCatalogCategory([], [], "loading").state, "none");
  assert.equal(buildCatalogPath(categories), "/products");
});

const items = [
  { id: "line-1", variantId: "variant-1", quantity: 2 },
  { id: "line-2", variant: { id: "variant-2" }, quantity: 3 },
];

test("Buy now selects only the requested variant, and ordinary cart selects all", () => {
  assert.deepEqual(getCartSelection(items, null, "variant-2"), ["line-2"]);
  assert.deepEqual(getCartSelection(items, null, null), ["line-1", "line-2"]);
  assert.equal(getBuyNowCartPath("variant-2"), "/cart?variantId=variant-2");
});

test("Cart refresh preserves manual selection and never selects other items for a missing variant", () => {
  assert.deepEqual(getCartSelection(items, [], "variant-2"), []);
  assert.deepEqual(getCartSelection(items, ["removed", "line-1"], "variant-2"), ["line-1"]);
  assert.deepEqual(getCartSelection(items, null, "missing"), []);
});

test("Cart mutation submits the selected SKU/quantity and returns the updated cart", async (t) => {
  const result = { items, totalQuantity: 5 };
  const mockedFetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/cart/items");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { variantId: "variant-2", quantity: 3 });
    return new Response(JSON.stringify({ success: true, data: result }), { status: 200 });
  });
  assert.deepEqual(await addCustomerCartItemWithRefresh({
    accessToken: "test-token", variantId: "variant-2", quantity: 3,
  }), result);
  assert.equal(mockedFetch.mock.callCount(), 1);
});

test("Expired access token retries cart mutation once with unchanged SKU and quantity", async (t) => {
  const headers = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    headers.push(options.headers.Authorization);
    assert.deepEqual(JSON.parse(options.body), { variantId: "variant-2", quantity: 3 });
    return headers.length === 1
      ? new Response("{}", { status: 401 })
      : new Response(JSON.stringify({ data: { items } }), { status: 200 });
  });
  await addCustomerCartItemWithRefresh({
    accessToken: "expired", variantId: "variant-2", quantity: 3,
    onSessionRefresh: async () => ({ accessToken: "fresh" }),
  });
  assert.deepEqual(headers, ["Bearer expired", "Bearer fresh"]);
});

test("Insufficient stock is reported without retrying or adding twice", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ success: false, message: "CART_INSUFFICIENT_STOCK" }), { status: 409 })
  );
  await assert.rejects(addCustomerCartItemWithRefresh({
    accessToken: "test-token", variantId: "variant-2", quantity: 3,
    onSessionRefresh: () => assert.fail("Non-authentication error must not refresh"),
  }), { status: 409, code: "CART_INSUFFICIENT_STOCK" });
  assert.equal(call.mock.callCount(), 1);
});
