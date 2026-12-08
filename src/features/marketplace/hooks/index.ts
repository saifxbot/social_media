// Marketplace feature hooks
export { useMarketplaceFeed } from './useMarketplaceFeed';
export { useMarketplaceListingQuery } from './useMarketplaceListingQuery';
export { useMarketplaceListingMutations } from './useMarketplaceListingMutations';
export { useDeleteListingMutation } from './useDeleteListingMutation';
export { useSaveListingMutation } from './useSaveListingMutation';
export { useMyListingsQuery } from './useMyListingsQuery';
export { useSavedListingsQuery } from './useSavedListingsQuery';
export { useRelatedListingsQuery } from './useRelatedListingsQuery';
export { useTrackListingView } from './useTrackListingView';
export { useViewerLocation } from './useViewerLocation';
export type { ViewerLocationStatus } from './useViewerLocation';

// Offers, deals, reviews — the negotiate → meetup → rate flow.
export {
  useListingOffersQuery,
  useMyOffersQuery,
  useCreateOfferMutation,
  useRespondToOfferMutation,
  offerKeys,
} from './useOfferQueries';
export type { OfferRole, OfferAction } from './useOfferQueries';
export {
  useDealsQuery,
  useInterestedBuyersQuery,
  useCompleteSaleMutation,
  useCancelDealMutation,
  useSubmitReviewMutation,
  dealKeys,
} from './useDealQueries';
export type { DealRole } from './useDealQueries';
export { useSellerProfileQuery, useSellerReviewsQuery, useSellerListingsQuery, sellerKeys } from './useSellerQueries';
export { useListingInsightsQuery, useRenewListingMutation, useReportListingMutation } from './useListingLifecycle';

// The buyer/seller inbox — listing-scoped chat threads.
export {
  useMarketplaceChatsQuery,
  useMarketplaceChatThreadQuery,
  useMarketplaceUnreadQuery,
  useStartMarketplaceChatMutation,
  useSendMarketplaceMessageMutation,
  useArchiveMarketplaceChatMutation,
  chatKeys,
} from './useChatQueries';
export type { ChatRole, MarketplaceUnreadCounts } from './useChatQueries';
