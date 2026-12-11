const prisma = require("../../core/database/prisma");

const REVENUE_STATUSES = ["DELIVERED", "COMPLETED"];

async function getDashboardOverview(req, res, next) {
  try {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return {
        year: date.getFullYear(),
        month: date.getMonth(),
        start: date,
        end: new Date(date.getFullYear(), date.getMonth() + 1, 1),
      };
    });

    const [ordersCount, revenue, customersCount, productsCount, statusGroups, lowStockCount, monthlyRevenue] =
      await Promise.all([
        prisma.order.count(),
        prisma.order.aggregate({
          where: { status: { in: REVENUE_STATUSES } },
          _sum: { totalAmount: true },
        }),
        prisma.user.count({ where: { role: "CUSTOMER", status: "ACTIVE" } }),
        prisma.product.count({ where: { status: "ACTIVE" } }),
        prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.inventory.count({ where: { quantityOnHand: { lte: 5 } } }),
        Promise.all(months.map((period) =>
          prisma.order.aggregate({
            where: {
              status: { in: REVENUE_STATUSES },
              createdAt: { gte: period.start, lt: period.end },
            },
            _sum: { totalAmount: true },
          })
        )),
      ]);

    return res.status(200).json({
      success: true,
      data: {
        ordersCount,
        revenue: Number(revenue._sum.totalAmount || 0),
        customersCount,
        productsCount,
        lowStockCount,
        orderStatuses: statusGroups.map((group) => ({
          status: group.status,
          count: group._count._all,
        })),
        monthlyRevenue: monthlyRevenue.map((group, index) => ({
          label: months[index].start.toLocaleDateString("vi-VN", {
            month: "short",
            year: "2-digit",
          }),
          revenue: Number(group._sum.totalAmount || 0),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getDashboardOverview };
