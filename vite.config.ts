import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const ANTI_AI_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet, noai, noimageai',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
  },
  server: {
    headers: ANTI_AI_HEADERS,
  },
  preview: {
    headers: ANTI_AI_HEADERS,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/testSetup.ts'],
    css: true,
    testTimeout: 25000,
  },
});
