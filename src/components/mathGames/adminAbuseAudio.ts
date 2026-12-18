// Procedural Web Audio Synthesizer for Admin Abuse Songs & Avatar Snap SFX
// Zero external MP3 dependencies — works offline & in production without 404s.

export type AdminSongId = 'none' | 'tacos' | 'crab' | 'disco' | 'phonk' | 'all';

interface NoteStep {
  melodyHz: number;
  bassHz: number;
  kick?: boolean;
  hat?: boolean;
  chordHz?: number[];
}

// MIDI note -> frequency helper
function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

// C5=72, D5=74, E5=76, F5=77, G5=79, A5=81, B5=83, C6=84
const TACOS_PATTERN: NoteStep[] = [
  { melodyHz: midi(76), bassHz: midi(48), kick: true, hat: true, chordHz: [midi(60), midi(64), midi(67)] },
  { melodyHz: midi(76), bassHz: midi(48), hat: true },
  { melodyHz: midi(79), bassHz: midi(55), kick: true, hat: true },
  { melodyHz: midi(84), bassHz: midi(55), hat: true },
  { melodyHz: midi(83), bassHz: midi(52), kick: true, hat: true, chordHz: [midi(64), midi(67), midi(71)] },
  { melodyHz: midi(81), bassHz: midi(52), hat: true },
  { melodyHz: midi(79), bassHz: midi(55), kick: true, hat: true },
  { melodyHz: 0, bassHz: midi(55), hat: true },

  { melodyHz: midi(77), bassHz: midi(53), kick: true, hat: true, chordHz: [midi(65), midi(69), midi(72)] },
  { melodyHz: midi(77), bassHz: midi(53), hat: true },
  { melodyHz: midi(81), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(79), bassHz: midi(48), hat: true },
  { melodyHz: midi(77), bassHz: midi(55), kick: true, hat: true, chordHz: [midi(67), midi(71), midi(74)] },
  { melodyHz: midi(76), bassHz: midi(55), hat: true },
  { melodyHz: midi(74), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(72), bassHz: midi(55), hat: true },
];

// Upbeat tropical marimba-synth syncopated Crab Raid groove (125 BPM)
const CRAB_PATTERN: NoteStep[] = [
  { melodyHz: midi(74), bassHz: midi(38), kick: true, hat: true },
  { melodyHz: midi(81), bassHz: midi(38), hat: true },
  { melodyHz: midi(79), bassHz: midi(38), hat: true },
  { melodyHz: midi(74), bassHz: midi(50), kick: true, hat: true },
  { melodyHz: midi(77), bassHz: midi(46), hat: true },
  { melodyHz: midi(82), bassHz: midi(46), kick: true, hat: true },
  { melodyHz: midi(81), bassHz: midi(46), hat: true },
  { melodyHz: midi(77), bassHz: midi(48), hat: true },

  { melodyHz: midi(76), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(84), bassHz: midi(48), hat: true },
  { melodyHz: midi(81), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(79), bassHz: midi(45), hat: true },
  { melodyHz: midi(76), bassHz: midi(45), kick: true, hat: true },
  { melodyHz: midi(79), bassHz: midi(45), hat: true },
  { melodyHz: midi(77), bassHz: midi(43), kick: true, hat: true },
  { melodyHz: midi(74), bassHz: midi(43), hat: true },
];

// Cosmic Disco octave arpeggio groove (128 BPM)
const DISCO_PATTERN: NoteStep[] = [
  { melodyHz: midi(69), bassHz: midi(45), kick: true, hat: true },
  { melodyHz: midi(81), bassHz: midi(57), hat: true },
  { melodyHz: midi(72), bassHz: midi(45), kick: true, hat: true },
  { melodyHz: midi(84), bassHz: midi(57), hat: true },
  { melodyHz: midi(76), bassHz: midi(41), kick: true, hat: true },
  { melodyHz: midi(88), bassHz: midi(53), hat: true },
  { melodyHz: midi(79), bassHz: midi(43), kick: true, hat: true },
  { melodyHz: midi(91), bassHz: midi(55), hat: true },

  { melodyHz: midi(77), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(89), bassHz: midi(60), hat: true },
  { melodyHz: midi(76), bassHz: midi(48), kick: true, hat: true },
  { melodyHz: midi(88), bassHz: midi(60), hat: true },
  { melodyHz: midi(74), bassHz: midi(43), kick: true, hat: true },
  { melodyHz: midi(86), bassHz: midi(55), hat: true },
  { melodyHz: midi(72), bassHz: midi(45), kick: true, hat: true },
  { melodyHz: midi(84), bassHz: midi(57), hat: true },
];

// High-energy Phonk cowbell + sub-bass loop (140 BPM)
const PHONK_PATTERN: NoteStep[] = [
  { melodyHz: midi(76), bassHz: midi(36), kick: true, hat: true },
  { melodyHz: 0, bassHz: midi(36), hat: true },
  { melodyHz: midi(79), bassHz: midi(36), hat: true },
  { melodyHz: midi(76), bassHz: midi(36), kick: true, hat: true },
  { melodyHz: midi(83), bassHz: midi(39), hat: true },
  { melodyHz: 0, bassHz: midi(39), kick: true, hat: true },
  { melodyHz: midi(79), bassHz: midi(41), hat: true },
  { melodyHz: midi(78), bassHz: midi(41), hat: true },

  { melodyHz: midi(76), bassHz: midi(36), kick: true, hat: true },
  { melodyHz: midi(76), bassHz: midi(36), hat: true },
  { melodyHz: midi(83), bassHz: midi(43), kick: true, hat: true },
  { melodyHz: midi(81), bassHz: midi(43), hat: true },
  { melodyHz: midi(79), bassHz: midi(41), kick: true, hat: true },
  { melodyHz: midi(76), bassHz: midi(39), hat: true },
  { melodyHz: midi(74), bassHz: midi(38), kick: true, hat: true },
  { melodyHz: midi(72), bassHz: midi(36), hat: true },
];

let sharedCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
let stepIntervalId: number | null = null;
let currentSong: AdminSongId = 'none';
let currentMuted = false;
let stepIndex = 0;

function ensureMasterBus(ctx: AudioContext): AudioNode {
  if (masterBus) return masterBus;
  try {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-18, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(4, ctx.currentTime);
    comp.attack.setValueAtTime(0.005, ctx.currentTime);
    comp.release.setValueAtTime(0.15, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, ctx.currentTime);

    comp.connect(masterGain);
    masterGain.connect(ctx.destination);
    masterBus = comp;
    return comp;
  } catch {
    return ctx.destination;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      sharedCtx = new AudioCtx();
      masterBus = null;
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isAdminAudioUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(sharedCtx && sharedCtx.state === 'running');
}

export function unlockAdminAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  // Emit a zero-gain 1-sample ping synchronously inside the user gesture to wake Safari/Chrome AudioContext
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.00001, ctx.currentTime);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.015);
  } catch {
    // Ignore
  }
  return ctx.state === 'running';
}

function playStep(song: AdminSongId, stepIdx: number) {
  if (currentMuted || song === 'none') return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'suspended') return;
  const out = ensureMasterBus(ctx);

  const activeSong: Exclude<AdminSongId, 'none' | 'all'> =
    song === 'all'
      ? (['tacos', 'crab', 'disco', 'phonk'][Math.floor(stepIdx / 32) % 4] as 'tacos' | 'crab' | 'disco' | 'phonk')
      : song;

  const pattern =
    activeSong === 'tacos'
      ? TACOS_PATTERN
      : activeSong === 'crab'
      ? CRAB_PATTERN
      : activeSong === 'disco'
      ? DISCO_PATTERN
      : PHONK_PATTERN;

  const step = pattern[stepIdx % pattern.length];
  const now = ctx.currentTime;

  // 1. Melody lead
  if (step.melodyHz > 0) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type =
      activeSong === 'tacos'
        ? 'square'
        : activeSong === 'crab'
        ? 'triangle'
        : activeSong === 'disco'
        ? 'sawtooth'
        : 'triangle';
    osc.frequency.setValueAtTime(step.melodyHz, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(activeSong === 'phonk' ? 3200 : 2600, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(activeSong === 'crab' ? 0.16 : 0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  // 2. Bassline
  if (step.bassHz > 0) {
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = activeSong === 'phonk' ? 'sawtooth' : 'triangle';
    bass.frequency.setValueAtTime(step.bassHz, now);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.16, now + 0.01);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    bass.connect(bGain);
    bGain.connect(out);
    bass.start(now);
    bass.stop(now + 0.2);
  }

  // 3. Kick drum
  if (step.kick) {
    const kickOsc = ctx.createOscillator();
    const kGain = ctx.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(150, now);
    kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    kGain.gain.setValueAtTime(0.24, now);
    kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    kickOsc.connect(kGain);
    kGain.connect(out);
    kickOsc.start(now);
    kickOsc.stop(now + 0.14);
  }

  // 4. Crisp hi-hat click
  if (step.hat) {
    const hatOsc = ctx.createOscillator();
    const hGain = ctx.createGain();
    hatOsc.type = 'square';
    hatOsc.frequency.setValueAtTime(6200 + (stepIdx % 3) * 400, now);
    hGain.gain.setValueAtTime(0.032, now);
    hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    hatOsc.connect(hGain);
    hGain.connect(out);
    hatOsc.start(now);
    hatOsc.stop(now + 0.04);
  }

  // 5. Chord accent
  if (step.chordHz && step.chordHz.length > 0) {
    for (const ch of step.chordHz) {
      const cOsc = ctx.createOscillator();
      const cGain = ctx.createGain();
      cOsc.type = 'sine';
      cOsc.frequency.setValueAtTime(ch, now);
      cGain.gain.setValueAtTime(0.04, now);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      cOsc.connect(cGain);
      cGain.connect(out);
      cOsc.start(now);
      cOsc.stop(now + 0.25);
    }
  }
}

export function startAdminSong(song: AdminSongId, muted = false): void {
  currentMuted = muted;
  if (song === 'none') {
    stopAdminSong();
    return;
  }
  getAudioContext();
  if (currentSong === song && stepIntervalId !== null) {
    return;
  }
  stopAdminSong();
  currentSong = song;
  stepIndex = 0;

  const stepMs = song === 'phonk' ? 112 : song === 'tacos' ? 132 : 122;
  playStep(currentSong, stepIndex++);
  stepIntervalId = window.setInterval(() => {
    playStep(currentSong, stepIndex++);
  }, stepMs);
}

export function setAdminSongMuted(muted: boolean): void {
  currentMuted = muted;
}

export function stopAdminSong(): void {
  currentSong = 'none';
  if (stepIntervalId !== null) {
    window.clearInterval(stepIntervalId);
    stepIntervalId = null;
  }
}

export function getActiveAdminSong(): AdminSongId {
  return currentSong;
}

// Finger snap + cosmic shockwave bass drop SFX for "THE AHMAD SNAP"
export function playSnapSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // High crisp finger snap transient
  const snapOsc = ctx.createOscillator();
  const snapGain = ctx.createGain();
  snapOsc.type = 'triangle';
  snapOsc.frequency.setValueAtTime(2400, now);
  snapOsc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
  snapGain.gain.setValueAtTime(0.32, now);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  snapOsc.connect(snapGain);
  snapGain.connect(ctx.destination);
  snapOsc.start(now);
  snapOsc.stop(now + 0.065);

  // White noise snap crack
  const bufferSize = Math.floor(ctx.sampleRate * 0.05);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2600;
  bp.Q.value = 1.6;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.36, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  noise.connect(bp);
  bp.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);

  // Deep shockwave boom right after the snap (+45ms)
  const boomOsc = ctx.createOscillator();
  const boomGain = ctx.createGain();
  boomOsc.type = 'sine';
  boomOsc.frequency.setValueAtTime(160, now + 0.045);
  boomOsc.frequency.exponentialRampToValueAtTime(34, now + 0.58);
  boomGain.gain.setValueAtTime(0.0001, now);
  boomGain.gain.setValueAtTime(0.35, now + 0.05);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
  boomOsc.connect(boomGain);
  boomGain.connect(ctx.destination);
  boomOsc.start(now + 0.045);
  boomOsc.stop(now + 0.65);

  // Shimmering major chord swell
  [midi(72), midi(76), midi(79), midi(84)].forEach((freq, idx) => {
    const shimmer = ctx.createOscillator();
    const sGain = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq, now + 0.06 + idx * 0.03);
    sGain.gain.setValueAtTime(0.0001, now + 0.06);
    sGain.gain.linearRampToValueAtTime(0.07, now + 0.14 + idx * 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    shimmer.connect(sGain);
    sGain.connect(ctx.destination);
    shimmer.start(now + 0.06);
    shimmer.stop(now + 0.9);
  });
}

export const ADMIN_SONG_LABELS: Record<AdminSongId, string> = {
  none: 'Ingen musik',
  tacos: "🌮 It's Raining Tacos",
  crab: '🦀 Crab Raid',
  disco: '🪩 Cosmic Disco',
  phonk: '⚡ Ahmad Phonk',
  all: '👑 All-In Mix',
};
