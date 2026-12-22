// Item rolling (with comeback weighting) and item effects for every kart.
import { ITEMS, clamp } from './config.js';
import { findSegment } from './track.js';
import { sfx } from './audio.js';

export function rollItem(position, rng) {
  let total = 0;
  for (const item of Object.values(ITEMS)) total += item.weight(position);
  let roll = rng() * total;
  for (const item of Object.values(ITEMS)) {
    roll -= item.weight(position);
    if (roll <= 0) return item.id;
  }
  return 'berry';
}

function spinKart(state, kart, byPlayer) {
  if (kart.shield) {
    kart.shield = false;
    if (kart.isPlayer) state.message = { text: 'Bubble Shield saved you!', until: state.time + 1.6 };
    return false;
  }
  if (kart.spinTimer > 0) return false;
  kart.spinTimer = 1.15;               // exactly one full spin, then control returns
  kart.speed *= 0.25;
  if (kart.isPlayer) { state.message = { text: 'Spun out!', until: state.time + 1.4 }; sfx.hit(); }
  else if (byPlayer) state.message = { text: `You spun ${kart.racer.name}!`, until: state.time + 1.6 };
  return true;
}
export { spinKart };

// Use the held item. `state.allKarts` lets the horn and oil reach rivals.
export function useItem(state, kart) {
  if (!kart.item || kart.spinTimer > 0) return;
  const id = kart.item;
  kart.item = null;
  if (id === 'berry') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.5); kart.boostPower = 1.38;
    if (kart.isPlayer) { sfx.boost(); state.message = { text: 'Turbo Berry boost!', until: state.time + 1.3 }; }
  } else if (id === 'magnet') {
    // The comeback anchor: the further back you are, the harder it pulls.
    const behind = clamp((state.leaderDistance - kart.distance) / 9000, 0, 1);
    kart.boostTimer = Math.max(kart.boostTimer, 2.0 + behind * 1.6);
    kart.boostPower = 1.45 + behind * 0.25;
    if (kart.isPlayer) { sfx.boost(); state.message = { text: 'Magnet Anchor pulls you in!', until: state.time + 1.6 }; }
  } else if (id === 'feather') {
    kart.hopTimer = 0.55;
    kart.boostTimer = Math.max(kart.boostTimer, 0.8); kart.boostPower = 1.22;
    if (kart.isPlayer) { sfx.pickup(); state.message = { text: 'Gull Feather hop!', until: state.time + 1.2 }; }
  } else if (id === 'shield') {
    kart.shield = true;
    if (kart.isPlayer) { sfx.shield(); state.message = { text: 'Bubble Shield up!', until: state.time + 1.3 }; }
  } else if (id === 'horn') {
    if (kart.isPlayer) sfx.horn();
    state.shockwaves.push({ distance: kart.distance, offset: kart.offset, age: 0, owner: kart });
    for (const other of state.allKarts) {
      if (other === kart) continue;
      const ahead = other.distance - kart.distance;
      if (ahead > 0 && ahead < 3200 && Math.abs(other.offset - kart.offset) < 1.0) spinKart(state, other, kart.isPlayer);
    }
    if (kart.isPlayer) state.message = { text: 'Harbor Horn shockwave!', until: state.time + 1.4 };
  } else if (id === 'oil') {
    const seg = findSegment(kart.distance - 700);
    seg.oil = { offset: kart.offset, owner: kart, age: 0 };
    if (kart.isPlayer) state.message = { text: 'Oil Slick dropped!', until: state.time + 1.2 };
  }
}

// Pick up an item box if this kart is crossing its segment in its lane.
export function checkItemPickup(state, kart) {
  if (kart.item) return false;
  const seg = findSegment(kart.distance);
  const box = seg.itemBox;
  if (!box || box.taken) return false;
  if (Math.abs(kart.offset - box.offset) > 0.34) return false;
  box.taken = true; box.respawn = 6;
  const position = state.standings.indexOf(kart) + 1 || 8;
  kart.item = rollItem(position, state.rng);
  kart.itemTimer = 1.2 + state.rng() * 2.4;   // AI fire their item after a beat
  if (kart.isPlayer) {
    sfx.pickup();
    state.message = { text: `Got ${ITEMS[kart.item].name}!  [Space]`, until: state.time + 1.8 };
  }
  return true;
}

// Oil slicks and respawning boxes tick here.
export function updateHazards(state, dt, segments) {
  for (const seg of segments) {
    if (seg.itemBox && seg.itemBox.taken) {
      seg.itemBox.respawn -= dt;
      if (seg.itemBox.respawn <= 0) seg.itemBox.taken = false;
    }
    if (seg.oil) {
      seg.oil.age += dt;
      if (seg.oil.age > 25) seg.oil = null;
    }
  }
  for (const kart of state.allKarts) {
    if (kart.hopTimer > 0 || kart.spinTimer > 0) continue;
    const seg = findSegment(kart.distance);
    if (seg.oil && seg.oil.owner !== kart && seg.oil.age > 0.4 &&
        Math.abs(kart.offset - seg.oil.offset) < 0.32) {
      seg.oil = null;
      spinKart(state, kart, false);
    }
  }
  state.shockwaves = state.shockwaves.filter((w) => (w.age += dt) < 0.7);
}
