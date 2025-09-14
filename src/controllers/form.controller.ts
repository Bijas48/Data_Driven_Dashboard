import { Request, Response } from "express";
import prisma from "../prisma/client";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";
import { z } from "zod";

const createFormSchema = z.object({
  title: z.string().min(1),
  isActive: z.boolean().optional(),
  fields: z.array(
    z.object({
      label: z.string(),
      type: z.string(), // ideally match FieldType enum
      options: z.any().optional(),
      required: z.boolean().optional(),
    })
  ),
  targets: z
    .array(
      z.object({
        valueNumber: z.number().optional(),
        valueString: z.string().optional(),
        satuan: z.string().optional(),
      })
    )
    .optional(),
});

export const createForm = async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createFormSchema.parse(req.body);
    const result = await prisma.form.create({
      data: {
        title: parsed.title,
        isActive: parsed.isActive ?? true,
        fields: { create: parsed.fields as any },
        targets: { create: parsed.targets ?? ([] as any) },
      },
      include: { fields: true, targets: true },
    });
    await audit(
      req.user!.userId,
      "CREATE_FORM",
      "Form",
      String(result.id),
      null,
      result
    );
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? err });
  }
};
