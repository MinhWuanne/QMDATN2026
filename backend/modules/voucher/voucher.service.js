

// ==========================================
// TARGETED DISTRIBUTION
// ==========================================

const MEMBERSHIP_THRESHOLDS = {
    SILVER: new Prisma.Decimal(0),
    GOLD: new Prisma.Decimal(10000000),
    PLATINUM: new Prisma.Decimal(30000000),
};

function tierForSpend(spend) {
    const amount = new Prisma.Decimal(spend || 0);
    if (amount.gte(MEMBERSHIP_THRESHOLDS.PLATINUM)) return "PLATINUM";
    if (amount.gte(MEMBERSHIP_THRESHOLDS.GOLD)) return "GOLD";
    return "SILVER";
}

async function distributeVoucher(id, input, adminId) {
    assertUuid(id);

    return prisma.$transaction(async (tx) => {
        const voucher = await tx.voucher.findUnique({
            where: { id },
            include: { _count: { select: { usages: true } } },
        });

        if (!voucher) throw new Error("VOUCHER_NOT_FOUND");
        if (!voucher.isActive) throw new Error("VOUCHER_INACTIVE");
        if (voucher.audienceType === "PUBLIC" && voucher._count.usages > 0) {
            throw new Error("VOUCHER_ALREADY_PUBLICLY_USED");
        }

        const members = await tx.user.findMany({
            where: { role: "CUSTOMER", status: "ACTIVE" },
            select: { id: true, createdAt: true },
        });
        const memberById = new Map(members.map((member) => [member.id, member]));
        let recipients = [];
        let spendByUser = new Map();
        let ordersByUser = new Map();

        if (input.mode === "SELECTED") {
            const requestedIds = [...new Set(input.memberIds || [])];
            recipients = requestedIds.map((memberId) => memberById.get(memberId)).filter(Boolean);
            if (recipients.length !== requestedIds.length) {
                throw new Error("VOUCHER_DISTRIBUTION_MEMBER_INVALID");
            }
        } else {
            const orders = members.length ? await tx.order.findMany({
                where: {
                    userId: { in: members.map((member) => member.id) },
                    status: "COMPLETED",
                    paymentMethod: { not: "INTERNAL_EXCHANGE" },
                    payment: { is: { status: "PAID" } },
                },
                select: {
                    userId: true,
                    totalAmount: true,
                    payment: {
                        select: {
                            transactions: {
                                where: { type: "REFUND", isSuccessful: true },
                                select: { requestData: true },
                            },
                        },
                    },
                },
            }) : [];

            for (const order of orders) {
                let refund = new Prisma.Decimal(0);
                for (const transaction of order.payment?.transactions || []) {
                    const rawAmount = transaction.requestData?.amount;
                    if (rawAmount === undefined || rawAmount === null) continue;
                    try {
                        const amount = new Prisma.Decimal(String(rawAmount));
                        if (amount.isFinite() && amount.gt(0)) refund = refund.plus(amount);
                    } catch {
                        // Ignore malformed historical refund metadata.
                    }
                }
                const netSpend = Prisma.Decimal.max(new Prisma.Decimal(order.totalAmount).minus(refund), 0);
                spendByUser.set(order.userId, (spendByUser.get(order.userId) || new Prisma.Decimal(0)).plus(netSpend));
                ordersByUser.set(order.userId, (ordersByUser.get(order.userId) || 0) + 1);
            }

            if (input.mode === "TIER") {
                const tiers = new Set(input.tiers || []);
                recipients = members.filter((member) => tiers.has(tierForSpend(spendByUser.get(member.id) || 0)));
            } else {
                const filters = input.filters || {};
                const minSpend = filters.minSpend === undefined ? null : new Prisma.Decimal(filters.minSpend);
                const maxSpend = filters.maxSpend === undefined ? null : new Prisma.Decimal(filters.maxSpend);
                recipients = members.filter((member) => {
                    const spend = spendByUser.get(member.id) || new Prisma.Decimal(0);
                    const orderCount = ordersByUser.get(member.id) || 0;
                    if (minSpend && spend.lt(minSpend)) return false;
                    if (maxSpend && spend.gt(maxSpend)) return false;
                    if (filters.minOrders !== undefined && orderCount < filters.minOrders) return false;
                    if (filters.joinedAfter && member.createdAt < filters.joinedAfter) return false;
                    if (filters.joinedBefore && member.createdAt > filters.joinedBefore) return false;
                    return true;
                });
            }
        }

        if (recipients.length === 0) throw new Error("VOUCHER_DISTRIBUTION_EMPTY");
        if (recipients.length > 10000) throw new Error("VOUCHER_DISTRIBUTION_TOO_LARGE");

        const criteria = input.mode === "TIER"
            ? { tiers: input.tiers }
            : input.mode === "GROUP"
                ? input.filters || {}
                : { memberIds: recipients.map((member) => member.id) };
        const userIds = recipients.map((member) => member.id);
        const grantedAt = new Date();

        // Re-activate previously revoked grants before inserting new ones.
        await tx.voucherGrant.updateMany({
            where: { voucherId: id, userId: { in: userIds }, revokedAt: { not: null } },
            data: {
                revokedAt: null,
                grantedAt,
                createdById: adminId,
                distributionMode: input.mode,
                criteria,
                grantedTier: null,
            },
        });

        const createResult = await tx.voucherGrant.createMany({
            data: recipients.map((member) => ({
                voucherId: id,
                userId: member.id,
                createdById: adminId,
                distributionMode: input.mode,
                grantedTier: input.mode === "TIER" || input.mode === "GROUP"
                    ? tierForSpend(spendByUser.get(member.id) || 0)
                    : null,
                criteria,
                grantedAt,
            })),
            skipDuplicates: true,
        });

        await tx.voucher.update({
            where: { id },
            data: { audienceType: "TARGETED" },
        });

        const activeGrantCount = await tx.voucherGrant.count({
            where: { voucherId: id, revokedAt: null },
        });

        return {
            voucherId: id,
            mode: input.mode,
            matchedCount: recipients.length,
            newlyGrantedCount: createResult.count,
            activeRecipientCount: activeGrantCount,
        };
    }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
}

module.exports = {
    listVouchers,
    getVoucherById,
    createVoucher,
    updateVoucher,
    updateVoucherStatus,
    distributeVoucher,
};