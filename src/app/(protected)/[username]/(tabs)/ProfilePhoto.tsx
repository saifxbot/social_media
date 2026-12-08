'use client';

import Button from '@/components/shared/ui/button';
import { FallbackProfilePhoto } from '@/components/shared/ui/profile';
import { useUpdateProfileAndCoverPhotoClient } from '@/features/profile';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { useSessionUserDataMutation } from '@/features/profile/hooks/useSessionUserDataMutation';
import { AvatarPickerDialog } from '@/components/profile/AvatarPickerDialog';
import { Camera } from '@/svg_components';
import { useCallback, useState } from 'react';

export default function ProfilePhoto({
  isOwnProfile,
  name,
  photoUrl,
}: {
  isOwnProfile: boolean;
  name: string;
  photoUrl: string | null;
}) {
  const { inputFileRef, handleChange, isPending } = useUpdateProfileAndCoverPhotoClient('profile');
  const { setPresetAvatarMutation } = useSessionUserDataMutation();
  const { showVisualMediaModal } = useVisualMediaModal();
  const [showPicker, setShowPicker] = useState(false);

  const showProfilePhotoModal = useCallback(() => {
    showVisualMediaModal({
      visualMedia: [
        {
          type: 'PHOTO',
          url: photoUrl as string,
        },
      ],
      initialSlide: 0,
    });
  }, [photoUrl, showVisualMediaModal]);

  const handlePresetSelect = useCallback(
    (url: string) => {
      setPresetAvatarMutation.mutate({ presetUrl: url });
    },
    [setPresetAvatarMutation],
  );

  return (
    <div className="absolute bottom-[-88px] h-44 w-44 border-white bg-cover">
      {photoUrl && (
        <img src={photoUrl} alt="Profile" className="absolute h-full w-full rounded-full border-4 object-cover" />
      )}
      {photoUrl ? (
        <button
          type="button"
          aria-label="Open profile photo"
          onClick={showProfilePhotoModal}
          className="absolute h-full w-full cursor-pointer rounded-full bg-black/30 opacity-0 active:opacity-100"
        />
      ) : (
        <FallbackProfilePhoto name={name} className="text-6xl" />
      )}
      {isOwnProfile && (
        <>
          <input
            type="file"
            name="file"
            ref={inputFileRef}
            onChange={handleChange}
            className="hidden"
            accept="image/png, image/jpg, image/jpeg"
            disabled={isPending}
          />
          <div className="absolute bottom-0 right-0">
            <Button
              Icon={Camera}
              onPress={() => setShowPicker(true)}
              size="small"
              loading={isPending || setPresetAvatarMutation.isPending}
            />
          </div>
          {showPicker && (
            <AvatarPickerDialog
              onClose={() => setShowPicker(false)}
              onPresetSelect={handlePresetSelect}
              onFileChange={(e) => {
                handleChange(e);
                setShowPicker(false);
              }}
              isPending={isPending || setPresetAvatarMutation.isPending}
            />
          )}
        </>
      )}
    </div>
  );
}
