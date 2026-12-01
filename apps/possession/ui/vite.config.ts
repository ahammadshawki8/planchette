// apps/possession/ui/vite.config.ts

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/**
 * The Crew dashboard loads only the ESM entry, not a stylesheet, so the built CSS is folded into
 * the entry as a style tag that is added once when the bundle loads.
 */
function inlineCss(): Plugin {
  return {
    name: 'possession-inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const cssFiles = Object.keys(bundle).filter((f) => f.endsWith('.css'));
      const css = cssFiles
        .map((f) => {
          const asset = bundle[f];
          return asset?.type === 'asset' ? String(asset.source) : '';
        })
        .join('\n');
      for (const f of cssFiles) Reflect.deleteProperty(bundle, f);
      const entry = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry);
      if (entry?.type !== 'chunk' || css === '') return;
      const inject = `if(typeof document!=='undefined'&&!document.getElementById('possession-css')){const s=document.createElement('style');s.id='possession-css';s.textContent=${JSON.stringify(css)};document.head.appendChild(s);}\n`;
      entry.code = inject + entry.code;
    },
  };
}

export default defineConfig({
  plugins: [react(), inlineCss()],
  // Standalone dev: `npm run dev` (backend on 4600) plus `npm run dev:ui`; the API is proxied.
  server: { port: 4601, proxy: { '/api': 'http://localhost:4600' } },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.tsx'),
      name: 'Possession',
      fileName: () => 'index.mjs',
      formats: ['es'],
    },
    rollupOptions: {
      // Provided by the Crew dashboard's import map.
      external: [
        'react',
        /^react-dom($|\/)/,
        'react/jsx-runtime',
        'lucide-react',
        /^@kirocrew\/app-sdk/,
      ],
    },
    outDir: 'dist',
  },
});
