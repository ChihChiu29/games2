import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { isCardInClassPool } from '../../engine/cards';
import {
  BOSS_FOG_WARNING_RADIUS,
  BOSS_TRIGGER_RADIUS,
  ELITE_TRIGGER_RADIUS,
  ENEMY_TRIGGER_RADIUS,
  FOG_LANTERN_RADIUS,
  POI_INTERACT_RADIUS,
  POI_TRIGGER_RADIUS,
  getBlockingRegionGate,
  getNearbyInteractableNode,
  getNearbyInteractableProp,
  isRoadsidePropDiscovered,
} from '../../engine/game';
import { REGION_GATE_BOSS } from '../../engine/mapGen';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, MapNode } from '../../engine/types';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  resolveWorldMovement,
} from '../../engine/worldCollisionData';
import { getEnemyArt, getEnemySpriteScale, getHeroArt, getHeroSpriteScale } from '../artMap';
import { computeStandeePlacement } from '../standeeFootMetrics';
import {
  ArchitecturalStructure3D,
  CONTINENT_3D_STRUCTURES,
  PoiStructure3D,
  ROADSIDE_INTERACTABLE_PROPS,
  RoadsidePropStructure3D,
  type RoadsidePropDef,
} from '../components/LandmarkStructure3D';
import {
  ChestIcon,
  CoinBagIcon,
  CompassIcon,
  CrossedSwordsIcon,
  CrownIcon,
  FlameIcon,
  ShrineIcon,
  SkullIcon,
  SwordIcon,
} from '../components/GameIcons';

interface WorldMapScreenProps {
  state: GameState;
  registry: ContentRegistry;
  modalOpen?: boolean;
  onMovePosition: (x: number, y: number) => void;
  onInteractNode: (nodeId: string) => void;
  onInteractProp?: (propId: string) => void;
}

const GAMING_ZOOM = 1.72;
const OVERVIEW_ZOOM = 0.255;
const HERO_SPEED = 165; // world units per second (~40% slower measured exploration pace)

const CONTINENT_LABELS = [
  { idx: 0, label: 'I. Ashen Outskirts', short: 'I', cx: 920, cy: 1980, lx: 880, ly: 2480 },
  { idx: 1, label: 'II. Bramble Catacombs', short: 'II', cx: 1000, cy: 860, lx: 1020, ly: 320 },
  { idx: 2, label: 'III. Drowned Belfry', short: 'III', cx: 2300, cy: 740, lx: 2300, ly: 220 },
  { idx: 3, label: 'IV. The Mires & Chitin', short: 'IV', cx: 3640, cy: 860, lx: 3640, ly: 290 },
  { idx: 4, label: 'V. Pale Citadel', short: 'V', cx: 3740, cy: 1960, lx: 3740, ly: 2510 },
  { idx: 5, label: 'VI. The Crimson Sanctum', short: 'VI', cx: 2020, cy: 2060, lx: 2020, ly: 2540 },
];

function MapNodeGlyph({ type, size, color }: { type: MapNode['type']; size: number; color: string }) {
  const style = { color };
  switch (type) {
    case 'bonfire':
      return <FlameIcon size={size} style={style} />;
    case 'minion':
      return <CrossedSwordsIcon size={size} style={style} />;
    case 'elite':
      return <SkullIcon size={size} style={style} />;
    case 'boss':
      return <CrownIcon size={size} style={style} />;
    case 'shop':
      return <CoinBagIcon size={size} style={style} />;
    case 'event':
      return <ShrineIcon size={size} style={style} />;
    case 'treasure':
      return <ChestIcon size={size} style={style} />;
  }
}

const NODE_INK_COLORS: Record<MapNode['type'], string> = {
  bonfire: '#e8681c',
  minion: '#3a2416',
  elite: '#821c1a',
  boss: '#a81818',
  shop: '#b87d1a',
  event: '#5a3d7d',
  treasure: '#c48618',
};

function interactLabelFor(node: MapNode): string {
  switch (node.type) {
    case 'bonfire':
      return `Rest at ${node.name}`;
    case 'shop':
      return `Open ${node.name}`;
    case 'event':
      return `Inspect ${node.name}`;
    case 'treasure':
      return `Open ${node.name}`;
    default:
      return node.name;
  }
}

export function WorldMapScreen({
  state,
  registry,
  modalOpen = false,
  onMovePosition,
  onInteractNode,
  onInteractProp,
}: WorldMapScreenProps) {
  const isDev = state.gameMode === 'dev';

  // Camera mode: 'gaming' (2.5D tilted close-up following hero) or 'overview' (flat full-continent atlas)
  const [viewMode, setViewMode] = useState<'gaming' | 'overview'>('gaming');
  const [devCam, setDevCam] = useState<{ cx: number; cy: number; zoom: number; freePan: boolean }>({
    cx: state.playerX,
    cy: state.playerY,
    zoom: GAMING_ZOOM,
    freePan: false,
  });

  // Live 60 FPS hero position (synced cleanly to GameState)
  const [heroPos, setHeroPos] = useState<{
    x: number;
    y: number;
    facingLeft: boolean;
    walking: boolean;
  }>({
    x: state.playerX,
    y: state.playerY,
    facingLeft: false,
    walking: false,
  });

  const heroPosRef = useRef(heroPos);
  heroPosRef.current = heroPos;
  const lastCommittedRef = useRef<{ x: number; y: number }>({
    x: state.playerX,
    y: state.playerY,
  });
  const allNodes = useMemo(() => Object.values(state.map.nodes), [state.map.nodes]);
  const allNodesRef = useRef(allNodes);
  allNodesRef.current = allNodes;
  const stateRef = useRef(state);
  stateRef.current = state;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  // Sync heroPos when state teleports (bonfire warp, respawn, dev click)
  useEffect(() => {
    const dist = Math.hypot(state.playerX - heroPosRef.current.x, state.playerY - heroPosRef.current.y);
    if (dist > 120) {
      const next = { ...heroPosRef.current, x: state.playerX, y: state.playerY, walking: false };
      heroPosRef.current = next;
      lastCommittedRef.current = { x: state.playerX, y: state.playerY };
      setHeroPos(next);
      setDevCam((prev) => ({ ...prev, cx: state.playerX, cy: state.playerY, freePan: false }));
    }
  }, [state.playerX, state.playerY]);

  // Flush live heroPos to engine state before interacting so NORMAL-mode range checks never miss
  const triggerInteract = useCallback(
    (nodeId: string) => {
      const cur = heroPosRef.current;
      if (Math.hypot(cur.x - lastCommittedRef.current.x, cur.y - lastCommittedRef.current.y) > 1) {
        lastCommittedRef.current = { x: cur.x, y: cur.y };
        onMovePosition(cur.x, cur.y);
      }
      onInteractNode(nodeId);
    },
    [onMovePosition, onInteractNode],
  );

  const triggerInteractProp = useCallback(
    (propId: string) => {
      if (!onInteractProp) return;
      const cur = heroPosRef.current;
      if (Math.hypot(cur.x - lastCommittedRef.current.x, cur.y - lastCommittedRef.current.y) > 1) {
        lastCommittedRef.current = { x: cur.x, y: cur.y };
        onMovePosition(cur.x, cur.y);
      }
      onInteractProp(propId);
    },
    [onMovePosition, onInteractProp],
  );

  // Input state: WASD / Arrow keys + Virtual Thumbstick
  const keysRef = useRef<Set<string>>(new Set());
  const stickVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const stickOriginRef = useRef<{ cx: number; cy: number; pointerId: number | null }>({
    cx: 0,
    cy: 0,
    pointerId: null,
  });
  const [showVirtualPad, setShowVirtualPad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [inspectedPropId, setInspectedPropId] = useState<string | null>(null);
  const panRef = useRef<{ active: boolean; sx: number; sy: number; scx: number; scy: number; moved: boolean }>({
    active: false,
    sx: 0,
    sy: 0,
    scx: 0,
    scy: 0,
    moved: false,
  });

  // Nearby friendly POI or interactive roadside prop for contextual [E] / Interact button
  const nearbyInteractable = useMemo(() => {
    const virtualState: GameState = {
      ...state,
      playerX: heroPos.x,
      playerY: heroPos.y,
    };
    return getNearbyInteractableNode(virtualState);
  }, [state, heroPos.x, heroPos.y]);

  const nearbyInteractableProp = useMemo(() => {
    if (nearbyInteractable) return null;
    const virtualState: GameState = {
      ...state,
      playerX: heroPos.x,
      playerY: heroPos.y,
    };
    return getNearbyInteractableProp(virtualState);
  }, [state, heroPos.x, heroPos.y, nearbyInteractable]);

  const toggleViewMode = useCallback(() => {
    setViewMode((cur) => {
      const next = cur === 'gaming' ? 'overview' : 'gaming';
      if (isDev) {
        setDevCam(() =>
          next === 'overview'
            ? { cx: WORLD_WIDTH / 2, cy: WORLD_HEIGHT / 2, zoom: OVERVIEW_ZOOM, freePan: true }
            : { cx: heroPosRef.current.x, cy: heroPosRef.current.y, zoom: GAMING_ZOOM, freePan: false },
        );
      }
      return next;
    });
  }, [isDev]);

  // Clear any held movement keys/thumbstick immediately when a modal overlay opens
  useEffect(() => {
    if (modalOpen) {
      keysRef.current.clear();
      stickVecRef.current = { x: 0, y: 0 };
      setStickKnob({ x: 0, y: 0, active: false });
      if (heroPosRef.current.walking) {
        const stopped = { ...heroPosRef.current, walking: false };
        heroPosRef.current = stopped;
        setHeroPos(stopped);
      }
    }
  }, [modalOpen]);

  // Keyboard listener: WASD / Arrows, [E]/Space to interact, [M] to toggle Gaming/Overview
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpenRef.current) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        e.preventDefault();
        // If walking in overview mode, smoothly snap back to gaming mode
        setViewMode('gaming');
        setDevCam((prev) => (prev.freePan ? { ...prev, freePan: false } : prev));
      } else if (k === 'm') {
        e.preventDefault();
        toggleViewMode();
      } else if (k === 'e' || k === 'enter' || k === ' ') {
        if (
          (k === 'enter' || k === ' ') &&
          (e.target as HTMLElement | null)?.closest('button, a, input, select, textarea, [role="button"]')
        ) {
          return;
        }
        const virtualForKey: GameState = {
          ...stateRef.current,
          playerX: heroPosRef.current.x,
          playerY: heroPosRef.current.y,
        };
        const near = getNearbyInteractableNode(virtualForKey);
        if (near) {
          e.preventDefault();
          triggerInteract(near.id);
        } else {
          const nearProp = getNearbyInteractableProp(virtualForKey);
          if (nearProp) {
            e.preventDefault();
            triggerInteractProp(nearProp.id);
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
      stickVecRef.current = { x: 0, y: 0 };
      setStickKnob({ x: 0, y: 0, active: false });
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [triggerInteract, triggerInteractProp, toggleViewMode]);

  // 60 FPS Free-Roam Movement & Collision Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastGateToastAt = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (modalOpenRef.current) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      let vx = stickVecRef.current.x;
      let vy = stickVecRef.current.y;
      const keys = keysRef.current;
      if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
      if (keys.has('d') || keys.has('arrowright')) vx += 1;
      if (keys.has('w') || keys.has('arrowup')) vy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) vy += 1;

      const mag = Math.hypot(vx, vy);
      if (mag > 0.06) {
        const nx = vx / Math.max(1, mag);
        const ny = vy / Math.max(1, mag);
        const cur = heroPosRef.current;
        const s = stateRef.current;
        const rawStep = resolveWorldMovement(cur.x, cur.y, nx * HERO_SPEED * dt, ny * HERO_SPEED * dt, 14);
        let step = rawStep;

        if (s.gameMode !== 'dev') {
          const curGate = getBlockingRegionGate(s, cur.x, cur.y);
          const nextGate = getBlockingRegionGate(s, rawStep.x, rawStep.y);
          if (nextGate && nextGate.id !== curGate?.id) {
            // Try axis-sliding along the spectral region border before stopping
            const slideX = resolveWorldMovement(cur.x, cur.y, nx * HERO_SPEED * dt, 0, 14);
            const slideY = resolveWorldMovement(cur.x, cur.y, 0, ny * HERO_SPEED * dt, 14);
            const gateX = getBlockingRegionGate(s, slideX.x, slideX.y);
            const gateY = getBlockingRegionGate(s, slideY.x, slideY.y);
            if (slideX.moved && (!gateX || gateX.id === curGate?.id)) {
              step = slideX;
            } else if (slideY.moved && (!gateY || gateY.id === curGate?.id)) {
              step = slideY;
            } else {
              step = { x: cur.x, y: cur.y, moved: false };
            }
            if (now - lastGateToastAt > 1600) {
              lastGateToastAt = now;
              onMovePosition(rawStep.x, rawStep.y);
            }
          }
        }

        const facingLeft = nx < -0.05 ? true : nx > 0.05 ? false : cur.facingLeft;
        const nextWalking = step.moved;

        if (step.moved || nextWalking !== cur.walking || facingLeft !== cur.facingLeft) {
          const updated = { x: step.x, y: step.y, facingLeft, walking: nextWalking };
          heroPosRef.current = updated;
          setHeroPos(updated);

          // Check if we crossed a hostile trigger, undiscovered POI, bonfire kindle, bloodstain, or moved >= 48 world units
          const movedSinceCommit = Math.hypot(
            step.x - lastCommittedRef.current.x,
            step.y - lastCommittedRef.current.y,
          );
          let needsImmediateCommit = movedSinceCommit >= 48;
          if (!needsImmediateCommit) {
            for (const n of allNodesRef.current) {
              const d = Math.hypot(n.x - step.x, n.y - step.y);
              if (n.type === 'bonfire' && !n.lit && d <= POI_TRIGGER_RADIUS + 2) {
                needsImmediateCommit = true;
                break;
              }
              if (
                ((n.type === 'event' && n.active && !n.cleared) ||
                  (n.type === 'treasure' && n.active && !n.cleared) ||
                  (n.type === 'shop' && !n.discovered)) &&
                d <= POI_TRIGGER_RADIUS + 2
              ) {
                needsImmediateCommit = true;
                break;
              }
              if (s.bloodstain && s.bloodstain.nodeId === n.id && d <= 65) {
                needsImmediateCommit = true;
                break;
              }
              if ((n.type === 'minion' || n.type === 'elite' || n.type === 'boss') && n.active) {
                const tr =
                  n.type === 'boss'
                    ? BOSS_TRIGGER_RADIUS
                    : n.type === 'elite'
                      ? ELITE_TRIGGER_RADIUS
                      : ENEMY_TRIGGER_RADIUS;
                if (d <= tr + 2) {
                  needsImmediateCommit = true;
                  break;
                }
              }
            }
          }
          if (needsImmediateCommit) {
            lastCommittedRef.current = { x: step.x, y: step.y };
            onMovePosition(step.x, step.y);
          }
        }
      } else if (heroPosRef.current.walking) {
        const stopped = { ...heroPosRef.current, walking: false };
        heroPosRef.current = stopped;
        setHeroPos(stopped);
        if (
          Math.hypot(
            stopped.x - lastCommittedRef.current.x,
            stopped.y - lastCommittedRef.current.y,
          ) > 2
        ) {
          lastCommittedRef.current = { x: stopped.x, y: stopped.y };
          onMovePosition(stopped.x, stopped.y);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onMovePosition]);

  // Virtual Thumbstick handlers
  const handleStickDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginRef.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setViewMode('gaming');
    setDevCam((prev) => (prev.freePan ? { ...prev, freePan: false } : prev));
    updateStickFromClient(e.clientX, e.clientY);
  };

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const maxR = 44;
    const dx = clientX - stickOriginRef.current.cx;
    const dy = clientY - stickOriginRef.current.cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0 ? Math.sin(ang) * clamped : 0;
    stickVecRef.current = { x: kx / maxR, y: ky / maxR };
    setStickKnob({ x: kx, y: ky, active: true });
  };

  const handleStickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickOriginRef.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickOriginRef.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    stickOriginRef.current.pointerId = null;
    stickVecRef.current = { x: 0, y: 0 };
    setStickKnob({ x: 0, y: 0, active: false });
  };

  // Pan & Zoom handlers
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDev) return; // Normal mode uses strict Gaming / Overview camera
    panRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      scx: devCam.freePan ? devCam.cx : heroPos.x,
      scy: devCam.freePan ? devCam.cy : heroPos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDev || !panRef.current.active) return;
    const dx = e.clientX - panRef.current.sx;
    const dy = e.clientY - panRef.current.sy;
    if (Math.hypot(dx, dy) > 6) panRef.current.moved = true;
    const scale = 1.25 / devCam.zoom;
    setDevCam((prev) => ({
      ...prev,
      freePan: true,
      cx: Math.max(200, Math.min(WORLD_WIDTH - 200, panRef.current.scx - dx * scale)),
      cy: Math.max(180, Math.min(WORLD_HEIGHT - 180, panRef.current.scy - dy * scale)),
    }));
  };

  const panResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (panResetTimerRef.current !== null) {
        window.clearTimeout(panResetTimerRef.current);
      }
    };
  }, []);

  const handlePointerUp = () => {
    panRef.current.active = false;
    if (panResetTimerRef.current !== null) {
      window.clearTimeout(panResetTimerRef.current);
    }
    panResetTimerRef.current = window.setTimeout(() => {
      panResetTimerRef.current = null;
      panRef.current.moved = false;
    }, 30);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (isDev) {
      // DEV mode: free smooth mouse-wheel zoom in/out!
      const factor = e.deltaY > 0 ? 0.86 : 1.16;
      setDevCam((prev) => {
        const nextZoom = Math.max(OVERVIEW_ZOOM, Math.min(2.6, Number((prev.zoom * factor).toFixed(3))));
        return { ...prev, zoom: nextZoom };
      });
    } else {
      // NORMAL mode: strictly 2 modes — Gaming Mode (zoomed in) vs Overview Mode (zoomed out)
      if (e.deltaY > 12) setViewMode('overview');
      else if (e.deltaY < -12) setViewMode('gaming');
    }
  };

  // Compute effective camera (cx, cy, zoom) and 2.5D tabletop tilt state
  const effectiveZoom = isDev
    ? devCam.zoom
    : viewMode === 'overview'
      ? OVERVIEW_ZOOM
      : GAMING_ZOOM;
  const isOverview = effectiveZoom <= 0.48;
  const is25D = effectiveZoom >= 0.82;

  const camCx = isOverview
    ? WORLD_WIDTH / 2
    : isDev && devCam.freePan
      ? devCam.cx
      : heroPos.x;
  const camCy = isOverview
    ? WORLD_HEIGHT / 2
    : isDev && devCam.freePan
      ? devCam.cy
      : heroPos.y;

  const vw = 1156 / effectiveZoom;
  const vh = 620 / effectiveZoom;
  const vx = camCx - vw / 2;
  const vy = camCy - vh / 2;

  // Filter visible POIs:
  // - ALL discovered/visited/cleared POIs (minions, elites, bosses, events, treasures, shops, bonfires)
  //   remain on the map as a permanent record (greyed-out when inactive/cleared).
  // - In normal mode, strictly show ONLY discovered/visited/lit/cleared POIs (zero preview icons before discovery!).
  const visibleNodes = useMemo(() => {
    return allNodes
      .filter((n) => {
        if (isDev) return true;
        return Boolean(n.discovered || n.visited || n.lit || n.cleared);
      })
      .sort((a, b) => a.y - b.y); // Y-sort for natural 2.5D depth layering!
  }, [allNodes, isDev]);

  const { bossesSlainCount, totalBossesCount, litBonfiresCount } = useMemo(() => {
    let bossesSlain = 0;
    let totalBosses = 0;
    let litBonfires = 0;
    for (const n of allNodes) {
      if (n.type === 'boss') {
        totalBosses += 1;
        if (n.cleared) bossesSlain += 1;
      } else if (n.type === 'bonfire' && n.lit) {
        litBonfires += 1;
      }
    }
    return { bossesSlainCount: bossesSlain, totalBossesCount: totalBosses, litBonfiresCount: litBonfires };
  }, [allNodes]);

  // Memoize ALL active bosses for the swirling boss fog curtain (the sole exception to zero-preview:
  // boss arenas are surrounded by atmospheric fog once your lantern nears them, while the boss icon itself stays hidden until triggered!)
  const activeBossNodes = useMemo(
    () => allNodes.filter((n) => n.type === 'boss' && n.active),
    [allNodes],
  );

  // Pre-sorted monumental regional landmarks (rendered beneath Fog of War so undiscovered backdrops stay hidden)
  const sortedLandmarkStructures = useMemo(() => {
    if (isOverview) return [];
    return [...CONTINENT_3D_STRUCTURES]
      .sort((a, b) => a.y - b.y)
      .map((prop) => <ArchitecturalStructure3D key={prop.id} prop={prop} />);
  }, [isOverview]);

  // Entered regions for Fog-of-War boss monument silhouette anticipation (Region 0 always entered;
  // other regions enter once their gate boss is slain or any node inside them is discovered)
  const enteredAreas = useMemo(() => {
    const areas = new Set<number>([0]);
    for (const [areaStr, bossId] of Object.entries(REGION_GATE_BOSS)) {
      if (state.map.nodes[bossId]?.cleared) areas.add(Number(areaStr));
    }
    for (const n of allNodes) {
      if (n.discovered && typeof n.areaIndex === 'number') areas.add(n.areaIndex);
    }
    return areas;
  }, [allNodes, state.map.nodes]);

  const bossFogSilhouettes = useMemo(() => {
    if (isOverview || isDev) return [];
    return CONTINENT_3D_STRUCTURES.filter(
      (prop) =>
        prop.bossId &&
        typeof prop.areaIndex === 'number' &&
        enteredAreas.has(prop.areaIndex) &&
        !state.map.nodes[prop.bossId]?.discovered,
    )
      .sort((a, b) => a.y - b.y)
      .map((prop) => (
        <ArchitecturalStructure3D key={`sil_${prop.id}`} prop={prop} opacity={0.26} />
      ));
  }, [enteredAreas, isDev, isOverview, state.map.nodes]);

  const gateBossIdSet = useMemo(
    () => new Set<string>([...Object.values(REGION_GATE_BOSS), 'gl_doormaker_gate']),
    [],
  );

  // Discovered interactive roadside cardboard props (hidden in overview & behind unexplored Fog of War)
  const interactedPropSet = useMemo(
    () => new Set(state.interactedPropIds ?? []),
    [state.interactedPropIds],
  );
  const visibleRoadsideProps = useMemo(() => {
    if (isOverview) return [];
    return ROADSIDE_INTERACTABLE_PROPS.filter((p) => isRoadsidePropDiscovered(state, p)).sort(
      (a, b) => a.y - b.y,
    );
  }, [isOverview, state]);

  // Memoize static explored Fog-of-War cutout circles (twilight veil so explored paths stay moody while live lantern & lit braziers glow brightly)
  const staticExploredFogCircles = useMemo(
    () =>
      state.exploredFog.map((c, idx) => (
        <circle
          key={idx}
          cx={c.x}
          cy={c.y}
          r={Math.min(c.r, 520)}
          fill="url(#fogExploredCutout)"
        />
      )),
    [state.exploredFog],
  );

  // Memoize glowing Spectral Mist barriers across locked region passes (vanish when gate boss is cleared)
  const lockedGateBarriers = useMemo(() => {
    const barriers: Array<{
      id: string;
      bossName: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      mx: number;
      my: number;
    }> = [];
    const addBarrier = (id: string, from: MapNode, to: MapNode, bossName: string, halfWidth = 68) => {
      const mx = (from.x + to.x) * 0.5;
      const my = (from.y + to.y) * 0.5;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const px = (-dy / len) * halfWidth;
      const py = (dx / len) * halfWidth;
      barriers.push({ id, bossName, x1: mx - px, y1: my - py, x2: mx + px, y2: my + py, mx, my });
    };

    for (const [areaStr, bossId] of Object.entries(REGION_GATE_BOSS)) {
      const targetArea = Number(areaStr);
      const bossNode = state.map.nodes[bossId];
      if (!bossNode || bossNode.cleared) continue;
      const nextNode = bossNode.connections
        .map((cid) => state.map.nodes[cid])
        .find((n) => n && n.areaIndex === targetArea);
      if (nextNode) {
        addBarrier(`gate_${bossId}`, bossNode, nextNode, bossNode.name);
      }
    }
    const heartNode = state.map.nodes.gl_corrupt_heart;
    const doorBoss = heartNode?.lockedByBossId ? state.map.nodes[heartNode.lockedByBossId] : undefined;
    const summitBonfire = state.map.nodes.gl_bonfire_summit;
    if (heartNode && doorBoss && !doorBoss.cleared) {
      addBarrier('gate_gl_doormaker_gate', summitBonfire ?? doorBoss, heartNode, doorBoss.name, 46);
    }
    return barriers;
  }, [state.map.nodes]);

  const staticAtlasBackdrop = useMemo(
    () => (
      <>
        {/* Ultra-Crisp 5K (5120x2880) Tiled Hand-Illustrated Antique Parchment Continent (GPU-safe 4x2 tiles) */}
        <g pointerEvents="none">
          {[0, 1].map((row) =>
            [0, 1, 2, 3].map((col) => (
              <image
                key={`atlas_tile_${row}_${col}`}
                href={`./art/atlas_tile_${row}_${col}.webp`}
                x={col * 1150}
                y={row * 1400}
                width={1152}
                height={1402}
                preserveAspectRatio="none"
              />
            )),
          )}
        </g>

        {/* Hand-Inked Grand Stone Sea-Bridge connecting Beyond Citadel <-> Glory Plateau Island */}
        <g pointerEvents="none" opacity="0.9">
          <line
            x1="2700"
            y1="2140"
            x2="3060"
            y2="2140"
            stroke="#5c422a"
            strokeWidth="36"
            strokeLinecap="round"
          />
          <line
            x1="2700"
            y1="2140"
            x2="3060"
            y2="2140"
            stroke="#ccb289"
            strokeWidth="26"
            strokeDasharray="18 4"
          />
          <line x1="2700" y1="2124" x2="3060" y2="2124" stroke="#3d2817" strokeWidth="3.5" />
          <line x1="2700" y1="2156" x2="3060" y2="2156" stroke="#3d2817" strokeWidth="3.5" />
        </g>
      </>
    ),
    [],
  );

  // Hover/click map info card is shown in DEV mode only (hidden in NORMAL Fog-of-War mode!)
  const inspected =
    isDev && (inspectedId ?? hoveredId)
      ? state.map.nodes[(inspectedId ?? hoveredId)!] ?? null
      : null;
  const inspectedEnemies = (inspected?.enemyIds ?? [])
    .map((id) => registry.enemies[id])
    .filter(Boolean);
  const inspectedDropNames = Array.from(
    new Set(
      inspectedEnemies.flatMap((e) =>
        (e.dropCardIds ?? [])
          .map((cid) => registry.cards[cid])
          .filter((cdef): cdef is NonNullable<typeof cdef> =>
            Boolean(cdef && isCardInClassPool(state.classId, cdef)),
          )
          .map((cdef) => cdef.name),
      ),
    ),
  );

  const inspectedProp = inspectedPropId
    ? ROADSIDE_INTERACTABLE_PROPS.find((p) => p.id === inspectedPropId) ?? null
    : null;

  const handlePropClick = (prop: RoadsidePropDef) => {
    if (panRef.current.moved) return;
    const isDone = interactedPropSet.has(prop.id);
    const dist = Math.hypot(prop.x - heroPos.x, prop.y - heroPos.y);
    if (!isDone && (isDev || dist <= POI_INTERACT_RADIUS + 10)) {
      setInspectedPropId(null);
      setInspectedId(null);
      triggerInteractProp(prop.id);
      return;
    }
    setInspectedId(null);
    setInspectedPropId((cur) => (cur === prop.id ? null : prop.id));
  };

  const handleNodeClick = (node: MapNode) => {
    if (panRef.current.moved) return;
    setInspectedPropId(null);
    const dist = Math.hypot(node.x - heroPos.x, node.y - heroPos.y);

    // Clicking any lit/discovered bonfire teleports immediately (right from the beginning!)
    if (node.type === 'bonfire' && (node.lit || node.discovered || isDev || dist <= POI_INTERACT_RADIUS)) {
      setInspectedId(null);
      triggerInteract(node.id);
      return;
    }

    // Friendly POIs trigger when clicked while within interact range (or anytime in dev mode)
    if (
      (node.type === 'shop' || node.type === 'event' || node.type === 'treasure') &&
      (isDev || dist <= POI_INTERACT_RADIUS)
    ) {
      setInspectedId(null);
      triggerInteract(node.id);
      return;
    }

    // In dev mode, clicking a hostile node can also engage directly
    if (isDev && node.active && (node.type === 'minion' || node.type === 'elite' || node.type === 'boss')) {
      setInspectedId(null);
      triggerInteract(node.id);
      return;
    }

    setInspectedId(node.id);
  };

  return (
    <div
      className={`map-parchment-stage ${is25D ? 'map-stage-25d' : 'map-stage-flat'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      onClick={() => {
        if (!panRef.current.moved) {
          setInspectedId(null);
          setInspectedPropId(null);
        }
      }}
    >
      <div className={`map-tabletop-plane ${is25D ? 'tilted' : 'flat'}`}>
        <svg
          viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`}
          className="map-svg"
          preserveAspectRatio="xMidYMid slice"
          aria-label="Soulslay 2.5D Free-Roam World Atlas"
        >
          <defs>
            <radialGradient id="bonfireInkGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(248, 134, 34, 0.72)" />
              <stop offset="60%" stopColor="rgba(232, 92, 20, 0.28)" />
              <stop offset="100%" stopColor="rgba(232, 118, 28, 0)" />
            </radialGradient>

            {/* Crisp Floor Halo for Nearby Interactable Friendly POIs (replaces CSS drop-shadow filter which blurs SVG images) */}
            <radialGradient id="poiInteractHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(255, 214, 96, 0.78)" />
              <stop offset="58%" stopColor="rgba(248, 186, 56, 0.34)" />
              <stop offset="100%" stopColor="rgba(248, 186, 56, 0)" />
            </radialGradient>

            {/* Soft Blurry Ground Shadow for Hero & Standees */}
            <radialGradient id="heroGroundShadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(16, 9, 4, 0.64)" />
              <stop offset="40%" stopColor="rgba(16, 9, 4, 0.4)" />
              <stop offset="72%" stopColor="rgba(16, 9, 4, 0.14)" />
              <stop offset="100%" stopColor="rgba(16, 9, 4, 0)" />
            </radialGradient>

            {/* Tight Candlelit Lantern Fog of War Cutout (Normal Mode — intimate "find by surprise" view range) */}
            <radialGradient id="fogSoftCutout" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="black" stopOpacity="1" />
              <stop offset="46%" stopColor="black" stopOpacity="0.96" />
              <stop offset="72%" stopColor="black" stopOpacity="0.58" />
              <stop offset="88%" stopColor="black" stopOpacity="0.18" />
              <stop offset="100%" stopColor="black" stopOpacity="0" />
            </radialGradient>

            {/* Twilight Veil for Previously Explored Paths (keeps discovered POIs & respawned enemies crisp and legible) */}
            <radialGradient id="fogExploredCutout" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="black" stopOpacity="0.86" />
              <stop offset="58%" stopColor="black" stopOpacity="0.76" />
              <stop offset="84%" stopColor="black" stopOpacity="0.34" />
              <stop offset="100%" stopColor="black" stopOpacity="0" />
            </radialGradient>

            {/* Crystal-Clear Spotlight for Discovered Active Enemy Standees (prevents twilight mist haze over respawned enemies) */}
            <radialGradient id="fogNodeClear" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="black" stopOpacity="1" />
              <stop offset="55%" stopColor="black" stopOpacity="0.98" />
              <stop offset="82%" stopColor="black" stopOpacity="0.45" />
              <stop offset="100%" stopColor="black" stopOpacity="0" />
            </radialGradient>

            {/* Seamless Billowing Mist Cloud Gradients (Every puff is strictly inside its tile — ZERO clipped rectangle seams!) */}
            <radialGradient id="fogPuffLight" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#cbc2b6" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#9d9489" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#463f3b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fogPuffSilver" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e5dfd5" stopOpacity="0.18" />
              <stop offset="55%" stopColor="#a79f96" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#6a625a" stopOpacity="0" />
            </radialGradient>

            <pattern id="worldFogBanks" width="640" height="640" patternUnits="userSpaceOnUse">
              <ellipse cx="180" cy="170" rx="165" ry="120" fill="url(#fogPuffLight)" />
              <ellipse cx="465" cy="185" rx="160" ry="115" fill="url(#fogPuffSilver)" />
              <ellipse cx="320" cy="340" rx="185" ry="125" fill="url(#fogPuffLight)" />
              <ellipse cx="175" cy="485" rx="160" ry="115" fill="url(#fogPuffSilver)" />
              <ellipse cx="465" cy="495" rx="160" ry="120" fill="url(#fogPuffLight)" />
            </pattern>

            <pattern id="worldFogWisps" width="480" height="480" patternUnits="userSpaceOnUse">
              <ellipse cx="155" cy="145" rx="140" ry="95" fill="url(#fogPuffSilver)" />
              <ellipse cx="335" cy="245" rx="135" ry="95" fill="url(#fogPuffLight)" />
              <ellipse cx="195" cy="360" rx="145" ry="95" fill="url(#fogPuffSilver)" />
            </pattern>

            {!isDev && (() => {
              const fogX = Math.max(0, Math.floor(vx - 80));
              const fogY = Math.max(0, Math.floor(vy - 80));
              const fogW = Math.min(WORLD_WIDTH - fogX, Math.ceil(vw + 160));
              const fogH = Math.min(WORLD_HEIGHT - fogY, Math.ceil(vh + 160));
              return (
                <mask
                  id="worldFogMask"
                  maskUnits="userSpaceOnUse"
                  x={fogX}
                  y={fogY}
                  width={fogW}
                  height={fogH}
                >
                  <rect x={fogX} y={fogY} width={fogW} height={fogH} fill="white" />
                  <g>
                    {staticExploredFogCircles}
                    <circle
                      cx={heroPos.x}
                      cy={heroPos.y}
                      r={FOG_LANTERN_RADIUS}
                      fill="url(#fogSoftCutout)"
                    />
                  </g>
                </mask>
              );
            })()}
          </defs>

          {staticAtlasBackdrop}

          {/* Hand-Inked Continental Region Titles */}
          {CONTINENT_LABELS.map((area) => (
            <g key={area.idx} pointerEvents="none">
              <text
                x={area.lx}
                y={area.ly}
                textAnchor="middle"
                fontSize={isOverview ? '42' : '28'}
                fontFamily="var(--font-display)"
                fontWeight="700"
                letterSpacing="5"
                fill="#332011"
                opacity={isOverview ? 0.92 : 0.72}
              >
                {area.label.toUpperCase()}
              </text>
            </g>
          ))}

          {/* Hand-Painted Billowing Dark Souls Spectral Boss Fog (Dual counter-rotating mist curtains — ZERO dashed circles!) */}
          {activeBossNodes.map((boss) => {
              const fogSize = (isOverview ? BOSS_FOG_WARNING_RADIUS * 2.8 : BOSS_FOG_WARNING_RADIUS * 2.35);
              const innerSize = fogSize * 0.88;
              return (
                <g
                  key={`fog_${boss.id}`}
                  transform={`translate(${boss.x}, ${boss.y})`}
                  pointerEvents="none"
                  className="boss-fog-vfx"
                >
                  <image
                    href="./art/boss_fog_ring.webp"
                    x={-fogSize / 2}
                    y={-fogSize / 2}
                    width={fogSize}
                    height={fogSize}
                    className="boss-fog-cw"
                    opacity="0.92"
                  />
                  <image
                    href="./art/boss_fog_ring.webp"
                    x={-innerSize / 2}
                    y={-innerSize / 2}
                    width={innerSize}
                    height={innerSize}
                    className="boss-fog-ccw"
                    opacity="0.72"
                  />
                </g>
              );
            })}

          {/* Monumental Regional Backdrop Architecture (beneath Fog of War so unexplored regions remain shrouded) */}
          {sortedLandmarkStructures}

          {/* Glowing Spectral Mist Barriers at Locked Region Passes */}
          {lockedGateBarriers.map((b) => (
            <g key={b.id} pointerEvents="none" data-testid={`mist-barrier-${b.id}`}>
              <line
                x1={b.x1}
                y1={b.y1}
                x2={b.x2}
                y2={b.y2}
                stroke="rgba(168, 107, 245, 0.32)"
                strokeWidth={isOverview ? 26 : 18}
                strokeLinecap="round"
              />
              <line
                x1={b.x1}
                y1={b.y1}
                x2={b.x2}
                y2={b.y2}
                stroke="rgba(224, 200, 255, 0.78)"
                strokeWidth={isOverview ? 8 : 5}
                strokeDasharray="10 7"
                strokeLinecap="round"
              />
              <polygon
                points={`${b.mx},${b.my - 9} ${b.mx + 8},${b.my} ${b.mx},${b.my + 9} ${b.mx - 8},${b.my}`}
                fill="#2b1444"
                stroke="#e9d5ff"
                strokeWidth="2"
              />
              {!isOverview && (
                <text
                  x={b.mx}
                  y={b.my - 14}
                  textAnchor="middle"
                  fill="#f3e8ff"
                  fontSize="10.5"
                  fontFamily="var(--font-display)"
                  fontWeight={800}
                  stroke="rgba(20, 10, 32, 0.92)"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  SEALED · {b.bossName}
                </text>
              )}
            </g>
          ))}

          {/* Viewport-Scoped Fog of War Overlay (rendered BELOW discovered nodes & Hero so every discovered/respawned icon is 100% crystal clear!) */}
          {!isDev && (() => {
            const fogX = Math.max(0, Math.floor(vx - 80));
            const fogY = Math.max(0, Math.floor(vy - 80));
            const fogW = Math.min(WORLD_WIDTH - fogX, Math.ceil(vw + 160));
            const fogH = Math.min(WORLD_HEIGHT - fogY, Math.ceil(vh + 160));
            return (
              <g mask="url(#worldFogMask)" pointerEvents="none" data-testid="world-fog-overlay">
                <rect
                  x={fogX}
                  y={fogY}
                  width={fogW}
                  height={fogH}
                  fill="#191614"
                  fillOpacity="0.88"
                />
                <rect
                  x={fogX}
                  y={fogY}
                  width={fogW}
                  height={fogH}
                  fill="url(#worldFogBanks)"
                  opacity="0.85"
                />
                <rect
                  x={fogX}
                  y={fogY}
                  width={fogW}
                  height={fogH}
                  fill="url(#worldFogWisps)"
                  opacity="0.68"
                />
              </g>
            );
          })()}

          {/* Faint Boss Landmark Silhouettes Looming Through Unexplored Fog in Entered Regions */}
          {bossFogSilhouettes}

          {/* Unified Y-Sorted 2.5D Depth Layer ABOVE Fog of War: Discovered POIs + Interactive Roadside Props + Enemies + Hero (ZERO fog haze, ZERO group opacity saveLayer blur!) */}
          {(() => {
            const heroArtPath = getHeroArt(state.classId);
            const heroBattleScale = getHeroSpriteScale(state.classId);
            // Unified battle-to-map scale ratio: every hero, minion, elite & boss keeps its exact battle proportion on the map!
            const MAP_BATTLE_SCALE = 54 / 156;
            const heroTargetH = isOverview ? 96 : Math.round(heroBattleScale.height * MAP_BATTLE_SCALE);
            const heroPlace = computeStandeePlacement(
              heroArtPath,
              heroTargetH,
              isOverview ? 84 : Math.round(heroTargetH * 0.82),
              isOverview ? 76 : Math.round(heroTargetH * 0.74),
              isOverview ? 108 : Math.round(heroTargetH * 1.12),
              isOverview ? 5.2 : 2.8,
            );
            const heroEl = (
              <g
                key="__hero__"
                transform={`translate(${heroPos.x.toFixed(1)}, ${heroPos.y.toFixed(1)})`}
                pointerEvents="none"
                data-testid="map-hero-pawn"
              >
                <ellipse
                  cx="0"
                  cy={isOverview ? 8 : 4}
                  rx={heroPlace.baseW * 0.48}
                  ry={heroPlace.baseH * 0.36}
                  fill="url(#heroGroundShadow)"
                  className={heroPos.walking ? 'map-hero-shadow-walking' : undefined}
                />
                <g className={heroPos.walking ? 'map-hero-walking' : 'map-hero-pawn'}>
                  {/* Tabletop Standee Base (底座) — dynamically fitted to hero foot geometry */}
                  <image
                    href="./art/standee_base_hero.webp"
                    x={heroPlace.baseX}
                    y={heroPlace.baseY}
                    width={heroPlace.baseW}
                    height={heroPlace.baseH}
                    preserveAspectRatio="xMidYMid meet"
                  />
                  <g transform={`scale(${heroPos.facingLeft ? -1 : 1}, 1)`}>
                    <image
                      href={heroArtPath}
                      x={heroPlace.spriteX}
                      y={heroPlace.spriteY}
                      width={heroPlace.spriteW}
                      height={heroPlace.spriteH}
                      preserveAspectRatio="xMidYMax meet"
                    />
                  </g>
                </g>
              </g>
            );

            const depthItems: Array<{ y: number; order: number; el: React.ReactElement }> = [
              { y: heroPos.y, order: 1, el: heroEl },
            ];

            for (const prop of visibleRoadsideProps) {
              const isDone = interactedPropSet.has(prop.id);
              const isNearbyProp = !isDone && nearbyInteractableProp?.id === prop.id;
              const propOpacity = isDone ? 0.44 : 1;
              const distToProp = Math.hypot(prop.x - heroPos.x, prop.y - heroPos.y);
              depthItems.push({
                y: prop.y,
                order: 0,
                el: (
                  <g
                    key={prop.id}
                    transform={`translate(${prop.x}, ${prop.y})`}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredId(prop.id)}
                    onMouseLeave={() => setHoveredId((cur) => (cur === prop.id ? null : cur))}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePropClick(prop);
                    }}
                    data-testid={`map-prop-${prop.id}`}
                  >
                    <circle r={34} fill="transparent" />
                    {isNearbyProp && (
                      <ellipse
                        cx="0"
                        cy="4"
                        rx={34}
                        ry={18}
                        fill="url(#poiInteractHalo)"
                        className="map-bonfire-flicker"
                      />
                    )}
                    <RoadsidePropStructure3D prop={prop} opacity={propOpacity} />
                    {(isNearbyProp || hoveredId === prop.id || distToProp < 150) && (
                      <text
                        y={22}
                        textAnchor="middle"
                        fill={isDone ? '#5c5852' : '#2a1a0d'}
                        fontSize="10"
                        fontFamily="var(--font-display)"
                        fontWeight={700}
                        stroke="rgba(244, 232, 208, 0.85)"
                        strokeWidth="2.2"
                        paintOrder="stroke"
                        opacity={propOpacity}
                      >
                        {prop.name}
                      </text>
                    )}
                  </g>
                ),
              });
            }

            for (const node of visibleNodes) {
              const isDefeatedCombat =
                (node.type === 'minion' || node.type === 'elite' || node.type === 'boss') && !node.active;
              const isClearedFriendly =
                (node.type === 'event' || node.type === 'treasure') && !node.active;
              const isInactiveCleared = isDefeatedCombat || isClearedFriendly;
              const isLocked = Boolean(
                node.lockedByBossId && !state.map.nodes[node.lockedByBossId]?.cleared,
              );
              const nodeOpacity = isInactiveCleared ? 0.42 : isLocked ? 0.55 : 1;
              const hasBloodstain = state.bloodstain?.nodeId === node.id;
              const distToHero = Math.hypot(node.x - heroPos.x, node.y - heroPos.y);
              const isNearbyFriendly = nearbyInteractable?.id === node.id;

              const iconScale = isOverview ? 2.15 : 1.0;
              const radius =
                (node.type === 'boss'
                  ? 26
                  : node.type === 'elite'
                    ? 22
                    : node.type === 'minion'
                      ? 20
                      : node.type === 'bonfire'
                        ? 19
                        : node.type === 'shop'
                          ? 16
                          : node.type === 'event'
                            ? 15
                            : 13) * iconScale;
              const iconSize = isOverview
                ? (node.type === 'boss'
                    ? 28
                    : node.type === 'elite'
                      ? 25
                      : node.type === 'minion'
                        ? 22
                        : node.type === 'bonfire'
                          ? 21
                          : node.type === 'shop'
                            ? 18
                            : node.type === 'event'
                              ? 17
                              : 16) * iconScale
                : node.type === 'boss'
                  ? 44
                  : node.type === 'elite'
                    ? 40
                    : node.type === 'minion'
                      ? 36
                      : node.type === 'bonfire'
                        ? 34
                        : node.type === 'shop'
                          ? 32
                          : node.type === 'event'
                            ? 30
                            : 26;

              const leadEnemyId = node.enemyIds?.[0];
              const showStandee =
                !isOverview &&
                Boolean(leadEnemyId) &&
                (node.type === 'boss' || node.type === 'elite' || node.type === 'minion');
              const enemyArtPath = leadEnemyId ? getEnemyArt(leadEnemyId) : '';
              const enemyBaseArt =
                node.type === 'boss'
                  ? './art/standee_base_boss.webp'
                  : node.type === 'elite'
                    ? './art/standee_base_elite.webp'
                    : './art/standee_base_minion.webp';
              const enemyBattleScale =
                showStandee && leadEnemyId && (node.type === 'boss' || node.type === 'elite' || node.type === 'minion')
                  ? getEnemySpriteScale(leadEnemyId, node.type)
                  : null;
              const enemyTargetH = enemyBattleScale
                ? Math.round(enemyBattleScale.height * MAP_BATTLE_SCALE)
                : 54;
              const enemyPlace =
                showStandee && enemyArtPath
                  ? computeStandeePlacement(
                      enemyArtPath,
                      enemyTargetH,
                      Math.round(enemyTargetH * 0.72),
                      Math.round(enemyTargetH * 0.64),
                      Math.round(enemyTargetH * (node.type === 'boss' ? 1.22 : node.type === 'elite' ? 1.12 : 0.98)),
                      2.8,
                    )
                  : null;

              depthItems.push({
                y: node.y,
                order: 2,
                el: (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId((cur) => (cur === node.id ? null : cur))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNodeClick(node);
                  }}
                  data-testid={`map-node-${node.id}`}
                >
                  <circle r={radius + 10} fill="transparent" />

                  {/* Bonfire Warm Ember Aura */}
                  {node.type === 'bonfire' && node.lit && (
                    <circle
                      r={radius + 18 * iconScale}
                      fill="url(#bonfireInkGlow)"
                      className="map-bonfire-flicker"
                      opacity={nodeOpacity}
                    />
                  )}

                  {/* Crisp Floor Halo for Nearby Interactable Friendly POIs (zero SVG filter blur) */}
                  {!isOverview && isNearbyFriendly && (
                    <ellipse
                      cx="0"
                      cy="4"
                      rx={34}
                      ry={16}
                      fill="url(#poiInteractHalo)"
                      pointerEvents="none"
                    />
                  )}

                  {/* Crisp Cardboard Boss Arena Dais / Courtyard Ring (distinguishes Gatekeeper vs Optional Lair vs Final Boss; zero SVG filter blur!) */}
                  {/* Crisp Soul-Bounty Respawnable Elite Ring (golden-violet dashed halo, zero SVG filter blur!) */}
                  {node.type === 'elite' && node.respawnsOnRest && (
                    <g pointerEvents="none">
                      <ellipse
                        cx="0"
                        cy={isOverview ? 0 : 4}
                        rx={isOverview ? radius + 16 : 36}
                        ry={isOverview ? radius + 16 : 16}
                        fill="rgba(214, 162, 58, 0.14)"
                        stroke="#d6a23a"
                        strokeWidth={isOverview ? 3.5 : 1.9}
                        strokeDasharray={isOverview ? '9 5' : '6 3.5'}
                        opacity={nodeOpacity * 0.92}
                      />
                    </g>
                  )}
                  {node.type === 'boss' && (() => {
                    const isFinal = node.id === 'gl_corrupt_heart';
                    const isGate = gateBossIdSet.has(node.id);
                    const rx = (isFinal ? 66 : isGate ? 56 : 48) * (isOverview ? 1.35 : 1);
                    const ry = rx * (isOverview ? 0.85 : 0.46);
                    const ringStroke = isFinal
                      ? '#f5c542'
                      : isGate
                        ? '#c9382b'
                        : '#b8823c';
                    const ringFill = isFinal
                      ? 'rgba(245, 197, 66, 0.14)'
                      : isGate
                        ? 'rgba(180, 38, 32, 0.12)'
                        : 'rgba(140, 96, 48, 0.10)';
                    const tick = isOverview ? 8 : 5;
                    return (
                      <g pointerEvents="none" data-testid={`boss-arena-ring-${isFinal ? 'final' : isGate ? 'gate' : 'lair'}`}>
                        <ellipse
                          cx="0"
                          cy={isOverview ? 0 : 4}
                          rx={rx}
                          ry={ry}
                          fill={ringFill}
                          stroke={ringStroke}
                          strokeWidth={isOverview ? 4 : isFinal ? 2.4 : 1.8}
                          strokeDasharray={isGate ? '10 5' : undefined}
                          opacity={nodeOpacity * 0.9}
                        />
                        {isFinal && (
                          <ellipse
                            cx="0"
                            cy={isOverview ? 0 : 4}
                            rx={rx * 0.78}
                            ry={ry * 0.78}
                            fill="none"
                            stroke="#a82020"
                            strokeWidth={isOverview ? 3 : 1.6}
                            opacity={nodeOpacity * 0.85}
                          />
                        )}
                        {(isGate || isFinal) && (
                          <>
                            <polygon
                              points={`${-rx},${(isOverview ? 0 : 4) - tick} ${-rx + tick},${isOverview ? 0 : 4} ${-rx},${(isOverview ? 0 : 4) + tick} ${-rx - tick},${isOverview ? 0 : 4}`}
                              fill={ringStroke}
                              opacity={nodeOpacity * 0.92}
                            />
                            <polygon
                              points={`${rx},${(isOverview ? 0 : 4) - tick} ${rx + tick},${isOverview ? 0 : 4} ${rx},${(isOverview ? 0 : 4) + tick} ${rx - tick},${isOverview ? 0 : 4}`}
                              fill={ringStroke}
                              opacity={nodeOpacity * 0.92}
                            />
                          </>
                        )}
                      </g>
                    );
                  })()}

                  {/* 2.5D Upright Cardboard Standees + Foot-Fitted Tabletop Bases + AO Ground Shadows (opacity on leaf elements ONLY — zero Chromium saveLayer blur!) */}
                  {showStandee && enemyPlace ? (
                    <g key="standee" className="map-standee-25d">
                      <ellipse
                        cx="0"
                        cy={4}
                        rx={enemyPlace.baseW * 0.48}
                        ry={enemyPlace.baseH * 0.36}
                        fill="url(#heroGroundShadow)"
                        opacity={nodeOpacity}
                      />
                      <image
                        href={enemyBaseArt}
                        x={enemyPlace.baseX}
                        y={enemyPlace.baseY}
                        width={enemyPlace.baseW}
                        height={enemyPlace.baseH}
                        preserveAspectRatio="xMidYMid meet"
                        opacity={nodeOpacity}
                      />
                      <image
                        href={enemyArtPath}
                        x={enemyPlace.spriteX}
                        y={enemyPlace.spriteY}
                        width={enemyPlace.spriteW}
                        height={enemyPlace.spriteH}
                        preserveAspectRatio="xMidYMax meet"
                        opacity={nodeOpacity}
                      />
                    </g>
                  ) : !isOverview &&
                    (node.type === 'bonfire' ||
                      node.type === 'shop' ||
                      node.type === 'event' ||
                      node.type === 'treasure') ? (
                    <PoiStructure3D node={node} opacity={nodeOpacity} />
                  ) : (
                    /* Borderless Hand-Inked Map Icon directly on Parchment (Overview Mode — crisp vector SVG, zero filter blur!) */
                    <g transform={`translate(${-iconSize / 2}, ${-iconSize / 2})`} opacity={nodeOpacity}>
                      <MapNodeGlyph
                        type={node.type}
                        size={iconSize}
                        color={NODE_INK_COLORS[node.type]}
                      />
                    </g>
                  )}

                  {/* Hand-Inked Dropped Soul / Bloodstain Flame Sigil */}
                  {hasBloodstain && (
                    <g transform={`translate(${radius - 1}, ${-radius + 2}) scale(${iconScale})`}>
                      <ellipse cx="0" cy="6" rx="8" ry="3.2" fill="rgba(120, 14, 18, 0.55)" />
                      <path
                        d="M0 -11 C4.5 -5.5 7.5 -1 6.2 4.5 C5 8 2.6 9.5 0 9.5 C-2.6 9.5 -5 8 -6.2 4.5 C-7.5 -1 -4.5 -5.5 0 -11 Z"
                        fill="#a61c22"
                        stroke="#22080a"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M0 -6.5 C2.4 -2.8 3.6 0.5 2.8 3.8 C2.1 6.2 1.1 7.2 0 7.2 C-1.1 7.2 -2.1 6.2 -2.8 3.8 C-3.6 0.5 -2.4 -2.8 0 -6.5 Z"
                        fill="#ff9e8a"
                      />
                      <circle cx="0" cy="2.8" r="1.6" fill="#fff1d6" />
                    </g>
                  )}

                  {/* Labels: show bosses/bonfires always, and nearby/hovered POIs in Gaming Mode */}
                  {(node.type === 'boss' ||
                    node.type === 'bonfire' ||
                    (node.type === 'elite' && node.respawnsOnRest && !isOverview) ||
                    isNearbyFriendly ||
                    hoveredId === node.id ||
                    (!isOverview && distToHero < 260)) && (
                    <>
                      <text
                        y={radius + (isOverview ? 26 : 16)}
                        textAnchor="middle"
                        fill={
                          isInactiveCleared
                            ? '#5c5852'
                            : node.type === 'boss'
                              ? '#7a1212'
                              : node.type === 'elite' && node.respawnsOnRest
                                ? '#5a3208'
                                : '#2a1a0d'
                        }
                        fontSize={
                          isOverview
                            ? node.type === 'boss'
                              ? '28'
                              : '22'
                            : node.type === 'boss'
                              ? '13'
                              : '10.5'
                        }
                        fontFamily="var(--font-display)"
                        fontWeight={node.type === 'boss' || node.type === 'bonfire' ? 800 : 700}
                        stroke="rgba(244, 232, 208, 0.85)"
                        strokeWidth={isOverview ? '4' : '2.2'}
                        paintOrder="stroke"
                        opacity={nodeOpacity}
                      >
                        {node.name}
                      </text>
                      {node.type === 'elite' && node.respawnsOnRest && !isOverview && (
                        <text
                          y={radius + 27}
                          textAnchor="middle"
                          fill="#8a5a10"
                          fontSize="8.5"
                          fontFamily="var(--font-display)"
                          fontWeight={800}
                          stroke="rgba(244, 232, 208, 0.9)"
                          strokeWidth="2"
                          paintOrder="stroke"
                          opacity={nodeOpacity}
                        >
                          ♻ SOUL BOUNTY ({node.soulBountyScale}× Lv)
                        </text>
                      )}
                    </>
                  )}
                </g>
                ),
              });
            }
            depthItems.sort((a, b) => a.y - b.y || a.order - b.order);
            return depthItems.map((item) => item.el);
          })()}
        </svg>
      </div>

      {/* Live DEV Mode Debug Telemetry Panel (hidden in NORMAL mode) */}
      {isDev && (
        <div className="dev-debug-hud" data-testid="dev-debug-hud" aria-label="Developer Debug Info">
          <div className="dev-debug-title">DEV TELEMETRY</div>
          <div className="dev-debug-row">
            <span>Zoom</span>
            <strong>{effectiveZoom.toFixed(2)}×</strong>
          </div>
          <div className="dev-debug-row">
            <span>View</span>
            <strong>{isOverview ? 'Overview (Flat)' : is25D ? 'Gaming (2.5D)' : 'Mid (Flat)'}</strong>
          </div>
          <div className="dev-debug-row">
            <span>Hero</span>
            <strong>
              {Math.round(heroPos.x)}, {Math.round(heroPos.y)} {heroPos.walking ? (heroPos.facingLeft ? '←' : '→') : '·'}
            </strong>
          </div>
          <div className="dev-debug-row">
            <span>Cam</span>
            <strong>
              {Math.round(camCx)}, {Math.round(camCy)} {devCam.freePan ? '(Pan)' : '(Follow)'}
            </strong>
          </div>
          <div className="dev-debug-row">
            <span>POIs</span>
            <strong>
              {visibleNodes.length}/{allNodes.length}
            </strong>
          </div>
          {nearbyInteractable && (
            <div className="dev-debug-row">
              <span>Near</span>
              <strong>{nearbyInteractable.id}</strong>
            </div>
          )}
        </div>
      )}

      {/* Contextual Interact Button when standing close to a Bonfire / Shop / Event / Treasure / Roadside Prop */}
      {nearbyInteractable ? (
        <button
          type="button"
          className="map-interact-fab"
          onClick={(e) => {
            e.stopPropagation();
            triggerInteract(nearbyInteractable.id);
          }}
          data-testid="btn-map-interact"
        >
          <MapNodeGlyph type={nearbyInteractable.type} size={18} color="#f2c14e" />
          <span>{interactLabelFor(nearbyInteractable)}</span>
          <kbd className="map-interact-kbd">E</kbd>
        </button>
      ) : nearbyInteractableProp ? (
        <button
          type="button"
          className="map-interact-fab"
          onClick={(e) => {
            e.stopPropagation();
            triggerInteractProp(nearbyInteractableProp.id);
          }}
          data-testid="btn-map-interact-prop"
        >
          {nearbyInteractableProp.kind === 'torch_post' ? (
            <FlameIcon size={18} style={{ color: '#f2c14e' }} />
          ) : (
            <CompassIcon size={18} style={{ color: '#f2c14e' }} />
          )}
          <span>
            {nearbyInteractableProp.actionLabel} · {nearbyInteractableProp.name}
          </span>
          <kbd className="map-interact-kbd">E</kbd>
        </button>
      ) : null}

      {/* Virtual Thumbstick Controller (Mobile/Touch by default, toggleable on desktop) */}
      {showVirtualPad && (
        <div
          className={`virtual-stick-base ${stickKnob.active ? 'active' : ''}`}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          onClick={(e) => e.stopPropagation()}
          data-testid="virtual-joystick"
          aria-label="Virtual Movement Controller"
        >
          <div className="virtual-stick-crosshair" />
          <div
            className="virtual-stick-knob"
            style={{
              transform: `translate(${stickKnob.x.toFixed(1)}px, ${stickKnob.y.toFixed(1)}px)`,
            }}
          />
        </div>
      )}

      {/* DEV-Only Cartographer & Telemetry Controls (hidden in PROD mode) */}
      {isDev && (
        <div className="atlas-whisper-nav" onClick={(e) => e.stopPropagation()}>
          <div className="atlas-area-links">
            <button
              type="button"
              className="atlas-ink-btn atlas-mode-pill"
              onClick={toggleViewMode}
              data-testid="btn-camera-mode"
              title="Toggle Gaming Mode / Overview Mode (M)"
            >
              {isOverview ? (
                <>
                  <SwordIcon size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  Explore [M]
                </>
              ) : (
                <>
                  <CompassIcon size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  Overview [M]
                </>
              )}
            </button>
            <button
              type="button"
              className="atlas-ink-btn"
              onClick={() => setShowVirtualPad((v) => !v)}
              title="Toggle Virtual Thumbstick"
              data-testid="btn-toggle-stick"
            >
              <CompassIcon size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
              {showVirtualPad ? 'Pad: On' : 'Pad'}
            </button>
            {CONTINENT_LABELS.map((a) => (
              <button
                key={a.idx}
                type="button"
                className="atlas-ink-btn"
                title={a.label}
                onClick={() => setDevCam({ cx: a.cx, cy: a.cy, zoom: 1.0, freePan: true })}
              >
                {a.short}
              </button>
            ))}
          </div>

          <div className="atlas-zoom-controls">
            <span className="atlas-ink-stat" title="Bosses Slain">
              <CrownIcon size={13} style={{ color: '#8f4f12', verticalAlign: '-2px', marginRight: 3 }} />
              {bossesSlainCount}/{totalBossesCount}
            </span>
            <span className="atlas-ink-stat" title="Lit Bonfires (Click any lit Bonfire to Teleport!)">
              <FlameIcon size={13} style={{ color: '#c84b18', verticalAlign: '-2px', marginRight: 3 }} />
              {litBonfiresCount}
            </span>
            <button
              type="button"
              className="atlas-ink-btn"
              title="Center on Hero"
              onClick={() => {
                setViewMode('gaming');
                setDevCam({ cx: heroPos.x, cy: heroPos.y, zoom: GAMING_ZOOM, freePan: false });
              }}
            >
              ◎
            </button>
            <button
              type="button"
              className="atlas-ink-btn"
              title="Zoom In (DEV)"
              onClick={() =>
                setDevCam((p) => ({
                  ...p,
                  zoom: Math.min(2.6, +(p.zoom * 1.2).toFixed(2)),
                }))
              }
            >
              +
            </button>
            <button
              type="button"
              className="atlas-ink-btn"
              title="Zoom Out (DEV)"
              onClick={() =>
                setDevCam((p) => ({
                  ...p,
                  zoom: Math.max(OVERVIEW_ZOOM, +(p.zoom / 1.2).toFixed(2)),
                }))
              }
            >
              −
            </button>
          </div>
        </div>
      )}

      {/* Contextual Roadside Prop Popover */}
      {inspectedProp && !inspected && (
        <div
          className="map-node-popover"
          style={{ right: '18px', top: '54px' }}
          onClick={(e) => e.stopPropagation()}
          data-testid="map-prop-popover"
        >
          <div className="map-travel-title-row">
            {inspectedProp.kind === 'torch_post' ? (
              <FlameIcon size={18} style={{ color: '#6b3b12' }} />
            ) : (
              <CompassIcon size={18} style={{ color: '#6b3b12' }} />
            )}
            <strong className="map-travel-name">{inspectedProp.name}</strong>
          </div>
          <div className="map-popover-details">
            {interactedPropSet.has(inspectedProp.id) ? (
              <>
                <div style={{ fontWeight: 700, opacity: 0.78 }}>{inspectedProp.doneLabel}</div>
                <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px' }}>
                  {inspectedProp.lore}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: '11px', opacity: 0.92, fontWeight: 600, color: '#6b3b12' }}>
                  {inspectedProp.effect.type === 'attribute'
                    ? `Permanent +${inspectedProp.effect.amount ?? 1} ${inspectedProp.effect.attribute.toUpperCase()}`
                    : inspectedProp.effect.type === 'max_hp'
                      ? `Permanent +${inspectedProp.effect.amount} Max HP${inspectedProp.effect.fullHeal ? ' & Full Heal' : ''}`
                      : inspectedProp.effect.type === 'upgrade_card'
                        ? `Upgrade ${inspectedProp.effect.count ?? 1} random card${(inspectedProp.effect.count ?? 1) > 1 ? 's' : ''}`
                        : inspectedProp.effect.type === 'purify_card'
                          ? 'Purify a Curse or basic Strike/Defend'
                          : inspectedProp.effect.type === 'gain_card'
                            ? `Claim an Upgraded ${inspectedProp.effect.rarity === 'rare' ? 'Rare' : 'Uncommon'} class card`
                            : inspectedProp.effect.type === 'gain_relic'
                              ? 'Claim a hidden Relic'
                              : `Clear Fog + ${
                                  inspectedProp.effect.boon.type === 'attribute'
                                    ? `+1 ${inspectedProp.effect.boon.attribute.toUpperCase()}`
                                    : inspectedProp.effect.boon.type === 'max_hp'
                                      ? `+${inspectedProp.effect.boon.amount} Max HP`
                                      : `Upgrade ${inspectedProp.effect.boon.count ?? 1} card${(inspectedProp.effect.boon.count ?? 1) > 1 ? 's' : ''}`
                                }`}
                </div>
                <div style={{ fontSize: '11px', opacity: 0.82, marginTop: '3px' }}>
                  Approach to {inspectedProp.actionLabel.toLowerCase()} [E]
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Contextual Node Popover */}
      {inspected && (
        <div
          className="map-node-popover"
          style={{ right: '18px', top: '54px' }}
          onClick={(e) => e.stopPropagation()}
          data-testid="map-node-popover"
        >
          <div className="map-travel-title-row">
            <MapNodeGlyph type={inspected.type} size={18} color="#6b3b12" />
            <strong className="map-travel-name">
              {inspected.secret ? '✦ ' : ''}
              {inspected.name}
            </strong>
          </div>

          {inspected.type === 'boss' && inspected.active && (
            <div className="map-bloodstain-tag">Spectral Boss Mist — Guardian Arena</div>
          )}

          {inspected.lockedByBossId && !state.map.nodes[inspected.lockedByBossId]?.cleared && (
            <div className="map-bloodstain-tag">
              Sealed — Slay {state.map.nodes[inspected.lockedByBossId]?.name} first
            </div>
          )}

          {state.bloodstain?.nodeId === inspected.id && (
            <div className="map-bloodstain-tag">{state.bloodstain.souls} Bloodstain Souls</div>
          )}

          {inspectedEnemies.length > 0 && inspected.active ? (
            <div className="map-popover-details" data-testid="map-loot-preview">
              <div style={{ color: '#6b1d12', fontWeight: 700 }}>
                {inspectedEnemies.map((e) => e.name).join(' + ')}
              </div>
              {inspectedDropNames.length > 0 && (
                <div className="map-drop-chips">
                  {inspectedDropNames.slice(0, 3).map((name) => (
                    <span key={name} className="map-drop-chip">
                      {name}
                    </span>
                  ))}
                  {inspectedDropNames.length > 3 && (
                    <span className="map-drop-more">+{inspectedDropNames.length - 3} more</span>
                  )}
                </div>
              )}
              <div style={{ fontSize: '11px', opacity: 0.78, marginTop: '4px' }}>
                Approach to fight
              </div>
            </div>
          ) : (
            <div className="map-popover-details">
              {inspected.type === 'bonfire' && 'Click · Fast Travel'}
              {inspected.type === 'shop' && '[E] Trade'}
              {inspected.type === 'event' && (inspected.active ? '[E] Inspect' : 'Visited')}
              {inspected.type === 'treasure' && (inspected.active ? '[E] Loot' : 'Looted')}
              {inspected.type === 'minion' && !inspected.active && 'Slain · Respawns at Bonfire'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
