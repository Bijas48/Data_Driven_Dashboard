import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";
import { ok, fail } from "../utils/response";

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

    return ok(res, "Successfully fetched audit logs", { logs, total });
  } catch (err: unknown) {
    return fail(res, err, 400);
  }
};
