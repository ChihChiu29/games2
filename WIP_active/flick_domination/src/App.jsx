import React, { useEffect, useRef } from 'react';
import { PhaserBattleHost } from './runtime/phaser_host.js';

export default function App() {
  const stageRef = useRef(null);
  const hostRef = useRef(null);
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.2.0';

  useEffect(() => {
    if (!stageRef.current) return undefined;
    const host = new PhaserBattleHost(stageRef.current);
    hostRef.current = host;
    return () => {
      host.destroy();
      hostRef.current = null;
    };
  }, []);

  return (
    <main className="battle-root">
      <div ref={stageRef} className="battle-canvas-host" />
      <button
        type="button"
        className="brass-reset-btn"
        data-layout-id="brass-reset-btn"
        aria-label="Reset Units"
        title="Reset Units"
        onClick={() => hostRef.current?.resetBoard()}
      >
        ↻
      </button>
      <span className="version-stamp" data-layout-id="version-stamp">
        v{version}
      </span>
    </main>
  );
}
