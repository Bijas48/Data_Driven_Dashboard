import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string(),
});

export const exportAuditSchema = z.object({
  sort: z.enum(["asc", "desc"]).optional().default("desc"),
  filter: z.enum(["all", "7d", "30d"]).optional().default("all"),
});
