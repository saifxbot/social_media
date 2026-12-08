'use client';

/**
 * The Marketplace inbox — a two-pane, Facebook-style chat split by which side of the
 * marketplace the viewer is on.
 */
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Archive, ShoppingBag, Store } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  ChatRole,
  useMarketplaceChatsQuery,
  useMarketplaceUnreadQuery,
} from '@/features/marketplace/hooks/useChatQueries';
import { useMarketplaceListingQuery } from '@/features/marketplace/hooks/useMarketplaceListingQuery';
import { AmanahTabs, AmanahTabList, AmanahTab, AmanahBadge, AmanahButton } from '@/components/shared/amanah';
import { MakeOfferDialog } from '../MakeOfferDialog';
import { MarkSoldDialog } from '../MarkSoldDialog';
import { ChatThread, ChatThreadEmptyState, PendingListingChat } from './ChatThread';
import { ChatThreadList } from './ChatThreadList';
import { useTranslations } from 'next-intl';

const ROLE_TABS: {
  value: ChatRole;
  labelKey: string;
  icon: React.ElementType;
  emptyKey: string;
}[] = [
  {
    value: 'buying',
    labelKey: 'buying',
    icon: ShoppingBag,
    emptyKey: 'inboxBuyingEmpty',
  },
  {
    value: 'selling',
    labelKey: 'selling',
    icon: Store,
    emptyKey: 'inboxSellingEmpty',
  },
];

/**
 * The offer and mark-sold dialogs both take a full listing, which the chat header does
 * not carry — so fetch it only once one of them is actually opened.
 */
function ListingActionDialogs({
  listingId,
  action,
  onClose,
}: {
  listingId: number;
  action: 'offer' | 'sold';
  onClose: () => void;
}) {
  const { data: listing, isPending } = useMarketplaceListingQuery(listingId);

  if (isPending || !listing) return null;

  return action === 'offer' ? (
    <MakeOfferDialog listing={listing} open onOpenChange={(open) => !open && onClose()} />
  ) : (
    <MarkSoldDialog listing={listing} open onOpenChange={(open) => !open && onClose()} onSold={onClose} />
  );
}

export function MarketplaceInbox() {
  const t = useTranslations('marketplace');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawRole = searchParams?.get('side');
  const role: ChatRole = rawRole === 'selling' ? 'selling' : 'buying';
  const rawChat = searchParams?.get('chat');
  const activeChatId = rawChat && !Number.isNaN(Number(rawChat)) ? Number(rawChat) : null;
  const rawListing = searchParams?.get('listing');
  const pendingListingId =
    !activeChatId && rawListing && !Number.isNaN(Number(rawListing)) ? Number(rawListing) : null;
  const threadOpen = activeChatId !== null || pendingListingId !== null;

  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [listingAction, setListingAction] = useState<{ listingId: number; action: 'offer' | 'sold' } | null>(null);

  const { data: chats, isPending } = useMarketplaceChatsQuery(role, showArchived);
  const { data: unread } = useMarketplaceUnreadQuery();

  // Chat lists top out at 100 threads, so filtering client-side keeps search instant
  // without a round trip per keystroke.
  const visibleChats = useMemo(() => {
    const all = chats ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return all;
    return all.filter(
      (chat) =>
        chat.listing.title.toLowerCase().includes(term) ||
        chat.otherUser.name.toLowerCase().includes(term) ||
        chat.otherUser.username.toLowerCase().includes(term),
    );
  }, [chats, search]);

  /** The open thread and the selected side both live in the URL, so chats are linkable. */
  const patchParams = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams?.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    router.replace(`${pathname ?? '/marketplace'}?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[520px] overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
      {/* Thread list — full width on mobile until a chat is opened. */}
      <div
        className={cn(
          'w-full min-w-0 flex-col border-border/60 lg:flex lg:w-[340px] lg:shrink-0 lg:border-r xl:w-[380px]',
          threadOpen ? 'hidden lg:flex' : 'flex',
        )}>
        <div className="shrink-0 border-b border-border/60 px-3 pt-3">
          <AmanahTabs
            value={role}
            onValueChange={(value) => patchParams({ side: value, chat: null, listing: null })}
            variant="underline">
            <AmanahTabList className="gap-1">
              {ROLE_TABS.map((tab) => {
                const count = unread?.[tab.value] ?? 0;
                return (
                  <AmanahTab
                    key={tab.value}
                    value={tab.value}
                    className="inline-flex flex-1 flex-row items-center justify-center gap-1.5 px-3 py-2.5">
                    <tab.icon className="h-4 w-4" />
                    {t(tab.labelKey)}
                    {count > 0 && (
                      <AmanahBadge variant="primary" className="ml-1 h-5 min-w-5 justify-center px-1.5 text-[11px] font-bold">
                        {count > 99 ? '99+' : count}
                      </AmanahBadge>
                    )}
                  </AmanahTab>
                );
              })}
            </AmanahTabList>
          </AmanahTabs>
        </div>

        <div className="flex shrink-0 items-center justify-between px-4 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {showArchived ? t('archived') : t('inbox')}
          </p>
          <AmanahButton
            type="button"
            variant="ghost"
            onClick={() => setShowArchived((current) => !current)}
            leadingIcon={<Archive className="h-3 w-3" />}
            className="min-h-0 gap-1 p-0 text-[11px] font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground">
            {showArchived ? t('backToInbox') : t('archived')}
          </AmanahButton>
        </div>

        <ChatThreadList
          chats={visibleChats}
          isPending={isPending}
          activeChatId={activeChatId}
          onSelect={(chatId) => patchParams({ chat: String(chatId), listing: null })}
          search={search}
          onSearchChange={setSearch}
          emptyLabel={t(ROLE_TABS.find((tab) => tab.value === role)!.emptyKey)}
        />
      </div>

      {/* Open thread */}
      <div className={cn('min-w-0 flex-1', threadOpen ? 'flex flex-col' : 'hidden lg:flex lg:flex-col')}>
        {activeChatId !== null ? (
          <ChatThread
            key={activeChatId}
            chatId={activeChatId}
            onBack={() => patchParams({ chat: null, listing: null })}
            onMakeOffer={(listingId) => setListingAction({ listingId, action: 'offer' })}
            onMarkSold={(listingId) => setListingAction({ listingId, action: 'sold' })}
          />
        ) : pendingListingId !== null ? (
          <PendingListingChat
            listingId={pendingListingId}
            onBack={() => patchParams({ listing: null })}
            onStarted={(chatId) => patchParams({ chat: String(chatId), listing: null })}
            onMakeOffer={(listingId) => setListingAction({ listingId, action: 'offer' })}
          />
        ) : (
          <ChatThreadEmptyState />
        )}
      </div>

      {listingAction && (
        <ListingActionDialogs
          listingId={listingAction.listingId}
          action={listingAction.action}
          onClose={() => setListingAction(null)}
        />
      )}
    </div>
  );
}
