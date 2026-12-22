// World renderer: sunset sky with parallax harbour skyline, the pseudo-3D
// segment road with rumble strips and fog, procedural dockside scenery,
// item boxes, oil slicks and every kart (drawn back-to-front).
import { VIEW_W, VIEW_H, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, PLAYER_Z, clamp } from './config.js';
import { findSegment } from './track.js';

const FOG_COLOUR = '255,154,108';
const COLOURS = {
  light: { road: '#565b7d', ground: '#2f7f86', rumble: '#f8f9fa', lane: '#ffe8d6' },
  dark:  { road: '#4c5170', ground: '#2a757e', rumble: '#e63946', lane: null },
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * VIEW_W / 2);
}
const rr = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
};

export function renderWorld(ctx, state) {
  drawSky(ctx, state);
  const player = state.player;
  const position = ((player.distance - PLAYER_Z) % state.trackLength + state.trackLength) % state.trackLength;
  const baseSegment = findSegment(position);
  const basePercent = ((position % 200) + 200) % 200 / 200;
  const playerSegment = findSegment(player.distance);
  const playerPercent = ((player.distance % 200) + 200) % 200 / 200;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;
  let maxY = VIEW_H;
  let x = 0, dx = -(baseSegment.curve * basePercent);

  // Bucket AI karts into their segments for back-to-front drawing.
  for (const seg of state.segments) seg.karts.length = 0;
  for (const kart of state.aiKarts) {
    const rel = kart.distance - player.distance;
    if (rel > 220 && rel < DRAW_DIST * 200) findSegment(kart.distance).karts.push(kart);
  }

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = state.segments[(baseSegment.index + n) % state.segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.visible = false;
    seg.fog = Math.pow(n / DRAW_DIST, 2) * 0.82;
    seg.clip = maxY;
    const camZ = position - (seg.looped ? state.trackLength : 0);
    project(seg.p1, player.offset * ROAD_W - x, CAM_H + playerY, camZ);
    project(seg.p2, player.offset * ROAD_W - x - dx, CAM_H + playerY, camZ);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    seg.visible = true;
    renderSegment(ctx, seg);
    maxY = seg.p1.screen.y;
  }

  // Scenery, item boxes, oil and rival karts, far to near.
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = state.segments[(baseSegment.index + n) % state.segments.length];
    for (const sprite of seg.sprites) drawSprite(ctx, state, seg, sprite);
    if (seg.itemBox && !seg.itemBox.taken) drawItemBox(ctx, state, seg);
    if (seg.oil) drawOil(ctx, seg);
    for (const kart of seg.karts) drawRivalKart(ctx, state, seg, kart);
    if (seg.visible && seg.fog > 0.02) {
      ctx.fillStyle = `rgba(${FOG_COLOUR},${seg.fog * 0.55})`;
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }
  drawShockwaves(ctx, state);
  drawPlayerKart(ctx, state);
}

function renderSegment(ctx, seg) {
  const c = COLOURS[seg.colour];
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const r1 = p1.w / 7, r2 = p2.w / 7;
  const l1 = p1.w / 42, l2 = p2.w / 42;
  ctx.fillStyle = c.ground;
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  if (seg.shortcut) {                                        // plank pier inside the hairpin
    polygon(ctx, p1.x - p1.w * 2.05, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w * 2.05, p2.y,
      seg.colour === 'light' ? '#a67c52' : '#966f47');
    ctx.fillStyle = 'rgba(60,38,20,0.4)';
    ctx.fillRect(0, p2.y, VIEW_W, Math.max(1, (p1.y - p2.y) * 0.14));
  }
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, c.rumble);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, c.rumble);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c.road);
  if (seg.index < 2) {                                       // chequered start line
    for (let i = 0; i < 8; i++) {
      const xa1 = p1.x - p1.w + (2 * p1.w / 8) * i, xa2 = p2.x - p2.w + (2 * p2.w / 8) * i;
      polygon(ctx, xa1, p1.y, xa1 + 2 * p1.w / 8, p1.y, xa2 + 2 * p2.w / 8, p2.y, xa2, p2.y,
        (i + seg.index) % 2 ? '#f8f9fa' : '#212529');
    }
  } else if (c.lane) {
    for (const laneX of [-0.34, 0.34]) {
      polygon(ctx, p1.x + p1.w * laneX - l1, p1.y, p1.x + p1.w * laneX + l1, p1.y,
        p2.x + p2.w * laneX + l2, p2.y, p2.x + p2.w * laneX - l2, p2.y, c.lane);
    }
  }
}

function drawSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, '#3b2d5c'); grad.addColorStop(0.38, '#9d4e7a');
  grad.addColorStop(0.68, '#ff7e5f'); grad.addColorStop(1, '#feb47b');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun low over the harbour, drifting with the sky parallax.
  const sunX = VIEW_W * 0.72 - (state.skyOffset % 2400) * 0.12;
  const sun = ctx.createRadialGradient(sunX, 300, 8, sunX, 300, 190);
  sun.addColorStop(0, 'rgba(255,236,190,0.95)'); sun.addColorStop(0.22, 'rgba(255,190,120,0.75)');
  sun.addColorStop(1, 'rgba(255,150,100,0)');
  ctx.fillStyle = sun; ctx.fillRect(sunX - 200, 90, 400, 420);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, 300, 46, 0, Math.PI * 2); ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255,205,190,0.55)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 263 - state.skyOffset * 0.35) % 1500 + 1500) % 1500 - 110;
    const cy = 52 + (i % 4) * 44, cw = 90 + (i % 3) * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 15 + (i % 3) * 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.5, cy + 8, cw * 0.7, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant harbour skyline silhouette: warehouses, cranes, masts.
  ctx.fillStyle = 'rgba(58,38,84,0.88)';
  const base = VIEW_H * 0.505;
  for (let i = -1; i < 14; i++) {
    const bx = i * 118 - ((state.hillOffset * 0.6) % 118);
    const bh = 34 + ((i * 37) % 52 + 52) % 52;
    ctx.fillRect(bx, base - bh, 86, bh);
    ctx.beginPath(); ctx.moveTo(bx - 4, base - bh); ctx.lineTo(bx + 43, base - bh - 20); ctx.lineTo(bx + 90, base - bh); ctx.fill();
    if (i % 3 === 0) { // crane silhouette
      ctx.fillRect(bx + 96, base - 118, 6, 118);
      ctx.fillRect(bx + 60, base - 118, 96, 6);
      ctx.fillRect(bx + 138, base - 112, 3, 34);
    }
    if (i % 4 === 1) { ctx.fillRect(bx + 40, base - 96, 3, 96); } // mast
  }
  ctx.fillStyle = 'rgba(43,32,72,0.95)';
  ctx.fillRect(0, base, VIEW_W, 6);
}

// ---- Procedural scenery sprites -------------------------------------------
const SPRITE_W = { lamp: 0.1, flag: 0.2, barrels: 0.3, container: 0.72, warehouse: 1.3,
  crane: 1.15, ship: 1.8, stall: 0.65, lighthouse: 0.5, pierSign: 0.5 };
const SPRITE_H = { lamp: 0.8, flag: 0.62, barrels: 0.28, container: 0.38, warehouse: 0.65,
  crane: 1.0, ship: 0.62, stall: 0.48, lighthouse: 1.55, pierSign: 0.55 };
const CONTAINER_COLOURS = ['#e63946', '#2a9d8f', '#f4a261', '#4361ee', '#e9c46a'];

function drawSprite(ctx, state, seg, sprite) {
  const scale = seg.p1.screen.scale;
  if (sprite.type === 'gantry' || sprite.type === 'bridge') return drawArch(ctx, seg, sprite.type);
  const destW = (SPRITE_W[sprite.type] || 0.6) * sprite.scale * seg.p1.screen.w;
  if (destW < 3) return;
  const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_W * VIEW_W / 2;
  const destY = seg.p1.screen.y;
  const destH = (SPRITE_H[sprite.type] || 0.6) * sprite.scale * seg.p1.screen.w;
  ctx.save();
  if (seg.clip < VIEW_H) { ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip(); }
  const x = destX - destW / 2, y = destY - destH, w = destW, h = destH, v = sprite.variant;
  ctx.fillStyle = 'rgba(20,16,40,0.25)';
  ctx.beginPath(); ctx.ellipse(destX, destY, w * 0.52, Math.max(2, w * 0.07), 0, 0, Math.PI * 2); ctx.fill();
  switch (sprite.type) {
    case 'lamp': {
      ctx.fillStyle = '#2b2d42'; ctx.fillRect(destX - w * 0.06, y, w * 0.12, h);
      const glow = ctx.createRadialGradient(destX, y + w * 0.3, 1, destX, y + w * 0.3, w * 1.5);
      glow.addColorStop(0, 'rgba(255,230,160,0.9)'); glow.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(destX, y + w * 0.3, w * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(destX, y + w * 0.3, w * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'flag': {
      ctx.fillStyle = '#e9ecef'; ctx.fillRect(destX - 2, y, 4, h);
      ctx.fillStyle = CONTAINER_COLOURS[v % 5];
      const wave = Math.sin(state.time * 6 + seg.index) * w * 0.08;
      ctx.beginPath(); ctx.moveTo(destX, y); ctx.lineTo(destX + w, y + h * 0.12 + wave);
      ctx.lineTo(destX, y + h * 0.26); ctx.closePath(); ctx.fill();
      break;
    }
    case 'container': {
      ctx.fillStyle = CONTAINER_COLOURS[v % 5]; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 1; i < 6; i++) ctx.fillRect(x + w * i / 6, y, w * 0.03, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, w * 0.02); ctx.strokeRect(x, y, w, h);
      if (v % 2) { ctx.fillStyle = CONTAINER_COLOURS[(v + 2) % 5]; ctx.fillRect(x + w * 0.08, y - h * 0.82, w * 0.84, h * 0.82); }
      break;
    }
    case 'warehouse': {
      ctx.fillStyle = ['#8d6e63', '#6d6875', '#7f5539', '#5e60ce'][v % 4]; ctx.fillRect(x, y + h * 0.25, w, h * 0.75);
      ctx.fillStyle = '#463f5e';
      ctx.beginPath(); ctx.moveTo(x - w * 0.04, y + h * 0.28); ctx.lineTo(destX, y); ctx.lineTo(x + w * 1.04, y + h * 0.28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd98e';
      for (let i = 0; i < 4; i++) ctx.fillRect(x + w * (0.1 + i * 0.23), y + h * 0.45, w * 0.13, h * 0.22);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + w * 0.4, y + h * 0.62, w * 0.2, h * 0.38);
      break;
    }
    case 'crane': {
      ctx.strokeStyle = '#37415c'; ctx.lineWidth = Math.max(2, w * 0.045); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2, destY); ctx.lineTo(x + w * 0.42, y + h * 0.16);
      ctx.moveTo(x + w * 0.64, destY); ctx.lineTo(x + w * 0.42, y + h * 0.16);
      ctx.moveTo(x, y + h * 0.1); ctx.lineTo(x + w, y + h * 0.02);
      ctx.moveTo(x + w * 0.78, y + h * 0.04); ctx.lineTo(x + w * 0.78, y + h * 0.42);
      ctx.stroke();
      ctx.fillStyle = CONTAINER_COLOURS[v % 5]; ctx.fillRect(x + w * 0.62, y + h * 0.42, w * 0.32, h * 0.16);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + w * 0.34, y + h * 0.12, w * 0.16, h * 0.12);
      break;
    }
    case 'ship': {
      ctx.fillStyle = ['#9d0208', '#023e8a', '#386641'][v % 3];
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.55); ctx.lineTo(x + w, y + h * 0.55);
      ctx.lineTo(x + w * 0.88, destY); ctx.lineTo(x + w * 0.1, destY); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f1faee'; ctx.fillRect(x + w * 0.62, y + h * 0.18, w * 0.2, h * 0.37);
      ctx.fillStyle = '#212529'; ctx.fillRect(x + w * 0.7, y, w * 0.05, h * 0.2);
      ctx.fillStyle = CONTAINER_COLOURS[v % 5]; ctx.fillRect(x + w * 0.12, y + h * 0.3, w * 0.42, h * 0.25);
      ctx.fillStyle = CONTAINER_COLOURS[(v + 1) % 5]; ctx.fillRect(x + w * 0.16, y + h * 0.08, w * 0.34, h * 0.22);
      break;
    }
    case 'lighthouse': {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#f8f9fa' : '#e63946';
        const tw = w * (1 - i * 0.09);
        ctx.fillRect(destX - tw / 2, destY - h * (i + 1) / 5, tw, h / 5 + 1);
      }
      ctx.fillStyle = '#2b2d42'; ctx.fillRect(destX - w * 0.3, y - h * 0.02, w * 0.6, h * 0.07);
      const beam = ctx.createRadialGradient(destX, y + h * 0.02, 2, destX, y + h * 0.02, w * 2.2);
      beam.addColorStop(0, 'rgba(255,240,180,0.85)'); beam.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.arc(destX, y + h * 0.02, w * 2.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'barrels': {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = CONTAINER_COLOURS[(v + i) % 5];
        rr(ctx, x + i * w * 0.32, y + (i === 1 ? -h * 0.3 : 0), w * 0.3, h, w * 0.06); ctx.fill();
      }
      break;
    }
    case 'stall': {
      ctx.fillStyle = '#7f5539'; ctx.fillRect(x, y + h * 0.4, w, h * 0.6);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#f8f9fa' : CONTAINER_COLOURS[v % 5];
        ctx.beginPath(); ctx.moveTo(x + w * i / 5, y + h * 0.42); ctx.lineTo(x + w * (i + 0.5) / 5, y);
        ctx.lineTo(x + w * (i + 1) / 5, y + h * 0.42); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd98e'; ctx.fillRect(x + w * 0.12, y + h * 0.55, w * 0.76, h * 0.12);
      break;
    }
    case 'pierSign': {
      ctx.fillStyle = '#5c4033'; ctx.fillRect(destX - 3, y + h * 0.3, 6, h * 0.7);
      ctx.fillStyle = '#ffb703'; rr(ctx, x, y, w, h * 0.38, 6); ctx.fill();
      ctx.fillStyle = '#3d2c00'; ctx.font = `bold ${Math.max(9, w * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText('PIER →', destX, y + h * 0.28);
      break;
    }
    default: ctx.fillStyle = '#6d6875'; ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function drawArch(ctx, seg, type) {
  const p = seg.p1.screen;
  if (p.w < 30) return;
  const topY = p.y - p.w * 1.15;
  ctx.save();
  if (seg.clip < VIEW_H) { ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip(); }
  ctx.fillStyle = type === 'gantry' ? '#2b2d42' : '#5e60ce';
  ctx.fillRect(p.x - p.w * 1.18, topY, p.w * 0.09, p.y - topY);
  ctx.fillRect(p.x + p.w * 1.09, topY, p.w * 0.09, p.y - topY);
  ctx.fillRect(p.x - p.w * 1.22, topY, p.w * 2.44, p.w * 0.24);
  if (type === 'gantry') {
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#f8f9fa' : '#212529';
      ctx.fillRect(p.x - p.w * 1.22 + i * p.w * 2.44 / 12, topY, p.w * 2.44 / 12, p.w * 0.12);
    }
    ctx.fillStyle = '#ffe74c';
    ctx.font = `900 ${Math.max(10, p.w * 0.17)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('HARBOR GRAND PRIX', p.x, topY + p.w * 0.22);
  }
  ctx.restore();
}

function drawItemBox(ctx, state, seg) {
  const scale = seg.p1.screen.scale;
  const size = 0.2 * seg.p1.screen.w;
  if (size < 4) return;
  const cx = seg.p1.screen.x + scale * seg.itemBox.offset * ROAD_W * VIEW_W / 2;
  const bob = Math.sin(state.time * 3.4 + seg.itemBox.spin) * size * 0.16;
  const cy = seg.p1.screen.y - size * 0.85 + bob;
  ctx.save();
  if (seg.clip < VIEW_H) { ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip(); }
  ctx.fillStyle = 'rgba(20,16,40,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, seg.p1.screen.y, size * 0.5, size * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  const hue = (state.time * 140 + seg.index * 8) % 360;
  const grad = ctx.createLinearGradient(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2);
  grad.addColorStop(0, `hsl(${hue} 95% 72%)`); grad.addColorStop(1, `hsl(${(hue + 90) % 360} 95% 55%)`);
  ctx.shadowColor = `hsl(${hue} 95% 65%)`; ctx.shadowBlur = size * 0.45;
  ctx.fillStyle = grad;
  rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.18); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.5, size * 0.06);
  rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${size * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', cx, cy + size * 0.04);
  ctx.restore();
}

function drawOil(ctx, seg) {
  const scale = seg.p1.screen.scale;
  const w = 0.42 * seg.p1.screen.w;
  if (w < 4) return;
  const cx = seg.p1.screen.x + scale * seg.oil.offset * ROAD_W * VIEW_W / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(24,20,34,0.92)';
  ctx.beginPath(); ctx.ellipse(cx, seg.p1.screen.y, w / 2, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,255,0.55)'; ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.beginPath(); ctx.ellipse(cx - w * 0.1, seg.p1.screen.y, w * 0.3, w * 0.09, -0.2, 0, Math.PI * 1.4); ctx.stroke();
  ctx.restore();
}

function drawShockwaves(ctx, state) {
  for (const wave of state.shockwaves) {
    const rel = wave.distance - state.player.distance;
    const t = wave.age / 0.7;
    const y = VIEW_H * 0.86 - rel * 0.02;
    ctx.strokeStyle = `rgba(255,214,120,${0.75 * (1 - t)})`;
    ctx.lineWidth = 7 * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2 + wave.offset * 260, y, 90 + t * 560, (90 + t * 560) * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---- Karts -----------------------------------------------------------------
// One detailed back-view kart painter shared by the player, rivals, the
// menu cards and the podium, so every kart reads as the same machine.
export function drawKart(ctx, cx, bottomY, w, racer, opts = {}) {
  const { steer = 0, spinAngle = 0, boosting = false, shield = false,
          name = null, time = 0, driftLevel = 0, hop = 0 } = opts;
  const h = w * 0.78;
  const hopY = hop > 0 ? Math.sin((0.55 - hop) / 0.55 * Math.PI) * w * 0.22 : 0;
  const bounce = Math.sin(time * 22 + cx) * w * 0.006;
  const y = bottomY - hopY + bounce;
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(steer * 0.045);
  if (spinAngle) ctx.scale(Math.cos(spinAngle) || 0.05, 1);
  // Shadow stays on the ground even while hopping.
  ctx.fillStyle = 'rgba(18,14,36,0.38)';
  ctx.beginPath(); ctx.ellipse(0, hopY - bounce + w * 0.02, w * 0.52, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames.
  if (boosting) {
    for (const side of [-1, 1]) {
      const flick = 0.75 + Math.sin(time * 47 + side * 3) * 0.3;
      const flame = ctx.createLinearGradient(side * w * 0.17, -h * 0.16, side * w * 0.2, h * 0.34 * flick);
      flame.addColorStop(0, '#fff3b0'); flame.addColorStop(0.4, '#ff9f1c'); flame.addColorStop(1, 'rgba(255,60,60,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.1, -h * 0.14); ctx.lineTo(side * w * 0.25, -h * 0.14);
      ctx.lineTo(side * w * 0.18, h * 0.36 * flick); ctx.closePath(); ctx.fill();
    }
  }
  // Drift sparks at the rear wheels: blue first, then orange.
  if (driftLevel > 0) {
    ctx.fillStyle = driftLevel === 2 ? '#ff9f1c' : '#4cc9f0';
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? -1 : 1;
      const px = side * w * (0.42 + ((i * 37 + Math.floor(time * 30)) % 10) / 55);
      const py = -h * 0.2 + ((i * 53) % 10) / 10 * h * 0.2;
      ctx.beginPath(); ctx.arc(px, py, Math.max(2, w * 0.024), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Rear wheels.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1c1c28';
    rr(ctx, side * w * 0.5 - w * 0.13, -h * 0.34, w * 0.26, h * 0.34, w * 0.07); ctx.fill();
    ctx.fillStyle = '#3d405b';
    rr(ctx, side * w * 0.5 - w * 0.09, -h * 0.28, w * 0.18, h * 0.22, w * 0.05); ctx.fill();
    ctx.fillStyle = racer.accent;
    ctx.beginPath(); ctx.arc(side * w * 0.5, -h * 0.17, w * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  // Body shell with a lighter top deck.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, 0);
  bodyGrad.addColorStop(0, racer.body); bodyGrad.addColorStop(1, shade(racer.body, -38));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.08); ctx.lineTo(-w * 0.36, -h * 0.5);
  ctx.quadraticCurveTo(0, -h * 0.64, w * 0.36, -h * 0.5);
  ctx.lineTo(w * 0.42, -h * 0.08); ctx.quadraticCurveTo(0, h * 0.02, -w * 0.42, -h * 0.08);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.46); ctx.quadraticCurveTo(0, -h * 0.58, w * 0.3, -h * 0.46);
  ctx.lineTo(w * 0.26, -h * 0.34); ctx.quadraticCurveTo(0, -h * 0.44, -w * 0.26, -h * 0.34);
  ctx.closePath(); ctx.fill();
  // Rear wing on struts.
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(-w * 0.16, -h * 0.72, w * 0.06, h * 0.22);
  ctx.fillRect(w * 0.1, -h * 0.72, w * 0.06, h * 0.22);
  ctx.fillStyle = shade(racer.body, -18);
  rr(ctx, -w * 0.46, -h * 0.82, w * 0.92, h * 0.13, w * 0.04); ctx.fill();
  ctx.fillStyle = racer.accent;
  ctx.fillRect(-w * 0.46, -h * 0.82, w * 0.92, h * 0.035);
  // Exhausts and number plate.
  ctx.fillStyle = '#adb5bd';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * w * 0.17, -h * 0.16, w * 0.045, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#f8f9fa'; rr(ctx, -w * 0.11, -h * 0.34, w * 0.22, h * 0.2, w * 0.03); ctx.fill();
  ctx.fillStyle = '#212529'; ctx.font = `900 ${w * 0.15}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(racer.name[0], 0, -h * 0.235);
  // Driver: suit, arms to the wheel, helmet with a racing stripe.
  ctx.fillStyle = shade(racer.body, -55);
  rr(ctx, -w * 0.17, -h * 0.78, w * 0.34, h * 0.34, w * 0.09); ctx.fill();
  ctx.strokeStyle = shade(racer.body, -55); ctx.lineWidth = w * 0.075; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.15, -h * 0.68); ctx.lineTo(-w * 0.27, -h * 0.5);
  ctx.moveTo(w * 0.15, -h * 0.68); ctx.lineTo(w * 0.27, -h * 0.5);
  ctx.stroke();
  const helmetR = w * 0.185, helmetY = -h * 0.94;
  const helmGrad = ctx.createRadialGradient(-helmetR * 0.4, helmetY - helmetR * 0.5, helmetR * 0.2, 0, helmetY, helmetR * 1.15);
  helmGrad.addColorStop(0, '#ffffff'); helmGrad.addColorStop(0.35, racer.helmet); helmGrad.addColorStop(1, shade(racer.helmet, -45));
  ctx.fillStyle = helmGrad;
  ctx.beginPath(); ctx.arc(0, helmetY, helmetR, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(0, helmetY, helmetR, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = racer.body;
  ctx.fillRect(-helmetR * 0.3, helmetY - helmetR, helmetR * 0.6, helmetR * 2);
  ctx.restore();
  ctx.fillStyle = 'rgba(33,37,41,0.75)';
  rr(ctx, -helmetR * 0.66, helmetY + helmetR * 0.42, helmetR * 1.32, helmetR * 0.2, helmetR * 0.1); ctx.fill();
  if (shield) {
    ctx.strokeStyle = 'rgba(120,220,255,0.9)'; ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = 'rgba(120,220,255,0.14)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.48, w * 0.54, h * 0.56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  if (name) {
    ctx.save();
    ctx.font = `700 ${clamp(w * 0.13, 11, 21)}px system-ui, sans-serif`;
    const tw = ctx.measureText(name).width + 16;
    ctx.fillStyle = 'rgba(24,20,44,0.72)';
    rr(ctx, cx - tw / 2, bottomY - h * 1.32, tw, clamp(w * 0.19, 17, 27), 8); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, cx, bottomY - h * 1.32 + clamp(w * 0.095, 9, 14));
    ctx.restore();
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp((n >> 8 & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawRivalKart(ctx, state, seg, kart) {
  const scale = seg.p1.screen.scale;
  const w = 0.42 * seg.p1.screen.w;
  if (w < 6) return;
  const cx = seg.p1.screen.x + scale * kart.offset * ROAD_W * VIEW_W / 2;
  const percent = ((kart.distance % 200) + 200) % 200 / 200;
  const cy = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * percent;
  ctx.save();
  if (seg.clip < VIEW_H) { ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip(); }
  drawKart(ctx, cx, cy, w, kart.racer, {
    steer: kart.steerVis, spinAngle: kart.spinAngle, boosting: kart.boostTimer > 0,
    shield: kart.shield, name: w > 55 ? kart.racer.name : null, time: state.time, hop: kart.hopTimer,
  });
  ctx.restore();
}

function drawPlayerKart(ctx, state) {
  const p = state.player;
  const speedRatio = p.speed / (200 * 62);
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 9 : 0;
  const cx = VIEW_W / 2 + p.steerVis * 26 + shakeX;
  const bottomY = VIEW_H - 48 + speedRatio * 14;
  // Boost speed lines at the screen edges.
  if (p.boostTimer > 0) {
    ctx.strokeStyle = 'rgba(255,240,210,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? -1 : 1;
      const ly = 90 + ((i * 173 + Math.floor(state.time * 900)) % 520);
      const lx = side < 0 ? 18 + (i * 29) % 90 : VIEW_W - 18 - (i * 29) % 90;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - side * 46, ly + 26); ctx.stroke();
    }
  }
  drawKart(ctx, cx, bottomY, 318, p.racer, {
    steer: p.steerVis, spinAngle: p.spinAngle, boosting: p.boostTimer > 0,
    shield: p.shield, time: state.time, driftLevel: p.driftLevel, hop: p.hopTimer,
  });
}
