/**
 * Inbox link for a Marketplace chat. The inbox is split into buying/selling sides, so the
 * link has to name the side the viewer is on for that listing, or the chat won't be listed.
 */
export function marketplaceChatHref(
  chatId: number,
  viewerId: string | undefined,
  listingSellerId: string | null | undefined,
) {
  const side = viewerId && viewerId === listingSellerId ? 'selling' : 'buying';
  return `/marketplace?tab=inbox&side=${side}&chat=${chatId}`;
}
