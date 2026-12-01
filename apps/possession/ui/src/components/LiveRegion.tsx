import type { JSX } from 'react';
// apps/possession/ui/src/components/LiveRegion.tsx

export interface LiveRegionProps {
  text: string;
}

export function LiveRegion({ text }: LiveRegionProps): JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: 'absolute',
        left: '-10000px',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
      }}
    >
      {text}
    </div>
  );
}
