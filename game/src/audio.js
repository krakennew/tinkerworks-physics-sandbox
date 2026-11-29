// Tiny WebAudio synth: every sound is an oscillator or filtered noise
// shaped in code, so the game needs no audio files at all.
export function makeAudio() {
  return { ctx: null, enabled: true, muted: false };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
  } catch {
    return null;
  }
  return audio.ctx;
}

function tone(audio, freq, dur, type, vol, slideTo) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(audio, dur, vol, filterFreq) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

export function playSnap(audio, hard = 0.5) {
  noiseBurst(audio, 0.12, 0.25 + hard * 0.4, 900 + hard * 1200);
  tone(audio, 180, 0.08, 'square', 0.08, 60);
}

export function playThud(audio, hard = 0.5) {
  tone(audio, 90 + hard * 40, 0.12, 'sine', 0.1 + hard * 0.25, 45);
  noiseBurst(audio, 0.06, 0.08 + hard * 0.12, 500);
}

export function playClick(audio) {
  tone(audio, 660, 0.05, 'triangle', 0.08, 880);
}

export function playPlace(audio) {
  tone(audio, 320, 0.09, 'triangle', 0.12, 480);
}

export function playWin(audio) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => {
    setTimeout(() => tone(audio, f, 0.22, 'triangle', 0.14), i * 90);
  });
}

export function playQuakeRumble(audio) {
  noiseBurst(audio, 1.4, 0.2, 220);
}
