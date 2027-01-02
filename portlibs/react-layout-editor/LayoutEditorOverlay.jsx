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
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const nativeRafRef = useRef(null);

  // Pause game CSS animations + JS requestAnimationFrame loops while edit mode is open
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const origRAF = window.requestAnimationFrame.bind(window);
    const origCancelRAF = window.cancelAnimationFrame.bind(window);
    nativeRafRef.current = { raf: origRAF, cancel: origCancelRAF };

    let nextFakeId = 1;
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
      window.requestAnimationFrame = origRAF;
      window.cancelAnimationFrame = origCancelRAF;
      nativeRafRef.current = null;

      document.documentElement.classList.remove('rle-paused');
      delete document.documentElement.dataset.rleEditing;
      window.dispatchEvent(new CustomEvent('rle:editmode', { detail: { active: false } }));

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
      for (const sel of selectors) {
        const el = safeQuery(sel);
        if (!el) continue;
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
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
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
      e.preventDefault();
      e.stopPropagation();
      setSelectedSelector(selector);
      setHoverRect(null);

      const startT = getItemTransform(selector);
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
        selector,
        mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startT,
        centerX,
        centerY,
        startDist,
        startAngle,
        snapshotBefore,
        moved: false,
      };

      const onPointerMove = (ev) => {
        const d = dragRef.current;
        if (!d) return;

        if (!d.moved) {
          const distMoved = Math.hypot(ev.clientX - d.startClientX, ev.clientY - d.startClientY);
          if (d.mode === 'move' && distMoved < DRAG_THRESHOLD_PX) return;
          d.moved = true;
        }

        if (d.mode === 'move') {
          let dx = ev.clientX - d.startClientX;
          let dy = ev.clientY - d.startClientY;
          if (ev.shiftKey) {
            if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
            else dx = 0;
          }
          let nextX = round1(d.startT.x + dx);
          const nextY = round1(d.startT.y + dy);

          if (Math.abs(nextX) <= SNAP_CENTER_THRESHOLD) {
            nextX = 0;
            setSnapGuideX(d.centerX - d.startT.x);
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
          let nextRot = round1(d.startT.rotate + (curAngle - d.startAngle));
          if (ev.shiftKey) {
            nextRot = Math.round(nextRot / 5) * 5;
          }
          updateItem(d.selector, { rotate: nextRot }, { recordHistory: false });
          setLiveBadge(`Rot ${nextRot}°`);
        }
      };

      const onPointerUp = () => {
        const d = dragRef.current;
        dragRef.current = null;
        setSnapGuideX(null);
        setLiveBadge(null);
        if (d && d.moved) {
          commitHistorySnapshot(d.snapshotBefore);
        }
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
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
          className="rle-hover-box"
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
        return (
          <div
            key={rect.selector}
            className={`rle-box ${isSelected ? 'rle-box-selected' : ''}`}
            style={{
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
            }}
            onPointerDown={(e) => startDrag(e, rect.selector, 'move', rect)}
          >
            <span className="rle-box-label">{rect.label}</span>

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
                <label className="rle-field">
                  <span>X</span>
                  <input
                    type="number"
                    step="1"
                    value={selectedTransform.x}
                    onChange={(e) =>
                      updateItem(selectedSelector, { x: round1(parseFloat(e.target.value) || 0) })
                    }
                  />
                </label>
                <label className="rle-field">
                  <span>Y</span>
                  <input
                    type="number"
                    step="1"
                    value={selectedTransform.y}
                    onChange={(e) =>
                      updateItem(selectedSelector, { y: round1(parseFloat(e.target.value) || 0) })
                    }
                  />
                </label>
                <label className="rle-field">
                  <span>Scale</span>
                  <input
                    type="number"
                    step="0.02"
                    min="0.1"
                    max="5"
                    value={selectedTransform.scale}
                    onChange={(e) =>
                      updateItem(selectedSelector, {
                        scale: round2(Math.max(0.1, parseFloat(e.target.value) || 1)),
                      })
                    }
                  />
                </label>
                <label className="rle-field">
                  <span>Rot°</span>
                  <input
                    type="number"
                    step="1"
                    value={selectedTransform.rotate}
                    onChange={(e) =>
                      updateItem(selectedSelector, {
                        rotate: round1(parseFloat(e.target.value) || 0),
                      })
                    }
                  />
                </label>
              </div>
            )}

            <button
              type="button"
              className="rle-btn rle-btn-primary rle-btn-save"
              onClick={handleSave}
            >
              Save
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
