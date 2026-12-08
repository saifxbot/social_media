'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ListVideo, Trash2, Plus, X, Loader2 } from 'lucide-react';
import { AmanahSelect } from '@/components/shared/amanah';
import { usePlaylistsQuery } from '@/features/playlists/hooks/usePlaylistsQuery';
import { ThemeSwitch } from '@/components/shared/misc';
import { DashboardNavbar } from '@/components/shared/dashboard/DashboardNavbar';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { useDialogs } from '@/hooks/useDialogs';
import { buildBunnyUrl } from '@/lib/storage/bunnyCdn';
import { useTranslations } from 'next-intl';

interface Playlist {
  id: number;
  channelId: number | null;
  title: string;
  description: string | null;
  visibility: 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
  videoCount: number;
  firstVideoId: number | null;
  thumbnail: string | null;
  createdAt: string;
}

interface PlaylistCardProps {
  playlist: Playlist;
  onPlay: (playlist: Playlist) => void;
  onDelete: (e: React.MouseEvent, id: number) => void;
}

function PlaylistCard({ playlist, onPlay, onDelete }: PlaylistCardProps) {
  const t = useTranslations('videos');
  const tChannels = useTranslations('channels');

  const visibilityLabel =
    playlist.visibility === 'PUBLIC'
      ? t('visibilityPublic')
      : playlist.visibility === 'PRIVATE'
        ? t('visibilityPrivate')
        : t('visibilityUnlisted');

  const handlePlayClick = useCallback(() => {
    onPlay(playlist);
  }, [playlist, onPlay]);

  const handleDeleteClick = useCallback(
    (e: React.MouseEvent) => {
      onDelete(e, playlist.id);
    },
    [playlist.id, onDelete],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        handlePlayClick();
      }
    },
    [handlePlayClick],
  );

  const thumbUrl = playlist.thumbnail ? buildBunnyUrl(playlist.thumbnail) : null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handlePlayClick}
      onKeyDown={handleKeyDown}
      className="group relative flex cursor-pointer flex-col gap-3 rounded-2xl border border-border/45 bg-card p-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-muted shadow-sm">
        {/* Hover Play Overlay */}
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
          <svg
            className="h-10 w-10 text-white drop-shadow-md transition-transform duration-300 group-hover:scale-110"
            fill="currentColor"
            viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>

        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={playlist.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-slate-200">
            <ListVideo className="h-10 w-10 text-muted-foreground" />
          </div>
        )}

        {/* Count bar */}
        <div className="absolute bottom-0 left-0 right-0 z-10 flex items-center justify-between bg-black/80 px-3 py-2 text-xs font-semibold text-white">
          <span className="flex items-center gap-1.5">
            <ListVideo size={14} /> Playlist
          </span>
          <span>{t('videoCount', { count: playlist.videoCount })}</span>
        </div>

        {/* Visibility Badge & Delete */}
        <div className="absolute left-2.5 top-2.5 z-20 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          {visibilityLabel}
        </div>
        <button
          type="button"
          onClick={handleDeleteClick}
          className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white shadow-sm transition hover:bg-red-600 active:scale-95"
          title={tChannels('deletePlaylist')}>
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1 py-1">
        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
          {playlist.title}
        </h3>
        {playlist.description ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{playlist.description}</p>
        ) : (
          <p className="text-xs italic text-muted-foreground">{tChannels('noDescription')}</p>
        )}
        <p className="pt-1 text-[10px] text-muted-foreground">
          {tChannels('createdOn', {
            date: new Date(playlist.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }),
          })}
        </p>
      </div>
    </div>
  );
}

export default function ChannelPlaylistsPage() {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const tChannels = useTranslations('channels');
  const router = useRouter();
  const { alert, confirm } = useDialogs();
  const { data, isLoading, refetch } = usePlaylistsQuery();
  const playlists = (data?.playlists as Playlist[]) ?? [];

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE' | 'UNLISTED'>('PUBLIC');
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreateOpen = useCallback(() => {
    setCreateOpen(true);
  }, []);

  const handleCreateClose = useCallback(() => {
    setCreateOpen(false);
  }, []);

  const handleTitleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
  }, []);

  const handleDescriptionChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDescription(e.target.value);
  }, []);

  const handleVisibilityChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setVisibility(e.target.value as 'PUBLIC' | 'PRIVATE' | 'UNLISTED');
  }, []);

  const handleCreate = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!title.trim()) return;

      setIsCreating(true);
      setErrorMsg('');

      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            visibility,
          }),
        });

        const resData = await res.json();
        if (!res.ok) {
          throw new Error(resData.errorMessage || resData.error || 'Failed to create playlist');
        }

        setTitle('');
        setDescription('');
        setVisibility('PUBLIC');
        setCreateOpen(false);
        refetch();
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to create playlist');
      } finally {
        setIsCreating(false);
      }
    },
    [title, description, visibility, refetch],
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent, playlistId: number) => {
      e.stopPropagation();
      confirm({
        title: tChannels('deletePlaylistTitle'),
        message: tChannels('deletePlaylistMessage'),
        onConfirm: async () => {
          try {
            const res = await fetch(`/api/playlists/${playlistId}`, { method: 'DELETE' });

            if (!res.ok) {
              const errData = await res.json();
              throw new Error(errData.error || 'Failed to delete playlist');
            }

            refetch();
          } catch (err: unknown) {
            alert({
              title: tChannels('couldNotDeletePlaylist'),
              message: err instanceof Error ? err.message : tChannels('pleaseTryAgain'),
            });
          }
        },
      });
    },
    [alert, confirm, refetch, tChannels],
  );

  const handlePlayPlaylist = useCallback(
    (pl: Playlist) => {
      if (pl.firstVideoId) {
        router.push(`/videos/${pl.firstVideoId}?playlistId=${pl.id}`);
      } else {
        alert({
          title: tChannels('playlistEmptyTitle'),
          message: tChannels('playlistEmptyMessage'),
        });
      }
    },
    [alert, router, tChannels],
  );

  const navIcons = useMemo(
    () => (
      <>
        <SettingsButton />
        <SupportButton />
        <NotificationBellButton />
        <MessageButton />
        <ThemeSwitch />
        <ProfileIconDropdown />
      </>
    ),
    [],
  );

  return (
    <div className="flex w-full max-w-full flex-col overflow-hidden md:max-w-[calc(100vw-280px)] lg:max-w-[calc(100vw-300px)] xl:max-w-[calc(100vw-320px)]">
      <DashboardNavbar title={t('playlists')} trailing={navIcons} />

      <div className="min-h-screen px-6 py-6">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{tChannels('playlistsDescription')}</p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleCreateOpen}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/95 active:scale-95">
              <Plus className="h-4.5 w-4.5" />
              {tChannels('createPlaylist')}
            </button>
          </div>
        </div>

        {/* Grid of Playlists */}
        {isLoading ? (
          <div className="grid animate-pulse grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="aspect-video rounded-2xl bg-muted" />
                <div className="h-4 w-3/4 rounded bg-muted" />
                <div className="h-3 w-1/2 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : playlists.length === 0 ? (
          <div className="mx-auto mt-8 max-w-xl rounded-2xl border border-dashed border-border bg-card p-12 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <ListVideo className="h-8 w-8 text-primary" />
            </div>
            <h2 className="text-lg font-bold text-foreground">{tChannels('noPlaylistsYetTitle')}</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              {tChannels('noPlaylistsYetDescription')}
            </p>
            <button
              type="button"
              onClick={handleCreateOpen}
              className="mt-6 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/95 active:scale-95">
              {tChannels('createFirstPlaylist')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {playlists.map((pl) => (
              <PlaylistCard key={pl.id} playlist={pl} onPlay={handlePlayPlaylist} onDelete={handleDelete} />
            ))}
          </div>
        )}

        {/* Create Playlist Modal */}
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="Close modal backdrop"
              className="absolute inset-0 h-full w-full cursor-default bg-black/55 backdrop-blur-sm"
              onClick={handleCreateClose}
            />
            <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all">
              <div className="mb-4 flex items-center justify-between border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground">{t('createNewPlaylist')}</h3>
                <button
                  type="button"
                  onClick={handleCreateClose}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-accent/80 active:scale-95">
                  <X className="h-5 w-5 text-muted-foreground" />
                </button>
              </div>

              {errorMsg && (
                <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs font-semibold text-red-500">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label
                    htmlFor="modal-playlist-name"
                    className="mb-1 block text-xs font-semibold text-muted-foreground">
                    {tCommon('name')}
                  </label>
                  <input
                    id="modal-playlist-name"
                    type="text"
                    placeholder={t('playlistTitlePlaceholder')}
                    value={title}
                    onChange={handleTitleChange}
                    maxLength={50}
                    required
                    disabled={isCreating}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-playlist-desc"
                    className="mb-1 block text-xs font-semibold text-muted-foreground">
                    {t('descriptionOptional')}
                  </label>
                  <textarea
                    id="modal-playlist-desc"
                    placeholder={t('playlistDescriptionPlaceholder')}
                    value={description}
                    onChange={handleDescriptionChange}
                    maxLength={200}
                    disabled={isCreating}
                    className="h-20 w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-playlist-visibility"
                    className="mb-1 block text-xs font-semibold text-muted-foreground">
                    {t('privacy')}
                  </label>
                  <AmanahSelect
                    id="modal-playlist-visibility"
                    value={visibility}
                    onChange={handleVisibilityChange}
                    disabled={isCreating}
                    className="min-h-0 rounded-lg py-2.5 ps-3">
                    <option value="PUBLIC">{t('visibilityPublic')}</option>
                    <option value="PRIVATE">{t('visibilityPrivate')}</option>
                    <option value="UNLISTED">{t('visibilityUnlisted')}</option>
                  </AmanahSelect>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isCreating || !title.trim()}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/95 disabled:opacity-50">
                    {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : tCommon('create')}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateClose}
                    disabled={isCreating}
                    className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-accent">
                    {t('cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
