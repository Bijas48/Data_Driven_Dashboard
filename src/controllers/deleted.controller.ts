import { Response } from "express";
import prisma from "../prisma/client";
import { ok, fail } from "../utils/response";
import { logger } from "../utils/logger";
import { audit } from "../services/audit.service";
import { AuthRequest } from "../middleware/auth.middleware";

const DELETED_ACCOUNT_EMAIL = "deleted_account@upi.edu"; // email tombstone user
let DELETED_ACCOUNT_ID: number | null = null;

// helper untuk lazy load id tombstone user
async function getDeletedAccountId() {
  if (DELETED_ACCOUNT_ID) return DELETED_ACCOUNT_ID;
  const tombstone = await prisma.user.findUnique({
    where: { email: DELETED_ACCOUNT_EMAIL },
    select: { id: true },
  });
  if (!tombstone) throw new Error("Deleted account user not found");
  DELETED_ACCOUNT_ID = tombstone.id;
  return DELETED_ACCOUNT_ID;
}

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
    const tombstoneId = await getDeletedAccountId();

    // ambil semua user soft-deleted (kecuali tombstone user)
    const usersToDelete = await prisma.user.findMany({
      where: {
        deletedAt: { not: null },
        email: { not: DELETED_ACCOUNT_EMAIL },
      },
      select: { id: true },
    });

    for (const u of usersToDelete) {
      await prisma.$transaction([
        prisma.response.updateMany({
          where: { submittedById: u.id },
          data: { submittedById: tombstoneId },
        }),
        prisma.response.updateMany({
          where: { reviewedById: u.id },
          data: { reviewedById: tombstoneId },
        }),
        prisma.notification.updateMany({
          where: { userId: u.id },
          data: { userId: tombstoneId },
        }),
        prisma.auditLog.updateMany({
          where: { userId: u.id },
          data: { userId: tombstoneId },
        }),
        prisma.user.delete({ where: { id: u.id } }),
      ]);
    }

    const deletedForms = await prisma.form.deleteMany({
      where: { deletedAt: { not: null } },
    });

    const deletedResponses = await prisma.response.deleteMany({
      where: { deletedAt: { not: null } },
    });

    await audit(req.user!.userId, "HARD_DELETE_ALL", "System", "-", null, {
      usersDeleted: usersToDelete.length,
      formsDeleted: deletedForms.count,
      responsesDeleted: deletedResponses.count,
    });

    logger.info(
      {
        userId: req.user!.userId,
        usersDeleted: usersToDelete.length,
        formsDeleted: deletedForms.count,
        responsesDeleted: deletedResponses.count,
      },
      "Hard delete all soft-deleted data successful"
    );

    return ok(res, "Hard delete successful", {
      usersDeleted: usersToDelete.length,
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
        const tombstoneId = await getDeletedAccountId();
        const userId = Number(id);

        await prisma.$transaction([
          prisma.response.updateMany({
            where: { submittedById: userId },
            data: { submittedById: tombstoneId },
          }),
          prisma.response.updateMany({
            where: { reviewedById: userId },
            data: { reviewedById: tombstoneId },
          }),
          prisma.notification.updateMany({
            where: { userId },
            data: { userId: tombstoneId },
          }),
          prisma.auditLog.updateMany({
            where: { userId },
            data: { userId: tombstoneId },
          }),
        ]);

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

export const restoreDeletedDataById = async (
  req: AuthRequest,
  res: Response
) => {
  const { type, id } = req.params;

  try {
    let result;
    let actionName: string;

    switch (type) {
      case "user":
        result = await prisma.user.updateMany({
          where: { id: Number(id), deletedAt: { not: null } },
          data: { deletedAt: null },
        });
        actionName = "RESTORE_USER_BY_ID";
        break;
      case "form":
        result = await prisma.form.updateMany({
          where: { id: Number(id), deletedAt: { not: null } },
          data: { deletedAt: null },
        });
        actionName = "RESTORE_FORM_BY_ID";
        break;
      case "response":
        result = await prisma.response.updateMany({
          where: { id: Number(id), deletedAt: { not: null } },
          data: { deletedAt: null },
        });
        actionName = "RESTORE_RESPONSE_BY_ID";
        break;
      default:
        logger.warn({ type }, "Invalid type parameter for restore by ID");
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
      restoredCount: result.count,
    });

    logger.info(
      { userId: req.user!.userId, type, id },
      `Restore successful for ${type} with id ${id}`
    );

    return ok(res, `Restore successful for ${type} with id ${id}`, {
      restoredCount: result.count,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err, type, id },
      "Failed to restore data by ID"
    );
    return fail(res, err, 500);
  }
};

export const restoreAllDeletedData = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const tombstoneId = await getDeletedAccountId();

    // restore semua user yang soft-deleted kecuali tombstone
    const usersToRestore = await prisma.user.findMany({
      where: {
        deletedAt: { not: null },
        email: { not: DELETED_ACCOUNT_EMAIL },
      },
      select: { id: true },
    });

    const restoredUsersCount = usersToRestore.length;

    // lakukan restore user
    for (const u of usersToRestore) {
      await prisma.user.update({
        where: { id: u.id },
        data: { deletedAt: null },
      });
    }

    // restore semua form
    const restoredForms = await prisma.form.updateMany({
      where: { deletedAt: { not: null } },
      data: { deletedAt: null },
    });

    // restore semua response
    const restoredResponses = await prisma.response.updateMany({
      where: { deletedAt: { not: null } },
      data: { deletedAt: null },
    });

    await audit(req.user!.userId, "RESTORE_ALL", "System", "-", null, {
      usersRestored: restoredUsersCount,
      formsRestored: restoredForms.count,
      responsesRestored: restoredResponses.count,
    });

    logger.info(
      {
        userId: req.user!.userId,
        usersRestored: restoredUsersCount,
        formsRestored: restoredForms.count,
        responsesRestored: restoredResponses.count,
      },
      "Restore all soft-deleted data successful"
    );

    return ok(res, "Restore all successful", {
      usersRestored: restoredUsersCount,
      formsRestored: restoredForms.count,
      responsesRestored: restoredResponses.count,
    });
  } catch (err) {
    logger.error(
      { userId: req.user!.userId, err },
      "Failed to restore all soft-deleted data"
    );
    return fail(res, err, 500);
  }
};
