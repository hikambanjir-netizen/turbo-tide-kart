// Turbo Tide Kart — entry point. Wires input, physics, AI, items, audio
// and rendering into one fixed-timestep loop, and stages the deterministic
// ?shot= scenes used for the entry screenshots.
import { VIEW_W, VIEW_H, RACERS } from './config.js';
import { createRace, startCountdown, stageShot, updateRaceProgress, buildResults } from './race-state.js';
import { updatePlayer } from './kart-physics.js';
import { updateAi } from './ai-racers.js';
import { useItem, checkItemPickup, updateHazards } from './items.js';
import { renderWorld } from './render-world.js';
import { renderHud, renderMenu, renderCountdown, renderPaused, renderFinish,
         START_BTN, AGAIN_BTN, cardRect, inRect } from './render-hud.js';
import { initInput, onClick, consumePressed, isMouseDown } from './input.js';
import { findSegment } from './track.js';
import { initAudio, sfx, setEngine, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

let state = createRace(0, seed);
if (shot) {
  stageShot(state, shot);
} else {
  // Attract-mode backdrop behind the menu: a staged mid-race scene.
  stageShot(state, 'cover');
  state.mode = 'menu';
  state.message = null;
}

function newRace(playerIdx, goCountdown) {
  state = createRace(playerIdx, seed);
  if (goCountdown) startCountdown(state);
  else { stageShot(state, 'cover'); state.mode = 'menu'; state.message = null; }
}

initInput(canvas, VIEW_W, VIEW_H);
onClick((x, y) => {
  initAudio();
  if (state.mode === 'menu') {
    for (let i = 0; i < RACERS.length; i++) {
      if (inRect(x, y, cardRect(i))) {
        if (i !== state.playerIdx) { sfx.click(); newRace(i, false); }
        return;
      }
    }
    if (inRect(x, y, START_BTN)) { sfx.click(); newRace(state.playerIdx, true); }
  } else if (state.mode === 'finish' && inRect(x, y, AGAIN_BTN)) {
    sfx.click(); newRace(state.playerIdx, true);
  } else if (state.mode === 'race') {
    useItem(state, state.player);          // click fires the held item too
  }
});

function handleKeys() {
  for (const key of consumePressed()) {
    initAudio();
    if (key === 'm') { toggleMute(); continue; }
    if (state.mode === 'menu' && (key === 'enter' || key === ' ')) newRace(state.playerIdx, true);
    else if (state.mode === 'race') {
      if (key === ' ') useItem(state, state.player);
      else if (key === 'p' || key === 'escape') state.mode = 'paused';
      else if (key === 'r') newRace(state.playerIdx, true);
    } else if (state.mode === 'paused') {
      if (key === 'p' || key === 'escape') state.mode = 'race';
      else if (key === 'r') newRace(state.playerIdx, true);
    } else if (state.mode === 'finish' && (key === 'r' || key === 'enter')) {
      newRace(state.playerIdx, true);
    } else if (state.mode === 'countdown' && key === 'r') newRace(state.playerIdx, true);
  }
}

function update(dt) {
  state.time += dt;
  handleKeys();
  if (shot) return;                        // screenshot scenes stay staged
  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown - 0.6);
    if (shown !== state.lastCountShown && shown >= 1 && shown <= 3) {
      state.lastCountShown = shown; sfx.count(false);
    }
    if (state.countdown <= 0) {
      state.mode = 'race';
      state.message = { text: 'GO!', until: state.time + 1.1 };
      sfx.count(true);
    }
    setEngine(0.12, true);
    return;
  }
  if (state.mode !== 'race') { setEngine(0, false); return; }

  updatePlayer(state, dt);
  updateAi(state, dt);
  checkItemPickup(state, state.player);
  updateHazards(state, dt, state.segments);
  const events = [];
  updateRaceProgress(state, dt, events);
  if (events.includes('lap')) sfx.lap();
  if (events.includes('playerFinished')) {
    state.results = buildResults(state);
    state.mode = 'finish';
    sfx.fanfare();
  }
  // Parallax layers drift against the curve the player is cornering through.
  const seg = findSegment(state.player.distance);
  const speedRatio = state.player.speed / (200 * 62);
  state.skyOffset += seg.curve * speedRatio * dt * 900;
  state.hillOffset += seg.curve * speedRatio * dt * 2600;
  setEngine(Math.min(1, speedRatio), true);
}

function render() {
  renderWorld(ctx, state);
  if (state.mode === 'menu') renderMenu(ctx, state);
  else if (state.mode === 'countdown') renderCountdown(ctx, state);
  else if (state.mode === 'finish') renderFinish(ctx, state);
  else { renderHud(ctx, state); if (state.mode === 'paused') renderPaused(ctx, state); }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
