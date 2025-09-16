import { Router } from "express";
import { getSidebar } from "../controllers/sidebar.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

// get sidebar
router.get("/", requireAuth, getSidebar);

export default router;
