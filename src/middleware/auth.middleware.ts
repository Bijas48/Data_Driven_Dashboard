import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { ProgramStudi } from "../../generated/prisma";

export interface AuthRequest extends Request {
  user?: { userId: number; role: string; prodi: ProgramStudi };
}

const JWT_SECRET = process.env.JWT_SECRET || "changeme";

export const requireAuth = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer "))
    return res.status(401).json({ message: "Unauthorized" });

  const token = header.split(" ")[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      userId: payload.userId,
      role: payload.role,
      prodi: payload.prodi,
    };
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};
