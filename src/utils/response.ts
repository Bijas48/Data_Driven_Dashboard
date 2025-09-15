import { Response } from "express";
import { ZodError } from "zod";

/**
 * Helper untuk kirim response sukses
 */
export const ok = (
  res: Response,
  message: string,
  data: any = null,
  status = 200
) => {
  return res.status(status).json({
    success: true,
    message,
    data,
  });
};

/**
 * Helper untuk kirim response error
 * Konsisten dengan validation.middleware.ts
 */
export const fail = (res: Response, err: unknown, status = 400) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ errors: err.issues });
  }
  return res.status(status).json({ message: (err as Error).message });
};
