// Turbo Tide Kart — shared constants, the eight harbor racers and the item catalogue.
// Everything here is original: names, colours and items were invented for this game.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const ROAD_W = 2100;          // half-width of the road in world units
export const CAM_H = 1150;           // chase camera height
export const CAM_DEPTH = 0.84;       // 1 / tan(fov/2)
export const DRAW_DIST = 170;        // segments drawn ahead
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const MAX_SPEED = SEG_LEN * 62;
export const TOTAL_LAPS = 3;
export const CENTRIFUGAL = 0.31;

// Eight original racers. `skill` nudges AI top speed, `aggression` item use.
export const RACERS = [
  { name: 'Mara',   title: 'Lighthouse Keeper', body: '#ff5964', accent: '#ffe74c', helmet: '#fff3f3', skill: 0.99, aggression: 0.5 },
  { name: 'Bimo',   title: 'Crane Operator',    body: '#35a7ff', accent: '#ffffff', helmet: '#ffd23f', skill: 0.97, aggression: 0.7 },
  { name: 'Sinta',  title: 'Ferry Captain',     body: '#2ec4b6', accent: '#ff9f1c', helmet: '#eafffb', skill: 0.98, aggression: 0.4 },
  { name: 'Rocco',  title: 'Fishmonger',        body: '#ff9f1c', accent: '#6a4c93', helmet: '#fff1e0', skill: 0.95, aggression: 0.8 },
  { name: 'Pippa',  title: 'Sail Mender',       body: '#c77dff', accent: '#80ffdb', helmet: '#f7e8ff', skill: 0.96, aggression: 0.6 },
  { name: 'Dimas',  title: 'Dock Racer',        body: '#80b918', accent: '#fefae0', helmet: '#2b2d42', skill: 0.98, aggression: 0.9 },
  { name: 'Noor',   title: 'Night Watch',       body: '#4361ee', accent: '#f72585', helmet: '#e0e7ff', skill: 0.97, aggression: 0.5 },
  { name: 'Tomas',  title: 'Tugboat Pilot',     body: '#f4d35e', accent: '#ee964b', helmet: '#083d77', skill: 0.94, aggression: 0.6 },
];

// Original items. `weight(position)` implements comeback help: racers at the
// back draw stronger tools, the leader mostly draws gentle ones.
export const ITEMS = {
  berry:  { id: 'berry',  name: 'Turbo Berry',   icon: '●', colour: '#ff5964', blurb: 'Instant boost',
            weight: (pos) => (pos <= 2 ? 34 : 22) },
  shield: { id: 'shield', name: 'Bubble Shield', icon: '◎', colour: '#4cc9f0', blurb: 'Blocks one hit',
            weight: (pos) => (pos <= 2 ? 30 : 16) },
  feather:{ id: 'feather',name: 'Gull Feather',  icon: '≋', colour: '#f1fa8c', blurb: 'Light hop + speed',
            weight: () => 16 },
  horn:   { id: 'horn',   name: 'Harbor Horn',   icon: '♪', colour: '#ffb703', blurb: 'Shockwave ahead',
            weight: (pos) => (pos >= 5 ? 22 : 8) },
  magnet: { id: 'magnet', name: 'Magnet Anchor', icon: '⚓', colour: '#c77dff', blurb: 'Big comeback pull',
            weight: (pos) => (pos >= 6 ? 26 : pos >= 4 ? 8 : 0) },
  oil:    { id: 'oil',    name: 'Oil Slick',     icon: '◆', colour: '#495057', blurb: 'Drop behind you',
            weight: (pos) => (pos <= 3 ? 20 : 8) },
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = (pct / 2);
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
};
export function fmtTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
// Deterministic RNG so ?seed= screenshots and AI personalities are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
