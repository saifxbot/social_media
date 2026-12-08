'use client';

import Link from 'next/link';
import {
  BarChart2,
  Activity,
  Calendar,
  MessageCircle,
  Bell,
  Users,
  Shield,
  Megaphone,
  Settings,
  Eye,
  CheckCircle,
  AlertTriangle,
  Heart,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahBadge, AmanahImage, AmanahNavItem } from '@/components/shared/amanah';

type SidebarPage = {
  id: string;
  name: string;
  logo: string | null;
  status: string;
};

type ActiveItem = 'dashboard' | 'insights' | 'community';

const NAV_ITEMS: {
  id: ActiveItem | 'planner' | 'messages' | 'notifications' | 'team' | 'ai' | 'promotions' | 'settings';
  labelKey:
    | 'navDashboard'
    | 'navInsights'
    | 'navPlanner'
    | 'navMessages'
    | 'navNotifications'
    | 'navTeam'
    | 'navAiReview'
    | 'navPromotions'
    | 'navSettings';
  icon: React.ElementType;
  href?: (pageId: string) => string;
}[] = [
  { id: 'dashboard', labelKey: 'navDashboard', icon: BarChart2, href: (id) => `/pages/${id}/dashboard` },
  { id: 'insights', labelKey: 'navInsights', icon: Activity, href: (id) => `/pages/${id}/insights` },
  { id: 'planner', labelKey: 'navPlanner', icon: Calendar },
  { id: 'messages', labelKey: 'navMessages', icon: MessageCircle },
  { id: 'notifications', labelKey: 'navNotifications', icon: Bell },
  { id: 'team', labelKey: 'navTeam', icon: Users },
  { id: 'ai', labelKey: 'navAiReview', icon: Shield },
  { id: 'promotions', labelKey: 'navPromotions', icon: Megaphone },
  { id: 'settings', labelKey: 'navSettings', icon: Settings, href: (id) => `/pages/${id}/edit` },
];

export function PageManageSidebar({
  page,
  activeItem,
  messageBadge = 0,
}: {
  page: SidebarPage;
  activeItem: ActiveItem;
  messageBadge?: number;
}) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const initials = page.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();
  const isApproved = page.status === 'APPROVED';

  return (
    <div className="hidden w-56 flex-col border-r border-border/40 bg-card/50 p-4 lg:flex">
      {page.logo ? (
        <AmanahImage
          src={page.logo}
          alt={page.name}
          variant="avatar"
          className="mb-2 h-12 w-12 rounded-xl object-cover"
        />
      ) : (
        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20 text-sm font-bold text-primary">
          {initials}
        </div>
      )}
      <p className="mb-0.5 truncate text-sm font-semibold text-foreground">{page.name}</p>
      {isApproved ? (
        <AmanahBadge variant="success" className="mb-4 inline-flex items-center gap-1">
          <CheckCircle className="h-3 w-3" /> {tCommon('verified')}
        </AmanahBadge>
      ) : (
        <AmanahBadge variant="danger" className="mb-4 inline-flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" /> {t('pendingReview')}
        </AmanahBadge>
      )}

      {NAV_ITEMS.map(({ id, labelKey, icon: Icon, href }) => {
        const badge = id === 'messages' && messageBadge > 0 ? messageBadge : 0;
        return (
          <AmanahNavItem
            key={id}
            as={href ? Link : 'button'}
            href={href ? href(page.id) : undefined}
            disabled={!href}
            active={id === activeItem}
            icon={<Icon className="h-4 w-4" />}
            trailing={
              badge > 0 ? (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {badge}
                </span>
              ) : undefined
            }
            className="!h-auto !text-xs !font-medium">
            {t(labelKey)}
          </AmanahNavItem>
        );
      })}

      <div className="mt-auto space-y-1 border-t border-border/30 pt-3">
        <AmanahNavItem
          as={Link}
          href={`/pages/${page.id}`}
          icon={<Eye className="h-3.5 w-3.5" />}
          className="!h-auto !text-xs">
          {t('viewPage')}
        </AmanahNavItem>
        <AmanahNavItem
          as={Link}
          href={`/pages/${page.id}/insights?section=community`}
          icon={<Heart className="h-3.5 w-3.5" />}
          className="!h-auto !text-xs">
          {t('communityImpact')}
        </AmanahNavItem>
      </div>
    </div>
  );
}
