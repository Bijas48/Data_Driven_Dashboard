import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { getAuditLogs } from "../controllers/audit.controller";

const router = Router();

// Hanya SUPER_ADMIN yang bisa cek audit log
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), getAuditLogs);

export default router;
