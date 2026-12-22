// Player kart physics: acceleration, steering with centrifugal push,
// intent-based drift (hold Shift while turning, release for a mini-turbo),
// off-track slowdown, pier shortcut, soft wall bounce and kart bumps.
import { MAX_SPEED, CENTRIFUGAL, clamp, overlap } from './config.js';
import { findSegment } from './track.js';
import { steerInput, throttleInput, brakeInput, driftInput } from './input.js';
import { sfx } from './audio.js';

const ACCEL = MAX_SPEED / 4.2;
const BRAKE = -MAX_SPEED * 0.9;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_LIMIT = MAX_SPEED * 0.34;
const OFFROAD_DECEL = -MAX_SPEED * 0.75;

export function updatePlayer(state, dt) {
  const p = state.player;
  const seg = findSegment(p.distance);
  const speedRatio = p.speed / MAX_SPEED;
  const steer = steerInput();
  const dx = dt * 2.1 * Math.min(1, speedRatio + 0.25);   // lateral speed

  // --- Drift state machine -------------------------------------------------
  const wantDrift = driftInput() && steer !== 0 && speedRatio > 0.42 && p.spinTimer <= 0;
  if (wantDrift && p.driftDir === 0) { p.driftDir = steer; p.driftTime = 0; }
  if (p.driftDir !== 0) {
    if (!driftInput() || speedRatio < 0.3) {
      // Release: mini-turbo scaled by how long the drift was held.
      if (p.driftLevel >= 1) {
        p.boostTimer = Math.max(p.boostTimer, p.driftLevel === 2 ? 1.5 : 0.85);
        p.boostPower = p.driftLevel === 2 ? 1.42 : 1.3;
        sfx.boost();
        state.message = { text: p.driftLevel === 2 ? 'ORANGE DRIFT TURBO!' : 'Drift turbo!', until: state.time + 1.2 };
      }
      p.driftDir = 0; p.driftTime = 0; p.driftLevel = 0;
    } else {
      p.driftTime += dt;
      const newLevel = p.driftTime > 1.35 ? 2 : p.driftTime > 0.55 ? 1 : 0;
      if (newLevel > p.driftLevel) { p.driftLevel = newLevel; sfx.driftSpark(); }
      // While drifting the kart turns harder into the corner.
      p.offset += dx * (p.driftDir * 1.25 + steer * 0.35);
    }
  }
  if (p.driftDir === 0 && p.spinTimer <= 0) p.offset += dx * steer;
  p.steerVis += ((p.driftDir !== 0 ? p.driftDir : steer) - p.steerVis) * Math.min(1, dt * 9);

  // Centrifugal force pushes the kart out of curves; counter-steer or drift.
  p.offset -= dx * speedRatio * seg.curve * CENTRIFUGAL;

  // --- Longitudinal speed ----------------------------------------------------
  const boosting = p.boostTimer > 0;
  let topSpeed = MAX_SPEED * (boosting ? p.boostPower : 1);
  const onPier = seg.shortcut && p.offset < -1 && p.offset > -2.0;
  const offRoad = Math.abs(p.offset) > 1 && !onPier;
  if (onPier && !state.pierSeen) {
    state.pierSeen = true;
    state.message = { text: 'Pier shortcut! Risky but fast…', until: state.time + 2 };
  }
  if (p.spinTimer > 0) {
    p.speed += DECEL * 1.6 * dt;
    p.spinAngle += dt * Math.PI * 2 / 1.15;   // one exact revolution
  } else if (throttleInput() || state.autoThrottle) {
    p.speed += ACCEL * (boosting ? 1.7 : 1) * dt;
  } else if (brakeInput()) {
    p.speed += BRAKE * dt;
  } else {
    p.speed += DECEL * dt;
  }
  if (offRoad && p.speed > OFFROAD_LIMIT) {
    p.speed += OFFROAD_DECEL * dt;
    state.shake = Math.min(1, state.shake + dt * 6);
  }
  p.speed = clamp(p.speed, 0, topSpeed);
  if (!boosting && p.speed > MAX_SPEED) p.speed = Math.max(MAX_SPEED, p.speed - MAX_SPEED * 0.5 * dt);

  // Soft harbour wall: bounce back with a speed penalty instead of stopping.
  if (Math.abs(p.offset) > 2.25) {
    p.offset = Math.sign(p.offset) * 2.25;
    p.speed *= 0.72;
    state.shake = 1;
    sfx.hit();
  }

  p.distance += p.speed * dt;
  if (p.boostTimer > 0) p.boostTimer -= dt;
  if (p.spinTimer > 0) { p.spinTimer -= dt; if (p.spinTimer <= 0) p.spinAngle = 0; }
  if (p.hopTimer > 0) p.hopTimer -= dt;
  if (p.bumpCooldown > 0) p.bumpCooldown -= dt;
  state.fovKick += ((boosting ? 1 : 0) - state.fovKick) * Math.min(1, dt * 4);
  state.shake = Math.max(0, state.shake - dt * 3.2);

  bumpRivals(state, dt);
}

// Kart-to-kart contact: a shove sideways and a speed trade, never a stop.
function bumpRivals(state, dt) {
  const p = state.player;
  for (const ai of state.aiKarts) {
    const dz = ai.distance - p.distance;
    if (Math.abs(dz) > 340) continue;
    if (!overlap(p.offset, 0.42, ai.offset, 0.42, 1)) continue;
    const push = p.offset <= ai.offset ? -1 : 1;
    p.offset += push * dt * 2.4;
    ai.offset -= push * dt * 1.6;
    if (p.speed > ai.speed) { ai.speed = Math.min(ai.speed + MAX_SPEED * 0.08, MAX_SPEED); p.speed *= 0.94; }
    if (p.bumpCooldown <= 0) {
      p.bumpCooldown = 0.7;
      state.shake = Math.max(state.shake, 0.45);
      sfx.hit();
      state.message = { text: `Bumped ${ai.racer.name}!`, until: state.time + 1 };
    }
  }
}
