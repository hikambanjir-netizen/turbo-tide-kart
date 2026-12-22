// HUD and screens: race HUD (position, lap, speed, item slot, minimap),
// title/menu with racer select, countdown, pause and the finish podium.
import { VIEW_W, VIEW_H, RACERS, ITEMS, TOTAL_LAPS, MAX_SPEED, fmtTime, clamp } from './config.js';
import { lapOf, playerPosition } from './race-state.js';
import { drawKart } from './render-world.js';
import { isMuted } from './audio.js';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(22,18,44,${alpha})`;
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}
function text(ctx, str, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,14,40,0.55)';
  ctx.fillText(str, x + 2, y + 3);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// Minimap outline integrated from the track's own curves, scaled to a box.
let minimapPoints = null;
function buildMinimap() {
  // Stylised circuit outline: harbour sweep, esses and the lighthouse
  // hairpin dent, generated as a modulated loop so dots travel the lap.
  minimapPoints = [];
  for (let i = 0; i < 140; i++) {
    const t = i / 140 * Math.PI * 2;
    const dent = Math.exp(-Math.pow((t - 3.65) / 0.42, 2)) * 0.34;
    const rx = 0.42 - dent * 0.5 + Math.sin(t * 3) * 0.035;
    const ry = 0.4 - dent + Math.cos(t * 2) * 0.03;
    minimapPoints.push([0.5 + Math.cos(t - Math.PI / 2) * rx, 0.52 + Math.sin(t - Math.PI / 2) * ry]);
  }
}
function drawMinimap(ctx, state, x, y, w, h) {
  if (!minimapPoints) buildMinimap();
  panel(ctx, x, y, w, h, 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  minimapPoints.forEach(([px, py], i) => {
    const sx = x + px * w, sy = y + py * h;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,70,110,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  const dot = (kart, r, ring) => {
    const frac = ((kart.distance % state.trackLength) + state.trackLength) % state.trackLength / state.trackLength;
    const idx = Math.floor(frac * minimapPoints.length) % minimapPoints.length;
    const [px, py] = minimapPoints[idx];
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + px * w, y + py * h, r, 0, Math.PI * 2); ctx.fill();
    if (ring) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke(); }
  };
  for (const kart of state.aiKarts) dot(kart, 4.5, false);
  dot(state.player, 6.5, true);
}

export function renderHud(ctx, state) {
  const p = state.player;
  const pos = playerPosition(state);
  const lap = lapOf(state, p);
  // Position + lap, top-left, readable at thumbnail size.
  panel(ctx, 22, 20, 252, 118);
  text(ctx, `${pos}`, 48, 66, 76, pos === 1 ? '#ffe74c' : '#ffffff');
  text(ctx, `/ 8`, 112, 82, 34, '#cfd4ff');
  text(ctx, `LAP ${lap}/${TOTAL_LAPS}`, 48, 118, 30, '#ffd6a5');
  // Timer + best lap, top-right.
  panel(ctx, VIEW_W - 262, 20, 240, 86);
  text(ctx, fmtTime(state.raceTime), VIEW_W - 42, 52, 40, '#ffffff', 'right');
  text(ctx, state.bestLap ? `BEST ${fmtTime(state.bestLap)}` : 'HARBOR GP · 3 LAPS',
    VIEW_W - 42, 86, 19, '#cfd4ff', 'right', 700);
  // Minimap bottom-left.
  drawMinimap(ctx, state, 22, VIEW_H - 168, 196, 146);
  // Item slot above the minimap.
  const slotX = 22, slotY = VIEW_H - 282, slotS = 96;
  panel(ctx, slotX, slotY, slotS, slotS, 0.68);
  if (p.item) {
    const item = ITEMS[p.item];
    ctx.fillStyle = item.colour;
    rr(ctx, slotX + 10, slotY + 10, slotS - 20, slotS - 20, 14); ctx.fill();
    text(ctx, item.icon, slotX + slotS / 2, slotY + slotS / 2 - 4, 46, '#ffffff', 'center', 900);
    text(ctx, item.name.toUpperCase(), slotX + slotS / 2, slotY + slotS + 18, item.name.length > 11 ? 14 : 17, '#ffe8d6', 'center');
    text(ctx, 'SPACE', slotX + slotS / 2, slotY - 16, 16, '#cfd4ff', 'center', 700);
  } else {
    text(ctx, '?', slotX + slotS / 2, slotY + slotS / 2, 44, 'rgba(255,255,255,0.4)', 'center', 900);
    text(ctx, 'ITEM', slotX + slotS / 2, slotY + slotS + 18, 17, 'rgba(255,255,255,0.65)', 'center');
  }
  if (p.shield) text(ctx, '◎ SHIELD', slotX + slotS + 14, slotY + 30, 20, '#8be9fd');
  // Speedometer bottom-right with a boost arc.
  const kmh = Math.round(p.speed / MAX_SPEED * 148);
  panel(ctx, VIEW_W - 252, VIEW_H - 142, 230, 120);
  text(ctx, `${kmh}`, VIEW_W - 118, VIEW_H - 92, 62, p.boostTimer > 0 ? '#ffb703' : '#ffffff', 'right', 900);
  text(ctx, 'km/h', VIEW_W - 42, VIEW_H - 72, 24, '#cfd4ff', 'right', 700);
  const barW = 186, fill = clamp(p.speed / (MAX_SPEED * 1.45), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, VIEW_W - 232, VIEW_H - 48, barW, 14, 7); ctx.fill();
  ctx.fillStyle = p.boostTimer > 0 ? '#ff9f1c' : '#2ec4b6';
  if (fill > 0.02) { rr(ctx, VIEW_W - 232, VIEW_H - 48, barW * fill, 14, 7); ctx.fill(); }
  // Drift charge meter under the kart.
  if (p.driftDir !== 0) {
    const charge = clamp(p.driftTime / 1.35, 0, 1);
    ctx.fillStyle = 'rgba(22,18,44,0.6)'; rr(ctx, VIEW_W / 2 - 110, VIEW_H - 34, 220, 20, 10); ctx.fill();
    ctx.fillStyle = p.driftLevel === 2 ? '#ff9f1c' : p.driftLevel === 1 ? '#4cc9f0' : '#adb5bd';
    if (charge > 0.02) { rr(ctx, VIEW_W / 2 - 106, VIEW_H - 30, 212 * charge, 12, 6); ctx.fill(); }
    text(ctx, 'DRIFT', VIEW_W / 2, VIEW_H - 23, 15, '#ffffff', 'center');
  }
  // Event banner.
  if (state.message && state.time < state.message.until) {
    ctx.font = `900 40px ${FONT}`;
    const w = ctx.measureText(state.message.text).width + 56;
    panel(ctx, VIEW_W / 2 - w / 2, 26, w, 64, 0.66);
    text(ctx, state.message.text, VIEW_W / 2, 59, 40, '#ffe74c', 'center', 900);
  }
  text(ctx, isMuted() ? 'M muted' : 'M mute · P pause', VIEW_W - 24, 128, 16, 'rgba(255,255,255,0.75)', 'right', 600);
}

// ---- Menu ------------------------------------------------------------------
export const START_BTN = { x: VIEW_W / 2 - 170, y: 548, w: 340, h: 68 };
export const cardRect = (i) => ({ x: 52 + i * 148, y: 300, w: 136, h: 196 });
const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export { inRect };

export function renderMenu(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(30,20,64,0.55)'); grad.addColorStop(0.55, 'rgba(30,20,64,0.34)');
  grad.addColorStop(1, 'rgba(22,16,48,0.85)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'TURBO TIDE KART', VIEW_W / 2, 92, 88, '#ffe74c', 'center', 900);
  text(ctx, '★  HARBOR GRAND PRIX  ★', VIEW_W / 2, 152, 34, '#ffffff', 'center', 800);
  text(ctx, '8 racers · 3 laps · items, drifts and one very sneaky pier shortcut',
    VIEW_W / 2, 196, 23, '#ffe8d6', 'center', 600);
  text(ctx, 'CHOOSE YOUR RACER', VIEW_W / 2, 262, 24, '#cfd4ff', 'center', 800);
  RACERS.forEach((racer, i) => {
    const r = cardRect(i);
    const selected = i === state.playerIdx;
    ctx.fillStyle = selected ? 'rgba(255,231,76,0.92)' : 'rgba(24,20,50,0.72)';
    rr(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 4 : 2;
    rr(ctx, r.x, r.y, r.w, r.h, 16); ctx.stroke();
    drawKart(ctx, r.x + r.w / 2, r.y + 118, 104, racer, { time: state.time + i });
    text(ctx, racer.name, r.x + r.w / 2, r.y + 142, 27, selected ? '#3d2c00' : '#ffffff', 'center', 900);
    text(ctx, racer.title, r.x + r.w / 2, r.y + 170, racer.title.length > 15 ? 13 : 15, selected ? '#6b5300' : '#cfd4ff', 'center', 600);
  });
  // Start button.
  const b = START_BTN;
  const pulse = 1 + Math.sin(state.time * 4) * 0.015;
  ctx.save(); ctx.translate(VIEW_W / 2, b.y + b.h / 2); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff5964'; rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 20); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 20); ctx.stroke();
  text(ctx, '▶  START RACE', 0, 2, 36, '#ffffff', 'center', 900);
  ctx.restore();
  text(ctx, 'W/↑ drive · A D steer · SHIFT drift (release = turbo) · SPACE item · P pause · R restart',
    VIEW_W / 2, 664, 21, '#ffffff', 'center', 700);
  text(ctx, 'Grab item boxes, mind the oil, and try the pier inside the lighthouse hairpin…',
    VIEW_W / 2, 694, 19, '#ffd6a5', 'center', 600);
}

export function renderCountdown(ctx, state) {
  renderHud(ctx, state);
  const n = Math.ceil(state.countdown - 0.6);
  const label = state.countdown <= 0.6 ? 'GO!' : `${clamp(n, 1, 3)}`;
  const frac = state.countdown % 1;
  const scale = label === 'GO!' ? 1.15 : 1 + (1 - frac) * 0.12;
  ctx.save(); ctx.translate(VIEW_W / 2, 250); ctx.scale(scale, scale);
  text(ctx, label, 0, 0, label === 'GO!' ? 130 : 150, label === 'GO!' ? '#80ffdb' : '#ffe74c', 'center', 900);
  ctx.restore();
  panel(ctx, VIEW_W / 2 - 300, 356, 600, 52, 0.6);
  text(ctx, 'Hold W to launch — release a drift for turbo!', VIEW_W / 2, 383, 24, '#ffffff', 'center', 700);
}

export function renderPaused(ctx, state) {
  ctx.fillStyle = 'rgba(18,14,40,0.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 260, 220, 520, 280, 0.85);
  text(ctx, 'PAUSED', VIEW_W / 2, 292, 58, '#ffe74c', 'center', 900);
  text(ctx, 'P / Esc — resume', VIEW_W / 2, 362, 26, '#ffffff', 'center', 700);
  text(ctx, 'R — restart race', VIEW_W / 2, 404, 26, '#ffffff', 'center', 700);
  text(ctx, 'M — mute music & engine', VIEW_W / 2, 446, 26, '#ffffff', 'center', 700);
}

// ---- Finish / podium ---------------------------------------------------------
export const AGAIN_BTN = { x: VIEW_W / 2 - 160, y: 612, w: 320, h: 60 };
export function renderFinish(ctx, state) {
  ctx.fillStyle = 'rgba(20,14,46,0.45)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const results = state.results || [];
  const playerPlace = results.findIndex((r) => r.kart.isPlayer) + 1;
  text(ctx, playerPlace === 1 ? '🏆 YOU WIN THE HARBOR GP!' : `FINISH — ${playerPlace}${['st','nd','rd'][playerPlace - 1] || 'th'} PLACE`,
    VIEW_W / 2, 66, 54, '#ffe74c', 'center', 900);
  // Podium blocks for the top three.
  const podium = [results[1], results[0], results[2]];
  const heights = [86, 128, 62], labels = ['2', '1', '3'];
  podium.forEach((entry, i) => {
    if (!entry) return;
    const cx = VIEW_W / 2 + (i - 1) * 238;
    const blockY = 430 - heights[i];
    drawKart(ctx, cx, blockY + 6, 168, entry.kart.racer, { time: state.time + i * 2, boosting: i === 1 });
    ctx.fillStyle = ['#adb5bd', '#ffd23f', '#e08e45'][i];
    rr(ctx, cx - 104, blockY, 208, heights[i], 10); ctx.fill();
    text(ctx, labels[i], cx, blockY + heights[i] / 2, 52, '#3d2c00', 'center', 900);
    text(ctx, entry.kart.racer.name + (entry.kart.isPlayer ? ' (YOU)' : ''), cx, blockY - 152, 28, '#ffffff', 'center', 900);
  });
  // Full results table.
  panel(ctx, VIEW_W / 2 - 330, 448, 660, 148, 0.78);
  results.forEach((entry, i) => {
    const col = i < 4 ? 0 : 1, row = i % 4;
    const x = VIEW_W / 2 - 300 + col * 330, y = 478 + row * 32;
    ctx.fillStyle = entry.kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 8, y, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${entry.kart.racer.name}${entry.kart.isPlayer ? ' (YOU)' : ''}`,
      x + 26, y, 22, entry.kart.isPlayer ? '#ffe74c' : '#ffffff', 'left', 800);
    text(ctx, fmtTime(entry.time), x + 300, y, 22, '#cfd4ff', 'right', 700);
  });
  if (state.bestLap) text(ctx, `Your best lap ${fmtTime(state.bestLap)}`, VIEW_W / 2, 112, 22, '#ffd6a5', 'center', 700);
  const b = AGAIN_BTN;
  ctx.fillStyle = '#2ec4b6'; rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.stroke();
  text(ctx, '↻  RACE AGAIN', VIEW_W / 2, b.y + b.h / 2 + 2, 32, '#ffffff', 'center', 900);
}
