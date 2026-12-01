import { useSyncExternalStore } from 'react';
import type { EngineState } from './types.js';

export class EngineStore {
  private state: EngineState;
  private listeners = new Set<() => void>();

  constructor(initialState: EngineState) {
    this.state = initialState;
  }

  getSnapshot(): EngineState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  set(next: EngineState): void {
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export function useEngine<T>(store: EngineStore, selector: (s: EngineState) => T): T {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => selector(store.getSnapshot()),
    () => selector(store.getSnapshot()),
  );
}
