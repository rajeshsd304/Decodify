import Phaser from 'phaser';

/**
 * Small synthesized sound effects for Level 1-4 (weapons, bridge, carpet,
 * boss). Generated with Web Audio at play time, so there are no files to load
 * and they work offline. Only Level 1-4 modules call this, so Levels 1-1 to
 * 1-3 sound exactly as before.
 *
 * If Web Audio is unavailable (or the context is still locked before the first
 * key press) the call simply does nothing.
 */
export type SfxName =
  | 'sword'
  | 'bow'
  | 'staff'
  | 'hit'
  | 'block'
  | 'wardUp'
  | 'wardBreak'
  | 'interrupt'
  | 'crack'
  | 'collapse'
  | 'carpet'
  | 'roar'
  | 'defeat'
  | 'switch';

interface Tone {
  type: OscillatorType | 'noise';
  from: number;
  to: number;
  ms: number;
  gain: number;
  delay?: number;
}

const SOUNDS: Record<SfxName, Tone[]> = {
  sword: [{ type: 'noise', from: 2400, to: 600, ms: 120, gain: 0.25 }],
  bow: [
    { type: 'triangle', from: 520, to: 240, ms: 90, gain: 0.25 },
    { type: 'noise', from: 3000, to: 1500, ms: 60, gain: 0.1 },
  ],
  staff: [
    { type: 'sine', from: 900, to: 1600, ms: 180, gain: 0.18 },
    { type: 'triangle', from: 1800, to: 2400, ms: 140, gain: 0.08, delay: 40 },
  ],
  hit: [
    { type: 'square', from: 180, to: 70, ms: 120, gain: 0.22 },
    { type: 'noise', from: 1200, to: 300, ms: 90, gain: 0.15 },
  ],
  block: [{ type: 'square', from: 1300, to: 1100, ms: 70, gain: 0.12 }],
  wardUp: [{ type: 'sine', from: 200, to: 520, ms: 380, gain: 0.18 }],
  wardBreak: [
    { type: 'noise', from: 5000, to: 1500, ms: 300, gain: 0.25 },
    { type: 'triangle', from: 1400, to: 400, ms: 300, gain: 0.15 },
  ],
  interrupt: [
    { type: 'square', from: 900, to: 300, ms: 200, gain: 0.15 },
    { type: 'sine', from: 1200, to: 1250, ms: 260, gain: 0.12, delay: 80 },
  ],
  crack: [{ type: 'noise', from: 900, to: 200, ms: 110, gain: 0.18 }],
  collapse: [
    { type: 'noise', from: 500, to: 80, ms: 420, gain: 0.22 },
    { type: 'sine', from: 90, to: 40, ms: 420, gain: 0.25 },
  ],
  carpet: [
    { type: 'sine', from: 660, to: 990, ms: 160, gain: 0.12 },
    { type: 'sine', from: 990, to: 1320, ms: 200, gain: 0.1, delay: 120 },
  ],
  roar: [
    { type: 'sawtooth', from: 120, to: 60, ms: 700, gain: 0.16 },
    { type: 'noise', from: 600, to: 150, ms: 700, gain: 0.12 },
  ],
  defeat: [
    { type: 'sawtooth', from: 220, to: 40, ms: 1400, gain: 0.18 },
    { type: 'noise', from: 1500, to: 100, ms: 1400, gain: 0.15 },
  ],
  switch: [{ type: 'triangle', from: 700, to: 900, ms: 60, gain: 0.08 }],
};

let noiseBuffer: AudioBuffer | undefined;

function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

export function playSfx(scene: Phaser.Scene, name: SfxName, volume = 1): void {
  try {
    const manager = scene.sound as Partial<Phaser.Sound.WebAudioSoundManager>;
    const ctx = manager.context;
    if (!ctx || ctx.state !== 'running' || scene.sound.mute) return;
    const master = scene.sound.volume * volume;
    for (const tone of SOUNDS[name]) {
      const start = ctx.currentTime + (tone.delay ?? 0) / 1000;
      const end = start + tone.ms / 1000;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(tone.gain * master, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      gain.connect(ctx.destination);
      if (tone.type === 'noise') {
        const src = ctx.createBufferSource();
        src.buffer = noise(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(tone.from, start);
        filter.frequency.exponentialRampToValueAtTime(tone.to, end);
        src.connect(filter).connect(gain);
        src.start(start);
        src.stop(end);
      } else {
        const osc = ctx.createOscillator();
        osc.type = tone.type;
        osc.frequency.setValueAtTime(tone.from, start);
        osc.frequency.exponentialRampToValueAtTime(tone.to, end);
        osc.connect(gain);
        osc.start(start);
        osc.stop(end);
      }
    }
  } catch {
    // Sound is decoration; never let it break the game.
  }
}
