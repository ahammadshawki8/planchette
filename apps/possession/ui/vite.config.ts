// apps/possession/ui/vite.config.ts

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  // Standalone dev: `npm run dev` (backend on 4600) plus `npm run dev:ui`; the API is proxied.
  server: { port: 4601, proxy: { '/api': 'http://localhost:4600' } },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.tsx'),
      name: 'Possession',
      fileName: 'index',
      formats: ['es'],
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react', /^@kirocrew\/app-sdk/],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          'react/jsx-runtime': 'jsxRuntime',
        },
      },
    },
    outDir: 'dist',
  },
});
