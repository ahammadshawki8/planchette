import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { t } from '../i18n/t.js';

export function LiveRegion(): JSX.Element {
  const announcement = useSeance((s) => s.announcement);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={t('ariaLiveRegion')}
      style={{
        position: 'absolute',
        left: '-10000px',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
      }}
    >
      {announcement ? `${announcement.text} ${announcement.seq}` : ''}
    </div>
  );
}
