import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Gives every user without saved interests a random handful (3-8) from the interest catalog, and marks
// them onboarded, so Discover's "For you" tab and recommendations have data in local dev.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function loadInterestKeys() {
  const { ALL_INTEREST_KEYS } = await import('../src/lib/interests/catalog.ts');
  return [...ALL_INTEREST_KEYS];
}

const pick = (items, count) => [...items].sort(() => Math.random() - 0.5).slice(0, count);

async function main() {
  const keys = await loadInterestKeys();
  const users = await prisma.user.findMany({
    where: { interests: { none: {} }, adminRole: null },
    select: { id: true },
  });
  for (const user of users) {
    const chosen = pick(keys, 3 + Math.floor(Math.random() * 6));
    await prisma.userInterest.createMany({
      data: chosen.map((interestKey) => ({ userId: user.id, interestKey })),
      skipDuplicates: true,
    });
    await prisma.user.update({ where: { id: user.id }, data: { interestsOnboardedAt: new Date() } });
  }
  console.log(`Seeded interests for ${users.length} users`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
