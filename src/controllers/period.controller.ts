import { Response } from "express";
import prisma from "../prisma/client";
import { fail, ok } from "../utils/response";
import { logger } from "../utils/logger";

import { AuthRequest } from "../middleware/auth.middleware";
import { audit } from "../services/audit.service";

// List semua periode (dengan filter optional)
export async function listPeriods(req: AuthRequest, res: Response) {
  try {
    const page = parseInt((req.query.page as string) || "1", 10);
    const limit = parseInt((req.query.limit as string) || "10", 10);
    const skip = (page - 1) * limit;

    const [periods, total] = await Promise.all([
      prisma.period.findMany({
        skip,
        take: limit,
        orderBy: [{ year: "desc" }, { triwulan: "asc" }],
      }),
      prisma.period.count(),
    ]);

    const totalPages = Math.ceil(total / limit);

    logger.debug(
      { userId: req.user!.userId, count: periods.length, page, limit },
      "Fetched paginated periods successfully"
    );

    return ok(res, "Periods fetched successfully", {
      items: periods,
      meta: { page, limit, total, totalPages },
    });
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to fetch periods");
    return fail(res, err, 500);
  }
}

// Buat periode baru
export async function createPeriod(req: AuthRequest, res: Response) {
  try {
    const { year, triwulan, isActive } = req.body;
    const newPeriod = await prisma.period.create({
      data: {
        year: Number(year),
        triwulan,
        isActive: Boolean(isActive),
      },
    });

    await audit(
      req.user!.userId,
      "CREATE_PERIOD",
      "Period",
      String(newPeriod.id),
      null,
      newPeriod
    );

    logger.info(
      { userId: req.user!.userId, id: newPeriod.id },
      "Period created successfully"
    );
    return ok(res, "Period created successfully", newPeriod);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to create period");
    return fail(res, err, 500);
  }
}

// Update periode (misal aktif/nonaktif)
export async function updatePeriod(req: AuthRequest, res: Response) {
  try {
    const { id } = req.params;
    const { year, triwulan, isActive } = req.body;

    const oldPeriod = await prisma.period.findUnique({
      where: { id: Number(id) },
    });

    if (!oldPeriod) {
      logger.warn(
        { userId: req.user!.userId, id },
        "Period not found for update"
      );
      return fail(res, new Error("Period not found"), 404);
    }

    const updated = await prisma.period.update({
      where: { id: Number(id) },
      data: {
        year: year ? Number(year) : undefined,
        triwulan: triwulan || undefined,
        isActive: typeof isActive === "boolean" ? isActive : undefined,
      },
    });

    await audit(
      req.user!.userId,
      "UPDATE_PERIOD",
      "Period",
      id,
      oldPeriod,
      updated
    );

    logger.info(
      { userId: req.user!.userId, id },
      "Period updated successfully"
    );
    return ok(res, "Period updated successfully", updated);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to update period");
    return fail(res, err, 500);
  }
}

// Hapus periode
export async function deletePeriod(req: AuthRequest, res: Response) {
  try {
    const { id } = req.params;

    const oldPeriod = await prisma.period.findUnique({
      where: { id: Number(id) },
    });

    if (!oldPeriod) {
      logger.warn(
        { userId: req.user!.userId, id },
        "Period not found for delete"
      );
      return fail(res, new Error("Period not found"), 404);
    }

    await prisma.period.delete({ where: { id: Number(id) } });

    await audit(
      req.user!.userId,
      "DELETE_PERIOD",
      "Period",
      id,
      oldPeriod,
      null
    );

    logger.info(
      { userId: req.user!.userId, id },
      "Period deleted successfully"
    );
    return ok(res, "Period deleted successfully", id);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to delete period");
    return fail(res, err, 500);
  }
}

// === OPERATOR ===
// Ambil hanya periode aktif untuk dropdown
export async function listActivePeriods(req: AuthRequest, res: Response) {
  try {
    const activePeriods = await prisma.period.findMany({
      where: { isActive: true },
      orderBy: [{ year: "desc" }, { triwulan: "asc" }],
    });

    logger.debug(
      { userId: req.user!.userId, count: activePeriods.length },
      "Fetched active periods successfully"
    );
    return ok(res, "Active Periods fetched successfully", activePeriods);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch active periods"
    );
    return fail(res, err, 500);
  }
}
