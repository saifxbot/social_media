import { PostActions } from '@/components/shared/dashboard';
import { PostActionSizes } from '@/components/shared/dashboard/PostActions';

export const ChannelPost = () => {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-left text-[20px] font-normal text-foreground">
        Studying the Deen is not a luxury it is a responsibility
      </h3>
      <p className="text-left text-sm font-normal text-foreground">
        It’s not something we turn to only in hard times, or when life slows down, or when it feels convenient. It’s a
        lifelong duty upon every believer because without knowledge, faith bec...
      </p>
      <PostActions size={PostActionSizes.SMALL} />

      <div className="text-left text-sm font-normal text-muted-foreground">| Nov 28, 2025 |</div>
    </div>
  );
};
