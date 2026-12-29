/**
 * Lightweight procedural Web Audio synthesizer for construction site SFX.
 * Unlocks gracefully on the first user gesture and never throws if muted/blocked.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  _tone({ freq, endFreq = freq, duration = 0.09, type = 'triangle', gain = 0.06, delay = 0 }) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const vol = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    vol.gain.setValueAtTime(0.0001, now);
    vol.gain.linearRampToValueAtTime(gain, now + 0.01);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vol);
    vol.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPickup() {
    this._tone({ freq: 290, endFreq: 420, duration: 0.08, type: 'triangle', gain: 0.06 });
  }

  playDrop() {
    this._tone({ freq: 220, endFreq: 130, duration: 0.1, type: 'sine', gain: 0.07 });
  }

  playHammer() {
    this._tone({ freq: 180, endFreq: 75, duration: 0.055, type: 'square', gain: 0.028 });
    this._tone({ freq: 620, endFreq: 380, duration: 0.04, type: 'triangle', gain: 0.018 });
  }

  playZoneComplete() {
    this._tone({ freq: 440, duration: 0.12, type: 'triangle', gain: 0.06, delay: 0 });
    this._tone({ freq: 554, duration: 0.12, type: 'triangle', gain: 0.06, delay: 0.08 });
    this._tone({ freq: 659, duration: 0.2, type: 'triangle', gain: 0.07, delay: 0.16 });
  }

  playCash() {
    this._tone({ freq: 780, duration: 0.07, type: 'sine', gain: 0.045, delay: 0 });
    this._tone({ freq: 1040, duration: 0.11, type: 'sine', gain: 0.045, delay: 0.055 });
  }

  playAssign() {
    this._tone({ freq: 392, endFreq: 523.25, duration: 0.09, type: 'triangle', gain: 0.055 });
    this._tone({ freq: 659.25, duration: 0.08, type: 'sine', gain: 0.04, delay: 0.05 });
  }

  playInvalid() {
    this._tone({ freq: 210, endFreq: 145, duration: 0.12, type: 'sawtooth', gain: 0.032 });
  }

  playSiteComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone({ freq: n, duration: 0.24, type: 'triangle', gain: 0.075, delay: idx * 0.095 });
    });
  }
}
