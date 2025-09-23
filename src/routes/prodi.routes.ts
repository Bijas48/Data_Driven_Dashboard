import { Router } from "express";
import { getAllProdis } from "../controllers/prodi.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

// GET /api/prodis
router.get("/", requireAuth, getAllProdis);

export default router;
