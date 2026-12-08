import { cn } from '@/lib/cn';

/** Stable hue (0-359) derived from the channel name, so each channel keeps its own color. */
function hueFor(name: string) {
  return Array.from(name).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
}

/**
 * Banner shown when a channel has no banner image: the full channel name, centered,
 * on a solid color derived from the name. Fills its (relative or absolute) parent.
 */
export function ChannelBannerFallback({
  name,
  className,
  textClassName,
}: {
  name: string;
  className?: string;
  textClassName?: string;
}) {
  const hue = hueFor(name);
  return (
    <div
      role="img"
      aria-label={name}
      style={{ backgroundColor: `hsl(${hue} 45% 28%)` }}
      className={cn('flex h-full w-full items-center justify-center px-4 text-center', className)}>
      <span className={cn('line-clamp-2 break-words text-xl font-bold text-white sm:text-2xl', textClassName)}>
        {name}
      </span>
    </div>
  );
}
