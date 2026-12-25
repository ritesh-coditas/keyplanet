// Synthesised sounds, so the game ships with no audio files.
let context = null;
let noise = null;
export const sound = { muted: false };

function ready() {
  if (sound.muted) return false;
  if (!context) {
    try {
      context = new AudioContext();
    } catch {
      return false;
    }
    noise = context.createBuffer(1, context.sampleRate * 0.06, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  if (context.state === 'suspended') context.resume();
  return true;
}

function tone(frequency, duration, volume, type = 'sine', delay = 0) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

export function click(isSpace) {
  if (!ready()) return;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = isSpace ? 900 : 2200 + Math.random() * 600;
  gain.gain.value = 0.5;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  tone(isSpace ? 110 : 190, 0.05, 0.08, 'triangle');
}

export function error() {
  if (ready()) tone(96, 0.16, 0.12, 'sawtooth');
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export function chime(step) {
  if (ready()) tone(SCALE[step % SCALE.length], 0.6, 0.08, 'sine', 0.02);
}

export function fanfare() {
  if (!ready()) return;
  [0, 2, 3, 5, 7].forEach((note, i) => tone(SCALE[note], 1.8, 0.07, 'triangle', i * 0.14));
}

// A sweep of one oscillator, for the big disaster sounds.
function sweep(from, to, duration, volume, type) {
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

export function alarm() {
  if (ready()) sweep(660, 440, 0.35, 0.06, 'square');
}

export function rumble(duration) {
  if (ready()) sweep(40, 160, duration, 0.18, 'sawtooth');
}

export function whoosh(duration) {
  if (ready()) sweep(70, 900, duration, 0.1, 'sine');
}

export function boom() {
  if (!ready()) return;
  const buffer = context.createBuffer(1, context.sampleRate * 1.6, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1800, context.currentTime);
  filter.frequency.exponentialRampToValueAtTime(60, context.currentTime + 1.5);
  gain.gain.value = 0.7;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  sweep(110, 30, 1.4, 0.3, 'sine');
}
