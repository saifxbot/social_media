'use client';

import { ImageIcon, Loader2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUpdateBusinessPagePhoto } from '@/hooks/useUpdateBusinessPagePhoto';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { AmanahImage, AmanahMenu, AmanahMenuItem } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPageLogoEditorProps = {
  pageId: string;
  pageName: string;
  logo: string | null;
  initials: string;
  isOwner: boolean;
  onUpdated: (url: string) => void;
};

export function BusinessPageLogoEditor({
  pageId,
  pageName,
  logo,
  initials,
  isOwner,
  onUpdated,
}: BusinessPageLogoEditorProps) {
  const t = useTranslations('pages');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { showVisualMediaModal } = useVisualMediaModal();
  const { inputRef, openFilePicker, handleFileChange, isUploading } = useUpdateBusinessPagePhoto({
    pageId,
    field: 'logo',
    onSuccess: onUpdated,
  });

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

  const openMenu = useCallback(() => {
    if (isUploading) return;
    setMenuOpen(true);
  }, [isUploading]);

  const viewLogo = useCallback(() => {
    if (!logo) return;
    setMenuOpen(false);
    showVisualMediaModal({
      visualMedia: [{ type: 'PHOTO', url: logo }],
      initialSlide: 0,
    });
  }, [logo, showVisualMediaModal]);

  const chooseLogo = useCallback(() => {
    setMenuOpen(false);
    openFilePicker();
  }, [openFilePicker]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      {logo ? (
        <AmanahImage
          src={logo}
          alt={pageName}
          variant="avatar"
          className="h-28 w-28 rounded-full border-4 border-background object-cover shadow-xl sm:h-36 sm:w-36"
        />
      ) : (
        <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-background bg-gradient-to-br from-primary to-primary/70 text-2xl font-bold text-white shadow-xl sm:h-36 sm:w-36">
          {initials}
        </div>
      )}

      {/* Non-owner: tap to view when a photo exists */}
      {!isOwner && logo && (
        <button
          type="button"
          aria-label={t('viewProfilePhoto')}
          onClick={viewLogo}
          className="absolute inset-0 rounded-full bg-black/0 hover:bg-black/20"
        />
      )}

      {isOwner && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            className="hidden"
            onChange={handleFileChange}
            disabled={isUploading}
          />
          <button
            type="button"
            aria-label={t('profilePhotoOptions')}
            aria-expanded={menuOpen}
            onClick={openMenu}
            disabled={isUploading}
            className="absolute inset-0 rounded-full bg-black/0 transition hover:bg-black/25 disabled:cursor-not-allowed">
            {isUploading && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
                <Loader2 className="h-8 w-8 animate-spin text-white" />
              </span>
            )}
          </button>

          {menuOpen && (
            <AmanahMenu fullWidth className="absolute left-0 top-full z-20 mt-2 min-w-[240px] sm:left-2">
              {logo && (
                <AmanahMenuItem
                  onClick={viewLogo}
                  icon={<UserRound className="h-4 w-4 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5">
                  {t('seeProfilePicture')}
                </AmanahMenuItem>
              )}
              <AmanahMenuItem
                onClick={chooseLogo}
                icon={<ImageIcon className="h-4 w-4 text-[var(--amanah-text-muted)]" />}
                className="!px-4 !py-2.5">
                {logo ? t('chooseProfilePicture') : t('uploadProfilePicture')}
              </AmanahMenuItem>
            </AmanahMenu>
          )}
        </>
      )}
    </div>
  );
}
