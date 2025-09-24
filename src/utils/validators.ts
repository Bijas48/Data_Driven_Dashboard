import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string(),
});

export const exportAuditSchema = z.object({
  sort: z.enum(["asc", "desc"]).optional().default("desc"),
  filter: z.enum(["all", "7d", "30d"]).optional().default("all"),
});

export const targetSchema = z
  .object({
    fieldId: z.number().nullable().optional(),
    valueNumber: z.coerce.number().nullable().optional(),
    valueString: z.string().nullable().optional(),
    satuan: z.string().nullable().optional(),
    type: z.enum(["NUMERIC", "QUALITATIVE"]),
  })
  .refine(
    (t) => {
      if (t.type === "NUMERIC") return t.valueNumber != null;
      return true;
    },
    {
      message: "valueNumber wajib diisi untuk target numeric",
      path: ["valueNumber"],
    }
  )
  .refine(
    (t) => {
      if (t.type === "QUALITATIVE") return t.fieldId != null && !!t.valueString;
      return true;
    },
    {
      message: "fieldId dan valueString wajib diisi untuk target kualitatif",
      path: ["fieldId"],
    }
  );

export const fieldSchema = z.object({
  id: z.number().optional(),
  label: z.string(),
  type: z.string(),
  options: z.any().optional(),
  required: z.boolean().optional(),
  isMetric: z.boolean().optional().default(false),
});

export const baseFormSchema = z.object({
  title: z.string().min(1),
  isActive: z.boolean().optional(),
  denominator: z.coerce.number().nullable().optional(),
  fields: z.array(fieldSchema),
  targets: z.array(targetSchema).optional(),
  aggregation: z
    .enum(["COUNT", "SUM", "TARGET_MATCH", "RATIO"])
    .optional()
    .default("COUNT"),
  isCumulative: z.boolean().optional().default(false),
});

// untuk create
export const createFormSchema = baseFormSchema;

// untuk update (semua field opsional, tapi tetap pakai rules dari atas)
export const updateFormSchema = baseFormSchema.partial();
