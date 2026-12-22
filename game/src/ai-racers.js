// AI racers: follow a racing line through curves, ease off for sharp
// bends, pick up and fire items, and rubber-band gently so the pack stays
// in sight without ever feeling scripted.
import { MAX_SPEED, clamp, lerp } from './config.js';
import { findSegment } from './track.js';
import { useItem, checkItemPickup } from './items.js';

export function updateAi(state, dt) {
  const playerDist = state.player.distance;
  for (const kart of state.aiKarts) {
    const seg = findSegment(kart.distance);
    const ahead = findSegment(kart.distance + 1600);

    // Target speed: personality + curve caution + gentle rubber-banding.
    let target = MAX_SPEED * 0.825 * kart.racer.skill * kart.personality;
    const bend = Math.max(Math.abs(seg.curve), Math.abs(ahead.curve) * 0.8);
    if (bend > 4) target *= 0.82; else if (bend > 2.5) target *= 0.92;
    const gap = kart.distance - playerDist;
    if (gap < -6000) target *= 1.055;        // far behind: catch up a touch
    else if (gap > 9000) target *= 0.945;    // runaway leader: ease off
    if (kart.boostTimer > 0) target = MAX_SPEED * kart.boostPower;
    if (kart.spinTimer > 0) target = MAX_SPEED * 0.12;
    if (kart.finished) target = MAX_SPEED * 0.4;

    const accel = kart.speed < target ? MAX_SPEED / 5 : -MAX_SPEED / 2.2;
    kart.speed = clamp(kart.speed + accel * dt, 0, Math.max(target, kart.speed - MAX_SPEED * dt));
    if (kart.speed > target && kart.boostTimer <= 0) kart.speed = Math.max(target, kart.speed - MAX_SPEED * 0.35 * dt);

    // Racing line: tuck to the inside of the bend, keep a personal lane,
    // and swerve around oil and slower karts directly ahead.
    let wantOffset = clamp(-seg.curve * 0.11, -0.62, 0.62) + kart.laneBias * 0.45;
    const oilSeg = findSegment(kart.distance + 900);
    if (oilSeg.oil && Math.abs(kart.offset - oilSeg.oil.offset) < 0.5)
      wantOffset = oilSeg.oil.offset + (kart.offset <= oilSeg.oil.offset ? -0.75 : 0.75);
    for (const other of state.allKarts) {
      if (other === kart) continue;
      const dz = other.distance - kart.distance;
      if (dz > 0 && dz < 1100 && Math.abs(other.offset - kart.offset) < 0.45)
        wantOffset = kart.offset + (kart.offset <= other.offset ? -0.7 : 0.7);
    }
    kart.offset = lerp(kart.offset, clamp(wantOffset, -0.88, 0.88), Math.min(1, dt * 1.7));
    kart.steerVis = clamp((wantOffset - kart.offset) * 2, -1, 1);

    kart.distance += kart.speed * dt;
    if (kart.boostTimer > 0) kart.boostTimer -= dt;
    if (kart.hopTimer > 0) kart.hopTimer -= dt;
    if (kart.spinTimer > 0) {
      kart.spinTimer -= dt;
      kart.spinAngle += dt * Math.PI * 2 / 1.15;
      if (kart.spinTimer <= 0) kart.spinAngle = 0;
    }

    checkItemPickup(state, kart);
    if (kart.item) {
      kart.itemTimer -= dt;
      // Aggressive racers fire sooner; nobody wastes a magnet while leading.
      const holdMagnet = kart.item === 'magnet' && gap > 0;
      if (kart.itemTimer <= 0 && !holdMagnet && state.rng() < kart.racer.aggression + 0.35) useItem(state, kart);
      else if (kart.itemTimer <= -3) useItem(state, kart);
    }
  }
}
