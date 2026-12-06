// Tiny WebAudio synth: no audio files needed.
export class Sound {
  constructor(enabled) { this.enabled = enabled; this.ctx = null; }
  enable() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ } } this.ctx?.resume?.(); }
  tone(f, dur, type = 'sine', vol = 0.08, f2 = null, delay = 0) {
    if (!this.enabled() || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  beep(f, d) { this.tone(f, d, 'square', 0.05); }
  shoot(arm) { arm ? this.tone(300, 0.12, 'triangle', 0.06, 160) : this.tone(180, 0.16, 'sawtooth', 0.07, 60); }
  intake() { this.tone(520, 0.05, 'triangle', 0.04, 760); }
  score() { this.tone(660, 0.12, 'triangle', 0.07, null); this.tone(990, 0.14, 'triangle', 0.06, null, 0.07); }
  tip() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.08, null, i * 0.07)); }
  pop() { this.tone(400, 0.08, 'sine', 0.06, 700); }
  buzzer() { this.tone(180, 0.9, 'sawtooth', 0.09); }
}
