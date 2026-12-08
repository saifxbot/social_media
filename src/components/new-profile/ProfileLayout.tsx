'use client';

import { ProfileContextData, ProfileProvider } from '@/contexts/ProfileContext';
import BackgroundCircles from './BackgroundCircles';
import HelpButton from './HelpButton';
import ProfileBanner from './ProfileBanner';
import ProfileFooter from './ProfileFooter';
import ProfileInfo from './ProfileInfo';
import ProfilePageHeader from './ProfilePageHeader';
import ProfileTabs from './ProfileTabs';

interface ProfileLayoutProps {
  children: React.ReactNode;
  profile: ProfileContextData | null;
}

export default function ProfileLayout({ children, profile }: ProfileLayoutProps) {
  return (
    <ProfileProvider profile={profile}>
      <main className="relative flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Decorative background circles */}
        <BackgroundCircles />

        {/* Header */}
        <ProfilePageHeader />

        {/* Scrollable content */}
        <div className="relative z-10 flex-1 space-y-6 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6 lg:space-y-8 lg:px-10 lg:py-8">
          {/* Profile Banner */}
          <ProfileBanner />

          {/* Profile Info */}
          <ProfileInfo />

          {/* Tabs */}
          <ProfileTabs />

          {/* Tab Content */}
          {children}

          {/* Footer links */}
          <ProfileFooter />
        </div>

        {/* Floating help button */}
        <HelpButton />
      </main>
    </ProfileProvider>
  );
}
