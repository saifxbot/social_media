import { Zap } from 'lucide-react';
import { Carousel, CarouselContent, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { AmanahIcon, AmanahTypography } from '@/components/shared/amanah';

export const CarouselWithHeading = ({ heading, children }: { heading: string; children: React.ReactNode }) => {
  return (
    <div className="space-y-3">
      <AmanahTypography as="h2" variant="heading" className="flex items-center gap-2 text-base font-semibold text-[var(--amanah-text)]">
        <AmanahIcon size={18} className="text-[var(--amanah-primary)]">
          <Zap className="fill-current text-[var(--amanah-primary)]" />
        </AmanahIcon>
        {heading}
      </AmanahTypography>

      <Carousel
        opts={{
          align: 'start',
        }}
        className="group relative w-full min-w-0">
        <CarouselContent className="-ml-4 pb-2">{children}</CarouselContent>
        <CarouselPrevious className="hover-carousel-btn absolute left-2 top-[40%] z-10 h-10 w-10 -translate-y-1/2" />
        <CarouselNext className="hover-carousel-btn absolute right-2 top-[40%] z-10 h-10 w-10 -translate-y-1/2" />
      </Carousel>
    </div>
  );
};
