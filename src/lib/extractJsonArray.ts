// Helper to extract JSON array from AI response (handles various formats)
export function extractJsonArray(text: string): string[] | null {
  // Remove markdown code blocks
  const cleaned = text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Try to find a proper JSON array first
  const singleArrayMatch = cleaned.match(/\[[\s\S]*?\]/);
  if (singleArrayMatch) {
    try {
      const parsed = JSON.parse(singleArrayMatch[0]);
      if (Array.isArray(parsed) && parsed.length > 1) {
        return parsed.map((item) => String(item).trim()).filter((item) => item.length > 0);
      }
    } catch {
      // Fall through to other methods
    }
  }

  // Handle multiple separate arrays: ["post1"]\n\n["post2"]\n\n["post3"]
  const multiArrayMatches = cleaned.match(/\["[^"]+"\]/g);
  if (multiArrayMatches && multiArrayMatches.length >= 3) {
    const posts: string[] = [];
    for (const match of multiArrayMatches) {
      try {
        const parsed = JSON.parse(match);
        if (Array.isArray(parsed) && parsed[0]) {
          posts.push(String(parsed[0]).trim());
        }
      } catch {
        // Skip malformed entries
      }
    }
    if (posts.length >= 3) return posts.slice(0, 5);
  }

  // Extract quoted strings directly
  const quotedStrings = cleaned.match(/"([^"]{20,})"/g);
  if (quotedStrings && quotedStrings.length >= 3) {
    return quotedStrings
      .map((s) => s.replace(/^"|"$/g, '').trim())
      .filter((s) => s.length > 20)
      .slice(0, 5);
  }

  // Fallback: split by empty lines and clean up
  const paragraphs = cleaned
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^\[?"?|"?\]?$/g, '').trim())
    .filter((p) => p.length > 20 && !p.startsWith('[') && !p.startsWith('{'));

  return paragraphs.length >= 3 ? paragraphs.slice(0, 5) : null;
}
