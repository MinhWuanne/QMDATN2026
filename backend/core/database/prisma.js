const { PrismaClient } = require("@prisma/client");

// Nâng thời gian mặc định cho interactive transaction trên toàn Backend.
// Các transaction có cấu hình riêng vẫn có thể ghi đè khi thực sự cần.
const prisma = new PrismaClient({
    transactionOptions: {
        maxWait: 10000,
        timeout: 20000,
    },
});

module.exports = prisma;