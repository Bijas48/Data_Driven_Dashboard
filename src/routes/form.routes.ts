import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import {
  createForm,
  getForms,
  getFormById,
  updateForm,
  softDeleteForm,
  restoreForm,
  getDeletedForms,
} from "../controllers/form.controller";

const router = Router();

// get all deleted forms (SUPER_ADMIN only)
router.get(
  "/deleted",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  getDeletedForms
);

// get all forms (accessible by SUPER_ADMIN & OPERATOR)
router.get("/", requireAuth, getForms);

// get single form by ID
router.get("/:id", requireAuth, getFormById);

// create form (SUPER_ADMIN)
router.post("/", requireAuth, requireRole("SUPER_ADMIN"), createForm);

// update form (SUPER_ADMIN only)
router.put("/:id", requireAuth, requireRole("SUPER_ADMIN"), updateForm);

// soft delete form (SUPER_ADMIN only)
router.delete("/:id", requireAuth, requireRole("SUPER_ADMIN"), softDeleteForm);

// restore form (SUPER_ADMIN only)
router.patch(
  "/:id/restore",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  restoreForm
);

export default router;
