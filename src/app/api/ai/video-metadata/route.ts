import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';

export interface VideoMetadataRequest {
  videoUrl?: string;
  thumbnailUrl?: string;
  duration?: number;
  context?: string;
}

export interface VideoMetadataResponse {
  success: boolean;
  titles?: string[];
  descriptions?: {
    short: string;
    long: string;
  };
  tags?: string[];
  error?: string;
}

// Simulated AI video metadata generation - In production, use video analysis API
const generateVideoMetadata = async (
  videoUrl?: string,
  thumbnailUrl?: string,
  duration?: number,
  context?: string,
): Promise<{
  titles: string[];
  descriptions: { short: string; long: string };
  tags: string[];
}> => {
  // Simulate processing delay
  await new Promise((resolve) => setTimeout(resolve, 1200));

  // In production, this would analyze video content
  const titleSets = [
    ['A Moment Worth Sharing', 'This Changed My Perspective', 'You Need to See This', 'The Journey Continues'],
    ['Watch This Before Scrolling', "Life's Beautiful Moments", 'Something Special Today', 'A Story Worth Telling'],
    ["Don't Miss This", 'Sharing My Experience', 'What I Learned Today', 'This Touched My Heart'],
  ];

  const shortDescriptions = [
    'A meaningful moment captured on video. Watch and be inspired! 🌟',
    'Sharing this special experience with you all. Hope it resonates! ✨',
    'Sometimes the best stories are told through video. Enjoy! 📹',
    'A glimpse into something beautiful. Let me know your thoughts! 💭',
  ];

  const longDescriptions = [
    "In this video, I wanted to share something that has been on my mind. Life is full of beautiful moments, and sometimes we need to pause and appreciate them. I hope this resonates with you and brings a smile to your day. Don't forget to like and share if you enjoyed it! 🙏",
    'Thank you for taking the time to watch this. Every moment in life is a gift, and I believe in sharing these experiences with our community. Your support means the world to me. Let me know in the comments what you think! 💖',
    "This video captures a moment that I felt compelled to share. In our fast-paced world, it's important to slow down and appreciate the little things. I hope you find value in this content. Peace and blessings to all! 🌸",
  ];

  const tagSets = [
    ['inspiration', 'motivation', 'lifestyle', 'community', 'blessed', 'faith', 'gratitude'],
    ['video', 'share', 'moments', 'life', 'peace', 'love', 'journey'],
    ['content', 'vlog', 'story', 'experience', 'reflection', 'growth', 'mindfulness'],
  ];

  const contextTags = context
    ? context
        .split(' ')
        .filter((w) => w.length > 3)
        .slice(0, 4)
        .map((w) => w.toLowerCase().replace(/[^a-z]/g, ''))
    : [];

  return {
    titles: titleSets[Math.floor(Math.random() * titleSets.length)],
    descriptions: {
      short: shortDescriptions[Math.floor(Math.random() * shortDescriptions.length)],
      long: longDescriptions[Math.floor(Math.random() * longDescriptions.length)],
    },
    tags: [...contextTags, ...tagSets[Math.floor(Math.random() * tagSets.length)]].slice(0, 10),
  };
};

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return NextResponse.json<VideoMetadataResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body: VideoMetadataRequest = await req.json();
    const { videoUrl, thumbnailUrl, duration, context } = body;

    const result = await generateVideoMetadata(videoUrl, thumbnailUrl, duration, context);

    return NextResponse.json<VideoMetadataResponse>({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Video metadata error:', error);
    return NextResponse.json<VideoMetadataResponse>(
      { success: false, error: 'Failed to generate metadata' },
      { status: 500 },
    );
  }
}
