'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Plus, Loader2 } from 'lucide-react';
import { AmanahSelect } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

interface AddToPlaylistDialogProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: number;
}

interface Playlist {
  id: number;
  channelId: number | null;
  title: string;
  description: string | null;
  visibility: 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
  videoCount: number;
  hasVideo: boolean;
}

export function AddToPlaylistDialog({ isOpen, onClose, videoId }: AddToPlaylistDialogProps) {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);

  const visibilityLabel = useCallback(
    (visibility: Playlist['visibility']) => {
      switch (visibility) {
        case 'PUBLIC':
          return t('visibilityPublic');
        case 'PRIVATE':
          return t('visibilityPrivate');
        case 'UNLISTED':
          return t('visibilityUnlisted');
      }
    },
    [t],
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  usePreventScroll({ isDisabled: !isOpen });

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE' | 'UNLISTED'>('PUBLIC');
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Local selection state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [initialSelectedIds, setInitialSelectedIds] = useState<number[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);

  // Fetch current user's playlists with status of this video
  const { data, isLoading } = useQuery<{ playlists: Playlist[] }>({
    queryKey: ['add-to-playlists', videoId],
    queryFn: async () => {
      const res = await fetch(`/api/playlists?videoId=${videoId}`);
      if (!res.ok) throw new Error('Failed to load playlists');
      return res.json();
    },
    enabled: isOpen,
  });

  const playlists = data?.playlists ?? [];

  // Initialize selection states once data is loaded
  useEffect(() => {
    if (isOpen && data?.playlists && !hasInitialized) {
      if (data.playlists.length === 0) {
        setShowCreateForm(true);
      } else {
        const activeIds = data.playlists.filter((pl) => pl.hasVideo).map((pl) => pl.id);
        setSelectedIds(activeIds);
        setInitialSelectedIds(activeIds);
      }
      setHasInitialized(true);
    }
  }, [data, isOpen, hasInitialized]);

  // Reset initialization when dialog is closed
  useEffect(() => {
    if (!isOpen) {
      setHasInitialized(false);
      setSelectedIds([]);
      setInitialSelectedIds([]);
      setShowCreateForm(false);
      setErrorMsg('');
    }
  }, [isOpen]);

  const handleCheckboxChange = useCallback((playlistId: number) => {
    setSelectedIds((prev) =>
      prev.includes(playlistId) ? prev.filter((id) => id !== playlistId) : [...prev, playlistId],
    );
  }, []);

  const onCheckboxChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const playlistId = parseInt(e.target.value, 10);
      handleCheckboxChange(playlistId);
    },
    [handleCheckboxChange],
  );

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    setErrorMsg('');

    const toAdd = selectedIds.filter((id) => !initialSelectedIds.includes(id));
    const toRemove = initialSelectedIds.filter((id) => !selectedIds.includes(id));

    try {
      // Perform all ADD requests
      const addPromises = toAdd.map(async (playlistId) => {
        const res = await fetch(`/api/playlists/${playlistId}/videos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId }),
        });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Failed to save to playlist');
        }
      });

      // Perform all REMOVE requests
      const removePromises = toRemove.map(async (playlistId) => {
        const res = await fetch(`/api/playlists/${playlistId}/videos?videoId=${videoId}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Failed to remove from playlist');
        }
      });

      await Promise.all([...addPromises, ...removePromises]);

      queryClient.invalidateQueries({ queryKey: ['my-playlists'] });
      queryClient.invalidateQueries({ queryKey: ['add-to-playlists', videoId] });
      onClose(); // Close the modal
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  }, [selectedIds, initialSelectedIds, videoId, queryClient, onClose]);

  const handleCreatePlaylist = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTitle.trim()) return;

      setIsCreating(true);
      setErrorMsg('');

      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: newTitle.trim(),
            description: newDescription.trim(),
            visibility: newVisibility,
          }),
        });

        const resData = await res.json();

        if (!res.ok) {
          throw new Error(resData.errorMessage || resData.error || 'Failed to create playlist');
        }

        // Automatically add video to the newly created playlist
        const newPlaylist = resData.playlist;
        const addRes = await fetch(`/api/playlists/${newPlaylist.id}/videos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId }),
        });

        if (!addRes.ok) {
          const addErr = await addRes.json();
          throw new Error(addErr.error || 'Failed to add video to new playlist');
        }

        setNewTitle('');
        setNewDescription('');
        setNewVisibility('PUBLIC');
        setShowCreateForm(false);

        queryClient.invalidateQueries({ queryKey: ['my-playlists'] });
        queryClient.invalidateQueries({ queryKey: ['add-to-playlists', videoId] });
        onClose(); // Close the modal
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to create playlist');
      } finally {
        setIsCreating(false);
      }
    },
    [newTitle, newDescription, newVisibility, videoId, queryClient, onClose],
  );

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClose();
    },
    [onClose],
  );

  const handleContainerClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  const handleContainerKeyDown = useCallback((e: React.KeyboardEvent) => {
    e.stopPropagation();
  }, []);

  const handleCloseClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClose();
    },
    [onClose],
  );

  const handleOpenCreateForm = useCallback(() => {
    setShowCreateForm(true);
  }, []);

  const handleCloseCreateForm = useCallback(() => {
    setShowCreateForm(false);
  }, []);

  const handleTitleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNewTitle(e.target.value);
  }, []);

  const handleDescriptionChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewDescription(e.target.value);
  }, []);

  const handleVisibilityChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setNewVisibility(e.target.value as 'PUBLIC' | 'PRIVATE' | 'UNLISTED');
  }, []);

  if (!isOpen || !mounted) return null;

  // Portal to <body>: callers like VideoCardMenu render inside cards with a hover transform, which
  // turns `position: fixed` into card-relative positioning and clips the dialog inside the card.
  return createPortal(
    <div
      className="pointer-events-auto fixed inset-0 z-[200] flex items-center justify-center p-4"
      data-react-aria-top-layer=""
      onPointerDown={handleContainerClick}>
      {/* Backdrop */}
      <button
        type="button"
        className="absolute inset-0 h-full w-full cursor-default bg-black/50 backdrop-blur-sm focus:outline-none"
        onClick={handleBackdropClick}
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* Dialog container */}
      <div
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="relative z-10 max-h-[90vh] w-full max-w-sm cursor-default overflow-y-auto rounded-2xl border border-border/80 bg-card shadow-2xl transition-all duration-200"
        onClick={handleContainerClick}
        onKeyDown={handleContainerKeyDown}>
        <div className="flex items-center justify-between border-b border-border/50 p-4">
          <h3 className="text-base font-semibold text-foreground">{t('saveTo')}</h3>
          <button
            type="button"
            onClick={handleCloseClick}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-all hover:bg-accent/80 active:scale-95"
            aria-label={t('closeDialog')}>
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        {/* Playlists List */}
        <div className="max-h-60 space-y-3 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : playlists.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('noPlaylistsYet')}</p>
          ) : (
            <>
              <div className="space-y-3">
                {playlists.map((playlist) => (
                  <label
                    key={playlist.id}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent/40">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        value={playlist.id}
                        checked={selectedIds.includes(playlist.id)}
                        disabled={isSaving}
                        onChange={onCheckboxChange}
                        className="h-4.5 w-4.5 rounded border-border text-primary focus:ring-primary/30"
                      />
                      <span className="text-sm font-medium text-foreground">{playlist.title}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{visibilityLabel(playlist.visibility)}</span>
                  </label>
                ))}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex w-full items-center justify-center gap-1 rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/95 disabled:opacity-50">
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : t('save')}
                </button>
              </div>
            </>
          )}
        </div>

        {errorMsg && (
          <div className="border-y border-red-500/20 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-500">
            {errorMsg}
          </div>
        )}

        {/* Collapsible Create Playlist Form */}
        <div className="border-t border-border/50 p-4">
          {!showCreateForm ? (
            <button
              type="button"
              onClick={handleOpenCreateForm}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2 text-sm font-semibold text-muted-foreground transition-all duration-200 hover:border-primary/50 hover:text-primary">
              <Plus className="h-4 w-4" />
              {t('createNewPlaylist')}
            </button>
          ) : (
            <form onSubmit={handleCreatePlaylist} className="space-y-3">
              <div>
                <label
                  htmlFor="dialog-playlist-name"
                  className="mb-1 block text-xs font-semibold text-muted-foreground">
                  {tCommon('name')}
                </label>
                <input
                  id="dialog-playlist-name"
                  type="text"
                  placeholder={t('playlistTitlePlaceholder')}
                  value={newTitle}
                  onChange={handleTitleChange}
                  maxLength={50}
                  required
                  disabled={isCreating}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="dialog-playlist-desc"
                  className="mb-1 block text-xs font-semibold text-muted-foreground">
                  {t('descriptionOptional')}
                </label>
                <textarea
                  id="dialog-playlist-desc"
                  placeholder={t('playlistDescriptionPlaceholder')}
                  value={newDescription}
                  onChange={handleDescriptionChange}
                  maxLength={200}
                  disabled={isCreating}
                  className="h-16 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="dialog-playlist-privacy"
                  className="mb-1 block text-xs font-semibold text-muted-foreground">
                  {t('privacy')}
                </label>
                <AmanahSelect
                  id="dialog-playlist-privacy"
                  value={newVisibility}
                  onChange={handleVisibilityChange}
                  disabled={isCreating}
                  className="min-h-0 rounded-lg py-2 ps-3">
                  <option value="PUBLIC">{t('visibilityPublic')}</option>
                  <option value="PRIVATE">{t('visibilityPrivate')}</option>
                  <option value="UNLISTED">{t('visibilityUnlisted')}</option>
                </AmanahSelect>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isCreating || !newTitle.trim()}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/95 disabled:opacity-50">
                  {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : tCommon('create')}
                </button>
                <button
                  type="button"
                  onClick={handleCloseCreateForm}
                  disabled={isCreating}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">
                  {t('cancel')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
