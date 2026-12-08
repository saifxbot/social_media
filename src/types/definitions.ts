import {
  VisualMediaType,
  User,
  Follow,
  FriendRequest,
  ChannelRequest,
  ActivityType,
  Gender,
  VisualMedia,
  RelationshipStatus,
  PostVisibility,
  VideoCategory,
  PostType,
  LiveStreamStatus,
  Channel,
  MarketplaceCategory,
  MarketplaceListingCondition,
  MarketplaceListingStatus,
  MarketplaceOfferStatus,
  MarketplaceDealStatus,
  MarketplaceReviewRole,
  MarketplacePaymentMethod,
  AdCampaignObjective,
  AdContentCategory,
  AdCampaignStatus,
  AdSetStatus,
  AdStatus,
  AdCreativeType,
} from '@prisma/client';
import type { AgeGate } from '@/lib/moderation/videoPolicy';

type UserSummary = Pick<User, 'id' | 'username' | 'name' | 'profilePhoto'>;
/**
 * The `User` type from Prisma indicates that the `username` and `name` fields are nullable,
 * however, after the initial user setup upon user's registration, these two fields will be
 * guaranteed to be filled in.
 */
export interface UserSummaryAfterSetUp {
  id: string;
  username: string;
  name: string;
  profilePhoto: string | null;
}

interface UserAfterSetUp extends User {
  username: string;
  name: string;
}

// Use this type when finding a User in prisma.
export interface FindUserResult extends User {
  followers: Follow[];
  // Pending requests the profile owner sent to the viewer (viewer has an incoming request).
  sentFriendRequests: FriendRequest[];
  // Pending requests the viewer sent to the profile owner (viewer has an outgoing request).
  receivedFriendRequests: FriendRequest[];
  channelRequests: Pick<ChannelRequest, 'id'>[];
  channels: Channel[];
  _count: {
    following: number;
    followers: number;
  };
}

export type FriendStatus = 'NONE' | 'PENDING_OUTGOING' | 'PENDING_INCOMING' | 'FRIENDS';

/**
 * The <FindUserResult> shall be converted to <GetUser>, use
 * the ./src/lib/prisma/toGetUser.ts function to do this.
 * <GetUser> must be the response type of GET users route handlers.
 */
export interface GetUser extends UserAfterSetUp {
  followerCount: number | null;
  followingCount: number | null;
  // The friendship state between the authenticated (viewer) user and the user being requested.
  friendStatus: FriendStatus;
  // The id of the pending FriendRequest behind `friendStatus`, when it's PENDING_OUTGOING or
  // PENDING_INCOMING. Lets accept/decline/cancel mutations act without a second lookup.
  pendingRequestId: number | null;
  hasChannel: boolean;
  isVerifiedChannelOwner: boolean;
  channelHandle?: string | null;
}

export interface GetVisualMedia {
  type: VisualMediaType;
  url: string;
  isBlurred?: boolean; // Plan B++: Permanent blur flag
  isAnalyzing?: boolean;
  modestyResult?: 'safe' | 'blurred' | 'blocked';
  videoId?: number;
  isInWatchLater?: boolean;
  views?: number;
  duration?: number;
  thumbnail?: string | null;
  /** Every READY rendition of the video (videos only), for the player's quality menu. */
  sources?: { label: string; src: string }[];
  /** Admin-set policy of the Video behind this media (videos only); see src/lib/moderation/videoPolicy.ts. */
  isAgeRestricted?: boolean;
  isSensitive?: boolean;
  ageGate?: AgeGate;
}

export interface VisualMediaModalType {
  visualMedia: GetVisualMedia[];
  initialSlide: number;
  postId?: number;
  videoTitle?: string;
  creatorName?: string;
  creatorId?: string;
}

/**
 * Fields shared by a Post and the `repostOf` original nested within it.
 * A repost is never nested more than one level deep, so `repostOf` itself
 * never carries its own `repostOfId`/`repostOf`.
 */
export interface FindPostResultBase {
  id: number;
  content: string | null;
  description: string | null;
  postType: PostType;
  visibility: PostVisibility;
  category: string | null;
  allowComment: boolean;
  allowShare: boolean;
  allowRepost: boolean;
  createdAt: Date;
  /**
   * Use `postLikes` to store the <PostLike>'s id of the user to the Post.
   * If there is a <PostLike> id, that means the user requesting has
   * liked the Post.
   */
  postLikes: {
    id: number;
  }[];
  /**
   * Use `reposts` to store the requesting user's own repost <Post> (if any)
   * of this Post. If there is a row here, the user requesting has
   * reposted the Post.
   */
  reposts: {
    id: number;
  }[];
  isQuote: boolean;
  quoteOfId: number | null;
  businessPageId: string | null;
  BusinessPage: {
    ownerId: string;
    status: string;
  } | null;
  user: UserSummary;
  visualMedia: VisualMedia[];
  liveStream: {
    id: string;
    status: LiveStreamStatus;
    viewerCount: number;
  } | null;
  _count: {
    postLikes: number;
    comments: number;
    reposts: number;
    quotes: number;
  };
}

// Use this type when finding a Post in prisma.
export interface FindPostResult extends FindPostResultBase {
  repostOfId: number | null;
  repostOf: FindPostResultBase | null;
  /** The quoted post (one level deep), with the moderation status needed to decide availability per viewer. */
  quoteOf: (FindPostResultBase & { moderationStatus: string }) | null;
}

/**
 * Fields shared by a Post and the `repostOf` original nested within it.
 */
export interface GetPostBase {
  id: number;
  content: string | null;
  description: string | null;
  postType: PostType;
  visibility: PostVisibility;
  category: string | null;
  allowComment: boolean;
  allowShare: boolean;
  allowRepost: boolean;
  createdAt: Date;
  /** True for a quote post: a standalone post that embeds another post. */
  isQuote: boolean;
  quoteOfId: number | null;
  businessPageId: string | null;
  businessPageOwnerId: string | null;
  businessPageStatus: string | null;
  /**
   * The `isLiked` is used to check whether the authenticated user requesting
   * the post has liked it or not.
   */
  isLiked: boolean;
  /**
   * The `isReposted` is used to check whether the authenticated user requesting
   * the post has reposted it or not.
   */
  isReposted: boolean;
  user: UserSummaryAfterSetUp;
  visualMedia: GetVisualMedia[];
  liveStream: {
    id: string;
    status: LiveStreamStatus;
    viewerCount: number;
  } | null;
  _count: {
    postLikes: number;
    comments: number;
    /** Plain reposts only (see `quotes` for quote posts). */
    reposts: number;
    /** Active quote posts of this post. */
    quotes: number;
  };
}

/**
 * The <FindPostResult> shall be converted to <GetPost>, use
 * the ./src/lib/prisma/toGetPost.ts function to do this.
 * <GetPost> must be the response type of GET posts route handlers.
 */
export interface GetPost extends GetPostBase {
  /**
   * When set, this Post is a repost — `repostOf` carries the original
   * post's data (author, content, media, engagement) to render inline.
   * Likes/comments/shares act on `repostOf` for a plain repost.
   */
  repostOfId: number | null;
  repostOf: GetPostBase | null;
  /**
   * When this Post is a quote, `quoteOf` is the quoted post to embed. It is null
   * (with `quoteUnavailable` true) when the quoted post was deleted, removed by a
   * moderator, is not visible to the viewer, or its author is blocked either way.
   */
  quoteOf: GetPostBase | null;
  quoteUnavailable: boolean;
}

/**
 * Use `PostIds` when rendering a list of <Post>'s, this type
 * must be passed to <Post>, and <Post> must use the `id` to
 * check for queried post data using this `queryKey` format:
 * ['posts', number] where number is the post's id
 */
export interface PostId {
  id: number;
  commentsShown: boolean;
}

export type PostIds = PostId[];

// Use this type when finding a MarketplaceListing in prisma.
export interface FindMarketplaceListingResult {
  id: number;
  sellerId: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  category: MarketplaceCategory;
  condition: MarketplaceListingCondition;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  subcategory: string | null;
  status: MarketplaceListingStatus;
  quantity: number;
  isNegotiable: boolean;
  expiresAt: Date | null;
  reservedForId: string | null;
  createdAt: Date;
  soldAt: Date | null;
  seller: UserSummary;
  images: {
    id: number;
    fileName: string;
    position: number;
  }[];
  attributes: {
    key: string;
    value: string;
  }[];
  /**
   * Use `savedBy` to store the <MarketplaceSavedListing>'s id of the user requesting the listing.
   * If there is an id present, that means the user requesting has saved the listing.
   */
  savedBy: {
    id: number;
  }[];
  _count: {
    views: number;
    savedBy: number;
    offers: number;
  };
}

/**
 * The <FindMarketplaceListingResult> shall be converted to <GetMarketplaceListing>, use
 * the ./src/lib/prisma/toGetMarketplaceListing.ts function to do this.
 * <GetMarketplaceListing> must be the response type of GET marketplace route handlers.
 */
export interface GetMarketplaceListing {
  id: number;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  category: MarketplaceCategory;
  subcategory: string | null;
  condition: MarketplaceListingCondition;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  status: MarketplaceListingStatus;
  quantity: number;
  isNegotiable: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  soldAt: Date | null;
  seller: UserSummaryAfterSetUp;
  images: string[];
  attributes: { key: string; value: string }[];
  isSaved: boolean;
  isOwner: boolean;
  viewCount: number;
  savedCount: number;
  offerCount: number;
  /** True when this listing is RESERVED and the viewer is the buyer it is held for. */
  isReservedForViewer: boolean;
  /** Kilometres from the viewer, only set when browsing with a location filter. */
  distanceKm: number | null;
}

/**
 * A price proposal on a listing. Returned by the offers endpoints and rendered in the
 * seller's offers panel and the buyer's "my offers" list.
 */
export interface GetMarketplaceOffer {
  id: number;
  listingId: number;
  amount: number;
  currency: string;
  message: string | null;
  status: MarketplaceOfferStatus;
  /** True when the seller proposed this amount as a counter-offer. */
  fromSellerSide: boolean;
  /** The offer this one answers, when it is a counter. Null on the offer that opened
   *  the negotiation. */
  parentOfferId: number | null;
  createdAt: Date;
  respondedAt: Date | null;
  buyer: UserSummaryAfterSetUp;
  seller: UserSummaryAfterSetUp;
  /** The seller's counter, when this offer was answered with one. */
  counterOffer: {
    id: number;
    amount: number;
    status: MarketplaceOfferStatus;
    createdAt: Date;
  } | null;
  /** True when the requesting user is the one who has to respond next. */
  isAwaitingViewer: boolean;
  listing: {
    id: number;
    title: string;
    price: number;
    currency: string;
    image: string | null;
    status: MarketplaceListingStatus;
  };
}

/**
 * A concluded buyer/seller agreement. Payment is always cash on meetup, so this record
 * exists to prove the two transacted — it is what unlocks reviewing each other.
 */
export interface GetMarketplaceDeal {
  id: number;
  agreedPrice: number;
  currency: string;
  paymentMethod: MarketplacePaymentMethod;
  status: MarketplaceDealStatus;
  meetupNote: string | null;
  createdAt: Date;
  completedAt: Date | null;
  buyer: UserSummaryAfterSetUp;
  seller: UserSummaryAfterSetUp;
  listing: {
    id: number;
    title: string;
    price: number;
    currency: string;
    image: string | null;
  };
  /** Which side of this deal the requesting user is on. */
  viewerRole: 'BUYER' | 'SELLER';
  /** True once the deal is COMPLETED and the viewer has not reviewed yet. */
  canReview: boolean;
  /** The review the viewer already left, if any. */
  viewerReview: { stars: number; comment: string | null } | null;
}

/**
 * A stored browse filter set, optionally alerting on new matches.
 *
 * `queryString` is the normalised browse query — appending it to `/marketplace?` is all
 * it takes to reopen the search, which is why the client never needs the parsed filters.
 */
export interface GetMarketplaceSavedSearch {
  id: number;
  name: string;
  queryString: string;
  notify: boolean;
  createdAt: Date;
  /** Listings matching this search that were posted since the user last opened it. */
  newMatchCount: number;
}

/**
 * One Marketplace chat thread as the inbox renders it.
 *
 * Threads are per listing, so `listing` is part of the thread's identity rather than
 * decoration — the inbox row and the chat header both lead with the item, and the
 * same two people can hold several of these at once.
 */
export interface GetMarketplaceChat {
  id: number;
  /** Which side of this thread the requesting user is on — drives the Buying/Selling split. */
  viewerRole: 'BUYER' | 'SELLER';
  /** The person on the other side, already resolved for the viewer. */
  otherUser: UserSummaryAfterSetUp;
  listing: {
    id: number;
    title: string;
    price: number;
    currency: string;
    image: string | null;
    status: MarketplaceListingStatus;
  };
  lastMessage: {
    body: string;
    createdAt: Date;
    /** True when the viewer sent it — the row prefixes those with "You: ". */
    fromViewer: boolean;
  } | null;
  lastMessageAt: Date;
  /** True when the other side has written since the viewer last opened the thread. */
  isUnread: boolean;
  isArchived: boolean;
  createdAt: Date;
}

export interface GetMarketplaceChatMessage {
  id: number;
  body: string;
  createdAt: Date;
  senderId: string;
  /** True when the viewer sent it — decides which side of the bubble column it sits on. */
  fromViewer: boolean;
}

/** A single thread plus its messages, returned by the chat detail endpoint. */
export interface GetMarketplaceChatThread extends GetMarketplaceChat {
  messages: GetMarketplaceChatMessage[];
}

export interface GetMarketplaceReview {
  id: number;
  stars: number;
  comment: string | null;
  role: MarketplaceReviewRole;
  createdAt: Date;
  rater: UserSummaryAfterSetUp;
  listing: { id: number; title: string } | null;
}

/** Aggregate reputation shown on the seller storefront and listing detail. */
export interface GetMarketplaceSellerProfile {
  seller: UserSummaryAfterSetUp;
  joinedAt: Date;
  /** Mean of the stars other buyers gave, null when never reviewed. */
  ratingAsSeller: number | null;
  ratingCountAsSeller: number;
  ratingAsBuyer: number | null;
  ratingCountAsBuyer: number;
  itemsSold: number;
  activeListingCount: number;
  /** Median hours between a buyer's first message and the seller's reply, null when unknown. */
  responseTimeHours: number | null;
}

// Use this type when finding a Comment in prisma.
export interface FindCommentResult {
  id: number;
  content: string;
  createdAt: Date;
  userId: string;
  postId: number;
  parentId: number | null;
  user: UserSummary;
  /**
   * Use `commentLikes` to store the <CommentLike>'s id of the user to the Comment.
   * If there is a <CommentLike> id, that means the user requesting has
   * liked the Comment.
   */
  commentLikes: {
    id: number;
  }[];
  _count: {
    commentLikes: number;
    replies: number;
  };
}

/**
 * The <FindCommentResult> shall be converted to <GetComment>, use
 * the ./src/lib/prisma/toGetComment.ts function to do this.
 * <GetComment> must be the response type of GET comments route handlers.
 */
export interface GetComment {
  id: number;
  postId: number;
  parentId: number | null;
  content: string;
  createdAt: Date;
  user: UserSummaryAfterSetUp;
  isLiked: boolean;
  _count: {
    commentLikes: number;
    replies: number;
  };
  repliesShown?: boolean;
}

export type DiscoverFilterKeys = 'gender' | 'relationship-status';

export interface DiscoverFilters {
  gender?: Gender;
  'relationship-status'?: RelationshipStatus;
}

interface FindActivityResult {
  id: number;
  type: ActivityType;
  sourceId: number;
  targetId: number | null;
  createdAt: Date;
  isNotificationRead: boolean;
  businessPageId?: string | null;
  notificationMessage?: string | null;
  sourceUser: UserSummary & { gender: Gender | null };
  targetUser: UserSummary & { gender: Gender | null };
}
export type FindActivityResults = FindActivityResult[];

export interface GetActivity extends FindActivityResult {
  sourceUser: UserSummaryAfterSetUp & { gender: Gender | null };
  targetUser: UserSummaryAfterSetUp & { gender: Gender | null };
  content?: string | null;
  postId?: number | null;
  businessPageId?: string | null;
  /** Marketplace activities only: the listing's seller, to tell which inbox side a chat is on. */
  listingSellerId?: string | null;
}
export type GetActivities = GetActivity[];

export const ReportTargetType = {
  VIDEO: 'VIDEO',
  VIDEO_COMMENT: 'VIDEO_COMMENT',
  POST: 'POST',
  COMMENT: 'COMMENT',
  CHANNEL: 'CHANNEL',
  USER: 'USER',
  MARKETPLACE_LISTING: 'MARKETPLACE_LISTING',
} as const;

export type ReportTargetType = (typeof ReportTargetType)[keyof typeof ReportTargetType];

export const ReportReason = {
  SPAM: 'SPAM',
  HATE: 'HATE',
  HARASSMENT: 'HARASSMENT',
  SEXUAL: 'SEXUAL',
  VIOLENCE: 'VIOLENCE',
  SCAM: 'SCAM',
  COPYRIGHT: 'COPYRIGHT',
  OTHER: 'OTHER',
} as const;

export type ReportReason = (typeof ReportReason)[keyof typeof ReportReason];

export const RateLimitAction = {
  COMMENT: 'COMMENT',
  POST: 'POST',
  VIDEO_UPLOAD: 'VIDEO_UPLOAD',
  REPORT: 'REPORT',
  API: 'API',
} as const;

export type RateLimitAction = (typeof RateLimitAction)[keyof typeof RateLimitAction];

export const UserRole = {
  ADMIN: 'ADMIN',
  USER: 'USER',
  MODERATOR: 'MODERATOR',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export interface ModerationItemDTO {
  id: number;
  type: 'videos' | 'comments' | 'posts' | 'channels';
  targetId: number;
  thumbnail?: string;
  preview: string;
  reportCount: number;
  priority: 'high' | 'medium' | 'low';
  flaggedReason: string;
  createdAt: string;
  contentAuthor: string;
}

export const ReportStatus = {
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const;

export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const AdminActionTypes = {
  HIDE_CONTENT: 'HIDE_CONTENT',
  DELETE_CONTENT: 'DELETE_CONTENT',
  DISMISS_REPORT: 'DISMISS_REPORT',
  ESCALATE_REPORT: 'ESCALATE_REPORT',
} as const;

export type AdminActionTypes = (typeof AdminActionTypes)[keyof typeof AdminActionTypes];

export const ModerationStatus = {
  ACTIVE: 'ACTIVE',
  HIDDEN: 'HIDDEN',
  REMOVED_BY_ADMIN: 'REMOVED_BY_ADMIN',
  SUSPENDED: 'SUSPENDED',
} as const;

export type ModerationStatus = (typeof ModerationStatus)[keyof typeof ModerationStatus];

// moderation Reason is separate from report reason
export const ModerationReason = {
  SPAM: 'SPAM',
  HATE: 'HATE',
  HARASSMENT: 'HARASSMENT',
  COPYRIGHT: 'COPYRIGHT',
  POLICY_VIOLATION: 'POLICY_VIOLATION',
  OTHER: 'OTHER',
} as const;

export type ModerationReason = (typeof ModerationReason)[keyof typeof ModerationReason];

export const VideoVisibility = {
  PUBLIC: 'PUBLIC',
  PRIVATE: 'PRIVATE',
  UNLISTED: 'UNLISTED',
} as const;

export type VideoVisibility = (typeof VideoVisibility)[keyof typeof VideoVisibility];

export const VIDEO_CATEGORIES: { value: VideoCategory; label: string }[] = [
  { value: VideoCategory.GAMING, label: 'Gaming' },
  { value: VideoCategory.MUSIC, label: 'Music' },
  { value: VideoCategory.EDUCATION, label: 'Education' },
  { value: VideoCategory.ENTERTAINMENT, label: 'Entertainment' },
  { value: VideoCategory.TECH, label: 'Science & Technology' },
  { value: VideoCategory.SPORTS, label: 'Sports' },
  { value: VideoCategory.LIFESTYLE, label: 'Lifestyle' },
  { value: VideoCategory.NEWS, label: 'News & Politics' },
  { value: VideoCategory.BUSINESS, label: 'Business' },
  { value: VideoCategory.SCIENCE, label: 'Science' },
  { value: VideoCategory.COOKING, label: 'Cooking' },
  { value: VideoCategory.TRAVEL, label: 'Travel' },
  { value: VideoCategory.FITNESS, label: 'Fitness' },
  { value: VideoCategory.FASHION, label: 'Fashion' },
  { value: VideoCategory.ART, label: 'Art' },
  { value: VideoCategory.COMEDY, label: 'Comedy' },
  { value: VideoCategory.PETS, label: 'Pets' },
  { value: VideoCategory.OTHER, label: 'Other' },
];

// Use this type when finding an AdCampaign (+ nested ad sets/ads/creatives) in prisma.
export interface FindAdCampaignResult {
  id: number;
  name: string;
  objective: AdCampaignObjective;
  contentCategory: AdContentCategory;
  status: AdCampaignStatus;
  /** Lifetime spend cap; 0 = unlimited. */
  budget: number;
  startDate: Date;
  endDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  advertiserId: string;
  adSets: {
    id: string;
    name: string;
    dailyBudget: number;
    currency: string;
    bidAmount: number;
    pacingType: 'STANDARD' | 'EVEN';
    daypartHours: number[];
    startDate: Date;
    endDate: Date | null;
    status: AdSetStatus;
    createdAt: Date;
    updatedAt: Date;
    targeting: {
      ageMin: number | null;
      ageMax: number | null;
      genders: Gender[];
      locations: string[];
      interests: string[];
      audienceIds: string[];
    } | null;
    ads: {
      id: string;
      name: string;
      status: AdStatus;
      createdAt: Date;
      updatedAt: Date;
      creative: {
        id: number;
        type: AdCreativeType;
        imageUrl: string | null;
        videoUrl: string | null;
        headline: string;
        description: string | null;
        ctaText: string;
        ctaUrl: string;
      } | null;
    }[];
  }[];
}

export interface GetAdSet {
  id: string;
  campaignId: number;
  campaignName: string;
  name: string;
  dailyBudget: number;
  currency: string;
  startDate: Date;
  endDate: Date | null;
  status: AdSetStatus;
  createdAt: Date;
  updatedAt: Date;
  targeting: {
    ageMin: number | null;
    ageMax: number | null;
    genders: Gender[];
    locations: string[];
    interests: string[];
  } | null;
  adsCount: number;
}

export interface GetAd {
  id: string;
  adSetId: string;
  adSetName: string;
  campaignId: number;
  campaignName: string;
  name: string;
  status: AdStatus;
  createdAt: Date;
  updatedAt: Date;
  creativeType: AdCreativeType | null;
  headline: string | null;
  description: string | null;
  ctaText: string | null;
  ctaUrl: string | null;
  mediaUrl: string | null;
}

/**
 * The <FindAdCampaignResult> shall be converted to <GetAdCampaign>, use
 * `src/lib/prisma/toGetAdCampaign.ts` to do this.
 * Includes the full adSets[] tree. `adSet` / `ad` remain as the first of each
 * for create-wizard convenience.
 */
export interface GetAdCampaign {
  id: number;
  name: string;
  objective: AdCampaignObjective;
  contentCategory: AdContentCategory;
  status: AdCampaignStatus;
  /** Lifetime spend cap; 0 = unlimited. */
  budget: number;
  startDate: Date;
  endDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  isOwner: boolean;
  adSets: Array<{
    id: string;
    name: string;
    dailyBudget: number;
    currency: string;
    bidAmount: number;
    pacingType: 'STANDARD' | 'EVEN';
    daypartHours: number[];
    startDate: Date;
    endDate: Date | null;
    status: AdSetStatus;
    createdAt: Date;
    updatedAt: Date;
    targeting: {
      ageMin: number | null;
      ageMax: number | null;
      genders: Gender[];
      locations: string[];
      interests: string[];
      audienceIds: string[];
    } | null;
    ads: Array<{
      id: string;
      name: string;
      status: AdStatus;
      createdAt: Date;
      updatedAt: Date;
      creativeType: AdCreativeType | null;
      headline: string | null;
      description: string | null;
      ctaText: string | null;
      ctaUrl: string | null;
      mediaUrl: string | null;
    }>;
  }>;
  /** First ad set — convenience for the create wizard / list preview. */
  adSet: {
    id: string;
    name: string;
    dailyBudget: number;
    currency: string;
    bidAmount: number;
    pacingType: 'STANDARD' | 'EVEN';
    daypartHours: number[];
    startDate: Date;
    endDate: Date | null;
    status: AdSetStatus;
    targeting: {
      ageMin: number | null;
      ageMax: number | null;
      genders: Gender[];
      locations: string[];
      interests: string[];
      audienceIds: string[];
    } | null;
  } | null;
  /** First ad — convenience for the create wizard / list preview. */
  ad: {
    id: string;
    name: string;
    status: AdStatus;
    creativeType: AdCreativeType | null;
    headline: string | null;
    description: string | null;
    ctaText: string | null;
    ctaUrl: string | null;
    mediaUrl: string | null;
  } | null;
}
