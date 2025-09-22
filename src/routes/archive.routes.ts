import { Router } from "express";
import { getArchivedForms } from "../controllers/archive.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

const router = Router();

// GET /archive/forms?page=1&perPage=10
router.get("/forms", requireAuth, requireRole("SUPER_ADMIN"), getArchivedForms);

export default router;
