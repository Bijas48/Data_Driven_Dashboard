import prisma from "../prisma/client";

/**
 * notifyUser - helper to create a notification for a user
 */
export const notifyUser = async (
  userId: number,
  message: string,
  responseId?: number
) => {
  return prisma.notification.create({
    data: {
      userId,
      message,
      responseId: responseId ?? null,
    },
  });
};

/**
 * notifyAllSuperAdmins - gunakan saat ada response baru
 */
export async function notifyAllSuperAdmins(
  message: string,
  responseId?: number
) {
  const superAdmins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
  });

  await Promise.all(
    superAdmins.map((admin) =>
      prisma.notification.create({
        data: {
          userId: admin.id,
          message,
          responseId,
        },
      })
    )
  );
}
