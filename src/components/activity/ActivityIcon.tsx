import SvgArrowReply from '@/svg_components/ArrowReply';
import SvgAtSign from '@/svg_components/AtSign';
import SvgComment from '@/svg_components/Comment';
import SvgHeart from '@/svg_components/Heart';
import SvgProfile from '@/svg_components/Profile';
import { ActivityType } from '@prisma/client';
import {
  BadgeCheck,
  BellRing,
  Clock,
  Handshake,
  MessageCircle,
  Quote,
  Repeat2,
  Star,
  Tag,
  TrendingDown,
  XCircle,
} from 'lucide-react';

function CreateFollowNotificationIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-pink-400 to-red-500 p-2">
      <SvgProfile width={18} height={18} stroke="white" />
    </div>
  );
}
function LikeNotificationIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-violet-400 to-violet-500 p-2">
      <SvgHeart width={18} height={18} stroke="white" />
    </div>
  );
}
function MentionNotificationIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 p-2">
      <SvgAtSign width={18} height={18} stroke="white" />
    </div>
  );
}
function CreateCommentNotificationIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-blue-400 to-blue-500 p-2">
      <SvgComment width={18} height={18} stroke="white" />
    </div>
  );
}
function CreateReplyNotificationIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-blue-400 to-blue-500 p-2">
      <SvgArrowReply width={18} height={18} stroke="white" />
    </div>
  );
}
function BusinessPageApprovedIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 p-2 text-xs font-bold text-white">
      ✓
    </div>
  );
}
function BusinessPageRejectedIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-red-400 to-red-500 p-2 text-xs font-bold text-white">
      ✕
    </div>
  );
}
function BusinessPageBlockedIcon() {
  return (
    <div className="absolute -bottom-2 right-0 rounded-full bg-gradient-to-r from-orange-400 to-orange-500 p-2 text-xs font-bold text-white">
      !
    </div>
  );
}

/** Shared shell so every Marketplace badge sits exactly where the others do. */
function MarketplaceNotificationIcon({ gradient, children }: { gradient: string; children: React.ReactNode }) {
  return <div className={`absolute -bottom-2 right-0 rounded-full p-2 ${gradient}`}>{children}</div>;
}

const iconProps = { width: 18, height: 18, strokeWidth: 2, className: 'text-white' } as const;

export const ActivityIcons: Record<ActivityType, () => JSX.Element> = {
  CREATE_FOLLOW: () => <CreateFollowNotificationIcon />,
  FRIEND_REQUEST_ACCEPTED: () => <CreateFollowNotificationIcon />,

  POST_LIKE: () => <LikeNotificationIcon />,
  POST_MENTION: () => <MentionNotificationIcon />,
  POST_QUOTE: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-sky-400 to-blue-500">
      <Quote {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  POST_REPOST: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-emerald-400 to-teal-500">
      <Repeat2 {...iconProps} />
    </MarketplaceNotificationIcon>
  ),

  CREATE_COMMENT: () => <CreateCommentNotificationIcon />,
  COMMENT_LIKE: () => <LikeNotificationIcon />,
  COMMENT_MENTION: () => <MentionNotificationIcon />,

  CREATE_REPLY: () => <CreateReplyNotificationIcon />,
  REPLY_LIKE: () => <LikeNotificationIcon />,
  REPLY_MENTION: () => <MentionNotificationIcon />,

  BUSINESS_PAGE_APPROVED: () => <BusinessPageApprovedIcon />,
  BUSINESS_PAGE_REJECTED: () => <BusinessPageRejectedIcon />,
  BUSINESS_PAGE_BLOCKED: () => <BusinessPageBlockedIcon />,

  AD_SET_APPROVED: () => <BusinessPageApprovedIcon />,
  AD_SET_REJECTED: () => <BusinessPageRejectedIcon />,
  AD_APPROVED: () => <BusinessPageApprovedIcon />,
  AD_REJECTED: () => <BusinessPageRejectedIcon />,
  AD_CAMPAIGN_APPROVED: () => <BusinessPageApprovedIcon />,
  AD_CAMPAIGN_REJECTED: () => <BusinessPageRejectedIcon />,
  ADVERTISER_ACCOUNT_SUBMITTED: () => <BusinessPageApprovedIcon />,
  ADVERTISER_ACCOUNT_APPROVED: () => <BusinessPageApprovedIcon />,
  ADVERTISER_ACCOUNT_REJECTED: () => <BusinessPageRejectedIcon />,
  ADVERTISER_ACCOUNT_SUSPENDED: () => <BusinessPageBlockedIcon />,
  ADVERTISER_WALLET_CREDITED: () => <BusinessPageApprovedIcon />,
  CONTENT_REMOVED: () => <BusinessPageRejectedIcon />,
  ACCOUNT_SUSPENDED: () => <BusinessPageBlockedIcon />,
  WARNING: () => <BusinessPageBlockedIcon />,

  MARKETPLACE_OFFER_RECEIVED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-amber-400 to-orange-500">
      <Tag {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_OFFER_ACCEPTED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-emerald-400 to-emerald-600">
      <BadgeCheck {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_OFFER_DECLINED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-rose-400 to-rose-600">
      <XCircle {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_OFFER_COUNTERED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-amber-400 to-amber-600">
      <Tag {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_ITEM_SOLD: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-emerald-500 to-teal-600">
      <Handshake {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_LISTING_SAVED: () => <LikeNotificationIcon />,
  MARKETPLACE_PRICE_DROP: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-sky-400 to-blue-600">
      <TrendingDown {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_LISTING_EXPIRING: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-slate-400 to-slate-600">
      <Clock {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_REVIEW_RECEIVED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-yellow-400 to-amber-500">
      <Star {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_SAVED_SEARCH_MATCH: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-violet-500 to-purple-600">
      <BellRing {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
  MARKETPLACE_MESSAGE_RECEIVED: () => (
    <MarketplaceNotificationIcon gradient="bg-gradient-to-r from-cyan-400 to-blue-500">
      <MessageCircle {...iconProps} />
    </MarketplaceNotificationIcon>
  ),
};

export function ActivityIcon({ type }: { type: ActivityType }) {
  return <>{ActivityIcons[type]()}</>;
}
