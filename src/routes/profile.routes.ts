import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { changePassword, getUserStat } from "../controllers/profile.controller";

const router = Router();

// change own password (any authenticated user)
router.post("/me/change-password", requireAuth, changePassword);

// fetch user stats
router.get("/me/stats", requireAuth, getUserStat);

export default router;
