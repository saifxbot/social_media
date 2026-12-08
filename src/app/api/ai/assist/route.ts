import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { generateText } from '@/lib/aiGenerate';
import { moderateContent, getModerationErrorMessage, logModerationEvent } from '@/lib/contentModeration';
import { AI_PROMPTS, AI_MAX_TOKENS, AI_TEMPERATURES } from '@/lib/aiPrompts';
import { checkAndHandleRateLimit } from '@/lib/rateLimit';
import { validateAIResponse, logValidationFailure } from '@/lib/aiValidation';
import { getFallbackImprovement } from '@/lib/aiFallbacks';

export type AIAssistAction =
  | 'improve'
  | 'grammar'
  | 'funnier'
  | 'professional'
  | 'emotional'
  | 'concise'
  | 'engaging'
  | 'hashtags'
  | 'viral_hook'
  | 'ad_write_headline'
  | 'ad_write_description'
  | 'ad_improve_headline'
  | 'ad_improve_description';

export interface AIAssistRequest {
  text: string;
  action: AIAssistAction;
  /** Optional brief for ad copy generation (campaign/ad context). */
  context?: string;
}

export interface AIAssistResponse {
  success: boolean;
  result?: string;
  error?: string;
}

const AD_ACTIONS = new Set<AIAssistAction>([
  'ad_write_headline',
  'ad_write_description',
  'ad_improve_headline',
  'ad_improve_description',
]);

const processAIRequest = async (text: string, action: AIAssistAction, context?: string): Promise<string> => {
  let promptContent: string;

  if (action === 'ad_write_headline') {
    promptContent = AI_PROMPTS.ad_write_headline(context || text);
  } else if (action === 'ad_write_description') {
    promptContent = AI_PROMPTS.ad_write_description(context || text);
  } else if (action === 'ad_improve_headline') {
    promptContent = AI_PROMPTS.ad_improve_headline(text);
  } else if (action === 'ad_improve_description') {
    promptContent = AI_PROMPTS.ad_improve_description(text);
  } else {
    promptContent = AI_PROMPTS[action](text);
  }

  const result = await generateText({
    content: promptContent,
    max_tokens: AI_MAX_TOKENS[action],
    temperature: AI_TEMPERATURES[action],
    action,
  });

  return result;
};

function stripWrappingQuotes(value: string) {
  return value
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return NextResponse.json<AIAssistResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const rateLimitError = await checkAndHandleRateLimit(user.id, 'ai-assist');
    if (rateLimitError) return rateLimitError;

    const body: AIAssistRequest = await req.json();
    const { text, action, context } = body;

    if (!action) {
      return NextResponse.json<AIAssistResponse>({ success: false, error: 'Missing action' }, { status: 400 });
    }

    const isAdWrite = action === 'ad_write_headline' || action === 'ad_write_description';
    const sourceText = (text || '').trim();
    const sourceContext = (context || '').trim();

    if (!isAdWrite && !sourceText) {
      return NextResponse.json<AIAssistResponse>({ success: false, error: 'Missing text or action' }, { status: 400 });
    }
    if (isAdWrite && !sourceText && !sourceContext) {
      return NextResponse.json<AIAssistResponse>(
        { success: false, error: 'Add a campaign/ad name or draft text first.' },
        { status: 400 },
      );
    }

    const moderationInput = sourceText || sourceContext;
    const inputModeration = await moderateContent(moderationInput);
    if (!inputModeration.allowed) {
      logModerationEvent(user.id, `ai-assist-input-${action}`, moderationInput, inputModeration);
      return NextResponse.json<AIAssistResponse>(
        {
          success: false,
          error: getModerationErrorMessage(inputModeration),
        },
        { status: 400 },
      );
    }

    const result = await processAIRequest(sourceText || sourceContext, action, sourceContext || undefined);
    const cleaned = stripWrappingQuotes(result);

    const maxLength = action.includes('headline') ? 100 : AD_ACTIONS.has(action) ? 500 : 2000;
    const validation = validateAIResponse(cleaned, {
      minLength: 3,
      maxLength,
      format: 'text',
      contentRules: {
        noUrls: true,
        noEmails: true,
        noPhone: true,
        maxEmojis: 6,
      },
    });

    let finalResult = cleaned;
    if (!validation.valid) {
      logValidationFailure(`ai-assist-${action}`, cleaned, validation);
      console.warn(`AI validation failed for ${action}, using fallback`);
      finalResult = AD_ACTIONS.has(action)
        ? cleaned.slice(0, maxLength) || getFallbackImprovement(sourceText || sourceContext)
        : getFallbackImprovement(sourceText || sourceContext);
    } else {
      finalResult = validation.sanitized as string;
    }

    if (action.includes('headline')) finalResult = finalResult.slice(0, 100);
    if (action.includes('description')) finalResult = finalResult.slice(0, 500);

    const outputModeration = await moderateContent(finalResult);
    if (!outputModeration.allowed) {
      logModerationEvent(user.id, `ai-assist-output-${action}`, finalResult, outputModeration);
      return NextResponse.json<AIAssistResponse>(
        {
          success: false,
          error:
            'The AI generated content that does not meet our community guidelines. Please try rephrasing your input.',
        },
        { status: 500 },
      );
    }

    return NextResponse.json<AIAssistResponse>({
      success: true,
      result: finalResult,
    });
  } catch (error) {
    console.error('AI assist error:', error);
    const message = error instanceof Error ? error.message : '';
    const friendly =
      /TOGETHER_API_KEY|Bearer undefined|401|403|Together AI API error: 40/i.test(message)
        ? 'Together AI rejected the request. Check TOGETHER_API_KEY and that your Together account has billing unlocked (not read-only).'
        : /Together AI API error|All models failed|Empty response/i.test(message)
          ? 'Together AI is unavailable right now. Confirm billing is active and try again.'
          : 'Failed to process request';
    return NextResponse.json<AIAssistResponse>({ success: false, error: friendly }, { status: 500 });
  }
}
