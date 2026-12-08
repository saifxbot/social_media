'use client';

import { useActiveRouteChecker } from '@/hooks/useActiveRouteChecker';
import { useDialogs } from '@/hooks/useDialogs';
import { cn } from '@/lib/cn';
import { signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import React, { SVGProps, useCallback, useState } from 'react';
import { Badge } from '@/components/shared/misc';
import { ButtonNaked } from '@/components/shared/ui/button';
import { ChevronDown } from 'lucide-react';
import { trackEvent, flushEvents } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { AmanahNavItem } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

interface SubItem {
  title: string;
  Icon: React.ComponentType<SVGProps<SVGSVGElement>>;
  route: string;
  badge?: number;
}

function SubMenuItem({ title, Icon, route, badge }: SubItem) {
  const router = useRouter();
  const [isActive] = useActiveRouteChecker(route);

  const onItemClick = useCallback(() => {
    router.push(route);
  }, [route, router]);

  const prefetchRoute = useCallback(() => {
    router.prefetch(route);
  }, [route, router]);

  return (
    <div onMouseEnter={prefetchRoute} onFocusCapture={prefetchRoute}>
      <ButtonNaked
        aria-label={title}
        className="group relative flex h-12 flex-1 cursor-pointer flex-row items-center justify-center px-4 hover:bg-accent/50 md:mt-1 md:w-full md:flex-none md:justify-start md:rounded-lg"
        onPress={onItemClick}>
        <div
          className={cn(
            'absolute left-0 hidden h-6 w-1 origin-bottom scale-y-0 rounded-r-full bg-primary transition-transform group-hover:origin-top group-hover:scale-y-100 md:block',
            isActive && 'scale-y-100',
          )}
        />

        <div className="relative md:mr-3">
          <Icon className={cn('h-5 w-5 transition-colors', isActive ? 'stroke-primary' : 'stroke-muted-foreground')} />
          {badge !== undefined && badge !== 0 && (
            <div className="absolute right-[-25%] top-[-50%]">
              <Badge>{badge}</Badge>
            </div>
          )}
        </div>

        <p
          className={cn(
            'hidden text-sm transition-colors duration-200 md:block',
            isActive ? 'font-semibold text-foreground' : 'text-muted-foreground',
          )}>
          {title}
        </p>
      </ButtonNaked>
    </div>
  );
}

export function MenuBarItem({
  children,
  Icon,
  route,
  badge,
  hidden,
  subItems,
  collapsed,
  exact,
  onPressOverride,
}: {
  children: React.ReactNode;
  Icon: React.ComponentType<SVGProps<SVGSVGElement>>;
  route: string;
  badge?: number;
  hidden?: boolean;
  subItems?: SubItem[];
  collapsed?: boolean;
  /** Highlight only on this exact route, not its sub-routes. */
  exact?: boolean;
  onPressOverride?: () => void;
}) {
  const router = useRouter();
  const [isActive] = useActiveRouteChecker(route, exact);
  const { confirm } = useDialogs();
  const [isExpanded, setIsExpanded] = useState(false);
  const tNav = useTranslations('nav');

  const onItemClick = useCallback(() => {
    if (onPressOverride) {
      onPressOverride();
      return;
    }
    if (route === '/api/auth/signout') {
      confirm({
        title: tNav('confirmLogoutTitle'),
        message: tNav('confirmLogoutMessage'),
        onConfirm: () => {
          trackEvent({ event_name: EVENTS.ACCOUNT_SIGNED_OUT });
          flushEvents();
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          signOut({ callbackUrl: `${origin}/login`, redirect: true });
        },
      });
    } else {
      router.push(route);
    }
  }, [route, router, confirm, onPressOverride, tNav]);

  const toggleExpanded = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  const prefetchRoute = useCallback(() => {
    if (route !== '/api/auth/signout') router.prefetch(route);
  }, [route, router]);

  return (
    <div className={cn(hidden && 'hidden')} onMouseEnter={prefetchRoute} onFocusCapture={prefetchRoute}>
      <AmanahNavItem
        aria-label={children as string}
        title={collapsed ? (children as string) : undefined}
        active={isActive}
        icon={<Icon className={cn('h-5 w-5', isActive ? 'stroke-primary' : 'stroke-muted-foreground')} />}
        trailing={
          subItems && subItems.length > 0 && !collapsed ? (
            <ChevronDown className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')} />
          ) : undefined
        }
        className={cn(
          'group relative h-12 justify-center gap-0 px-0 md:mt-1 [&>span:nth-child(n+2)]:hidden',
          collapsed
            ? 'mx-auto w-10'
            : 'w-full md:justify-start md:gap-3 md:px-4 md:[&>span:nth-child(2)]:!block md:[&>span:nth-child(3)]:!inline-flex',
          !subItems && 'md:last:mt-auto',
        )}
        onClick={subItems?.length && !collapsed ? toggleExpanded : onItemClick}>
        {children}
        {badge !== undefined && badge !== 0 && <Badge>{badge}</Badge>}
      </AmanahNavItem>

      {/* Submenu */}
      {subItems && subItems.length > 0 && isExpanded && !collapsed && (
        <div className="md:ml-4">
          {subItems.map((subItem) => (
            <SubMenuItem key={subItem.title} {...subItem} />
          ))}
        </div>
      )}
    </div>
  );
}
