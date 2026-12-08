/**
 * Seed interconnected TEST DATA across every screen of the app.
 *
 * What it creates (all wired together and connected to a "target" real user so
 * the personalized screens — Feed, Messages, Notifications — light up too):
 *   - Users (with avatars/cover photos)                 -> profiles, discover sidebar
 *   - Follows (target <-> users, users <-> users)       -> feed, followers/following
 *   - Channels + Subscriptions                          -> channels screens
 *   - Posts (text / image / video), all PUBLIC          -> feed, discover, profile
 *   - Videos across ALL categories (+transcodes/stats)  -> videos page, watch pages
 *     (always attached to the target's subscribed channels so /feed/channels
 *     Latest/Trending rows are populated)
 *   - Post/Comment/Video likes & comments (+replies)    -> engagement everywhere
 *   - Watch history / watch later / liked / commented   -> my-profile sub-screens
 *   - Conversations + messages (some unread)            -> messaging widget & screens
 *   - Activity rows targeting the user                  -> notifications
 *
 * Safe to run repeatedly: it first removes any data it previously created
 * (everything owned by users under the @seed.amanah.local email domain).
 * It NEVER deletes your real account or your own posts.
 *
 * Usage:
 *   node scripts/seedTestData.mjs                       # auto-detect target user
 *   node scripts/seedTestData.mjs --target=you@mail.com # by email / username / id
 *   SEED_TARGET=someusername node scripts/seedTestData.mjs
 */

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { faker } from '@faker-js/faker';
import { subHours, subDays, subMinutes } from 'date-fns';
import { createId } from '@paralleldrive/cuid2';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const SEED_DOMAIN = 'seed.amanah.local';

// Public sample videos (full URLs pass straight through fileNameToUrl and play in <video>).
// This is the original sample videos from the Google WebRTC project. but the videos are not available anymore.
// const SAMPLE_VIDEOS = [
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/VolkswagenGTIReview.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
//   'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WhatCarCanYouGetForAGrand.mp4',
// ];

const SAMPLE_VIDEOS = [
  'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  'https://media.w3.org/2010/05/sintel/trailer.mp4',
  'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
  'https://media.w3.org/2010/05/bunny/movie.mp4',
  'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
  'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_5MB.mp4',
];

const VIDEO_CATEGORIES = [
  'GAMING',
  'MUSIC',
  'EDUCATION',
  'ENTERTAINMENT',
  'TECH',
  'SPORTS',
  'LIFESTYLE',
  'NEWS',
  'BUSINESS',
  'SCIENCE',
  'COOKING',
  'TRAVEL',
  'FITNESS',
  'FASHION',
  'ART',
  'COMEDY',
  'PETS',
  'OTHER',
];

const CHANNEL_CATEGORIES = ['EDUCATION', 'TECH', 'MUSIC', 'COOKING', 'FITNESS', 'GAMING'];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const avatarUrl = (seed) => `https://picsum.photos/seed/${seed}-avatar/200/200`;
const coverUrl = (seed) => `https://picsum.photos/seed/${seed}-cover/1200/300`;
const imageUrl = (seed) => `https://picsum.photos/seed/${seed}/800/600`;
const thumbUrl = (seed) => `https://picsum.photos/seed/${seed}-thumb/640/360`;

// ---------------------------------------------------------------------------
// Cleanup of any previously-seeded data (ordered to respect FK constraints)
// ---------------------------------------------------------------------------
async function cleanup() {
  const seedUsers = await prisma.user.findMany({
    where: { email: { endsWith: `@${SEED_DOMAIN}` } },
    select: { id: true },
  });
  const seedUserIds = seedUsers.map((u) => u.id);
  if (seedUserIds.length === 0) {
    console.log('No previous seed data found. Fresh seed.');
    return;
  }
  console.log(`Cleaning up ${seedUserIds.length} previously-seeded users and their data...`);

  const inUsers = { in: seedUserIds };

  const seedChannels = await prisma.channel.findMany({ where: { ownerId: inUsers }, select: { id: true } });
  const seedChannelIds = seedChannels.map((c) => c.id);

  const seedVideos = await prisma.video.findMany({
    where: { OR: [{ uploaderId: inUsers }, ...(seedChannelIds.length ? [{ channelId: { in: seedChannelIds } }] : [])] },
    select: { id: true },
  });
  const seedVideoIds = seedVideos.map((v) => v.id);

  const seedPosts = await prisma.post.findMany({ where: { userId: inUsers }, select: { id: true } });
  const seedPostIds = seedPosts.map((p) => p.id);

  const seedConvs = await prisma.conversation.findMany({
    where: { OR: [{ participant1Id: inUsers }, { participant2Id: inUsers }] },
    select: { id: true },
  });
  const seedConvIds = seedConvs.map((c) => c.id);

  const seedComments = await prisma.comment.findMany({
    where: { OR: [{ postId: { in: seedPostIds } }, { userId: inUsers }] },
    select: { id: true },
  });
  const seedCommentIds = seedComments.map((c) => c.id);

  const seedVideoComments = await prisma.videoComment.findMany({
    where: { OR: [{ videoId: { in: seedVideoIds } }, { userId: inUsers }] },
    select: { id: true },
  });
  const seedVideoCommentIds = seedVideoComments.map((c) => c.id);

  const del = async (label, fn) => {
    try {
      const r = await fn();
      if (r?.count) console.log(`  - removed ${r.count} ${label}`);
    } catch (e) {
      console.warn(`  ! skip ${label}: ${e.message}`);
    }
  };

  // Video-side dependents (video FKs are Restrict, so remove children first)
  await del('watchHistory', () =>
    prisma.watchHistory.deleteMany({ where: { OR: [{ videoId: { in: seedVideoIds } }, { userId: inUsers }] } }),
  );
  await del('watchLater', () =>
    prisma.watchLater.deleteMany({ where: { OR: [{ videoId: { in: seedVideoIds } }, { userId: inUsers }] } }),
  );
  await del('videoView', () =>
    prisma.videoView.deleteMany({ where: { OR: [{ videoId: { in: seedVideoIds } }, { userId: inUsers }] } }),
  );
  await del('videoCommentLike', () =>
    prisma.videoCommentLike.deleteMany({
      where: { OR: [{ commentId: { in: seedVideoCommentIds } }, { userId: inUsers }] },
    }),
  );
  await del('videoComment', () => prisma.videoComment.deleteMany({ where: { id: { in: seedVideoCommentIds } } }));
  await del('videoLike', () =>
    prisma.videoLike.deleteMany({ where: { OR: [{ videoId: { in: seedVideoIds } }, { userId: inUsers }] } }),
  );
  await del('videoScore', () => prisma.videoScore.deleteMany({ where: { videoId: { in: seedVideoIds } } }));
  await del('videoStats', () => prisma.videoStats.deleteMany({ where: { videoId: { in: seedVideoIds } } }));
  await del('videoTranscode', () => prisma.videoTranscode.deleteMany({ where: { videoId: { in: seedVideoIds } } }));
  await del('videoDailyAnalytics', () =>
    prisma.videoDailyAnalytics.deleteMany({ where: { videoId: { in: seedVideoIds } } }),
  );
  await del('playlistItem', () => prisma.playlistItem.deleteMany({ where: { videoId: { in: seedVideoIds } } }));
  await del('video', () => prisma.video.deleteMany({ where: { id: { in: seedVideoIds } } }));

  // Playlists / channels / subscriptions
  await del('playlist', () =>
    prisma.playlist.deleteMany({
      where: { OR: [{ userId: inUsers }, ...(seedChannelIds.length ? [{ channelId: { in: seedChannelIds } }] : [])] },
    }),
  );
  await del('subscription', () =>
    prisma.subscription.deleteMany({ where: { OR: [{ userId: inUsers }, { channelId: { in: seedChannelIds } }] } }),
  );
  await del('channel', () => prisma.channel.deleteMany({ where: { id: { in: seedChannelIds } } }));

  // Post-side dependents
  await del('commentLike', () =>
    prisma.commentLike.deleteMany({ where: { OR: [{ commentId: { in: seedCommentIds } }, { userId: inUsers }] } }),
  );
  await del('comment', () => prisma.comment.deleteMany({ where: { id: { in: seedCommentIds } } }));
  await del('postLike', () =>
    prisma.postLike.deleteMany({ where: { OR: [{ postId: { in: seedPostIds } }, { userId: inUsers }] } }),
  );
  await del('visualMedia', () =>
    prisma.visualMedia.deleteMany({ where: { OR: [{ postId: { in: seedPostIds } }, { userId: inUsers }] } }),
  );
  await del('post', () => prisma.post.deleteMany({ where: { id: { in: seedPostIds } } }));

  // Messaging
  await del('messageStatus', () => prisma.messageStatus.deleteMany({ where: { conversationId: { in: seedConvIds } } }));
  await del('message', () => prisma.message.deleteMany({ where: { conversationId: { in: seedConvIds } } }));
  await del('conversation', () => prisma.conversation.deleteMany({ where: { id: { in: seedConvIds } } }));

  // Social graph + notifications
  await del('follow', () =>
    prisma.follow.deleteMany({ where: { OR: [{ followerId: inUsers }, { followingId: inUsers }] } }),
  );
  await del('activity', () =>
    prisma.activity.deleteMany({ where: { OR: [{ sourceUserId: inUsers }, { targetUserId: inUsers }] } }),
  );

  // Finally the users (cascades the rest of their per-user rows)
  await del('user', () => prisma.user.deleteMany({ where: { id: inUsers } }));
}

// ---------------------------------------------------------------------------
// Main seed
// ---------------------------------------------------------------------------
async function main() {
  // 1. Resolve the target (real, logged-in) user
  const targetArg = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || process.env.SEED_TARGET;
  let target = null;
  if (targetArg) {
    target = await prisma.user.findFirst({
      where: { OR: [{ email: targetArg }, { username: targetArg }, { id: targetArg }] },
    });
  }
  if (!target) target = await prisma.user.findFirst({ where: { email: 'zainsami.ebeaconsofts@gmail.com' } });
  if (!target) {
    target = await prisma.user.findFirst({
      where: { NOT: { email: { endsWith: `@${SEED_DOMAIN}` } } },
      orderBy: { createdAt: 'asc' },
    });
  }
  if (!target) throw new Error('No target user found. Create/login a user first, or pass --target=<email>.');
  console.log(`Target user: ${target.name || target.username || target.email} (${target.id})`);

  await cleanup();

  // 2. Users
  const USER_COUNT = 14;
  const users = [];
  for (let i = 0; i < USER_COUNT; i++) {
    const gender = faker.person.sexType();
    const firstName = faker.person.firstName(gender);
    const lastName = faker.person.lastName();
    const base = faker.internet.userName({ firstName, lastName }).replace(/[.\-]/g, '_').toLowerCase();
    const username = `${base}_${createId().slice(0, 5)}`;
    const user = await prisma.user.create({
      data: {
        id: createId(),
        name: `${firstName} ${lastName}`,
        username,
        email: `${username}@${SEED_DOMAIN}`,
        emailVerified: new Date(),
        gender: gender.toUpperCase(),
        bio: faker.person.bio(),
        website: faker.internet.domainName(),
        address: `${faker.location.city()}, ${faker.location.country()}`,
        image: avatarUrl(username),
        profilePhoto: avatarUrl(username),
        coverPhoto: coverUrl(username),
        birthDate: faker.date.birthdate({ min: 18, max: 55, mode: 'age' }),
        relationshipStatus: pick(['SINGLE', 'IN_A_RELATIONSHIP', 'ENGAGED', 'MARRIED']),
        createdAt: subDays(new Date(), rand(10, 400)),
      },
    });
    users.push(user);
  }
  console.log(`Created ${users.length} users.`);

  // 3. Follows: target <-> users, and users <-> each other
  const followRows = [];
  users.forEach((u, i) => {
    if (i < 10) followRows.push({ followerId: target.id, followingId: u.id }); // target follows
    if (i < 8) followRows.push({ followerId: u.id, followingId: target.id }); // follows target back
  });
  for (const u of users) {
    for (const other of faker.helpers.arrayElements(
      users.filter((x) => x.id !== u.id),
      rand(2, 5),
    )) {
      followRows.push({ followerId: u.id, followingId: other.id });
    }
  }
  // de-dupe
  const seenF = new Set();
  const uniqueFollows = followRows.filter((f) => {
    const k = `${f.followerId}:${f.followingId}`;
    if (f.followerId === f.followingId || seenF.has(k)) return false;
    seenF.add(k);
    return true;
  });
  await prisma.follow.createMany({ data: uniqueFollows, skipDuplicates: true });
  console.log(`Created ${uniqueFollows.length} follows.`);

  // 4. Channels + subscriptions
  const channels = [];
  for (let i = 0; i < CHANNEL_CATEGORIES.length; i++) {
    const owner = users[i];
    const name = `${faker.company.name()} ${pick(['Studios', 'Media', 'TV', 'Hub', 'Channel'])}`;
    const handle = `${owner.username.slice(0, 10)}_ch${i}`;
    const channel = await prisma.channel.create({
      data: {
        ownerId: owner.id,
        name,
        handle,
        about: faker.company.catchPhrase(),
        avatar: avatarUrl(handle),
        banner: coverUrl(handle),
        category: CHANNEL_CATEGORIES[i],
        createdAt: subDays(new Date(), rand(5, 300)),
      },
    });
    channels.push(channel);
  }
  const subs = [];
  // target subscribes to first 4 channels
  channels.slice(0, 4).forEach((c) => subs.push({ channelId: c.id, userId: target.id }));
  // users subscribe around
  for (const c of channels) {
    for (const u of faker.helpers.arrayElements(users, rand(3, 8))) {
      subs.push({ channelId: c.id, userId: u.id });
    }
  }
  const seenS = new Set();
  const uniqueSubs = subs.filter((s) => {
    const k = `${s.channelId}:${s.userId}`;
    if (seenS.has(k)) return false;
    seenS.add(k);
    return true;
  });
  await prisma.subscription.createMany({ data: uniqueSubs, skipDuplicates: true });
  console.log(`Created ${channels.length} channels, ${uniqueSubs.length} subscriptions.`);

  // 5. Text + image posts (feed / discover / profile)
  const allPosts = [];
  for (const u of users) {
    const n = rand(2, 4);
    for (let i = 0; i < n; i++) {
      const hasImage = Math.random() < 0.5;
      const createdAt = subHours(new Date(), rand(1, 24 * 30));
      const post = await prisma.post.create({
        data: {
          userId: u.id,
          content: faker.lorem.sentences(rand(1, 3)),
          visibility: 'PUBLIC',
          createdAt,
          ...(hasImage && {
            visualMedia: {
              create: [
                { type: 'PHOTO', userId: u.id, fileName: imageUrl(`${u.username}-${i}`), uploadedAt: createdAt },
              ],
            },
          }),
        },
      });
      allPosts.push(post);
    }
  }
  console.log(`Created ${allPosts.length} text/image posts.`);

  // 6. Video posts + Video records across ALL categories (videos page, watch pages).
  // Always attach to the channels the target subscribed to (first 4) so
  // /feed/channels?filter=subscribed_latest|subscribed_trending has rows.
  const subscribedChannels = channels.slice(0, 4);
  const videos = [];
  const VIDEO_COUNT = 20;
  for (let i = 0; i < VIDEO_COUNT; i++) {
    const channel = subscribedChannels[i % subscribedChannels.length];
    const uploader = users.find((u) => u.id === channel.ownerId) || pick(users);
    const category = VIDEO_CATEGORIES[i % VIDEO_CATEGORIES.length];
    const url = `${SAMPLE_VIDEOS[i % SAMPLE_VIDEOS.length]}?vid=${i}`;
    const title = `${faker.commerce.productAdjective()} ${category.toLowerCase()} — ${faker.lorem.words(rand(2, 5))}`;
    const description = faker.lorem.paragraph();
    const createdAt = subDays(new Date(), rand(0, 60));
    const thumbnail = thumbUrl(`vid-${i}`);
    // Every 4th video is seeded as a vertical Short so FeedShortsRow / /videos?type=SHORT have data locally.
    const isShort = i % 4 === 0;

    // Post + VisualMedia(VIDEO) so it also appears on discover/feed
    const post = await prisma.post.create({
      data: {
        userId: uploader.id,
        postType: isShort ? 'SHORT' : 'VIDEO',
        content: title,
        description,
        category,
        visibility: 'PUBLIC',
        createdAt,
        visualMedia: { create: [{ type: 'VIDEO', userId: uploader.id, fileName: url, uploadedAt: createdAt }] },
      },
    });
    allPosts.push(post);

    // Video record (READY) mapped to the same originalFile as the VisualMedia.
    // postId is omitted: the generated Prisma client is behind the schema on that
    // field; /api/videos sync + aspectRatio filters still surface these rows.
    const video = await prisma.video.create({
      data: {
        uploaderId: uploader.id,
        channelId: channel.id,
        title,
        description,
        duration: isShort ? rand(10, 59) : rand(45, 900),
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: 'ACTIVE',
        category,
        aspectRatio: isShort ? '9:16' : '16:9',
        originalFile: url,
        videoFileName: url,
        thumbnail,
        createdAt,
        // Seeded videos point at one external sample file, so both rows share it and there is
        // no 1080p/360p. Those only exist for videos that went through the transcode pipeline.
        transcodes: {
          create: [
            { quality: 'P720', filePath: url, status: 'READY' },
            { quality: 'P480', filePath: url, status: 'READY' },
          ],
        },
      },
    });

    const views = rand(120, 90000);
    const likeCount = rand(3, 400);
    await prisma.videoStats.create({ data: { videoId: video.id, views, likes: likeCount, comments: rand(0, 40) } });
    await prisma.videoScore.create({
      data: {
        videoId: video.id,
        trendingScore: Math.random() * 100,
        engagementRate: Math.random(),
        avgCompletionRate: Math.random(),
        viewVelocity: Math.random() * 50,
      },
    });
    videos.push(video);
  }
  
  // 7. Engagement on posts: likes + comments (+ replies)
  let likeCount = 0;
  let commentCount = 0;
  for (const post of allPosts) {
    const likers = faker.helpers.arrayElements([...users, target], rand(0, 8));
    for (const liker of likers) {
      try {
        await prisma.postLike.create({ data: { postId: post.id, userId: liker.id } });
        likeCount++;
      } catch {}
    }
    const commenters = faker.helpers.arrayElements([...users, target], rand(0, 3));
    for (const commenter of commenters) {
      const comment = await prisma.comment.create({
        data: { postId: post.id, userId: commenter.id, content: faker.lorem.sentence() },
      });
      commentCount++;
      // occasional reply
      if (Math.random() < 0.4) {
        await prisma.comment.create({
          data: { postId: post.id, userId: pick(users).id, content: faker.lorem.sentence(), parentId: comment.id },
        });
        commentCount++;
      }
    }
  }
  console.log(`Created ${likeCount} post likes, ${commentCount} comments.`);

  // 8. Video engagement + target's watch data (my-profile sub-screens)
  let vLikes = 0;
  let vComments = 0;
  for (const video of videos) {
    for (const u of faker.helpers.arrayElements(users, rand(2, 8))) {
      try {
        await prisma.videoLike.create({ data: { videoId: video.id, userId: u.id } });
        vLikes++;
      } catch {}
    }
    for (const u of faker.helpers.arrayElements(users, rand(0, 4))) {
      await prisma.videoComment.create({ data: { videoId: video.id, userId: u.id, content: faker.lorem.sentence() } });
      vComments++;
    }
  }
  // Target's personal video activity
  const targetVideos = faker.helpers.arrayElements(videos, Math.min(8, videos.length));
  for (let i = 0; i < targetVideos.length; i++) {
    const v = targetVideos[i];
    if (i < 6) {
      try {
        await prisma.videoLike.create({ data: { videoId: v.id, userId: target.id } });
        vLikes++;
      } catch {}
    }
    if (i < 4) {
      await prisma.videoComment.create({ data: { videoId: v.id, userId: target.id, content: faker.lorem.sentence() } });
      vComments++;
    }
    if (i < 5) {
      try {
        await prisma.watchHistory.create({
          data: {
            userId: target.id,
            videoId: v.id,
            progress: rand(10, 100),
            completed: Math.random() < 0.5,
            lastWatchedAt: subHours(new Date(), rand(1, 200)),
          },
        });
      } catch {}
      try {
        await prisma.videoView.create({ data: { videoId: v.id, userId: target.id } });
      } catch {}
    }
    if (i >= 4) {
      try {
        await prisma.watchLater.create({ data: { userId: target.id, videoId: v.id } });
      } catch {}
    }
  }
  console.log(`Created ${vLikes} video likes, ${vComments} video comments, + target watch history/later.`);

  // 9. Conversations with messages (messaging widget + screens)
  const chatPartners = users.slice(0, 6);
  let convCount = 0;
  let msgCount = 0;
  for (let i = 0; i < chatPartners.length; i++) {
    const partner = chatPartners[i];
    const conversation = await prisma.conversation.create({
      data: { participant1Id: target.id, participant2Id: partner.id, createdAt: subDays(new Date(), rand(1, 20)) },
    });
    convCount++;

    const total = rand(3, 8);
    let lastMsg = null;
    const leaveUnread = i % 2 === 0; // half the conversations have unread incoming messages
    for (let m = 0; m < total; m++) {
      const fromPartner = m % 2 === 0; // alternate speakers
      const senderId = fromPartner ? partner.id : target.id;
      const recipientId = fromPartner ? target.id : partner.id;
      const createdAt = subMinutes(new Date(), (total - m) * rand(30, 300));
      const message = await prisma.message.create({
        data: { conversationId: conversation.id, senderId, content: faker.lorem.sentence(), createdAt },
      });
      msgCount++;
      // Unread only for the last couple of incoming (partner->target) messages in "unread" convos
      const isUnread = leaveUnread && fromPartner && m >= total - 2;
      await prisma.messageStatus.create({
        data: {
          messageId: message.id,
          conversationId: conversation.id,
          recipientId,
          isRead: !isUnread,
          readAt: isUnread ? null : createdAt,
          createdAt,
        },
      });
      lastMsg = message;
    }
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageId: lastMsg.id, lastMessageAt: lastMsg.createdAt },
    });
  }
  console.log(`Created ${convCount} conversations, ${msgCount} messages.`);

  // 10. Notifications targeting the user (Activity feed)
  const activities = [];
  // Follows
  for (const u of users.slice(0, 8)) {
    activities.push({
      type: 'CREATE_FOLLOW',
      sourceId: rand(1, 9999),
      sourceUserId: u.id,
      targetUserId: target.id,
      isNotificationActive: true,
      isNotificationRead: Math.random() < 0.4,
      createdAt: subHours(new Date(), rand(1, 240)),
    });
  }
  // Likes / comments on the target's content-ish (generic notifications)
  for (let i = 0; i < 10; i++) {
    const type = pick(['POST_LIKE', 'CREATE_COMMENT', 'COMMENT_LIKE', 'CREATE_REPLY']);
    activities.push({
      type,
      sourceId: rand(1, 9999),
      targetId: rand(1, 9999),
      sourceUserId: pick(users).id,
      targetUserId: target.id,
      isNotificationActive: true,
      isNotificationRead: Math.random() < 0.5,
      createdAt: subHours(new Date(), rand(1, 240)),
    });
  }
  await prisma.activity.createMany({ data: activities });
  console.log(`Created ${activities.length} notifications for the target user.`);

  console.log(
    '\n✅ Seed complete. Sign in as the target user and check: Feed, Discover, Videos, Channels, Messages, Notifications, and My Profile sub-screens.',
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('Seed failed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
