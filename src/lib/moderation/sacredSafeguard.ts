import { cleanAggressive } from './textPreprocessor';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface SacredSafeguardResult {
  isSacred: boolean;
  score: number;
}

const PYTHON_SERVICE_URL = process.env.MODERATION_SERVICE_URL || 'http://127.0.0.1:8000';

/**
 * Check if the text matches Quran or Hadith in the Sacred Texts database.
 * First tries the local HTTP microservice (fastest), then falls back to python script execution.
 */
export async function checkSacredTextSafeguard(
  rawText: string,
  threshold = 0.75,
): Promise<SacredSafeguardResult> {
  if (!rawText || !rawText.trim()) {
    return { isSacred: false, score: 0.0 };
  }

  const cleaned = cleanAggressive(rawText).toLowerCase();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const hasArabic = /[\u0600-\u06FF]/.test(rawText);
  const minWords = hasArabic ? 3 : 5;
  if (words.length < minWords) {
    return { isSacred: false, score: 0.0 };
  }

  // 1. Try local microservice
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1000); // 1s timeout for local service

    const res = await fetch(`${PYTHON_SERVICE_URL}/v1/safeguard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: rawText, threshold }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      return {
        isSacred: Boolean(data.is_sacred),
        score: typeof data.score === 'number' ? data.score : 0.0,
      };
    }
  } catch {
    // Microservice might be offline or warming up; fall through to direct python invoke
  }

  // 2. Direct python script execution fallback
  try {
    const runnerCode = `
import json, sys
from safeguard import check_sacred_text_safeguard

text = sys.argv[1] if len(sys.argv) > 1 else ""
is_sacred, score = check_sacred_text_safeguard(text, threshold=${threshold})
print(json.dumps({"is_sacred": is_sacred, "score": score}))
`;
    const child = await execFileAsync('python3', ['-c', runnerCode, rawText], {
      cwd: path.join(process.cwd(), 'services/moderation'),
      timeout: 3000,
      maxBuffer: 1024 * 1024,
    });

    const output = JSON.parse(child.stdout.trim());
    return {
      isSacred: Boolean(output.is_sacred),
      score: typeof output.score === 'number' ? output.score : 0.0,
    };
  } catch {
    return { isSacred: false, score: 0.0 };
  }
}
