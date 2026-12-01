// apps/possession/ui/src/dev.tsx

import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './tokens.css';

const container = document.getElementById('root');
if (container !== null) {
  const root = createRoot(container);
  root.render(<App />);
}
