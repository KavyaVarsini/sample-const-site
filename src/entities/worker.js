import { Entity } from './entity.js';
import { GAME, WORKER_ROLES, WORLD, MATERIALS, normalizeWorkerRole } from '../core/config.js';

/**
 * Reusable Worker entity supporting the player-controlled Foreman and autonomous
 * AI roles (Mason, Electrician, General Labourer) with selection, hover, status
 * descriptors, specialty bonuses, idle/work animations, and task selection logic.
 */
export class Worker extends Entity {
  constructor({ id, name, x, y, role = 'laborer', isPlayer = false }) {
    super(x, y);
    if (id !== undefined) this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.role = normalizeWorkerRole(isPlayer ? 'foreman' : role);
    this.radius = 16;
    this.carrying = null; // material id string or null
    this.facing = Math.PI * 0.5;

    // Animation state
    this.walkPhase = Math.random() * Math.PI * 2;
    this.idleTimerAnim = Math.random() * 6;
    this.idleLookAngle = 0;
    this.hammerTimer = 0;
    this.hammerSoundCooldown = 0;
    this.sparkTimer = 0;
    this.workingZone = null;

    // Visual role palette derived from reusable WORKER_ROLES config
    const meta = this.roleMeta;
    this.hatColor = meta.hatColor;
    this.vestColor = meta.vestColor;
    this.beltColor = meta.beltColor;
    this.accentColor = meta.accentColor;

    // Interactive selection & hover state
    this.selected = false;
    this.hovered = false;
    this.nearBlocker = false;
    this.fatigue = 0; // 0..100 (builds while working/carrying, recovers while idle)
    this.stuckTimer = 0;
    this.rerouteTimer = 0;
    this.rerouteSide = this.id % 2 === 0 ? 1 : -1;
    this._lastCheckX = x;
    this._lastCheckY = y;
    this.tasksCompleted = 0;
    this.deliveriesCompleted = 0;

    // AI FSM fields
    this.state = 'idle'; // 'idle' | 'toPallet' | 'toZone' | 'building'
    this.targetPallet = null;
    this.targetZone = null;
    this.priorityZoneId = null; // Optional direct dispatch target
    this.idleTimer = 0.25;
  }

  get roleMeta() {
    return WORKER_ROLES[this.role] || WORKER_ROLES.laborer;
  }

  get roleLabel() {
    return this.roleMeta.label;
  }

  get isTired() {
    return !this.isPlayer && this.fatigue >= 75;
  }

  get moveSpeed() {
    const base = this.isPlayer ? GAME.playerSpeed : GAME.workerSpeed * this.roleMeta.speedMult;
    const carryMult = this.carrying
      ? this.isPlayer
        ? GAME.playerCarrySpeedMult
        : GAME.workerCarrySpeedMult
      : 1;
    const fatigueMult = this.isTired ? 0.78 : 1;
    return base * carryMult * fatigueMult;
  }

  get buildPower() {
    const fatigueMult = this.isTired ? 0.78 : 1;
    return this.getEffectiveBuildPower(this.workingZone?.materialType || null) * fatigueMult;
  }

  getEffectiveBuildPower(materialType) {
    const base = this.roleMeta.buildPower;
    if (materialType && this.hasSpecialtyFor(materialType)) {
      return base * this.roleMeta.specialtyBonus;
    }
    return base;
  }

  hasSpecialtyFor(materialType) {
    if (this.isPlayer || this.role === 'foreman') return false;
    return this.roleMeta.preferredMaterials.includes(materialType);
  }

  get isMoving() {
    return Math.hypot(this.vx, this.vy) > 6;
  }

  get isHammering() {
    return this.workingZone !== null && !this.carrying;
  }

  get animState() {
    if (this.isHammering) return 'working';
    if (this.carrying && this.isMoving) return 'carrying';
    if (this.isMoving) return 'walking';
    return 'idle';
  }

  /**
   * Hit-test helper for interactive canvas hover & click selection.
   */
  containsPoint(px, py, pad = 10) {
    return Math.hypot(px - this.x, py - this.y) <= this.radius + pad;
  }

  /**
   * Reusable status descriptor used by both canvas badges and the HUD inspector.
   */
  getStatusInfo() {
    if (this.isPlayer) {
      if (this.isHammering && this.workingZone) {
        return {
          code: 'working',
          label: 'BUILDING',
          color: '#22c55e',
          taskText: `Building ${this.workingZone.name}`,
        };
      }
      if (this.carrying && MATERIALS[this.carrying]) {
        return {
          code: 'carrying',
          label: 'CARRYING',
          color: '#f59e0b',
          taskText: `Carrying ${MATERIALS[this.carrying].label}`,
        };
      }
      return {
        code: this.isMoving ? 'moving' : 'ready',
        label: this.isMoving ? 'MOVING' : 'READY',
        color: '#3b82f6',
        taskText: 'Lead crew or haul materials',
      };
    }

    if (this.isHammering && this.workingZone) {
      const boost = this.hasSpecialtyFor(this.workingZone.materialType) ? ' ★' : '';
      return {
        code: 'working',
        label: 'BUILDING',
        color: '#22c55e',
        taskText: `Working on ${this.workingZone.name}${boost}`,
      };
    }

    if (this.state === 'toZone' && this.targetZone) {
      const mat = this.carrying ? MATERIALS[this.carrying]?.label : 'material';
      return {
        code: 'hauling',
        label: 'HAULING',
        color: '#f59e0b',
        taskText: `${mat} → ${this.targetZone.name}`,
      };
    }

    if (this.state === 'toPallet' && this.targetPallet) {
      const mat = MATERIALS[this.targetPallet.type]?.label || 'material';
      return {
        code: 'fetching',
        label: 'FETCHING',
        color: '#38bdf8',
        taskText: `Picking up ${mat}`,
      };
    }

    if (this.state === 'building' && this.targetZone) {
      return {
        code: 'heading',
        label: 'EN ROUTE',
        color: '#4ade80',
        taskText: `Heading to ${this.targetZone.name}`,
      };
    }

    return {
      code: 'idle',
      label: 'IDLE',
      color: '#94a3b8',
      taskText: 'Standing by for tasks',
    };
  }

  getInfoSnapshot() {
    const status = this.getStatusInfo();
    return {
      id: this.id,
      name: this.name,
      role: this.role,
      roleLabel: this.roleLabel,
      shortLabel: this.roleMeta.shortLabel,
      accentColor: this.accentColor,
      hatColor: this.hatColor,
      vestColor: this.vestColor,
      isPlayer: this.isPlayer,
      animState: this.animState,
      carrying: this.carrying,
      statusCode: status.code,
      statusLabel: status.label,
      statusColor: status.color,
      taskText: status.taskText,
      isPinned: Boolean(this.priorityZoneId),
      priorityZoneId: this.priorityZoneId,
      specialtyLabel: this.roleMeta.specialtyLabel,
      speedLabel: `${Math.round(this.moveSpeed)} u/s`,
      fatigue: Math.round(this.fatigue),
      isTired: this.isTired,
      tasksCompleted: this.tasksCompleted,
      deliveriesCompleted: this.deliveriesCompleted,
    };
  }

  /**
   * Releases a player-pinned zone assignment so this worker resumes smart auto-tasks.
   */
  clearManualAssignment() {
    if (!this.priorityZoneId) return false;
    this.priorityZoneId = null;
    this.releaseReservations();
    this.state = 'idle';
    this.idleTimer = 0.08;
    return true;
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

  /**
   * Direct player dispatch helper: reassigns an AI worker to prioritize a build zone.
   */
  assignDirectZone(zone, pallets) {
    if (this.isPlayer || !zone || zone.completed) return false;
    this.releaseReservations();
    this.priorityZoneId = zone.zoneId;

    // If already carrying a material this zone still needs, go straight there.
    if (this.carrying && zone.wantsSpecificDropoff(this.carrying)) {
      zone.reserveDelivery(this.id, this.carrying);
      this.targetZone = zone;
      this.state = 'toZone';
      return true;
    }

    // If carrying something else, return it to its home pallet first so nothing is lost.
    if (this.carrying) {
      const home = pallets.find((p) => p.type === this.carrying);
      if (home) home.restock(1);
      this.carrying = null;
    }

    if (zone.isReadyToBuild) {
      this.targetZone = zone;
      this.state = 'building';
      return true;
    }

    const nextType = zone.getNextUnreservedMaterial(pallets);
    if (nextType) {
      const pallet = pallets.find((p) => p.type === nextType && p.canReserve());
      if (pallet) {
        pallet.reserve(this.id);
        zone.reserveDelivery(this.id, nextType);
        this.targetPallet = pallet;
        this.targetZone = zone;
        this.state = 'toPallet';
        return true;
      }
    }

    this.state = 'idle';
    this.idleTimer = 0.2;
    return false;
  }

  /**
   * Reusable autonomous task selector that prioritizes direct assignments,
   * then required-role matches, then role specialties, build phase order, and proximity.
   */
  selectNextTask(zones, pallets) {
    const scoreZone = (zone) => {
      const priorityBonus = zone.zoneId === this.priorityZoneId ? -1000 : 0;
      const taskPriBonus = zone.priority === 'high' ? -420 : 0;
      const roleReqBonus =
        zone.requiredRole && zone.requiredRole === this.role ? -520 : 0;
      const specialtyBonus = this.hasSpecialtyFor(zone.materialType) ? -280 : 0;
      const phaseScore = zone.phase * 140;
      return priorityBonus + taskPriBonus + roleReqBonus + specialtyBonus + phaseScore + zone.distanceTo(this) * 0.25;
    };

    // 1. Prefer unlocked ready-to-build zones that this worker is eligible to execute!
    const readyZone = zones
      .filter((z) => !z.isLocked && z.isReadyToBuild && (!z.requiredRole || z.requiredRole === this.role || z.zoneId === this.priorityZoneId))
      .sort((a, b) => scoreZone(a) - scoreZone(b))[0];

    if (readyZone) {
      this.targetZone = readyZone;
      this.state = 'building';
      return true;
    }

    // 2. Otherwise haul needed materials from a stocked pallet (skipping locked zones).
    const candidateZones = zones
      .filter((z) => !z.isLocked && z.needsMoreMaterial)
      .sort((a, b) => scoreZone(a) - scoreZone(b));

    for (const zone of candidateZones) {
      const nextType = zone.getNextUnreservedMaterial(pallets);
      if (!nextType) continue;
      const pallet = pallets.find((p) => p.type === nextType && p.canReserve());
      if (pallet) {
        pallet.reserve(this.id);
        zone.reserveDelivery(this.id, nextType);
        this.targetPallet = pallet;
        this.targetZone = zone;
        this.state = 'toPallet';
        return true;
      }
    }

    // 3. If nothing else is open, help pair up on a multi-worker ready zone without a strict role lock.
    const helpZone = zones
      .filter((z) => !z.isLocked && z.isReadyToBuild && !z.requiredRole)
      .sort((a, b) => scoreZone(a) - scoreZone(b))[0];
    if (helpZone) {
      this.targetZone = helpZone;
      this.state = 'building';
      return true;
    }

    this.priorityZoneId = null;
    this.idleTimer = 0.45;
    return false;
  }

  clampToWorld() {
    const pad = WORLD.padding;
    this.x = Math.max(pad, Math.min(WORLD.width - pad, this.x));
    this.y = Math.max(pad, Math.min(WORLD.height - pad, this.y));
  }

  moveToward(tx, ty, dt, stopDistance = 4, blockers = null) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= stopDistance) {
      this.vx = 0;
      this.vy = 0;
      return true;
    }
    let dirX = dx / dist;
    let dirY = dy / dist;

    // Blend smooth obstacle avoidance around moving forklifts, carts, and equipment.
    if (Array.isArray(blockers) && blockers.length > 0) {
      let ax = 0;
      let ay = 0;
      for (const b of blockers) {
        const av = b.getAvoidanceVector(this.x, this.y, this.radius);
        if (av.active) {
          ax += av.x;
          ay += av.y;
        }
      }
      if (ax !== 0 || ay !== 0) {
        dirX += ax * 1.15;
        dirY += ay * 1.15;
        const len = Math.hypot(dirX, dirY);
        if (len > 0.001) {
          dirX /= len;
          dirY /= len;
        }
      }
    }

    // Blocked-path recovery: if stuck on a solid corner, apply a brief perpendicular detour nudge.
    if (this.rerouteTimer > 0) {
      this.rerouteTimer = Math.max(0, this.rerouteTimer - dt);
      const px = -dirY * this.rerouteSide;
      const py = dirX * this.rerouteSide;
      dirX = dirX * 0.35 + px * 0.9;
      dirY = dirY * 0.35 + py * 0.9;
      const len = Math.hypot(dirX, dirY);
      if (len > 0.001) {
        dirX /= len;
        dirY /= len;
      }
    }

    const speed = this.moveSpeed;
    const step = Math.min(dist, speed * dt);
    this.x += dirX * step;
    this.y += dirY * step;
    this.vx = dirX * speed;
    this.vy = dirY * speed;
    this.facing = Math.atan2(dirY, dirX);
    this.walkPhase += dt * (this.isPlayer ? 13 : 10 * this.roleMeta.speedMult);
    this.clampToWorld();

    this.stuckTimer += dt;
    if (this.stuckTimer >= 0.55) {
      const moved = Math.hypot(this.x - this._lastCheckX, this.y - this._lastCheckY);
      if (moved < 9 && dist > stopDistance + 12) {
        this.rerouteTimer = 0.5;
        this.rerouteSide *= -1;
      }
      this._lastCheckX = this.x;
      this._lastCheckY = this.y;
      this.stuckTimer = 0;
    }

    return dist - step <= stopDistance;
  }

  updateAnimation(dt) {
    if (this.hammerSoundCooldown > 0) {
      this.hammerSoundCooldown -= dt;
    }
    if (!this.isPlayer) {
      if (this.isHammering) {
        this.fatigue = Math.min(100, this.fatigue + dt * 5.2);
      } else if (this.carrying) {
        this.fatigue = Math.min(100, this.fatigue + dt * 2.4);
      } else if (!this.isMoving) {
        this.fatigue = Math.max(0, this.fatigue - dt * 14);
      } else {
        this.fatigue = Math.max(0, this.fatigue - dt * 1.5);
      }
    }
    if (this.isHammering) {
      this.hammerTimer += dt * (this.role === 'electrician' ? 14 : 11);
      this.sparkTimer += dt;
      this.idleLookAngle = 0;
    } else if (this.isMoving) {
      this.hammerTimer = 0;
      this.sparkTimer = 0;
      this.idleLookAngle = 0;
    } else {
      // Idle breathing & subtle head glance left/right
      this.idleTimerAnim += dt;
      this.walkPhase += dt * 1.4;
      this.idleLookAngle = Math.sin(this.idleTimerAnim * 1.15) * 0.24;
      this.hammerTimer = 0;
      this.sparkTimer = 0;
    }
  }
}
