'use client';

import { UpNextVideoProps } from '../types';

export function UpNextVideo({
  title,
  thumbnail,
  channelName,
  views,
  uploadedAt,
  duration = '10:24',
  onClick,
}: UpNextVideoProps) {
  return (
    <div
      onClick={onClick}
      className="group flex cursor-pointer flex-col gap-2 rounded-lg p-2 transition-colors hover:bg-accent">
      <div className="relative">
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
          <img src={thumbnail} alt={title} className="h-full w-full object-cover" />
        </div>
        {duration && (
          <div className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
            {duration}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <h4 className="line-clamp-2 text-foreground">{title}</h4>
        <p className="text-sm text-muted-foreground">{channelName}</p>
        <p className="text-sm text-muted-foreground">
          {views} views · {uploadedAt}
        </p>
      </div>
    </div>
  );
}
