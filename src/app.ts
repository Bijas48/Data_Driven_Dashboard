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

dotenv.config();

const app = express();

// structured logger (pino)
app.use(pinoHttp({ logger }));

// http headers
app.use(helmet());

// cors
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "*",
    credentials: true,
  }),
);

// Prevent HTTP Parameter Pollution
app.use(hpp());

// parse body
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

// morgan for access logs (human friendly)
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

// express-session (Note: default MemoryStore is not for prod)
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
  }),
);

// routes
app.use("/api/auth", authRoutes);

// health-check
app.get("/health", (_, res) => res.json({ ok: true }));

// error handler (last)
app.use(errorHandler);

export default app;
