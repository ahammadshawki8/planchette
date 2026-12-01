import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // In development the Worker runs separately (npm run dev:worker on 8787) and serves /api.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: {
    outDir: 'build',
    target: 'es2022',
  },
});
