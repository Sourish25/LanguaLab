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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/@supabase/')) {
            return 'supabase-vendor';
          }
          if (id.includes('/src/data/wordOfTheDayPart')) {
            return 'wotd-data';
          }
          if (
            id.includes('/src/components/TeacherStudio') ||
            id.includes('/src/components/TeacherStudentReportsPanel') ||
            id.includes('/src/components/TeacherHomeDashboard') ||
            id.includes('/src/components/StartupAdminConsole')
          ) {
            return 'teacher-admin';
          }
          if (
            id.includes('/src/components/LiveBattleView') ||
            id.includes('/src/components/RolePlayStudio') ||
            id.includes('/src/components/DebateStudio')
          ) {
            return 'live-arena';
          }
          return undefined;
        },
      },
    },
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
