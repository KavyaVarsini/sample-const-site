import { Entity } from './entity.js';
import { MATERIALS, WORKER_ROLES, normalizeMaterialType } from '../core/config.js';

/**
 * Blueprint construction task zone supporting single- or multi-material
 * requirements (cement, bricks, steel, electrical supplies, timber),
 * minimum worker count, and specialist role gating.
 */
export class BuildZone extends Entity {
  constructor({
    id,
    name,
    phase = 1,
    dependsOn = [],
    materialType = 'concrete',
    materials = null,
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
    this.dependsOn = Array.isArray(dependsOn) ? dependsOn : [];
    this.isLocked = false;
    this.lockedByNames = [];
    this.requiredRole = requiredRole; // 'mason' | 'electrician' | 'laborer' | null
    this.requiredWorkers = Math.max(1, requiredWorkers);
    this.rectX = x;
    this.rectY = y;
    this.width = width;
    this.height = height;

    // Build normalized per-material requirement map
    this.requirements = {};
    if (materials && typeof materials === 'object') {
      for (const [rawType, qty] of Object.entries(materials)) {
        const type = normalizeMaterialType(rawType);
        const amount = Math.max(0, Number(qty) || 0);
        if (amount > 0) {
          this.requirements[type] = (this.requirements[type] || 0) + amount;
        }
      }
    } else {
      const type = normalizeMaterialType(materialType);
      this.requirements[type] = Math.max(1, required);
    }

    this.materialTypes = Object.keys(this.requirements);
    this.deliveredByType = {};
    this.reservedByType = {}; // workerId -> materialType
    for (const type of this.materialTypes) {
      this.deliveredByType[type] = 0;
    }

    this.buildTime = buildTime;
    this.progress = 0; // 0..1
    this.visual = visual;
    this.completed = false;
    this.priority = 'normal'; // 'normal' | 'high'
    this.flashTimer = 0;
    this.errorFlashTimer = 0;
    this.blockNoticeCooldown = 0;
    this.lastActive = false;
    this.lastBlockReason = '';
    this.obstructedBy = null; // SiteBlocker instance when physically obstructing work zone

    const baseCap = width * height >= 28000 ? 3 : 2;
    this.maxWorkers = Math.max(baseCap, this.requiredWorkers);
    this.radius = Math.max(width, height) * 0.45 + 26;
  }

  get required() {
    return this.materialTypes.reduce((sum, t) => sum + this.requirements[t], 0);
  }

  get delivered() {
    return this.materialTypes.reduce((sum, t) => sum + (this.deliveredByType[t] || 0), 0);
  }

  // Backwards-compatible setter used by unit tests/scripts for single-material zones.
  set delivered(value) {
    let remaining = Math.max(0, Math.min(this.required, value));
    for (const t of this.materialTypes) {
      const take = Math.min(this.requirements[t], remaining);
      this.deliveredByType[t] = take;
      remaining -= take;
    }
  }

  get materialType() {
    const needed = this.materialTypes.find((t) => (this.deliveredByType[t] || 0) < this.requirements[t]);
    return needed || this.materialTypes[0] || 'concrete';
  }

  get meta() {
    return MATERIALS[this.materialType];
  }

  get requiredRoleMeta() {
    return this.requiredRole ? WORKER_ROLES[this.requiredRole] || null : null;
  }

  reservedCountForType(type) {
    let count = 0;
    for (const t of Object.values(this.reservedByType)) {
      if (t === type) count += 1;
    }
    return count;
  }

  getMissingMaterials() {
    const missing = [];
    for (const type of this.materialTypes) {
      const remaining = this.requirements[type] - (this.deliveredByType[type] || 0);
      if (remaining > 0) {
        missing.push({
          type,
          short: MATERIALS[type].short,
          label: MATERIALS[type].label,
          delivered: this.deliveredByType[type] || 0,
          required: this.requirements[type],
          remaining,
          reserved: this.reservedCountForType(type),
        });
      }
    }
    return missing;
  }

  getMaterialBreakdown() {
    return this.materialTypes.map((type) => ({
      type,
      short: MATERIALS[type].short,
      label: MATERIALS[type].label,
      accent: MATERIALS[type].accent,
      delivered: this.deliveredByType[type] || 0,
      required: this.requirements[type],
      remaining: Math.max(0, this.requirements[type] - (this.deliveredByType[type] || 0)),
      complete: (this.deliveredByType[type] || 0) >= this.requirements[type],
    }));
  }

  needsMaterialType(type) {
    if (this.completed || !(type in this.requirements)) return false;
    return (this.deliveredByType[type] || 0) < this.requirements[type];
  }

  wantsSpecificDropoff(type) {
    return this.needsMaterialType(type);
  }

  get isReadyToBuild() {
    return !this.completed && this.delivered > 0 && this.progress < this.maxBuildableProgress();
  }

  get needsMoreMaterial() {
    if (this.completed) return false;
    return this.materialTypes.some(
      (t) => (this.deliveredByType[t] || 0) + this.reservedCountForType(t) < this.requirements[t]
    );
  }

  get wantsDropoff() {
    return !this.completed && this.delivered < this.required;
  }

  getNextUnreservedMaterial(pallets = null) {
    for (const type of this.materialTypes) {
      const unreserved =
        this.requirements[type] -
        (this.deliveredByType[type] || 0) -
        this.reservedCountForType(type);
      if (unreserved <= 0) continue;
      if (!pallets) return type;
      const hasStock = pallets.some((p) => p.type === type && p.canReserve());
      if (hasStock) return type;
    }
    return null;
  }

  maxBuildableProgress() {
    if (this.required <= 0) return 1;
    return Math.min(1, this.delivered / this.required);
  }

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

    if (this.isLocked) {
      return {
        canExecute: false,
        state: 'locked',
        code: 'locked',
        reason: 'LOCKED',
        color: '#64748b',
        hasMaterials: false,
        hasRequiredRole: false,
        hasMinWorkers: false,
        presentCount: activeActors.length,
        locked: true,
        lockedByNames: this.lockedByNames,
      };
    }

    if (this.obstructedBy) {
      return {
        canExecute: false,
        state: 'blocked',
        code: 'obstructed',
        reason: `BLOCKED: ${this.obstructedBy.shortLabel}`,
        color: '#ef4444',
        hasMaterials: this.delivered > 0 && this.progress < this.maxBuildableProgress() - 0.0001,
        hasRequiredRole: !this.requiredRole || activeActors.some((actor) => actor.role === this.requiredRole),
        hasMinWorkers: activeActors.length >= this.requiredWorkers,
        presentCount: activeActors.length,
        obstructed: true,
      };
    }

    const hasMaterials = this.delivered > 0 && this.progress < this.maxBuildableProgress() - 0.0001;
    const hasRequiredRole =
      !this.requiredRole || activeActors.some((actor) => actor.role === this.requiredRole);
    const hasMinWorkers = activeActors.length >= this.requiredWorkers;

    if (!hasMaterials) {
      const nextMat = this.materialTypes.find(
        (t) => (this.deliveredByType[t] || 0) < this.requirements[t]
      );
      const short = nextMat ? MATERIALS[nextMat].short : this.meta.short;
      return {
        canExecute: false,
        state: 'blocked',
        code: 'needsMaterial',
        reason: `NEED ${short}`,
        missingMaterial: nextMat || this.materialType,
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
      materials: this.getMaterialBreakdown(),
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
      priority: this.priority,
      isLocked: this.isLocked,
      lockedByNames: this.lockedByNames,
      statusState: status.state,
      statusCode: status.code,
      statusReason: status.reason,
      statusColor: status.color,
      hasMaterials: status.hasMaterials,
      hasRequiredRole: status.hasRequiredRole,
      hasMinWorkers: status.hasMinWorkers,
    };
  }

  reserveDelivery(workerId, materialType = null) {
    const type = materialType || this.getNextUnreservedMaterial();
    if (!type || !(type in this.requirements)) return false;
    if ((this.deliveredByType[type] || 0) + this.reservedCountForType(type) >= this.requirements[type]) {
      return false;
    }
    this.reservedByType[workerId] = type;
    return type;
  }

  releaseDelivery(workerId) {
    delete this.reservedByType[workerId];
  }

  depositMaterial(materialType, workerId = null) {
    const type = normalizeMaterialType(materialType);
    if (workerId !== null) {
      delete this.reservedByType[workerId];
    }
    if (this.completed || !(type in this.requirements)) return false;
    if ((this.deliveredByType[type] || 0) >= this.requirements[type]) return false;
    this.deliveredByType[type] = (this.deliveredByType[type] || 0) + 1;
    this.flashTimer = 0.3;
    return true;
  }

  applyWork(dt, power = 1, activeActors = null) {
    if (this.completed) return false;
    const cap = this.maxBuildableProgress();
    if (this.progress >= cap - 0.0001) return false;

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
