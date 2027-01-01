// TetriStriKe — Unified Multi-Touch + Keyboard Input Owner

export class InputManager {
  constructor(canvas, getLayout, callbacks = {}) {
    this.canvas = canvas;
    this.getLayout = getLayout;
    this.callbacks = callbacks;

    this.keys = new Set();
    this.stickTouchId = null;
    this.stickOrigin = null;
    this.stickVec = { x: 0, y: 0 };

    this.touchButtons = {
      rotate: new Set(),
      capture: new Set(),
      skill: new Set(),
    };
    this.mouseButtons = {
      rotate: false,
      capture: false,
      skill: false,
    };
    // Latched discrete tap actions so fast sub-frame taps are never dropped between rAF ticks
    this.pendingRotate = false;
    this.pendingSkill = false;

    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'KeyP' || code === 'Escape') {
          this.callbacks.onTogglePause?.();
        } else if (code === 'KeyR' || code === 'Enter') {
          this.callbacks.onRestartIfOver?.();
        } else if (code === 'KeyJ' || code === 'KeyE') {
          this.pendingRotate = true;
        } else if (code === 'KeyL' || code === 'KeyQ') {
          this.pendingSkill = true;
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.stickTouchId = null;
      this.stickOrigin = null;
      this.stickVec = { x: 0, y: 0 };
      this.touchButtons.rotate.clear();
      this.touchButtons.capture.clear();
      this.touchButtons.skill.clear();
    });

    const toCanvasPos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const hitPause = (pos) => {
      const layout = this.getLayout();
      if (!layout || !layout.pauseBtn) return false;
      const pb = layout.pauseBtn;
      return Math.hypot(pos.x - pb.x, pos.y - pb.y) <= pb.r * 1.35;
    };

    const hitButton = (pos) => {
      const layout = this.getLayout();
      if (!layout) return null;
      for (const [name, b] of Object.entries(layout.buttons)) {
        if (Math.hypot(pos.x - b.x, pos.y - b.y) <= b.r * 1.12) {
          return name;
        }
      }
      return null;
    };

    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const layout = this.getLayout();
      for (const t of e.changedTouches) {
        const pos = toCanvasPos(t.clientX, t.clientY);
        if (hitPause(pos)) {
          this.callbacks.onTogglePause?.();
          continue;
        }
        if (this.callbacks.onOverlayTap?.(pos)) continue;

        const btn = hitButton(pos);
        if (btn) {
          this.touchButtons[btn].add(t.identifier);
          if (btn === 'rotate') this.pendingRotate = true;
          if (btn === 'skill') this.pendingSkill = true;
        } else if (this.stickTouchId === null && layout && pos.x <= layout.canvasW * 0.65) {
          this.stickTouchId = t.identifier;
          this.stickOrigin = { x: pos.x, y: pos.y };
          this.stickVec = { x: 0, y: 0 };
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const layout = this.getLayout();
      const maxR = layout ? layout.stickZone.r : 46;
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickTouchId && this.stickOrigin) {
          const pos = toCanvasPos(t.clientX, t.clientY);
          const dx = pos.x - this.stickOrigin.x;
          const dy = pos.y - this.stickOrigin.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            this.stickVec = { x: 0, y: 0 };
          } else {
            const clamped = Math.min(dist, maxR) / maxR;
            this.stickVec = { x: (dx / dist) * clamped, y: (dy / dist) * clamped };
          }
        }
      }
    }, { passive: false });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickTouchId) {
          this.stickTouchId = null;
          this.stickOrigin = null;
          this.stickVec = { x: 0, y: 0 };
        }
        this.touchButtons.rotate.delete(t.identifier);
        this.touchButtons.capture.delete(t.identifier);
        this.touchButtons.skill.delete(t.identifier);
      }
    };
    this.canvas.addEventListener('touchend', endTouch, { passive: false });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: false });

    // Mouse click support for on-canvas buttons & overlays
    this.canvas.addEventListener('mousedown', (e) => {
      const pos = toCanvasPos(e.clientX, e.clientY);
      if (hitPause(pos)) {
        this.callbacks.onTogglePause?.();
        return;
      }
      if (this.callbacks.onOverlayTap?.(pos)) return;
      const btn = hitButton(pos);
      if (btn) {
        this.mouseButtons[btn] = true;
        if (btn === 'rotate') this.pendingRotate = true;
        if (btn === 'skill') this.pendingSkill = true;
      }
    });
    window.addEventListener('mouseup', () => {
      this.mouseButtons.rotate = false;
      this.mouseButtons.capture = false;
      this.mouseButtons.skill = false;
    });
  }

  sample() {
    let moveX = this.stickVec.x;
    let moveY = this.stickVec.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const rotatePressed =
      this.pendingRotate ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyE') ||
      this.touchButtons.rotate.size > 0 ||
      this.mouseButtons.rotate;

    const captureHeld =
      this.keys.has('KeyK') ||
      this.keys.has('Space') ||
      this.touchButtons.capture.size > 0 ||
      this.mouseButtons.capture;

    const skillPressed =
      this.pendingSkill ||
      this.keys.has('KeyL') ||
      this.keys.has('KeyQ') ||
      this.touchButtons.skill.size > 0 ||
      this.mouseButtons.skill;

    return {
      moveX,
      moveY,
      rotatePressed,
      captureHeld,
      skillPressed,
      stickOrigin: this.stickOrigin,
    };
  }

  consumeDiscrete() {
    this.pendingRotate = false;
    this.pendingSkill = false;
  }
}
