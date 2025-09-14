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
export const notifyAllSuperAdmins = async (
  message: string,
  responseId?: number
) => {
  const admins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" } as any,
  });
  const tasks = admins.map((a) => notifyUser(a.id, message, responseId));
  return Promise.all(tasks);
};
