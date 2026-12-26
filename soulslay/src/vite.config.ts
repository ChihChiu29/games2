import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function readTrimmed(relPath: string, fallback: string): string {
  try {
    return fs.readFileSync(path.resolve(__dirname, relPath), 'utf8').trim() || fallback;
  } catch {
    return fallback;
  }
}

const CONTENT_VERSION = readTrimmed('../CONTENT_VERSION', '0.3.0');
const SHELL_VERSION = readTrimmed('../VERSION', '1.0');

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __CONTENT_VERSION__: JSON.stringify(CONTENT_VERSION),
    __SHELL_VERSION__: JSON.stringify(SHELL_VERSION),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor';
          if (id.includes('/data/')) return 'game-data';
          if (id.includes('/engine/')) return 'game-engine';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
