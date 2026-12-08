'use client';

import { TabButton } from '@/components/shared/layouts';
import { usePathname, useSelectedLayoutSegment } from 'next/navigation';

export default function Tabs({ isOwnProfile }: { isOwnProfile: boolean }) {
  const selectedSegment = useSelectedLayoutSegment();
  const parentLayoutSegment = `/${usePathname().split('/')[1]}`;

  const currentPath = selectedSegment === null ? parentLayoutSegment : `${parentLayoutSegment}/${selectedSegment}`;

  const profileTabs = [
    { title: 'Home', segment: parentLayoutSegment },
    { title: 'About', segment: `${parentLayoutSegment}/about` },
    { title: 'Subscriptions', segment: `${parentLayoutSegment}/subscriptions` },
    { title: 'Friends', segment: `${parentLayoutSegment}/friends` },
  ];

  const tabs = profileTabs;

  return (
    <div className="mt-4 inline-flex flex-row gap-6 overflow-x-auto border-b-[1px] border-muted">
      {tabs.map(({ title, segment }) => (
        <TabButton key={segment} title={title} isActive={currentPath === segment} href={segment} />
      ))}
    </div>
  );
}
