import * as React from 'react';
import { SVGProps } from 'react';

function SvgPhotoUploadCircle(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" {...props}>
      <circle cx="24" cy="24" r="23" stroke="#4B9BD8" strokeWidth="2" />
      <path d="M24 16V32M16 24H32" stroke="#4B9BD8" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M24 16L18 22M24 16L30 22"
        stroke="#4B9BD8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export default SvgPhotoUploadCircle;
