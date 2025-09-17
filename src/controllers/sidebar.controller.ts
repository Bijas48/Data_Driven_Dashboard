import { Response } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import prisma from "../prisma/client";
import { logger } from "../utils/logger";
import { fail, ok } from "../utils/response";

export const getSidebar = async (req: AuthRequest, res: Response) => {
  try {
    const sidebars = await prisma.form.findMany({
      where: { deletedAt: null, isActive: true },
      select: {
        id: true,
        title: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    });

    logger.debug({ count: sidebars.length }, "Fetched sidebar");
    return ok(res, "Sidebar fetched successfully", sidebars);
  } catch (err) {
    logger.error({ userId: req.user!.userId, err }, "Failed to fetch sidebar");
    return fail(res, err, 500);
  }
};
