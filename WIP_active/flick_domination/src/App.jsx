import React from 'react';

export default function App() {
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';

  return (
    <main className="app-shell">
      <header className="title-block" data-layout-id="title-block">
        <h1 className="title-heading">Flick Domination</h1>
        <p className="title-version">v{version}</p>
      </header>
      <section className="stage-placeholder" data-layout-id="stage-placeholder">
        Grand strategy map &amp; turn-based flick battle scaffold ready.
      </section>
    </main>
  );
}
