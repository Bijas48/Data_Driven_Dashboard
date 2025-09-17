// src/controllers/notification.controller.ts
import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";

export const fetchNotificationsForUser = async (userId: number) => {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
};

/**
 * GET all notifications for the logged-in user
 */
export const getNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    logger.debug(
      { userId, count: notifications.length },
      "Fetched notifications successfully"
    );
    return ok(res, "Notifications fetched successfully", notifications);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch notifications"
    );
    return fail(res, err, 500);
  }
};

/**
 * Mark a single notification as read
 */
export const markNotificationRead = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const id = Number(req.params.id);

    const notification = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notification || notification.userId !== userId) {
      logger.warn(
        { userId, id },
        "Notification not found or unauthorized access"
      );
      return fail(res, new Error("Notification not found"), 404);
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    logger.debug({ userId, id }, "Notification marked as read");
    return ok(res, "Notification marked as read", updated);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to mark notification as read"
    );
    return fail(res, err, 500);
  }
};

/**
 * Mark all notifications of the logged-in user as read
 */
export const markAllNotificationsRead = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;

    const updated = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    logger.debug(
      { userId, updatedCount: updated.count },
      "All notifications marked as read"
    );
    return ok(res, "All notifications marked as read", {
      updatedCount: updated.count,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to mark all notifications as read"
    );
    return fail(res, err, 500);
  }
};
