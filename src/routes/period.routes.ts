import express from "express";
import {
  listPeriods,
  createPeriod,
  updatePeriod,
  deletePeriod,
  listActivePeriods,
} from "../controllers/period.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

const router = express.Router();

// === ADMIN Routes ===
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), listPeriods);
router.post("/", requireAuth, requireRole("SUPER_ADMIN"), createPeriod);
router.put("/:id", requireAuth, requireRole("SUPER_ADMIN"), updatePeriod);
router.delete("/:id", requireAuth, requireRole("SUPER_ADMIN"), deletePeriod);

// === OPERATOR Route ===
router.get("/active", requireAuth, listActivePeriods);

export default router;
