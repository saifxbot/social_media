'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, MessageSquare, Settings as SettingsIcon, HelpCircle } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/cn';
import { useNotificationsCountQuery } from '@/features/activity';
import DrwerNotification from '@/app/(protected)/settings/DrwerNotification';
import { useOptionalMessaging } from '@/contexts/MessagingContext';
import { ConversationPreview } from './MessageDrawer';
import { useMessagingTray } from './MessagingWidget';

interface NotificationBellButtonProps {
  className?: string;
}

const topBarIconButtonClass =
  'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/60 bg-card/80 text-foreground shadow-sm transition-[background-color,box-shadow] hover:bg-muted/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

const topBarBadgeClass =
  'absolute right-0 top-0 flex h-4 min-w-4 translate-x-0.5 -translate-y-0.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground';

/**
 * Settings and Support used to live at the bottom of the left sidebar. Moved here,
 * beside the notification bell, so the sidebar only holds navigation and these two
 * stay reachable on every page without the sidebar scrolling.
 */
export function SettingsButton({ className }: NotificationBellButtonProps) {
  const pathname = usePathname();
  const active = pathname?.startsWith('/my-profile') || pathname?.startsWith('/settings');

  return (
    <Link
      href="/settings"
      aria-label="Settings"
      title="Settings"
      className={cn(topBarIconButtonClass, active && 'border-primary/40 bg-primary/10 text-primary', className)}>
      <SettingsIcon className="h-5 w-5" strokeWidth={2} />
    </Link>
  );
}

export function SupportButton({ className }: NotificationBellButtonProps) {
  const pathname = usePathname();
  const active = pathname?.startsWith('/support');

  return (
    <Link
      href="/support"
      aria-label="Support"
      title="Support"
      className={cn(topBarIconButtonClass, active && 'border-primary/40 bg-primary/10 text-primary', className)}>
      <HelpCircle className="h-5 w-5" strokeWidth={2} />
    </Link>
  );
}

export function NotificationBellButton({ className }: NotificationBellButtonProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { data: count } = useNotificationsCountQuery();
  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);

  return (
    <>
      <button
        type="button"
        onClick={openDrawer}
        aria-label="Toggle notifications"
        className={cn(topBarIconButtonClass, className)}>
        <Bell className="h-5 w-5" strokeWidth={2} />
        {!!count && <span className={topBarBadgeClass}>{count > 9 ? '9+' : count}</span>}
      </button>
      {isDrawerOpen && <DrwerNotification isDrawerOpen={isDrawerOpen} setIsDrawerOpen={setIsDrawerOpen} />}
    </>
  );
}

export function MessageButton({ className }: NotificationBellButtonProps) {
  // The persistent messaging dock lives in the protected layout; this button
  // just expands/collapses it via the shared tray context.
  const { open, setOpen } = useMessagingTray();
  const messaging = useOptionalMessaging();
  const { data: fallbackConversations = [] } = useQuery<ConversationPreview[]>({
    queryKey: ['conversations', 'preview'],
    queryFn: async () => {
      const response = await fetch('/api/conversations');
      if (!response.ok) throw new Error('Failed to fetch conversations');
      return response.json();
    },
    enabled: !messaging,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const conversations = messaging?.conversations ?? fallbackConversations;

  const unreadCount = useMemo(
    () => conversations.reduce((total, conversation) => total + conversation.unreadCount, 0),
    [conversations],
  );
  const router = useRouter();
  // The floating dock this toggles is desktop-only (`hidden md:flex` — there's no
  // room for a floating widget on a phone screen), so on mobile the button used to
  // silently do nothing. Send those taps to the full messages page instead.
  const toggleMessages = useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
      router.push('/messages/all');
      return;
    }
    setOpen((previous) => !previous);
  }, [router, setOpen]);

  return (
    <button
      type="button"
      onClick={toggleMessages}
      aria-label="Open messages"
      aria-expanded={open}
      className={cn(topBarIconButtonClass, className)}>
      <MessageSquare className="h-5 w-5" strokeWidth={2} />
      {!!unreadCount && <span className={topBarBadgeClass}>{unreadCount > 9 ? '9+' : unreadCount}</span>}
    </button>
  );
}

// 'use client';

// import { useState, useRef, useEffect } from 'react';
// import { NotificationBell } from '@/svg_components';
// import { useNotificationsCountQuery } from '@/features/activity';
// import { NotificationsDropdown } from './NotificationsDropdown';

// interface NotificationBellButtonProps {
//     className?: string;
// }

// export function NotificationBellButton({ className }: NotificationBellButtonProps) {
//     const [open, setOpen] = useState(false);
//     const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
//     const bellRef = useRef<HTMLButtonElement>(null);
//     const { data: count } = useNotificationsCountQuery();

//     useEffect(() => {
//         if (!open) return;
//         const handler = (e: MouseEvent) => {
//             const target = e.target as Element;
//             const inBell = bellRef.current?.contains(target);
//             const inDropdown = target.closest('[data-notifications-dropdown]');
//             if (!inBell && !inDropdown) setOpen(false);
//         };
//         document.addEventListener('mousedown', handler);
//         return () => document.removeEventListener('mousedown', handler);
//     }, [open]);

//     const handleClick = () => {
//         if (bellRef.current) {
//             const rect = bellRef.current.getBoundingClientRect();
//             const w = 360;
//             const left = Math.max(4, rect.right - w);
//             setDropdownStyle({ top: rect.bottom + 4, left, width: w });
//         }
//         setOpen((p) => !p);
//     };

//     return (
//         <>
//             <button
//                 ref={bellRef}
//                 onClick={handleClick}
//                 aria-label="Toggle notifications"
//                 className={
//                     className ??
//                     'flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-white/80 shadow-sm transition-shadow hover:shadow-md dark:bg-card/80'
//                 }
//             >
//                 <div className="relative">
//                     <NotificationBell className="h-4 w-4" stroke="currentColor" />
//                     {!!count && (
//                         <span className="absolute -right-2 -top-2 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">
//                             {count > 9 ? '9+' : count}
//                         </span>
//                     )}
//                 </div>
//             </button>

//             {open && (
//                 <NotificationsDropdown onClose={() => setOpen(false)} style={dropdownStyle} />
//             )}
//         </>
//     );
// }
