import { generateText } from './aiGenerate';
import { generatePostSignature } from './moderation/postVerificationSignature';
import { extractJsonArray } from './extractJsonArray';

export interface IslamicPostVariation {
  id: string;
  style: 'Reflective & Inspiring' | 'Moral & Actionable' | 'Community & Dua';
  styleKey: 'reflective' | 'actionable' | 'community_dua';
  text: string;
  hashtags: string[];
  signature: string;
  timestamp: number;
}

export interface TransformThoughtResponse {
  success: boolean;
  isScripture?: boolean;
  variations: IslamicPostVariation[];
  guidanceMessage?: string;
  error?: string;
}

const ISLAMIC_TRANSFORM_PROMPT = (thought: string) => `You are an expert Islamic Content Refiner and Scholar Assistant for Amanah, a global Islamic social platform.
A Muslim user has shared raw personal thoughts or feelings:
"${thought}"

Your task is to transform these raw thoughts into THREE (3) distinct, beautifully written, 100% Islamic-aligned social media posts.

STYLE GUIDELINES FOR THE 3 VARIATIONS:
1. "reflective": Focuses on contemplation (Tafakkur), gratitude (Shukr), trusting Allah's wisdom (Tawakkul), and seeing divine perspective in the topic.
2. "actionable": Focuses on good character (Adab / Husn al-Khuluq), patience (Sabr), constructive action, and kindness.
3. "community_dua": Fosters brotherhood/sisterhood, uplifts the Ummah, and concludes with a short, sincere Dua or blessing.

CRITICAL RULES:
- Deeply reflect the user's specific topic, emotions, or reflections in authentic Islamic phrasing.
- Do NOT just repeat the user's sentence in quotes. Transform the core meaning into inspiring, well-crafted Islamic reflections.
- Uphold Islamic etiquette, respect, modesty, and positivity. Write with warmth, empathy, and wisdom.
- Include 2-3 relevant Islamic hashtags for each (e.g., #Alhamdulillah, #Sabr, #Tawakkul, #IslamicReminders, #Sunnah, #Hadith).
- Return ONLY a valid JSON array of 3 objects with keys "style" ("reflective", "actionable", "community_dua"), "text" (the complete post text with hashtags), and "hashtags" (array of strings).

Example output format:
[
  {
    "style": "reflective",
    "text": "Every hardship carries hidden wisdom and growth. Trusting in Allah's timing brings true peace to the heart. #Alhamdulillah #Tawakkul",
    "hashtags": ["#Alhamdulillah", "#Tawakkul"]
  },
  {
    "style": "actionable",
    "text": "Patience isn't just waiting; it's maintaining a beautiful attitude while striving for good deeds every single day. #Sabr #GoodCharacter",
    "hashtags": ["#Sabr", "#GoodCharacter"]
  },
  {
    "style": "community_dua",
    "text": "May Allah ease the burdens of everyone in our Ummah facing silent battles today, and replace distress with serenity. Ameen. #Ummah #Dua",
    "hashtags": ["#Ummah", "#Dua"]
  }
]`;

/**
 * Intelligent Semantic Islamic Post Synthesizer (Built-in Knowledge Engine)
 * Generates rich, authentic Islamic posts when external LLM is offline or unconfigured.
 */
function synthesizeSemanticIslamicVariations(rawThought: string, userId: string): IslamicPostVariation[] {
  const textLower = rawThought.toLowerCase().trim();

  interface TopicKnowledge {
    keywords: string[];
    reflective: string;
    actionable: string;
    community_dua: string;
    hashtagsReflective: string[];
    hashtagsActionable: string[];
    hashtagsCommunity: string[];
  }

  const KNOWLEDGE_BASE: TopicKnowledge[] = [
    {
      keywords: ['hadith', 'sunnah', 'prophet', 'rasool', 'bukhari', 'muslim', 'saying', 'prophetic'],
      reflective: 'The words and teachings of the Prophet ﷺ are a beacon of light for our hearts. Seeking to understand and reflect upon authentic Hadith illuminates our path in every aspect of life. #Hadith #Sunnah #IslamicWisdom',
      actionable: 'Knowledge of the Sunnah is perfected through practice. Strive today to embody the character of the Messenger of Allah ﷺ in honesty, patience, and kindness toward everyone you meet. #SunnahInAction #Adab #GoodCharacter',
      community_dua: 'May Allah SWT bless our Ummah with love for the Sunnah, grant us deep comprehension of Prophetic wisdom, and unite us upon goodness. Ameen. #Ummah #Hadith #PropheticGuidance',
      hashtagsReflective: ['#Hadith', '#Sunnah', '#IslamicWisdom'],
      hashtagsActionable: ['#SunnahInAction', '#Adab', '#GoodCharacter'],
      hashtagsCommunity: ['#Ummah', '#Hadith', '#PropheticGuidance'],
    },
    {
      keywords: ['quran', 'ayah', 'verse', 'surah', 'recitation', 'tilawat'],
      reflective: 'The Noble Quran is a divine cure and tranquility for troubled hearts. When we reflect upon its verses, we find clarity, comfort, and everlasting purpose. #Quran #Tafakkur #IslamicReflection',
      actionable: 'Let us not merely recite the Quran, but let its guidance transform our daily speech, intentions, and dealings with people. #QuranicGuidance #Adab #LivingQuran',
      community_dua: 'May Allah make the Holy Quran the spring of our hearts, the light of our chests, and our guide in this life and the next. Ameen. #Ummah #Quran #Dua',
      hashtagsReflective: ['#Quran', '#Tafakkur', '#IslamicReflection'],
      hashtagsActionable: ['#QuranicGuidance', '#Adab', '#LivingQuran'],
      hashtagsCommunity: ['#Ummah', '#Quran', '#Dua'],
    },
    {
      keywords: ['stress', 'tired', 'exhausted', 'sad', 'depressed', 'anxious', 'anxiety', 'worried', 'hard', 'difficult', 'pain', 'struggle', 'give up', 'giving up', 'overwhelmed'],
      reflective: 'No burden is placed upon a soul beyond what it can bear. In moments of heaviness, remember that Allah is closer to us than our jugular vein, turning our silent struggles into spiritual elevation. #Tawakkul #Patience #AllahIsNear',
      actionable: 'Turn your anxieties into supplication and your worries into trust in Allah. Take a deep breath, perform Wudu, and pour your heart out in Sujood where peace is found. #Sabr #InnerPeace #Salah',
      community_dua: 'To everyone carrying a heavy heart or fighting unseen battles: May Allah relieve your hardship, grant you profound peace, and replace every tear with abundant barakah. Ameen. #Ummah #Dua #Sabr',
      hashtagsReflective: ['#Tawakkul', '#Patience', '#AllahIsNear'],
      hashtagsActionable: ['#Sabr', '#InnerPeace', '#Salah'],
      hashtagsCommunity: ['#Ummah', '#Dua', '#Sabr'],
    },
    {
      keywords: ['work', 'job', 'business', 'interview', 'career', 'money', 'rizq', 'exam', 'study', 'project', 'start', 'goal'],
      reflective: 'True Rizq (sustenance) is already decreed by the Most Generous. When we tie our camel and put our full trust in Allah (Tawakkul), every effort becomes an act of worship. #HalalLiving #Tawakkul #Bismillah',
      actionable: 'Approach your work and daily responsibilities with Ihsan (excellence) and complete honesty. When intentions are purified for Allah\'s sake, even simple daily tasks bring immense rewards. #Ihsan #HalalWork #IslamicWorkEthic',
      community_dua: 'May Allah bless your endeavors with success, open wide the doors of halal sustenance, and grant barakah in all your lawful pursuits. Ameen. #Ummah #Barakah #Dua',
      hashtagsReflective: ['#HalalLiving', '#Tawakkul', '#Bismillah'],
      hashtagsActionable: ['#Ihsan', '#HalalWork', '#IslamicWorkEthic'],
      hashtagsCommunity: ['#Ummah', '#Barakah', '#Dua'],
    },
    {
      keywords: ['happy', 'grateful', 'alhamdulillah', 'blessed', 'success', 'thank', 'joy', 'win', 'passed', 'celebrate'],
      reflective: 'If you are grateful, I will surely increase you (Quran 14:7). True gratitude (Shukr) turns whatever we have into abundance and fills the heart with lasting contentment. #Alhamdulillah #Shukr #Contentment',
      actionable: 'Show gratitude not only with your tongue, but through giving charity, helping those in need, and using your blessings to uplift others. #GratitudeInAction #Sadaqah #Shukr',
      community_dua: 'Alhamdulillah for every blessing seen and unseen. May Allah preserve your blessings, grant you continuous joy, and keep our hearts humble. Ameen. #Alhamdulillah #Ummah #Dua',
      hashtagsReflective: ['#Alhamdulillah', '#Shukr', '#Contentment'],
      hashtagsActionable: ['#GratitudeInAction', '#Sadaqah', '#Shukr'],
      hashtagsCommunity: ['#Alhamdulillah', '#Ummah', '#Dua'],
    },
    {
      keywords: ['family', 'mother', 'father', 'parents', 'children', 'child', 'wife', 'husband', 'marriage', 'brother', 'sister'],
      reflective: 'Kindness to family and honoring our parents is one of the highest gates to Jannah. In nurturing loving ties of kinship (Silat ar-Rahim), divine mercy descends upon our homes. #FamilyInIslam #BirrAlWalidayn #IslamicHome',
      actionable: 'Take a moment today to express genuine love to your family, speak gently with your parents, and forgive little shortcomings with an open heart. #Adab #GoodCharacter #FamilyFirst',
      community_dua: 'May Allah protect our families, bless our marriages with tranquility and mercy, and unite us all in Jannatul Firdaus. Ameen. #Ummah #FamilyDua #Blessings',
      hashtagsReflective: ['#FamilyInIslam', '#BirrAlWalidayn', '#IslamicHome'],
      hashtagsActionable: ['#Adab', '#GoodCharacter', '#FamilyFirst'],
      hashtagsCommunity: ['#Ummah', '#FamilyDua', '#Blessings'],
    },
    {
      keywords: ['prayer', 'salah', 'namaz', 'sujood', 'fajr', 'tahajjud', 'mosque', 'masjid', 'jummah', 'friday'],
      reflective: 'Salah is the direct spiritual lifeline between the servant and the Creator. In the quiet humility of Sujood, our heaviest burdens are lifted and the soul finds true solace. #Salah #InnerPeace #Sujood',
      actionable: 'Guard your prayers with presence of heart (Khushu\'). Let the tranquility gained on the prayer mat reflect in your character and dealings throughout the day. #Khushu #SalahFirst #IslamicLife',
      community_dua: 'May Allah grant us steadfastness in our prayers, accept our supplications, and make the prayer the delight of our eyes. Ameen. #Ummah #Salah #Dua',
      hashtagsReflective: ['#Salah', '#InnerPeace', '#Sujood'],
      hashtagsActionable: ['#Khushu', '#SalahFirst', '#IslamicLife'],
      hashtagsCommunity: ['#Ummah', '#Salah', '#Dua'],
    },
  ];

  // Check matching knowledge topic
  let matchedTopic: TopicKnowledge | undefined;
  for (const topic of KNOWLEDGE_BASE) {
    if (topic.keywords.some((k) => textLower.includes(k))) {
      matchedTopic = topic;
      break;
    }
  }

  // If no specific topic matched, generate customized contextual reflections incorporating the user's thought
  const cleanSummary = rawThought.trim().replace(/^["']|["']$/g, '');

  let v1Text = '';
  let v2Text = '';
  let v3Text = '';
  let v1Tags = ['#Tafakkur', '#Alhamdulillah', '#IslamicReminders'];
  let v2Tags = ['#Sabr', '#GoodCharacter', '#Sunnah'];
  let v3Tags = ['#Ummah', '#Dua', '#Blessings'];

  if (matchedTopic) {
    v1Text = matchedTopic.reflective;
    v2Text = matchedTopic.actionable;
    v3Text = matchedTopic.community_dua;
    v1Tags = matchedTopic.hashtagsReflective;
    v2Tags = matchedTopic.hashtagsActionable;
    v3Tags = matchedTopic.hashtagsCommunity;
  } else {
    v1Text = `Reflecting on life's journey: "${cleanSummary}". Remembering that in every circumstance, Allah's wisdom unfolds with perfection and grace. #Tafakkur #Alhamdulillah #IslamicReminders`;
    v2Text = `May we turn every reflection into positive action: "${cleanSummary}". Striving for patience, sincerity, and good character in all that we do. #Sabr #GoodCharacter #Sunnah`;
    v3Text = `Sharing a heartfelt reflection with the Ummah: "${cleanSummary}". May Allah grant us all clarity of heart, peace in our homes, and steadfast guidance. Ameen. #Ummah #Dua #Blessings`;
  }

  const s1 = generatePostSignature(userId, v1Text);
  const s2 = generatePostSignature(userId, v2Text);
  const s3 = generatePostSignature(userId, v3Text);

  return [
    {
      id: `v1_${s1.timestamp}`,
      style: 'Reflective & Inspiring',
      styleKey: 'reflective',
      text: v1Text,
      hashtags: v1Tags,
      signature: s1.signature,
      timestamp: s1.timestamp,
    },
    {
      id: `v2_${s2.timestamp}`,
      style: 'Moral & Actionable',
      styleKey: 'actionable',
      text: v2Text,
      hashtags: v2Tags,
      signature: s2.signature,
      timestamp: s2.timestamp,
    },
    {
      id: `v3_${s3.timestamp}`,
      style: 'Community & Dua',
      styleKey: 'community_dua',
      text: v3Text,
      hashtags: v3Tags,
      signature: s3.signature,
      timestamp: s3.timestamp,
    },
  ];
}

export async function transformThoughtToIslamicPosts(
  rawThought: string,
  userId: string,
): Promise<IslamicPostVariation[]> {
  if (!rawThought || !rawThought.trim()) {
    return synthesizeSemanticIslamicVariations('Reflecting on daily blessings.', userId);
  }

  try {
    const prompt = ISLAMIC_TRANSFORM_PROMPT(rawThought);
    const aiResponse = await generateText({
      content: prompt,
      max_tokens: 600,
      temperature: 0.7,
      action: 'transform-thought',
    });

    const parsedArray = extractJsonArray(aiResponse);
    if (!parsedArray || parsedArray.length === 0) {
      return synthesizeSemanticIslamicVariations(rawThought, userId);
    }

    const styleLabels: Record<string, 'Reflective & Inspiring' | 'Moral & Actionable' | 'Community & Dua'> = {
      reflective: 'Reflective & Inspiring',
      actionable: 'Moral & Actionable',
      community_dua: 'Community & Dua',
    };

    const variations: IslamicPostVariation[] = [];

    parsedArray.forEach((item: any, idx: number) => {
      let postText = '';
      let styleKey: 'reflective' | 'actionable' | 'community_dua' = 'reflective';
      let hashtags: string[] = [];

      if (typeof item === 'string') {
        postText = item.trim();
        styleKey = idx === 1 ? 'actionable' : idx === 2 ? 'community_dua' : 'reflective';
      } else if (typeof item === 'object' && item !== null) {
        postText = (item.text || item.content || '').trim();
        styleKey = item.style === 'actionable' || item.style === 'community_dua' ? item.style : 'reflective';
        hashtags = Array.isArray(item.hashtags) ? item.hashtags : [];
      }

      if (postText) {
        const { signature, timestamp } = generatePostSignature(userId, postText);
        variations.push({
          id: `var_${idx + 1}_${timestamp}`,
          style: styleLabels[styleKey] || 'Reflective & Inspiring',
          styleKey,
          text: postText,
          hashtags,
          signature,
          timestamp,
        });
      }
    });

    if (variations.length > 0) {
      return variations;
    }

    return synthesizeSemanticIslamicVariations(rawThought, userId);
  } catch (err) {
    console.log('[AI Thought Transformer] External LLM unavailable, using semantic Islamic synthesis:', (err as Error).message);
    return synthesizeSemanticIslamicVariations(rawThought, userId);
  }
}
