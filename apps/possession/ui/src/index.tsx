// apps/possession/ui/src/index.tsx

import { createRoot, type Root } from 'react-dom/client';
import { App } from './App.js';
import './tokens.css';

let root: Root | null = null;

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
