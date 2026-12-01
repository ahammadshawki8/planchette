import { createContext, useContext, type JSX, type ReactNode } from 'react';
import type { EngineStore } from './store.js';
import { useEngine as useEngineBase } from './store.js';
import type { EngineState } from './types.js';

const EngineContext = createContext<EngineStore | null>(null);

interface EngineProviderProps {
  store: EngineStore;
  children: ReactNode;
}

export function EngineProvider({ store, children }: EngineProviderProps): JSX.Element {
  return <EngineContext.Provider value={store}>{children}</EngineContext.Provider>;
}

export function useSeance<T>(selector: (s: EngineState) => T): T {
  const store = useContext(EngineContext);
  if (!store) {
    throw new Error('useSeance must be used within an EngineProvider');
  }
  return useEngineBase(store, selector);
}
