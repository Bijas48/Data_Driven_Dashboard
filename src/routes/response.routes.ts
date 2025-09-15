import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import {
  getResponsesByForm,
  submitResponse,
  editResponse,
  reviewResponse,
  softDeleteResponse,
  restoreResponse,
  getResponseHistory,
} from "../controllers/response.controller";

const router = Router();

// SUPER_ADMIN & OPERATOR bisa lihat responses by form
router.get(
  "/form/:formId",
  requireAuth,
  requireRole("SUPER_ADMIN", "OPERATOR"),
  getResponsesByForm
);

// OPERATOR submit
router.post("/", requireAuth, requireRole("OPERATOR"), submitResponse);

// OPERATOR edit if REJECTED
router.put("/:id", requireAuth, requireRole("OPERATOR"), editResponse);

// SUPER_ADMIN review
router.post(
  "/:id/review",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  reviewResponse
);

// Get data
router.get("/:id", requireAuth, requireRole("SUPER_ADMIN"), getResponseHistory);

// SUPER_ADMIN soft-delete / restore response
router.delete(
  "/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  softDeleteResponse
);
router.post(
  "/:id/restore",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  restoreResponse
);

export default router;
