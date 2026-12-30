const { PrismaClient } = require("@prisma/client");

// Nâng thời gian mặc định cho interactive transaction trên toàn Backend.
// Các transaction có cấu hình riêng vẫn có thể ghi đè khi thực sự cần.
// Cap each production process's direct PostgreSQL pool by default.
// Explicit URL settings (including managed pooler settings) take precedence.
function getProductionDatasourceUrl() {
    const rawUrl = process.env.PRISMA_DATABASE_URL;
    if (process.env.NODE_ENV !== "production" || !rawUrl) return undefined;

    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        return undefined; // Let Prisma report the original datasource error.
    }
    if (!["postgresql:", "postgres:"].includes(url.protocol)) return undefined;

    if (!url.searchParams.has("connection_limit")) {
        url.searchParams.set("connection_limit", "2");
    }
    if (!url.searchParams.has("pool_timeout")) {
        url.searchParams.set("pool_timeout", "15");
    }
    return url.toString();
}

const datasourceUrl = getProductionDatasourceUrl();
const prisma = new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    transactionOptions: {
        maxWait: 10000,
        timeout: 20000,
    },
});

module.exports = prisma;