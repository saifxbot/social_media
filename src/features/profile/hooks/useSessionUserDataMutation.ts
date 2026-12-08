import { UserAboutSchema } from '@/lib/validations/userAbout';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { GetUser } from '@/types/definitions';
import { useToast } from '@/hooks/useToast';

/**
 * This hook is only used by the profile's profile/cover photo
 * and the profile's About page.
 */
export function useSessionUserDataMutation() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const { showToast } = useToast();

  const updateSessionUserDataMutation = useMutation({
    mutationFn: async ({ data }: { data: UserAboutSchema }) => {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...data }),
      });

      const response = await res.json();
      if (!res.ok) throw new Error(JSON.stringify(response));

      return response as GetUser;
    },
    onSuccess: (updatedField) => {
      qc.setQueryData<GetUser>(['users', userId], (oldUserData) => {
        if (!oldUserData) return oldUserData;
        return {
          ...oldUserData,
          ...updatedField,
        };
      });
      showToast({
        type: 'success',
        title: 'Success',
        message: 'Your profile information has been updated.',
      });
    },
    // Without this a rejected save (validation, moderation, conflict) looked like nothing happened.
    onError: (error) => {
      let reason: string | undefined;
      try {
        const body = JSON.parse(error.message) as { errorMessage?: string; message?: string };
        reason = body.errorMessage || body.message;
      } catch {
        // Not a JSON error body (e.g. network failure); fall back to the generic message.
      }
      showToast({
        type: 'error',
        title: 'Profile not saved',
        message: reason || 'Something went wrong while saving your profile. Please try again.',
      });
    },
  });

  const updateSessionUserPhotosMutation = useMutation({
    mutationFn: async ({ toUpdate, formData }: { toUpdate: 'profile' | 'cover'; formData: FormData }) => {
      const res = await fetch(`/api/users/${userId}/${toUpdate === 'profile' ? 'profile-photo' : 'cover-photo'}`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`Error updating ${toUpdate} photo.`);
      }

      const { uploadedTo } = (await res.json()) as { uploadedTo: string };
      return {
        type: `${toUpdate}Photo`,
        uploadedTo,
      };
    },
    onSuccess: ({ type, uploadedTo }) => {
      qc.setQueryData<GetUser>(['users', userId], (oldUserData) => {
        if (!oldUserData) return oldUserData;
        return {
          ...oldUserData,
          [type]: uploadedTo,
        };
      });
    },
  });

  const setPresetAvatarMutation = useMutation({
    mutationFn: async ({ presetUrl }: { presetUrl: string }) => {
      const res = await fetch(`/api/users/${userId}/profile-photo`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetUrl }),
      });
      if (!res.ok) throw new Error('Error setting preset avatar.');
      const { uploadedTo } = (await res.json()) as { uploadedTo: string };
      return uploadedTo;
    },
    onSuccess: (uploadedTo) => {
      qc.setQueryData<GetUser>(['users', userId], (oldUserData) => {
        if (!oldUserData) return oldUserData;
        return { ...oldUserData, profilePhoto: uploadedTo };
      });
    },
  });

  const removeCoverPhotoMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/users/${userId}/cover-photo`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error removing cover photo.');
    },
    onSuccess: () => {
      qc.setQueryData<GetUser>(['users', userId], (oldUserData) => {
        if (!oldUserData) return oldUserData;
        return { ...oldUserData, coverPhoto: null };
      });
    },
    onError: () => {
      showToast({
        type: 'error',
        title: 'Error',
        message: 'Could not remove your cover photo. Please try again.',
      });
    },
  });

  return {
    updateSessionUserDataMutation,
    updateSessionUserPhotosMutation,
    setPresetAvatarMutation,
    removeCoverPhotoMutation,
  };
}
