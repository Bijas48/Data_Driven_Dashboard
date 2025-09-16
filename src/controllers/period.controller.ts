import { Request, Response } from "express";
import prisma from "../prisma/client";
import { fail, ok } from "../utils/response";

// === ADMIN ===

// List semua periode (dengan filter optional)
export async function listPeriods(req: Request, res: Response) {
  try {
    const periods = await prisma.period.findMany({
      orderBy: [{ year: "desc" }, { triwulan: "asc" }],
    });
    return ok(res, "PeriodS fetched successfully", periods);
  } catch (err) {
    return fail(res, err, 500);
  }
}

// Buat periode baru
export async function createPeriod(req: Request, res: Response) {
  try {
    const { year, triwulan, isActive } = req.body;
    const newPeriod = await prisma.period.create({
      data: {
        year: Number(year),
        triwulan,
        isActive: Boolean(isActive),
      },
    });
    return ok(res, "Period created successfully", newPeriod);
  } catch (err) {
    return fail(res, err, 500);
  }
}

// Update periode (misal aktif/nonaktif)
export async function updatePeriod(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { year, triwulan, isActive } = req.body;
    const updated = await prisma.period.update({
      where: { id: Number(id) },
      data: {
        year: year ? Number(year) : undefined,
        triwulan: triwulan || undefined,
        isActive: typeof isActive === "boolean" ? isActive : undefined,
      },
    });
    return ok(res, "Period updated successfully", updated);
  } catch (err) {
    return fail(res, err, 500);
  }
}

// Hapus periode
export async function deletePeriod(req: Request, res: Response) {
  try {
    const { id } = req.params;
    await prisma.period.delete({ where: { id: Number(id) } });
    return ok(res, "Period deleted successfully", id);
  } catch (err) {
    return fail(res, err, 500);
  }
}

// === OPERATOR ===
// Ambil hanya periode aktif untuk dropdown
export async function listActivePeriods(req: Request, res: Response) {
  try {
    const activePeriods = await prisma.period.findMany({
      where: { isActive: true },
      orderBy: [{ year: "desc" }, { triwulan: "asc" }],
    });
    return ok(res, "Active Periods fetched successfully", activePeriods);
  } catch (err) {
    return fail(res, err, 500);
  }
}
