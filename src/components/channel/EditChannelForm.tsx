'use client';

import { useRef, useState } from 'react';
import { getChannelImageUrl } from './utils';
import { ensureApiSuccess } from '@/lib/client/apiError';
import { useApiErrorHandler } from '@/hooks/useApiErrorHandler';
import { useDialogs } from '@/hooks/useDialogs';
import { cn } from '@/lib/cn';

const MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024;

const CATEGORIES = [
  { value: 'GAMING', label: 'Gaming', icon: '🎮' },
  { value: 'MUSIC', label: 'Music', icon: '🎵' },
  { value: 'EDUCATION', label: 'Education', icon: '📚' },
  { value: 'ENTERTAINMENT', label: 'Entertainment', icon: '🎬' },
  { value: 'TECH', label: 'Tech', icon: '💻' },
  { value: 'SPORTS', label: 'Sports', icon: '⚽' },
  { value: 'LIFESTYLE', label: 'Lifestyle', icon: '✨' },
  { value: 'NEWS', label: 'News', icon: '📰' },
  { value: 'BUSINESS', label: 'Business', icon: '💼' },
  { value: 'SCIENCE', label: 'Science', icon: '🔬' },
  { value: 'COOKING', label: 'Cooking', icon: '🍳' },
  { value: 'TRAVEL', label: 'Travel', icon: '✈️' },
  { value: 'FITNESS', label: 'Fitness', icon: '💪' },
  { value: 'FASHION', label: 'Fashion', icon: '👗' },
  { value: 'ART', label: 'Art', icon: '🎨' },
  { value: 'COMEDY', label: 'Comedy', icon: '😂' },
  { value: 'PETS', label: 'Pets', icon: '🐾' },
  { value: 'OTHER', label: 'Other', icon: '📁' },
] as const;

interface EditChannelFormProps {
  channel: {
    id: number;
    name: string;
    about: string | null;
    category: string;
    avatar: string | null;
    banner: string | null;
  };
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function EditChannelForm({ channel, onSuccess, onCancel }: EditChannelFormProps) {
  const [channelName, setChannelName] = useState(channel.name);
  const [channelBio, setChannelBio] = useState(channel.about || '');
  const [category, setCategory] = useState(channel.category);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; bio?: string; avatar?: string; banner?: string }>({});
  const saveInFlight = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const handleApiError = useApiErrorHandler();
  const { confirm } = useDialogs();

  const hasUnsavedChanges =
    channelName !== channel.name ||
    channelBio !== (channel.about || '') ||
    category !== channel.category ||
    avatarFile !== null ||
    bannerFile !== null;

  const validateImageFile = (file: File | null, label: string) => {
    if (!file) return undefined;
    if (!file.type.startsWith('image/')) return `${label} must be an image file.`;
    if (file.size > MAX_IMAGE_FILE_SIZE) return `${label} must be 5 MB or smaller.`;
    return undefined;
  };

  const handleImageChange = (field: 'avatar' | 'banner', file: File | null) => {
    const fieldError = validateImageFile(file, field === 'avatar' ? 'Avatar' : 'Banner');
    setFieldErrors((current) => ({ ...current, [field]: fieldError }));

    if (fieldError) return;
    if (field === 'avatar') setAvatarFile(file);
    else setBannerFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveInFlight.current || isLoading) return;

    const nameError = channelName.trim() ? undefined : 'Channel name cannot be empty.';
    const bioError = channelBio.length > 1000 ? 'Description cannot exceed 1,000 characters.' : undefined;
    const avatarError = validateImageFile(avatarFile, 'Avatar');
    const bannerError = validateImageFile(bannerFile, 'Banner');

    setFieldErrors({ name: nameError, bio: bioError, avatar: avatarError, banner: bannerError });

    if (nameError || bioError || avatarError || bannerError) {
      if (nameError) nameInputRef.current?.focus();
      return;
    }

    saveInFlight.current = true;
    setIsLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('channelId', channel.id.toString());
      formData.append('name', channelName.trim());
      if (channelBio) formData.append('about', channelBio);
      formData.append('category', category);
      if (avatarFile) formData.append('avatar', avatarFile);
      if (bannerFile) formData.append('banner', bannerFile);

      const response = await fetch('/api/channels/update', {
        method: 'PUT',
        body: formData,
      });

      await ensureApiSuccess(response, 'Failed to update channel.');

      // Success - call the callback to refresh
      onSuccess?.();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : 'Failed to update channel');
    } finally {
      saveInFlight.current = false;
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    if (isLoading || !onCancel) return;

    if (!hasUnsavedChanges) {
      onCancel();
      return;
    }

    confirm({
      title: 'Discard unsaved changes?',
      message: 'Your channel edits will be lost.',
      onConfirm: onCancel,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}

      <div>
        <label htmlFor="channelName" className="mb-1 block text-sm font-medium">
          Channel Name *
        </label>
        <input
          ref={nameInputRef}
          id="channelName"
          type="text"
          value={channelName}
          onChange={(e) => {
            setChannelName(e.target.value);
            setFieldErrors((current) => ({ ...current, name: undefined }));
          }}
          placeholder="Enter your channel name"
          required
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? 'channelName-error' : undefined}
          disabled={isLoading}
          className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
        />
        {fieldErrors.name && (
          <p id="channelName-error" className="mt-1 text-xs text-red-500">
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="channelBio" className="mb-1 block text-sm font-medium">
          Description (Optional)
        </label>
        <textarea
          id="channelBio"
          value={channelBio}
          onChange={(e) => {
            setChannelBio(e.target.value);
            setFieldErrors((current) => ({ ...current, bio: undefined }));
          }}
          placeholder="Tell viewers about your channel"
          rows={3}
          maxLength={1000}
          disabled={isLoading}
          className={cn(
            'w-full rounded-lg border bg-background px-4 py-2.5 focus:outline-none focus:ring-2 disabled:opacity-50',
            channelBio.length > 1000 || fieldErrors.bio
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
              : channelBio.length === 1000
                ? 'border-amber-500/80 focus:border-amber-500 focus:ring-amber-500/20'
                : 'border-border focus:border-primary focus:ring-primary/20',
          )}
        />
        <div className="mt-1 flex items-center justify-between text-xs">
          <div>
            {channelBio.length > 1000 || fieldErrors.bio ? (
              <p className="font-medium text-red-500">{fieldErrors.bio || 'Description cannot exceed 1,000 characters.'}</p>
            ) : channelBio.length === 1000 ? (
              <p className="font-medium text-amber-500">Maximum character limit reached (1,000 characters).</p>
            ) : null}
          </div>
          <p
            className={cn(
              'text-muted-foreground',
              channelBio.length > 1000 && 'font-semibold text-red-500',
              channelBio.length === 1000 && 'font-semibold text-amber-500',
              channelBio.length >= 900 && channelBio.length < 1000 && 'text-amber-600 dark:text-amber-400',
            )}>
            {channelBio.length}/1000
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="category" className="mb-1 block text-sm font-medium">
          Category *
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
          disabled={isLoading}
          className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50">
          {CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.icon} {cat.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">Choose the category that best describes your content</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Avatar (Optional)</label>
          {channel.avatar && !avatarFile && (
            <div className="mb-2">
              <img
                src={getChannelImageUrl(channel.avatar) || ''}
                alt="Current avatar"
                className="h-20 w-20 rounded-full object-cover"
              />
              <p className="mt-1 text-xs text-muted-foreground">Current avatar</p>
            </div>
          )}
          <input
            id="avatar"
            type="file"
            accept="image/*"
            onChange={(e) => handleImageChange('avatar', e.target.files?.[0] || null)}
            disabled={isLoading}
            className="hidden"
          />
          <label
            htmlFor="avatar"
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm transition-colors hover:bg-accent ${
              isLoading ? 'cursor-not-allowed opacity-50' : ''
            }`}>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>{avatarFile ? avatarFile.name : 'Change Avatar'}</span>
          </label>
          <p className="mt-1 text-xs text-muted-foreground">Recommended: 256x256px</p>
          {fieldErrors.avatar && <p className="mt-1 text-xs text-red-500">{fieldErrors.avatar}</p>}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Banner (Optional)</label>
          {channel.banner && !bannerFile && (
            <div className="mb-2">
              <img
                src={getChannelImageUrl(channel.banner) || ''}
                alt="Current banner"
                className="h-20 w-full rounded object-cover"
              />
              <p className="mt-1 text-xs text-muted-foreground">Current banner</p>
            </div>
          )}
          <input
            id="banner"
            type="file"
            accept="image/*"
            onChange={(e) => handleImageChange('banner', e.target.files?.[0] || null)}
            disabled={isLoading}
            className="hidden"
          />
          <label
            htmlFor="banner"
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm transition-colors hover:bg-accent ${
              isLoading ? 'cursor-not-allowed opacity-50' : ''
            }`}>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>{bannerFile ? bannerFile.name : 'Change Banner'}</span>
          </label>
          <p className="mt-1 text-xs text-muted-foreground">Recommended: 1920x1080px</p>
          {fieldErrors.banner && <p className="mt-1 text-xs text-red-500">{fieldErrors.banner}</p>}
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isLoading}
          className="flex-1 rounded-lg bg-primary px-6 py-2.5 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
          {isLoading ? 'Updating...' : 'Save Changes'}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={isLoading}
          className="rounded-lg border border-border px-6 py-2.5 font-medium transition-colors hover:bg-accent disabled:opacity-50">
          Cancel
        </button>
      </div>
    </form>
  );
}
