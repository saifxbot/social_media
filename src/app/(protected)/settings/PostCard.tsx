'use client';

import React, { useState } from 'react';
import { Heart, MessageCircle, Image as ImageIcon, MoreHorizontal, Repeat2, Calendar, BookOpen } from 'lucide-react';

interface PostCardProps {
  username?: string;
  userAvatar?: string;
  content?: string;
  date?: string;
  likes?: number;
  comments?: number;
  hasImage?: boolean;
  isVerified?: boolean;
}

const PostCard: React.FC<PostCardProps> = ({
  content = 'It’s not something we turn to only in hard times, or when life slows down, or when it feels convenient. It’s a lifelong duty upon every believer because without knowledge, faith bec...',
  date = 'Nov 28, 2025',
  likes = 13,
  comments = 3,
  hasImage = true,
}) => {
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(likes);
  const [isBookmarked, setIsBookmarked] = useState(false);

  const handleLike = () => {
    setIsLiked(!isLiked);
    setLikeCount((prev) => (isLiked ? prev - 1 : prev + 1));
  };

  const contentPreview = content.length > 150 ? content.substring(0, 150) + '...' : content;

  return (
    <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-lg transition-shadow duration-300 hover:shadow-xl dark:border-gray-800 dark:bg-gray-900">
      <div className="p-4">
        {hasImage && (
          <div className="group relative mb-4 overflow-hidden rounded-xl">
            <img
              src="https://images.unsplash.com/photo-1585620385456-4759f9b5c7d9?w=800&auto=format&fit=crop"
              alt="Post attachment"
              className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/50 px-2 py-1 text-xs text-white backdrop-blur-sm">
              <ImageIcon className="h-3 w-3" />
              <span>View Image</span>
            </div>
          </div>
        )}
        {/* Main Content */}
        <div className="mb-4">
          <p className="leading-relaxed text-gray-800 dark:text-gray-200">
            <span className="font-medium text-blue-600 dark:text-blue-400">
              Studying the Deen is not a luxury it is a responsibility
            </span>
            <br />
            {contentPreview}
          </p>
        </div>

        {/* Interaction Stats */}
        <div className="mb-3 flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-4">
            <button onClick={handleLike} className="group flex items-center gap-1.5">
              <Heart
                className={`h-5 w-5 transition-all ${
                  isLiked
                    ? 'scale-110 fill-red-500 text-red-500'
                    : 'text-gray-400 group-hover:scale-110 group-hover:text-red-500'
                }`}
              />
              <span className={isLiked ? 'font-medium text-red-500' : ''}>{likeCount}</span>
            </button>

            <button className="group flex items-center gap-1.5">
              <MessageCircle className="h-5 w-5 text-gray-400 transition-colors group-hover:text-blue-500" />
              <span className="transition-colors group-hover:text-blue-500">{comments}</span>
            </button>

            <button className="group flex items-center gap-1.5">
              <Repeat2 className="h-5 w-5 text-gray-400 transition-colors group-hover:text-green-500" />
              <span className="transition-colors group-hover:text-green-500">{comments}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Card Footer */}
      <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <Calendar className="h-3 w-3" />
          <span>{date}</span>
        </div>
      </div>
    </div>
  );
};

export default PostCard;
