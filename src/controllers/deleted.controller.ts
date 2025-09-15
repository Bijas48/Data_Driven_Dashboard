import { Request, Response } from "express";
import prisma from "../prisma/client";

export const getSoftDeletedData = async (req: Request, res: Response) => {
  try {
    // Ambil data soft-delete (deletedAt tidak null)
    const deletedUsers = await prisma.user.findMany({
      where: { deletedAt: { not: null } },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        prodi: true,
        deletedAt: true,
      },
      orderBy: { deletedAt: "desc" },
    });

    const deletedForms = await prisma.form.findMany({
      where: { deletedAt: { not: null } },
      select: {
        id: true,
        title: true,
        createdAt: true,
        deletedAt: true,
      },
      orderBy: { deletedAt: "desc" },
    });

    const deletedResponses = await prisma.response.findMany({
      where: { deletedAt: { not: null } },
      select: {
        id: true,
        formId: true,
        submittedBy: {
          select: { id: true, username: true, email: true },
        },
        createdAt: true,
        deletedAt: true,
      },
      orderBy: { deletedAt: "desc" },
    });

    res.json({
      users: deletedUsers,
      forms: deletedForms,
      responses: deletedResponses,
    });
  } catch (err) {
    console.error("Error fetching soft-deleted data", err);
    res.status(500).json({ message: "Internal server error" });
  }
};
