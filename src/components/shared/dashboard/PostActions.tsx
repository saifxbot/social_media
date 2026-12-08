import { cn } from '@/lib/cn';
import { Heart, MessageCircle, Eye } from 'lucide-react';

export enum PostActionSizes {
  SMALL = 'small',
  MEDIUM = 'medium',
  LARGE = 'large',
}

const sizeMap = {
  [PostActionSizes.SMALL]: {
    icon: 16,
    text: 14,
  },
  [PostActionSizes.MEDIUM]: {
    icon: 20,
    text: 16,
  },
  [PostActionSizes.LARGE]: {
    icon: 24,
    text: 18,
  },
};

interface PostActionsProps {
  size?: PostActionSizes;
  likes?: number;
  comments?: number;
  views?: number;
}

export const PostActions = ({ size = PostActionSizes.LARGE, likes = 0, comments = 0, views = 0 }: PostActionsProps) => {
  return (
    <div className="flex items-center gap-4 text-muted-foreground">
      <div className="flex items-center gap-1">
        <span
          className={cn('text-sm font-medium', {
            'text-xs': size === PostActionSizes.SMALL,
            'text-sm': size === PostActionSizes.MEDIUM,
            'text-base': size === PostActionSizes.LARGE,
          })}>
          {likes}
        </span>
        <Heart size={sizeMap[size].icon} className="text-red-500" />
      </div>
      <div className="flex items-center gap-1">
        <span
          className={cn('text-sm font-medium', {
            'text-xs': size === PostActionSizes.SMALL,
            'text-sm': size === PostActionSizes.MEDIUM,
            'text-base': size === PostActionSizes.LARGE,
          })}>
          {comments}
        </span>
        <MessageCircle size={sizeMap[size].icon} />
      </div>
      <div className="flex items-center gap-1">
        <span
          className={cn('text-sm font-medium', {
            'text-xs': size === PostActionSizes.SMALL,
            'text-sm': size === PostActionSizes.MEDIUM,
            'text-base': size === PostActionSizes.LARGE,
          })}>
          {views}
        </span>
        <Eye size={sizeMap[size].icon} className="text-muted-foreground" />
      </div>
    </div>
  );
};
