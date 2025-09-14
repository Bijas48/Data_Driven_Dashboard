import { Request, Response } from "express";
import prisma from "../prisma/client";
import bcrypt from "bcrypt";
import * as jwt from "jsonwebtoken";
import { logger } from "../utils/logger";

export const login = async (req: Request, res: Response) => {
  const { usernameOrEmail, password } = req.body;

  try {
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: usernameOrEmail }, { username: usernameOrEmail }],
      },
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not defined");
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      jwtSecret as jwt.Secret,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1h" } as jwt.SignOptions
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err) {
    logger.error({ err }, "Login error");
    res.status(500).json({ message: "Internal server error" });
  }
};
