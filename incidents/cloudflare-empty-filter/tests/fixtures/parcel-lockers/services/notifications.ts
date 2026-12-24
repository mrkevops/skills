import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function clearNotifications(body: { status?: string }) {
  const { count } = await prisma.notification.deleteMany({
    where: { status: body.status },
  });
  return { removed: count };
}
