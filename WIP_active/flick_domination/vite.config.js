import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteLayoutSavePlugin } from '../../portlibs/react-layout-editor/vitePlugin.js';

const projectRoot = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

export default defineConfig({
  root: path.join(projectRoot, 'src/web'),
  plugins: [
    react(),
    viteLayoutSavePlugin({
      projectRoot,
      layout: 'src/config/layout.json',
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT || 48219),
    strictPort: false,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
    },
  },
  build: {
    outDir: path.join(projectRoot, 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 4096,
  },
});
