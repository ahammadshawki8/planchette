// apps/possession/ui/src/index.tsx

import { createRoot, type Root } from 'react-dom/client';
import type { JSX } from 'react';
import { App } from './App.js';
import './tokens.css';

/** Inside Kiro Crew the gateway serves this app's backend under /apps/possession/api. */
const CREW_API_PREFIX = '/apps/possession';

const crewFetch: typeof fetch = (input, init) => {
  const path =
    typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
  const url = path.startsWith('/api/') ? `${CREW_API_PREFIX}${path}` : path;
  return fetch(url, { credentials: 'same-origin', ...init });
};

/** The Kiro Crew dashboard renders the default export of `ui.entry` as a React component. */
export default function PossessionCrewPage(): JSX.Element {
  return <App ctx={{ fetch: crewFetch }} />;
}

let root: Root | null = null;

/** Standalone mounting (outside Crew), for other hosts that call mount(el, ctx). */
export function mount(el: HTMLElement, ctx?: { fetch?: typeof fetch }): void {
  if (root !== null) {
    root.unmount();
  }

  root = createRoot(el);
  root.render(ctx === undefined ? <App /> : <App ctx={ctx} />);
}

export function unmount(): void {
  if (root !== null) {
    root.unmount();
    root = null;
  }
}
