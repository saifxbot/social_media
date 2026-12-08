'use client';

import HeartOutline from '@/svg_components/HeartOutline';
import CommentBubble from '@/svg_components/CommentBubble';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AddToPlaylistDialog } from './AddToPlaylistDialog';
import { ReportVideoDialog } from './ReportVideo';
import type { ContentSource } from '@/lib/analytics-events';
import { Plus, Flag, MoreVertical, Clock, Share2 } from 'lucide-react';

interface ActionButtonsProps {
  likes?: number;
  comments?: number;
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void; // just opens the modal — tracking fires inside ShareModal
  likedByMe?: boolean;
  isInWatchLater?: boolean;
  videoId: number;
  creatorId?: string | null;
  contentSource?: ContentSource;
}

function formatCount(count: number) {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toString();
}

export function ActionButtons({
  likes = 0,
  comments = 0,
  onLike,
  onComment,
  onShare,
  likedByMe = false,
  isInWatchLater = false,
  videoId,
}: ActionButtonsProps) {
  const t = useTranslations('videos');
  const { data: session } = useSession();
  const router = useRouter();

  const [saved, setSaved] = useState(isInWatchLater);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const updateMenuPosition = useCallback(() => {
    const trigger = dropdownRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;

    const viewport = window.visualViewport;
    const edge = 8;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const navHeight = window.matchMedia('(min-width: 768px)').matches ? 0 : 64;
    const topEdge = viewportTop + edge;
    const bottomEdge = viewportTop + viewportHeight - navHeight - edge;
    const maxHeight = Math.max(0, bottomEdge - topEdge);
    const width = Math.min(192, Math.max(0, viewportWidth - edge * 2));
    const rect = trigger.getBoundingClientRect();
    const height = Math.min(menu.scrollHeight, maxHeight);
    const below = rect.bottom + edge;
    const preferredTop = below + height <= bottomEdge ? below : rect.top - height - edge;

    setMenuPosition({
      top: Math.max(topEdge, Math.min(preferredTop, bottomEdge - height)),
      left: Math.max(viewportLeft + edge, Math.min(rect.right - width, viewportLeft + viewportWidth - width - edge)),
      width,
      maxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (menuOpen) updateMenuPosition();
  }, [menuOpen, updateMenuPosition]);

  // Sync prop changes
  useEffect(() => {
    setSaved(isInWatchLater);
  }, [isInWatchLater]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (!dropdownRef.current?.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', updateMenuPosition, true);
    window.addEventListener('resize', updateMenuPosition);
    window.visualViewport?.addEventListener('resize', updateMenuPosition);
    window.visualViewport?.addEventListener('scroll', updateMenuPosition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', updateMenuPosition, true);
      window.removeEventListener('resize', updateMenuPosition);
      window.visualViewport?.removeEventListener('resize', updateMenuPosition);
      window.visualViewport?.removeEventListener('scroll', updateMenuPosition);
    };
  }, [menuOpen, updateMenuPosition]);

  const handleWatchLaterClick = async () => {
    if (!session) {
      router.push('/login');
      return;
    }

    try {
      const originalSaved = saved;
      // Optimistic update
      setSaved(!originalSaved);
      setMenuOpen(false);

      const res = await fetch(
        originalSaved ? `/api/videos/watch-later?videoId=${videoId}` : '/api/videos/watch-later',
        {
          method: originalSaved ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: originalSaved ? undefined : JSON.stringify({ videoId }),
        },
      );

      if (!res.ok) {
        // Rollback on error
        setSaved(originalSaved);
      }
    } catch {
      setSaved(saved);
    }
  };

  const handleLikeClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    onLike?.();
  };

  const handleCommentClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    onComment?.();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Like */}
      <button
        onClick={handleLikeClick}
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
          likedByMe
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'bg-slate-100 text-foreground hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
        }`}>
        <HeartOutline className="h-5 w-5" fill={likedByMe ? 'currentColor' : 'none'} />
        {formatCount(likes)}
      </button>

      {/* Comment */}
      <button
        onClick={handleCommentClick}
        className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700">
        <CommentBubble className="h-5 w-5" />
        {formatCount(comments)}
      </button>

      {/* Share — only opens the modal; tracking fires in VideoWatchPage's onShare callback */}
      <button
        onClick={onShare}
        className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700">
        <Share2 className="h-5 w-5" />
        <span>{t('share')}</span>
      </button>

      {/* Save */}
      <button
        onClick={() => {
          if (!session) {
            router.push('/login');
            return;
          }
          setPlaylistDialogOpen(true);
        }}
        className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700">
        <Plus className="h-5 w-5" />
        <span>{t('save')}</span>
      </button>

      {/* Three dots dropdown */}
      <div ref={dropdownRef} className="relative">
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="flex items-center justify-center rounded-full bg-slate-100 p-2 text-foreground transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
          aria-label={t('moreOptions')}
          aria-expanded={menuOpen}
          title={t('moreOptions')}>
          <MoreVertical className="h-5 w-5" />
        </button>

        {menuOpen &&
          createPortal(
            <div
              ref={menuRef}
              style={{ position: 'fixed', ...menuPosition, visibility: menuPosition ? 'visible' : 'hidden' }}
              className="z-[100] w-48 overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white shadow-lg dark:border-gray-800 dark:bg-gray-900">
              <button
                onClick={handleWatchLaterClick}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800">
                <Clock className="h-4 w-4 text-gray-400" />
                {saved ? t('removeFromWatchLater') : t('saveToWatchLater')}
              </button>
              <button
                onClick={() => {
                  if (!session) {
                    router.push('/login');
                    return;
                  }
                  setReportDialogOpen(true);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-red-500 hover:bg-gray-50 dark:text-red-400 dark:hover:bg-gray-800">
                <Flag className="h-4 w-4" />
                {t('report')}
              </button>
            </div>,
            document.body,
          )}
      </div>

      <AddToPlaylistDialog videoId={videoId} isOpen={playlistDialogOpen} onClose={() => setPlaylistDialogOpen(false)} />

      <ReportVideoDialog videoId={videoId} isOpen={reportDialogOpen} onClose={() => setReportDialogOpen(false)} />
    </div>
  );
}
