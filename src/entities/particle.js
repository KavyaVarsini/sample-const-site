/**
 * Lightweight particle and floating popup text effects for construction feedback.
 */
export class Particle {
  constructor({
    x,
    y,
    vx = 0,
    vy = 0,
    size = 4,
    color = '#e6d8bd',
    life = 0.5,
    gravity = 0,
    shape = 'circle',
  }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.size = size;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.gravity = gravity;
    this.shape = shape;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += this.gravity * dt;
    this.life -= dt;
    return this.life > 0;
  }
}

export class FloatingText {
  constructor({ x, y, text, color = '#fff7d6', life = 0.95 }) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = life;
    this.maxLife = life;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }

  update(dt) {
    this.y -= 28 * dt;
    this.life -= dt;
    return this.life > 0;
  }
}
