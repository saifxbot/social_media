'use client';

import dynamic from 'next/dynamic';

// This modal includes the video player, comments, and several dialogs. Keeping it in a
// separate client chunk prevents those features from increasing the initial Feed bundle.
const DiscoverPostModal = dynamic(
  () => import('@/components/discovery/DiscoverPostModal').then((module) => module.DiscoverPostModal),
  { ssr: false },
);

export function FeedPostModal() {
  return <DiscoverPostModal />;
}
