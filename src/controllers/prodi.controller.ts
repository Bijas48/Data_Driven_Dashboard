import { Response } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { fail, ok } from "../utils/response";
import { logger } from "../utils/logger";

export const getAllProdis = async (req: AuthRequest, res: Response) => {
  try {
    const prodis = ["PGSD", "PGPAUD", "PSTI", "SISTEL", "MKB"];

    return ok(res, "Prodi fetched successfully", { prodis });
  } catch (err) {
    logger.error(err, "Error fetching user stats");
    return fail(res, err, 400);
  }
};
