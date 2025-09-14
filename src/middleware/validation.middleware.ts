import { ZodType, ZodObject, ZodRawShape } from "zod";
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
    } catch (err: any) {
      return res.status(400).json({ error: err.errors ?? err.message });
    }
  };
