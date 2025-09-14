import prisma from "../prisma/client";

export const audit = async (
  userId: number,
  action: string,
  tableName: string,
  recordId: string,
  oldValue?: any,
  newValue?: any
) => {
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        table: tableName,
        recordId,
        oldValue: oldValue ?? null,
        newValue: newValue ?? null,
      },
    });
  } catch (err) {
    console.error("Audit error", err);
  }
};
