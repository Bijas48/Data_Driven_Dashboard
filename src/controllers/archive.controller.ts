import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/auth.middleware";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";

type RecursiveResponse = {
  id: number;
  formId: number;
  submittedById: number;
  prodi: string;
  data: any;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  reviewNote: string | null;
  reviewedById: number | null;
  reviewedAt: Date | null;
  revisionOfId: number | null;
  period: any;
  submittedBy: { id: number; email: string; name: string } | null;
  reviewedBy: { id: number; email: string; name: string } | null;
  revisions: RecursiveResponse[];
};

async function getResponseWithRevisions(
  id: number
): Promise<RecursiveResponse | null> {
  const response = await prisma.response.findUnique({
    where: { id },
    include: {
      submittedBy: { select: { id: true, email: true, name: true } },
      reviewedBy: { select: { id: true, email: true, name: true } },
      period: true,
      revisions: true,
    },
  });

  if (!response) return null;

  const children: (RecursiveResponse | null)[] = await Promise.all(
    response.revisions.map((rev) => getResponseWithRevisions(rev.id))
  );

  return {
    ...response,
    revisions: children.filter((c): c is RecursiveResponse => c !== null),
  };
}

export const getArchivedForms = async (req: AuthRequest, res: Response) => {
  try {
    const page = Number(req.query.page) || 1;
    const perPage = Number(req.query.perPage) || 10;
    const skip = (page - 1) * perPage;

    const [forms, total] = await prisma.$transaction([
      prisma.form.findMany({
        where: {
          OR: [{ isActive: false }, { deletedAt: { not: null } }],
        },
        include: {
          fields: true,
          targets: true,
          responses: {
            where: { deletedAt: null },
            include: {
              submittedBy: { select: { id: true, email: true, name: true } },
              reviewedBy: { select: { id: true, email: true, name: true } },
              period: true,
              revisions: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: perPage,
      }),
      prisma.form.count({
        where: {
          OR: [{ isActive: false }, { deletedAt: { not: null } }],
        },
      }),
    ]);

    // proses tiap form: ambil hanya latest response + chain revisinya
    const processedForms = await Promise.all(
      forms.map(async (form) => {
        const responses = form.responses;

        // ambil hanya response yang tidak punya revisi lebih lanjut
        const latestResponses = responses.filter(
          (resp) =>
            !responses.some(
              (other) =>
                other.revisionOfId === resp.id && other.deletedAt === null
            )
        );

        // lengkapi dengan chain revisinya
        const responsesWithRevisions = await Promise.all(
          latestResponses.map((resp) => getResponseWithRevisions(resp.id))
        );

        return {
          ...form,
          responses: responsesWithRevisions.filter((r) => r !== null),
        };
      })
    );

    const totalPages = Math.ceil(total / perPage);

    logger.debug(
      { page, perPage, count: processedForms.length, total },
      "Fetched archived forms with revision chains"
    );

    return ok(res, "Archived forms fetched successfully", {
      items: processedForms,
      meta: {
        page,
        limit: perPage,
        total,
        totalPages,
      },
    });
  } catch (err) {
    logger.error(
      { userId: req.user?.userId, err },
      "Failed to fetch archived forms"
    );
    return fail(res, err, 500);
  }
};
