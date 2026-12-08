import { getCachedAIResponse, cacheAIResponse } from './aiCache';

interface generateTextRequestType {
  content: string;
  max_tokens: number;
  temperature: number;
  action?: string; // Optional: for TTL calculation
  bypassCache?: boolean; // Optional: force fresh generation
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AIProviderConfig {
  name: string;
  endpoint: string;
  apiKey?: string;
  models: string[];
  headers?: Record<string, string>;
}

function getActiveProviders(): AIProviderConfig[] {
  const providers: AIProviderConfig[] = [];

  // 1. OpenRouter (Free + Paid tiers, universal access)
  if (process.env.OPENROUTER_API_KEY?.trim()) {
    providers.push({
      name: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
      models: [
        'meta-llama/llama-3.3-70b-instruct',
        'google/gemini-2.0-flash-exp:free',
        'qwen/qwen-2.5-72b-instruct',
        'mistralai/mistral-7b-instruct:free',
      ],
      headers: {
        'HTTP-Referer': 'https://amanah.social',
        'X-Title': 'Amanah Social Media',
      },
    });
  }

  // 2. Groq (Ultra-fast, generous free tier)
  if (process.env.GROQ_API_KEY?.trim()) {
    providers.push({
      name: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: process.env.GROQ_API_KEY.trim(),
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    });
  }

  // 3. OpenAI
  if (process.env.OPENAI_API_KEY?.trim()) {
    providers.push({
      name: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: process.env.OPENAI_API_KEY.trim(),
      models: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
    });
  }

  // 4. Together AI
  if (process.env.TOGETHER_API_KEY?.trim()) {
    providers.push({
      name: 'TogetherAI',
      endpoint: 'https://api.together.xyz/v1/chat/completions',
      apiKey: process.env.TOGETHER_API_KEY.trim(),
      models: [
        'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
        'Qwen/Qwen2.5-72B-Instruct-Turbo',
        'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
      ],
    });
  }

  // 5. Local Ollama (if running on host or Docker)
  if (process.env.OLLAMA_ENDPOINT?.trim()) {
    providers.push({
      name: 'Ollama',
      endpoint: `${process.env.OLLAMA_ENDPOINT.trim()}/v1/chat/completions`,
      apiKey: 'ollama',
      models: ['qwen2.5:7b', 'llama3.1:8b', 'gemma2:9b'],
    });
  }

  return providers;
}

export const generateText = async ({
  content,
  max_tokens,
  temperature,
  action,
  bypassCache = false,
}: generateTextRequestType): Promise<string> => {
  // Try to get cached response first (unless bypassed)
  if (!bypassCache) {
    const cached = await getCachedAIResponse(content, temperature, max_tokens);
    if (cached) {
      console.log(`[AI Generate] Using cached response for ${action || 'unknown action'}`);
      return cached;
    }
  }

  const providers = getActiveProviders();

  if (providers.length === 0) {
    throw new Error(
      'No AI API key found. Please set OPENROUTER_API_KEY, GROQ_API_KEY, OPENAI_API_KEY, or TOGETHER_API_KEY in .env.local',
    );
  }

  let lastError: Error | null = null;

  for (const provider of providers) {
    for (const model of provider.models) {
      for (let retry = 0; retry < 2; retry++) {
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(provider.headers || {}),
          };

          if (provider.apiKey) {
            headers['Authorization'] = `Bearer ${provider.apiKey}`;
          }

          const response = await fetch(provider.endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model,
              messages: [{ role: 'user', content }],
              max_tokens,
              temperature,
            }),
          });

          if (response.status === 429) {
            console.warn(`[AI Generate] Rate limited on ${provider.name} (${model}), retrying in ${(retry + 1) * 1000}ms...`);
            await sleep(1000 * (retry + 1));
            continue;
          }

          if (!response.ok) {
            const errorText = await response.text();
            console.warn(`[AI Generate] ${provider.name} (${model}) error: ${response.status} - ${errorText.slice(0, 100)}`);
            throw new Error(`${provider.name} error: ${response.status}`);
          }

          const data = await response.json();
          const completion = data.choices?.[0]?.message?.content?.trim() ?? '';

          if (completion) {
            await cacheAIResponse(content, temperature, max_tokens, completion, action);
            return completion;
          }
        } catch (err) {
          lastError = err as Error;
        }
      }
    }
  }

  throw lastError || new Error('All AI providers failed');
};
