import { Response } from "express";
import prisma from "../prisma/client";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";
import { FieldType } from "../../generated/prisma";
import { createFormSchema, updateFormSchema } from "../utils/validators";

// create form
export const createForm = async (req: AuthRequest, res: Response) => {
  try {
    logger.info("Creating new form");

    const parsed = createFormSchema.parse(req.body);

    const result = await prisma.$transaction(async (prisma) => {
      // 1. Buat Form
      const form = await prisma.form.create({
        data: {
          title: parsed.title,
          isActive: parsed.isActive ?? true,
          denominator: parsed.denominator ?? null,
          aggregation: parsed.aggregation ?? "COUNT",
          isCumulative: parsed.isCumulative ?? false,
        },
      });

      // 2. Buat Fields satu per satu supaya bisa dapat ID
      const fields = await Promise.all(
        parsed.fields.map((field) =>
          prisma.field.create({
            data: {
              formId: form.id,
              label: field.label,
              type: field.type as FieldType,
              options: field.options ?? null,
              required: field.required ?? false,
              isMetric: field.isMetric ?? false,
            },
          })
        )
      );

      // 3. Pemetaan index → fieldId DB
      const fieldIdMap = fields.map((f, index) => ({
        index,
        id: f.id,
      }));

      // 4. Buat Targets (mapping index ke id field DB)
      const targets =
        parsed.targets && parsed.targets.length > 0
          ? await prisma.target.createMany({
              data: parsed.targets.map((t) => ({
                formId: form.id,
                fieldId:
                  t.type === "QUALITATIVE" && t.fieldId != null
                    ? fieldIdMap.find((m) => m.index === t.fieldId)?.id ?? null
                    : null,
                valueNumber: t.type === "NUMERIC" ? t.valueNumber : null,
                valueString: t.type === "QUALITATIVE" ? t.valueString : null,
                satuan: t.satuan ?? null,
                type: t.type,
              })),
            })
          : null;

      return { form, fields, targets };
    });

    await audit(
      req.user!.userId,
      "CREATE_FORM",
      "Form",
      String(result.form.id),
      null,
      result.form
    );

    logger.info(
      { userId: req.user!.userId, formId: result.form.id },
      "Form created successfully"
    );
    return ok(res, "Form created successfully", result.form, 201);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to create form");
    return fail(res, err);
  }
};

// get all forms
export const getForms = async (req: AuthRequest, res: Response) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [forms, total] = await Promise.all([
      prisma.form.findMany({
        where: { deletedAt: null },
        include: { fields: true, targets: true },
        orderBy: { createdAt: "asc" },
        skip,
        take: limit,
      }),
      prisma.form.count({
        where: { deletedAt: null },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    logger.debug(
      { count: forms.length, page, totalPages },
      "Fetched paginated forms"
    );
    return ok(res, "Forms fetched successfully", {
      items: forms,
      meta: { page, limit, total, totalPages },
    });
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
    const parsed = updateFormSchema.parse(req.body);

    const form = await prisma.$transaction(async (prisma) => {
      const updatedForm = await prisma.form.update({
        where: { id: Number(id) },
        data: {
          title: parsed.title,
          isActive: parsed.isActive,
          denominator: parsed.denominator,
          aggregation: parsed.aggregation ?? "COUNT",
          isCumulative: parsed.isCumulative ?? false,
        },
      });

      if (parsed.fields !== undefined) {
        const existingFields = await prisma.field.findMany({
          where: { formId: updatedForm.id },
        });

        const incoming = parsed.fields;

        for (const f of incoming) {
          if ((f as any).id) {
            await prisma.field.update({
              where: { id: (f as any).id },
              data: {
                label: f.label,
                type: f.type as FieldType,
                options: f.options ?? null,
                required: f.required ?? false,
                isMetric: f.isMetric ?? false,
              },
            });
          } else {
            await prisma.field.create({
              data: {
                formId: updatedForm.id,
                label: f.label,
                type: f.type as FieldType,
                options: f.options ?? null,
                required: f.required ?? false,
                isMetric: f.isMetric ?? false,
              },
            });
          }
        }

        const incomingIds = incoming
          .map((f) => (f as any).id)
          .filter((id) => id !== undefined);

        await prisma.field.deleteMany({
          where: {
            formId: updatedForm.id,
            id: { notIn: incomingIds },
          },
        });
      }

      await prisma.target.deleteMany({ where: { formId: updatedForm.id } });
      if (parsed.targets && parsed.targets.length > 0) {
        await prisma.target.createMany({
          data: parsed.targets.map((t) => ({
            formId: updatedForm.id,
            fieldId:
              t.type === "QUALITATIVE" && t.fieldId != null ? t.fieldId : null,
            valueNumber: t.type === "NUMERIC" ? t.valueNumber : null,
            valueString: t.type === "QUALITATIVE" ? t.valueString : null,
            satuan: t.satuan ?? null,
            type: t.type,
          })),
        });
      }

      return updatedForm;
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
