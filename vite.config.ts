import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // localhost only: this version has no real sign-in and must not be reachable from outside.
  server: { host: 'localhost', port: 5180, strictPort: true },
  preview: { host: 'localhost', port: 5181, strictPort: true },
  test: {
    pool: 'threads',
    testTimeout: 20_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'rules',
          environment: 'node',
          include: ['eslint/*.test.js', 'src/shared/*.test.ts', 'src/app/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'screens',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', 'src/sample-backend/*.test.ts'],
          setupFiles: ['./src/test-setup.ts'],
        },
      },
    ],
  },
});
