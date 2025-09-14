import { ZodType, ZodObject, ZodRawShape, ZodError } from "zod";
import { Request, Response, NextFunction } from "express";

/**
 * validate middleware
 * @param schema ZodObject atau ZodType lainnya
 */
export const validate =
  <T extends ZodRawShape>(schema: ZodObject<T> | ZodType<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = schema.parse({
        ...req.body,
        ...req.params,
        ...req.query,
      });

      // assign parsed data ke req.body agar downstream aman
      req.body = result;

      next();
    } catch (err: unknown) {
      if (err instanceof ZodError) {
        return res.status(400).json({ errors: err.issues });
      }
      return res.status(400).json({ message: (err as Error).message });
    }
  };
