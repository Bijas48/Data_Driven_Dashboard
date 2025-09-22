import { Response } from "express";
import prisma from "../prisma/client";
import bcrypt from "bcrypt";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";
import { logger } from "../utils/logger";
import { fail, ok } from "../utils/response";
import { Role, StatusReview } from "../../generated/prisma";

export const getUserStat = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        prodi: true,
      },
    });

    if (!user) {
      return fail(res, new Error("User not found"), 404);
    }

    let stats: any = {};

    if (user.role === Role.OPERATOR) {
      // total response submitted by this user
      const total = await prisma.response.count({
        where: { submittedById: userId },
      });

      const submitted = await prisma.response.count({
        where: { submittedById: userId, status: StatusReview.SUBMITTED },
      });

      const review = await prisma.response.count({
        where: { submittedById: userId, status: StatusReview.REVIEW },
      });

      const accepted = await prisma.response.count({
        where: { submittedById: userId, status: StatusReview.ACCEPTED },
      });

      const rejected = await prisma.response.count({
        where: { submittedById: userId, status: StatusReview.REJECTED },
      });

      stats = { total, submitted, review, accepted, rejected };
    }

    if (user.role === Role.SUPER_ADMIN) {
      // responses already reviewed (not SUBMITTED)
      const reviewedTotal = await prisma.response.count({
        where: { status: { not: StatusReview.SUBMITTED } },
      });

      // responses that still need review
      const needReview = await prisma.response.count({
        where: { status: StatusReview.SUBMITTED },
      });

      // responses currently under review by this admin
      const reviewing = await prisma.response.count({
        where: { status: StatusReview.REVIEW, reviewedById: userId },
      });

      // rejected by this admin
      const rejected = await prisma.response.count({
        where: { reviewedById: userId, status: StatusReview.REJECTED },
      });

      // accepted by this admin
      const accepted = await prisma.response.count({
        where: { reviewedById: userId, status: StatusReview.ACCEPTED },
      });

      stats = { reviewedTotal, needReview, reviewing, rejected, accepted };
    }

    const activities = await prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    return ok(res, "User stats fetched successfully", {
      user,
      stats,
      activities,
    });
  } catch (err) {
    logger.error(err, "Error fetching user stats");
    return fail(res, err, 400);
  }
};

/**
 * Change own password (all users)
 */
const changePasswordSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;

    const { oldPassword, newPassword } = changePasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      logger.warn({ userId }, "User not found when changing password");
      return fail(res, new Error("User not found"), 404);
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      logger.warn({ userId }, "Incorrect old password");
      return fail(res, new Error("Old password incorrect"), 403);
    }
    const hashed = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });

    await audit(userId, "CHANGE_PASSWORD", "User", String(userId), null, {
      by: userId,
    });

    logger.info({ userId }, "User changed password successfully");
    return ok(res, "Password changed successfully", { id: userId });
  } catch (err) {
    return fail(res, err, 400);
  }
};
