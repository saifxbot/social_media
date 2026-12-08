'use client';

import React, { useEffect } from 'react';
import { Message, User } from '@/contexts/MessagingContext';
import { useMessaging } from '@/contexts/MessagingContext';
import { useSession } from 'next-auth/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';
import { isMessageVideoUrl, chatVideoPosterUrl } from '@/lib/messaging/mediaUrl';

interface MessageBubbleProps {
  message: Message;
  otherParticipant?: User;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isLastMessageOverall: boolean;
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

export function MessageBubble({
  message,
  otherParticipant,
  isFirstInGroup,
  isLastInGroup,
  isLastMessageOverall,
}: MessageBubbleProps) {
  const { data: session } = useSession();
  const { markAsRead } = useMessaging();
  const isOwn = message.sender.id === session?.user?.id;

  // Mark message as read when it comes into view
  useEffect(() => {
    if (!isOwn && !message.isRead) {
      const timer = setTimeout(() => {
        markAsRead(message.id);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [message.id, message.isRead, isOwn, markAsRead]);

  const displayName = otherParticipant?.name || otherParticipant?.username || 'User';
  const time = new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const content = message.content ?? '';

  const isImage =
    content.startsWith('data:image/') ||
    Boolean(content.match(/^https?:\/\/.*\.(png|jpg|jpeg|webp|gif)(\?.*)?$/i)) ||
    content.startsWith('[image:');

  const imageUrl = content.startsWith('[image:')
    ? content.replace(/^\[image:(.*)\]$/, '$1')
    : content;

  return (
    <div
      className={cn(
        'group flex items-end gap-2',
        isOwn ? 'justify-end' : 'justify-start',
        isFirstInGroup ? 'mt-3' : 'mt-0.5',
      )}>
      {!isOwn && (
        <div className="h-6 w-6 flex-shrink-0">
          {isLastInGroup && (
            <Avatar className="h-6 w-6 border border-gray-100 dark:border-gray-800">
              <AvatarImage src={otherParticipant?.image || ''} />
              <AvatarFallback className="border border-blue-100 bg-white text-[10px] font-semibold text-blue-600">
                {getInitials(displayName)}
              </AvatarFallback>
            </Avatar>
          )}
        </div>
      )}

      <div className={cn('flex max-w-[75%] sm:max-w-[65%] flex-col', isOwn ? 'items-end' : 'items-start')}>
        {/* Support message.imageUrl (image or video) and image data/urls in content */}
        {(message.imageUrl || isImage) &&
          (isMessageVideoUrl(message.imageUrl) ? (
            <div className={cn('mb-1 overflow-hidden rounded-2xl', (!message.content || isImage) && 'mb-0')}>
              <video
                src={message.imageUrl!}
                poster={chatVideoPosterUrl(message.imageUrl) ?? undefined}
                controls
                playsInline
                preload="metadata"
                className="max-h-64 max-w-full rounded-xl bg-black"
              />
            </div>
          ) : (
            <a
              href={message.imageUrl || imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn('mb-1 block overflow-hidden rounded-2xl', (!message.content || isImage) && 'mb-0')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={message.imageUrl || imageUrl}
                alt="Shared attachment"
                className="max-h-64 max-w-full rounded-xl object-cover hover:opacity-95 transition-opacity"
              />
            </a>
          ))}
        {message.content && !isImage && (
          <div
            title={time}
            className={cn(
              'break-words rounded-2xl px-3.5 py-2 text-sm',
              isOwn
                ? cn('bg-blue-500 text-white', !isFirstInGroup && 'rounded-tr-md', !isLastInGroup && 'rounded-br-md')
                : cn(
                    'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100',
                    !isFirstInGroup && 'rounded-tl-md',
                    !isLastInGroup && 'rounded-bl-md',
                  ),
            )}>
            {message.content}
          </div>
        )}

        {isLastInGroup && (
          <span className="mt-1 px-1 text-[11px] text-gray-400 opacity-0 transition-opacity group-hover:opacity-100">
            {time}
          </span>
        )}

        {isOwn && isLastMessageOverall && message.isRead && otherParticipant && (
          <div className="mt-1 flex justify-end px-1" title="Seen">
            <Avatar className="h-3.5 w-3.5 border border-gray-100 dark:border-gray-800">
              <AvatarImage src={otherParticipant.image || ''} />
              <AvatarFallback className="bg-gray-200 text-[6px] font-semibold text-gray-600">
                {getInitials(displayName)}
              </AvatarFallback>
            </Avatar>
          </div>
        )}
      </div>
    </div>
  );
}
