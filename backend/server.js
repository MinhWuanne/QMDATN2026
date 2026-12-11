
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

require("dotenv").config();

const prisma = require("./core/database/prisma");

const authRoutes = require("./routes/auth.routes");
const adminAuthRoutes = require("./routes/admin-auth.routes");

const orderRoutes = require("./modules/order/order.routes");

const cartRoutes = require("./modules/cart/cart.routes");
const returnRoutes = require("./modules/return/return.routes");
const memberProfileRequestRoutes = require(
  "./modules/member-profile-request/member-profile-request.routes"
);
const paymentRoutes = require("./modules/payment/payment.routes");
const errorHandler = require("./middlewares/error.middleware");

const app = express();

const PORT = process.env.PORT || 3000;

const adminCatalogRoutes = require("./routes/admin/catalog.routes");
const adminVoucherRoutes = require("./routes/admin/voucher.routes");
const adminMemberRoutes = require("./routes/admin/member.routes");
const adminDashboardRoutes = require("./modules/admin/dashboard.routes");

const memberRoutes = require("./routes/member.routes");
const adminChatRoutes = require("./routes/admin/chat.routes");

const customerCatalogRoutes = require(
  "./modules/catalog/customer/customer-catalog.routes"
);

// Render runs behind a reverse proxy.
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Allowed frontend origins
const allowedOrigins = new Set(
  (process.env.FRONTEND_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

// Security middleware
app.use(helmet());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "10kb" }));

// General authentication rate limiter
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "TOO_MANY_REQUESTS",
  },
});

// Health
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Backend is running!",
  });
});

// Database health
app.get("/api/db-health", async (req, res) => {
  try {
    const [database] = await prisma.$queryRaw`
      SELECT NOW() AS database_time, version() AS database_version
    `;

    res.json({
      success: true,
      message: "PostgreSQL connected successfully!",
      database,
    });
  } catch (error) {
    console.error("Database connection failed:", error);
    console.error("Error code:", error.code);
    console.error("Error detail:", error.detail);
    console.error("Error cause:", error.cause);

    res.status(503).json({
      success: false,
      message: "Database connection failed",
    });
  }
});

// Authentication routes
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/admin/auth", authLimiter, adminAuthRoutes);
app.use("/api/admin/catalog", adminCatalogRoutes);
app.use("/api/catalog", customerCatalogRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes.customerOrderRouter);
app.use("/api/admin/orders", orderRoutes.adminOrderRouter);
app.use("/api/payments", paymentRoutes);

app.use("/api/returns", returnRoutes.customerReturnRouter);
app.use(
  "/api/member/profile-requests",
  memberProfileRequestRoutes.customerProfileRequestRouter
);
app.use("/api/admin/returns", returnRoutes.adminReturnRouter);
app.use(
  "/api/admin/member-profile-requests",
  memberProfileRequestRoutes.adminProfileRequestRouter
);

app.use("/api/admin/vouchers", adminVoucherRoutes);
app.use("/api/admin/members", adminMemberRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);

app.use("/api/member", memberRoutes);
app.use("/api/admin/chat", adminChatRoutes);

// Error handler must be registered last.
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
