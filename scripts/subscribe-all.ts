import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local' });

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function subscribeAll() {
  console.log('Fetching users and channels...');
  const users = await prisma.user.findMany();
  const channels = await prisma.channel.findMany();

  console.log(`Found ${users.length} users and ${channels.length} channels.`);

  let createdCount = 0;
  for (const user of users) {
    for (const channel of channels) {
      if (channel.ownerId === user.id) {
        // A user cannot subscribe to their own channel
        continue;
      }

      try {
        await prisma.subscription.upsert({
          where: {
            channelId_userId: {
              channelId: channel.id,
              userId: user.id,
            },
          },
          update: {},
          create: {
            channelId: channel.id,
            userId: user.id,
          },
        });
        createdCount++;
      } catch (err) {
        console.error(`Error subscribing user ${user.email} to channel ${channel.name}:`, err);
      }
    }
  }

  console.log(`Successfully processed subscriptions. Upserted ${createdCount} subscription links.`);
}

subscribeAll()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (e) => {
    console.error('Error in subscription script:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
