import { cn } from '@/lib/cn';

export const DashboardLayout = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return (
    <div className={cn('relative mt-3 overflow-hidden rounded-xl', className)}>
      <svg
        className="absolute left-0 top-0 -z-10"
        width="853"
        height="853"
        viewBox="0 0 853 853"
        fill="none"
        xmlns="http://www.w3.org/2000/svg">
        <circle r="853" fill="url(#paint0_radial_355_6313)" />
        <defs>
          <radialGradient
            id="paint0_radial_355_6313"
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="rotate(90) scale(894)">
            <stop stop-color="#5FA0FA" stop-opacity="0.3" />
            <stop offset="1" stop-color="white" stop-opacity="0" />
          </radialGradient>
        </defs>
      </svg>

      <svg
        className="absolute right-0 top-0 -z-10"
        width="912"
        height="912"
        viewBox="0 0 912 912"
        fill="none"
        xmlns="http://www.w3.org/2000/svg">
        <circle cx="912" r="912" fill="url(#paint0_radial_355_6312)" />
        <defs>
          <radialGradient
            id="paint0_radial_355_6312"
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(912 -1.06823e-05) rotate(90) scale(955.836)">
            <stop stop-color="#C3A670" stop-opacity="0.2" />
            <stop offset="1" stop-color="white" stop-opacity="0" />
          </radialGradient>
        </defs>
      </svg>
      {children}
    </div>
  );
};
