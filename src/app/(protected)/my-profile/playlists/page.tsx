'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ListVideo, Play, Trash2, Globe, Lock, EyeOff, Film } from 'lucide-react';
import { DiscoverPostModal } from '@/components/discovery/DiscoverPostModal';
import { AmanahButton, AmanahEmptyState } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

interface PlaylistItem {
  id: number;
  playlistId: number;
  videoId: number;
  order: number;
  addedAt: string;
  video: {
    id: number;
    title: string;
    description: string | null;
    thumbnail: string | null;
    originalFile: string;
    duration: number | null;
    createdAt: string;
    stats: {
      views: number;
      likes: number;
    } | null;
  };
}

interface Playlist {
  id: number;
  title: string;
  description: string | null;
  visibility: 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
  createdAt: string;
  videoCount: number;
  firstVideoId?: number | null;
  items?: PlaylistItem[];
}

export default function PlaylistsTabPage() {
  const t = useTranslations('settings');
  const router = useRouter();
  const searchParams = useSearchParams();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<number | null>(null);
  const [activePlaylist, setActivePlaylist] = useState<Playlist | null>(null);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // 1. Fetch user playlists
  const fetchPlaylists = useCallback(async () => {
    setIsLoadingPlaylists(true);
    try {
      const res = await fetch('/api/playlists');
      if (res.ok) {
        const data = await res.json();
        const list = data.playlists || [];
        setPlaylists(list);
        if (list.length > 0) {
          setSelectedPlaylistId(list[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to fetch playlists:', e);
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, []);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  // 2. Fetch selected playlist items & details
  const fetchPlaylistDetails = useCallback(async (id: number) => {
    setIsLoadingDetails(true);
    try {
      const res = await fetch(`/api/playlists/${id}`);
      if (res.ok) {
        const data = await res.json();
        setActivePlaylist(data.playlist || null);
      }
    } catch (e) {
      console.error('Failed to fetch playlist details:', e);
    } finally {
      setIsLoadingDetails(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPlaylistId) {
      fetchPlaylistDetails(selectedPlaylistId);
    }
  }, [selectedPlaylistId, fetchPlaylistDetails]);

  // Remove video from playlist
  const handleRemoveVideo = async (playlistId: number, videoId: number) => {
    try {
      const res = await fetch(`/api/playlists/${playlistId}/videos?videoId=${videoId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchPlaylistDetails(playlistId);
        setPlaylists((prev) =>
          prev.map((p) => (p.id === playlistId ? { ...p, videoCount: Math.max(0, p.videoCount - 1) } : p)),
        );
      }
    } catch (e) {
      console.error('Failed to remove video from playlist:', e);
    }
  };

  // Play video inside DiscoverPostModal on current page
  const handlePlayVideo = (videoId: number) => {
    const params = new URLSearchParams(searchParams ? Array.from(searchParams.entries()) : []);
    params.set('post', String(videoId));
    router.push(`/my-profile/playlists?${params.toString()}`, { scroll: false });
  };

  const getVisibilityIcon = (visibility: string) => {
    if (visibility === 'PUBLIC') return <Globe className="h-3.5 w-3.5 text-green-500" />;
    if (visibility === 'PRIVATE') return <Lock className="h-3.5 w-3.5 text-amber-500" />;
    return <EyeOff className="h-3.5 w-3.5 text-gray-500" />;
  };

  return (
    <div className="w-full space-y-8 py-2">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('playlistsTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('playlistsDescription')}</p>
      </div>

      {isLoadingPlaylists ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : playlists.length === 0 ? (
        <AmanahEmptyState
          icon={<ListVideo className="h-7 w-7 text-[var(--amanah-primary)]" />}
          title={t('noPlaylistsFound')}
          description={t('noPlaylistsDescription')}
        />
      ) : (
        <div className="space-y-6">
          {/* Playlist Selector bar */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-4 shadow-[var(--amanah-shadow-1)]">
            <div className="flex items-center gap-3">
              <label htmlFor="playlist-select" className="text-xs font-semibold uppercase tracking-wider text-[var(--amanah-text-muted)]">
                {t('selectPlaylist')}
              </label>
              <select
                id="playlist-select"
                value={selectedPlaylistId ?? ''}
                onChange={(e) => setSelectedPlaylistId(Number(e.target.value))}
                className="rounded-xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-4 py-2 text-sm font-semibold text-[var(--amanah-text)] outline-none focus:border-[var(--amanah-primary)] cursor-pointer min-w-[200px]"
              >
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.title} ({t('videosCount', { count: pl.videoCount || 0 })})
                  </option>
                ))}
              </select>
            </div>

            {activePlaylist && activePlaylist.items && activePlaylist.items.length > 0 && (
              <AmanahButton
                type="button"
                variant="primary"
                size="small"
                leadingIcon={<Play className="h-4 w-4 fill-current" />}
                onClick={() => handlePlayVideo(activePlaylist.items![0].video.id)}>
                {t('playAll')}
              </AmanahButton>
            )}
          </div>

          {/* Selected Playlist Content */}
          {isLoadingDetails ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="border-3 h-6 w-6 animate-spin rounded-full border-primary border-t-transparent" />
            </div>
          ) : activePlaylist ? (
            <div className="space-y-6">
              {/* Header card for selected playlist */}
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/60 bg-card p-6 shadow-sm md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-foreground">{activePlaylist.title}</h2>
                    <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium capitalize text-muted-foreground">
                      {getVisibilityIcon(activePlaylist.visibility)}
                      {activePlaylist.visibility.toLowerCase()}
                    </span>
                  </div>
                  {activePlaylist.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{activePlaylist.description}</p>
                  )}
                  <p className="mt-2 text-xs font-semibold text-primary">
                    {t('videosInPlaylist', { count: activePlaylist.items?.length || 0 })}
                  </p>
                </div>
              </div>

              {/* Video Items List */}
              {!activePlaylist.items || activePlaylist.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border/60 bg-card/50 p-8 text-center text-xs text-muted-foreground">
                  {t('noVideosInPlaylist')}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {activePlaylist.items.map((item) => {
                    const video = item.video;
                    const thumbUrl = video.thumbnail;
                    return (
                      <div
                        key={item.id}
                        className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card p-3 shadow-sm transition-all hover:border-primary/40 hover:shadow-md">
                        {/* Thumbnail Container */}
                        <div
                          onClick={() => handlePlayVideo(video.id)}
                          className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-xl bg-muted">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={video.title}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-slate-200 text-slate-400 dark:bg-slate-800">
                              <Film className="h-8 w-8" />
                            </div>
                          )}

                          {/* Play overlay button */}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white shadow-lg">
                              <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                            </div>
                          </div>
                        </div>

                        {/* Title & Metadata */}
                        <div className="mt-3 flex items-start justify-between gap-2 px-1">
                          <div className="min-w-0 flex-1">
                            <h3
                              onClick={() => handlePlayVideo(video.id)}
                              className="line-clamp-2 cursor-pointer text-sm font-semibold leading-tight text-foreground transition-colors group-hover:text-primary">
                              {video.title}
                            </h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {t('viewsCount', { count: video.stats?.views || 0 })}
                            </p>
                          </div>

                          <button
                            type="button"
                            title={t('removeFromPlaylist')}
                            onClick={() => handleRemoveVideo(activePlaylist.id, video.id)}
                            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-500">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Video Modal on current page */}
      <DiscoverPostModal />
    </div>
  );
}
