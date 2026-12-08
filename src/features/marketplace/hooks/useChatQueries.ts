'use client';

/**
 * Queries and mutations for the Marketplace inbox.
 *
 * There is no socket on these threads, so the open one polls. Two intervals rather than
 * one: the thread the user is reading refreshes quickly, the list behind it slowly —
 * a chat that lags feels broken, an inbox row that lags does not.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GetMarketplaceChat, GetMarketplaceChatMessage, GetMarketplaceChatThread } from '@/types/definitions';

export type ChatRole = 'buying' | 'selling';

export interface MarketplaceUnreadCounts {
  buying: number;
  selling: number;
  total: number;
}

const THREAD_POLL_MS = 5_000;
const LIST_POLL_MS = 20_000;

export const chatKeys = {
  all: ['marketplace', 'chats'] as const,
  list: (role: ChatRole, archived: boolean) => ['marketplace', 'chats', 'list', role, archived] as const,
  thread: (chatId: number) => ['marketplace', 'chats', 'thread', chatId] as const,
  unread: ['marketplace', 'chats', 'unread'] as const,
};

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

export function useMarketplaceChatsQuery(role: ChatRole, archived = false) {
  return useQuery({
    queryKey: chatKeys.list(role, archived),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/chats?role=${role}&archived=${archived}`);
      if (!res.ok) await readError(res, 'Failed to load your inbox.');
      return (await res.json()) as GetMarketplaceChat[];
    },
    refetchInterval: LIST_POLL_MS,
    staleTime: 5_000,
  });
}

/** The open thread. Loading it marks it read server-side, so the badge query is refreshed too. */
export function useMarketplaceChatThreadQuery(chatId: number | null) {
  const qc = useQueryClient();

  return useQuery({
    queryKey: chatKeys.thread(chatId ?? 0),
    enabled: chatId !== null,
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/chats/${chatId}`);
      if (!res.ok) await readError(res, 'Failed to open this chat.');
      const thread = (await res.json()) as GetMarketplaceChatThread;
      qc.invalidateQueries({ queryKey: chatKeys.unread });
      return thread;
    },
    refetchInterval: THREAD_POLL_MS,
  });
}

export function useMarketplaceUnreadQuery() {
  return useQuery({
    queryKey: chatKeys.unread,
    queryFn: async () => {
      const res = await fetch('/api/marketplace/chats/unread');
      if (!res.ok) await readError(res, 'Failed to load unread counts.');
      return (await res.json()) as MarketplaceUnreadCounts;
    },
    refetchInterval: LIST_POLL_MS,
  });
}

/** Buyer-side: resume an existing thread, or create one when sending the first message. */
export function useStartMarketplaceChatMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ listingId, body }: { listingId: number; body?: string }) => {
      const res = await fetch('/api/marketplace/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, body }),
      });
      if (res.status === 404 && !body) return null;
      if (!res.ok) await readError(res, 'Failed to message the seller.');
      return (await res.json()) as GetMarketplaceChat;
    },
    onSuccess: (chat) => {
      if (chat) qc.invalidateQueries({ queryKey: chatKeys.all });
    },
  });
}

export function useSendMarketplaceMessageMutation(chatId: number) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (body: string) => {
      const res = await fetch(`/api/marketplace/chats/${chatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) await readError(res, 'Failed to send the message.');
      return (await res.json()) as GetMarketplaceChatMessage;
    },
    // Append straight into the open thread rather than waiting for the next poll — a
    // message that takes seconds to appear reads as a failed send.
    onSuccess: (message) => {
      qc.setQueryData<GetMarketplaceChatThread>(chatKeys.thread(chatId), (thread) =>
        thread ? { ...thread, messages: [...thread.messages, message] } : thread,
      );
      qc.invalidateQueries({ queryKey: chatKeys.all });
    },
  });
}

export function useArchiveMarketplaceChatMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ chatId, archived }: { chatId: number; archived: boolean }) => {
      const res = await fetch(`/api/marketplace/chats/${chatId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived }),
      });
      if (!res.ok) await readError(res, 'Failed to update this chat.');
      return (await res.json()) as GetMarketplaceChat;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: chatKeys.all });
    },
  });
}
