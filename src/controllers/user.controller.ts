import { Request, Response } from "express";
import prisma from "../prisma/client";
import bcrypt from "bcrypt";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";

const createUserSchema = z.object({
  email: z.string().email(),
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
    res.status(201).json({
      user: { id: user.id, email: user.email, username: user.username },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
    res.json({ ok: true, user: { id: u.id, username: u.username } });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
      "RESET_PASSWORD_ADMIN",
      "User",
      String(id),
      null,
      { by: req.user!.userId }
    );
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
    if (!user) return res.status(404).json({ message: "User not found" });
    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match)
      return res.status(403).json({ message: "Old password incorrect" });
    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });
    await audit(userId, "CHANGE_PASSWORD", "User", String(userId), null, {
      by: userId,
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
    res.json({ data });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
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
    res.json(user);
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};
