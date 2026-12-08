'use client';

import { ElementType, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowLeft,
  ImageOff,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
  CheckCircle2,
  Heart,
  Eye,
  Flag,
  Handshake,
  Layers,
  Lock,
  RotateCcw,
  Star,
  Tag,
} from 'lucide-react';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { AmanahBadge, AmanahButton, AmanahCard } from '@/components/shared/amanah';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { GetMarketplaceDeal, GetMarketplaceListing } from '@/types/definitions';
import { useMarketplaceListingQuery } from '@/features/marketplace/hooks/useMarketplaceListingQuery';
import { useDeleteListingMutation } from '@/features/marketplace/hooks/useDeleteListingMutation';
import { useSaveListingMutation } from '@/features/marketplace/hooks/useSaveListingMutation';
import { useTrackListingView } from '@/features/marketplace/hooks/useTrackListingView';
import { useRenewListingMutation } from '@/features/marketplace/hooks/useListingLifecycle';
import { useStartMarketplaceChatMutation } from '@/features/marketplace/hooks/useChatQueries';
import { attributeLabel, formatAttributeValue } from '@/features/marketplace/categoryFields';
import { daysUntilExpiry, isExpiringSoon } from '@/features/marketplace/listingLifecycle';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { useToast } from '@/hooks/useToast';
import { CreateListingDialog } from './CreateListingDialog';
import { RelatedListings } from './RelatedListings';
import { MakeOfferDialog } from './MakeOfferDialog';
import { MarkSoldDialog } from './MarkSoldDialog';
import { ListingOffersPanel } from './ListingOffersPanel';
import { ListingInsightsPanel } from './ListingInsightsPanel';
import { ReportListingDialog } from './ReportListingDialog';
import { SellerReputationCard } from './SellerReputationCard';
import { ReviewDialog } from './ReviewDialog';
import { SafetyTips } from './SafetyTips';
import { ShareListingButton } from './ShareListingButton';
import { translateCategoryLabel, translateConditionLabel } from './createListingForm';
import { useTranslations } from 'next-intl';

/** One-tap openers so a buyer never has to compose the first message themselves. */
const QUICK_MESSAGE_KEYS = ['quickIsAvailable', 'quickNegotiable', 'quickMorePhotos'] as const;

const STATUS_BANNER: Partial<
  Record<GetMarketplaceListing['status'], { labelKey: string; className: string; icon: ElementType }>
> = {
  SOLD: { labelKey: 'soldTab', className: 'bg-destructive/10 text-destructive', icon: CheckCircle2 },
  RESERVED: { labelKey: 'statusReserved', className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', icon: Lock },
  EXPIRED: { labelKey: 'statusExpired', className: 'bg-muted text-muted-foreground', icon: RotateCcw },
  DRAFT: { labelKey: 'statusDraft', className: 'bg-muted text-muted-foreground', icon: Pencil },
};

export function MarketplaceListingDetail({ initialListing }: { initialListing: GetMarketplaceListing }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { data: listing } = useMarketplaceListingQuery(initialListing.id, initialListing);
  const [editOpen, setEditOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [soldOpen, setSoldOpen] = useState(false);
  // The deal just closed, held so the seller can rate the buyer without hunting for the
  // Deals tab — that prompt is the only moment they are certain to act on it.
  const [soldDeal, setSoldDeal] = useState<GetMarketplaceDeal | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const deleteMutation = useDeleteListingMutation();
  const saveMutation = useSaveListingMutation(listing.id);
  const renewMutation = useRenewListingMutation();
  const startChat = useStartMarketplaceChatMutation();
  const { notifyError } = useErrorNotifier();
  const { showToast } = useToast();

  useTrackListingView(listing.id);

  // A dialog that mounts inside another one's closing click gets treated as dismissed by
  // that same click, so wait for the mark-sold dialog to unmount before prompting.
  useEffect(() => {
    if (!soldDeal) return undefined;
    const timer = setTimeout(() => setReviewOpen(true), 300);
    return () => clearTimeout(timer);
  }, [soldDeal]);

  const timeAgo = formatDistanceToNow(new Date(listing.createdAt), { addSuffix: true });
  const categoryLabel = translateCategoryLabel(t, listing.category);
  const conditionLabel = translateConditionLabel(t, listing.condition);
  const banner = STATUS_BANNER[listing.status];
  const expiresInDays = daysUntilExpiry(listing.expiresAt);
  const showRenew = listing.isOwner && (listing.status === 'EXPIRED' || listing.status === 'SOLD');
  // Any buyer may propose a price on a live listing — `isNegotiable` only advertises that
  // the seller expects to haggle, it does not gate the offer. Gating on it left sellers who
  // never ticked the box with a listing nobody could offer on, and no way to tell why.
  // The API has always accepted offers on any ACTIVE listing, so this is the two agreeing.
  // Offers are pointless once the item is spoken for.
  const canNegotiate = !listing.isOwner && listing.status === 'ACTIVE';

  // Marketplace chats are their own threads, one per listing — not the site-wide DM
  // inbox — so the buyer lands in the Marketplace inbox with the item pinned above the
  // conversation, and a second question about a second item opens a second thread.
  const handleMessageSeller = (message?: string) => {
    if (messaging) return;
    setMessaging(true);

    startChat.mutate(
      { listingId: listing.id, body: message },
      {
        onSuccess: (chat) =>
          router.push(
            chat
              ? `/marketplace?tab=inbox&side=buying&chat=${chat.id}`
              : `/marketplace?tab=inbox&side=buying&listing=${listing.id}`,
          ),
        onError: (err) => {
          notifyError(err, t('errorMessagingSeller'));
          setMessaging(false);
        },
      },
    );
  };

  const handleDelete = async () => {
    await deleteMutation.mutateAsync(listing.id);
    router.push('/marketplace');
  };

  const handleRenew = () => {
    renewMutation.mutate(listing.id, {
      onSuccess: () => showToast({ title: t('listingLiveAgain'), type: 'success' }),
      onError: (err) => notifyError(err, t('errorRenewingListing')),
    });
  };

  return (
    <div className="mx-auto max-w-7xl">
      <Link
        href="/marketplace"
        className={cn(
          'mb-4 inline-flex items-center gap-2 rounded-full border px-4 py-2',
          'border-[var(--amanah-primary-on-light)] bg-[var(--amanah-primary-soft)] text-[var(--amanah-primary-on-light)]',
          'text-sm font-semibold transition-colors hover:bg-[var(--amanah-primary-hover-soft)]',
          'dark:border-current dark:bg-transparent dark:text-[var(--amanah-primary)]',
        )}>
        <ArrowLeft className="h-[18px] w-[18px]" />
        {t('backToMarketplace')}
      </Link>

      {/* Stays put until the seller rates, so the prompt survives a dismissed dialog. */}
      {soldDeal && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            {t('saleRecordedPrompt', { name: soldDeal.buyer.name })}
          </p>
          <AmanahButton
            type="button"
            onClick={() => setReviewOpen(true)}
            size="small"
            leadingIcon={<Star className="h-4 w-4" />}
            className="rounded-full bg-amber-500 text-white hover:bg-amber-500/90">
            {t('rateName', { name: soldDeal.buyer.name.split(' ')[0] })}
          </AmanahButton>
        </div>
      )}

      <AmanahCard variant="glass" className="border-border/60 bg-card shadow-sm">
        <div className="grid gap-7 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)] lg:gap-10 lg:p-8">
          {/* Image gallery */}
          <div className="min-w-0">
            {listing.images.length > 0 ? (
              <Carousel className="w-full">
                <CarouselContent>
                  {listing.images.map((url) => (
                    <CarouselItem key={url}>
                      <div
                        className="overflow-hidden rounded-2xl bg-muted shadow-inner ring-1 ring-border/60"
                        style={{ aspectRatio: '1/1' }}>
                        <img src={url} alt={listing.title} className="h-full w-full object-cover" />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {listing.images.length > 1 && (
                  <>
                    <CarouselPrevious className="left-2" />
                    <CarouselNext className="right-2" />
                  </>
                )}
              </Carousel>
            ) : (
              <div
                className="flex items-center justify-center rounded-2xl bg-muted text-muted-foreground"
                style={{ aspectRatio: '1/1' }}>
                <ImageOff className="h-12 w-12" />
              </div>
            )}
          </div>

          {/* Details */}
          <div className="flex min-w-0 flex-col lg:sticky lg:top-6 lg:self-start">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-3xl font-bold tracking-tight text-foreground">
                  {formatPrice(listing.price, listing.currency)}
                </p>
                {listing.isNegotiable && listing.status === 'ACTIVE' && (
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground">{t('orBestOffer')}</p>
                )}
              </div>
              {banner && (
                <span
                  className={cn(
                    'flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide',
                    banner.className,
                  )}>
                  <banner.icon className="h-3.5 w-3.5" />
                  {t(banner.labelKey)}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-xl font-semibold text-foreground">{listing.title}</h1>

            {/* The one buyer a reserved item is being held for should know it is theirs. */}
            {listing.isReservedForViewer && (
              <p className="mt-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {t('reservedForYou')}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {conditionLabel && <AmanahBadge className="px-3 py-1 text-xs">{conditionLabel}</AmanahBadge>}
              {categoryLabel && (
                <AmanahBadge variant="neutral" className="px-3 py-1 text-xs">
                  {categoryLabel}
                </AmanahBadge>
              )}
              {listing.subcategory && (
                <AmanahBadge variant="neutral" className="px-3 py-1 text-xs">
                  {listing.subcategory}
                </AmanahBadge>
              )}
              {listing.quantity > 1 && (
                <span className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                  <Layers className="h-3 w-3" />
                  {t('quantityAvailable', { count: listing.quantity })}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {listing.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {listing.location}
                </span>
              )}
              <span>{t('listedAgo', { timeAgo })}</span>
            </div>

            {(listing.viewCount > 0 || listing.savedCount > 0 || listing.offerCount > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  {listing.viewCount === 1
                    ? t('viewCountOne', { count: listing.viewCount })
                    : t('viewCountMany', { count: listing.viewCount })}
                </span>
                {listing.savedCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Heart className="h-3.5 w-3.5" />
                    {t('savedCountLabel', { count: listing.savedCount })}
                  </span>
                )}
                {listing.offerCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" />
                    {listing.offerCount === 1
                      ? t('offerCountOne', { count: listing.offerCount })
                      : t('offerCountMany', { count: listing.offerCount })}
                  </span>
                )}
              </div>
            )}

            {/* The seller's own expiry nudge. */}
            {listing.isOwner && listing.status === 'ACTIVE' && isExpiringSoon(listing.expiresAt) && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2">
                <p className="flex-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                  {t('expiresInDays', {
                    days: expiresInDays,
                    unit: expiresInDays === 1 ? t('day') : t('days'),
                  })}
                </p>
                <button
                  type="button"
                  onClick={handleRenew}
                  disabled={renewMutation.isPending}
                  className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/30 disabled:opacity-60 dark:text-amber-400">
                  {t('renew')}
                </button>
              </div>
            )}

            {listing.description && (
              <div className="mt-5">
                <h2 className="text-sm font-semibold text-foreground">{t('listingDescription')}</h2>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {listing.description}
                </p>
              </div>
            )}

            {listing.attributes.length > 0 && (
              <div className="mt-5">
                <h2 className="text-sm font-semibold text-foreground">{tCommon('details')}</h2>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {listing.attributes.map(({ key, value }) => (
                    <div key={key} className="flex flex-col">
                      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        {attributeLabel(listing.category, key)}
                      </dt>
                      <dd className="text-sm font-medium text-foreground">
                        {formatAttributeValue(listing.category, key, value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {listing.isOwner ? (
              <div className="mt-6 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="flex flex-col items-center gap-1.5 rounded-xl bg-primary/10 py-3 text-primary transition-colors hover:bg-primary/20">
                    <Pencil className="h-4 w-4" />
                    <span className="text-xs font-semibold">{tCommon('edit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={showRenew ? handleRenew : () => setSoldOpen(true)}
                    disabled={renewMutation.isPending}
                    className="flex flex-col items-center gap-1.5 rounded-xl bg-emerald-500/10 py-3 text-emerald-600 transition-colors hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-400">
                    {showRenew ? <RotateCcw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    <span className="text-xs font-semibold">{showRenew ? t('relist') : t('markSold')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex flex-col items-center gap-1.5 rounded-xl bg-destructive py-3 text-destructive-foreground transition-colors hover:bg-destructive/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive-foreground/40">
                    <Trash2 className="h-4 w-4" />
                    <span className="text-xs font-semibold">{tCommon('delete')}</span>
                  </button>
                </div>
                <ShareListingButton listingId={listing.id} title={listing.title} className="h-9 w-full rounded-xl" />
              </div>
            ) : (
              <div className="mt-6">
                <div className="flex items-center gap-2">
                  <AmanahButton
                    type="button"
                    loading={messaging}
                    leadingIcon={<MessageCircle className="h-4 w-4" />}
                    className="flex-1 rounded-full"
                    // No preset text: this opens the thread and lets the buyer write. The
                    // chips below are the shortcut for people who do not want to.
                    onClick={() => handleMessageSeller()}>
                    {t('messageSeller')}
                  </AmanahButton>
                  <button
                    type="button"
                    title={listing.isSaved ? t('unsaveListing') : t('saveListing')}
                    onClick={() => saveMutation.mutate()}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card shadow-sm transition hover:bg-muted/60">
                    <Heart
                      className={cn('h-4 w-4', listing.isSaved ? 'fill-red-500 text-red-500' : 'text-foreground')}
                    />
                  </button>
                  <ShareListingButton listingId={listing.id} title={listing.title} />
                </div>

                {canNegotiate && (
                  <AmanahButton
                    type="button"
                    variant="outline"
                    onClick={() => setOfferOpen(true)}
                    fullWidth
                    leadingIcon={<Handshake className="h-4 w-4" />}
                    className="mt-2 rounded-full">
                    {t('makeOffer')}
                  </AmanahButton>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {QUICK_MESSAGE_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      disabled={messaging}
                      onClick={() => handleMessageSeller(t(key))}
                      className="rounded-full border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary disabled:opacity-60">
                      {t(key)}
                    </button>
                  ))}
                </div>

                <SafetyTips className="mt-3" />

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="-ml-2 mt-3 flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:bg-destructive focus-visible:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive-foreground/40">
                  <Flag className="h-3.5 w-3.5" />
                  {t('reportListing')}
                </button>
              </div>
            )}

            <SellerReputationCard seller={listing.seller} />
          </div>
        </div>
      </AmanahCard>

      <ListingOffersPanel listingId={listing.id} isOwner={listing.isOwner} />

      <ListingInsightsPanel listingId={listing.id} currency={listing.currency} isOwner={listing.isOwner} />

      <RelatedListings listingId={listing.id} sellerName={listing.seller.name} />

      {listing.isOwner && <CreateListingDialog listing={listing} open={editOpen} onOpenChange={setEditOpen} />}
      {listing.isOwner && (
        <MarkSoldDialog listing={listing} open={soldOpen} onOpenChange={setSoldOpen} onSold={setSoldDeal} />
      )}
      {soldDeal && (
        <ReviewDialog
          deal={soldDeal}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          onSubmitted={() => setSoldDeal(null)}
        />
      )}
      {!listing.isOwner && <MakeOfferDialog listing={listing} open={offerOpen} onOpenChange={setOfferOpen} />}
      {!listing.isOwner && (
        <ReportListingDialog listingId={listing.id} open={reportOpen} onOpenChange={setReportOpen} />
      )}
    </div>
  );
}
