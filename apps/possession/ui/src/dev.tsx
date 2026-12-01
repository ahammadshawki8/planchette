// apps/possession/ui/src/dev.tsx

import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import './tokens.css';
import './standalone.css';

const container = document.getElementById('root');
if (container !== null) {
  const root = createRoot(container);
  root.render(<App />);
}
