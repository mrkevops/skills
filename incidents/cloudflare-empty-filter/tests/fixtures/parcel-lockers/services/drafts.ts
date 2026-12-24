import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const STATUSES = ['abandoned', 'rejected'];

export async function clearDrafts(body: { status?: string }) {
  const status = body.status?.trim();
  if (!status || !STATUSES.includes(status)) {
    throw new Error('status is required');
  }
  const { count } = await prisma.draft.deleteMany({ where: { status } });
  return { removed: count };
}

export async function removeDraft(id: number) {
  await prisma.draft.delete({ where: { id } });
}
