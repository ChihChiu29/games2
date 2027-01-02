# `portlibs/react-layout-editor/`

Generic, dev-only React + Vite visual layout editor for positioning, scaling, and rotating top-level screen elements directly in the browser and saving overrides back to a shared `layout.json`.

- **Zero production bloat:** `LayoutEditorOverlay.jsx` and `editor.css` are gated behind `import.meta.env.DEV` and tree-shaken out of production / APK builds.
- **One source of truth:** Both dev preview and release builds read the exact same `layout.json`.
- **Animation-safe:** Applies `{ x, y, scale, rotate }` via CSS individual transform properties (`translate`, `scale`, `rotate`), preserving inner keyframe animations and existing CSS `transform` centering.

## Setup in Any React + Vite Project

1. **Register the Vite plugin** in `vite.config.js`:
   ```js
   import { viteLayoutSavePlugin } from '../../../portlibs/react-layout-editor/vitePlugin.js';

   export default defineConfig({
     plugins: [
       react(),
       viteLayoutSavePlugin({
         layouts: {
           cover: 'src/config/cover_layout.json',
         },
       }),
     ],
   });
   ```

2. **Create an initial JSON file** (e.g. `src/config/cover_layout.json`):
   ```json
   {
     "titleBanner": { "x": 0, "y": 0, "scale": 1, "rotate": 0 }
   }
   ```

3. **Wrap any screen & its editable elements** in React:
   ```jsx
   import coverLayout from './config/cover_layout.json';
   import { LayoutProvider, LayoutItem } from '../../../portlibs/react-layout-editor';

   <LayoutProvider name="cover" initialLayout={coverLayout}>
     <LayoutItem id="titleBanner" label="Title Banner" className="my-banner">
       ...
     </LayoutItem>
   </LayoutProvider>
   ```

## How to Use

1. Start your project's Vite dev server (e.g. `./script/start_dev.sh`).
2. Open the page in your browser with **`?edit=1`** or **`&EDIT=1`** once (case-insensitive, e.g. `https://localhost:43827/?edit=1`) — this saves the flag in `localStorage` and pins a persistent **`✎ Edit`** toggle button at the top-right corner across all pages/reloads on that dev server (without auto-opening the overlay). Use **`?edit=0`** to hide the button again, or press **`Alt+E`** on any wrapped screen.
3. Click an element (or choose it from the top dropdown):
   - **Drag body** → move `x`, `y` (`Shift` locks axis; auto-snaps `x = 0` within ±6px)
   - **Drag corner handles** → uniform `scale` (`Shift` snaps to 0.05)
   - **Drag top circle handle** → `rotate` (`Shift` snaps to 5°)
   - **Arrow keys** → ±1px nudge (`Shift+Arrow` → ±10px), **`Ctrl/Cmd+Z`** → Undo
4. Click **Save** to write the updated `layout.json` directly to disk (Vite HMR refreshes immediately).
