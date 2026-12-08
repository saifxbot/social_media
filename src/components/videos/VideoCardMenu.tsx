'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Share2, ThumbsDown, Flag, X, Clock, ListVideo } from 'lucide-react';
import { ShareModal } from '@/app/(protected)/videos/components/ShareModal';
import { AddToPlaylistDialog } from '@/app/(protected)/videos/components/AddToPlaylistDialog';
import { useSession } from 'next-auth/react';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';

const MENU_WIDTH = 180;
// Approximate menu height, used to decide whether to flip the menu above the button.
const MENU_HEIGHT = 190;
const GAP = 4;
const EDGE = 8;

const REPORT_REASON_KEYS = [
  'reportSpam',
  'reportHate',
  'reportInappropriate',
  'reportViolence',
  'reportCopyright',
] as const;

interface VideoCardMenuProps {
  shareUrl: string;
  title: string;
  reportTargetType: string;
  reportTargetId: number;
  onNotInterested?: () => void;
  /** overlaid=true: always-visible dark button on the thumbnail. false: ghost button in the info row. */
  overlaid?: boolean;
  videoId?: number;
  initIsInWatchLater?: boolean;
}

function MenuItem({
  icon,
  label,
  onClick,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: (e: React.MouseEvent) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      }}
      className={cn(
        'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800',
        className,
      )}>
      {icon}
      {label}
    </button>
  );
}

export function VideoCardMenu({
  shareUrl,
  title,
  reportTargetType,
  reportTargetId,
  onNotInterested,
  overlaid = false,
  videoId,
  initIsInWatchLater,
}: VideoCardMenuProps) {
  const t = useTranslations('videos');
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [isInWatchLater, setIsInWatchLater] = useState(initIsInWatchLater ?? false);

  useEffect(() => {
    setIsInWatchLater(initIsInWatchLater ?? false);
  }, [initIsInWatchLater]);

  const handleWatchLaterToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    if (!session || !videoId) {
      return;
    }

    const originalState = isInWatchLater;
    setIsInWatchLater(!originalState);

    try {
      const res = await fetch(
        originalState ? `/api/videos/watch-later?videoId=${videoId}` : '/api/videos/watch-later',
        {
          method: originalState ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: originalState ? undefined : JSON.stringify({ videoId }),
        },
      );
      if (!res.ok) {
        setIsInWatchLater(originalState);
      } else {
        showToast({
          title: originalState ? t('removedFromWatchLater') : t('addedToWatchLater'),
          type: 'success',
        });
      }
    } catch (err) {
      setIsInWatchLater(originalState);
    }
  };

  /**
   * The menu is rendered in a portal with fixed positioning so it can never be clipped by an
   * `overflow-hidden` ancestor (the carousel on the Shorts/Videos page is one), which previously
   * cut the menu in half. Position is derived from the trigger's viewport rect and clamped so the
   * menu always stays fully on screen.
   */
  const updatePosition = useCallback(() => {
    const trigger = ref.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();

    // Right-align with the trigger, then clamp inside the viewport.
    let left = rect.right - MENU_WIDTH;
    left = Math.min(Math.max(left, EDGE), window.innerWidth - MENU_WIDTH - EDGE);

    // Prefer below the trigger; flip above if there isn't room.
    let top = rect.bottom + GAP;
    if (top + MENU_HEIGHT > window.innerHeight - EDGE) {
      const above = rect.top - MENU_HEIGHT - GAP;
      if (above >= EDGE) top = above;
      else top = Math.max(EDGE, window.innerHeight - MENU_HEIGHT - EDGE);
    }

    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;

    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // The menu lives in a portal, so it is NOT inside `ref` — check it separately.
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    // Fixed coordinates go stale on scroll/resize, so recompute as the page moves.
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, updatePosition]);

  const handleReport = async (reason: string) => {
    setReportOpen(false);
    try {
      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: reportTargetType, targetId: reportTargetId, reason }),
      });
      setReported(true);
      setTimeout(() => setReported(false), 3000);
    } catch {
      /* silent */
    }
  };

  return (
    <>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full transition-all',
            overlaid
              ? 'bg-black/60 text-white hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
          title={t('moreOptions')}
          aria-label={t('moreOptions')}
          aria-expanded={open}>
          <MoreVertical size={16} />
        </button>
      </div>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{ position: 'fixed', top: coords.top, left: coords.left, width: MENU_WIDTH }}
            onClick={(e) => e.stopPropagation()}
            className="z-[100] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg dark:border-gray-800 dark:bg-gray-900">
            {videoId && (
              <>
                <MenuItem
                  icon={<Clock size={14} className="text-gray-400" />}
                  label={isInWatchLater ? t('removeFromWatchLater') : t('saveToWatchLater')}
                  onClick={handleWatchLaterToggle}
                />
                <MenuItem
                  icon={<ListVideo size={14} className="text-gray-400" />}
                  label={t('saveToPlaylist')}
                  onClick={() => {
                    setOpen(false);
                    setPlaylistDialogOpen(true);
                  }}
                />
                <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
              </>
            )}
            <MenuItem
              icon={<Share2 size={14} className="text-gray-400" />}
              label={t('share')}
              onClick={() => {
                setOpen(false);
                setShareOpen(true);
              }}
            />
            {onNotInterested && <MenuItem
              icon={<ThumbsDown size={14} className="text-gray-400" />}
              label={t('notInterested')}
              onClick={() => {
                setOpen(false);
                onNotInterested?.();
              }}
            />}
            <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
            <MenuItem
              icon={<Flag size={14} className="text-red-400" />}
              label={t('report')}
              onClick={() => {
                setOpen(false);
                setReportOpen(true);
              }}
              className="text-red-500 dark:text-red-400"
            />
          </div>,
          document.body,
        )}

      <ShareModal isOpen={shareOpen} onClose={() => setShareOpen(false)} videoUrl={shareUrl} videoTitle={title} />

      {videoId && (
        <AddToPlaylistDialog
          videoId={videoId}
          isOpen={playlistDialogOpen}
          onClose={() => setPlaylistDialogOpen(false)}
        />
      )}

      {/* Report modal — portaled for the same reason as the menu (card hover transform clips `fixed`) */}
      {reportOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/50" onClick={() => setReportOpen(false)} />
            <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-semibold text-foreground">{t('report')}</h3>
                <button
                  onClick={() => setReportOpen(false)}
                  className="rounded-full p-1 transition-colors hover:bg-accent">
                  <X className="h-4 w-4 text-muted-foreground" />
                </button>
              </div>
              <p className="mb-3 text-xs text-muted-foreground">{t('reportWhy')}</p>
              <div className="space-y-1">
                {REPORT_REASON_KEYS.map((reasonKey) => (
                  <button
                    key={reasonKey}
                    onClick={() => handleReport(t(reasonKey))}
                    className="flex w-full items-center rounded-xl px-3 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-accent">
                    {t(reasonKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Reported confirmation toast */}
      {reported && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background shadow-lg">
          {t('thanksFeedback')}
        </div>
      )}
    </>
  );
}
