import { Router } from "express";
import jwt from "jsonwebtoken";
import { buildDashboardPayload } from "../services/chart.service";
import eventBus from "../utils/eventBus";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "changeme";

// GET /api/v1/dashboard/stream?token=...
router.get("/stream", async (req, res) => {
  const token =
    (req.query.token as string) || req.headers.authorization?.split?.(" ")[1];
  if (!token)
    return res.status(401).json({ message: "Unauthorized: no token" });

  let payload: any;
  try {
    payload = jwt.verify(token, JWT_SECRET) as any;
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized: invalid token" });
  }

  // Optional: check role (dashboard often for SUPER_ADMIN)
  if (payload.role !== "SUPER_ADMIN")
    return res.status(403).json({ message: "Forbidden" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  // helper to send SSE events
  const sendEvent = (event: string, data: any) => {
    try {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (err) {
      // ignore write errors
    }
  };

  // send initial payload
  try {
    const initial = await buildDashboardPayload();
    sendEvent("dashboard:init", initial);
  } catch (err) {
    sendEvent("dashboard:error", {
      message: "Failed to build initial dashboard",
    });
  }

  // on event bus, send incremental updates
  const handler = async (evt: any) => {
    try {
      // rebuild dashboard entirely (simple) or compute diff
      const updated = await buildDashboardPayload();
      sendEvent("dashboard:update", updated);
    } catch (err) {
      sendEvent("dashboard:error", { message: "Failed to build update" });
    }
  };

  eventBus.on("chartUpdate", handler);

  // heartbeat every 25s to keep connection alive
  const heartbeat = setInterval(() => {
    sendEvent("heartbeat", { ts: Date.now() });
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    eventBus.off("chartUpdate", handler);
    try {
      res.end();
    } catch (e) {}
  });
});

export default router;
