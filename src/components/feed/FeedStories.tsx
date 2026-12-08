'use client';

import { cn } from '@/lib/cn';
import { ActionsPlus, Play } from '@/svg_components';
import { useState } from 'react';

// Mock stories data - in production this would come from an API
const mockStories = [
  { id: 'add', type: 'add', name: 'Add Story', image: null },
  {
    id: '1',
    type: 'story',
    name: 'Ahmad',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Ahmad',
    hasNew: true,
    isVideo: false,
  },
  {
    id: '2',
    type: 'story',
    name: 'Fatima',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Fatima',
    hasNew: true,
    isVideo: true,
  },
  {
    id: '3',
    type: 'story',
    name: 'Omar',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Omar',
    hasNew: true,
    isVideo: false,
  },
  {
    id: '4',
    type: 'story',
    name: 'Aisha',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aisha',
    hasNew: false,
    isVideo: false,
  },
  {
    id: '5',
    type: 'story',
    name: 'Yusuf',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Yusuf',
    hasNew: true,
    isVideo: true,
  },
  {
    id: '6',
    type: 'story',
    name: 'Khadija',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Khadija',
    hasNew: false,
    isVideo: false,
  },
];

export function FeedStories() {
  const [hoveredStory, setHoveredStory] = useState<string | null>(null);

  return (
    <div className="relative">
      {/* Stories Container */}
      <div className="scrollbar-hide flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
        {mockStories.map((story) => (
          <div
            key={story.id}
            className="flex snap-start flex-col items-center gap-1.5"
            onMouseEnter={() => setHoveredStory(story.id)}
            onMouseLeave={() => setHoveredStory(null)}>
            {story.type === 'add' ? (
              /* Add Story Button */
              <button className="group relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-primary/50 bg-gradient-to-br from-primary/20 to-emerald-500/20 transition-all hover:scale-105 hover:border-primary sm:h-20 sm:w-20">
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary to-emerald-500 opacity-0 transition-opacity group-hover:opacity-20" />
                <ActionsPlus className="h-6 w-6 text-primary sm:h-8 sm:w-8" />
              </button>
            ) : (
              /* Story Avatar */
              <button className="group relative">
                {/* Gradient Ring for new stories */}
                <div
                  className={cn(
                    'absolute inset-0 rounded-full p-0.5',
                    story.hasNew ? 'bg-gradient-to-br from-primary via-emerald-500 to-teal-400' : 'bg-border',
                  )}>
                  <div className="h-full w-full rounded-full bg-background p-0.5">
                    <div className="h-full w-full overflow-hidden rounded-full">
                      {/* Invisible placeholder to maintain size */}
                    </div>
                  </div>
                </div>

                {/* Avatar Image */}
                <div className="relative h-16 w-16 rounded-full p-1 sm:h-20 sm:w-20">
                  <div
                    className={cn(
                      'h-full w-full overflow-hidden rounded-full ring-2 ring-background transition-transform',
                      hoveredStory === story.id && 'scale-95',
                    )}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={story.image!} alt={story.name} className="h-full w-full object-cover" />
                  </div>
                </div>

                {/* Video indicator */}
                {story.isVideo && (
                  <div className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary">
                    <Play className="h-3 w-3 fill-white text-white" />
                  </div>
                )}

                {/* Hover overlay */}
                <div
                  className={cn(
                    'absolute inset-1 flex items-center justify-center rounded-full bg-black/20 opacity-0 transition-opacity',
                    hoveredStory === story.id && 'opacity-100',
                  )}>
                  <Play className="h-6 w-6 text-white" />
                </div>
              </button>
            )}

            {/* Name */}
            <span
              className={cn(
                'max-w-16 truncate text-center text-xs font-medium sm:max-w-20',
                story.type === 'add' ? 'text-primary' : 'text-muted-foreground',
              )}>
              {story.name}
            </span>
          </div>
        ))}
      </div>

      {/* Gradient fade on edges */}
      <div className="pointer-events-none absolute bottom-6 right-0 top-0 w-12 bg-gradient-to-l from-background to-transparent" />
    </div>
  );
}
