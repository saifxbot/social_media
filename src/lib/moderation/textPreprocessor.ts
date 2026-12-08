/**
 * Text Preprocessing Utilities for Islamic Content Moderation
 * Ported from Moderation Najaf Python module (preprocess.py)
 */

export function cleanMild(text: string): string {
  if (!text) return '';

  // 1. Strip HTML tags
  let result = text.replace(/<[^>]+>/g, '');

  // 2. Unicode NFKC normalization
  result = result.normalize('NFKC');

  // 3. Strip zero-width and control characters (\u200B-\u200F, \uFEFF)
  result = result.replace(/[\u200B-\u200F\uFEFF\u00AD\u200D\u2060\u2061-\u2064]/g, '');

  return result.trim();
}

const HOMOGLYPHS: Record<string, string> = {
  а: 'a',
  о: 'o',
  е: 'e',
  с: 'c',
  р: 'p',
  х: 'x',
  у: 'y',
  А: 'A',
  О: 'O',
  Е: 'E',
  С: 'C',
  Р: 'P',
  Х: 'X',
  У: 'Y',
  і: 'i',
  ɡ: 'g',
  ƅ: 'b',
  ɗ: 'd',
};

const URDU_CHARS = new Set(['ں', 'ہ', 'ے', 'ٹ', 'ڈ', 'ڑ']);

export function deobfuscateLeetspeak(text: string): string {
  if (!text) return '';

  let result = text;

  // 1. Keyboard Unicode Normalization (Urdu / Persian / Pashto -> Canonical Arabic)
  result = result.replace(/\u06a9/g, '\u0643'); // Keheh ک -> Kaf ك
  result = result.replace(/\u06cc/g, '\u064a'); // Farsi Yeh ی -> Arabic Yeh ي
  result = result.replace(/\u06c1/g, '\u0647'); // Goal Heh ہ -> Arabic Heh ه

  // 2. Specific profanity / slur leetspeak patterns with asterisks/symbols
  const patterns: [RegExp, string][] = [
    [/\bf[\*\@!1]+ck\b/gi, 'fuck'],
    [/\bf[\*\@!1]+k\b/gi, 'fuck'],
    [/\bb[\*!1]+tch\b/gi, 'bitch'],
    [/\bsh[\*!1]+t\b/gi, 'shit'],
    [/\bd[\*!1]+ck\b/gi, 'dick'],
    [/\bc[\*@]+nt\b/gi, 'cunt'],
    [/\bp[\*!1]+ssy\b/gi, 'pussy'],
    [/\bwh[\*@0]+re\b/gi, 'whore'],
    [/\bsl[\*@u]+t\b/gi, 'slut'],
    [/\bk[\*@]fir\b/gi, 'kafir'],
    [/\ba[\$\*]{2,}hole\b/gi, 'asshole'],
    [/\b[@\*]sshole\b/gi, 'asshole'],
    [/\ba[\$\*]{2,}\b/gi, 'ass'],
  ];
  for (const [p, repl] of patterns) {
    result = result.replace(p, repl);
  }

  // 3. General leetspeak inside words (only when surrounded by letters)
  result = result.replace(/(?<=[a-zA-Z])@(?=[a-zA-Z])/g, 'a');
  result = result.replace(/(?<=[a-zA-Z])\$(?=[a-zA-Z])/g, 's');
  result = result.replace(/(?<=[a-zA-Z])0(?=[a-zA-Z])/g, 'o');
  result = result.replace(/(?<=[a-zA-Z])[!1](?=[a-zA-Z])/g, 'i');
  result = result.replace(/(?<=[a-zA-Z])3(?=[a-zA-Z])/g, 'e');

  // 4. Mention masking: ONLY when preceded by whitespace or at string start
  result = result.replace(/(^|\s)@\w+/g, '$1[USER]');

  return result;
}

export function cleanAggressive(text: string): string {
  if (!text) return '';

  // Start with mild cleaning
  let result = cleanMild(text);

  // De-obfuscate leetspeak, asterisks, and keyboard variants
  result = deobfuscateLeetspeak(result);

  // Check if text is Urdu
  const isUrdu = Array.from(result).some((c) => URDU_CHARS.has(c));

  // Arabic letter normalization
  if (!isUrdu) {
    result = result.replace(/[أإآٱ]/g, 'ا');
    result = result.replace(/[ىئ]/g, 'ي');
    result = result.replace(/ؤ/g, 'و');
    result = result.replace(/ة/g, 'ه');
  }

  // Homoglyph Canonicalization (Cyrillic/Greek lookalikes to Latin)
  for (const [fake, real] of Object.entries(HOMOGLYPHS)) {
    result = result.split(fake).join(real);
  }

  // URLs masking
  result = result.replace(/https?:\/\/\S+|www\.\S+/g, '[URL]');

  // Remove Kashida / Tatweel
  result = result.replace(/ـ/g, '');

  // Uthmani Script Normalization (Dagger Alef -> Alef)
  result = result.replace(/\u0670/g, 'ا');

  // Remove Harakat/Tashkeel and Quranic stop signs
  result = result.replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, '');

  // Collapse Repeated Characters (e.g., kaaaafir -> kafir)
  result = result.replace(/(.)\1{2,}/g, '$1');

  // Collapse suspicious spacing (e.g. k a f i r or k.a.f.i.r -> kafir)
  const valid1LetterWords = new Set([
    'a', 'i', 'u', 'r', 'y', 'c', 'o', 'I', 'U', 'R', 'Y', 'C', 'O',
    'و', 'ف', 'ب', 'ك', 'ل', 'س', 'أ',
  ]);

  result = result.replace(
    /(?<![a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF])(?:[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF][\s.\-_]+){2,}[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF](?![a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF])/g,
    (match) => {
      const chars = match.match(/[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF]/g) || [];
      if (chars.length > 2 && chars[0] && valid1LetterWords.has(chars[0]) && match.startsWith(chars[0] + ' ')) {
        return chars[0] + ' ' + chars.slice(1).join('');
      }
      return chars.join('');
    },
  );

  // Preserve Hashtag token boundaries
  result = result.replace(/_/g, ' ').replace(/#/g, ' ');

  // Strip all general punctuation while preserving emojis and brackets []
  result = result.replace(/[!"$%&'()*+,\-./:;<=>?@\\^`{|}~،؛؟]/g, '');

  // Normalize whitespace
  result = result.replace(/\s+/g, ' ').trim();

  return result;
}
