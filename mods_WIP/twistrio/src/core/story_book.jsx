import React, { useEffect, useState } from 'react';

/**
 * StoryBookOverlay — Single unified, reusable Illustrated Cartoon-Book Reader.
 * Renders any declarative story from stories.js one full 4:3 Style #1 papercraft
 * comic page at a time, with page-turn animations, speech bubbles, SFX, Back, and Skip.
 */
export function StoryBookOverlay({ story, sfx, onFinish }) {
  const [pageIdx, setPageIdx] = useState(0);

  const pages = story?.pages || [];
  const total = pages.length;
  const page = pages[pageIdx] || pages[0];
  const isLast = pageIdx >= total - 1;

  useEffect(() => {
    setPageIdx(0);
    sfx?.play(pages[0]?.sfx || 'paper');
  }, [story?.id, sfx]);

  if (!story || !page) return null;

  const handleNext = () => {
    if (isLast) {
      sfx?.play('click');
      onFinish?.();
      return;
    }
    const next = pageIdx + 1;
    setPageIdx(next);
    sfx?.play(pages[next]?.sfx || 'paper');
  };

  const handlePrev = (e) => {
    e.stopPropagation();
    if (pageIdx <= 0) return;
    setPageIdx(pageIdx - 1);
    sfx?.play('paper');
  };

  const handleSkip = (e) => {
    e.stopPropagation();
    sfx?.play('click');
    onFinish?.();
  };

  return (
    <div
      className="storybook-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${story.ribbonLabel}: ${story.title}`}
      onClick={handleNext}
    >
      <div className="storybook-book">
        {/* Top Comic-Book Header Strip */}
        <div className="storybook-header">
          <div className="storybook-title-group">
            <span className="storybook-chapter-pill">{story.ribbonLabel}</span>
            <h2 className="storybook-title">{story.title}</h2>
          </div>
          <button
            type="button"
            className="storybook-skip-btn"
            onClick={handleSkip}
            aria-label="Skip intro"
          >
            SKIP ▸▸
          </button>
        </div>

        {/* Full-Width Illustrated Style #1 Papercraft Comic Panel */}
        <div key={page.id || pageIdx} className="storybook-spread">
          <div className="storybook-art-frame">
            <img
              src={page.art}
              alt={page.alt || story.title}
              className="storybook-art-img"
              draggable="false"
            />
            {page.caption && (
              <span className="comic-caption">{page.caption}</span>
            )}
            {page.stamp && (
              <span className="comic-stamp">{page.stamp}</span>
            )}
            <span className="storybook-page-num">
              {pageIdx + 1} / {total}
            </span>
          </div>

          {/* Crisp Cut-Paper Dialogue Bubble Below Artwork (never blocks faces!) */}
          <div
            className={`storybook-dialogue style-${page.style || 'talk'} accent-${page.speakerAccent || 'coral'}`}
          >
            <div className="storybook-dialogue-tail" aria-hidden="true" />
            {page.speaker && (
              <span className={`storybook-speaker accent-${page.speakerAccent || 'coral'}`}>
                {page.speaker}
              </span>
            )}
            <p className="storybook-dialogue-text">{page.text}</p>
          </div>
        </div>

        {/* Bottom Page-Turn Bar */}
        <div className="storybook-footer">
          <div className="storybook-nav-left">
            {pageIdx > 0 ? (
              <button
                type="button"
                className="storybook-back-btn"
                onClick={handlePrev}
                aria-label="Previous panel"
              >
                ◂
              </button>
            ) : (
              <span className="storybook-back-spacer" />
            )}
            <div className="storybook-dots" aria-hidden="true">
              {pages.map((p, i) => (
                <span
                  key={p.id || i}
                  className={`storybook-dot ${i <= pageIdx ? 'filled' : ''} ${i === pageIdx ? 'active' : ''}`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`storybook-next-btn ${isLast ? 'ready' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
          >
            {isLast ? `${story.ctaLabel || "LET'S GO!"} ▸` : 'NEXT ▸'}
          </button>
        </div>
      </div>
    </div>
  );
}
