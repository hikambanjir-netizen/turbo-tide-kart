// Race state: grid formation, standings, lap/finish bookkeeping and the
// deterministic staged scenes used for screenshots (?shot=cover etc.).
import { RACERS, TOTAL_LAPS, MAX_SPEED, makeRng, clamp } from './config.js';
import { buildTrack, getTrackLength } from './track.js';

function makeKart(racer, isPlayer, gridSlot) {
  // Two columns behind the start line; the player starts last and must
  // fight through the field — that is where the fun (and items) live.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  return {
    racer, isPlayer,
    distance: -600 - row * 980,          // world units along the track (0 = start line)
    offset: col === 0 ? -0.45 : 0.45,    // lateral position, road spans -1..1
    speed: 0, steerVis: 0, spinAngle: 0,
    item: null, itemTimer: 0, shield: false,
    boostTimer: 0, boostPower: 1, spinTimer: 0, hopTimer: 0,
    driftDir: 0, driftTime: 0, driftLevel: 0,
    laneBias: 0, finished: false, finishTime: null, bumpCooldown: 0,
  };
}

export function createRace(playerIdx = 0, seed = 7) {
  const { segments, trackLength } = buildTrack(seed);
  const rng = makeRng(seed * 7919 + 13);
  const order = RACERS.map((r, i) => i).filter((i) => i !== playerIdx);
  // Shuffle the AI grid a little per seed, player always slot 7 (last).
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]];
  }
  const aiKarts = order.map((racerIdx, slot) => {
    const kart = makeKart(RACERS[racerIdx], false, slot);
    kart.laneBias = (rng() - 0.5) * 0.7;
    kart.personality = 0.97 + rng() * 0.05;
    return kart;
  });
  const player = makeKart(RACERS[playerIdx], true, 7);
  const state = {
    mode: 'menu',           // menu | countdown | race | paused | finish
    segments, trackLength, rng, seed,
    player, aiKarts, allKarts: [...aiKarts, player],
    standings: [], leaderDistance: 0,
    time: 0, raceTime: 0, countdown: 0, lastCountShown: 4,
    message: null, shockwaves: [], skyOffset: 0, hillOffset: 0,
    fovKick: 0, shake: 0, results: null, playerIdx,
    bestLap: null, lapStart: 0, lastLapSeen: 1,
  };
  updateStandings(state);
  return state;
}

export function startCountdown(state) {
  state.mode = 'countdown';
  state.countdown = 3.6;
  state.lastCountShown = 4;
  state.raceTime = 0; state.lapStart = 0; state.lastLapSeen = 1; state.bestLap = null;
  state.message = null;
}

export const lapOf = (state, kart) =>
  clamp(Math.floor(Math.max(0, kart.distance) / state.trackLength) + 1, 1, TOTAL_LAPS);

export function updateStandings(state) {
  state.standings = [...state.allKarts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
  state.leaderDistance = state.standings[0].distance;
}
export const playerPosition = (state) => state.standings.indexOf(state.player) + 1;

// Called each frame during the race: lap messages, finish detection, results.
export function updateRaceProgress(state, dt, events) {
  state.raceTime += dt;
  const finishDistance = TOTAL_LAPS * state.trackLength;
  for (const kart of state.allKarts) {
    if (!kart.finished && kart.distance >= finishDistance) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) events.push('playerFinished');
    }
  }
  const lap = lapOf(state, state.player);
  if (lap !== state.lastLapSeen && !state.player.finished) {
    const lapTime = state.raceTime - state.lapStart;
    if (state.lastLapSeen >= 1 && lapTime > 5)
      state.bestLap = state.bestLap === null ? lapTime : Math.min(state.bestLap, lapTime);
    state.lapStart = state.raceTime;
    state.lastLapSeen = lap;
    state.message = { text: lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${lap} / ${TOTAL_LAPS}`, until: state.time + 2.2 };
    events.push('lap');
  }
  updateStandings(state);
}

export function buildResults(state) {
  // Unfinished AI get a projected time from their current pace so the
  // podium table is always complete and honest about the gaps.
  const finishDistance = TOTAL_LAPS * state.trackLength;
  return [...state.allKarts].map((kart) => ({
    kart,
    time: kart.finished ? kart.finishTime
      : state.raceTime + Math.max(0, finishDistance - kart.distance) / Math.max(kart.speed, MAX_SPEED * 0.45),
  })).sort((a, b) => a.time - b.time);
}

// ---- Deterministic screenshot scenes -------------------------------------
// Each scene stages real game state (same renderer, same physics values);
// only the placement is scripted so the cover shot always shows the race.
export function stageShot(state, shot) {
  const L = state.trackLength;
  const p = state.player;
  const place = (kart, distance, offset, speedRatio) => {
    kart.distance = distance; kart.offset = offset; kart.speed = MAX_SPEED * speedRatio;
  };
  if (shot === 'grid') {
    state.mode = 'countdown'; state.countdown = 2.4; state.lastCountShown = 2;
    // Grid slots already set by createRace; nudge the camera kart forward
    // visually by leaving everyone exactly on the grid.
    state.allKarts.forEach((k) => { k.speed = 0; });
  } else if (shot === 'drift') {
    state.mode = 'race'; state.raceTime = 96.4; state.lastLapSeen = 3;
    const base = L * 2 + L * 0.575;               // lighthouse hairpin
    place(p, base, -0.25, 0.86);
    p.driftDir = -1; p.driftTime = 1.7; p.driftLevel = 2; p.steerVis = -1;
    p.item = 'horn';
    const spots = [[900, 0.45], [2100, -0.5], [3600, 0.2], [-900, 0.6], [-2400, -0.4], [5400, -0.2], [7200, 0.5]];
    state.aiKarts.forEach((k, i) => place(k, base + spots[i][0], spots[i][1], 0.8));
    state.message = { text: 'DRIFT TURBO READY!', until: 1e9 };
  } else if (shot === 'finish') {
    state.mode = 'finish'; state.raceTime = 187.3;
    const base = L * 3 + 400;
    place(p, base, 0, 0.4); p.finished = true; p.finishTime = 187.3;
    state.aiKarts.forEach((k, i) => {
      place(k, base - 1400 - i * 2600, (i % 2 ? 0.5 : -0.5), 0.7);
      if (i < 2) { k.finished = true; k.finishTime = 189.1 + i * 2.4; }
    });
    state.results = buildResults(state);
    state.bestLap = 59.8;
  } else { // cover: mid-race action, lap 2, fighting for 3rd
    state.mode = 'race'; state.raceTime = 74.6; state.lastLapSeen = 2;
    const base = L + L * 0.372;                    // container-yard esses, item row ahead
    place(p, base, 0.18, 0.94);
    p.item = 'berry'; p.boostTimer = 1.0; p.boostPower = 1.38; p.steerVis = 0.4;
    const spots = [[1500, -0.42], [3100, 0.38], [6800, -0.15], [-1200, 0.55], [-2800, -0.5], [-4600, 0.2], [-7000, -0.3]];
    state.aiKarts.forEach((k, i) => place(k, base + spots[i][0], spots[i][1], 0.88));
    state.aiKarts[3].item = 'oil';
    state.message = { text: 'LAP 2 / 3 — full boost!', until: 1e9 };
  }
  state.time = 10;
  updateStandings(state);
}
