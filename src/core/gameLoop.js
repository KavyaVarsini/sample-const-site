/**
 * requestAnimationFrame loop with delta clamping, pause state, and speed multiplier.
 */
export class GameLoop {
  constructor({ update, render }) {
    this.update = update;
    this.render = render;
    this.running = false;
    this.paused = false;
    this.speed = 1;
    this.lastTime = 0;
    this.rafId = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this.lastTime = performance.now();
  }

  setSpeed(multiplier) {
    this.speed = multiplier;
  }

  _tick(now) {
    if (!this.running) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // Clamp dt so tab switches never cause tunneling or huge jumps.
    const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
    const simDt = this.paused ? 0 : clampedDt * this.speed;

    this.update(simDt, clampedDt);
    this.render(clampedDt);

    this.rafId = requestAnimationFrame(this._tick);
  }
}
