import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import {
  createOperator,
  softDeleteUser,
  restoreUser,
  adminResetPassword,
  changePassword,
  getAllOperators,
  updateUser,
} from "../controllers/user.controller";

const router = Router();

// create operator
router.post("/users", requireAuth, requireRole("SUPER_ADMIN"), createOperator);

// soft-delete / restore user
router.delete(
  "/users/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  softDeleteUser
);
router.post(
  "/users/:id/restore",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  restoreUser
);

// admin reset password
router.post(
  "/users/:id/reset-password",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  adminResetPassword
);

// change own password (any authenticated user)
router.post("/me/change-password", requireAuth, changePassword);

// fetch all operators
router.get(
  "/users/operators",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  getAllOperators
);

// Update Operator by ID
router.put("/users/:id", requireAuth, requireRole("SUPER_ADMIN"), updateUser);

export default router;
