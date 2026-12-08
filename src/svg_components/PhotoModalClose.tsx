import * as React from 'react';
import { SVGProps } from 'react';

function SvgPhotoModalClose(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M6 6L18 18M6 18L18 6" stroke="#6B7280" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export default SvgPhotoModalClose;
