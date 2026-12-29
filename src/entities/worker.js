import { Entity } from './entity.js';
import { GAME, PALETTE, WORLD } from '../core/config.js';

/**
 * Worker entity representing either the player-controlled Foreman or an autonomous
 * AI construction worker with a simple haul/build finite state machine.
 */
export class Worker extends Entity {
  constructor({ id, name, x, y, role = 'worker', isPlayer = false }) {
    super(x, y);
    if (id !== undefined) this.id = id;
    this.name = name;
    this.role = role; // 'foreman' | 'worker' | 'mason'
    this.isPlayer = isPlayer;
    this.radius = 15;
    this.carrying = null; // material id string or null
    this.facing = Math.PI * 0.5;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.hammerTimer = 0;
    this.hammerSoundCooldown = 0;
    this.workingZone = null;

    // Visual styling by role
    if (this.isPlayer || role === 'foreman') {
      this.hatColor = PALETTE.playerHat;
      this.vestColor = PALETTE.playerVest;
    } else if (role === 'mason') {
      this.hatColor = PALETTE.masonHat;
      this.vestColor = PALETTE.masonVest;
    } else {
      this.hatColor = PALETTE.workerHat;
      this.vestColor = PALETTE.workerVest;
    }

    // AI FSM fields
    this.state = 'idle'; // 'idle' | 'toPallet' | 'toZone' | 'building'
    this.targetPallet = null;
    this.targetZone = null;
    this.idleTimer = 0.25;
  }

  get moveSpeed() {
    const base = this.isPlayer ? GAME.playerSpeed : GAME.workerSpeed;
    const mult = this.carrying
      ? this.isPlayer
        ? GAME.playerCarrySpeedMult
        : GAME.workerCarrySpeedMult
      : 1;
    return base * mult;
  }

  get buildPower() {
    return this.isPlayer ? GAME.playerBuildPower : GAME.workerBuildPower;
  }

  get isMoving() {
    return Math.hypot(this.vx, this.vy) > 6;
  }

  get isHammering() {
    return this.workingZone !== null && !this.carrying;
  }

  releaseReservations() {
    if (this.targetPallet) {
      this.targetPallet.release(this.id);
      this.targetPallet = null;
    }
    if (this.targetZone) {
      this.targetZone.releaseDelivery(this.id);
      this.targetZone = null;
    }
  }

  clampToWorld() {
    const pad = WORLD.padding;
    this.x = Math.max(pad, Math.min(WORLD.width - pad, this.x));
    this.y = Math.max(pad, Math.min(WORLD.height - pad, this.y));
  }

  moveToward(tx, ty, dt, stopDistance = 4) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= stopDistance) {
      this.vx = 0;
      this.vy = 0;
      return true;
    }
    const speed = this.moveSpeed;
    const step = Math.min(dist, speed * dt);
    const nx = dx / dist;
    const ny = dy / dist;
    this.x += nx * step;
    this.y += ny * step;
    this.vx = nx * speed;
    this.vy = ny * speed;
    this.facing = Math.atan2(ny, nx);
    this.walkPhase += dt * (this.isPlayer ? 13 : 10);
    this.clampToWorld();
    return dist - step <= stopDistance;
  }

  updateAnimation(dt) {
    if (this.hammerSoundCooldown > 0) {
      this.hammerSoundCooldown -= dt;
    }
    if (this.isHammering) {
      this.hammerTimer += dt * 11;
    } else if (this.isMoving) {
      this.hammerTimer = 0;
    } else {
      this.walkPhase += dt * 1.4;
      this.hammerTimer = 0;
    }
  }
}
