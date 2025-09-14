import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth.middleware";

/**
 * requireRole - middleware untuk membatasi akses berdasarkan role
 * @param roles allowed roles (contoh: "SUPER_ADMIN")
 */
export const requireRole = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden - insufficient role" });
    }
    next();
  };
};
