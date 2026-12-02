// Original synthesized retro sounds (Web Audio API, no audio files).

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.05): void {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = a.currentTime + start;
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  click: () => tone(880, 0, 0.05),
  move: () => tone(660, 0, 0.04),
  checkIn: () => {
    tone(523, 0, 0.08);
    tone(659, 0.08, 0.08);
    tone(784, 0.16, 0.12);
  },
  undo: () => {
    tone(523, 0, 0.08);
    tone(392, 0.08, 0.12);
  },
  shake: () => tone(220, 0, 0.06, 'triangle', 0.08),
  hatch: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.12));
  },
  ghost: () => {
    tone(330, 0, 0.5, 'sine', 0.06);
    tone(311, 0.25, 0.6, 'sine', 0.05);
    tone(247, 0.6, 0.9, 'sine', 0.05);
  },
  resurrect: () => {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.14));
  },
};
