import { Entity } from './entity.js';
import { MATERIALS, WORKER_ROLES } from '../core/config.js';

/**
 * Blueprint construction task zone that enforces material, minimum worker count,
 * and specialist role requirements before allowing progress to advance.
 */
export class BuildZone extends Entity {
  constructor({
    id,
    name,
    phase = 1,
    materialType,
    requiredRole = null,
    requiredWorkers = 1,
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
    this.requiredRole = requiredRole; // 'mason' | 'electrician' | 'laborer' | null
    this.requiredWorkers = Math.max(1, requiredWorkers);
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
    this.blockNoticeCooldown = 0;
    this.lastActive = false;
    this.lastBlockReason = '';

    // Max simultaneous AI workers allocated to this zone (never below requiredWorkers).
    const baseCap = width * height >= 28000 ? 3 : 2;
    this.maxWorkers = Math.max(baseCap, this.requiredWorkers);
    this.radius = Math.max(width, height) * 0.45 + 26;
  }

  get meta() {
    return MATERIALS[this.materialType];
  }

  get requiredRoleMeta() {
    return this.requiredRole ? WORKER_ROLES[this.requiredRole] || null : null;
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

  /**
   * Evaluates whether task execution is currently allowed given the actors
   * present/assigned at this zone. Incomplete assignments strictly block progress.
   */
  evaluateReadiness(activeActors = []) {
    if (this.completed) {
      return {
        canExecute: false,
        state: 'complete',
        code: 'complete',
        reason: 'COMPLETE',
        color: '#22c55e',
        hasMaterials: true,
        hasRequiredRole: true,
        hasMinWorkers: true,
        presentCount: activeActors.length,
      };
    }

    const hasMaterials = this.delivered > 0 && this.progress < this.maxBuildableProgress() - 0.0001;
    const hasRequiredRole =
      !this.requiredRole || activeActors.some((actor) => actor.role === this.requiredRole);
    const hasMinWorkers = activeActors.length >= this.requiredWorkers;

    if (!hasMaterials) {
      return {
        canExecute: false,
        state: 'blocked',
        code: 'needsMaterial',
        reason: `NEED ${this.meta.short}`,
        color: '#f97316',
        hasMaterials: false,
        hasRequiredRole,
        hasMinWorkers,
        presentCount: activeActors.length,
      };
    }

    if (!hasRequiredRole) {
      const roleShort = this.requiredRoleMeta?.shortLabel || this.requiredRole.toUpperCase();
      return {
        canExecute: false,
        state: 'blocked',
        code: 'needsRole',
        reason: `NEED ${roleShort}`,
        color: '#ef4444',
        hasMaterials: true,
        hasRequiredRole: false,
        hasMinWorkers,
        presentCount: activeActors.length,
      };
    }

    if (!hasMinWorkers) {
      return {
        canExecute: false,
        state: 'blocked',
        code: 'needsWorkers',
        reason: `NEED ${this.requiredWorkers} CREW`,
        color: '#f59e0b',
        hasMaterials: true,
        hasRequiredRole: true,
        hasMinWorkers: false,
        presentCount: activeActors.length,
      };
    }

    return {
      canExecute: true,
      state: 'active',
      code: 'active',
      reason: 'BUILDING',
      color: '#22c55e',
      hasMaterials: true,
      hasRequiredRole: true,
      hasMinWorkers: true,
      presentCount: activeActors.length,
    };
  }

  getTaskSnapshot(activeActors = []) {
    const status = this.evaluateReadiness(activeActors);
    return {
      id: this.zoneId,
      name: this.name,
      phase: this.phase,
      materialType: this.materialType,
      materialShort: this.meta.short,
      delivered: this.delivered,
      required: this.required,
      requiredRole: this.requiredRole,
      requiredRoleShort: this.requiredRoleMeta?.shortLabel || null,
      requiredRoleLabel: this.requiredRoleMeta?.label || null,
      requiredWorkers: this.requiredWorkers,
      activeWorkers: activeActors.length,
      maxWorkers: this.maxWorkers,
      progress: this.progress,
      completed: this.completed,
      statusState: status.state,
      statusCode: status.code,
      statusReason: status.reason,
      statusColor: status.color,
      hasMaterials: status.hasMaterials,
      hasRequiredRole: status.hasRequiredRole,
      hasMinWorkers: status.hasMinWorkers,
    };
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

  applyWork(dt, power = 1, activeActors = null) {
    if (this.completed) return false;
    const cap = this.maxBuildableProgress();
    if (this.progress >= cap - 0.0001) return false;

    // Optional strict execution gate when caller supplies activeActors.
    if (Array.isArray(activeActors)) {
      const check = this.evaluateReadiness(activeActors);
      if (!check.canExecute) {
        this.lastActive = false;
        this.lastBlockReason = check.reason;
        return false;
      }
    }

    this.lastActive = true;
    this.lastBlockReason = '';
    const delta = (dt * power) / this.buildTime;
    this.progress = Math.min(cap, this.progress + delta);
    if (this.progress >= 0.9999 && this.delivered >= this.required) {
      this.progress = 1;
      this.completed = true;
      this.lastActive = false;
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
    if (this.blockNoticeCooldown > 0) {
      this.blockNoticeCooldown = Math.max(0, this.blockNoticeCooldown - dt);
    }
  }
}
