import { Request, Response } from "express";
import prisma from "../prisma/client";
import { audit } from "../services/audit.service";
import {
  notifyAllSuperAdmins,
  notifyUser,
} from "../services/notification.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";

const submitSchema = z.object({
  formId: z.number(),
  prodi: z.string(),
  data: z.any(),
});

export const submitResponse = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const payload = submitSchema.parse(req.body);
    const created = await prisma.response.create({
      data: {
        formId: payload.formId,
        submittedById: userId,
        prodi: payload.prodi as any,
        data: payload.data,
        status: "SUBMITTED",
      },
    });
    // audit + notify admins
    await audit(
      userId,
      "SUBMIT_RESPONSE",
      "Response",
      String(created.id),
      null,
      created
    );
    await notifyAllSuperAdmins(
      `Ada data baru di form id ${payload.formId} dari prodi ${payload.prodi}`,
      created.id
    );
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};

/**
 * Edit response: only owner and only if status is REJECTED
 */
const editSchema = z.object({
  data: z.any(),
});

export const editResponse = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const id = Number(req.params.id);
    const payload = editSchema.parse(req.body);
    const r = await prisma.response.findUnique({ where: { id } });
    if (!r) return res.status(404).json({ message: "Not found" });
    if (r.submittedById !== userId)
      return res.status(403).json({ message: "Forbidden" });
    if (r.status !== "REJECTED")
      return res.status(400).json({ message: "Cannot edit unless rejected" });

    const updated = await prisma.response.update({
      where: { id },
      data: {
        data: payload.data,
        status: "SUBMITTED", // resubmit
        reviewNote: null,
        reviewedById: null,
        reviewedAt: null,
      },
    });
    await audit(
      userId,
      "EDIT_RESPONSE_RESUBMIT",
      "Response",
      String(id),
      r,
      updated
    );
    // notify admins again
    await notifyAllSuperAdmins(
      `Response id ${id} direvisi dan disubmit ulang`,
      id
    );
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};

/**
 * Soft-delete response (SUPER_ADMIN) and restore
 */
export const softDeleteResponse = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const r = await prisma.response.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await audit(
      req.user!.userId,
      "SOFT_DELETE_RESPONSE",
      "Response",
      String(id),
      null,
      { deletedAt: r.deletedAt }
    );
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};

export const restoreResponse = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const r = await prisma.response.update({
      where: { id },
      data: { deletedAt: null },
    });
    await audit(
      req.user!.userId,
      "RESTORE_RESPONSE",
      "Response",
      String(id),
      null,
      { restored: true }
    );
    res.json({ ok: true, response: r });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};

/**
 * Review endpoint (SUPER_ADMIN)
 * body: { status: "REVIEW"|"ACCEPTED"|"REJECTED", reviewNote?: string }
 */
const reviewSchema = z.object({
  status: z.enum(["REVIEW", "ACCEPTED", "REJECTED"]),
  reviewNote: z.string().optional(),
});

export const reviewResponse = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const id = Number(req.params.id);
    const payload = reviewSchema.parse(req.body);
    const r = await prisma.response.findUnique({ where: { id } });
    if (!r) return res.status(404).json({ message: "Response not found" });

    const updated = await prisma.response.update({
      where: { id },
      data: {
        status: payload.status,
        reviewNote: payload.reviewNote ?? null,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
    });

    await audit(adminId, "REVIEW_RESPONSE", "Response", String(id), r, updated);
    // notify owner
    await notifyUser(
      r.submittedById,
      `Response id ${id} status berubah jadi ${payload.status}`,
      id
    );

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};
