import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Where `npm run dev` and `npm run preview` pass /admin on to: `npm run admin:local` in the backend. */
const proxy = { '/admin': process.env.ADMIN_BACKEND ?? 'http://127.0.0.1:3100' };
/** The backend accepts calls from this address only: its setting ADMIN_DASHBOARD_URL. */
const address = { host: 'localhost', port: 5180, strictPort: true, proxy };

export default defineConfig({
  plugins: [react()],
  server: address,
  preview: address,
  test: {
    pool: 'threads',
    testTimeout: 20_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'rules',
          environment: 'node',
          include: ['eslint/*.test.js', 'scripts/*.test.js', 'src/shared/format-time.test.ts', 'src/app/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'screens',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', 'src/**/api*.test.ts', 'src/sample-backend/*.test.ts'],
          setupFiles: ['./src/test-setup.ts'],
        },
      },
    ],
  },
});
