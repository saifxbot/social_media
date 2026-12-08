import prisma from '@/lib/prisma/prisma';

/** Begin counting before rate limiting so 429 responses remain in the denominator. */
export async function beginEventApiAttempt(): Promise<bigint> {
  const attempt = await prisma.eventApiAttempt.create({ data: {}, select: { id: true } });
  return attempt.id;
}

export async function completeEventApiAttempt(id: bigint, statusCode: number): Promise<void> {
  await prisma.eventApiAttempt.update({
    where: { id },
    data: { statusCode, completedAt: new Date() },
  });
}
