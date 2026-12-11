const prisma = require("../../core/database/prisma");
const { Prisma } = require("@prisma/client");

const COMMERCIAL_FIELDS = [
    "code",
    "discountType",
    "discountValue",
    "maxDiscount",
    "minOrderAmount",
    "perUserLimit",
];

function throwValidationError(field, message) {
    const error = new Error("VALIDATION_ERROR");

    error.details = [{
        field,
        message,
    }];

    throw error;
}

function assertUuid(id) {
    const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (typeof id !== "string" || !uuidRegex.test(id)) {
        throwValidationError("id", "Voucher ID không hợp lệ");
    }
}

function normalizeVoucherCode(code) {
    return code.trim().toUpperCase();
}

const DECIMAL_FIELDS = [
    "discountValue",
    "maxDiscount",
    "minOrderAmount",
];

function areVoucherValuesEqual(field, incoming, existing) {
    if (field === "code") {
        return normalizeVoucherCode(incoming) === existing;
    }

    if (DECIMAL_FIELDS.includes(field)) {
        if (incoming === null || existing === null) {
            return incoming === existing;
        }

        return new Prisma.Decimal(incoming).equals(existing);
    }

    return incoming === existing;
}

function validateCompleteVoucher(input) {
    if (
        input.discountType === "PERCENTAGE" &&
        Number(input.discountValue) > 100
    ) {
        throwValidationError(
            "discountValue",
            "Phần trăm giảm giá không được vượt quá 100"
        );
    }

    if (new Date(input.endsAt) <= new Date(input.startsAt)) {
        throwValidationError(
            "endsAt",
            "Thời gian kết thúc phải sau thời gian bắt đầu"
        );
    }
}

function handleVoucherError(error) {

    if (error.code === "P2034") {
        throw new Error("VOUCHER_CONCURRENT_UPDATE");
    }

    if (error.code === "P2002") {
        const target = Array.isArray(error.meta?.target)
            ? error.meta.target.join("_")
            : String(error.meta?.target || "");

        if (target.includes("code")) {
            throw new Error("VOUCHER_CODE_EXISTS");
        }

        throw new Error("VOUCHER_CONFLICT");
    }

    if (error.code === "P2025") {
        throw new Error("VOUCHER_NOT_FOUND");
    }

    throw error;
}

function buildVoucherWhere(filters = {}) {
    return {
        ...(filters.discountType
            ? { discountType: filters.discountType }
            : {}),

        ...(filters.isActive !== undefined
            ? { isActive: filters.isActive }
            : {}),

        ...(filters.search
            ? {
                OR: [
                    {
                        code: {
                            contains: filters.search,
                            mode: "insensitive",
                        },
                    },
                    {
                        description: {
                            contains: filters.search,
                            mode: "insensitive",
                        },
                    },
                ],
            }
            : {}),
    };
}

const voucherCountInclude = {
    _count: {
        select: {
            usages: true,
            orders: true,
            grants: true,
        },
    },
};

// ==========================================
// LIST
// ==========================================

async function listVouchers(query = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const allowedSortFields = [
        "createdAt",
        "code",
        "startsAt",
        "endsAt",
        "discountValue",
    ];

    const sortBy = allowedSortFields.includes(query.sortBy)
        ? query.sortBy
        : "createdAt";

    const sortOrder = query.sortOrder === "asc"
        ? "asc"
        : "desc";

    const where = buildVoucherWhere(query);

    const [vouchers, total] = await prisma.$transaction([
        prisma.voucher.findMany({
            where,
            skip,
            take: limit,
            orderBy: {
                [sortBy]: sortOrder,
            },
            include: voucherCountInclude,
        }),

        prisma.voucher.count({ where }),
    ]);

    const items = vouchers.map((voucher) => {
        const { _count, ...data } = voucher;

        return {
            ...data,
            usageCount: _count.usages,
            orderCount: _count.orders,
            recipientCount: _count.grants,
        };
    });

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

// ==========================================
// GET DETAIL
// ==========================================

async function getVoucherById(id) {
    assertUuid(id);

    const voucher = await prisma.voucher.findUnique({
        where: { id },
        include: {
            _count: {
                select: {
                    usages: true,
                    orders: true,
                    grants: true,
                },
            },
        },
    });

    if (!voucher) {
        throw new Error("VOUCHER_NOT_FOUND");
    }

    const { _count, ...data } = voucher;

    return {
        ...data,
        usageCount: _count.usages,
        orderCount: _count.orders,
        recipientCount: _count.grants,
    };
}

// ==========================================
// CREATE
// ==========================================

async function createVoucher(input) {
    const data = {
        code: normalizeVoucherCode(input.code),
        description: input.description ?? null,
        discountType: input.discountType,
        discountValue: input.discountValue,
        maxDiscount: input.maxDiscount ?? null,
        minOrderAmount: input.minOrderAmount ?? 0,
        usageLimit: input.usageLimit ?? null,
        perUserLimit: input.perUserLimit ?? 1,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isActive: input.isActive ?? true,
        audienceType: input.audienceType ?? "PUBLIC",
    };

    validateCompleteVoucher(data);

    try {
        return await prisma.voucher.create({
            data,
            include: voucherCountInclude,
        });
    } catch (error) {
        handleVoucherError(error);
    }
}

// ==========================================
// UPDATE
// ==========================================


async function updateVoucher(id, input) {
    assertUuid(id);

    try {
        return await prisma.$transaction(
            async (tx) => {
                const existing = await tx.voucher.findUnique({
                    where: { id },
                    include: {
                        _count: {
                            select: {
                                usages: true,
                            },
                        },
                    },
                });

                if (!existing) {
                    throw new Error("VOUCHER_NOT_FOUND");
                }

                const usageCount = existing._count.usages;

                // Không thay đổi điều kiện thương mại sau khi đã sử dụng.
                if (usageCount > 0) {
                    const changedFields = COMMERCIAL_FIELDS.filter(
                        (field) =>
                            input[field] !== undefined &&
                            !areVoucherValuesEqual(
                                field,
                                input[field],
                                existing[field]
                            )
                    );

                    if (changedFields.length > 0) {
                        throw new Error(
                            "VOUCHER_TERMS_LOCKED_AFTER_USAGE"
                        );
                    }
                }

                // Không giảm tổng lượt sử dụng thấp hơn số lượt đã dùng.
                if (
                    input.usageLimit !== undefined &&
                    input.usageLimit !== null &&
                    input.usageLimit < usageCount
                ) {
                    throw new Error(
                        "VOUCHER_USAGE_LIMIT_BELOW_USED"
                    );
                }

                const merged = {
                    ...existing,
                    ...input,
                };

                validateCompleteVoucher(merged);

                const data = { ...input };

                if (data.code !== undefined) {
                    data.code = normalizeVoucherCode(data.code);
                }

                return await tx.voucher.update({
                    where: { id },
                    data,
                    include: voucherCountInclude,
                });
            },
            {
                isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            }
        );
    } catch (error) {
        handleVoucherError(error);
    }
}


// ==========================================
// UPDATE STATUS
// ==========================================

async function updateVoucherStatus(id, isActive) {
    assertUuid(id);

    try {
        return await prisma.voucher.update({
            where: { id },
            data: { isActive },
            include: voucherCountInclude,
        });
    } catch (error) {
        handleVoucherError(error);
    }
}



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
        const spendByUser = new Map();
        const ordersByUser = new Map();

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

        const rawCriteria = input.mode === "TIER"
            ? { tiers: input.tiers }
            : input.mode === "GROUP"
                ? input.filters || {}
                : { memberIds: recipients.map((member) => member.id) };
        const criteria = Object.fromEntries(
            Object.entries(rawCriteria).map(([key, value]) => [
                key,
                value instanceof Date ? value.toISOString() : value,
            ])
        );
        const userIds = recipients.map((member) => member.id);
        const grantedAt = new Date();

        const reactivated = await tx.voucherGrant.updateMany({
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
            newlyGrantedCount: createResult.count + reactivated.count,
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