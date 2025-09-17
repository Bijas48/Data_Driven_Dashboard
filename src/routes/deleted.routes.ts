import { Router } from "express";
import {
  getSoftDeletedData,
  deleteHardAllData,
  deleteHardDeletedDataById,
  restoreDeletedDataById,
  restoreAllDeletedData,
} from "../controllers/deleted.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

const router = Router();

// hanya admin yang boleh akses
router.get("/", requireAuth, requireRole("SUPER_ADMIN"), getSoftDeletedData);

router.delete(
  "/hard-delete",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  deleteHardAllData
);

router.delete(
  "/hard-delete/:type/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  deleteHardDeletedDataById
);

router.post(
  "/restore/:type/:id",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  restoreDeletedDataById
);

router.post(
  "/restore-all",
  requireAuth,
  requireRole("SUPER_ADMIN"),
  restoreAllDeletedData
);

export default router;
