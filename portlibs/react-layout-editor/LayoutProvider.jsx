import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const DEFAULT_TRANSFORM = Object.freeze({ x: 0, y: 0, scale: 1, rotate: 0 });

const LayoutEditorContext = createContext(null);

function normalizeEntry(entry) {
  return {
    x: Number.isFinite(Number(entry?.x)) ? Number(entry.x) : 0,
    y: Number.isFinite(Number(entry?.y)) ? Number(entry.y) : 0,
    scale: Number.isFinite(Number(entry?.scale)) ? Number(entry.scale) : 1,
    rotate: Number.isFinite(Number(entry?.rotate)) ? Number(entry.rotate) : 0,
  };
}

function normalizeLayoutMap(map) {
  const out = {};
  if (map && typeof map === 'object') {
    for (const [id, entry] of Object.entries(map)) {
      out[id] = normalizeEntry(entry);
    }
  }
  return out;
}

function hasEditQueryParam() {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('edit');
    return val === '1' || val === 'true';
  } catch {
    return false;
  }
}

export function LayoutProvider({
  name = 'default',
  initialLayout = {},
  saveEndpoint = '/__layout-editor/save',
  children,
}) {
  const [doc, setDoc] = useState(() => ({
    layout: normalizeLayoutMap(initialLayout),
    history: [],
  }));
  const layout = doc.layout;
  const history = doc.history;
  const [editMode, setEditMode] = useState(() => (import.meta.env.DEV ? hasEditQueryParam() : false));
  const [selectedId, setSelectedId] = useState(null);
  const [OverlayComponent, setOverlayComponent] = useState(null);
  const [registryVersion, setRegistryVersion] = useState(0);

  // Sync with HMR updates to initialLayout when not actively dirty
  const initialJsonRef = useRef(JSON.stringify(normalizeLayoutMap(initialLayout)));
  useEffect(() => {
    const nextNorm = normalizeLayoutMap(initialLayout);
    const nextJson = JSON.stringify(nextNorm);
    if (nextJson !== initialJsonRef.current) {
      initialJsonRef.current = nextJson;
      setDoc({ layout: nextNorm, history: [] });
    }
  }, [initialLayout]);

  // Registered LayoutItem descriptors: id -> { id, label, getElement }
  const itemsRef = useRef(new Map());

  const registerItem = useCallback((id, label, getElement) => {
    itemsRef.current.set(id, { id, label: label || id, getElement });
    setRegistryVersion((v) => v + 1);
    return () => {
      const cur = itemsRef.current.get(id);
      if (cur && cur.getElement === getElement) {
        itemsRef.current.delete(id);
        setRegistryVersion((v) => v + 1);
      }
    };
  }, []);

  // Dev-only: Alt+E keyboard shortcut to toggle edit mode on any wrapped screen
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const onKeyDown = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setEditMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Dev-only lazy load of LayoutEditorOverlay (completely tree-shaken in production builds)
  useEffect(() => {
    if (import.meta.env.DEV) {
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
    }
    return undefined;
  }, [editMode, OverlayComponent]);

  const getItemTransform = useCallback(
    (id) => {
      const entry = layout[id];
      return entry ? normalizeEntry(entry) : DEFAULT_TRANSFORM;
    },
    [layout]
  );

  const appendHistory = (prevHistory, snapshot) => {
    const next = [...prevHistory, snapshot];
    return next.length > 60 ? next.slice(next.length - 60) : next;
  };

  const updateItem = useCallback((id, patch, { recordHistory = true } = {}) => {
    setDoc((prev) => {
      const cur = prev.layout[id] ? normalizeEntry(prev.layout[id]) : { ...DEFAULT_TRANSFORM };
      const nextEntry = normalizeEntry({ ...cur, ...patch });
      nextEntry.scale = Math.max(0.1, Math.min(5, nextEntry.scale));
      return {
        layout: { ...prev.layout, [id]: nextEntry },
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

  const resetItem = useCallback((id) => {
    setDoc((prev) => ({
      layout: { ...prev.layout, [id]: { ...DEFAULT_TRANSFORM } },
      history: appendHistory(prev.history, prev.layout),
    }));
  }, []);

  const resetAll = useCallback(() => {
    setDoc((prev) => {
      const next = {};
      for (const id of itemsRef.current.keys()) {
        next[id] = { ...DEFAULT_TRANSFORM };
      }
      return {
        layout: next,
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
    // Include all registered items in deterministic order, plus any extra keys in layout
    for (const id of itemsRef.current.keys()) {
      out[id] = getItemTransform(id);
    }
    for (const [id, entry] of Object.entries(layout)) {
      if (!out[id]) out[id] = normalizeEntry(entry);
    }
    return out;
  }, [getItemTransform, layout]);

  const saveToDisk = useCallback(async () => {
    const payload = {
      name,
      layout: exportLayout(),
    };
    const resp = await fetch(saveEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    initialJsonRef.current = JSON.stringify(payload.layout);
    return data;
  }, [exportLayout, name, saveEndpoint]);

  const value = useMemo(
    () => ({
      name,
      layout,
      editMode: import.meta.env.DEV && editMode,
      setEditMode,
      selectedId,
      setSelectedId,
      canUndo: history.length > 0,
      registerItem,
      itemsRef,
      registryVersion,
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
      selectedId,
      history.length,
      registerItem,
      registryVersion,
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

  return (
    <LayoutEditorContext.Provider value={value}>
      {children}
      {import.meta.env.DEV && editMode && OverlayComponent ? <OverlayComponent /> : null}
    </LayoutEditorContext.Provider>
  );
}

export function useLayoutEditor() {
  return useContext(LayoutEditorContext);
}
