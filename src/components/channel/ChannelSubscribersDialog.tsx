'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Subscriber {
  id: string;
  name: string | null;
  username: string | null;
  photo: string | null;
  subscribedAt: string;
}

interface SubscribersResponse {
  subscribers: Subscriber[];
  total: number;
  nextCursor: number | null;
}

interface ChannelSubscribersDialogProps {
  channelId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChannelSubscribersDialog({ channelId, open, onOpenChange }: ChannelSubscribersDialogProps) {
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (cursor: number | null) => {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ channelId: String(channelId) });
        if (cursor) params.set('cursor', String(cursor));
        const res = await fetch(`/api/channels/me/subscribers?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load subscribers');

        const result = data as SubscribersResponse;
        setSubscribers((prev) => (cursor ? [...prev, ...result.subscribers] : result.subscribers));
        setTotal(result.total);
        setNextCursor(result.nextCursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load subscribers');
      } finally {
        setIsLoading(false);
      }
    },
    [channelId],
  );

  // Refetch each time the dialog opens so the list is current.
  useEffect(() => {
    if (open) loadPage(null);
  }, [open, loadPage]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] grid-rows-[auto_minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle>Subscribers</DialogTitle>
          <DialogDescription>
            {total === null ? 'People subscribed to your channel' : `${total} ${total === 1 ? 'subscriber' : 'subscribers'}`}
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-2 min-h-0 overflow-y-auto px-2">
          {error ? (
            <div className="py-6 text-center text-sm">
              <p className="text-red-500">{error}</p>
              <button
                onClick={() => loadPage(null)}
                className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">
                Try again
              </button>
            </div>
          ) : subscribers.length === 0 && isLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : subscribers.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No subscribers yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {subscribers.map((sub) => {
                const displayName = sub.name || sub.username || 'Unknown user';
                const content = (
                  <>
                    <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full bg-primary/10">
                      {sub.photo ? (
                        <img src={sub.photo} alt={displayName} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-semibold text-primary">
                          {displayName[0].toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{displayName}</p>
                      {sub.username && <p className="truncate text-xs text-muted-foreground">@{sub.username}</p>}
                    </div>
                    <span className="flex-shrink-0 text-xs text-muted-foreground">
                      {new Date(sub.subscribedAt).toLocaleDateString()}
                    </span>
                  </>
                );
                return (
                  <li key={sub.id}>
                    {sub.username ? (
                      <Link
                        href={`/${sub.username}`}
                        className="flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-accent">
                        {content}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-2 py-3">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {nextCursor && !error && (
            <div className="flex justify-center py-3">
              <button
                onClick={() => loadPage(nextCursor)}
                disabled={isLoading}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50">
                {isLoading ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
