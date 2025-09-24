import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import session from "express-session";
import hpp from "hpp";
import compression from "compression";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.routes";
import { errorHandler } from "./middleware/error.middleware";

import adminRoutes from "./routes/admin.routes";
import sidebarRoutes from "./routes/sidebar.routes";
import periodRoutes from "./routes/period.routes";
import formRoutes from "./routes/form.routes";
import responseRoutes from "./routes/response.routes";
import archiveRoutes from "./routes/archive.routes";
import deletedRoutes from "./routes/deleted.routes";
import notificationRoutes from "./routes/notification.routes";
import auditRoutes from "./routes/audit.routes";
import chartRoutes from "./routes/chart.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import profileRoutes from "./routes/profile.routes";
import prodiRoutes from "./routes/prodi.routes";
import exportRoutes from "./routes/export.routes";

import { httpLogger } from "./middleware/logger.middleware";
import prisma from "./prisma/client";

import "./subscribers/dashboard.subscriber";

dotenv.config();

const app = express();

// http headers
app.use(helmet());
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));

// cors
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  })
);

// Prevent HTTP Parameter Pollution
app.use(hpp());

// compress responses
app.use((req, res, next) => {
  if (
    req.originalUrl.includes("/api/v1/notifications/stream") ||
    req.originalUrl.includes("/api/v1/dashboard/stream")
  ) {
    return next(); // skip compression untuk SSE
  }
  return compression()(req, res, next);
});

// parse body
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

app.use(httpLogger);

// morgan for access logs
if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

// rate limiter (basic)
const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  max: Number(process.env.RATE_LIMIT_MAX ?? 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: "Too many requests, please try again later.",
});

app.use((req, res, next) => {
  if (
    req.originalUrl.includes("/api/v1/notifications/stream") ||
    req.originalUrl.includes("/api/v1/dashboard/stream")
  ) {
    return next(); // jangan limit SSE
  }
  return limiter(req, res, next);
});

const authLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  message: "Too many login attempts. Try again in 1 minute.",
});
app.use("/api/v1/auth/login", authLimiter);

app.use(
  session({
    secret:
      process.env.SESSION_SECRET ||
      "9f3e7a8d6b5a2c4c1e90b8fbdca9e3178cbd49e0e0f4a16c3f39a6dd49fe1a2d",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60, // 1 hour
      sameSite: "strict",
    },
  })
);

// routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/sidebar", sidebarRoutes);
app.use("/api/v1/period", periodRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/forms", formRoutes);
app.use("/api/v1/responses", responseRoutes);
app.use("/api/v1/archive", archiveRoutes);
app.use("/api/v1/deleted", deletedRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/audit", auditRoutes);
app.use("/api/v1/chart", chartRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/prodis", prodiRoutes);
app.use("/api/v1/export", exportRoutes);

// LIVENESS: cek apakah service masih hidup (minimal query DB)
app.get("/healthz", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ok",
      type: "liveness",
      uptime: process.uptime(),
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error("Liveness check failed:", err);

    res.status(500).json({
      status: "unhealthy",
      type: "liveness",
      error: "Database connection failed",
      timestamp: Date.now(),
    });
  }
});

// READINESS: cek apakah service benar-benar siap melayani request
app.get("/readyz", async (req, res) => {
  try {
    // contoh: cek apakah tabel "User" bisa diakses
    const userCount = await prisma.user.count();

    res.status(200).json({
      status: "ok",
      type: "readiness",
      dependencies: {
        database: "connected",
        usersTable: `accessible (${userCount} users)`,
      },
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error("Readiness check failed:", err);

    res.status(500).json({
      status: "unhealthy",
      type: "readiness",
      dependencies: {
        database: "unavailable",
      },
      timestamp: Date.now(),
    });
  }
});

// error handler
app.use(errorHandler);

export default app;
