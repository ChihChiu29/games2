# Generic React Visual Layout Editor — Design Spec

A lightweight, reusable, zero-production-bloat visual layout editor for any React + Vite project (intended to live in `portlibs/react-layout-editor/`).

## 1. Goals
- **Generic & Project-Agnostic:** Works on any React screen/menu without game-specific code.
- **One Source of Truth:** Both browser preview and production/APK builds read the exact same `layout.json`.
- **Direct Manipulation:** Click to select, drag to move (`x`, `y`), corner handle to resize (`scale`), top stem handle to rotate (`rotate`), plus keyboard nudging and numeric sliders.
- **Zero Production Bloat:** Editor UI is gated behind `import.meta.env.DEV` and never bundled into release builds or APKs.

## 2. Package Layout (`portlibs/react-layout-editor/`)
```text
portlibs/react-layout-editor/
├── index.js                 # Public exports: LayoutProvider, LayoutItem, useLayoutEditor
├── LayoutProvider.jsx       # Holds live layout map, undo stack, selection state, save handler
├── LayoutItem.jsx           # Lightweight wrapper applying transform from layout map
├── LayoutEditorOverlay.jsx  # Dev-only (?edit=1) interactive gizmos, snap guides, inspector bar
├── editor.css               # Scoped overlay styles
└── vitePlugin.js            # Dev middleware: POST /__layout-editor/save -> writes layout.json
```

## 3. Data Schema (`layout.json`)
Each tracked element is keyed by its stable `id` with relative offset/transform overrides (defaulting to `{ x: 0, y: 0, scale: 1, rotate: 0 }`):
```json
{
  "titleBanner": { "x": 0, "y": -6, "scale": 1.0, "rotate": 0 },
  "playWheel":   { "x": 0, "y": -18, "scale": 0.88, "rotate": 0 },
  "cato":        { "x": 0, "y": 0, "scale": 1.0, "rotate": 0 },
  "catoTag":     { "x": 0, "y": 0, "scale": 1.0, "rotate": -5 },
  "fatty":       { "x": 0, "y": 0, "scale": 1.0, "rotate": 0 },
  "fattyTag":    { "x": 0, "y": 0, "scale": 1.0, "rotate": -3 }
}
```
- Offsets (`x`, `y`) are stored in **design-space pixels** (or percentages of stage width/height) so they remain responsive across phone aspect ratios.
- Transforms are applied on an outer wrapper (`translate(x, y) scale(s) rotate(deg)`) so inner CSS keyframe animations (e.g., character idle bob/waddle) remain untouched.

## 4. Usage in Any React + Vite Project
1. **Register the Vite save plugin** in `vite.config.js`:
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
2. **Wrap elements in React:**
   ```jsx
   import coverLayout from './config/cover_layout.json';
   import { LayoutProvider, LayoutItem } from '../../../portlibs/react-layout-editor';

   <LayoutProvider name="cover" initialLayout={coverLayout}>
     <LayoutItem id="titleBanner" label="Title Banner">...</LayoutItem>
     <LayoutItem id="playWheel" label="Play Wheel">...</LayoutItem>
     <LayoutItem id="cato" label="Cato">
       ...
       <LayoutItem id="catoTag" label="Cato Tag">CATO</LayoutItem>
     </LayoutItem>
   </LayoutProvider>
   ```
3. **Open in Edit Mode:** Visit `https://<LAN_IP>:<PORT>/?edit=1` on desktop or tablet.

## 5. Editor Controls & UX
- **Selection:** Click any `LayoutItem` (or pick from the floating element list to select nested/overlapping items).
- **Direct Gizmos (rendered in a top-level overlay portal using `getBoundingClientRect()`):**
  - Drag body → move `x`, `y` (hold `Shift` for axis lock; auto-snap to stage center `x = 0` within ±6px).
  - Drag corner handles → uniform `scale` (shows live scale badge).
  - Drag top circular stem → `rotate` in degrees (snaps to 5° increments with `Shift`).
  - Arrow keys → ±1px nudge (`Shift` + Arrow → ±10px).
- **Toolbar:** Element selector dropdown, numeric `X / Y / Scale / Rot` inputs, `Undo`, `Reset Item`, `Copy JSON`, and **`Save to Disk`** (`POST /__layout-editor/save`).
- **Save Flow:** Clicking **Save** writes formatted JSON to disk; Vite HMR reloads the updated `layout.json` immediately and subsequent `./build.sh` APK builds include the exact layout.
