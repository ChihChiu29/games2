import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteLayoutSavePlugin } from '../../portlibs/react-layout-editor/vitePlugin.js';

const projectRoot = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const certDir = path.join(projectRoot, '.dev_cert');
const keyPath = path.join(certDir, 'key.pem');
const certPath = path.join(certDir, 'cert.pem');
const hasHttpsCert =
  process.env.TWISTRIO_HTTP !== '1' &&
  fs.existsSync(keyPath) &&
  fs.existsSync(certPath);

export default defineConfig({
  root: path.join(projectRoot, 'src/web'),
  plugins: [
    react(),
    viteLayoutSavePlugin({
      projectRoot,
      layouts: {
        cover: 'src/config/cover_layout.json',
        hub: 'src/config/hub_layout.json',
        chapters: 'src/config/chapters_layout.json',
        minigames: 'src/config/minigames_layout.json',
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT || 43827),
    strictPort: false,
    https: hasHttpsCert
      ? {
          key: fs.readFileSync(keyPath),
          cert: fs.readFileSync(certPath),
        }
      : undefined,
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
