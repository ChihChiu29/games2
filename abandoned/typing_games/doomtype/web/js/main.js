import { DoomTypeGame } from "./game.js";
import { DoomRenderer, SpriteBank, CANVAS_W, CANVAS_H } from "./render.js";
import { DoomAudio } from "./audio.js";
import { loadDictionary } from "./weapons.js";

const canvas = document.getElementById("game");
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const audio = new DoomAudio();
const sprites = new SpriteBank();
const game = new DoomTypeGame(audio);
const renderer = new DoomRenderer(canvas, sprites, audio);

// Load full 9,275-word Hunspell English dictionary and re-roll starter words if still on Title
loadDictionary().then(() => {
  if (game.state === "TITLE") {
    game.resetRun(true);
  }
});

// Expose for debugging/testing
window.__DOOMTYPE__ = { game, audio, renderer };

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (["Tab", " ", "Backspace", "Enter", "Escape"].includes(e.key)) {
    e.preventDefault();
  }
  game.handleKey(e.key, e.code);
});

canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
  const sy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

  for (const z of renderer.clickZones) {
    if (sx >= z.x && sx <= z.x + z.w && sy >= z.y && sy <= z.y + z.h) {
      if (z.action === "start") game.startRun();
      else if (z.action === "retry") { if (game.gameOverLock <= 0) game.startRun(); }
      else if (z.action === "levelup") game.openLevelUp();
      else if (z.action === "next_track") audio.nextTrack();
      else if (z.action === "toggle_mute") audio.toggleMute();
      else if (z.action.startsWith("pick_")) game.pickLevelUp(Number(z.action.slice(5)));
      break;
    }
  }
});

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  game.update(dt);
  renderer.render(game, ts);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
