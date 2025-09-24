import { Response } from "express";
import prisma from "../prisma/client";
import { audit } from "../services/audit.service";
import {
  notifyAllSuperAdmins,
  notifyUser,
} from "../services/notification.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";
import eventBus from "../utils/eventBus";
import { Prisma } from "../../generated/prisma";

type RecursiveResponse = {
  id: number;
  formId: number;
  submittedById: number;
  prodi: string;
  data: any;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  reviewNote: string | null;
  reviewedById: number | null;
  reviewedAt: Date | null;
  revisionOfId: number | null;
  revisions: RecursiveResponse[];
};

// get all responses grouped by form
export const getResponsesByForm = async (req: AuthRequest, res: Response) => {
  try {
    const formId = Number(req.params.formId);
    const userId = req.user!.userId;
    const role = req.user!.role;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const sortBy = String(req.query.sortBy || "createdAt");
    const sortOrder = String(req.query.sortOrder || "desc") as "asc" | "desc";

    const { year, triwulan, search } = req.query;
    const prodis = req.query.prodis;
    const statuses = req.query.statuses;

    const periods =
      (req.query.periods as string)?.split(",").map((p) => p.trim()) || [];

    const allowedSortFields = ["createdAt", "prodi", "status", "period"];
    const orderByField = allowedSortFields.includes(sortBy)
      ? sortBy
      : "createdAt";

    const form = await prisma.form.findUnique({
      where: { id: formId, deletedAt: null },
      include: { fields: true, targets: true },
    });
    if (!form) return fail(res, new Error("Form not found"), 404);

    const whereCondition: any = { formId, deletedAt: null };

    if (role === "OPERATOR") {
      whereCondition.submittedById = userId;
    }

    if (year && triwulan) {
      whereCondition.period = {
        year: Number(year),
        triwulan: String(triwulan),
      };
    }

    if (prodis) {
      const prodiArr = Array.isArray(prodis)
        ? prodis
        : String(prodis).split(",");
      whereCondition.prodi = { in: prodiArr };
    }

    let periodIds: number[] = [];
    if (periods.length > 0) {
      const foundPeriods = await prisma.period.findMany({
        where: {
          OR: periods.map((p) => {
            const [yearStr, triwulan] = p.split("-").map((s) => s.trim());
            return {
              year: Number(yearStr),
              triwulan: triwulan as any,
            };
          }),
        },
      });

      periodIds = foundPeriods.map((p) => p.id);
    }

    if (periodIds.length > 0) {
      whereCondition.periodId = { in: periodIds };
    }

    if (statuses) {
      const statusArr = Array.isArray(statuses)
        ? statuses
        : String(statuses).split(",");
      whereCondition.status = { in: statusArr };
    }

    let orderBy: any;
    if (orderByField === "period") {
      orderBy = [
        { period: { year: sortOrder } },
        { period: { triwulan: sortOrder } },
        { createdAt: "desc" },
      ];
    } else {
      orderBy = [{ [orderByField]: sortOrder }, { createdAt: "desc" }];
    }

    let responses;
    let total;

    if (search) {
      const searchTerm = `%${String(search)}%`;

      const baseSql = Prisma.sql`
        FROM "Response" r
        LEFT JOIN "User" u ON r."submittedById" = u.id
        LEFT JOIN "Form" f ON r."formId" = f.id
        WHERE r."formId" = ${formId}
          AND r."deletedAt" IS NULL
          ${
            whereCondition.status
              ? Prisma.sql`AND r.status = ANY(${whereCondition.status.in})`
              : Prisma.empty
          }
          ${
            whereCondition.periodId
              ? Prisma.sql`AND r."periodId" = ANY(${whereCondition.periodId.in})`
              : Prisma.empty
          }
          ${
            whereCondition.prodi
              ? Prisma.sql`AND r.prodi = ANY(${whereCondition.prodi.in})`
              : Prisma.empty
          }
          AND (
            u.name ILIKE ${searchTerm}
            OR u.email ILIKE ${searchTerm}
            OR f.title ILIKE ${searchTerm}
            OR r.data::text ILIKE ${searchTerm}
          )
      `;

      responses = await prisma.$queryRaw<any[]>`
        SELECT r.*, u.name as "submittedByName", u.email as "submittedByEmail"
        ${baseSql}
        ORDER BY r."createdAt" DESC
        LIMIT ${limit} OFFSET ${skip}
      `;

      const countRes = await prisma.$queryRaw<{ count: number }[]>`
        SELECT COUNT(*)::int as count
        ${baseSql}
      `;
      total = countRes[0]?.count ?? 0;
    } else {
      [responses, total] = await prisma.$transaction([
        prisma.response.findMany({
          where: whereCondition,
          include: {
            form: { select: { id: true, title: true, fields: true } },
            submittedBy: { select: { id: true, email: true, name: true } },
            reviewedBy: { select: { id: true, email: true, name: true } },
            period: true,
          },
          orderBy,
          skip,
          take: limit,
        }),
        prisma.response.count({ where: whereCondition }),
      ]);
    }

    const latestResponses = responses.filter(
      (resp) =>
        !responses.some(
          (other) => other.revisionOfId === resp.id && other.deletedAt === null
        )
    );

    const totalPages = Math.ceil(total / limit);

    return ok(res, "Latest responses fetched successfully", {
      form,
      items: latestResponses,
      meta: { page, limit, total, totalPages },
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch responses by form"
    );
    return fail(res, err, 500);
  }
};

const submitSchema = z.object({
  formId: z.number(),
  data: z.any(),
  periodId: z.number(),
});

export const submitResponse = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const userProdi = req.user!.prodi;
    const payload = submitSchema.parse(req.body);

    if (!userProdi) {
      logger.warn({ userId: req.user!.userId }, "User tidak memiliki prodi");
      return fail(res, new Error("User tidak memiliki prodi"), 400);
    }

    const period = await prisma.period.findUnique({
      where: { id: payload.periodId },
    });
    if (!period || !period.isActive) {
      logger.warn(
        { userId: req.user!.userId, periodId: payload.periodId },
        "Periode tidak valid atau tidak aktif"
      );
      return fail(res, new Error("Periode tidak valid atau tidak aktif"), 400);
    }

    const created = await prisma.response.create({
      data: {
        formId: payload.formId,
        periodId: payload.periodId,
        submittedById: userId,
        prodi: userProdi,
        data: payload.data,
        status: "SUBMITTED",
      },
    });

    await audit(
      userId,
      "SUBMIT_RESPONSE",
      "Response",
      String(created.id),
      null,
      created
    );

    await notifyAllSuperAdmins(
      `Ada data baru di ${payload.formId} dari prodi ${userProdi}`,
      created.id
    );

    eventBus.emit("chartUpdate", {
      type: "chartUpdate",
      formId: payload.formId,
    });

    logger.info(
      { userId: req.user!.userId, responseId: created.id },
      "Response submitted"
    );
    return ok(res, "Response submitted successfully", created, 201);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to submit response"
    );
    return fail(res, err);
  }
};

// edit response (only REJECTED)
const editSchema = z.object({
  data: z.any(),
});

export const editResponse = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const id = Number(req.params.id);
    const payload = editSchema.parse(req.body);

    const original = await prisma.response.findUnique({ where: { id } });

    if (!original) {
      logger.warn({ userId: req.user!.userId, id }, "Response not found");
      return fail(res, new Error("Response not found"), 404);
    }

    if (original.submittedById !== userId) {
      logger.warn({ userId, id }, "Forbidden edit attempt");
      return fail(res, new Error("Forbidden"), 403);
    }

    if (original.status !== "REJECTED") {
      logger.warn(
        { userId: req.user!.userId, id },
        "Edit denied: status not REJECTED"
      );
      return fail(res, new Error("Cannot edit unless rejected"), 400);
    }

    // buat response baru sebagai hasil revisi
    const newResponse = await prisma.response.create({
      data: {
        formId: original.formId,
        periodId: original.periodId,
        submittedById: userId,
        prodi: original.prodi,
        data: payload.data,
        status: "SUBMITTED",
        revisionOfId: original.id, //  link ke response lama
      },
    });

    await audit(
      userId,
      "EDIT_RESPONSE_RESUBMIT",
      "Response",
      String(newResponse.id),
      original,
      newResponse
    );
    await notifyAllSuperAdmins(
      `Response id ${newResponse.id} direvisi dari ${original.id} dan disubmit ulang`,
      newResponse.id
    );

    logger.info(
      { userId: req.user!.userId, id: newResponse.id, parent: original.id },
      "Response resubmitted after edit"
    );
    return ok(res, "Response edited and resubmitted successfully", newResponse);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to edit response");
    return fail(res, err);
  }
};

// soft delete response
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
      {
        deletedAt: r.deletedAt,
      }
    );

    logger.warn({ userId: req.user!.userId, id }, "Response soft-deleted");
    return ok(res, "Response soft-deleted successfully", r);
  } catch (err) {
    logger.error({ err }, "Failed to soft-delete response");
    return fail(res, err);
  }
};

// restore response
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
      {
        restored: true,
      }
    );

    logger.info({ userId: req.user!.userId, id }, "Response restored");
    return ok(res, "Response restored successfully", r);
  } catch (err) {
    logger.error({ err }, "Failed to restore response");
    return fail(res, err);
  }
};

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

    if (!r) {
      logger.warn(
        { userId: req.user!.userId, id },
        "Response not found for review"
      );
      return fail(res, new Error("Response not found"), 404);
    }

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

    await notifyUser(
      r.submittedById,
      `Response id ${id} status berubah jadi ${payload.status}`,
      id
    );

    if (payload.status === "ACCEPTED") {
      eventBus.emit("chartUpdate", {
        type: "chartUpdate",
        formId: updated.formId,
      });
    }

    logger.info(
      { userId: req.user!.userId, id, status: payload.status },
      "Response reviewed"
    );
    return ok(
      res,
      `Response reviewed: status set to ${payload.status}`,
      updated
    );
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to review response"
    );
    return fail(res, err);
  }
};

// get revisions of a response
async function getResponseWithRevisions(
  id: number
): Promise<RecursiveResponse | null> {
  const response = await prisma.response.findUnique({
    where: { id },
    include: {
      revisions: true, // pastikan ada relasi `revisions` di schema
    },
  });

  if (!response) return null;

  const children: (RecursiveResponse | null)[] = await Promise.all(
    response.revisions.map((rev) => getResponseWithRevisions(rev.id))
  );

  return {
    ...response,
    revisions: children.filter((c): c is RecursiveResponse => c !== null),
  };
}

export const getResponseHistory = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    logger.debug({ userId: req.user!.userId, id }, "Fetching response history");

    const response = await getResponseWithRevisions(id);

    if (!response) {
      logger.warn(
        { userId: req.user!.userId, id },
        "Response not found for history"
      );
      return fail(res, new Error("Response not found"), 404);
    }

    logger.debug({ userId: req.user!.userId, id }, "Response history fetched");
    return ok(res, "Response history fetched successfully", response);
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, err },
      "Failed to fetch response history"
    );
    return fail(res, err);
  }
};
