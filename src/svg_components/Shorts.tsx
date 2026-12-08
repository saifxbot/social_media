import * as React from 'react';
import { SVGProps } from 'react';

function SvgShorts(props: SVGProps<SVGSVGElement>) {
  const isPrimary = props.className?.includes('stroke-primary');
  const color = isPrimary ? 'rgb(var(--primary))' : 'rgb(var(--muted-foreground))';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      {...props}
      style={{
        ...props.style,
        color: color,
      }}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M17.77 10.32l-1.2-.5a2.48 2.48 0 00-3-1.09L10 9.93l.37-1.93a2.53 2.53 0 00-1.22-2.73 2.47 2.47 0 00-3.19.78l-1.9 3.17a2.52 2.52 0 00.92 3.46l1.2.5a2.51 2.51 0 003 1.09l3.57-1.53-.37 2a2.53 2.53 0 001.22 2.73c.42.25.89.37 1.36.37a2.49 2.49 0 001.89-1.15l1.9-3.17a2.53 2.53 0 00-.92-3.46zM10 13.78V10.22l3 1.78-3 1.78z"
        fill="currentColor"
      />
    </svg>
  );
}

export default SvgShorts;
