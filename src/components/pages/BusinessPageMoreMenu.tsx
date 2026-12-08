'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  MoreHorizontal,
  Flag,
  HeartHandshake,
  Ban,
  UserPlus,
  Link2,
  Share2,
  Trash2,
  Pencil,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDialogs } from '@/hooks/useDialogs';
import { useToast } from '@/hooks/useToast';
import { AmanahButton, AmanahMenu, AmanahMenuItem } from '@/components/shared/amanah';

type MenuAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  onClick: () => void;
};

type BusinessPageMoreMenuProps = {
  pageId: string;
  pageName: string;
  isOwner: boolean;
  onPageRemoved?: () => void;
};

export function BusinessPageMoreMenu({ pageId, pageName, isOwner, onPageRemoved }: BusinessPageMoreMenuProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const [menuOpen, setMenuOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { confirm, alert } = useDialogs();
  const { showToast } = useToast();

  const pageUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/pages/${pageId}`;
    return `${window.location.origin}/pages/${pageId}`;
  }, [pageId]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const copyPageLink = useCallback(async () => {
    closeMenu();
    try {
      await navigator.clipboard.writeText(pageUrl);
      showToast({ title: t('linkCopiedTitle'), message: t('linkCopiedMessage'), type: 'success' });
    } catch {
      showToast({ title: t('couldNotCopyLinkTitle'), message: t('couldNotCopyLinkMessage'), type: 'error' });
    }
  }, [closeMenu, pageUrl, showToast, t]);

  const sharePage = useCallback(async () => {
    closeMenu();
    if (navigator.share) {
      try {
        await navigator.share({ title: pageName, url: pageUrl });
        return;
      } catch {
        // User cancelled or share failed — fall through to copy
      }
    }
    await copyPageLink();
  }, [closeMenu, copyPageLink, pageName, pageUrl]);

  const inviteFriends = useCallback(async () => {
    closeMenu();
    const message = t('inviteClipboard', { name: pageName, url: pageUrl });
    try {
      await navigator.clipboard.writeText(message);
      showToast({
        title: t('inviteLinkCopiedTitle'),
        message: t('inviteLinkCopiedMessage'),
        type: 'success',
      });
    } catch {
      showToast({ title: t('couldNotCopyInviteTitle'), message: t('couldNotCopyInviteMessage'), type: 'error' });
    }
  }, [closeMenu, pageName, pageUrl, showToast, t]);

  const reportPage = useCallback(() => {
    closeMenu();
    confirm({
      title: t('reportPage'),
      message: t('reportPageConfirm', { name: pageName }),
      onConfirm: () => {
        showToast({
          title: t('reportSubmittedTitle'),
          message: t('reportSubmittedMessage'),
          type: 'success',
        });
      },
    });
  }, [closeMenu, confirm, pageName, showToast, t]);

  const helpPage = useCallback(() => {
    closeMenu();
    alert({
      title: t('helpPage', { name: pageName }),
      message: t('helpPageMessage'),
    });
  }, [alert, closeMenu, pageName, t]);

  const blockPage = useCallback(() => {
    closeMenu();
    confirm({
      title: t('blockPage'),
      message: t('blockPageConfirm', { name: pageName }),
      onConfirm: () => {
        showToast({
          title: t('pageBlockedTitle'),
          message: t('pageBlockedMessage', { name: pageName }),
          type: 'success',
        });
      },
    });
  }, [closeMenu, confirm, pageName, showToast, t]);

  const removePage = useCallback(() => {
    closeMenu();
    confirm({
      title: t('removePage'),
      message: t('removePageConfirm', { name: pageName }),
      onConfirm: () => {
        setTimeout(async () => {
          setRemoving(true);
          try {
            const res = await fetch(`/api/business-pages/${pageId}`, { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              alert({ title: t('couldNotRemovePage'), message: data.error ?? tCommon('somethingWentWrong') });
              return;
            }
            onPageRemoved?.();
            router.push('/pages/your-pages');
          } finally {
            setRemoving(false);
          }
        }, 200);
      },
    });
  }, [alert, closeMenu, confirm, onPageRemoved, pageId, pageName, router, t, tCommon]);

  const editPage = useCallback(() => {
    closeMenu();
    router.push(`/pages/${pageId}/edit`);
  }, [closeMenu, pageId, router]);

  const menuItems: MenuAction[] = useMemo(() => {
    if (isOwner) {
      return [
        { key: 'edit', label: t('editPage'), icon: Pencil, onClick: editPage },
        { key: 'copy-link', label: tCommon('copyLink'), icon: Link2, onClick: copyPageLink },
        { key: 'share', label: t('sharePage'), icon: Share2, onClick: sharePage },
        { key: 'invite', label: t('inviteFriends'), icon: UserPlus, onClick: inviteFriends },
        { key: 'remove', label: t('removePage'), icon: Trash2, destructive: true, onClick: removePage },
      ];
    }

    return [
      { key: 'report', label: t('reportPage'), icon: Flag, onClick: reportPage },
      { key: 'help', label: t('helpPage', { name: pageName }), icon: HeartHandshake, onClick: helpPage },
      { key: 'block', label: tCommon('block'), icon: Ban, onClick: blockPage },
      { key: 'invite', label: t('inviteFriends'), icon: UserPlus, onClick: inviteFriends },
    ];
  }, [
    blockPage,
    copyPageLink,
    editPage,
    helpPage,
    inviteFriends,
    isOwner,
    pageName,
    removePage,
    reportPage,
    sharePage,
    t,
    tCommon,
  ]);

  return (
    <div ref={menuRef} className="relative shrink-0 self-center">
      <AmanahButton
        variant="outline"
        size="small"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label={t('pageOptions')}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        disabled={removing}
        className="!h-8 !w-8 !min-h-8 !min-w-8 !gap-0 !rounded-lg !border-border/60 !p-0 !pb-0 !leading-none !text-muted-foreground [&>span]:inline-flex [&>span]:items-center [&>span]:justify-center">
        <MoreHorizontal className="h-5 w-5" />
      </AmanahButton>

      {menuOpen && (
        <AmanahMenu fullWidth className="absolute right-0 top-full z-30 mt-2 min-w-[260px]">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <AmanahMenuItem
                key={item.key}
                onClick={item.onClick}
                icon={
                  <Icon
                    className={`h-5 w-5 ${
                      item.destructive ? 'text-[var(--amanah-accent-red)]' : 'text-[var(--amanah-text-muted)]'
                    }`}
                  />
                }
                className={`!px-4 !py-2.5 ${item.destructive ? '!text-[var(--amanah-accent-red)]' : ''}`}>
                {item.label}
              </AmanahMenuItem>
            );
          })}
        </AmanahMenu>
      )}
    </div>
  );
}
