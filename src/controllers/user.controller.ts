import { Response } from "express";
import prisma from "../prisma/client";
import bcrypt from "bcrypt";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";
import { logger } from "../utils/logger";
import { fail, ok } from "../utils/response";

const createUserSchema = z.object({
  email: z.email(),
  username: z.string().min(3),
  password: z.string().min(6),
  prodi: z.string(), // should match ProgramStudi enum
});

/**
 * SUPER_ADMIN only - create OPERATOR account
 */
export const createOperator = async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createUserSchema.parse(req.body);
    const hashed = await bcrypt.hash(parsed.password, 10);

    const user = await prisma.user.create({
      data: {
        email: parsed.email,
        username: parsed.username,
        password: hashed,
        role: "OPERATOR",
        prodi: parsed.prodi as any,
      },
    });

    await audit(
      req.user!.userId,
      "CREATE_USER",
      "User",
      String(user.id),
      null,
      { email: user.email, username: user.username, role: user.role }
    );

    logger.info({ userId: req.user!.userId, id: user.id }, "Operator created");

    return ok(
      res,
      "Operator created successfully",
      {
        id: user.id,
        email: user.email,
        username: user.username,
      },
      201
    );
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, err },
      "Failed to create operator"
    );
    return fail(res, err, 400);
  }
};

/**
 * soft-delete user (set deletedAt). Only SUPER_ADMIN.
 */
export const softDeleteUser = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  try {
    const u = await prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await audit(
      req.user!.userId,
      "SOFT_DELETE_USER",
      "User",
      String(id),
      null,
      { deletedAt: u.deletedAt }
    );

    logger.info({ userId: req.user!.userId, id }, "User soft-deleted");

    return ok(res, "User soft-deleted successfully", {
      id,
      deletedAt: u.deletedAt,
    });
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, id, err },
      "Failed to soft-delete user"
    );
    return fail(res, err, 400);
  }
};

/**
 * restore soft-deleted user
 */
export const restoreUser = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  try {
    const u = await prisma.user.update({
      where: { id },
      data: { deletedAt: null },
    });

    await audit(req.user!.userId, "RESTORE_USER", "User", String(id), null, {
      restored: true,
    });

    logger.info({ userId: req.user!.userId, id }, "User restored");

    return ok(res, "User restored successfully", {
      id: u.id,
      username: u.username,
    });
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, id, err },
      "Failed to restore user"
    );
    return fail(res, err, 400);
  }
};

/**
 * SUPER_ADMIN resets OPERATOR password directly
 */
const resetPasswordSchema = z.object({
  newPassword: z.string().min(6),
});

export const adminResetPassword = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);

    const { newPassword } = resetPasswordSchema.parse(req.body);

    const hashed = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({ where: { id }, data: { password: hashed } });

    await audit(
      req.user!.userId,
      "ADMIN_RESET_PASSWORD_OPERATOR",
      "User",
      String(id),
      null,
      { by: req.user!.userId }
    );

    logger.info({ userId: req.user!.userId, id }, "Admin reset user password");
    return ok(res, "Password reset successfully", { id });
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, err },
      "Failed to reset user password"
    );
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

/**
 * ADMIN / SUPER_ADMIN - fetch all OPERATOR users
 */
export const getAllOperators = async (req: AuthRequest, res: Response) => {
  try {
    const data = await prisma.user.findMany({
      where: { role: "OPERATOR", deletedAt: null },
      select: {
        id: true,
        email: true,
        username: true,
        prodi: true,
        deletedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    logger.debug(
      { userId: req.user!.userId, count: data.length },
      "Fetched all operators"
    );
    return ok(res, "Operators fetched successfully", data);
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, err },
      "Failed to fetch operators"
    );
    return fail(res, err, 400);
  }
};

export const updateUser = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  try {
    const { email, username, role, prodi, deletedAt } = req.body;

    const user = await prisma.user.update({
      where: { id },
      data: {
        email,
        username,
        role,
        prodi,
        deletedAt: deletedAt ?? null,
      },
    });

    await audit(req.user!.userId, "UPDATE_USER", "User", String(id), null, {
      updatedFields: { email, username, role, prodi, deletedAt },
    });

    logger.info({ userId: req.user!.userId, id }, "User updated successfully");
    return ok(res, "User updated successfully", user);
  } catch (err: any) {
    logger.error({ userId: req.user!.userId, err }, "Failed to update user");
    return fail(res, err, 400);
  }
};
