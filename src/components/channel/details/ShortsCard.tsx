import { PostActions } from '@/components/shared/dashboard';
import { PostActionSizes } from '@/components/shared/dashboard/PostActions';

export const ShortsCard = () => {
  return (
    <div className="flex max-w-[190px] flex-col gap-3">
      <img
        className="h-[306px] w-[190px] rounded-2xl"
        src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-EbzQEJbV5ULqUfIfdy7BUgWb6zHaKe.png"
        alt=""
      />

      <h3 className="text-left text-[20px] font-normal text-foreground">
        Studying the Deen is not a luxury it is a responsibility
      </h3>

      <PostActions size={PostActionSizes.SMALL} />
    </div>
  );
};
