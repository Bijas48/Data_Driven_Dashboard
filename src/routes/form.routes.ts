import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { createForm } from "../controllers/form.controller";

const router = Router();

// create form (SUPER_ADMIN)
router.post("/", requireAuth, requireRole("SUPER_ADMIN"), createForm);

export default router;
