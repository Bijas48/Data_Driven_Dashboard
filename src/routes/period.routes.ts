import express from "express";
import {
  listPeriods,
  createPeriod,
  updatePeriod,
  deletePeriod,
  listActivePeriods,
} from "../controllers/period.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = express.Router();

// === ADMIN Routes ===
router.get("/", requireAuth, listPeriods);
router.post("/", requireAuth, createPeriod);
router.put("/:id", requireAuth, updatePeriod);
router.delete("/:id", requireAuth, deletePeriod);

// === OPERATOR Route ===
router.get("/active", requireAuth, listActivePeriods);

export default router;
