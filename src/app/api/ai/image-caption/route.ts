import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';

export interface ImageCaptionRequest {
  imageUrl: string;
  context?: string;
}

export interface ImageCaptionResponse {
  success: boolean;
  caption?: string;
  altText?: string;
  hashtags?: string[];
  error?: string;
}

// Simulated AI image caption generation - In production, use vision API
const generateImageCaption = async (
  imageUrl: string,
  context?: string,
): Promise<{
  caption: string;
  altText: string;
  hashtags: string[];
}> => {
  // Simulate processing delay
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // In production, this would call a vision API (GPT-4V, Claude Vision, etc.)
  const captions = [
    'Capturing moments that matter ✨',
    'Every picture tells a story 📸',
    'Living in the moment 🌟',
    'Creating memories one photo at a time 💫',
    'Beauty in simplicity 🌸',
    'Grateful for these moments 🤲',
    'Blessed and thankful 🙏',
    "Life's beautiful journey continues ☀️",
  ];

  const altTexts = [
    'A beautiful moment captured in time',
    'An inspiring image sharing a special moment',
    "A meaningful photograph sharing life's journey",
    'An engaging visual story',
  ];

  const hashtagSets = [
    ['#photography', '#moments', '#blessed', '#grateful', '#life'],
    ['#picoftheday', '#beautiful', '#inspire', '#community', '#faith'],
    ['#lifestyle', '#memories', '#love', '#peace', '#reflection'],
  ];

  const contextHashtags = context
    ? context
        .split(' ')
        .filter((w) => w.length > 3)
        .slice(0, 3)
        .map((w) => `#${w.toLowerCase().replace(/[^a-z]/g, '')}`)
    : [];

  return {
    caption: captions[Math.floor(Math.random() * captions.length)],
    altText: altTexts[Math.floor(Math.random() * altTexts.length)],
    hashtags: [...contextHashtags, ...hashtagSets[Math.floor(Math.random() * hashtagSets.length)]].slice(0, 7),
  };
};

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return NextResponse.json<ImageCaptionResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body: ImageCaptionRequest = await req.json();
    const { imageUrl, context } = body;

    if (!imageUrl) {
      return NextResponse.json<ImageCaptionResponse>({ success: false, error: 'Missing image URL' }, { status: 400 });
    }

    const result = await generateImageCaption(imageUrl, context);

    return NextResponse.json<ImageCaptionResponse>({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Image caption error:', error);
    return NextResponse.json<ImageCaptionResponse>(
      { success: false, error: 'Failed to generate caption' },
      { status: 500 },
    );
  }
}
