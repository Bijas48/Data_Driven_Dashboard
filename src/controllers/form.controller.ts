import { Response } from "express";
import prisma from "../prisma/client";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";

const createFormSchema = z.object({
  title: z.string().min(1),
  isActive: z.boolean().optional(),
  denominator: z.number().optional(),
  fields: z.array(
    z.object({
      label: z.string(),
      type: z.string(),
      options: z.any().optional(),
      required: z.boolean().optional(),
    })
  ),
  targets: z
    .array(
      z.object({
        valueNumber: z.number().optional(),
        valueString: z.string().optional(),
        satuan: z.string().optional(),
      })
    )
    .optional(),
});

// create form
export const createForm = async (req: AuthRequest, res: Response) => {
  try {
    logger.info("Creating new form");

    const parsed = createFormSchema.parse(req.body);

    const result = await prisma.form.create({
      data: {
        title: parsed.title,
        isActive: parsed.isActive ?? true,
        denominator: parsed.denominator ?? null,
        fields: { create: parsed.fields as any },
        targets: { create: parsed.targets ?? ([] as any) },
      },
      include: { fields: true, targets: true },
    });
    await audit(
      req.user!.userId,
      "CREATE_FORM",
      "Form",
      String(result.id),
      null,
      result
    );

    logger.info(
      { userId: req.user!.userId, formId: result.id },
      "Form created successfully"
    );
    return ok(res, "Form created successfully", result, 201);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to create form");
    return fail(res, err);
  }
};

// get all forms
export const getForms = async (req: AuthRequest, res: Response) => {
  try {
    const forms = await prisma.form.findMany({
      where: { deletedAt: null },
      include: { fields: true, targets: true },
      orderBy: { createdAt: "asc" },
    });

    logger.debug({ count: forms.length }, "Fetched active forms");
    return ok(res, "Forms fetched successfully", forms);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to fetch forms");
    return fail(res, err, 500);
  }
};

// get form by ID
export const getFormById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const form = await prisma.form.findUnique({
      where: { id: Number(id) },
      include: { fields: true, targets: true },
    });

    if (!form) {
      logger.warn({ id }, "Form not found");
      return fail(res, new Error("Form not found"), 404);
    }

    logger.debug({ id }, "Form fetched successfully");
    return ok(res, "Form fetched successfully", form);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch form by id"
    );
    return fail(res, err, 500);
  }
};

// update form
export const updateForm = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const updateSchema = createFormSchema.partial();
    const parsed = updateSchema.parse(req.body);

    const form = await prisma.form.update({
      where: { id: Number(id) },
      data: {
        title: parsed.title,
        isActive: parsed.isActive,
        denominator: parsed.denominator,
        fields: parsed.fields
          ? { deleteMany: {}, create: parsed.fields as any }
          : undefined,
        targets: parsed.targets
          ? { deleteMany: {}, create: parsed.targets as any }
          : undefined,
      },
      include: { fields: true, targets: true },
    });

    await audit(
      req.user!.userId,
      "UPDATE_FORM",
      "Form",
      String(form.id),
      null,
      form
    );

    logger.info({ userId: req.user!.userId, id }, "Form updated successfully");
    return ok(res, "Form updated successfully", form);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to update form");
    return fail(res, err);
  }
};

// soft delete
export const softDeleteForm = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const form = await prisma.form.update({
      where: { id: Number(id) },
      data: { deletedAt: new Date(), isActive: false },
    });

    await audit(req.user!.userId, "SOFT_DELETE_FORM", "Form", id, null, form);

    logger.warn({ userId: req.user!.userId, id }, "Form soft-deleted");
    return ok(res, "Form soft-deleted successfully", form);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to soft-delete form"
    );
    return fail(res, err);
  }
};

// restore
export const restoreForm = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const form = await prisma.form.update({
      where: { id: Number(id) },
      data: { deletedAt: null, isActive: true },
    });

    await audit(req.user!.userId, "RESTORE_FORM", "Form", id, null, form);

    logger.info({ userId: req.user!.userId, id }, "Form restored");
    return ok(res, "Form restored successfully", form);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to restore form");
    return fail(res, err);
  }
};

// get deleted
export const getDeletedForms = async (req: AuthRequest, res: Response) => {
  try {
    const forms = await prisma.form.findMany({
      where: { deletedAt: { not: null } },
      include: { fields: true, targets: true },
      orderBy: { deletedAt: "desc" },
    });

    logger.debug({ count: forms.length }, "Fetched deleted forms");
    return ok(res, "Deleted forms fetched successfully", forms);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch deleted forms"
    );
    return fail(res, err, 500);
  }
};
