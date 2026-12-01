import type { JSX, SVGProps } from 'react';

interface LogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

export function LogoMark({ size = 28, ...props }: LogoMarkProps): JSX.Element {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient
          id="ember-gradient"
          x1="92"
          y1="8"
          x2="8"
          y2="88"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffa23a" />
          <stop offset="100%" stopColor="#fe690e" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        d="M 50 8 C 50 8 50 8 50 8 L 92 88 C 92 88 92 88 92 88 L 8 88 C 8 88 8 88 8 88 L 50 8 Z M 50 48 A 12 12 0 1 1 50 72 A 12 12 0 1 1 50 48 Z"
        fill="url(#ember-gradient)"
      />
    </svg>
  );
}
