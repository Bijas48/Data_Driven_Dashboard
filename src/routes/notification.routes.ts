import { Router } from "express";
import jwt from "jsonwebtoken";
import { AuthRequest, requireAuth } from "../middleware/auth.middleware";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  fetchNotificationsForUser,
} from "../controllers/notification.controller";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "changeme";

// GET all notifications for logged-in user
router.get("/", requireAuth, getNotifications);

// Mark single notification as read
router.post("/:id/read", requireAuth, markNotificationRead);

// Mark all notifications of the user as read
router.post("/read-all", requireAuth, markAllNotificationsRead);

// SSE endpoint
router.get("/stream", async (req, res) => {
  // ambil token dari query string
  const token = req.query.token as string;
  if (!token) {
    return res.status(401).json({ message: "Unauthorized: no token provided" });
  }

  let userId: number;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as any;
    userId = payload.userId;
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized: invalid token" });
  }

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = async () => {
    const notifications = await fetchNotificationsForUser(userId); // ambil dari controller
    res.write(`data: ${JSON.stringify(notifications)}\n\n`);
  };

  // kirim initial data
  await send();

  // interval update tiap 30 detik
  const interval = setInterval(send, 30_000);

  // cleanup saat client disconnect
  req.on("close", () => {
    clearInterval(interval);
    res.end();
  });
});

export default router;
