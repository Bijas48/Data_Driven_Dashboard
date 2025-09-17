import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";
import { ok, fail } from "../utils/response";
import { json2csv } from "json-2-csv";
import { logger } from "../utils/logger";

export const getAuditLogs = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const sort = (req.query.sort as "asc" | "desc") || "desc";

    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        orderBy: { createdAt: sort },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              role: true,
              prodi: true,
            },
          },
        },
      }),
      prisma.auditLog.count(),
    ]);

    logger.debug(
      {
        userId: req.user!.userId,
        page,
        limit,
        sort,
        fetched: logs.length,
        total,
      },
      "Successfully fetched audit logs"
    );
    return ok(res, "Successfully fetched audit logs", { logs, total });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch audit logs"
    );
    return fail(res, err, 400);
  }
};

// Export all logs as CSV
export const exportAuditLogs = async (req: AuthRequest, res: Response) => {
  try {
    const sort = (req.query.sort as "asc" | "desc") || "desc";
    const range = (req.query.range as string) || "all";
    const from = req.query.from ? new Date(req.query.from as string) : null;
    const to = req.query.to ? new Date(req.query.to as string) : null;

    let where: any = {};

    if (from && to) {
      where.createdAt = { gte: from, lte: to };
    } else if (range === "7d") {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 7);
      where.createdAt = { gte: startDate };
    } else if (range === "30d") {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      where.createdAt = { gte: startDate };
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: sort },
      include: {
        user: {
          select: {
            username: true,
            email: true,
            role: true,
            prodi: true,
          },
        },
      },
    });

    if (logs.length === 0) {
      logger.warn(
        { userId: req.user!.userId, range, from, to },
        "No audit logs found for export"
      );
    }

    const csvData = logs.map((log) => ({
      id: log.id,
      action: log.action,
      table: log.table,
      recordId: log.recordId,
      username: log.user.username,
      email: log.user.email,
      role: log.user.role,
      prodi: log.user.prodi,
      oldValue: JSON.stringify(log.oldValue ?? {}),
      newValue: JSON.stringify(log.newValue ?? {}),
      createdAt: log.createdAt.toISOString(),
    }));

    const csv = await json2csv(csvData, {
      preventCsvInjection: true,
      useDateIso8601Format: true,
    });

    const timestamp = new Date().toISOString().replace(/[:]/g, "-");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="audit-log-${range}-${timestamp}.csv"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");

    logger.info(
      {
        userId: req.user!.userId,
        exported: logs.length,
        sort,
        range,
        from,
        to,
      },
      "Audit logs exported successfully"
    );

    res.status(200).send(csv);
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to exporting audit logs"
    );
    return fail(res, err, 400);
  }
};
