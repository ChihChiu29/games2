import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayoutEditor } from './LayoutEditorRoot.jsx';
import {
  generateSelector,
  getEditableParent,
  getElementLabel,
  pickElementAtPoint,
} from './selector.js';
import './editor.css';

const SNAP_CENTER_THRESHOLD = 6;
const DRAG_THRESHOLD_PX = 3;

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function safeQuery(selector) {
  if (!selector || typeof document === 'undefined') return null;
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

function parseCssRotateMatrix(rotateVal) {
  const parts = rotateVal.trim().split(/\s+/);
  if (parts.length === 1) {
    return new DOMMatrixReadOnly(`rotate(${parts[0]})`);
  }
  if (parts.length === 2) {
    const axis = parts[0].toLowerCase();
    if (axis === 'x') return new DOMMatrixReadOnly(`rotateX(${parts[1]})`);
    if (axis === 'y') return new DOMMatrixReadOnly(`rotateY(${parts[1]})`);
    if (axis === 'z') return new DOMMatrixReadOnly(`rotateZ(${parts[1]})`);
  }
  if (parts.length === 4) {
    return new DOMMatrixReadOnly(`rotate3d(${parts[0]}, ${parts[1]}, ${parts[2]}, ${parts[3]})`);
  }
  return new DOMMatrixReadOnly(`rotate(${rotateVal})`);
}

function getAncestorMatrix(el) {
  let mat = new DOMMatrix();
  if (!el || typeof window === 'undefined' || typeof DOMMatrix === 'undefined') {
    return { mat, inv: mat, det: 1 };
  }
  const ancestors = [];
  let cur = el.parentElement;
  while (cur && cur !== document.documentElement) {
    ancestors.push(cur);
    cur = cur.parentElement;
  }
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const style = window.getComputedStyle(ancestors[i]);
    if (style.rotate && style.rotate !== 'none') {
      try {
        mat = mat.multiply(parseCssRotateMatrix(style.rotate));
      } catch {
        // ignore unparseable rotate
      }
    }
    if (style.scale && style.scale !== 'none') {
      const parts = style.scale.trim().split(/\s+/).map(Number);
      const sx = Number.isFinite(parts[0]) && parts[0] !== 0 ? parts[0] : 1;
      const sy = parts.length > 1 && Number.isFinite(parts[1]) && parts[1] !== 0 ? parts[1] : sx;
      mat = mat.scale(sx, sy);
    }
    if (style.transform && style.transform !== 'none') {
      try {
        const tm = new DOMMatrixReadOnly(style.transform);
        // Strip translation so we only accumulate the 2D linear transform (scale/rotate/skew)
        mat = mat.multiply(new DOMMatrixReadOnly([tm.a, tm.b, tm.c, tm.d, 0, 0]));
      } catch {
        // ignore unparseable transform
      }
    }
  }
  // Keep only the 2D linear components
  const linear = new DOMMatrix([mat.a, mat.b, mat.c, mat.d, 0, 0]);
  const det = linear.a * linear.d - linear.b * linear.c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-4) {
    const id = new DOMMatrix();
    return { mat: id, inv: id, det: 1 };
  }
  return { mat: linear, inv: linear.inverse(), det };
}

function findMatchingSavedSelector(el, layout) {
  if (!el || !layout) return null;
  for (const sel of Object.keys(layout)) {
    try {
      if (el.matches(sel) && document.querySelector(sel) === el) {
        return sel;
      }
    } catch {
      // ignore invalid selector
    }
  }
  return null;
}

function NumericField({
  label,
  value,
  min = -Infinity,
  max = Infinity,
  round,
  onFocusStart,
  onPreview,
  onCommit,
  onRevert,
}) {
  const [draft, setDraft] = useState(() => String(value));
  const [focused, setFocused] = useState(false);
  const initialValueRef = useRef(value);
  const changedRef = useRef(false);
  const committedRef = useRef(true);
  const latestCommitRef = useRef(null);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const parseComplete = (raw) => {
    const trimmed = raw.trim();
    if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  latestCommitRef.current = () => {
    if (!committedRef.current && value !== initialValueRef.current) {
      committedRef.current = true;
      changedRef.current = false;
      onCommit(value, true);
    }
  };

  useEffect(() => {
    return () => {
      latestCommitRef.current?.();
    };
  }, []);

  const commitValue = (raw) => {
    const parsed = parseComplete(raw);
    if (parsed === null) {
      const orig = initialValueRef.current;
      setDraft(String(orig));
      changedRef.current = false;
      committedRef.current = true;
      onRevert(orig);
      return;
    }
    const clamped = round(Math.max(min, Math.min(max, parsed)));
    const didChange = clamped !== initialValueRef.current;
    setDraft(String(clamped));
    changedRef.current = false;
    committedRef.current = true;
    onCommit(clamped, didChange);
  };

  return (
    <label className="rle-field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        onFocus={() => {
          setFocused(true);
          initialValueRef.current = value;
          changedRef.current = false;
          committedRef.current = false;
          onFocusStart();
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseComplete(raw);
          if (parsed !== null) {
            if (min > 0 && parsed < min) return;
            const clamped = round(Math.max(min, Math.min(max, parsed)));
            changedRef.current = true;
            onPreview(clamped);
          }
        }}
        onBlur={(e) => {
          setFocused(false);
          if (!committedRef.current) {
            commitValue(e.target.value);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitValue(e.currentTarget.value);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            const orig = initialValueRef.current;
            setDraft(String(orig));
            changedRef.current = false;
            committedRef.current = true;
            onRevert(orig);
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

export function LayoutEditorOverlay() {
  const ctx = useLayoutEditor();
  const {
    name,
    layout,
    selectedSelector,
    setSelectedSelector,
    setEditMode,
    canUndo,
    getItemTransform,
    updateItem,
    commitHistorySnapshot,
    resetItem,
    undo,
    exportLayout,
    saveToDisk,
    isSaving,
  } = ctx;

  const [rects, setRects] = useState([]);
  const [hoverRect, setHoverRect] = useState(null);
  const [snapGuideX, setSnapGuideX] = useState(null);
  const [liveBadge, setLiveBadge] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [dockLeft, setDockLeft] = useState(false);

  const statusTimerRef = useRef(null);
  const dragRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const fieldSnapshotRef = useRef(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const nativeRafRef = useRef(null);

  // Pause game CSS animations + JS requestAnimationFrame loops while edit mode is open
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const origRAF = window.requestAnimationFrame.bind(window);
    const origCancelRAF = window.cancelAnimationFrame.bind(window);
    nativeRafRef.current = { raf: origRAF, cancel: origCancelRAF };

    // Use a high sentinel range so fake IDs never collide with native browser rAF IDs (1, 2, 3...)
    let nextFakeId = 0x40000000;
    const queued = new Map();

    window.requestAnimationFrame = (cb) => {
      const id = nextFakeId++;
      queued.set(id, cb);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      if (queued.has(id)) {
        queued.delete(id);
      } else {
        origCancelRAF(id);
      }
    };

    document.documentElement.classList.add('rle-paused');
    document.documentElement.dataset.rleEditing = '1';
    window.dispatchEvent(new CustomEvent('rle:editmode', { detail: { active: true } }));

    return () => {
      document.documentElement.classList.remove('rle-paused');
      delete document.documentElement.dataset.rleEditing;

      // Restore rAF before dispatching so listeners can schedule real frames,
      // while keeping cancelAnimationFrame aware of queued IDs during the event.
      window.requestAnimationFrame = origRAF;
      window.dispatchEvent(new CustomEvent('rle:editmode', { detail: { active: false } }));

      window.cancelAnimationFrame = origCancelRAF;
      nativeRafRef.current = null;

      for (const cb of queued.values()) {
        origRAF(cb);
      }
      queued.clear();
    };
  }, []);

  const flashStatus = useCallback((msg, isError = false) => {
    setStatusMsg({ text: msg, isError });
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => setStatusMsg(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
    };
  }, []);

  // Track live DOM bounding rects for all saved selectors visible on screen + selectedSelector
  useEffect(() => {
    let rafId = 0;
    let lastSig = null;

    const scheduleRaf = (fn) =>
      nativeRafRef.current ? nativeRafRef.current.raf(fn) : window.requestAnimationFrame(fn);
    const cancelRaf = (id) =>
      nativeRafRef.current ? nativeRafRef.current.cancel(id) : window.cancelAnimationFrame(id);

    const measure = () => {
      const seen = new Set();
      const selectors = [];
      for (const sel of Object.keys(layoutRef.current)) {
        if (!seen.has(sel)) {
          seen.add(sel);
          selectors.push(sel);
        }
      }
      if (selectedSelector && !seen.has(selectedSelector)) {
        seen.add(selectedSelector);
        selectors.push(selectedSelector);
      }

      const list = [];
      let selectedStillMounted = !selectedSelector;
      for (const sel of selectors) {
        const el = safeQuery(sel);
        if (!el) continue;
        if (sel === selectedSelector) selectedStillMounted = true;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 && r.height <= 0) continue;
        list.push({
          selector: sel,
          label: getElementLabel(el, sel),
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          area: r.width * r.height,
        });
      }
      if (!selectedStillMounted) {
        setSelectedSelector(null);
      }
      // Render larger items first so smaller/nested items sit on top for clicking
      list.sort((a, b) => b.area - a.area);

      const sig = list
        .map(
          (r) =>
            `${r.selector}:${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`
        )
        .join('|');
      if (sig !== lastSig) {
        lastSig = sig;
        setRects(list);
      }
      rafId = scheduleRaf(measure);
    };

    rafId = scheduleRaf(measure);
    return () => cancelRaf(rafId);
  }, [selectedSelector]);

  // Keyboard nudging & shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }

      if (e.key === 'Escape') {
        setSelectedSelector(null);
        return;
      }

      if (!selectedSelector) return;
      const step = e.shiftKey ? 10 : 1;
      const cur = getItemTransform(selectedSelector);
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateItem(selectedSelector, { x: round1(cur.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateItem(selectedSelector, { x: round1(cur.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateItem(selectedSelector, { y: round1(cur.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateItem(selectedSelector, { y: round1(cur.y + step) });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSelector, getItemTransform, updateItem, undo, setSelectedSelector]);

  const startDrag = useCallback(
    (e, selector, mode, rect) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (document.activeElement && document.activeElement.closest?.('.rle-toolbar')) {
        document.activeElement.blur?.();
      }
      e.preventDefault();
      e.stopPropagation();
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
      setSelectedSelector(selector);
      setHoverRect(null);

      const startT = getItemTransform(selector);
      const { mat: ancestorMat, inv: ancestorInv, det: ancestorDet } = getAncestorMatrix(
        safeQuery(selector)
      );
      const rotSign = ancestorDet < 0 ? -1 : 1;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const startDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));
      const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);

      // Snapshot layout once before drag begins so a single drag = 1 undo step
      const snapshotBefore = {};
      for (const [k, v] of Object.entries(layoutRef.current)) {
        snapshotBefore[k] = { ...v };
      }

      dragRef.current = {
        pointerId: e.pointerId,
        selector,
        mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startT,
        ancestorMat,
        ancestorInv,
        rotSign,
        centerX,
        centerY,
        startDist,
        prevAngle: startAngle,
        accumAngle: 0,
        snapshotBefore,
        moved: false,
      };

      const onPointerMove = (ev) => {
        const d = dragRef.current;
        if (!d || ev.pointerId !== d.pointerId) return;
        if (ev.pointerType === 'mouse' && ev.buttons === 0) {
          onPointerUp(ev);
          return;
        }

        if (!d.moved) {
          const distMoved = Math.hypot(ev.clientX - d.startClientX, ev.clientY - d.startClientY);
          if (d.mode === 'move' && distMoved < DRAG_THRESHOLD_PX) return;
          d.moved = true;
        }

        if (d.mode === 'move') {
          const vpDx = ev.clientX - d.startClientX;
          const vpDy = ev.clientY - d.startClientY;
          let dx = d.ancestorInv.a * vpDx + d.ancestorInv.c * vpDy;
          let dy = d.ancestorInv.b * vpDx + d.ancestorInv.d * vpDy;
          if (ev.shiftKey) {
            if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
            else dx = 0;
          }
          let nextX = round1(d.startT.x + dx);
          const nextY = round1(d.startT.y + dy);

          if (Math.abs(nextX) <= SNAP_CENTER_THRESHOLD) {
            nextX = 0;
            const isAxisAligned =
              Math.abs(d.ancestorMat.b) < 1e-3 && Math.abs(d.ancestorMat.c) < 1e-3;
            setSnapGuideX(isAxisAligned ? d.centerX - d.ancestorMat.a * d.startT.x : null);
          } else {
            setSnapGuideX(null);
          }

          updateItem(d.selector, { x: nextX, y: nextY }, { recordHistory: false });
          setLiveBadge(`X ${nextX}  Y ${nextY}`);
        } else if (d.mode === 'scale') {
          const dist = Math.max(8, Math.hypot(ev.clientX - d.centerX, ev.clientY - d.centerY));
          const ratio = dist / d.startDist;
          let nextScale = round2(Math.max(0.15, Math.min(4, d.startT.scale * ratio)));
          if (ev.shiftKey) {
            nextScale = round2(Math.round(nextScale * 20) / 20);
          }
          updateItem(d.selector, { scale: nextScale }, { recordHistory: false });
          setLiveBadge(`Scale ${nextScale.toFixed(2)}x`);
        } else if (d.mode === 'rotate') {
          const curAngle =
            Math.atan2(ev.clientY - d.centerY, ev.clientX - d.centerX) * (180 / Math.PI);
          let delta = curAngle - d.prevAngle;
          if (delta > 180) delta -= 360;
          else if (delta < -180) delta += 360;
          d.accumAngle += delta * d.rotSign;
          d.prevAngle = curAngle;
          let nextRot = round1(d.startT.rotate + d.accumAngle);
          if (ev.shiftKey) {
            nextRot = Math.round(nextRot / 5) * 5;
          }
          updateItem(d.selector, { rotate: nextRot }, { recordHistory: false });
          setLiveBadge(`Rot ${nextRot}°`);
        }
      };

      const cleanupListeners = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('blur', onPointerUp);
        dragRef.current = null;
      };

      const onPointerUp = (ev) => {
        const d = dragRef.current;
        if (ev && d && ev.pointerId != null && ev.pointerId !== d.pointerId) return;
        cleanupListeners();
        dragCleanupRef.current = null;
        setSnapGuideX(null);
        setLiveBadge(null);
        if (d && d.moved) {
          commitHistorySnapshot(d.snapshotBefore);
        }
      };

      dragCleanupRef.current = cleanupListeners;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('blur', onPointerUp);
    },
    [getItemTransform, setSelectedSelector, updateItem, commitHistorySnapshot]
  );

  const handleRootPointerMove = useCallback(
    (e) => {
      if (dragRef.current) return;
      if (e.target !== e.currentTarget) {
        setHoverRect(null);
        return;
      }
      const el = pickElementAtPoint(e.clientX, e.clientY);
      if (!el) {
        setHoverRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setHoverRect({
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        label: getElementLabel(el),
      });
    },
    []
  );

  const handleRootPointerDown = useCallback(
    (e) => {
      if (e.target !== e.currentTarget) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (document.activeElement && document.activeElement.closest?.('.rle-toolbar')) {
        document.activeElement.blur?.();
      }
      const el = pickElementAtPoint(e.clientX, e.clientY);
      if (!el) {
        setSelectedSelector(null);
        return;
      }
      const existingSel = findMatchingSavedSelector(el, layoutRef.current);
      const sel = existingSel || generateSelector(el);
      if (!sel) {
        setSelectedSelector(null);
        return;
      }
      const r = el.getBoundingClientRect();
      startDrag(e, sel, 'move', {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      });
    },
    [setSelectedSelector, startDrag]
  );

  const handleSelectParent = useCallback(() => {
    if (!selectedSelector) return;
    const el = safeQuery(selectedSelector);
    const parent = getEditableParent(el);
    if (!parent) {
      flashStatus('Already at top-level container');
      return;
    }
    const existingSel = findMatchingSavedSelector(parent, layoutRef.current);
    const sel = existingSel || generateSelector(parent);
    if (sel) {
      setSelectedSelector(sel);
    }
  }, [selectedSelector, setSelectedSelector, flashStatus]);

  const handleSave = async () => {
    try {
      const res = await saveToDisk();
      flashStatus(`Saved → ${res.path || name}`);
    } catch (err) {
      flashStatus(`Save failed: ${err.message}`, true);
    }
  };

  const handleCopyJson = async () => {
    const text = JSON.stringify(exportLayout(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      flashStatus('Copied layout JSON to clipboard');
    } catch {
      flashStatus('Clipboard unavailable (check console)', true);
      // eslint-disable-next-line no-console
      console.log('[LayoutEditor JSON]\n', text);
    }
  };

  const selectedTransform = selectedSelector ? getItemTransform(selectedSelector) : null;
  const selectedEl = selectedSelector ? safeQuery(selectedSelector) : null;
  const canSelectParent = Boolean(selectedEl && getEditableParent(selectedEl));

  const overlay = (
    <div
      className="rle-root"
      onPointerMove={handleRootPointerMove}
      onPointerLeave={() => setHoverRect(null)}
      onPointerDown={handleRootPointerDown}
    >
      {/* Hover preview box for picking any DOM element */}
      {hoverRect && (
        <div
          className={`rle-hover-box ${hoverRect.top < 22 ? 'rle-hover-flip-top' : ''}`}
          style={{
            left: `${hoverRect.left}px`,
            top: `${hoverRect.top}px`,
            width: `${hoverRect.width}px`,
            height: `${hoverRect.height}px`,
          }}
        >
          <span className="rle-hover-label">{hoverRect.label}</span>
        </div>
      )}

      {/* Vertical center snap guide */}
      {snapGuideX !== null && (
        <div className="rle-snap-guide-x" style={{ left: `${snapGuideX}px` }} />
      )}

      {/* Interactive bounding boxes & gizmos for saved + selected elements */}
      {rects.map((rect) => {
        const isSelected = rect.selector === selectedSelector;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
        const nearTop = rect.top < 46;
        const hasBottomRoom = rect.top + rect.height + 46 <= vh;
        const flipRotBottom = nearTop && hasBottomRoom;
        const flipRotInside = nearTop && !hasBottomRoom;
        const badgeInside = flipRotBottom || rect.top + rect.height + 32 > vh;
        const boxClasses = [
          'rle-box',
          isSelected ? 'rle-box-selected' : '',
          flipRotBottom ? 'rle-box-flip-handles' : '',
          flipRotInside ? 'rle-box-rot-inside' : '',
          badgeInside ? 'rle-box-badge-inside' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={rect.selector}
            className={boxClasses}
            style={{
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
            }}
          >
            <span
              className="rle-box-label"
              title="Drag label to move this element"
              onPointerDown={(e) => startDrag(e, rect.selector, 'move', rect)}
            >
              {rect.label}
            </span>

            {isSelected && (
              <>
                {/* Top rotation stem + handle */}
                <div className="rle-rot-stem" />
                <div
                  className="rle-rot-handle"
                  title="Drag to rotate (Shift = 5° snap)"
                  onPointerDown={(e) => startDrag(e, rect.selector, 'rotate', rect)}
                />

                {/* 4 corner scale handles */}
                {['nw', 'ne', 'sw', 'se'].map((corner) => (
                  <div
                    key={corner}
                    className={`rle-corner rle-corner-${corner}`}
                    title="Drag to scale (Shift = 0.05 snap)"
                    onPointerDown={(e) => startDrag(e, rect.selector, 'scale', rect)}
                  />
                ))}

                {liveBadge && <div className="rle-live-badge">{liveBadge}</div>}
              </>
            )}
          </div>
        );
      })}

      {/* Floating Vertical Inspector Sidebar (Right edge by default, dockable Left) */}
      <div
        className={`rle-toolbar ${dockLeft ? 'rle-toolbar-left' : ''} ${
          toolbarCollapsed ? 'rle-toolbar-collapsed' : ''
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="rle-toolbar-header">
          <span className="rle-pill">PAUSED</span>
          <div className="rle-header-actions">
            <button
              type="button"
              className="rle-btn rle-btn-icon"
              onClick={() => setDockLeft((v) => !v)}
              title={dockLeft ? 'Dock bar to right' : 'Dock bar to left'}
            >
              {dockLeft ? '⇥' : '⇤'}
            </button>
            <button
              type="button"
              className="rle-btn rle-btn-icon"
              onClick={() => setToolbarCollapsed((v) => !v)}
              title={toolbarCollapsed ? 'Expand bar' : 'Collapse bar'}
            >
              {toolbarCollapsed ? '▾' : '▴'}
            </button>
            <button
              type="button"
              className="rle-btn rle-btn-icon rle-btn-close"
              onClick={() => setEditMode(false)}
              title="Exit Edit Mode & Resume (Alt+E)"
            >
              ×
            </button>
          </div>
        </div>

        {!toolbarCollapsed && (
          <>
            <select
              className="rle-select"
              value={selectedSelector || ''}
              onChange={(e) => setSelectedSelector(e.target.value || null)}
              aria-label="Select layout element"
            >
              <option value="">
                {rects.length > 0 ? `Pick (${rects.length} active)` : 'Click any element'}
              </option>
              {rects.map((item) => (
                <option key={item.selector} value={item.selector}>
                  {item.label}
                </option>
              ))}
            </select>

            <div className="rle-btn-grid">
              <button
                type="button"
                className="rle-btn"
                onClick={handleSelectParent}
                disabled={!selectedSelector || !canSelectParent}
                title="Select parent container"
              >
                ↑ Parent
              </button>

              <button
                type="button"
                className="rle-btn"
                onClick={undo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
              >
                Undo
              </button>

              <button
                type="button"
                className="rle-btn"
                onClick={() => selectedSelector && resetItem(selectedSelector)}
                disabled={!selectedSelector}
                title="Reset selected element to default"
              >
                Reset
              </button>

              <button type="button" className="rle-btn" onClick={handleCopyJson}>
                Copy
              </button>
            </div>

            {selectedSelector && selectedTransform && (
              <div className="rle-fields">
                {[
                  { key: 'x', label: 'X', value: selectedTransform.x, round: round1 },
                  { key: 'y', label: 'Y', value: selectedTransform.y, round: round1 },
                  {
                    key: 'scale',
                    label: 'Scale',
                    value: selectedTransform.scale,
                    min: 0.1,
                    max: 5,
                    round: round2,
                  },
                  { key: 'rotate', label: 'Rot°', value: selectedTransform.rotate, round: round1 },
                ].map((f) => (
                  <NumericField
                    key={`${selectedSelector}:${f.key}`}
                    label={f.label}
                    value={f.value}
                    min={f.min}
                    max={f.max}
                    round={f.round}
                    onFocusStart={() => {
                      const snap = {};
                      for (const [k, v] of Object.entries(layoutRef.current)) snap[k] = { ...v };
                      fieldSnapshotRef.current = snap;
                    }}
                    onPreview={(val) => {
                      updateItem(selectedSelector, { [f.key]: val }, { recordHistory: false });
                    }}
                    onCommit={(val, didChange) => {
                      updateItem(selectedSelector, { [f.key]: val }, { recordHistory: false });
                      if (didChange && fieldSnapshotRef.current) {
                        commitHistorySnapshot(fieldSnapshotRef.current);
                      }
                      fieldSnapshotRef.current = null;
                    }}
                    onRevert={(origVal) => {
                      updateItem(selectedSelector, { [f.key]: origVal }, { recordHistory: false });
                      fieldSnapshotRef.current = null;
                    }}
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              className="rle-btn rle-btn-primary rle-btn-save"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
          </>
        )}

        {statusMsg && (
          <div className={`rle-status ${statusMsg.isError ? 'rle-status-error' : ''}`}>
            {statusMsg.text}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(overlay, document.body);
}
