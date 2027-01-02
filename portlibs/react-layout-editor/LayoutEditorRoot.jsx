import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

const DEFAULT_TRANSFORM = Object.freeze({ x: 0, y: 0, scale: 1, rotate: 0 });
const RLE_STORAGE_KEY = 'rle:enabled';

const LayoutEditorContext = createContext(null);

function normalizeEntry(entry) {
  return {
    x: Number.isFinite(Number(entry?.x)) ? Number(entry.x) : 0,
    y: Number.isFinite(Number(entry?.y)) ? Number(entry.y) : 0,
    scale: Number.isFinite(Number(entry?.scale)) ? Number(entry.scale) : 1,
    rotate: Number.isFinite(Number(entry?.rotate)) ? Number(entry.rotate) : 0,
  };
}

function isIdentity(entry) {
  if (!entry) return true;
  return entry.x === 0 && entry.y === 0 && entry.scale === 1 && entry.rotate === 0;
}

function normalizeLayoutMap(map) {
  const out = {};
  if (map && typeof map === 'object') {
    for (const [sel, entry] of Object.entries(map)) {
      if (!sel) continue;
      const norm = normalizeEntry(entry);
      if (!isIdentity(norm)) {
        out[sel] = norm;
      }
    }
  }
  return out;
}

function buildCssText(layout) {
  const rules = [];
  for (const [selector, entry] of Object.entries(layout)) {
    if (!selector || isIdentity(entry)) continue;
    const decls = [];
    if (entry.x !== 0 || entry.y !== 0) {
      decls.push(`translate: ${entry.x}px ${entry.y}px !important;`);
    }
    if (entry.scale !== 1) {
      decls.push(`scale: ${entry.scale} !important;`);
    }
    if (entry.rotate !== 0) {
      decls.push(`rotate: ${entry.rotate}deg !important;`);
    }
    if (decls.length > 0) {
      rules.push(`${selector} { ${decls.join(' ')} }`);
    }
  }
  return rules.join('\n');
}

function resolveEditEnabled() {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    for (const [k, v] of params.entries()) {
      if (k.toLowerCase() === 'edit') {
        const norm = v.toLowerCase();
        if (norm === '1' || norm === 'true') {
          try {
            window.localStorage.setItem(RLE_STORAGE_KEY, '1');
          } catch {
            // ignore storage errors
          }
          return true;
        }
        if (norm === '0' || norm === 'false') {
          try {
            window.localStorage.removeItem(RLE_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          return false;
        }
      }
    }
    try {
      return window.localStorage.getItem(RLE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}

/**
 * Single-root platform layout editor.
 * Mount once at the app root (e.g. main.jsx).
 * - In production: renders ONLY a tiny <style> tag applying layout overrides (zero editor UI).
 * - In dev: adds a persistent top-right `✎ Edit` button (when `?edit=1`) and `Alt+E` shortcut
 *   to click, drag, scale, rotate, and save ANY DOM element on any screen.
 */
function LayoutEditorRootProd({ initialLayout = {}, children = null }) {
  const cssText = useMemo(
    () => buildCssText(normalizeLayoutMap(initialLayout)),
    [initialLayout]
  );
  return (
    <>
      {cssText ? <style data-rle-styles="">{cssText}</style> : null}
      {children}
    </>
  );
}

export function LayoutEditorRoot(props) {
  if (!import.meta.env.DEV) {
    return <LayoutEditorRootProd {...props} />;
  }
  return <LayoutEditorRootDev {...props} />;
}

function LayoutEditorRootDev({
  name = 'layout',
  initialLayout = {},
  saveEndpoint = '/__layout-editor/save',
  children = null,
}) {
  const [doc, setDoc] = useState(() => ({
    layout: normalizeLayoutMap(initialLayout),
    history: [],
  }));
  const layout = doc.layout;
  const history = doc.history;

  const [editParamEnabled] = useState(() => resolveEditEnabled());
  const [editMode, setEditMode] = useState(false);
  const [selectedSelector, setSelectedSelector] = useState(null);
  const [OverlayComponent, setOverlayComponent] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync with Vite HMR updates to initialLayout (and in-place custom HMR broadcasts)
  const initialJsonRef = useRef(JSON.stringify(normalizeLayoutMap(initialLayout)));
  const pendingSavesRef = useRef(new Map());
  const inFlightSavesRef = useRef(0);
  const saveSeqRef = useRef(0);

  useEffect(() => {
    const nextNorm = normalizeLayoutMap(initialLayout);
    const nextJson = JSON.stringify(nextNorm);
    if (nextJson !== initialJsonRef.current) {
      initialJsonRef.current = nextJson;
      setDoc({ layout: nextNorm, history: [] });
    }
  }, [initialLayout]);

  useEffect(() => {
    if (import.meta.hot) {
      const onLayoutUpdated = (payload) => {
        if (!payload || payload.name !== name) return;
        const nextNorm = normalizeLayoutMap(payload.layout);
        const nextJson = JSON.stringify(nextNorm);
        if (nextJson === initialJsonRef.current || pendingSavesRef.current.has(nextJson)) {
          if (inFlightSavesRef.current === 0) {
            initialJsonRef.current = nextJson;
          }
          return;
        }
        initialJsonRef.current = nextJson;
        setDoc((prev) => ({ layout: nextNorm, history: prev.history }));
      };
      import.meta.hot.on('rle:layout-updated', onLayoutUpdated);
      return () => {
        import.meta.hot.off?.('rle:layout-updated', onLayoutUpdated);
      };
    }
    return undefined;
  }, [name]);

  // Dev-only: Alt+E (Option+E on macOS) keyboard shortcut to toggle edit mode on any screen
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.code === 'KeyE' || e.key.toLowerCase() === 'e')
      ) {
        e.preventDefault();
        setEditMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Clear selection whenever edit mode exits so navigating screens never leaves a stale selector
  useEffect(() => {
    if (!editMode) {
      setSelectedSelector(null);
    }
  }, [editMode]);

  // Dev-only lazy load of LayoutEditorOverlay
  useEffect(() => {
    if (!editMode || OverlayComponent) return undefined;
    let alive = true;
    import('./LayoutEditorOverlay.jsx').then((mod) => {
      if (alive && mod?.LayoutEditorOverlay) {
        setOverlayComponent(() => mod.LayoutEditorOverlay);
      }
    });
    return () => {
      alive = false;
    };
  }, [editMode, OverlayComponent]);

  const getItemTransform = useCallback(
    (selector) => {
      const entry = layout[selector];
      return entry ? normalizeEntry(entry) : DEFAULT_TRANSFORM;
    },
    [layout]
  );

  const appendHistory = (prevHistory, snapshot) => {
    const next = [...prevHistory, snapshot];
    return next.length > 60 ? next.slice(next.length - 60) : next;
  };

  const updateItem = useCallback((selector, patch, { recordHistory = true } = {}) => {
    if (!selector) return;
    setDoc((prev) => {
      const cur = prev.layout[selector]
        ? normalizeEntry(prev.layout[selector])
        : { ...DEFAULT_TRANSFORM };
      const nextEntry = normalizeEntry({ ...cur, ...patch });
      nextEntry.scale = Math.max(0.1, Math.min(5, nextEntry.scale));
      const nextLayout = { ...prev.layout };
      if (isIdentity(nextEntry)) {
        delete nextLayout[selector];
      } else {
        nextLayout[selector] = nextEntry;
      }
      return {
        layout: nextLayout,
        history: recordHistory ? appendHistory(prev.history, prev.layout) : prev.history,
      };
    });
  }, []);

  const commitHistorySnapshot = useCallback((snapshot) => {
    setDoc((prev) => ({
      layout: prev.layout,
      history: appendHistory(prev.history, snapshot),
    }));
  }, []);

  const resetItem = useCallback((selector) => {
    if (!selector) return;
    setDoc((prev) => {
      if (!(selector in prev.layout)) return prev;
      const nextLayout = { ...prev.layout };
      delete nextLayout[selector];
      return {
        layout: nextLayout,
        history: appendHistory(prev.history, prev.layout),
      };
    });
  }, []);

  const resetAll = useCallback(() => {
    setDoc((prev) => {
      if (Object.keys(prev.layout).length === 0) return prev;
      return {
        layout: {},
        history: appendHistory(prev.history, prev.layout),
      };
    });
  }, []);

  const undo = useCallback(() => {
    setDoc((prev) => {
      if (prev.history.length === 0) return prev;
      const last = prev.history[prev.history.length - 1];
      return {
        layout: last,
        history: prev.history.slice(0, -1),
      };
    });
  }, []);

  const exportLayout = useCallback(() => {
    const out = {};
    for (const [sel, entry] of Object.entries(layout)) {
      const norm = normalizeEntry(entry);
      if (!isIdentity(norm)) {
        out[sel] = norm;
      }
    }
    return out;
  }, [layout]);

  const saveToDisk = useCallback(async () => {
    const payload = {
      name,
      layout: exportLayout(),
    };
    const payloadJson = JSON.stringify(payload.layout);
    const seq = ++saveSeqRef.current;
    pendingSavesRef.current.set(payloadJson, (pendingSavesRef.current.get(payloadJson) || 0) + 1);
    inFlightSavesRef.current += 1;
    setIsSaving(true);
    try {
      const resp = await fetch(saveEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || (resp.ok ? 'Invalid server response' : `HTTP ${resp.status}`));
      }
      if (seq === saveSeqRef.current) {
        initialJsonRef.current = payloadJson;
      }
      return data;
    } finally {
      const rem = (pendingSavesRef.current.get(payloadJson) || 1) - 1;
      if (rem <= 0) {
        pendingSavesRef.current.delete(payloadJson);
      } else {
        pendingSavesRef.current.set(payloadJson, rem);
      }
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      setIsSaving(inFlightSavesRef.current > 0);
    }
  }, [exportLayout, name, saveEndpoint]);

  const cssText = useMemo(() => buildCssText(layout), [layout]);

  const value = useMemo(
    () => ({
      name,
      layout,
      editMode,
      setEditMode,
      selectedSelector,
      setSelectedSelector,
      canUndo: history.length > 0,
      isSaving,
      getItemTransform,
      updateItem,
      commitHistorySnapshot,
      resetItem,
      resetAll,
      undo,
      exportLayout,
      saveToDisk,
    }),
    [
      name,
      layout,
      editMode,
      selectedSelector,
      history.length,
      isSaving,
      getItemTransform,
      updateItem,
      commitHistorySnapshot,
      resetItem,
      resetAll,
      undo,
      exportLayout,
      saveToDisk,
    ]
  );

  const pinnedToggle =
    editParamEnabled && typeof document !== 'undefined'
      ? createPortal(
          <button
            type="button"
            className="rle-pin-toggle"
            onClick={() => setEditMode((prev) => !prev)}
            title={editMode ? 'Exit Edit Mode (Alt+E)' : 'Enter Edit Mode (Alt+E)'}
            style={{
              position: 'fixed',
              top: '10px',
              right: '10px',
              zIndex: 100000,
              height: '30px',
              padding: '0 11px',
              borderRadius: '999px',
              border: editMode
                ? '1px solid #d97706'
                : '1px solid rgba(148, 163, 184, 0.5)',
              background: editMode ? '#f59e0b' : 'rgba(15, 23, 42, 0.88)',
              color: editMode ? '#1c1917' : '#f8fafc',
              fontFamily:
                "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.2px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
              backdropFilter: 'blur(6px)',
              userSelect: 'none',
            }}
          >
            {editMode ? '✕ Edit' : '✎ Edit'}
          </button>,
          document.body
        )
      : null;

  return (
    <LayoutEditorContext.Provider value={value}>
      {cssText ? <style data-rle-styles="">{cssText}</style> : null}
      {children}
      {editMode && OverlayComponent ? <OverlayComponent /> : null}
      {pinnedToggle}
    </LayoutEditorContext.Provider>
  );
}

export function useLayoutEditor() {
  return useContext(LayoutEditorContext);
}
