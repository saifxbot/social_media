'use client';

import { useState } from 'react';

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

const COUNTRY_CODES = [
  { value: '+92', label: 'PK (+92)' },
  { value: '+1', label: 'US (+1)' },
  { value: '+44', label: 'UK (+44)' },
  { value: '+966', label: 'SA (+966)' },
  { value: '+971', label: 'AE (+971)' },
  { value: '+91', label: 'IN (+91)' },
  { value: '+880', label: 'BD (+880)' },
  { value: '+60', label: 'MY (+60)' },
  { value: '+62', label: 'ID (+62)' },
  { value: '+20', label: 'EG (+20)' },
  { value: '+90', label: 'TR (+90)' },
] as const;

interface CreateChannelFormProps {
  onSuccess?: () => void;
  onCancelClick?: () => void;
}

export function CreateChannelForm({ onSuccess, onCancelClick }: CreateChannelFormProps) {
  const [channelName, setChannelName] = useState('');
  const [channelHandle, setChannelHandle] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+92');
  const [phoneBody, setPhoneBody] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [otherUrls, setOtherUrls] = useState('');
  const [channelBio, setChannelBio] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('name', channelName);
      formData.append('handle', channelHandle);
      formData.append('email', email);
      formData.append('phone', `${countryCode}${phoneBody}`);
      if (facebookUrl.trim()) formData.append('facebookUrl', facebookUrl.trim());
      if (youtubeUrl.trim()) formData.append('youtubeUrl', youtubeUrl.trim());
      if (instagramUrl.trim()) formData.append('instagramUrl', instagramUrl.trim());
      if (tiktokUrl.trim()) formData.append('tiktokUrl', tiktokUrl.trim());
      if (otherUrls.trim()) formData.append('otherUrls', otherUrls.trim());
      if (channelBio) formData.append('about', channelBio);
      formData.append('category', category);
      if (avatarFile) formData.append('avatar', avatarFile);
      if (bannerFile) formData.append('banner', bannerFile);

      const response = await fetch('/api/channels/create', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create channel');
      }

      // Success - call the callback to refresh the page
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create channel');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}

      <div>
        <label htmlFor="channelName" className="mb-1 block text-sm font-medium">
          Channel Name *
        </label>
        <input
          id="channelName"
          type="text"
          value={channelName}
          onChange={(e) => setChannelName(e.target.value)}
          placeholder="Enter your channel name"
          required
          disabled={isLoading}
          className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
        />
      </div>

      <div>
        <label htmlFor="channelHandle" className="mb-1 block text-sm font-medium">
          Handle *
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
        <p className="mt-1 text-xs text-muted-foreground">
          Your unique channel identifier (letters, numbers, and underscores only)
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">
            Email *
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your.email@example.com"
            required
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
        </div>

        <div>
          <label htmlFor="phone" className="mb-1 block text-sm font-medium">
            Phone Number *
          </label>
          <div className="flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              disabled={isLoading}
              className="w-28 shrink-0 rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50">
              {COUNTRY_CODES.map((code) => (
                <option key={code.value} value={code.value}>
                  {code.label}
                </option>
              ))}
            </select>
            <input
              id="phone"
              type="tel"
              value={phoneBody}
              onChange={(e) => setPhoneBody(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="3001234567"
              required
              disabled={isLoading}
              className="w-full flex-1 rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="channelBio" className="mb-1 block text-sm font-medium">
          Bio (Optional)
        </label>
        <textarea
          id="channelBio"
          value={channelBio}
          onChange={(e) => setChannelBio(e.target.value)}
          placeholder="Tell viewers about your channel"
          rows={3}
          disabled={isLoading}
          className="w-full rounded-lg border border-border bg-background px-4 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
        />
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

      <div className="space-y-4 rounded-xl border border-border/80 bg-background/20 p-5">
        <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground/90">
          Social Links (Optional)
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="facebookUrl" className="mb-1 block text-xs font-medium text-muted-foreground">
              Facebook URL
            </label>
            <input
              id="facebookUrl"
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/yourchannel"
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>
          <div>
            <label htmlFor="youtubeUrl" className="mb-1 block text-xs font-medium text-muted-foreground">
              YouTube URL
            </label>
            <input
              id="youtubeUrl"
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/@yourchannel"
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="instagramUrl" className="mb-1 block text-xs font-medium text-muted-foreground">
              Instagram URL
            </label>
            <input
              id="instagramUrl"
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://instagram.com/yourchannel"
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>
          <div>
            <label htmlFor="tiktokUrl" className="mb-1 block text-xs font-medium text-muted-foreground">
              TikTok URL
            </label>
            <input
              id="tiktokUrl"
              type="url"
              value={tiktokUrl}
              onChange={(e) => setTiktokUrl(e.target.value)}
              placeholder="https://tiktok.com/@yourchannel"
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label htmlFor="otherUrls" className="mb-1 block text-xs font-medium text-muted-foreground">
            Other Link
          </label>
          <input
            id="otherUrls"
            type="text"
            value={otherUrls}
            onChange={(e) => setOtherUrls(e.target.value)}
            placeholder="Any other website or link"
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Avatar (Optional)</label>
          <input
            id="avatar"
            type="file"
            accept="image/*"
            onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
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
            <span>{avatarFile ? avatarFile.name : 'Choose Avatar'}</span>
          </label>
          <p className="mt-1 text-xs text-muted-foreground">Recommended: 256x256px</p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Banner (Optional)</label>
          <input
            id="banner"
            type="file"
            accept="image/*"
            onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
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
            <span>{bannerFile ? bannerFile.name : 'Choose Banner'}</span>
          </label>
          <p className="mt-1 text-xs text-muted-foreground">Recommended: 1920x1080px</p>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isLoading}
          className="flex-1 rounded-lg bg-primary px-6 py-2.5 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
          {isLoading ? 'Creating...' : 'Create Channel'}
        </button>
        <button
          type="button"
          onClick={onCancelClick}
          disabled={isLoading}
          className="rounded-lg border border-border px-6 py-2.5 font-medium transition-colors hover:bg-accent disabled:opacity-50">
          Cancel
        </button>
      </div>
    </form>
  );
}
