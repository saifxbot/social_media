import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local' });

import {
  PrismaClient,
  ModerationStatus,
  PostType,
  VisualMediaType,
  VideoCategory,
  ChannelCategory,
  VideoVisibility,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function seedShorts() {
  console.log('Starting DB Seed for Video posts (Shorts) and trending metrics...');

  // Ensure VideoScore table exists by running safe raw DDL statements
  console.log('Verifying or creating VideoScore table and indexes...');
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "VideoScore" (
        "id" SERIAL NOT NULL,
        "videoId" INTEGER NOT NULL,
        "trendingScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "engagementRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "avgCompletionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "viewVelocity" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "VideoScore_pkey" PRIMARY KEY ("id")
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "VideoScore_videoId_key" ON "VideoScore"("videoId");
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "VideoScore_trendingScore_idx" ON "VideoScore"("trendingScore");
    `);

    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
          IF NOT EXISTS (
              SELECT 1 FROM pg_constraint WHERE conname = 'VideoScore_videoId_fkey'
          ) THEN
              ALTER TABLE "VideoScore" 
              ADD CONSTRAINT "VideoScore_videoId_fkey" 
              FOREIGN KEY ("videoId") REFERENCES "Video"("id") 
              ON DELETE CASCADE ON UPDATE CASCADE;
          END IF;
      END;
      $$;
    `);
    console.log('VideoScore table structure checked/created.');
  } catch (err) {
    console.warn('Note/warning creating VideoScore table via raw SQL:', err);
  }

  // 1. Clean up existing seed data using a safe email prefix check
  const seedEmailPrefix = 'seed_user_';
  console.log(`Cleaning up old seed users starting with "${seedEmailPrefix}"...`);

  const deleteResult = await prisma.user.deleteMany({
    where: {
      email: {
        startsWith: seedEmailPrefix,
      },
    },
  });
  console.log(`Deleted ${deleteResult.count} old seed users.`);

  // 2. Create mock users
  const usersData = [
    {
      email: 'seed_user_john@example.com',
      username: 'seed_john',
      name: 'John Seed',
      bio: 'Loves creating gaming shorts and beats!',
    },
    {
      email: 'seed_user_jane@example.com',
      username: 'seed_jane',
      name: 'Jane Seed',
      bio: 'Full-time entertainer, short videos creator.',
    },
    {
      email: 'seed_user_bob@example.com',
      username: 'seed_bob',
      name: 'Bob Seed',
      bio: 'Music producer and visual creator.',
    },
    {
      email: 'seed_user_alice@example.com',
      username: 'seed_alice',
      name: 'Alice Seed',
      bio: 'Daily vlog and sports highlights.',
    },
    {
      email: 'seed_user_charlie@example.com',
      username: 'seed_charlie',
      name: 'Charlie Seed',
      bio: 'Tech reviewer and short editor.',
    },
  ];

  const users = [];
  for (const u of usersData) {
    const user = await prisma.user.create({
      data: {
        email: u.email,
        username: u.username,
        name: u.name,
        bio: u.bio,
      },
    });
    users.push(user);
  }
  console.log(`Created ${users.length} new seed users.`);

  // 3. Create Channels for John, Jane, and Bob
  const channels = [];

  // John's Gaming Channel
  const ch1 = await prisma.channel.create({
    data: {
      ownerId: users[0].id,
      name: 'John Gaming Shorts',
      handle: 'john_gaming',
      about: 'Pro gaming tips and funny moments in under 60 seconds.',
      category: ChannelCategory.GAMING,
      moderationStatus: ModerationStatus.ACTIVE,
    },
  });
  channels.push(ch1);

  // Jane's Entertainment Channel
  const ch2 = await prisma.channel.create({
    data: {
      ownerId: users[1].id,
      name: 'Jane Entertainment',
      handle: 'jane_fun',
      about: 'Daily doses of comedy, pranks, and fun content.',
      category: ChannelCategory.ENTERTAINMENT,
      moderationStatus: ModerationStatus.ACTIVE,
    },
  });
  channels.push(ch2);

  // Bob's Music Channel
  const ch3 = await prisma.channel.create({
    data: {
      ownerId: users[2].id,
      name: 'Bob Beats',
      handle: 'bob_beats',
      about: 'Lo-fi beats, synthwave loops, and vertical visualizer shorts.',
      category: ChannelCategory.MUSIC,
      moderationStatus: ModerationStatus.ACTIVE,
    },
  });
  channels.push(ch3);
  console.log(`Created ${channels.length} channels.`);

  // 4. Define Video metadata for Shorts (aspect ratio 9:16)
  const shortsMetadata = [
    {
      channelIndex: 0, // John (Gaming)
      title: 'Flawless Speedrun Record! 🤯',
      description: 'Check out this insane skip in level 4! Unbelievable frame-perfect trick.',
      category: VideoCategory.GAMING,
      originalFile: 'seed-game-run.mp4',
      thumbnail: 'seed-game-thumb.jpg',
      isTrending: true,
    },
    {
      channelIndex: 0, // John (Gaming)
      title: 'Top 3 Gaming Easter Eggs 🤫',
      description: 'You definitely missed the last one! Comment if you knew it.',
      category: VideoCategory.GAMING,
      originalFile: 'seed-game-easter.mp4',
      thumbnail: 'seed-game-easter-thumb.jpg',
      isTrending: false,
    },
    {
      channelIndex: 0, // John (Gaming)
      title: 'Gaming Glitches that Broke the Game 💀',
      description: 'When physics engines just give up. Gaming logic at its finest.',
      category: VideoCategory.GAMING,
      originalFile: 'seed-game-glitch.mp4',
      thumbnail: 'seed-game-glitch-thumb.jpg',
      isTrending: true,
    },
    {
      channelIndex: 1, // Jane (Entertainment)
      title: 'Expectation vs Reality: Working from Home 💻',
      description: 'How it starts vs how it actually goes. Who can relate?',
      category: VideoCategory.ENTERTAINMENT,
      originalFile: 'seed-wfh-expect.mp4',
      thumbnail: 'seed-wfh-expect-thumb.jpg',
      isTrending: true,
    },
    {
      channelIndex: 1, // Jane (Entertainment)
      title: 'Trying Weird Food Combos (Part 2) 🍕🍫',
      description: 'Chocolate on pizza? Let me know what combo I should try next!',
      category: VideoCategory.ENTERTAINMENT,
      originalFile: 'seed-food-combo.mp4',
      thumbnail: 'seed-food-combo-thumb.jpg',
      isTrending: false,
    },
    {
      channelIndex: 1, // Jane (Entertainment)
      title: 'When You Forget the Grocery List 🛒',
      description: 'Every single time. I came here for milk and got everything else.',
      category: VideoCategory.ENTERTAINMENT,
      originalFile: 'seed-grocery-run.mp4',
      thumbnail: 'seed-grocery-thumb.jpg',
      isTrending: false,
    },
    {
      channelIndex: 2, // Bob (Music)
      title: 'Late Night Lo-Fi Loop 🎧🌌',
      description: 'Grab a coffee, chill, and study with this aesthetic loop.',
      category: VideoCategory.MUSIC,
      originalFile: 'seed-lofi-night.mp4',
      thumbnail: 'seed-lofi-night-thumb.jpg',
      isTrending: true,
    },
    {
      channelIndex: 2, // Bob (Music)
      title: 'Making a Beat out of Kitchen Sounds 🍳🥁',
      description: 'Pots, pans, and spatulas make a surprisingly good drum kit!',
      category: VideoCategory.MUSIC,
      originalFile: 'seed-kitchen-beat.mp4',
      thumbnail: 'seed-kitchen-beat-thumb.jpg',
      isTrending: true,
    },
    {
      channelIndex: 2, // Bob (Music)
      title: 'Heavy Synthwave Synth Lead Demo 🎹⚡',
      description: 'Testing the new analog synthesizer filter. Sounds huge!',
      category: VideoCategory.MUSIC,
      originalFile: 'seed-synth-demo.mp4',
      thumbnail: 'seed-synth-demo-thumb.jpg',
      isTrending: false,
    },
  ];

  const commentTexts = [
    'Wow, this is actually insane! 🤯',
    'I tried this and it actually works!',
    'Lmao the ending got me dead 😂',
    'This beat is a whole vibe, saved!',
    'First comment! Awesome content.',
    'Can you do a tutorial on this next time?',
    'Underrated video right here, share it!',
    'Is it just me or does this look super satisfying?',
    'Wait, how did you do that transition? Clean!',
    'Keep it up! Subscribing right away.',
  ];

  console.log('Seeding videos, posts, visual medias, likes, and comments...');

  for (let i = 0; i < shortsMetadata.length; i++) {
    const meta = shortsMetadata[i];
    const channel = channels[meta.channelIndex];
    const creatorId = channel.ownerId;

    // Create the Video record
    const video = await prisma.video.create({
      data: {
        uploaderId: creatorId,
        channelId: channel.id,
        title: meta.title,
        description: meta.description,
        status: 'READY',
        visibility: VideoVisibility.PUBLIC,
        moderationStatus: ModerationStatus.ACTIVE,
        aspectRatio: '9:16',
        width: 1080,
        height: 1920,
        duration: Math.floor(Math.random() * 25) + 15, // 15s to 40s
        originalFile: meta.originalFile,
        thumbnail: meta.thumbnail,
        category: meta.category,
      },
    });

    // Create a Post record of type SHORT to make it show up in feeds
    const post = await prisma.post.create({
      data: {
        userId: creatorId,
        content: meta.title,
        description: meta.description,
        postType: PostType.SHORT,
        visibility: 'PUBLIC',
        category: meta.category,
        allowComment: true,
        allowShare: true,
        moderationStatus: ModerationStatus.ACTIVE,
      },
    });

    // Create a VisualMedia record linking the Post and the Video file
    await prisma.visualMedia.create({
      data: {
        type: VisualMediaType.VIDEO,
        userId: creatorId,
        postId: post.id,
        fileName: meta.originalFile,
      },
    });

    // Determine engagement levels
    const viewCount = meta.isTrending ? Math.floor(Math.random() * 500) + 300 : Math.floor(Math.random() * 50) + 10;
    const commentCount = meta.isTrending ? Math.floor(Math.random() * 8) + 4 : Math.floor(Math.random() * 2);
    const likeCount = meta.isTrending ? Math.floor(Math.random() * 4) + 2 : Math.floor(Math.random() * 2);

    // Create comments from other seed users
    const commentIds = [];
    for (let c = 0; c < commentCount; c++) {
      const commenter = users[(meta.channelIndex + c + 1) % users.length];
      await prisma.videoComment.create({
        data: {
          videoId: video.id,
          userId: commenter.id,
          content: commentTexts[Math.floor(Math.random() * commentTexts.length)],
          moderationStatus: ModerationStatus.ACTIVE,
        },
      });
    }

    // Create likes from other seed users
    for (let l = 0; l < likeCount; l++) {
      const liker = users[(meta.channelIndex + l + 2) % users.length];
      await prisma.videoLike
        .create({
          data: {
            videoId: video.id,
            userId: liker.id,
          },
        })
        .catch(() => {
          // Ignore duplicate likes
        });
    }

    // Calculate simulated metrics
    const avgCompletionRate = meta.isTrending ? 0.75 + Math.random() * 0.2 : 0.3 + Math.random() * 0.3;
    const engagementRate = Math.min((likeCount + commentCount) / Math.max(viewCount, 1), 1);
    const viewVelocity = meta.isTrending ? 0.8 + Math.random() * 0.15 : 0.1 + Math.random() * 0.3;

    const trendingScore = viewCount * 0.4 + likeCount * 0.3 + commentCount * 0.2 + avgCompletionRate * 100 * 0.1;

    // Create VideoStats record
    await prisma.videoStats.create({
      data: {
        videoId: video.id,
        views: viewCount,
        likes: likeCount,
        comments: commentCount,
        rewatch_count: meta.isTrending ? Math.floor(viewCount * 0.1) : 0,
      },
    });

    // Create VideoScore record
    await prisma.videoScore.create({
      data: {
        videoId: video.id,
        trendingScore: trendingScore,
        engagementRate: engagementRate,
        avgCompletionRate: avgCompletionRate,
        viewVelocity: viewVelocity,
      },
    });

    console.log(
      ` - Seeded Short: "${video.title}" [Channel: ${channel.name}, Category: ${video.category}]` +
        ` (Views: ${viewCount}, Likes: ${likeCount}, Comments: ${commentCount}, Trending Score: ${trendingScore.toFixed(
          2,
        )})`,
    );
  }

  console.log('✅ Seeding completed successfully!');
}

seedShorts()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (e) => {
    console.error('Error during DB seed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
