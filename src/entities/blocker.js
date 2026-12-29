import { Entity } from './entity.js';
import { WORLD } from '../core/config.js';

/**
 * Moving construction blocker entity (forklift, delivery cart, or temporary
 * mobile equipment). Follows predictable patrol waypoints with fair pauses,
 * courtesy braking, soft collision pushout, steering avoidance vectors, and
 * zone obstruction detection.
 */
export class SiteBlocker extends Entity {
  constructor({
    id,
    kind = 'forklift', // 'forklift' | 'cart' | 'equipment'
    label = '',
    waypoints = [],
    speed = 58,
    pauseDuration = 1.6,
    radius = 22,
  }) {
    const start = waypoints[0] || { x: 400, y: 400 };
    super(start.x, start.y);
    this.blockerId = id || `blocker-${this.id}`;
    this.kind = kind;
    this.label = label || (kind === 'forklift' ? 'FORKLIFT' : kind === 'cart' ? 'CART' : 'EQUIPMENT');
    this.shortLabel = kind === 'forklift' ? 'FORKLIFT' : kind === 'cart' ? 'CART' : 'EQUIP';
    this.waypoints = waypoints.length >= 2 ? waypoints : [start, { x: start.x + 80, y: start.y }];
    this.waypointIndex = 1;
    this.speed = speed;
    this.pauseDuration = pauseDuration;
    this.pauseTimer = 0;
    this.radius = radius;
    this.hazardRadius = radius + 24;
    this.facing = 0;
    this.braking = false;
    this.warningPulse = 0;
    this.wheelPhase = 0;
    this.blockingZones = [];
  }

  get isPaused() {
    return this.pauseTimer > 0;
  }

  get pauseProgress() {
    if (this.pauseDuration <= 0 || this.pauseTimer <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.pauseTimer / this.pauseDuration));
  }

  update(dt, actors = []) {
    this.warningPulse += dt;

    // Fair courtesy braking: slow down gently when an actor is right in front of the bumper.
    let nearFront = false;
    const fx = this.x + Math.cos(this.facing) * (this.radius + 20);
    const fy = this.y + Math.sin(this.facing) * (this.radius + 20);
    for (const a of actors) {
      if (Math.hypot(a.x - fx, a.y - fy) < this.radius + a.radius + 6) {
        nearFront = true;
        break;
      }
    }
    this.braking = nearFront;

    if (this.pauseTimer > 0) {
      this.pauseTimer = Math.max(0, this.pauseTimer - dt);
      this.vx = 0;
      this.vy = 0;
      return;
    }

    const target = this.waypoints[this.waypointIndex];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 4) {
      this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
      this.pauseTimer = this.pauseDuration;
      this.vx = 0;
      this.vy = 0;
      return;
    }

    // Slow down politely (35% speed) instead of ramming workers.
    const activeSpeed = nearFront ? this.speed * 0.35 : this.speed;
    const step = Math.min(dist, activeSpeed * dt);
    const nx = dx / dist;
    const ny = dy / dist;
    this.x += nx * step;
    this.y += ny * step;
    this.vx = nx * activeSpeed;
    this.vy = ny * activeSpeed;
    this.facing = Math.atan2(ny, nx);
    this.wheelPhase += dt * activeSpeed * 0.14;
  }

  /**
   * Checks whether this blocker overlaps or parks directly inside a build zone's
   * active work perimeter, temporarily obstructing task execution.
   */
  isBlockingZone(zone) {
    if (!zone || zone.completed) return false;
    // Allow generous overlap check only with the physical body (fairness!).
    return zone.distanceToEdge(this.x, this.y) <= this.radius + 4;
  }

  /**
   * Smooth circle separation pushing an actor around the blocker without trapping.
   */
  resolveActorCollision(actor) {
    const minDist = this.radius + actor.radius + 3;
    let dx = actor.x - this.x;
    let dy = actor.y - this.y;
    let dist = Math.hypot(dx, dy);

    if (dist >= minDist) return false;

    if (dist < 0.001) {
      // Push perpendicular to blocker heading to clear cleanly.
      dx = -Math.sin(this.facing);
      dy = Math.cos(this.facing);
      dist = 1;
    }

    const push = minDist - dist;
    actor.x += (dx / dist) * push;
    actor.y += (dy / dist) * push;
    actor.x = Math.max(WORLD.padding, Math.min(WORLD.width - WORLD.padding, actor.x));
    actor.y = Math.max(WORLD.padding, Math.min(WORLD.height - WORLD.padding, actor.y));
    return true;
  }

  /**
   * Returns a smooth tangent/radial avoidance steering vector for AI pathing
   * so workers curve around moving forklifts and carts naturally.
   */
  getAvoidanceVector(x, y, actorRadius = 16) {
    const safeDist = this.radius + actorRadius + 30;
    const dx = x - this.x;
    const dy = y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= safeDist || dist < 0.001) return { x: 0, y: 0, active: false };

    const strength = (safeDist - dist) / safeDist;
    const rx = dx / dist;
    const ry = dy / dist;
    // Blend slight lateral sidestep to avoid oscillating head-on.
    const tx = -ry;
    const ty = rx;
    const side = rx * -Math.sin(this.facing) + ry * Math.cos(this.facing) >= 0 ? 1 : -1;
    return {
      x: (rx * 0.72 + tx * side * 0.55) * strength,
      y: (ry * 0.72 + ty * side * 0.55) * strength,
      active: true,
    };
  }
}
