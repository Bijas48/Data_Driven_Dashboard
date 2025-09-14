import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import session from "express-session";
import hpp from "hpp";
import pinoHttp from "pino-http";
import dotenv from "dotenv";
import { logger } from "./utils/logger";
import authRoutes from "./routes/auth.routes";
import { errorHandler } from "./middleware/error.middleware";

import adminRoutes from "./routes/admin.routes";
import formRoutes from "./routes/form.routes";
import responseRoutes from "./routes/response.routes";

dotenv.config();

const app = express();

// structured logger
app.use(pinoHttp({ logger }));

// http headers
app.use(helmet());

// cors
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "*",
    credentials: true,
  })
);

// Prevent HTTP Parameter Pollution
app.use(hpp());

// parse body
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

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
});
app.use(limiter);

app.use(
  session({
    secret: process.env.SESSION_SECRET || "changeme",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60, // 1 hour
    },
  })
);

// routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/forms", formRoutes);
app.use("/api/v1/responses", responseRoutes);

// error handler
app.use(errorHandler);

export default app;
