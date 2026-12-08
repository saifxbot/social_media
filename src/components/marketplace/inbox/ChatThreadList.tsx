'use client';

/**
 * The left column of the inbox: one row per listing-scoped thread.
 *
 * Each row leads with the item thumbnail rather than the avatar, because the thing a
 * Marketplace conversation is *about* is the item — the same person can occupy several
 * rows at once, and the photo is what tells them apart at a glance.
 */
import { formatDistanceToNow } from 'date-fns';
import { ImageOff, Inbox, Search } from 'lucide-react';
import { GetMarketplaceChat } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { AmanahInput, AmanahSkeleton, AmanahEmptyState, AmanahBadge, AmanahButton } from '@/components/shared/amanah';
import { ChatAvatar } from './ChatAvatar';
import { useTranslations } from 'next-intl';

function RowSkeleton() {
  const t = useTranslations('marketplace');
  return (
    <div className="flex items-center gap-3 px-3 py-3">
      <AmanahSkeleton className="h-14 w-14 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2">
        <AmanahSkeleton className="h-3.5 w-2/3" />
        <AmanahSkeleton className="h-3 w-full" />
      </div>
    </div>
  );
}

function ThreadRow({
  chat,
  active,
  onSelect,
}: {
  chat: GetMarketplaceChat;
  active: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('marketplace');
  const preview = chat.lastMessage
    ? chat.lastMessage.fromViewer
      ? t('youPrefix', { body: chat.lastMessage.body })
      : chat.lastMessage.body
    : t('noMessagesYet');

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active}
      className={cn(
        'group flex w-full items-center justify-start gap-3.5 rounded-xl px-3 py-2.5 text-left font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        active ? 'bg-primary/10' : 'hover:bg-muted/60',
      )}>
      <span className="relative shrink-0">
        <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-muted ring-1 ring-border/60">
          {chat.listing.image ? (
            <img src={chat.listing.image} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageOff className="h-5 w-5 text-muted-foreground" />
          )}
        </span>
        {/* The avatar rides the corner of the item so the row answers both "what" and "who". */}
        <ChatAvatar
          user={chat.otherUser}
          className="absolute -bottom-0.5 -right-0.5 h-5 w-5 text-[8px] ring-2 ring-card shadow-xs"
        />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              'truncate text-sm text-foreground',
              chat.isUnread ? 'font-bold' : 'font-semibold',
            )}>
            {chat.listing.title}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {formatDistanceToNow(new Date(chat.lastMessageAt))
              .replace('about ', '')
              .replace('less than a minute', 'now')}
          </span>
        </span>

        <span className="mt-0.5 flex items-center gap-1.5">
          <span className="truncate text-xs font-medium text-muted-foreground">{chat.otherUser.name}</span>
          <span className="text-muted-foreground/40">·</span>
          <span className="shrink-0 text-xs font-semibold text-foreground/80">
            {formatPrice(chat.listing.price, chat.listing.currency)}
          </span>
          {chat.listing.status === 'SOLD' && (
            <AmanahBadge variant="danger" className="shrink-0 px-1.5">
              Sold
            </AmanahBadge>
          )}
        </span>

        <span className="mt-0.5 flex items-center gap-2">
          <span
            className={cn(
              'truncate text-xs',
              chat.isUnread ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}>
            {preview}
          </span>
          {chat.isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
        </span>
      </span>
    </button>
  );
}

export function ChatThreadList({
  chats,
  isPending,
  activeChatId,
  onSelect,
  search,
  onSearchChange,
  emptyLabel,
}: {
  chats: GetMarketplaceChat[];
  isPending: boolean;
  activeChatId: number | null;
  onSelect: (chatId: number) => void;
  search: string;
  onSearchChange: (value: string) => void;
  emptyLabel: string;
}) {
  const t = useTranslations('marketplace');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-3 pb-2 pt-3">
        <AmanahInput
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('searchConversations')}
          aria-label={t('searchConversations')}
          leadingElement={<Search className="h-4 w-4 text-muted-foreground" />}
          className="h-10 min-h-10 rounded-full border-border bg-muted/40 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-background"
        />
      </div>

      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {isPending ? (
          Array.from({ length: 6 }).map((_, i) => <RowSkeleton key={i} />)
        ) : chats.length === 0 ? (
          <AmanahEmptyState
            icon={<Inbox className="h-6 w-6" />}
            title={search ? t('noMatches') : t('nothingHereYet')}
            description={search ? t('tryDifferentName') : emptyLabel}
          />
        ) : (
          chats.map((chat) => (
            <ThreadRow
              key={chat.id}
              chat={chat}
              active={chat.id === activeChatId}
              onSelect={() => onSelect(chat.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}