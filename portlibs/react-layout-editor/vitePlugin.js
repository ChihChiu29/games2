import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));

function sanitizeEntry(raw) {
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : fallback;
  };
  return {
    x: num(raw?.x, 0),
    y: num(raw?.y, 0),
    scale: Math.max(0.05, Math.min(10, num(raw?.scale, 1))),
    rotate: num(raw?.rotate, 0),
  };
}

/**
 * Vite dev plugin for portlibs/react-layout-editor.
 * - Registers POST /__layout-editor/save to persist layout JSON files to disk.
 * - Automatically allows Vite dev server to serve portlibs/react-layout-editor
 *   and resolves react/react-dom from the consuming project's node_modules.
 *
 * @param {object} options
 * @param {string} [options.layout] Single layout JSON path (shorthand for layouts: { layout: path })
 * @param {Record<string, string>} [options.layouts] Map of layout name -> file path (relative to project root or absolute)
 * @param {string} [options.projectRoot] Defaults to process.cwd()
 */
export function viteLayoutSavePlugin({ layout, layouts = {}, projectRoot = process.cwd() } = {}) {
  const merged = { ...(layout ? { layout } : {}), ...layouts };
  const resolvedLayouts = Object.create(null);
  for (const [name, relPath] of Object.entries(merged)) {
    resolvedLayouts[name] = path.isAbsolute(relPath)
      ? relPath
      : path.resolve(projectRoot, relPath);
  }

  const pathToName = new Map();
  for (const [name, absPath] of Object.entries(resolvedLayouts)) {
    pathToName.set(path.resolve(absPath), name);
  }
  const lastSelfWrite = new Map();

  return {
    name: 'vite-react-layout-editor',

    handleHotUpdate({ file, server }) {
      const absFile = path.resolve(file);
      const name = pathToName.get(absFile);
      if (!name) return undefined;
      try {
        const text = fs.readFileSync(file, 'utf8');
        const recent = lastSelfWrite.get(absFile);
        if (recent) {
          lastSelfWrite.delete(absFile);
          if (recent.text === text && Date.now() - recent.ts < 2000) {
            return [];
          }
        }
        const raw = JSON.parse(text);
        const cleaned = {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          for (const [id, entry] of Object.entries(raw)) {
            if (!id || typeof id !== 'string') continue;
            const s = sanitizeEntry(entry);
            if (s.x === 0 && s.y === 0 && s.scale === 1 && s.rotate === 0) continue;
            cleaned[id] = s;
          }
        }
        server.ws.send({
          type: 'custom',
          event: 'rle:layout-updated',
          data: { name, layout: cleaned },
        });
      } catch {
        // ignore transient write errors
      }
      // Prevent full-page reload when layout JSON is saved; clients update in-place
      return [];
    },

    config(userConfig) {
      const existingAllow = userConfig?.server?.fs?.allow || [];
      const allow = Array.from(new Set([...existingAllow, projectRoot, PLUGIN_DIR]));

      const reactDir = path.join(projectRoot, 'node_modules', 'react');
      const reactDomDir = path.join(projectRoot, 'node_modules', 'react-dom');
      const alias = [];
      if (fs.existsSync(reactDir)) {
        alias.push({ find: /^react$/, replacement: reactDir });
        alias.push({ find: /^react\/jsx-runtime$/, replacement: path.join(reactDir, 'jsx-runtime.js') });
        alias.push({ find: /^react\/jsx-dev-runtime$/, replacement: path.join(reactDir, 'jsx-dev-runtime.js') });
      }
      if (fs.existsSync(reactDomDir)) {
        alias.push({ find: /^react-dom$/, replacement: reactDomDir });
        alias.push({ find: /^react-dom\/client$/, replacement: path.join(reactDomDir, 'client.js') });
      }

      return {
        clearScreen: false,
        server: {
          fs: { allow },
        },
        resolve: {
          alias,
          dedupe: ['react', 'react-dom'],
        },
      };
    },

    configureServer(server) {
      server.middlewares.use('/__layout-editor/save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }

        let body = '';
        let aborted = false;
        req.on('error', () => {
          aborted = true;
          if (!res.writableEnded) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Request stream error' }));
          }
        });
        req.on('data', (chunk) => {
          if (aborted) return;
          body += chunk;
          if (body.length > 2 * 1024 * 1024) {
            aborted = true;
            if (!res.writableEnded) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
            }
            req.destroy();
          }
        });

        req.on('end', () => {
          if (aborted || res.writableEnded) return;
          try {
            const parsed = JSON.parse(body || '{}');
            const name = String(parsed.name || '');
            const targetPath = Object.hasOwn(resolvedLayouts, name) ? resolvedLayouts[name] : null;

            if (!targetPath) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: `Unknown layout "${name}". Registered: ${Object.keys(resolvedLayouts).join(', ') || '(none)'}`,
                })
              );
              return;
            }

            if (!parsed.layout || typeof parsed.layout !== 'object' || Array.isArray(parsed.layout)) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: 'Invalid layout object' }));
              return;
            }

            const cleaned = {};
            for (const [id, entry] of Object.entries(parsed.layout)) {
              if (!id || typeof id !== 'string') continue;
              const s = sanitizeEntry(entry);
              if (s.x === 0 && s.y === 0 && s.scale === 1 && s.rotate === 0) continue;
              cleaned[id] = s;
            }

            fs.mkdirSync(path.dirname(targetPath), { recursive: true });
            const serialized = JSON.stringify(cleaned, null, 2) + '\n';
            lastSelfWrite.set(path.resolve(targetPath), { text: serialized, ts: Date.now() });
            fs.writeFileSync(targetPath, serialized, 'utf8');

            server.ws.send({
              type: 'custom',
              event: 'rle:layout-updated',
              data: { name, layout: cleaned },
            });

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: true,
                name,
                path: path.relative(projectRoot, targetPath),
              })
            );
          } catch (err) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: err?.message || 'Failed to save layout' }));
          }
        });
      });
    },
  };
}

export default viteLayoutSavePlugin;
