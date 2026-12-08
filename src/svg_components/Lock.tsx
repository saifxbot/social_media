import * as React from 'react';
import { SVGProps } from 'react';

function SvgLock(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" fill="none" viewBox="0 0 24 24" {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm3.71 9.71L11 14.41l-1.71-1.71a1.003 1.003 0 00-1.42 1.42l2.41 2.41c.39.39 1.02.39 1.41 0l4.41-4.41a1.003 1.003 0 00-1.4-1.41z"
      />
    </svg>
  );
}
export default SvgLock;
