// Original synthesized retro sounds and ambient music (Web Audio API, no files).
// Sound effects and music have independent switches; both stay quiet.

let ctx: AudioContext | null = null;
let sfxOn = true;
let musicOn = false;
let musicTimer: number | null = null;

export function setSoundEnabled(on: boolean): void {
  sfxOn = on;
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  if (!ctx) ctx = new window.AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.04, force = false): void {
  if (!sfxOn && !force) return;
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = a.currentTime + start;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

const seq = (notes: number[], step: number, dur: number, type: OscillatorType = 'square', vol = 0.04) =>
  notes.forEach((f, i) => tone(f, i * step, dur, type, vol));

// Each habit slot gets its own little motif so check-ins feel distinct.
const HABIT_MOTIFS = [
  [523, 659, 784],
  [587, 740, 880],
  [659, 784, 988],
];

export const sfx = {
  press: () => tone(1200, 0, 0.03, 'square', 0.025),
  move: () => tone(740, 0, 0.035, 'square', 0.025),
  checkIn: (slot = 0) => seq(HABIT_MOTIFS[slot % HABIT_MOTIFS.length]!, 0.07, 0.1),
  allDone: () => seq([523, 659, 784, 1047, 784, 1047], 0.08, 0.12, 'square', 0.035),
  undo: () => seq([523, 392], 0.08, 0.1, 'triangle'),
  chirp: () => {
    tone(1400, 0, 0.04, 'sine', 0.03);
    tone(1800, 0.05, 0.05, 'sine', 0.03);
  },
  shake: () => tone(220, 0, 0.06, 'triangle', 0.06),
  hatch: () => seq([523, 659, 784, 1047], 0.1, 0.12),
  error: () => seq([220, 196], 0.1, 0.12, 'sawtooth', 0.02),
  ghost: () => {
    tone(330, 0, 0.6, 'sine', 0.05);
    tone(311, 0.3, 0.7, 'sine', 0.04);
    tone(247, 0.7, 1.0, 'sine', 0.04);
  },
  milestone: () => seq([392, 523, 784], 0.12, 0.25, 'sine', 0.05),
  resurrect: () => {
    seq([392, 523, 659, 784, 1047, 1319], 0.09, 0.14);
    seq([262, 330, 392, 523], 0.18, 0.3, 'triangle', 0.03);
  },
};

// ---- Ambient music: a slow, quiet music-box arpeggio. ----
const PHRASES = [
  [392, 494, 587, 494],
  [330, 392, 494, 392],
  [349, 440, 523, 440],
  [294, 370, 440, 370],
];

export function setMusicEnabled(on: boolean, ghostly = false): void {
  musicOn = on;
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (!musicOn) return;
  let bar = 0;
  const play = () => {
    const notes = PHRASES[bar % PHRASES.length]!.map((f) => (ghostly ? f * 0.75 : f));
    notes.forEach((f, i) => tone(f, i * 0.6, 1.1, 'sine', 0.018, true));
    bar++;
  };
  play();
  musicTimer = window.setInterval(play, 2400);
}
