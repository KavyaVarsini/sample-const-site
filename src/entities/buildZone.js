import { Entity } from './entity.js';
import { MATERIALS } from '../core/config.js';

/**
 * Blueprint construction zone that accepts material deliveries and turns them
 * into completed structure progress when worked on by the player or AI crew.
 */
export class BuildZone extends Entity {
  constructor({
    id,
    name,
    phase = 1,
    materialType,
    x,
    y,
    width,
    height,
    required = 3,
    buildTime = 6.5,
    visual = 'foundation',
  }) {
    super(x + width / 2, y + height / 2);
    this.zoneId = id;
    this.name = name;
    this.phase = phase;
    this.materialType = materialType;
    this.rectX = x;
    this.rectY = y;
    this.width = width;
    this.height = height;
    this.required = required;
    this.delivered = 0;
    this.reservedIncoming = new Map();
    this.buildTime = buildTime;
    this.progress = 0; // 0..1
    this.visual = visual;
    this.completed = false;
    this.flashTimer = 0;
    this.errorFlashTimer = 0;
    // Max simultaneous AI workers allocated to this zone (scales with footprint size).
    this.maxWorkers = width * height >= 28000 ? 3 : 2;
    this.radius = Math.max(width, height) * 0.45 + 26;
  }

  get meta() {
    return MATERIALS[this.materialType];
  }

  get isReadyToBuild() {
    return !this.completed && this.delivered > 0 && this.progress < this.maxBuildableProgress();
  }

  get needsMoreMaterial() {
    return !this.completed && this.delivered + this.reservedIncoming.size < this.required;
  }

  get wantsDropoff() {
    return !this.completed && this.delivered < this.required;
  }

  maxBuildableProgress() {
    if (this.required <= 0) return 1;
    return Math.min(1, this.delivered / this.required);
  }

  reserveDelivery(workerId) {
    if (!this.needsMoreMaterial) return false;
    this.reservedIncoming.set(workerId, true);
    return true;
  }

  releaseDelivery(workerId) {
    this.reservedIncoming.delete(workerId);
  }

  depositMaterial(materialType, workerId = null) {
    if (workerId !== null) {
      this.reservedIncoming.delete(workerId);
    }
    if (this.completed || materialType !== this.materialType) return false;
    if (this.delivered >= this.required) return false;
    this.delivered += 1;
    this.flashTimer = 0.3;
    return true;
  }

  applyWork(dt, power = 1) {
    if (this.completed) return false;
    const cap = this.maxBuildableProgress();
    if (this.progress >= cap - 0.0001) return false;

    const delta = (dt * power) / this.buildTime;
    this.progress = Math.min(cap, this.progress + delta);
    if (this.progress >= 0.9999 && this.delivered >= this.required) {
      this.progress = 1;
      this.completed = true;
      this.flashTimer = 0.6;
      return true;
    }
    return false;
  }

  distanceToEdge(px, py) {
    const cx = Math.max(this.rectX, Math.min(px, this.rectX + this.width));
    const cy = Math.max(this.rectY, Math.min(py, this.rectY + this.height));
    return Math.hypot(px - cx, py - cy);
  }

  closestStandPoint(fromX, fromY, margin = 20) {
    const cx = Math.max(this.rectX, Math.min(fromX, this.rectX + this.width));
    const cy = Math.max(this.rectY, Math.min(fromY, this.rectY + this.height));
    const dx = fromX - cx;
    const dy = fromY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      return { x: cx + (dx / dist) * margin, y: cy + (dy / dist) * margin };
    }
    // Inside zone: nudge to nearest outer border.
    const left = Math.abs(fromX - this.rectX);
    const right = Math.abs(this.rectX + this.width - fromX);
    const top = Math.abs(fromY - this.rectY);
    const bottom = Math.abs(this.rectY + this.height - fromY);
    const min = Math.min(left, right, top, bottom);
    if (min === left) return { x: this.rectX - margin, y: fromY };
    if (min === right) return { x: this.rectX + this.width + margin, y: fromY };
    if (min === top) return { x: fromX, y: this.rectY - margin };
    return { x: fromX, y: this.rectY + this.height + margin };
  }

  containsPoint(px, py, padding = 0) {
    return (
      px >= this.rectX - padding &&
      px <= this.rectX + this.width + padding &&
      py >= this.rectY - padding &&
      py <= this.rectY + this.height + padding
    );
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
    if (this.errorFlashTimer > 0) {
      this.errorFlashTimer = Math.max(0, this.errorFlashTimer - dt);
    }
  }
}
