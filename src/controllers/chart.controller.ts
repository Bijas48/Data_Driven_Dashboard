import { Request, Response } from "express";
import prisma from "../prisma/client";
import { logger } from "../utils/logger";
import { ok, fail } from "../utils/response";
import {
  buildChartPayloadForChartConfig,
  buildDashboardPayload,
} from "../services/chart.service";
import eventBus from "../utils/eventBus";

// create
export const createChartConfig = async (req: Request, res: Response) => {
  try {
    const {
      formId,
      type,
      title,
      priority = 0,
      highlighted = false,
      meta,
    } = req.body;
    const created = await prisma.chartConfig.create({
      data: {
        formId: Number(formId),
        type,
        title,
        priority: Number(priority),
        highlighted: Boolean(highlighted),
        meta,
      },
    });

    // notify SSE subscribers
    eventBus.emit("chartUpdate", {
      type: "chartConfigChanged",
      chartConfigId: created.id,
    });

    return ok(res, "ChartConfig created", created, 201);
  } catch (err) {
    logger.error({ err }, "Failed to create chart config");
    return fail(res, err, 500);
  }
};

export const listChartConfigs = async (req: Request, res: Response) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [configs, total] = await prisma.$transaction([
      prisma.chartConfig.findMany({
        where: { deletedAt: null },
        include: {
          form: { select: { id: true, title: true, denominator: true } },
        },
        orderBy: [{ highlighted: "desc" }, { priority: "asc" }],
        skip,
        take: limit,
      }),
      prisma.chartConfig.count({ where: { deletedAt: null } }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return ok(res, "ChartConfigs fetched", {
      items: configs,
      meta: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    logger.error({ err }, "Failed to list chart configs");
    return fail(res, err, 500);
  }
};

export const getChartWithMetrics = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const payload = await buildChartPayloadForChartConfig(id);
    if (!payload) return fail(res, new Error("ChartConfig not found"), 404);
    return ok(res, "Chart payload", payload);
  } catch (err) {
    logger.error({ err }, "Failed to get chart payload");
    return fail(res, err, 500);
  }
};

export const updateChartConfig = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const updated = await prisma.chartConfig.update({
      where: { id },
      data: req.body,
    });

    eventBus.emit("chartUpdate", {
      type: "chartConfigChanged",
      chartConfigId: id,
    });

    return ok(res, "ChartConfig updated", updated);
  } catch (err) {
    logger.error({ err }, "Failed to update chart config");
    return fail(res, err, 500);
  }
};

export const deleteChartConfig = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const deleted = await prisma.chartConfig.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    eventBus.emit("chartUpdate", {
      type: "chartConfigChanged",
      chartConfigId: id,
    });

    return ok(res, "ChartConfig soft-deleted", deleted);
  } catch (err) {
    logger.error({ err }, "Failed to delete chart config");
    return fail(res, err, 500);
  }
};

// helper: build full dashboard payload
export const getDashboard = async (req: Request, res: Response) => {
  try {
    const payload = await buildDashboardPayload();
    return ok(res, "Dashboard payload", payload);
  } catch (err) {
    logger.error({ err }, "Failed to build dashboard");
    return fail(res, err, 500);
  }
};
