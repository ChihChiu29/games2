import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayoutEditor } from './LayoutProvider.jsx';
import './editor.css';

const SNAP_CENTER_THRESHOLD = 6;

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function LayoutEditorOverlay() {
  const ctx = useLayoutEditor();
  const {
    name,
    layout,
    selectedId,
    setSelectedId,
    setEditMode,
    canUndo,
    itemsRef,
    registryVersion,
    getItemTransform,
    updateItem,
    commitHistorySnapshot,
    resetItem,
    undo,
    exportLayout,
    saveToDisk,
  } = ctx;

  const [rects, setRects] = useState([]);
  const [snapGuideX, setSnapGuideX] = useState(null);
  const [liveBadge, setLiveBadge] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [dockBottom, setDockBottom] = useState(false);

  const statusTimerRef = useRef(null);
  const dragRef = useRef(null);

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

  // Track live DOM bounding rects via rAF (only updates state when geometry actually changes)
  useEffect(() => {
    let rafId = 0;
    let lastSig = '';

    const measure = () => {
      const list = [];
      for (const item of itemsRef.current.values()) {
        const el = item.getElement();
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 && r.height <= 0) continue;
        list.push({
          id: item.id,
          label: item.label,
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
            `${r.id}:${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`
        )
        .join('|');
      if (sig !== lastSig) {
        lastSig = sig;
        setRects(list);
      }
      rafId = requestAnimationFrame(measure);
    };

    rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, [itemsRef, registryVersion]);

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
        setSelectedId(null);
        return;
      }

      if (!selectedId) return;
      const step = e.shiftKey ? 10 : 1;
      const cur = getItemTransform(selectedId);
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateItem(selectedId, { x: round1(cur.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateItem(selectedId, { x: round1(cur.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateItem(selectedId, { y: round1(cur.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateItem(selectedId, { y: round1(cur.y + step) });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, getItemTransform, updateItem, undo, setSelectedId]);

  const startDrag = useCallback(
    (e, id, mode, rect) => {
      e.preventDefault();
      e.stopPropagation();
      setSelectedId(id);

      const startT = getItemTransform(id);
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const startDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));
      const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);

      // Snapshot layout once before drag begins so a single drag = 1 undo step
      const snapshotBefore = {};
      for (const [k, v] of Object.entries(layout)) {
        snapshotBefore[k] = { ...v };
      }

      dragRef.current = {
        id,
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
        d.moved = true;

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

          updateItem(d.id, { x: nextX, y: nextY }, { recordHistory: false });
          setLiveBadge(`X ${nextX}  Y ${nextY}`);
        } else if (d.mode === 'scale') {
          const dist = Math.max(8, Math.hypot(ev.clientX - d.centerX, ev.clientY - d.centerY));
          const ratio = dist / d.startDist;
          let nextScale = round2(Math.max(0.15, Math.min(4, d.startT.scale * ratio)));
          if (ev.shiftKey) {
            nextScale = round2(Math.round(nextScale * 20) / 20);
          }
          updateItem(d.id, { scale: nextScale }, { recordHistory: false });
          setLiveBadge(`Scale ${nextScale.toFixed(2)}x`);
        } else if (d.mode === 'rotate') {
          const curAngle =
            Math.atan2(ev.clientY - d.centerY, ev.clientX - d.centerX) * (180 / Math.PI);
          let nextRot = round1(d.startT.rotate + (curAngle - d.startAngle));
          if (ev.shiftKey) {
            nextRot = Math.round(nextRot / 5) * 5;
          }
          updateItem(d.id, { rotate: nextRot }, { recordHistory: false });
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
    [getItemTransform, layout, setSelectedId, updateItem, commitHistorySnapshot]
  );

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

  const selectedTransform = selectedId ? getItemTransform(selectedId) : null;
  const itemEntries = Array.from(itemsRef.current.values());

  const overlay = (
    <div
      className="rle-root"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          setSelectedId(null);
        }
      }}
    >
      {/* Vertical center snap guide */}
      {snapGuideX !== null && (
        <div className="rle-snap-guide-x" style={{ left: `${snapGuideX}px` }} />
      )}

      {/* Interactive bounding boxes & gizmos */}
      {rects.map((rect) => {
        const isSelected = rect.id === selectedId;
        return (
          <div
            key={rect.id}
            className={`rle-box ${isSelected ? 'rle-box-selected' : ''}`}
            style={{
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
            }}
            onPointerDown={(e) => startDrag(e, rect.id, 'move', rect)}
          >
            <span className="rle-box-label">{rect.label}</span>

            {isSelected && (
              <>
                {/* Top rotation stem + handle */}
                <div className="rle-rot-stem" />
                <div
                  className="rle-rot-handle"
                  title="Drag to rotate (Shift = 5° snap)"
                  onPointerDown={(e) => startDrag(e, rect.id, 'rotate', rect)}
                />

                {/* 4 corner scale handles */}
                {['nw', 'ne', 'sw', 'se'].map((corner) => (
                  <div
                    key={corner}
                    className={`rle-corner rle-corner-${corner}`}
                    title="Drag to scale (Shift = 0.05 snap)"
                    onPointerDown={(e) => startDrag(e, rect.id, 'scale', rect)}
                  />
                ))}

                {liveBadge && <div className="rle-live-badge">{liveBadge}</div>}
              </>
            )}
          </div>
        );
      })}

      {/* Floating Inspector Toolbar */}
      <div
        className={`rle-toolbar ${dockBottom ? 'rle-toolbar-bottom' : ''} ${
          toolbarCollapsed ? 'rle-toolbar-collapsed' : ''
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="rle-toolbar-row">
          <span className="rle-pill">EDIT: {name}</span>

          <select
            className="rle-select"
            value={selectedId || ''}
            onChange={(e) => setSelectedId(e.target.value || null)}
            aria-label="Select layout element"
          >
            <option value="">-- Select element ({itemEntries.length}) --</option>
            {itemEntries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} ({item.id})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="rle-btn"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>

          {selectedId && (
            <button
              type="button"
              className="rle-btn"
              onClick={() => resetItem(selectedId)}
              title="Reset selected item to 0/1/0"
            >
              Reset
            </button>
          )}

          <button type="button" className="rle-btn" onClick={handleCopyJson}>
            Copy
          </button>

          <button type="button" className="rle-btn rle-btn-primary" onClick={handleSave}>
            Save
          </button>

          <button
            type="button"
            className="rle-btn"
            onClick={() => setDockBottom((v) => !v)}
            title={dockBottom ? 'Dock toolbar to top' : 'Dock toolbar to bottom'}
          >
            {dockBottom ? '⤒' : '⤓'}
          </button>

          <button
            type="button"
            className="rle-btn"
            onClick={() => setToolbarCollapsed((v) => !v)}
            title={toolbarCollapsed ? 'Expand inspector' : 'Collapse inspector'}
          >
            {toolbarCollapsed ? '▾' : '▴'}
          </button>

          <button
            type="button"
            className="rle-btn rle-btn-close"
            onClick={() => setEditMode(false)}
            title="Exit Edit Mode (Alt+E to reopen)"
          >
            ×
          </button>
        </div>

        {!toolbarCollapsed && selectedId && selectedTransform && (
          <div className="rle-toolbar-row rle-fields">
            <label className="rle-field">
              <span>X</span>
              <input
                type="number"
                step="1"
                value={selectedTransform.x}
                onChange={(e) =>
                  updateItem(selectedId, { x: round1(parseFloat(e.target.value) || 0) })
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
                  updateItem(selectedId, { y: round1(parseFloat(e.target.value) || 0) })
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
                  updateItem(selectedId, {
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
                  updateItem(selectedId, { rotate: round1(parseFloat(e.target.value) || 0) })
                }
              />
            </label>
          </div>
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
