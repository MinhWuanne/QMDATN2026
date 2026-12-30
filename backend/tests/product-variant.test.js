const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { variantSchema, variantUpdateSchema, productCreateSchema } =
    require("../modules/catalog/product/product.validator");

const categoryId = "550e8400-e29b-41d4-a716-446655440000";
const productId = "550e8400-e29b-41d4-a716-446655440001";
const variantId = "550e8400-e29b-41d4-a716-446655440002";
const variant = { name: "Giày trắng", sku: "WHITE-40", attributes: { color: "Trắng", size: " 40 " }, weightGrams: 320 };

test("Variant size is optional, trimmed and accepted on create/update", () => {
    assert.deepEqual(variantSchema.parse(variant).attributes, { color: "Trắng", size: "40" });
    assert.deepEqual(variantSchema.parse({ ...variant, attributes: { color: "Trắng" } }).attributes, { color: "Trắng" });
    assert.deepEqual(variantUpdateSchema.parse({ attributes: variant.attributes }).attributes, { color: "Trắng", size: "40" });
});

test("Variant still requires color and rejects invalid size or weight", () => {
    assert.equal(variantSchema.safeParse({ ...variant, attributes: { size: "40" } }).success, false);
    assert.equal(variantSchema.safeParse({ ...variant, attributes: { color: "Trắng", size: "x".repeat(51) } }).success, false);
    assert.equal(variantSchema.safeParse({ ...variant, weightGrams: -1 }).success, false);
});

let createdData;
let addedData;
let updatedData;
const tx = {
    category: { findUnique: async () => ({ id: categoryId, isActive: true }) },
    product: {
        create: async ({ data }) => {
            createdData = data;
            return { id: productId, variants: data.variants.create.map((item, index) => ({ ...item, id: String(index) })) };
        },
        findUnique: async () => ({ id: productId, status: "ACTIVE" }),
    },
    productVariant: {
        create: async ({ data }) => { addedData = data; return data; },
        findFirst: async () => ({ id: variantId, isActive: true }),
        update: async ({ data }) => { updatedData = data; return data; },
    },
};
const prismaPath = require.resolve("../core/database/prisma");
const mockPrisma = new Module(prismaPath);
mockPrisma.loaded = true;
mockPrisma.exports = { $transaction: async (fn) => fn(tx) };
require.cache[prismaPath] = mockPrisma;
const service = require("../modules/catalog/product/product.service");

test("Create product persists weight and size and initializes inventory; absent weight stays null", async () => {
    const input = productCreateSchema.parse({
        name: "Giày thể thao", categoryId, price: 500000,
        variants: [variant, { name: "Giày trắng", sku: "WHITE", attributes: { color: "Trắng" } }],
    });
    await service.createProduct(input);
    const [withSize, withoutSize] = createdData.variants.create;
    assert.equal(withSize.weightGrams, 320);
    assert.deepEqual(withSize.attributes, { color: "Trắng", size: "40" });
    assert.deepEqual(withSize.inventory.create, { quantityOnHand: 0, reservedQuantity: 0 });
    assert.equal(withoutSize.weightGrams, null);
    assert.deepEqual(withoutSize.attributes, { color: "Trắng" });
});

test("Adding a variant persists optional size and weight", async () => {
    await service.addProductVariant(productId, variantSchema.parse(variant));
    assert.deepEqual(addedData.attributes, { color: "Trắng", size: "40" });
    assert.equal(addedData.weightGrams, 320);
});

test("Editing variant can remove size while retaining color and updating weight", async () => {
    const input = variantUpdateSchema.parse({ attributes: { color: "Trắng" }, weightGrams: null });
    await service.updateProductVariant(productId, variantId, input);
    assert.deepEqual(updatedData, input);
});

test("Product code validation is Vietnamese without changing the sku field", () => {
    const result = variantSchema.safeParse({ ...variant, sku: " " });
    assert.equal(result.success, false);
    const issue = result.error.issues.find((item) => item.path[0] === "sku");
    assert.equal(issue.message, "Vui lòng nhập mã sản phẩm");
    assert.equal(variantSchema.parse({ ...variant, sku: " white-40 " }).sku, "WHITE-40");
});

test("Duplicate product codes are rejected with a Vietnamese message", async () => {
    await assert.rejects(
        service.createProduct({
            name: "Giày thể thao", categoryId, price: 500000, variants: [variant, variant],
        }),
        (error) => {
            assert.equal(error.message, "VALIDATION_ERROR");
            assert.deepEqual(error.details, [
                { field: "variants", message: "Mã sản phẩm của các biến thể không được trùng nhau" },
            ]);
            return true;
        }
    );
});
