'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { AmanahWidescreenVideoCard } from '@/components/shared/amanah';
import { ApiVideo } from '../types';

interface VideosGridCardProps {
  video: ApiVideo;
}

export function VideosGridCard({ video }: VideosGridCardProps) {
  const router = useRouter();

  const title = video.title || 'Studying the Deen is not a luxury it is a responsibility';
  const thumbnail =
    video.thumbnail ||
    'https://images.unsplash.com/photo-1591604466107-ec97de577aff?q=80&w=600&auto=format&fit=crop';

  const formattedDate = video.createdAt
    ? format(new Date(video.createdAt), 'MMM dd, yyyy')
    : 'Nov 28, 2025';

  const handleClick = () => {
    router.push(`/videos/${video.id}`);
  };

  return (
    <AmanahWidescreenVideoCard
      thumbnail={thumbnail}
      title={title}
      date={formattedDate}
      onClick={handleClick}
      policy={video}
    />
  );
}
