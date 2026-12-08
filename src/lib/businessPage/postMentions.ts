const MENTION_PATTERN = /(^|\s)@\w+/;

export function postHasMention(content: string | null | undefined): boolean {
  if (!content) return false;
  return MENTION_PATTERN.test(content);
}
