import { Router } from "express";
import {
  createChartConfig,
  listChartConfigs,
  getChartWithMetrics,
  updateChartConfig,
  deleteChartConfig,
  getDashboard,
} from "../controllers/chart.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

const router = Router();

// CRUD ChartConfig (SUPER_ADMIN only for create/update/delete)
router.post("/", requireAuth, requireRole("SUPER_ADMIN"), createChartConfig);
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), listChartConfigs);
router.get("/dashboard", requireAuth, requireRole("SUPER_ADMIN"), getDashboard);
router.get(
  "/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  getChartWithMetrics
);
router.put("/:id", requireAuth, requireRole("SUPER_ADMIN"), updateChartConfig);
router.delete(
  "/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  deleteChartConfig
);

export default router;
