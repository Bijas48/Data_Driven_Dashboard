import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { exportAuditLogs, getAuditLogs } from "../controllers/audit.controller";
import { validate } from "../middleware/validation.middleware";
import { exportAuditSchema } from "../utils/validators";

const router = Router();

// Hanya SUPER_ADMIN yang bisa cek audit log
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), getAuditLogs);
router.get(
  "/export",
  requireAuth,
  validate(exportAuditSchema),
  requireRole("SUPER_ADMIN"),
  exportAuditLogs
);

export default router;
