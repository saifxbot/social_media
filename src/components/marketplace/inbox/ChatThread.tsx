'use client';

/**
 * The right column of the inbox: the open thread.
 *
 * Pinned above the messages is the listing the chat is about, with the actions that
 * belong to the viewer's side of it — a buyer gets "Make an offer", a seller gets
 * "Mark sold". That header is what makes this a Marketplace chat and not a DM.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { format, isToday, isYesterday } from 'date-fns';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  Handshake,
  ImageOff,
  Loader2,
  MessageSquareDashed,
  Send,
} from 'lucide-react';
import { GetMarketplaceChatMessage, GetMarketplaceChatThread } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { useMarketplaceListingQuery } from '@/features/marketplace/hooks/useMarketplaceListingQuery';
import {
  useArchiveMarketplaceChatMutation,
  useMarketplaceChatThreadQuery,
  useSendMarketplaceMessageMutation,
  useStartMarketplaceChatMutation,
} from '@/features/marketplace/hooks/useChatQueries';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { ChatAvatar } from './ChatAvatar';
import { useTranslations } from 'next-intl';

/** Openers offered on an empty thread, so neither side has to compose the first line. */
const BUYER_STARTER_KEYS = ['quickIsAvailable', 'quickNegotiable', 'quickMorePhotos'] as const;
const SELLER_STARTER_KEYS = [
  'sellerStarterAvailable',
  'sellerStarterMeet',
  'sellerStarterNegotiable',
] as const;

const LISTING_STATUS_KEYS: Record<string, string> = {
  SOLD: 'statusSold',
  RESERVED: 'statusReserved',
  EXPIRED: 'statusExpired',
  DRAFT: 'statusDraft',
};

function dayLabel(date: Date, tCommon: (key: string) => string) {
  if (isToday(date)) return tCommon('today');
  if (isYesterday(date)) return tCommon('yesterday');
  return format(date, 'd MMM yyyy');
}

/** Groups consecutive messages under one date heading, the way every chat client does. */
function groupByDay(messages: GetMarketplaceChatMessage[], tCommon: (key: string) => string) {
  const groups: { label: string; messages: GetMarketplaceChatMessage[] }[] = [];

  for (const message of messages) {
    const label = dayLabel(new Date(message.createdAt), tCommon);
    const current = groups[groups.length - 1];
    if (current?.label === label) {
      current.messages.push(message);
    } else {
      groups.push({ label, messages: [message] });
    }
  }

  return groups;
}

function Bubble({ message }: { message: GetMarketplaceChatMessage }) {
  return (
    <div className={cn('flex', message.fromViewer ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[75%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm',
          message.fromViewer
            ? 'rounded-br-md bg-primary text-primary-foreground'
            : 'rounded-bl-md bg-muted text-foreground',
        )}>
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p
          className={cn(
            'mt-0.5 text-right text-[10px]',
            message.fromViewer ? 'text-primary-foreground/70' : 'text-muted-foreground',
          )}>
          {format(new Date(message.createdAt), 'HH:mm')}
        </p>
      </div>
    </div>
  );
}

export function ChatThreadEmptyState() {
  const t = useTranslations('marketplace');
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <MessageSquareDashed className="h-12 w-12 text-muted-foreground/40" />
      <p className="text-sm font-semibold text-foreground">{t('selectConversation')}</p>
      <p className="max-w-xs text-xs text-muted-foreground">
        {t('selectConversationHint')}
      </p>
    </div>
  );
}

/** Compose against a listing before any chat row exists — first send creates the thread. */
export function PendingListingChat({
  listingId,
  onBack,
  onStarted,
  onMakeOffer,
}: {
  listingId: number;
  onBack: () => void;
  onStarted: (chatId: number) => void;
  onMakeOffer: (listingId: number) => void;
}) {
  const t = useTranslations('marketplace');
  const { data: listing, isPending, isError } = useMarketplaceListingQuery(listingId);
  const startChat = useStartMarketplaceChatMutation();
  const { notifyError } = useErrorNotifier();
  const [draft, setDraft] = useState('');

  const send = (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || startChat.isPending) return;
    setDraft('');
    startChat.mutate(
      { listingId, body: trimmed },
      {
        onSuccess: (chat) => {
          if (chat) onStarted(chat.id);
        },
        onError: (error) => {
          setDraft(trimmed);
          notifyError(error, t('messageNotSent'));
        },
      },
    );
  };

  if (isError) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
        {t('conversationLoadError')}
      </div>
    );
  }

  if (isPending || !listing) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const sellerName = listing.seller.name.split(' ')[0];
  const listingIsLive = listing.status === 'ACTIVE';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('backToConversations')}
            className="-ml-1 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted lg:hidden">
            <ArrowLeft className="h-4 w-4" />
          </button>

          <ChatAvatar user={listing.seller} className="h-9 w-9" />

          <div className="min-w-0 flex-1">
            <Link
              href={`/marketplace/seller/${listing.seller.username}`}
              className="block truncate text-sm font-semibold text-foreground hover:underline">
              {listing.seller.name}
            </Link>
            <p className="text-[11px] text-muted-foreground">
              {t('buyerSellerHandle', { role: t('sellerRole'), username: listing.seller.username })}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3 rounded-xl border border-border/60 bg-muted/40 p-2">
          <Link href={`/marketplace/${listing.id}`} className="shrink-0">
            <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-border/60">
              {listing.images[0] ? (
                <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImageOff className="h-4 w-4 text-muted-foreground" />
              )}
            </span>
          </Link>

          <div className="min-w-0 flex-1">
            <Link
              href={`/marketplace/${listing.id}`}
              className="block truncate text-sm font-medium text-foreground hover:underline">
              {listing.title}
            </Link>
            <p className="text-sm font-bold text-foreground">{formatPrice(listing.price, listing.currency)}</p>
          </div>

          {listingIsLive && (
            <button
              type="button"
              onClick={() => onMakeOffer(listing.id)}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20">
              <Handshake className="h-3.5 w-3.5" />
              {t('makeOffer')}
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="py-10 text-center">
          <p className="text-xs text-muted-foreground">{t('noMessagesYetHint')}</p>
        </div>
      </div>

      <div className="shrink-0 border-t border-border/60 px-4 py-3">
        <div className="mb-2 flex flex-wrap gap-2">
          {BUYER_STARTER_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => send(t(key))}
              className="rounded-full border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary">
              {t(key)}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t('messagePlaceholder', { name: sellerName })}
            aria-label={t('sendMessageAria')}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl border border-border bg-muted/40 px-4 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:bg-background"
          />
          <button
            type="submit"
            disabled={!draft.trim() || startChat.isPending}
            aria-label={t('sendMessageAria')}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-all hover:brightness-110 disabled:opacity-40">
            {startChat.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ChatThread({
  chatId,
  onBack,
  onMakeOffer,
  onMarkSold,
}: {
  chatId: number;
  /** Mobile only — the list and the thread share one column below `lg`. */
  onBack: () => void;
  onMakeOffer: (listingId: number) => void;
  onMarkSold: (listingId: number) => void;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const { data: thread, isPending, isError } = useMarketplaceChatThreadQuery(chatId);
  const sendMutation = useSendMarketplaceMessageMutation(chatId);
  const archiveMutation = useArchiveMarketplaceChatMutation();
  const { notifyError } = useErrorNotifier();
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const messages = thread?.messages ?? [];
  const groups = useMemo(() => groupByDay(messages, tCommon), [messages, tCommon]);
  const lastMessageId = messages[messages.length - 1]?.id;

  // Stick to the bottom as messages arrive, and jump there on a thread switch.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lastMessageId, chatId]);

  // A half-typed reply belongs to the thread it was typed in, not the next one.
  useEffect(() => setDraft(''), [chatId]);

  const send = (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || sendMutation.isPending) return;
    setDraft('');
    sendMutation.mutate(trimmed, {
      onError: (error) => {
        // Hand the text back rather than losing it to a failed request.
        setDraft(trimmed);
        notifyError(error, t('messageNotSent'));
      },
    });
  };

  if (isError) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
        {t('conversationLoadError')}
      </div>
    );
  }

  if (isPending || !thread) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isSeller = thread.viewerRole === 'SELLER';
  const starterKeys = isSeller ? SELLER_STARTER_KEYS : BUYER_STARTER_KEYS;
  const listingIsLive = thread.listing.status === 'ACTIVE';

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Who + which item. */}
      <div className="shrink-0 border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('backToConversations')}
            className="-ml-1 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted lg:hidden">
            <ArrowLeft className="h-4 w-4" />
          </button>

          <ChatAvatar user={thread.otherUser} className="h-9 w-9" />

          <div className="min-w-0 flex-1">
            <Link
              href={`/marketplace/seller/${thread.otherUser.username}`}
              className="block truncate text-sm font-semibold text-foreground hover:underline">
              {thread.otherUser.name}
            </Link>
            <p className="text-[11px] text-muted-foreground">
              {t('buyerSellerHandle', {
                role: isSeller ? t('buyer') : t('sellerRole'),
                username: thread.otherUser.username,
              })}
            </p>
          </div>

          <button
            type="button"
            title={thread.isArchived ? t('moveBackToInbox') : t('archiveConversation')}
            disabled={archiveMutation.isPending}
            onClick={() => archiveMutation.mutate({ chatId, archived: !thread.isArchived })}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60">
            {thread.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-3 rounded-xl border border-border/60 bg-muted/40 p-2">
          <Link href={`/marketplace/${thread.listing.id}`} className="shrink-0">
            <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-border/60">
              {thread.listing.image ? (
                <img src={thread.listing.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImageOff className="h-4 w-4 text-muted-foreground" />
              )}
            </span>
          </Link>

          <div className="min-w-0 flex-1">
            <Link
              href={`/marketplace/${thread.listing.id}`}
              className="block truncate text-sm font-medium text-foreground hover:underline">
              {thread.listing.title}
            </Link>
            <p className="text-sm font-bold text-foreground">
              {formatPrice(thread.listing.price, thread.listing.currency)}
              {thread.listing.status !== 'ACTIVE' && LISTING_STATUS_KEYS[thread.listing.status] && (
                <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(LISTING_STATUS_KEYS[thread.listing.status])}
                </span>
              )}
            </p>
          </div>

          {listingIsLive &&
            (isSeller ? (
              <button
                type="button"
                onClick={() => onMarkSold(thread.listing.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('markSold')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onMakeOffer(thread.listing.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20">
                <Handshake className="h-3.5 w-3.5" />
                {t('makeOffer')}
              </button>
            ))}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {groups.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs text-muted-foreground">
              {t('noMessagesYetHint')}
            </p>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="space-y-2">
              <div className="flex justify-center">
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </span>
              </div>
              {group.messages.map((message) => (
                <Bubble key={message.id} message={message} />
              ))}
            </div>
          ))
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border/60 px-4 py-3">
        {messages.length === 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {starterKeys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => send(t(key))}
                className="rounded-full border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary">
                {t(key)}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            // Enter sends, Shift+Enter breaks the line — the convention every chat uses.
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t('messagePlaceholder', { name: thread.otherUser.name.split(' ')[0] })}
            aria-label={t('sendMessageAria')}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl border border-border bg-muted/40 px-4 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:bg-background"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sendMutation.isPending}
            aria-label={t('sendMessageAria')}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-all hover:brightness-110 disabled:opacity-40">
            {sendMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
