import { json2csv } from "json-2-csv";
import { AuthRequest } from "../middleware/auth.middleware";
import prisma from "../prisma/client";
import { fail } from "../utils/response";
import { Response } from "express";
import { logger } from "../utils/logger";
import { audit } from "../services/audit.service";

export const exportResponsesByForm = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const formId = Number(req.params.formId);
    const userId = req.user!.userId;

    const form = await prisma.form.findUnique({
      where: { id: formId, deletedAt: null },
      include: { fields: true },
    });
    if (!form) return fail(res, new Error("Form not found"), 404);

    const responses = await prisma.response.findMany({
      where: { formId, deletedAt: null, status: "ACCEPTED" },
      include: { submittedBy: true, period: true },
    });

    if (!responses.length) {
      return fail(res, new Error("No accepted responses to export"), 404);
    }

    await audit(
      userId,
      "EXPORT_FORM_RESPONSES",
      "Response",
      String(formId),
      null,
      { count: responses.length, format: "csv" }
    );

    // mapping id field → label
    const fieldMap = Object.fromEntries(
      form.fields.map((f) => [String(f.id), f.label])
    );

    const csvData = responses.map((resp) => {
      const row: Record<string, any> = {
        Period: `${resp.period.year}-${resp.period.triwulan}`,
        Prodi: resp.prodi,
      };

      // masukkan field dinamis
      for (const [id, value] of Object.entries(resp.data ?? {})) {
        if (fieldMap[id]) {
          row[fieldMap[id]] = value;
        }
      }

      return row;
    });

    // konversi JSON → CSV
    const csv = await json2csv(csvData);

    // kirim file CSV
    const now = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="iku_${formId}_${now}.csv"`
    );
    res.status(200).send(csv);
  } catch (err) {
    logger.error({ err }, "Failed to export CSV");
    return fail(res, err, 500);
  }
};

export const exportArchivedForm = async (req: AuthRequest, res: Response) => {
  try {
    const formId = Number(req.params.formId);
    const userId = req.user!.userId;

    // hanya cari form yang sudah non-aktif / dihapus
    const form = await prisma.form.findFirst({
      where: {
        id: formId,
        OR: [{ isActive: false }, { deletedAt: { not: null } }],
      },
      include: { fields: true },
    });

    if (!form) return fail(res, new Error("Archived form not found"), 404);

    const responses = await prisma.response.findMany({
      where: { formId, deletedAt: null, status: "ACCEPTED" },
      include: {
        submittedBy: true,
        reviewedBy: true,
        period: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!responses.length) {
      return fail(res, new Error("No accepted responses to export"), 404);
    }

    await audit(
      userId,
      "EXPORT_ARCHIVED_FORM",
      "Response",
      String(formId),
      null,
      { count: responses.length, format: "csv" }
    );

    // mapping id field → label
    const fieldMap = Object.fromEntries(
      form.fields.map((f) => [String(f.id), f.label])
    );

    const csvData = responses.map((resp) => {
      const row: Record<string, any> = {
        Period: `${resp.period.year}-${resp.period.triwulan}`,
        Prodi: resp.prodi,
        Reviewer: resp.reviewedBy?.email ?? "-",
        Catatan: resp.reviewNote ?? "-",
      };

      // field dinamis
      for (const [id, value] of Object.entries(resp.data ?? {})) {
        if (fieldMap[id]) {
          row[fieldMap[id]] = value;
        }
      }

      return row;
    });

    const csv = await json2csv(csvData);

    const now = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="iku_archived_${formId}_${now}.csv"`
    );
    res.status(200).send(csv);
  } catch (err) {
    logger.error({ err }, "Failed to export archived CSV");
    return fail(res, err, 500);
  }
};
