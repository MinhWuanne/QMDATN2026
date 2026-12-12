const test = require("node:test");
const assert = require("node:assert/strict");

const { voucherDistributionSchema } = require("../modules/voucher/voucher.validator");

test("tier distribution requires at least one membership tier", () => {
    assert.equal(voucherDistributionSchema.safeParse({ mode: "TIER" }).success, false);
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "TIER",
        tiers: ["GOLD", "PLATINUM"],
    }).success, true);
});

test("selected-member distribution requires valid member IDs", () => {
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "SELECTED",
        memberIds: [],
    }).success, false);
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "SELECTED",
        memberIds: ["not-a-uuid"],
    }).success, false);
});

test("group distribution requires at least one valid filter", () => {
    assert.equal(voucherDistributionSchema.safeParse({ mode: "GROUP" }).success, false);
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "GROUP",
        filters: { minSpend: 1000000, minOrders: 2 },
    }).success, true);
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "GROUP",
        filters: { minSpend: 5000000, maxSpend: 1000000 },
    }).success, false);
});

test("distribution rejects unknown fields and unsupported tiers", () => {
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "TIER",
        tiers: ["DIAMOND"],
    }).success, false);
    assert.equal(voucherDistributionSchema.safeParse({
        mode: "SELECTED",
        memberIds: ["550e8400-e29b-41d4-a716-446655440000"],
        unexpected: true,
    }).success, false);
});
