'use client';

import { useEffect, useRef, useState } from 'react';
import { GenericDialog } from '@/components/shared/modals';
import Button from '@/components/shared/ui/button';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { getAvatarFallback } from '@/lib/getAvatarFallback';
import { useToast } from '@/hooks/useToast';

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

interface CreateChannelDialogProps {
  setShown: (isOpen: boolean) => void;
  onSuccess?: () => void;
}

export function CreateChannelDialog({ setShown, onSuccess }: CreateChannelDialogProps) {
  const [user] = useSessionUserData();
  const { showToast } = useToast();

  const [channelName, setChannelName] = useState('');
  const [channelHandle, setChannelHandle] = useState('');
  const [about, setAbout] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [otherUrls, setOtherUrls] = useState('');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const initials = user?.name ? getAvatarFallback(user.name) : '';

  useEffect(() => {
    if (user?.name) setChannelName((prev) => (prev === '' ? user.name ?? '' : prev));
    if (user?.username) setChannelHandle((prev) => (prev === '' ? user.username ?? '' : prev));
  }, [user?.name, user?.username]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    };
  }, [avatarPreview, bannerPreview]);

  const handleClose = () => setShown(false);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
    e.target.value = '';
  };

  const handleBannerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
      setBannerFile(file);
      setBannerPreview(URL.createObjectURL(file));
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('name', channelName.trim());
      formData.append('handle', channelHandle.replace(/[^a-zA-Z0-9_]/g, ''));
      formData.append('category', category);
      if (about.trim()) formData.append('about', about.trim());
      if (facebookUrl.trim()) formData.append('facebookUrl', facebookUrl.trim());
      if (youtubeUrl.trim()) formData.append('youtubeUrl', youtubeUrl.trim());
      if (instagramUrl.trim()) formData.append('instagramUrl', instagramUrl.trim());
      if (tiktokUrl.trim()) formData.append('tiktokUrl', tiktokUrl.trim());
      if (otherUrls.trim()) formData.append('otherUrls', otherUrls.trim());
      if (avatarFile) formData.append('avatar', avatarFile);
      if (bannerFile) formData.append('banner', bannerFile);

      const response = await fetch('/api/channels/request', { method: 'POST', body: formData });
      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Failed to submit request');

      handleClose();
      onSuccess?.();
      showToast({
        type: 'success',
        title: 'Request Submitted',
        message: 'Your request is currently under review. Once approved, your channel will be activated automatically.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <GenericDialog title="Request a Channel" handleClose={handleClose}>
      <div className="max-h-[80vh] overflow-y-auto px-6 pb-6">
        <p className="mb-5 text-sm text-muted-foreground">
          Fill in the details below. Your request will be reviewed by our team and your channel will be activated upon
          approval.
        </p>

        {error && <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Banner */}
          <div>
            <label className="mb-1 block text-sm font-medium">Channel Banner</label>
            <div
              onClick={() => !isLoading && bannerInputRef.current?.click()}
              className="relative flex h-28 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted transition-colors hover:bg-accent">
              {bannerPreview ? (
                <img src={bannerPreview} alt="Banner preview" className="h-full w-full object-cover" />
              ) : (
                <span className="text-sm text-muted-foreground">Click to upload banner (1920x1080px)</span>
              )}
            </div>
            <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleBannerChange} className="hidden" />
          </div>

          {/* Profile picture */}
          <div className="flex flex-col items-center gap-3">
            <div
              onClick={() => !isLoading && avatarInputRef.current?.click()}
              className="relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-muted transition-colors hover:opacity-80">
              {avatarPreview ? (
                <img src={avatarPreview} alt="Channel avatar" className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl font-medium text-primary">{initials || '?'}</span>
              )}
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            <Button onPress={() => avatarInputRef.current?.click()} mode="primary" size="small" className="rounded-lg">
              Upload Profile Picture
            </Button>
          </div>

          {/* Channel name */}
          <div>
            <label htmlFor="channelName" className="mb-1 block text-sm font-medium">
              Channel Name <span className="text-red-500">*</span>
            </label>
            <input
              id="channelName"
              type="text"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Your channel name"
              required
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>

          {/* Handle */}
          <div>
            <label htmlFor="channelHandle" className="mb-1 block text-sm font-medium">
              Channel Handle <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-4 top-2.5 text-muted-foreground">@</span>
              <input
                id="channelHandle"
                type="text"
                value={channelHandle}
                onChange={(e) => setChannelHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                placeholder="channelhandle"
                required
                disabled={isLoading}
                className="w-full rounded-lg border border-border bg-background px-4 py-2.5 pl-8 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Letters, numbers, and underscores only</p>
          </div>

          {/* Category */}
          <div>
            <label htmlFor="channelCategory" className="mb-1 block text-sm font-medium">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              id="channelCategory"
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
          </div>

          {/* Description */}
          <div>
            <label htmlFor="about" className="mb-1 block text-sm font-medium">
              Description
            </label>
            <textarea
              id="about"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Tell viewers about your channel"
              rows={3}
              disabled={isLoading}
              className="w-full resize-none rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>

          {/* Social links */}
          <div>
            <p className="mb-2 text-sm font-medium">Social Links</p>
            <div className="space-y-3">
              {[
                {
                  label: 'Facebook',
                  value: facebookUrl,
                  setter: setFacebookUrl,
                  placeholder: 'https://facebook.com/...',
                },
                { label: 'YouTube', value: youtubeUrl, setter: setYoutubeUrl, placeholder: 'https://youtube.com/...' },
                {
                  label: 'Instagram',
                  value: instagramUrl,
                  setter: setInstagramUrl,
                  placeholder: 'https://instagram.com/...',
                },
                { label: 'TikTok', value: tiktokUrl, setter: setTiktokUrl, placeholder: 'https://tiktok.com/...' },
              ].map(({ label, value, setter, placeholder }) => (
                <div key={label} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
                  <input
                    type="url"
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={placeholder}
                    disabled={isLoading}
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                  />
                </div>
              ))}
              <div className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-xs text-muted-foreground">Others</span>
                <input
                  type="text"
                  value={otherUrls}
                  onChange={(e) => setOtherUrls(e.target.value)}
                  placeholder="Any other links"
                  disabled={isLoading}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <Button onPress={handleClose} mode="subtle" size="medium" className="rounded-lg">
              Cancel
            </Button>
            <button
              type="submit"
              disabled={isLoading}
              className="rounded-lg bg-primary px-6 py-2.5 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
              {isLoading ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </GenericDialog>
  );
}
