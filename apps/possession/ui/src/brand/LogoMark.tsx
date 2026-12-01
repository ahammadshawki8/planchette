import { useId, type JSX, type SVGProps } from 'react';

interface LogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

/** The planchette: a rounded ember triangle with a viewing hole. */
export function LogoMark({ size = 28, ...props }: LogoMarkProps): JSX.Element {
  // React ids contain characters that url(#...) references do not accept.
  const gradientId = `logo-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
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
          id={gradientId}
          x1="80"
          y1="14"
          x2="20"
          y2="90"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffb04a" />
          <stop offset="100%" stopColor="#fe5f0a" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        d="M 58.85 24.86 L 84.31 73.35 A 10 10 0 0 1 75.46 88.00 L 24.54 88.00 A 10 10 0 0 1 15.69 73.35 L 41.15 24.86 A 10 10 0 0 1 58.85 24.86 Z M 50 49 A 11.5 11.5 0 1 1 50 72 A 11.5 11.5 0 1 1 50 49 Z"
        fill={`url(#${gradientId})`}
      />
    </svg>
  );
}
