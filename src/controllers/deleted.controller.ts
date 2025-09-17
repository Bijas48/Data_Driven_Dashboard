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

export const deleteHardAllData = async (req: Request, res: Response) => {
  try {
    
    const deletedUsers = await prisma.user.deleteMany({
      where: { deletedAt: { not: null } },
    });

    const deletedForms = await prisma.form.deleteMany({
      where: { deletedAt: { not: null } },
    });

    const deletedResponses = await prisma.response.deleteMany({
      where: { deletedAt: { not: null } },
    });

    res.json({
      message: "Hard delete successful",
      summary: {
        usersDeleted: deletedUsers.count,
        formsDeleted: deletedForms.count,
        responsesDeleted: deletedResponses.count,
      },
    });
  } catch (err) {
    console.error("Error hard deleting data", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const deleteHardDeletedDataById = async (req: Request, res: Response) => {
  const { type, id } = req.params;

  try {
    let result;
    switch (type) {
      case "user":
        result = await prisma.user.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        break;
      case "form":
        result = await prisma.form.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        break;
      case "response":
        result = await prisma.response.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        break;
      default:
        return res.status(400).json({ message: "Invalid type parameter" });
    }

    if (result.count === 0) {
      return res.status(404).json({ message: "Data not found or not soft-deleted" });
    }

    res.json({
      message: `Hard delete successful for ${type} with id ${id}`,
      deletedCount: result.count,
    });
  } catch (err) {
    console.error("Error hard deleting by id", err);
    res.status(500).json({ message: "Internal server error" });
  }
};