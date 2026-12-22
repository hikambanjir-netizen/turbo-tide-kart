// Procedural WebAudio: engine hum, item jingles, boost whoosh, horn, fanfare
// and a simple synthesized harbour shanty loop. No audio files at all.
let ctx = null, master = null, engineOsc = null, engineGain = null;
let muted = false, musicTimer = null, noteStep = 0;

// A jaunty original loop in D major (frequencies in Hz), played as a
// plucked triangle melody over a soft bass pulse.
const MELODY = [587, 0, 740, 880, 0, 740, 587, 494, 587, 0, 494, 440, 494, 0, 0, 0,
                587, 0, 740, 880, 988, 880, 740, 659, 587, 659, 740, 0, 587, 0, 0, 0];
const BASS = [147, 0, 0, 147, 0, 0, 110, 0, 123, 0, 0, 123, 0, 0, 98, 0,
              147, 0, 0, 147, 0, 0, 110, 0, 147, 0, 165, 0, 147, 0, 0, 0];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 700;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    startMusic();
  } catch { ctx = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master); osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.15, freq = 1200, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filter).connect(g).connect(master); src.start(t);
}
function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted) return;
    const i = noteStep % MELODY.length;
    if (MELODY[i]) tone(MELODY[i], 0.22, 'triangle', 0.055);
    if (BASS[i]) tone(BASS[i], 0.3, 'sine', 0.09);
    noteStep++;
  }, 215);
}
export const sfx = {
  pickup: () => { tone(880, 0.12, 'sine', 0.18); tone(1318, 0.18, 'sine', 0.16, null, 0.07); },
  boost: () => { noise(0.5, 0.2, 900); tone(300, 0.45, 'sawtooth', 0.08, 900); },
  driftSpark: () => noise(0.08, 0.05, 2600),
  hit: () => { noise(0.25, 0.25, 400); tone(160, 0.3, 'square', 0.14, 60); },
  horn: () => { tone(233, 0.5, 'sawtooth', 0.16); tone(294, 0.5, 'sawtooth', 0.12); },
  shield: () => tone(660, 0.35, 'sine', 0.14, 990),
  count: (go) => tone(go ? 880 : 440, go ? 0.5 : 0.18, 'square', 0.14),
  lap: () => { tone(784, 0.15, 'triangle', 0.16); tone(1046, 0.25, 'triangle', 0.16, null, 0.12); },
  fanfare: () => [587, 740, 880, 1175, 880, 1175].forEach((f, i) => tone(f, 0.32, 'triangle', 0.18, null, i * 0.16)),
  click: () => tone(700, 0.06, 'sine', 0.1),
};
export function setEngine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const target = racing ? 55 + speedRatio * 165 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(40, target), ctx.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedRatio * 0.03 : 0, ctx.currentTime, 0.1);
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;
