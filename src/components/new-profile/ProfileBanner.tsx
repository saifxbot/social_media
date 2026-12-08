'use client';

import { useProfile } from '@/contexts/ProfileContext';
import { AmanahImage } from '@/components/shared/amanah';

export default function ProfileBanner() {
  const profile = useProfile();
  const bannerUrl = profile?.coverPhoto;

  return (
    <AmanahImage
      src={bannerUrl}
      alt="Profile banner"
      variant="cover"
      className="h-[160px] w-full rounded-2xl object-cover shadow-[0_0_20px_0_rgba(0,0,0,0.10)] sm:h-[204px]"
    />
  );
}
