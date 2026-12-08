import * as React from 'react';
import { SVGProps } from 'react';

function SvgRotateCcw(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" fill="none" viewBox="0 0 24 24" {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M1 4v6h6M23 20v-6h-6"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M20.326 9a9 9 0 0 0-15.348-3.852M3.674 15a9 9 0 0 0 15.348 3.852"
      />
    </svg>
  );
}
export default SvgRotateCcw;
