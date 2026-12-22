// The Harbor Grand Prix circuit: a closed loop of road segments built from
// straights, banked harbour curves and hills, dressed with procedural
// dockside scenery (cranes, warehouses, containers, a lighthouse, ships).
// A narrow pier shortcut cuts the lighthouse hairpin for brave drivers.
import { SEG_LEN, RUMBLE, ROAD_W, makeRng } from './config.js';

const LENGTH = { none: 0, short: 25, medium: 50, long: 80 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };
const HILL = { none: 0, low: 20, medium: 40, high: 60 };

let segments = [];
let trackLength = 0;

function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

function addSegment(curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],      // roadside scenery: {type, offset, scale, variant}
    karts: [],        // AI karts currently in this segment (filled per frame)
    itemBox: null,    // {offset, taken, respawn} when an item row lives here
    oil: null,        // dropped oil slick {offset, owner}
    p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    colour: Math.floor(n / RUMBLE) % 2 ? 'dark' : 'light',
    fog: 0, clip: 0, looped: false,
  });
}

function addRoad(enter, hold, leave, curve, y) {
  const startY = lastY();
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(curve * (n / enter), startY + (endY - startY) * (n / total));
  for (let n = 0; n < hold; n++) addSegment(curve, startY + (endY - startY) * ((enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(curve * (1 - n / leave), startY + (endY - startY) * ((enter + hold + n) / total));
}
const straight = (n = LENGTH.medium) => addRoad(n, n, n, CURVE.none, HILL.none);
const curveRoad = (n, c, h) => addRoad(n, n, n, c, h);
const hillRoad = (n, h) => addRoad(n, n, n, CURVE.none, h);
const sCurves = () => {
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.none);
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.medium);
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.easy, -HILL.low);
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.medium);
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, -HILL.medium);
};

export function buildTrack(seed = 7) {
  segments = [];
  // The lap, in order: start straight past the warehouses, harbour sweep,
  // container-yard esses, the lighthouse hairpin (shortcut inside), the
  // rising bridge straight, market bend and home.
  straight(LENGTH.short);
  curveRoad(LENGTH.medium, CURVE.easy, HILL.low);
  straight(LENGTH.short);
  curveRoad(LENGTH.long, CURVE.medium, HILL.medium);
  sCurves();
  curveRoad(LENGTH.medium, -CURVE.hard, HILL.none);        // lighthouse hairpin
  straight(LENGTH.short);
  hillRoad(LENGTH.medium, HILL.high);                      // up onto the bridge
  curveRoad(LENGTH.medium, CURVE.easy, -HILL.low);
  curveRoad(LENGTH.long, -CURVE.medium, -HILL.medium);     // down to the market
  straight(LENGTH.short);
  curveRoad(LENGTH.medium, CURVE.hard, HILL.low);          // final quay corner
  straight(LENGTH.short);

  // Close the loop vertically so the last segment meets the first.
  const total = segments.length;
  const drop = segments[total - 1].p2.world.y;
  for (let n = 0; n < total; n++) {
    const t = n / total;
    segments[n].p1.world.y -= drop * t;
    segments[n].p2.world.y -= drop * ((n + 1) / total);
  }
  trackLength = total * SEG_LEN;

  dressScenery(seed);
  placeItemBoxes();
  markShortcut();
  return { segments, trackLength };
}

function dressScenery(seed) {
  const rng = makeRng(seed);
  const kinds = ['container', 'warehouse', 'lamp', 'crane', 'flag', 'barrels', 'ship', 'stall'];
  for (let n = 10; n < segments.length; n += 3) {
    const seg = segments[n];
    const side = rng() < 0.5 ? -1 : 1;
    if (n % 46 === 0) seg.sprites.push({ type: 'crane', offset: side * (3.0 + rng()), scale: 1.25, variant: Math.floor(rng() * 3) });
    else if (n % 34 === 0) seg.sprites.push({ type: 'warehouse', offset: side * (2.9 + rng() * 0.9), scale: 1.0, variant: Math.floor(rng() * 4) });
    else if (n % 22 === 0) seg.sprites.push({ type: 'ship', offset: side * (3.8 + rng()), scale: 1.4, variant: Math.floor(rng() * 3) });
    else if (n % 6 === 0) seg.sprites.push({ type: 'lamp', offset: side * 1.35, scale: 0.9, variant: 0 });
    else if (rng() < 0.42) seg.sprites.push({ type: kinds[Math.floor(rng() * kinds.length)], offset: side * (2.1 + rng() * 1.5), scale: 0.75 + rng() * 0.45, variant: Math.floor(rng() * 5) });
    if (rng() < 0.22) seg.sprites.push({ type: 'flag', offset: -side * 1.6, scale: 0.8, variant: Math.floor(rng() * 5) });
  }
  // Landmarks at memorable corners.
  const at = (frac, sprite) => segments[Math.floor(segments.length * frac)].sprites.push(sprite);
  at(0.58, { type: 'lighthouse', offset: -2.9, scale: 2.1, variant: 0 });   // inside the hairpin
  at(0.002, { type: 'gantry', offset: 0, scale: 1, variant: 0 });           // start/finish arch
  at(0.67, { type: 'bridge', offset: 0, scale: 1, variant: 0 });
  at(0.85, { type: 'lighthouse', offset: 3.4, scale: 1.4, variant: 1 });
}

// Item rows: five boxes across the road, roughly every eighth of a lap.
function placeItemBoxes() {
  const rows = [0.06, 0.14, 0.22, 0.30, 0.38, 0.47, 0.56, 0.65, 0.74, 0.83, 0.92];
  for (const frac of rows) {
    const base = Math.floor(segments.length * frac);
    for (let lane = -2; lane <= 2; lane++) {
      const seg = segments[(base + Math.abs(lane)) % segments.length];
      seg.itemBox = { offset: lane * 0.42, taken: false, respawn: 0, spin: lane * 0.7 };
    }
  }
}

// The pier shortcut: segments on the inside of the hairpin where driving
// off-road on the left is a plank pier instead of slow dockside gravel.
// Flagged here; physics reads `shortcut` to waive the off-track slowdown,
// and the renderer paints planks so players can discover it by trying.
function markShortcut() {
  const start = Math.floor(segments.length * 0.545);
  const end = Math.floor(segments.length * 0.61);
  for (let n = start; n < end; n++) segments[n].shortcut = true;
  segments[start].sprites.push({ type: 'pierSign', offset: -1.5, scale: 0.9, variant: 0 });
}

export function findSegment(z) {
  const wrapped = ((z % trackLength) + trackLength) % trackLength;
  return segments[Math.floor(wrapped / SEG_LEN) % segments.length];
}
export const getSegments = () => segments;
export const getTrackLength = () => trackLength;
export { ROAD_W };
