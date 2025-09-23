import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import {
  exportArchivedForm,
  exportResponsesByForm,
} from "../controllers/export.controller";

const router = Router();

router.get(
  "/responses/form/:formId",
  requireAuth,
  requireRole("SUPER_ADMIN", "OPERATOR"),
  exportResponsesByForm
);

router.get(
  "/forms/:formId/export",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  exportArchivedForm
);

export default router;
