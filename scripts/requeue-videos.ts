import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local' });

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { queueVideoTranscode } from '../src/lib/redis/videoQueue';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function requeueStuckVideos() {
  console.log('Finding videos that need reprocessing...');

  // Find all videos that aren't in READY state
  const videos = await prisma.video.findMany({
    where: {
      originalFile: {
        not: '',
      },
      OR: [{ status: 'UPLOADING' }, { status: 'FAILED' }],
    },
    select: {
      id: true,
      title: true,
      status: true,
      originalFile: true,
      thumbnail: true,
    },
  });

  // Also get READY videos with old thumbnail formats
  const readyVideos = await prisma.video.findMany({
    where: {
      status: 'READY',
      originalFile: {
        not: '',
      },
      thumbnail: {
        not: null,
      },
    },
    select: {
      id: true,
      title: true,
      status: true,
      originalFile: true,
      thumbnail: true,
    },
  });

  // Filter ready videos that don't have _thumb.jpg thumbnails
  const videosToRequeue = [...videos, ...readyVideos.filter((v) => v.thumbnail && !v.thumbnail.includes('_thumb.jpg'))];

  console.log(`Found ${videosToRequeue.length} videos to requeue`);

  for (const video of videosToRequeue) {
    console.log(
      `Requeuing video ${video.id}: "${video.title}" (status: ${video.status}, thumbnail: ${video.thumbnail})`,
    );
    try {
      await queueVideoTranscode(video.id, video.originalFile!);
      console.log(`  ✓ Queued video ${video.id}`);
    } catch (error) {
      console.error(`  ✗ Failed to queue video ${video.id}:`, error);
    }
  }

  console.log('\nDone!');
  await prisma.$disconnect();
  process.exit(0);
}

requeueStuckVideos().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
