import { Router } from "express";
import { getSoftDeletedData } from "../controllers/deleted.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

const router = Router();

// hanya admin yang boleh akses
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), getSoftDeletedData);

export default router;
