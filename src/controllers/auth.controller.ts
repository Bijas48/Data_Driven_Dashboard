import { Request, Response } from "express";
import prisma from "../prisma/client";
import bcrypt from "bcrypt";
import * as jwt from "jsonwebtoken";
import { logger } from "../utils/logger";
import { audit } from "../services/audit.service";
import { fail, ok } from "../utils/response";

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  try {
    logger.debug({ email }, "Login attempt");

    const user = await prisma.user.findFirst({
      where: { email: email },
    });

    if (!user) {
      logger.warn({ email }, "Login failed: user not found");
      return fail(res, new Error("Invalid credentials"), 401);
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      logger.warn({ email }, "Login failed: invalid password");
      return fail(res, new Error("Invalid credentials"), 401);
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not defined");
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role, prodi: user.prodi },
      jwtSecret as jwt.Secret,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1h" } as jwt.SignOptions
    );

    await audit(user.id, "LOGIN", "User", String(user.id), null, {
      message: "User logged in",
    });

    logger.info({ userId: user.id, email }, "User logged in successfully");

    return ok(res, "Login successful", {
      token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        prodi: user.prodi,
      },
    });
  } catch (err) {
    logger.error({ email, err }, "Login error");
    return fail(res, err, 400);
  }
};
