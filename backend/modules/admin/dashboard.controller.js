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

    // Avoid opening many database connections for a single dashboard request.
    const ordersCount = await prisma.order.count();
    const revenue = await prisma.order.aggregate({
      where: { status: { in: REVENUE_STATUSES } },
      _sum: { totalAmount: true },
    });
    const customersCount = await prisma.user.count({
      where: { role: "CUSTOMER", status: "ACTIVE" },
    });
    const productsCount = await prisma.product.count({
      where: { status: "ACTIVE" },
    });
    const statusGroups = await prisma.order.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    const lowStockCount = await prisma.inventory.count({
      where: { quantityOnHand: { lte: 5 } },
    });

    const monthlyRevenue = [];
    for (const period of months) {
      monthlyRevenue.push(await prisma.order.aggregate({
        where: {
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: period.start, lt: period.end },
        },
        _sum: { totalAmount: true },
      }));
    }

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
