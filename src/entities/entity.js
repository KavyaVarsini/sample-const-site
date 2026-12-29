/**
 * Base class for spatial entities inside the 2D construction world.
 */
let nextEntityId = 1;

export class Entity {
  constructor(x = 0, y = 0) {
    this.id = nextEntityId++;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 16;
  }

  distanceTo(target) {
    return Math.hypot(target.x - this.x, target.y - this.y);
  }
}

export function resetEntityIds() {
  nextEntityId = 1;
}
