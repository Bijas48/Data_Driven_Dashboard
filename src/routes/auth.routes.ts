import { Router } from "express";
import { login } from "../controllers/auth.controller";
import { validate } from "../middleware/validation.middleware";
import { loginSchema } from "../utils/validators";

const router = Router();

router.post("/login", validate(loginSchema), login);

export default router;
