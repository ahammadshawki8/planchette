import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'planchette-core',
          root: './packages/planchette-core',
          include: ['tests/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: './apps/seance/vite.config.ts',
        test: {
          name: 'seance',
          root: './apps/seance',
          include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}', 'worker/**/*.test.ts'],
          environment: 'jsdom',
          setupFiles: ['./tests/setup.ts'],
        },
      },
      {
        test: {
          name: 'possession',
          root: './apps/possession',
          include: ['tests/**/*.test.{ts,tsx}'],
          environment: 'node',
          setupFiles: ['./tests/setup.ts'],
        },
      },
      {
        test: {
          name: 'benchmark',
          root: './benchmark',
          include: ['tests/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});
