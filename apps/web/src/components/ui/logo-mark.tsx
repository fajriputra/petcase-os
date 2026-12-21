import type { SVGProps } from 'react';

export function LogoMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className} {...props}>
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <path d="M13 7.5h6V13h5.5v6H19v5.5h-6V19H7.5v-6H13z" fill="#F5F2EA" />
    </svg>
  );
}
