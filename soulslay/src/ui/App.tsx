import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  beginEnemyTurnAction,
  buyShopItem,
  chooseEventOption,
  claimCardReward,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  dismantleRelicAction,
  fastTravelToBonfire,
  finishEnemyTurnAction,
  finishReward,
  interactWithNodeAction,
  interactWithRoadsidePropAction,
  isSafeToPersistState,
  levelUpAttribute,
  playCardAction,
  purifyCardAtBonfire,
  purifyCardAtShop,
  resolveCombatChoiceAction,
  resolveDeckChoiceAction,
  resolveEnemyStepAction,
  respawnAtBonfire,
  restAtBonfire,
  serializeSave,
  startNextNgPlus,
  toggleEquipRelicAction,
  toggleGameModeAction,
  updatePlayerPositionAction,
  upgradeCardAtBonfire,
} from '../engine/game';
import type { CardInstance, GameState } from '../engine/types';
import { isMuted, playSfx, setMuted, startBonfireAmbience, stopBonfireAmbience } from './audio';
import { getVfxBatchStaggerSpanMs } from './combatVfxTimeline';
import { TopHud } from './components/TopHud';
import { WhisperToast } from './components/DialogPrimitives';
import { HoverPreviewProvider } from './components/HoverPreview';
import { CardInspectProvider } from './components/CardInspectModal';
import { EmberCanvas } from './EmberCanvas';
import type { GlossaryEntry } from './glossary';
import { BonfireScreen } from './screens/BonfireScreen';
import { ClassSelectScreen } from './screens/ClassSelectScreen';
import { CombatScreen } from './screens/CombatScreen';
import {
  DeathScreen,
  DeckChoiceModal,
  DeckModal,
  EventScreen,
  InspectPopover,
  PileModal,
  RewardScreen,
  ShopScreen,
  VictoryScreen,
} from './screens/OverlayScreens';
import { TitleScreen } from './screens/TitleScreen';
import { WorldMapScreen } from './screens/WorldMapScreen';

const SAVE_KEY = 'soulslay_autosave_v1';
const CONTENT_VERSION = typeof __CONTENT_VERSION__ !== 'undefined' ? __CONTENT_VERSION__ : '0.4.0';
const SHELL_VERSION = typeof __SHELL_VERSION__ !== 'undefined' ? __SHELL_VERSION__ : '1.1';

interface SoulslayOtaPluginInterface {
  applyUpdate(): Promise<void>;
}
const SoulslayOta = registerPlugin<SoulslayOtaPluginInterface>('SoulslayOta');

function loadSavedRun(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? deserializeSave(raw) : null;
  } catch {
    return null;
  }
}

export function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [screenMode, setScreenMode] = useState<'title' | 'class_select' | 'playing'>('title');
  const [hasSave, setHasSave] = useState<boolean>(() => loadSavedRun() !== null);
  const [showDeck, setShowDeck] = useState(false);
  const [pileView, setPileView] = useState<{ title: string; cards: CardInstance[] } | null>(null);
  const [inspectEntry, setInspectEntry] = useState<GlossaryEntry | null>(null);
  const [procRelicId, setProcRelicId] = useState<string | null>(null);
  const [muted, setMutedState] = useState(() => isMuted());
  const [fastMode, setFastMode] = useState(false);
  const [otaReadyVersion, setOtaReadyVersion] = useState<string | null>(null);
  const [enemyTurnBusy, setEnemyTurnBusy] = useState(false);
  const enemyTurnBusyRef = useRef(false);
  const [actingEnemyUid, setActingEnemyUid] = useState<string | null>(null);
  const [telegraphEnemyUid, setTelegraphEnemyUid] = useState<string | null>(null);
  const enemyTurnTokenRef = useRef(0);
  const latestGameStateRef = useRef<GameState | null>(null);
  latestGameStateRef.current = gameState;
  const lastSavedMilestoneRef = useRef<string>('');
  const saveTimerRef = useRef<number | null>(null);
  const timersRef = useRef<Set<number>>(new Set());

  const scheduleTimer = useCallback((fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const waitTracked = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        scheduleTimer(resolve, ms);
      }),
    [scheduleTimer],
  );

  // Clean up all pending UI/turn timers on unmount
  useEffect(() => {
    return () => {
      enemyTurnTokenRef.current += 1;
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current.clear();
    };
  }, []);

  const persistRunNow = useCallback((stateToSave: GameState | null) => {
    if (!stateToSave) return;
    if (!isSafeToPersistState(stateToSave, enemyTurnBusyRef.current)) return;
    try {
      const normalized =
        stateToSave.screen === 'combat' &&
        stateToSave.combat &&
        stateToSave.combat.result !== 'ongoing'
          ? {
              ...stateToSave,
              screen: (stateToSave.combat.result === 'victory' ? 'reward' : 'death') as GameState['screen'],
            }
          : stateToSave;
      localStorage.setItem(SAVE_KEY, serializeSave(normalized));
      setHasSave(true);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      persistRunNow(latestGameStateRef.current);
    }
  }, [persistRunNow]);

  const handleMovePosition = useCallback((x: number, y: number) => {
    setGameState((prev) =>
      prev && prev.screen === 'map'
        ? updatePlayerPositionAction(prev, x, y, CONTENT_REGISTRY)
        : prev,
    );
  }, []);

  const handleInteractNode = useCallback((nodeId: string) => {
    playSfx('click');
    setGameState((prev) =>
      prev && prev.screen === 'map'
        ? interactWithNodeAction(prev, nodeId, CONTENT_REGISTRY)
        : prev,
    );
  }, []);

  const handleInteractProp = useCallback((propId: string) => {
    playSfx('bonfire');
    setGameState((prev) =>
      prev && prev.screen === 'map'
        ? interactWithRoadsidePropAction(prev, propId, CONTENT_REGISTRY)
        : prev,
    );
  }, []);

  const handleRelicProc = useCallback(
    (relicId: string) => {
      setProcRelicId(relicId);
      scheduleTimer(() => {
        setProcRelicId((cur) => (cur === relicId ? null : cur));
      }, 520);
    },
    [scheduleTimer],
  );

  const handleApplyOta = useCallback(async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        await SoulslayOta.applyUpdate();
        return;
      }
    } catch {
      // fallback to reload
    }
    window.location.reload();
  }, []);

  // Listen for background GitHub OTA updates from Android Shell
  useEffect(() => {
    const handler = (e: Event) => {
      const ver = (e as CustomEvent<{ version?: string }>).detail?.version;
      if (ver) setOtaReadyVersion(ver);
    };
    window.addEventListener('soulslay-ota-ready', handler);
    return () => window.removeEventListener('soulslay-ota-ready', handler);
  }, []);

  // Autosave: immediate on all non-map screens and discrete map milestones; debounced (1.5s) on free-roam micro-movement
  useEffect(() => {
    if (!gameState || screenMode !== 'playing') return;
    if (!isSafeToPersistState(gameState, enemyTurnBusy)) return;
    const milestoneKey = [
      gameState.screen,
      gameState.souls,
      gameState.hp,
      gameState.level,
      gameState.deck.length,
      gameState.relics.length,
      gameState.lastBonfireNodeId,
      gameState.gameMode,
      gameState.stats.battlesWon,
      gameState.stats.bossesSlain,
      (gameState.interactedPropIds ?? []).length,
      gameState.bloodstain ? `${gameState.bloodstain.nodeId}:${gameState.bloodstain.souls}` : '',
    ].join('|');

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (gameState.screen !== 'map' || milestoneKey !== lastSavedMilestoneRef.current) {
      lastSavedMilestoneRef.current = milestoneKey;
      persistRunNow(gameState);
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        persistRunNow(latestGameStateRef.current);
      }, 1500);
    }

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [gameState, screenMode, enemyTurnBusy, persistRunNow]);

  // Flush any pending debounced autosave on tab hide / page unload
  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    window.addEventListener('beforeunload', flushPendingSave);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [flushPendingSave]);

  // Auto-clear toast
  useEffect(() => {
    if (!gameState?.toast) return;
    const t = setTimeout(() => {
      setGameState((prev) => (prev ? { ...prev, toast: null } : prev));
    }, 3200);
    return () => clearTimeout(t);
  }, [gameState?.toast]);

  // Gentle Bonfire hearth ambience while resting at a Bonfire
  useEffect(() => {
    if (screenMode === 'playing' && gameState?.screen === 'bonfire' && !muted) {
      startBonfireAmbience();
      return () => stopBonfireAmbience();
    }
    stopBonfireAmbience();
  }, [screenMode, gameState?.screen, muted]);

  // Escape closes topmost overlay modal (CardInspectModal -> InspectPopover -> PileModal -> DeckModal) in capture phase
  useEffect(() => {
    if (!inspectEntry && !pileView && !showDeck) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-testid="card-inspect-modal"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (inspectEntry) setInspectEntry(null);
      else if (pileView) setPileView(null);
      else if (showDeck) setShowDeck(false);
    };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [inspectEntry, pileView, showDeck]);

  const handleContinue = () => {
    const saved = loadSavedRun();
    if (saved) {
      playSfx('bonfire');
      setGameState(saved);
      setScreenMode('playing');
    }
  };

  const handleStartClass = (classId: string) => {
    playSfx('bonfire');
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const run = createNewRun(classId, seed, CONTENT_REGISTRY);
    setGameState(run);
    setScreenMode('playing');
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  const runSequentialEnemyTurn = useCallback(
    async (opts?: { initialDelayMs?: number; skipClickSfx?: boolean; skipBeginPhase?: boolean }) => {
      const initial = latestGameStateRef.current;
      if (!initial || !initial.combat || initial.combat.pendingChoice) return;
      const token = ++enemyTurnTokenRef.current;
      const pace = fastMode ? 0.5 : 1.0;
      enemyTurnBusyRef.current = true;
      setEnemyTurnBusy(true);
      if (!opts?.skipClickSfx) playSfx('click');

      if (opts?.initialDelayMs && opts.initialDelayMs > 0) {
        await waitTracked(opts.initialDelayMs);
        if (enemyTurnTokenRef.current !== token) return;
      }

      const commitStepWithLethalHold = async (
        fn: (live: GameState) => GameState,
      ): Promise<{ state: GameState | null; ended: boolean; staggerSpanMs: number }> => {
        const live = latestGameStateRef.current;
        if (!live) return { state: null, ended: false, staggerSpanMs: 0 };
        const prevVfxId = live.vfxCounter;
        const next = fn(live);
        const freshVfx = next.combat?.vfxQueue.filter((v) => v.id > prevVfxId) ?? [];
        const staggerSpanMs = getVfxBatchStaggerSpanMs(freshVfx, fastMode);
        if (next.screen === 'reward' || next.screen === 'death') {
          const finalScreen = next.screen;
          const combatHold: GameState = { ...next, screen: 'combat' };
          latestGameStateRef.current = combatHold;
          setGameState(combatHold);
          playSfx(finalScreen === 'reward' ? 'victory' : 'death');
          await waitTracked(Math.round(400 * pace) + staggerSpanMs);
          if (enemyTurnTokenRef.current !== token) return { state: null, ended: true, staggerSpanMs };
          setActingEnemyUid(null);
          setTelegraphEnemyUid(null);
          setGameState((prev) => {
            const committed = prev ? { ...next, gameMode: prev.gameMode } : next;
            latestGameStateRef.current = committed;
            return committed;
          });
          enemyTurnBusyRef.current = false;
          setEnemyTurnBusy(false);
          return { state: next, ended: true, staggerSpanMs };
        }
        latestGameStateRef.current = next;
        setGameState(next);
        return { state: next, ended: false, staggerSpanMs };
      };

      // Phase D: End player turn (or open Well-Laid Plans retain_from_hand prompt)
      let cur: GameState | null = latestGameStateRef.current;
      if (!opts?.skipBeginPhase) {
        const phaseD = await commitStepWithLethalHold((live) =>
          beginEnemyTurnAction(live, CONTENT_REGISTRY),
        );
        if (phaseD.ended) return;
        cur = phaseD.state;
        if (!cur) {
          if (enemyTurnTokenRef.current === token) {
            enemyTurnBusyRef.current = false;
            setEnemyTurnBusy(false);
          }
          return;
        }
        if (cur.combat?.pendingChoice) {
          // Pause sequential enemy turns until player resolves retain_from_hand
          if (enemyTurnTokenRef.current === token) {
            enemyTurnBusyRef.current = false;
            setEnemyTurnBusy(false);
          }
          return;
        }
      }
      if (!cur) {
        if (enemyTurnTokenRef.current === token) {
          enemyTurnBusyRef.current = false;
          setEnemyTurnBusy(false);
        }
        return;
      }
      await waitTracked(Math.round(240 * pace));
      if (enemyTurnTokenRef.current !== token) return;

      // Phase E: Chained sequential enemy presentation (Telegraph -> Action -> Settle)
      const livingIds =
        cur.combat?.enemies.filter((e) => e.hp > 0).map((e) => e.uid) ?? [];
      for (const eid of livingIds) {
        if (enemyTurnTokenRef.current !== token) return;
        if (cur.screen !== 'combat' || cur.combat?.result !== 'ongoing') break;

        // Beat 1: Telegraph spotlight (player sees WHO is about to act)
        setActingEnemyUid(eid);
        setTelegraphEnemyUid(eid);
        await waitTracked(Math.round(180 * pace));
        if (enemyTurnTokenRef.current !== token) return;

        // Beat 2: Resolve enemy DoTs + intent (lunge, shield dome / hit crumple)
        setTelegraphEnemyUid(null);
        const stepRes = await commitStepWithLethalHold((live) =>
          resolveEnemyStepAction(live, eid, CONTENT_REGISTRY),
        );
        if (stepRes.ended) return;
        cur = stepRes.state;
        if (!cur) break;

        // Beat 3: Readable settle beat before next enemy acts (extended for multi-hit intents like 3x4)
        await waitTracked(Math.round(460 * pace) + stepRes.staggerSpanMs);
      }

      if (enemyTurnTokenRef.current !== token) return;
      setActingEnemyUid(null);
      setTelegraphEnemyUid(null);

      // Phase F: End of round & start next player turn (e.g. Brutality/start-of-turn lethal hold too)
      if (cur && cur.screen === 'combat' && cur.combat?.result === 'ongoing') {
        const phaseF = await commitStepWithLethalHold((live) =>
          finishEnemyTurnAction(live, CONTENT_REGISTRY),
        );
        if (phaseF.ended) return;
      }
      enemyTurnBusyRef.current = false;
      setEnemyTurnBusy(false);
    },
    [fastMode, waitTracked],
  );

  // Guard against stranded forceEndTurn saves (e.g. legacy save reloaded during Conclude/Time Warp delay)
  useEffect(() => {
    if (
      screenMode === 'playing' &&
      gameState?.screen === 'combat' &&
      gameState.combat?.result === 'ongoing' &&
      gameState.combat.forceEndTurn &&
      !gameState.combat.pendingChoice &&
      !enemyTurnBusy
    ) {
      void runSequentialEnemyTurn({ initialDelayMs: 280, skipClickSfx: true });
    }
  }, [screenMode, gameState, enemyTurnBusy, runSequentialEnemyTurn]);

  const currentBiomeId =
    gameState && screenMode === 'playing'
      ? gameState.map.nodes[gameState.currentNodeId]?.biomeId
      : 'exordium_outskirts';
  const emberTint =
    gameState?.screen === 'death' ||
    currentBiomeId === 'hive_and_gloam' ||
    currentBiomeId === 'glory_abyssal_heart'
      ? 'blood'
      : currentBiomeId === 'overgrown_undercroft' ||
          currentBiomeId === 'sunken_city' ||
          currentBiomeId === 'beyond_citadel'
        ? 'crypt'
        : 'ember';

  const hoverResetKey = `${screenMode}:${gameState?.screen ?? 'none'}:${gameState?.event?.eventId ?? ''}:${gameState?.event?.resolved ? '1' : '0'}:${gameState?.pendingDeckChoice?.kind ?? ''}:${showDeck ? '1' : '0'}:${pileView?.title ?? ''}:${inspectEntry?.title ?? ''}`;

  return (
    <HoverPreviewProvider resetKey={hoverResetKey}>
    <CardInspectProvider
      resetKey={`${screenMode}:${gameState?.screen ?? 'none'}`}
      playerProgress={gameState ? { level: gameState.level, attributes: gameState.attributes } : null}
    >
    <div className="app-shell">
      <EmberCanvas tint={emberTint} />

      {screenMode === 'playing' && gameState && (
        <TopHud
          state={gameState}
          registry={CONTENT_REGISTRY}
          muted={muted}
          fastMode={fastMode}
          otaReadyVersion={otaReadyVersion}
          procRelicId={procRelicId}
          onApplyOta={handleApplyOta}
          onToggleGameMode={() => {
            playSfx('click');
            setGameState((prev) => (prev ? toggleGameModeAction(prev) : prev));
          }}
          onToggleFastMode={() => setFastMode((f) => !f)}
          onToggleMute={toggleMute}
          onOpenDeck={() => setShowDeck(true)}
          onInspect={setInspectEntry}
          onGoTitle={() => {
            flushPendingSave();
            enemyTurnTokenRef.current += 1;
            enemyTurnBusyRef.current = false;
            setEnemyTurnBusy(false);
            setActingEnemyUid(null);
            setTelegraphEnemyUid(null);
            setShowDeck(false);
            setPileView(null);
            setInspectEntry(null);
            setScreenMode('title');
          }}
        />
      )}

      <main className="screen-body">
        {screenMode === 'title' && (
          <TitleScreen
            hasSave={hasSave}
            savedClassId={hasSave ? loadSavedRun()?.classId ?? null : null}
            registry={CONTENT_REGISTRY}
            contentVersion={CONTENT_VERSION}
            shellVersion={SHELL_VERSION}
            otaReadyVersion={otaReadyVersion}
            onApplyOta={handleApplyOta}
            onContinue={handleContinue}
            onNewJourney={(classId) => {
              handleStartClass(classId);
            }}
            onInspect={setInspectEntry}
          />
        )}

        {screenMode === 'class_select' && (
          <ClassSelectScreen
            registry={CONTENT_REGISTRY}
            onSelectClass={handleStartClass}
            onInspect={setInspectEntry}
            onBack={() => setScreenMode('title')}
          />
        )}

        {screenMode === 'playing' && gameState && (
          <>
            {gameState.screen === 'map' && (
              <WorldMapScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                modalOpen={
                  showDeck ||
                  Boolean(pileView) ||
                  Boolean(inspectEntry) ||
                  Boolean(gameState.pendingDeckChoice)
                }
                onMovePosition={handleMovePosition}
                onInteractNode={handleInteractNode}
                onInteractProp={handleInteractProp}
              />
            )}

            {gameState.screen === 'combat' && (
              <CombatScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                enemyTurnBusy={enemyTurnBusy}
                fastMode={fastMode}
                modalOpen={
                  showDeck ||
                  Boolean(pileView) ||
                  Boolean(inspectEntry) ||
                  Boolean(gameState.pendingDeckChoice)
                }
                actingEnemyUid={actingEnemyUid}
                telegraphEnemyUid={telegraphEnemyUid}
                onRelicProc={handleRelicProc}
                onInspect={setInspectEntry}
                onOpenPile={(title, cards) => setPileView({ title, cards })}
                onResolveChoice={(selectedUids) => {
                  if (enemyTurnBusy) return;
                  const live = latestGameStateRef.current;
                  if (!live) return;
                  const resolvedKind = live.combat?.pendingChoice?.kind;
                  playSfx('card');
                  const next = resolveCombatChoiceAction(live, selectedUids, CONTENT_REGISTRY);
                  if (next.screen === 'reward' || next.screen === 'death') {
                    const finalScreen = next.screen;
                    const token = ++enemyTurnTokenRef.current;
                    setEnemyTurnBusy(true);
                    const combatHold = { ...next, screen: 'combat' as const };
                    latestGameStateRef.current = combatHold;
                    setGameState(combatHold);
                    playSfx(finalScreen === 'reward' ? 'victory' : 'death');
                    scheduleTimer(() => {
                      if (enemyTurnTokenRef.current !== token) return;
                      setGameState((prev) => {
                        const committed = prev ? { ...next, gameMode: prev.gameMode } : next;
                        latestGameStateRef.current = committed;
                        return committed;
                      });
                      setEnemyTurnBusy(false);
                    }, Math.round(400 * (fastMode ? 0.5 : 1)));
                  } else {
                    latestGameStateRef.current = next;
                    setGameState(next);
                    if (
                      resolvedKind === 'retain_from_hand' &&
                      next.screen === 'combat' &&
                      next.combat?.result === 'ongoing' &&
                      !next.combat.pendingChoice
                    ) {
                      void runSequentialEnemyTurn({
                        skipBeginPhase: true,
                        skipClickSfx: true,
                      });
                    } else if (
                      next.screen === 'combat' &&
                      next.combat?.result === 'ongoing' &&
                      next.combat?.forceEndTurn
                    ) {
                      void runSequentialEnemyTurn({
                        initialDelayMs: Math.round(280 * (fastMode ? 0.5 : 1)),
                        skipClickSfx: true,
                      });
                    }
                  }
                }}
                onPlayCard={(uid, targetId) => {
                  if (enemyTurnBusy) return;
                  const live = latestGameStateRef.current;
                  if (!live) return;
                  const card = live.combat?.hand.find((c) => c.uid === uid);
                  const def = card ? CONTENT_REGISTRY.cards[card.defId] : undefined;
                  // Attacks play per-hit escalating 'slash' SFX inside CombatScreen's VFX wave dispatcher
                  playSfx(def?.type === 'skill' ? 'block' : 'card');
                  const prevVfxId = live.vfxCounter;
                  const next = playCardAction(live, uid, targetId, CONTENT_REGISTRY);
                  const freshVfx = next.combat?.vfxQueue.filter((v) => v.id > prevVfxId) ?? [];
                  const staggerSpanMs = getVfxBatchStaggerSpanMs(freshVfx, fastMode);
                  // Dramatic pause on lethal player hit / victory / death so all staggered slashes & numbers land!
                  if (next.screen === 'reward' || next.screen === 'death') {
                    const finalScreen = next.screen;
                    const token = ++enemyTurnTokenRef.current;
                    setEnemyTurnBusy(true);
                    const combatHold = { ...next, screen: 'combat' as const };
                    latestGameStateRef.current = combatHold;
                    setGameState(combatHold);
                    playSfx(finalScreen === 'reward' ? 'victory' : 'death');
                    scheduleTimer(() => {
                      if (enemyTurnTokenRef.current !== token) return;
                      setGameState((prev) => {
                        const committed = prev ? { ...next, gameMode: prev.gameMode } : next;
                        latestGameStateRef.current = committed;
                        return committed;
                      });
                      setEnemyTurnBusy(false);
                    }, Math.round(400 * (fastMode ? 0.5 : 1)) + staggerSpanMs);
                  } else {
                    latestGameStateRef.current = next;
                    setGameState(next);
                    if (next.screen === 'combat' && next.combat?.result === 'ongoing' && next.combat?.forceEndTurn) {
                      void runSequentialEnemyTurn({
                        initialDelayMs: Math.round(280 * (fastMode ? 0.5 : 1)) + staggerSpanMs,
                        skipClickSfx: true,
                      });
                    }
                  }
                }}
                onEndTurn={async () => {
                  if (enemyTurnBusy) return;
                  await runSequentialEnemyTurn();
                }}
              />
            )}

            {gameState.screen === 'bonfire' && (
              <BonfireScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                modalOpen={Boolean(showDeck || pileView || inspectEntry || gameState.pendingDeckChoice)}
                onRest={() => {
                  playSfx('bonfire');
                  setGameState((prev) => (prev ? restAtBonfire(prev, CONTENT_REGISTRY) : prev));
                }}
                onLevelUp={(attr) => {
                  playSfx('levelup');
                  setGameState((prev) =>
                    prev ? levelUpAttribute(prev, attr, CONTENT_REGISTRY) : prev,
                  );
                }}
                onToggleRelic={(defId) => {
                  playSfx('click');
                  setGameState((prev) => (prev ? toggleEquipRelicAction(prev, defId) : prev));
                }}
                onDismantleRelic={(defId) => {
                  playSfx('click');
                  setGameState((prev) => (prev ? dismantleRelicAction(prev, defId) : prev));
                }}
                onUpgradeCard={(uid) => {
                  playSfx('levelup');
                  setGameState((prev) =>
                    prev ? upgradeCardAtBonfire(prev, uid, CONTENT_REGISTRY) : prev,
                  );
                }}
                onPurifyCard={(uid) => {
                  playSfx('click');
                  setGameState((prev) =>
                    prev ? purifyCardAtBonfire(prev, uid, CONTENT_REGISTRY) : prev,
                  );
                }}
                onFastTravel={(bfId) => {
                  playSfx('bonfire');
                  setGameState((prev) => (prev ? fastTravelToBonfire(prev, bfId) : prev));
                }}
                onLeave={() => {
                  playSfx('click');
                  setGameState((prev) => (prev ? { ...prev, screen: 'map' } : prev));
                }}
              />
            )}

            {gameState.screen === 'reward' && (
              <RewardScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                onClaimCard={(cid) => {
                  playSfx('card');
                  setGameState((prev) =>
                    prev ? claimCardReward(prev, cid, CONTENT_REGISTRY) : prev,
                  );
                }}
                onClaimRelic={(relicIndex) => {
                  playSfx('levelup');
                  setGameState((prev) =>
                    prev ? claimRelicReward(prev, CONTENT_REGISTRY, relicIndex) : prev,
                  );
                }}
                onFinish={() => {
                  playSfx('click');
                  setGameState((prev) => (prev ? finishReward(prev) : prev));
                }}
              />
            )}

            {gameState.screen === 'shop' && (
              <ShopScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                modalOpen={Boolean(showDeck || pileView || inspectEntry || gameState.pendingDeckChoice)}
                onBuy={(itemId) => {
                  playSfx('levelup');
                  setGameState((prev) => (prev ? buyShopItem(prev, itemId, CONTENT_REGISTRY) : prev));
                }}
                onPurify={(cardUid) => {
                  playSfx('bonfire');
                  setGameState((prev) =>
                    prev ? purifyCardAtShop(prev, cardUid, CONTENT_REGISTRY) : prev,
                  );
                }}
                onLeave={() => {
                  playSfx('click');
                  setGameState((prev) => (prev ? { ...prev, screen: 'map' } : prev));
                }}
              />
            )}

            {gameState.screen === 'event' && (
              <EventScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                onChoose={(optId) => {
                  playSfx('bonfire');
                  setGameState((prev) =>
                    prev ? chooseEventOption(prev, optId, CONTENT_REGISTRY) : prev,
                  );
                }}
                onLeave={() => {
                  playSfx('click');
                  setGameState((prev) => (prev ? { ...prev, screen: 'map', event: null } : prev));
                }}
              />
            )}

            {gameState.screen === 'death' && (
              <DeathScreen
                state={gameState}
                onRespawn={() => {
                  playSfx('bonfire');
                  setGameState((prev) => (prev ? respawnAtBonfire(prev) : prev));
                }}
              />
            )}

            {gameState.screen === 'victory' && (
              <VictoryScreen
                state={gameState}
                onContinueMap={() =>
                  setGameState((prev) => (prev ? { ...prev, screen: 'map' } : prev))
                }
                onStartNgPlus={() => {
                  playSfx('bonfire');
                  setGameState((prev) => (prev ? startNextNgPlus(prev, CONTENT_REGISTRY) : prev));
                }}
              />
            )}
          </>
        )}
      </main>

      {screenMode === 'playing' && gameState?.pendingDeckChoice && (
        <DeckChoiceModal
          state={gameState}
          choice={gameState.pendingDeckChoice}
          registry={CONTENT_REGISTRY}
          onConfirm={(selectedUids) => {
            playSfx('levelup');
            setGameState((prev) =>
              prev ? resolveDeckChoiceAction(prev, selectedUids, CONTENT_REGISTRY) : prev,
            );
          }}
        />
      )}
      {showDeck && gameState && (
        <DeckModal state={gameState} registry={CONTENT_REGISTRY} onClose={() => setShowDeck(false)} />
      )}
      {pileView && (
        <PileModal
          title={pileView.title}
          cards={pileView.cards}
          registry={CONTENT_REGISTRY}
          onClose={() => setPileView(null)}
        />
      )}
      {inspectEntry && (
        <InspectPopover entry={inspectEntry} onClose={() => setInspectEntry(null)} />
      )}
      {screenMode === 'playing' && gameState?.toast && (
        <WhisperToast
          message={gameState.toast}
          onDismiss={() => setGameState((prev) => (prev ? { ...prev, toast: null } : prev))}
        />
      )}
    </div>
    </CardInspectProvider>
    </HoverPreviewProvider>
  );
}
