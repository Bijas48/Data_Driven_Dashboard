// src/controllers/deleted.controller.ts
import { Response } from "express";
import prisma from "../prisma/client";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";

export const getSoftDeletedData = async (req: AuthRequest, res: Response) => {
  try {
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

    logger.debug(
      {
        userId: req.user!.userId,
        counts: {
          users: deletedUsers.length,
          forms: deletedForms.length,
          responses: deletedResponses.length,
        },
      },
      "Soft-deleted data retrieved successfully"
    );

    return ok(res, "Soft-deleted data retrieved successfully", {
      users: deletedUsers,
      forms: deletedForms,
      responses: deletedResponses,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to fetch soft-deleted data"
    );
    return fail(res, err, 500);
  }
};

export const deleteHardAllData = async (req: AuthRequest, res: Response) => {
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

    await audit(req.user!.userId, "HARD_DELETE_ALL", "System", "-", null, {
      usersDeleted: deletedUsers.count,
      formsDeleted: deletedForms.count,
      responsesDeleted: deletedResponses.count,
    });

    logger.info(
      {
        userId: req.user!.userId,
        usersDeleted: deletedUsers.count,
        formsDeleted: deletedForms.count,
        responsesDeleted: deletedResponses.count,
      },
      "Hard delete all soft-deleted data successful"
    );

    return ok(res, "Hard delete successful", {
      usersDeleted: deletedUsers.count,
      formsDeleted: deletedForms.count,
      responsesDeleted: deletedResponses.count,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to hard deleting all data"
    );
    return fail(res, err, 500);
  }
};

export const deleteHardDeletedDataById = async (
  req: AuthRequest,
  res: Response
) => {
  const { type, id } = req.params;

  try {
    let result;
    let actionName: string;

    switch (type) {
      case "user":
        result = await prisma.user.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        actionName = "HARD_DELETE_USER_BY_ID";
        break;
      case "form":
        result = await prisma.form.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        actionName = "HARD_DELETE_FORM_BY_ID";
        break;
      case "response":
        result = await prisma.response.deleteMany({
          where: { id: Number(id), deletedAt: { not: null } },
        });
        actionName = "HARD_DELETE_RESPONSE_BY_ID";
        break;
      default:
        logger.warn({ type }, "Invalid type parameter for hard delete by ID");
        return fail(res, new Error("Invalid type parameter"), 400);
    }

    if (result.count === 0) {
      logger.warn(
        { userId: req.user!.userId, type, id },
        "Data not found or not soft-deleted"
      );
      return fail(res, new Error("Data not found or not soft-deleted"), 404);
    }

    await audit(req.user!.userId, actionName, type, id, null, {
      deletedCount: result.count,
    });

    logger.info(
      { userId: req.user!.userId, type, id },
      `Hard delete successful for ${type} with id ${id}`
    );

    return ok(res, `Hard delete successful for ${type} with id ${id}`, {
      deletedCount: result.count,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err, type, id },
      "Failed to hard deleting data by ID"
    );
    return fail(res, err, 500);
  }
};
