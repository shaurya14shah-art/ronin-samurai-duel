let ctx: AudioContext | null = null;
let muted = false;

export const setMuted = (m: boolean) => {
  muted = m;
};
export const isMuted = () => muted;

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, dur: number) {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** hammer on steel */
export function clang(power = 1) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22 * power, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  g.connect(c.destination);

  [1, 2.02, 3.11, 4.7, 6.3].forEach((mult, i) => {
    const o = c.createOscillator();
    o.type = i % 2 ? "triangle" : "sine";
    o.frequency.setValueAtTime(420 * mult * (0.9 + Math.random() * 0.2), t);
    const og = c.createGain();
    og.gain.setValueAtTime(0.9 / (i + 1.4), t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 - i * 0.06);
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + 0.55);
  });

  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, 0.12);
  const nf = c.createBiquadFilter();
  nf.type = "highpass";
  nf.frequency.value = 2600;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.28 * power, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  n.connect(nf).connect(ng).connect(g);
  n.start(t);
}

export function hiss(dur = 1.6) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(5200, t);
  f.frequency.exponentialRampToValueAtTime(900, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.16, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(c.destination);
  n.start(t);
}

export function bellows() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, 0.5);
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(320, t);
  f.frequency.exponentialRampToValueAtTime(1100, t + 0.35);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.1, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  n.connect(f).connect(g).connect(c.destination);
  n.start(t);
}

export function shing() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  [1, 1.5, 2.4, 3.9].forEach((m, i) => {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(900 * m, t + i * 0.012);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t + i * 0.012);
    g.gain.exponentialRampToValueAtTime(0.07 / (i + 1), t + i * 0.012 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(c.destination);
    o.start(t + i * 0.012);
    o.stop(t + 1.2);
  });
}

export function thud(freq = 90) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + 0.28);
  const g = c.createGain();
  g.gain.setValueAtTime(0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.35);
}

export function chime(step = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const scale = [0, 3, 7, 10, 12, 15, 19];
  const base = 392 * Math.pow(2, scale[step % scale.length] / 12);
  const o = c.createOscillator();
  o.type = "triangle";
  o.frequency.value = base;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 1.5);
}

export function fail() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.3);
  const g = c.createGain();
  g.gain.setValueAtTime(0.09, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.4);
}

export function crack() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, 0.3);
  const f = c.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 1200;
  const g = c.createGain();
  g.gain.setValueAtTime(0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  n.connect(f).connect(g).connect(c.destination);
  n.start(t);
}
