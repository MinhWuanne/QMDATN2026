import test from "node:test";
import assert from "node:assert/strict";
import { productService } from "../src/admin/services/admin-product.service.js";

test("Duplicate product code errors are displayed in Vietnamese while the sku API field stays unchanged", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(JSON.parse(options.body).sku, "SHOE-42");
    return new Response(JSON.stringify({ message: "PRODUCT_SKU_EXISTS" }), { status: 409 });
  });

  await assert.rejects(
    productService.addVariant("product-id", { sku: "SHOE-42" }, "test-token"),
    { message: "Mã sản phẩm đã tồn tại." }
  );
});
