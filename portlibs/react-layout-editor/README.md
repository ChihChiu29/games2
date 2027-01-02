# `portlibs/react-layout-editor/`

Platform-level, dev-only React + Vite visual layout editor for positioning, scaling, and rotating any DOM element on any screen directly in the browser and saving overrides back to a single `layout.json`.

- **Zero per-screen wrapping:** Mount `<LayoutEditorRoot>` once at the app root (`main.jsx`). No `<LayoutItem>` or per-page providers needed—click any element on any screen to pick and edit it.
- **Zero production bloat:** `LayoutEditorOverlay.jsx`, `selector.js`, `editor.css`, and the pinned toggle button are gated behind `import.meta.env.DEV` and tree-shaken out of production / APK builds. Production renders only a tiny `<style>` tag from `layout.json`.
- **One source of truth:** Both dev preview and release builds read the exact same `layout.json`.
- **Animation-safe:** Applies `{ x, y, scale, rotate }` via CSS individual transform properties (`translate`, `scale`, `rotate`), preserving inner keyframe animations and existing CSS `transform` rules.

## Setup in Any React + Vite Project (3 lines)

1. **Register the Vite plugin** in `vite.config.js`:
   ```js
   import { viteLayoutSavePlugin } from '../../portlibs/react-layout-editor/vitePlugin.js';

   export default defineConfig({
     plugins: [
       react(),
       viteLayoutSavePlugin({
         layout: 'src/config/layout.json',
       }),
     ],
   });
   ```

2. **Create an initial JSON file** (`src/config/layout.json`):
   ```json
   {}
   ```

3. **Mount `<LayoutEditorRoot>` once** in `src/main.jsx`:
   ```jsx
   import { LayoutEditorRoot } from '../../portlibs/react-layout-editor/index.js';
   import layoutConfig from './config/layout.json';

   createRoot(document.getElementById('root')).render(
     <LayoutEditorRoot initialLayout={layoutConfig}>
       <App />
     </LayoutEditorRoot>
   );
   ```

## How to Use

1. Start your project's Vite dev server (e.g. `./script/start_dev.sh`).
2. Open the page with **`?edit=1`** or **`&EDIT=1`** once (case-insensitive, e.g. `https://localhost:43827/?edit=1`) — this saves the flag in `localStorage` and pins a persistent **`✎ Edit`** toggle button at the top-right corner across every screen/route/reload (without auto-opening the overlay). Use **`?edit=0`** to hide the button again, or press **`Alt+E`** anywhere.
3. Click **`✎ Edit`** — this pauses the game automatically (freezes CSS animations and `requestAnimationFrame` loops; dispatches `rle:editmode` event) and opens the vertical edit sidebar on the right edge (`⇤`/`⇥` flips to left edge). Hover & click **any element** on screen:
   - **Drag body** → move `x`, `y` (`Shift` locks axis; auto-snaps `x = 0` within ±6px)
   - **Drag corner handles** → uniform `scale` (`Shift` snaps to 0.05)
   - **Drag top circle handle** → `rotate` (`Shift` snaps to 5°)
   - **`↑ Parent`** → step selection up to the enclosing container
   - **Arrow keys** → ±1px nudge (`Shift+Arrow` → ±10px), **`Ctrl/Cmd+Z`** → Undo
4. Click **Save** to write the updated `layout.json` directly to disk (Vite HMR refreshes immediately).
