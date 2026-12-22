import { useEffect, useState } from 'react';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  buyShopItem,
  chooseEventOption,
  claimCardReward,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  dismantleRelicAction,
  endTurnAction,
  fastTravelToBonfire,
  finishReward,
  levelUpAttribute,
  moveToNode,
  playCardAction,
  purifyCardAtBonfire,
  respawnAtBonfire,
  restAtBonfire,
  serializeSave,
  startNextNgPlus,
  toggleEquipRelicAction,
  upgradeCardAtBonfire,
} from '../engine/game';
import type { GameState } from '../engine/types';
import { isMuted, playSfx, setMuted } from './audio';
import { TopHud } from './components/TopHud';
import { EmberCanvas } from './EmberCanvas';
import { BonfireScreen } from './screens/BonfireScreen';
import { ClassSelectScreen } from './screens/ClassSelectScreen';
import { CombatScreen } from './screens/CombatScreen';
import {
  DeathScreen,
  DeckModal,
  EventScreen,
  RewardScreen,
  ShopScreen,
  VictoryScreen,
} from './screens/OverlayScreens';
import { TitleScreen } from './screens/TitleScreen';
import { WorldMapScreen } from './screens/WorldMapScreen';

const SAVE_KEY = 'soulslay_autosave_v1';
const APP_VERSION = '0.2.3';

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
  const [muted, setMutedState] = useState(() => isMuted());

  // Autosave whenever active run updates
  useEffect(() => {
    if (gameState && screenMode === 'playing') {
      try {
        localStorage.setItem(SAVE_KEY, serializeSave(gameState));
        setHasSave(true);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [gameState, screenMode]);

  // Auto-clear toast
  useEffect(() => {
    if (!gameState?.toast) return;
    const t = setTimeout(() => {
      setGameState((prev) => (prev ? { ...prev, toast: null } : prev));
    }, 3200);
    return () => clearTimeout(t);
  }, [gameState?.toast]);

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

  const currentBiomeId =
    gameState && screenMode === 'playing'
      ? gameState.map.nodes[gameState.currentNodeId]?.biomeId
      : 'ashen_outskirts';
  const emberTint =
    gameState?.screen === 'death'
      ? 'blood'
      : currentBiomeId === 'sunken_crypt'
        ? 'crypt'
        : 'ember';

  return (
    <div className="app-shell">
      <EmberCanvas tint={emberTint} />

      {screenMode === 'playing' && gameState && (
        <TopHud
          state={gameState}
          registry={CONTENT_REGISTRY}
          muted={muted}
          onToggleMute={toggleMute}
          onOpenDeck={() => setShowDeck(true)}
          onGoTitle={() => setScreenMode('title')}
        />
      )}

      {screenMode === 'playing' && gameState?.toast && (
        <div className="toast-banner" data-testid="toast-banner">
          {gameState.toast}
        </div>
      )}

      <main className="screen-body">
        {screenMode === 'title' && (
          <TitleScreen
            hasSave={hasSave}
            version={APP_VERSION}
            onContinue={handleContinue}
            onNewJourney={() => {
              playSfx('click');
              setScreenMode('class_select');
            }}
          />
        )}

        {screenMode === 'class_select' && (
          <ClassSelectScreen
            registry={CONTENT_REGISTRY}
            onSelectClass={handleStartClass}
            onBack={() => setScreenMode('title')}
          />
        )}

        {screenMode === 'playing' && gameState && (
          <>
            {gameState.screen === 'map' && (
              <WorldMapScreen
                state={gameState}
                onTravel={(nodeId) => {
                  playSfx('click');
                  setGameState((prev) => (prev ? moveToNode(prev, nodeId, CONTENT_REGISTRY) : prev));
                }}
              />
            )}

            {gameState.screen === 'combat' && (
              <CombatScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                onPlayCard={(uid, targetId) => {
                  const card = gameState.combat?.hand.find((c) => c.uid === uid);
                  const def = card ? CONTENT_REGISTRY.cards[card.defId] : undefined;
                  playSfx(def?.type === 'attack' ? 'slash' : def?.type === 'skill' ? 'block' : 'card');
                  setGameState((prev) => {
                    if (!prev) return prev;
                    const next = playCardAction(prev, uid, targetId, CONTENT_REGISTRY);
                    if (next.screen === 'reward') playSfx('victory');
                    if (next.screen === 'death') playSfx('death');
                    return next;
                  });
                }}
                onEndTurn={() => {
                  playSfx('click');
                  setGameState((prev) => {
                    if (!prev) return prev;
                    const next = endTurnAction(prev, CONTENT_REGISTRY);
                    if (next.screen === 'reward') playSfx('victory');
                    if (next.screen === 'death') playSfx('death');
                    return next;
                  });
                }}
              />
            )}

            {gameState.screen === 'bonfire' && (
              <BonfireScreen
                state={gameState}
                registry={CONTENT_REGISTRY}
                onRest={() => {
                  playSfx('bonfire');
                  setGameState((prev) => (prev ? restAtBonfire(prev) : prev));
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
                  setGameState((prev) => (prev ? purifyCardAtBonfire(prev, uid) : prev));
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
                  setGameState((prev) => (prev ? claimCardReward(prev, cid) : prev));
                }}
                onClaimRelic={() => {
                  playSfx('levelup');
                  setGameState((prev) => (prev ? claimRelicReward(prev) : prev));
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
                onBuy={(itemId) => {
                  playSfx('levelup');
                  setGameState((prev) => (prev ? buyShopItem(prev, itemId) : prev));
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

      {showDeck && gameState && (
        <DeckModal state={gameState} registry={CONTENT_REGISTRY} onClose={() => setShowDeck(false)} />
      )}
    </div>
  );
}
