import { GAME, MATERIALS, MATERIAL_LIST, HIRE_ROLE_ORDER, WORKER_ROLES, normalizeMaterialType } from '../core/config.js';
import { resetEntityIds } from '../entities/entity.js';
import { MaterialPallet } from '../entities/material.js';
import { BuildZone } from '../entities/buildZone.js';
import { Worker } from '../entities/worker.js';
import { SiteBlocker } from '../entities/blocker.js';
import {
  buildSiteObstacles,
  resolveWorldCollisions,
  findBlockerOnSegment,
  findSolidAtPoint,
} from './collisionSystem.js';
import { Particle, FloatingText } from '../entities/particle.js';
import { getSiteConfig, SITES } from './siteLayout.js';
import { ProgressStore } from '../core/progressStore.js';
import { calculateLevelScore } from '../core/scoring.js';

const WORKER_NAMES = ['Sam', 'Maya', 'Leo', 'Tariq', 'Nora', 'Ben', 'Jules', 'Owen', 'Kira'];

/**
 * Authoritative simulation state for the construction site game.
 */
export class GameState {
  constructor(eventBus, progressStore = new ProgressStore()) {
    this.events = eventBus;
    this.progressStore = progressStore;
    this.events.on('sfx:invalid', () => {
      if (this.mode === 'playing') this.invalidActionCount += 1;
    });
    this.siteIndex = 0;
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'complete'
    this.loadSite(0, 'title', true);
  }

  loadSite(index = 0, mode = 'playing', force = false) {
    const candidate = getSiteConfig(index);
    if (!force && !candidate.isBonus && !this.progressStore.isLevelUnlocked(index)) {
      this.events.emit('sfx:invalid');
      this.events.emit('hud:toast', `Complete Level ${this.progressStore.unlockedLevel + 1} to unlock this site`);
      return false;
    }
    resetEntityIds();
    this.siteIndex = index;
    this.site = getSiteConfig(index);
    this.mode = mode;

    this.elapsed = 0;
    this.timeLimit = typeof this.site.timeLimit === 'number' ? this.site.timeLimit : null;
    this.timeRemaining = this.timeLimit;
    this.worldTime = 0;
    this.cash = this.site.startingCash;
    this.hireCount = 0;
    this.specialtyBonusCount = 0;
    this.invalidActionCount = 0;
    this.wastedUnits = 0;
    this.lastScore = null;
    this.restockTimer = GAME.autoRestockInterval;
    this.truckTimer = 0;
    this.truckActive = false;

    this.pallets = this.site.pallets.map((p) => new MaterialPallet(p));
    this.zones = this.site.zones.map((z) => new BuildZone(z));
    this.updateZoneDependencies(false);
    this.blockers = (this.site.blockers || []).map((b) => new SiteBlocker(b));
    this.obstacles = buildSiteObstacles(this.site);
    this.lastCollisionStats = { blockerHits: 0, structureHits: 0, palletHits: 0, crowdHits: 0 };
    this.particles = [];
    this.floatingTexts = [];
    this.craneAngle = -0.35;
    this.selectedWorkerId = null;
    this.dragWorkerId = null;
    this.dragPoint = null;
    this.hoveredZoneId = null;
    this.hoverValidation = null;

    this.player = new Worker({
      name: 'Foreman',
      role: 'foreman',
      isPlayer: true,
      x: this.site.playerStart.x,
      y: this.site.playerStart.y,
    });

    this.workers = [];
    const presetRoles = this.site.initialRoles || ['mason', 'electrician', 'laborer'];
    for (let i = 0; i < this.site.initialWorkers; i += 1) {
      const role = presetRoles[i % presetRoles.length];
      this._spawnAIWorker(i, role);
    }

    this.events.emit('state:loaded', this.getSnapshot());
    return true;
  }

  _spawnAIWorker(seedIndex = this.workers.length, explicitRole = null) {
    const name = WORKER_NAMES[seedIndex % WORKER_NAMES.length];
    const role = explicitRole || HIRE_ROLE_ORDER[this.hireCount % HIRE_ROLE_ORDER.length];
    const worker = new Worker({
      name,
      role,
      x: 315 + (seedIndex % 3) * 44,
      y: 285 + Math.floor(seedIndex / 3) * 62 + (seedIndex % 2) * 58,
    });
    this.workers.push(worker);
    return worker;
  }

  get allCrew() {
    return [this.player, ...this.workers];
  }

  get nextHireRole() {
    const roleId = HIRE_ROLE_ORDER[this.hireCount % HIRE_ROLE_ORDER.length];
    return WORKER_ROLES[roleId];
  }

  getSelectedWorker() {
    if (this.selectedWorkerId === null) return null;
    return this.allCrew.find((w) => w.id === this.selectedWorkerId) || null;
  }

  selectWorker(workerId) {
    const prev = this.selectedWorkerId;
    const found = this.allCrew.find((w) => w.id === workerId) || null;
    this.selectedWorkerId = found ? found.id : null;
    for (const w of this.allCrew) {
      w.selected = w.id === this.selectedWorkerId;
    }
    if (found && found.id !== prev) {
      this.events.emit('sfx:pickup');
    }
    this.events.emit('state:changed', this.getSnapshot());
    return found;
  }

  clearSelection() {
    this.dragWorkerId = null;
    this.dragPoint = null;
    this.hoveredZoneId = null;
    this.hoverValidation = null;
    if (this.selectedWorkerId === null) return;
    this.selectedWorkerId = null;
    for (const w of this.allCrew) w.selected = false;
    this.events.emit('state:changed', this.getSnapshot());
  }

  getDraggingWorker() {
    if (this.dragWorkerId === null) return null;
    return this.workers.find((w) => w.id === this.dragWorkerId) || null;
  }

  getWorkersAssignedToZone(zone) {
    if (!zone) return [];
    return this.workers.filter(
      (w) =>
        (w.targetZone && w.targetZone.zoneId === zone.zoneId) ||
        w.priorityZoneId === zone.zoneId
    );
  }

  /**
   * Returns actors currently present and ready to work on a zone (for strict gating).
   */
  getActiveActorsAtZone(zone) {
    if (!zone) return [];
    const actors = [];
    if (!this.player.carrying && zone.distanceToEdge(this.player.x, this.player.y) <= 44) {
      actors.push(this.player);
    }
    for (const w of this.workers) {
      if (
        !w.carrying &&
        w.state === 'building' &&
        w.targetZone &&
        w.targetZone.zoneId === zone.zoneId &&
        zone.distanceToEdge(w.x, w.y) <= 48
      ) {
        actors.push(w);
      }
    }
    return actors;
  }

  getTaskSnapshots() {
    return this.zones.map((zone) => zone.getTaskSnapshot(this.getActiveActorsAtZone(zone)));
  }

  /**
   * Validates assigning or reassigning a worker to a construction zone.
   */
  validateWorkerAssignment(worker, zone) {
    if (!worker || !zone) {
      return { valid: false, code: 'invalid', label: 'INVALID TARGET', color: '#ef4444' };
    }
    if (worker.isPlayer) {
      return { valid: false, code: 'player', label: 'PLAYER CONTROLLED', color: '#60a5fa' };
    }
    if (zone.completed) {
      return { valid: false, code: 'completed', label: 'COMPLETE ✓', color: '#64748b' };
    }
    if (zone.isLocked) {
      const req = zone.lockedByNames[0] || 'PREV TASK';
      return { valid: false, code: 'locked', label: `LOCKED (${req.toUpperCase()})`, color: '#64748b' };
    }

    const currentZone = worker.targetZone;
    const isAlreadyHere =
      (currentZone && currentZone.zoneId === zone.zoneId) ||
      worker.priorityZoneId === zone.zoneId;
    if (isAlreadyHere) {
      return { valid: false, code: 'alreadyAssigned', label: 'ALREADY ASSIGNED', color: '#94a3b8' };
    }

    const assignedCrew = this.getWorkersAssignedToZone(zone).filter((w) => w.id !== worker.id);
    if (assignedCrew.length >= zone.maxWorkers) {
      return {
        valid: false,
        code: 'zoneFull',
        label: `FULL (${assignedCrew.length}/${zone.maxWorkers})`,
        color: '#ef4444',
      };
    }

    const hasMatAvailable =
      zone.isReadyToBuild ||
      (worker.carrying && zone.wantsSpecificDropoff(worker.carrying)) ||
      Boolean(zone.getNextUnreservedMaterial(this.pallets));
    if (!hasMatAvailable && zone.wantsDropoff) {
      const matLabel = MATERIALS[zone.materialType]?.short || zone.materialType.toUpperCase();
      return {
        valid: false,
        code: 'noMaterial',
        label: `OUT OF ${matLabel}`,
        color: '#f97316',
      };
    }

    const hasSpecialty = worker.hasSpecialtyFor(zone.materialType);
    const isReassign = Boolean(currentZone && !currentZone.completed);
    const actionWord = isReassign ? 'REASSIGN' : 'ASSIGN';

    // Warn clearly if assigning a non-matching role to a specialist-locked zone.
    if (zone.requiredRole && worker.role !== zone.requiredRole) {
      const reqShort = zone.requiredRoleMeta?.shortLabel || zone.requiredRole.toUpperCase();
      return {
        valid: true,
        warning: true,
        code: 'wrongRole',
        label: `${actionWord} • NEED ${reqShort}`,
        color: '#f59e0b',
        isReassign,
        hasSpecialty: false,
      };
    }

    // Warn clearly when the target zone is temporarily obstructed by a moving blocker.
    if (zone.obstructedBy) {
      return {
        valid: true,
        warning: true,
        code: 'obstructed',
        label: `${actionWord} • WAIT (${zone.obstructedBy.shortLabel})`,
        color: '#f97316',
        isReassign,
        hasSpecialty,
      };
    }

    // Caution hint if a moving blocker currently crosses the worker's straight corridor.
    const pathBlocker = findBlockerOnSegment(worker.x, worker.y, zone.x, zone.y, this.blockers);
    if (pathBlocker) {
      return {
        valid: true,
        warning: true,
        code: 'blockedPath',
        label: `${actionWord} • PATH ${pathBlocker.shortLabel}`,
        color: '#fbbf24',
        isReassign,
        hasSpecialty,
      };
    }

    const bonusText = hasSpecialty ? ' ★ +35%' : '';
    return {
      valid: true,
      warning: false,
      code: isReassign ? 'reassign' : 'assign',
      label: `${actionWord}${bonusText}`,
      color: hasSpecialty ? '#fbbf24' : '#22c55e',
      isReassign,
      hasSpecialty,
    };
  }

  assignWorkerToZone(worker, zone) {
    const check = this.validateWorkerAssignment(worker, zone);
    if (!check.valid) {
      if (zone) zone.errorFlashTimer = 0.35;
      this._spawnFloatingText(
        zone ? zone.x : worker.x,
        zone ? zone.rectY + 14 : worker.y - 26,
        check.label,
        check.color
      );
      this.events.emit('sfx:invalid');
      this.events.emit('hud:toast', `${worker.name}: ${check.label}`);
      return false;
    }

    const assigned = worker.assignDirectZone(zone, this.pallets);
    if (!assigned) {
      zone.errorFlashTimer = 0.35;
      this.events.emit('sfx:invalid');
      this.events.emit('hud:toast', `${worker.name} could not start ${zone.name} right now`);
      return false;
    }

    zone.flashTimer = 0.35;
    const tag = check.hasSpecialty ? `★ ${worker.name}` : `→ ${worker.name}`;
    this._spawnFloatingText(zone.x, zone.rectY + 12, tag, check.color);
    this._spawnDustBurst(worker.x, worker.y, 7, worker.accentColor);
    this.events.emit('sfx:assign');
    const verb = check.isReassign ? 'reassigned to' : 'assigned to';
    this.events.emit('hud:toast', `${worker.name} ${verb} ${zone.name}${check.hasSpecialty ? ' (+35% specialty!)' : ''}`);
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  unassignWorker(workerId) {
    const worker = this.workers.find((w) => w.id === workerId);
    if (!worker) return false;
    const cleared = worker.clearManualAssignment();
    if (cleared) {
      this._spawnFloatingText(worker.x, worker.y - 24, 'AUTO MODE', '#38bdf8');
      this.events.emit('sfx:pickup');
      this.events.emit('hud:toast', `${worker.name} returned to auto task allocation`);
      this.events.emit('state:changed', this.getSnapshot());
    }
    return cleared;
  }

  cycleSelection() {
    const crew = this.allCrew;
    if (crew.length === 0) return null;
    const idx = crew.findIndex((w) => w.id === this.selectedWorkerId);
    const next = crew[(idx + 1) % crew.length];
    return this.selectWorker(next.id);
  }

  findWorkerAt(worldPt) {
    if (!worldPt) return null;
    const ordered = [...this.allCrew].sort((a, b) => b.y - a.y);
    return ordered.find((w) => w.containsPoint(worldPt.x, worldPt.y, 10)) || null;
  }

  findZoneAt(worldPt, padding = 6) {
    if (!worldPt) return null;
    return this.zones.find((z) => z.containsPoint(worldPt.x, worldPt.y, padding)) || null;
  }

  updateHover(worldPt, input = null) {
    if (!worldPt || this.mode !== 'playing') {
      for (const w of this.allCrew) w.hovered = false;
      this.hoveredZoneId = null;
      this.hoverValidation = null;
      if (input) input.setCursor('default');
      return false;
    }

    const activeWorker = this.getDraggingWorker() || this.getSelectedWorker();
    const hoveredWorker = this.findWorkerAt(worldPt);
    const hoveredZone = this.findZoneAt(worldPt, 6);

    for (const w of this.allCrew) {
      w.hovered = Boolean(hoveredWorker && w.id === hoveredWorker.id);
    }

    if (activeWorker && !activeWorker.isPlayer && hoveredZone) {
      this.hoveredZoneId = hoveredZone.zoneId;
      this.hoverValidation = this.validateWorkerAssignment(activeWorker, hoveredZone);
    } else {
      this.hoveredZoneId = null;
      this.hoverValidation = null;
    }

    if (input) {
      if (this.dragWorkerId !== null) {
        input.setCursor(this.hoverValidation ? (this.hoverValidation.valid ? 'copy' : 'not-allowed') : 'grabbing');
      } else if (hoveredWorker && !hoveredWorker.isPlayer) {
        input.setCursor('grab');
      } else if (this.hoverValidation) {
        input.setCursor(this.hoverValidation.valid ? 'pointer' : 'not-allowed');
      } else {
        input.setCursor('pointer');
      }
    }
    return Boolean(hoveredWorker);
  }

  handlePointerDown(worldPt) {
    if (!worldPt || this.mode !== 'playing') return;
    const worker = this.findWorkerAt(worldPt);
    if (worker && !worker.isPlayer) {
      this.dragWorkerId = worker.id;
      this.dragPoint = worldPt;
      this.selectWorker(worker.id);
    }
  }

  handlePointerUp(evt) {
    if (!evt) return;
    const dragWorker = this.getDraggingWorker();
    if (dragWorker) {
      const targetZone = this.findZoneAt(evt.point, 8);
      if (evt.wasDrag && targetZone) {
        this.assignWorkerToZone(dragWorker, targetZone);
      }
      this.dragWorkerId = null;
      this.dragPoint = null;
    }
  }

  handleCanvasClick(worldPt, input) {
    if (!worldPt || this.mode !== 'playing') return;

    // 1. Clicking any worker sprite selects them cleanly without walking the Foreman away.
    const clickedWorker = this.findWorkerAt(worldPt);
    if (clickedWorker) {
      this.selectWorker(clickedWorker.id);
      this.events.emit('hud:toast', `Selected ${clickedWorker.name} (${clickedWorker.roleLabel})`);
      return;
    }

    // 2. If an AI worker is selected and the player clicks any blueprint zone, validate & assign!
    const selected = this.getSelectedWorker();
    if (selected && !selected.isPlayer) {
      const clickedZone = this.findZoneAt(worldPt, 6);
      if (clickedZone) {
        this.assignWorkerToZone(selected, clickedZone);
        return;
      }
    }

    // 3. Reject clicking straight inside a solid completed structure or fixed site building.
    const solid = findSolidAtPoint(worldPt, this.zones, this.obstacles);
    if (solid) {
      this._spawnFloatingText(worldPt.x, worldPt.y - 12, 'BLOCKED', '#f97316');
      this.events.emit('sfx:invalid');
      this.events.emit('hud:toast', `${solid.label} is solid — pick an open path`);
      return;
    }

    // 4. Otherwise move the Foreman and queue interaction (preserving existing controls).
    input.setPointerTarget(worldPt);
    input.interactQueued = true;
  }

  get hireCost() {
    return GAME.baseHireCost + this.hireCount * GAME.hireCostStep;
  }

  get overallProgress() {
    if (this.zones.length === 0) return 0;
    const total = this.zones.reduce((sum, z) => sum + z.progress, 0);
    return total / this.zones.length;
  }

  get activePhaseLabel() {
    const incomplete = this.zones.filter((z) => !z.completed);
    if (incomplete.length === 0) return 'Complete — Passed';
    const minPhase = Math.min(...incomplete.map((z) => z.phase));
    const names = {
      1: 'Phase 1: Foundation',
      2: 'Phase 2: Structure',
      3: 'Phase 3: Finishing',
    };
    return names[minPhase] || `Phase ${minPhase}`;
  }

  getMaterialTotals() {
    const totals = {};
    for (const key of MATERIAL_LIST) totals[key] = 0;
    for (const pallet of this.pallets) {
      totals[pallet.type] = (totals[pallet.type] || 0) + pallet.quantity;
    }
    return totals;
  }

  /**
   * Computes live inventory, remaining task demand, capacity, and shortage flags
   * for every material type.
   */
  getMaterialInventory() {
    const inventory = {};
    for (const type of MATERIAL_LIST) {
      const meta = MATERIALS[type];
      const pallets = this.pallets.filter((p) => p.type === type);
      const stock = pallets.reduce((sum, p) => sum + p.quantity, 0);
      const maxStock = pallets.reduce((sum, p) => sum + p.maxQuantity, 0);
      let needed = 0;
      for (const zone of this.zones) {
        if (zone.completed || !(type in zone.requirements)) continue;
        needed += Math.max(0, zone.requirements[type] - (zone.deliveredByType[type] || 0));
      }
      const carryingCount = this.allCrew.filter((w) => w.carrying === type).length;
      const effectiveNeeded = Math.max(0, needed - carryingCount);
      const isCritical = stock === 0 && effectiveNeeded > 0;
      const isLow = !isCritical && stock <= meta.lowThreshold && effectiveNeeded > 0;
      const isShort = stock < effectiveNeeded;
      inventory[type] = {
        id: type,
        label: meta.label,
        short: meta.short,
        color: meta.color,
        accent: meta.accent,
        stock,
        maxStock,
        needed,
        carryingCount,
        orderCost: meta.orderCost,
        orderQty: meta.orderQty,
        isCritical,
        isLow,
        isShort,
        canOrder: this.cash >= meta.orderCost && stock < maxStock,
      };
    }
    return inventory;
  }

  getMaterialAlerts() {
    const inv = this.getMaterialInventory();
    return Object.values(inv).filter((item) => item.isCritical || item.isLow);
  }

  /**
   * Computes a clear step-by-step objective & canvas highlight target
   * so Level 1 guides players cleanly without pressure.
   */
  getGuidedObjective() {
    const incomplete = this.zones.filter((z) => !z.completed).sort((a, b) => a.phase - b.phase);
    if (incomplete.length === 0) {
      return {
        text: 'All construction tasks complete! Inspection passed.',
        stepLabel: 'DONE',
        targetType: null,
        targetId: null,
      };
    }

    const nextZone = incomplete[0];
    const stepNum = this.zones.length - incomplete.length + 1;

    if (!this.site.isTraining) {
      return {
        text: this.site.objective || `Complete all ${this.zones.length} construction tasks.`,
        stepLabel: `LVL ${this.site.level || this.siteIndex + 1}`,
        targetType: 'zone',
        targetId: nextZone.zoneId,
      };
    }

    // Context-aware training guidance
    if (this.player.carrying) {
      const dropZone = this.zones.find((z) => !z.completed && z.wantsSpecificDropoff(this.player.carrying));
      if (dropZone) {
        return {
          text: `Step ${stepNum}: Deliver ${MATERIALS[this.player.carrying].label} to ${dropZone.name}.`,
          stepLabel: `DROP`,
          targetType: 'zone',
          targetId: dropZone.zoneId,
        };
      }
    }

    if (nextZone.wantsDropoff) {
      const mat = nextZone.materialType;
      const matLabel = MATERIALS[mat].label;
      return {
        text: `Step ${stepNum}: Haul ${matLabel} to ${nextZone.name} (or drag a worker onto it).`,
        stepLabel: `STEP ${stepNum}`,
        targetType: 'pallet',
        targetId: mat,
      };
    }

    if (nextZone.requiredRole === 'mason') {
      return {
        text: `Step ${stepNum}: Assign the Mason to finish ${nextZone.name}.`,
        stepLabel: `STEP ${stepNum}`,
        targetType: 'zone',
        targetId: nextZone.zoneId,
      };
    }

    return {
      text: `Step ${stepNum}: Build ${nextZone.name} to 100% by standing next to it or assigning crew.`,
      stepLabel: `STEP ${stepNum}`,
      targetType: 'zone',
      targetId: nextZone.zoneId,
    };
  }

  updateZoneDependencies(notify = true) {
    const unlockedNow = [];
    for (const zone of this.zones) {
      const wasLocked = zone.isLocked;
      if (!zone.dependsOn || zone.dependsOn.length === 0) {
        zone.isLocked = false;
        zone.lockedByNames = [];
        continue;
      }
      const blockers = zone.dependsOn
        .map((id) => this.zones.find((z) => z.zoneId === id))
        .filter((z) => z && !z.completed);
      zone.isLocked = blockers.length > 0;
      zone.lockedByNames = blockers.map((z) => z.name);
      if (notify && wasLocked && !zone.isLocked && !zone.completed) {
        unlockedNow.push(zone.name);
      }
    }
    if (unlockedNow.length > 0) {
      this.events.emit('hud:toast', `Unlocked: ${unlockedNow.join(', ')}`);
    }
  }

  getSnapshot() {
    const selected = this.getSelectedWorker();
    const nextRole = this.nextHireRole;
    const tasks = this.getTaskSnapshots();
    const completedTasks = tasks.filter((t) => t.completed).length;
    const blockedTasks = tasks.filter((t) => t.statusState === 'blocked').length;
    const activeTasks = tasks.filter((t) => t.statusState === 'active').length;
    const materialInventory = this.getMaterialInventory();
    const materialAlerts = Object.values(materialInventory).filter((m) => m.isCritical || m.isLow);
    const nextIndex = (this.siteIndex + 1) % SITES.length;
    const nextSite = SITES[nextIndex];
    const hasNextLevel = this.siteIndex < SITES.length - 1;
    const isTimed = this.timeLimit !== null;
    const isLowTime = isTimed && this.timeRemaining <= 45 && this.timeRemaining > 20;
    const isCriticalTime = isTimed && this.timeRemaining <= 20;
    const idleWorkers = this.workers.filter((w) => w.state === 'idle').length;
    const totalDeliveries = this.allCrew.reduce((sum, w) => sum + w.deliveriesCompleted, 0);
    const liveScore = this.lastScore || calculateLevelScore({
      completedTasks,
      totalTasks: tasks.length,
      deliveries: totalDeliveries,
      specialtyBonuses: this.specialtyBonusCount,
      cash: this.cash,
      timeLimit: this.timeLimit,
      timeRemaining: this.timeRemaining,
      isTraining: Boolean(this.site.isTraining),
      invalidAttempts: this.invalidActionCount,
      wastedUnits: this.wastedUnits,
    });
    const projectStatus = this.mode === 'complete'
      ? { label: 'COMPLETE', color: '#22c55e' }
      : this.mode === 'gameover'
        ? { label: 'FAILED', color: '#ef4444' }
        : isCriticalTime
          ? { label: 'URGENT', color: '#ef4444' }
          : materialAlerts.some((a) => a.isCritical)
            ? { label: 'SHORTAGE', color: '#ef4444' }
            : tasks.some((t) => t.statusState === 'blocked' && !t.isLocked)
              ? { label: 'BLOCKED', color: '#f97316' }
              : this.site.isTraining
                ? { label: 'TRAINING', color: '#38bdf8' }
                : { label: 'ON TRACK', color: '#4ade80' };
    return {
      mode: this.mode,
      siteIndex: this.siteIndex,
      levelNumber: this.site.level || this.siteIndex + 1,
      totalLevels: SITES.length,
      isTraining: Boolean(this.site.isTraining),
      siteName: this.site.name,
      hasNextLevel,
      nextSiteName: nextSite.name,
      guidedObjective: this.getGuidedObjective(),
      availableMaterials: this.pallets.map((p) => p.type),
      elapsed: this.elapsed,
      timeLimit: this.timeLimit,
      timeRemaining: this.timeRemaining,
      isTimed,
      isLowTime,
      isCriticalTime,
      idleWorkers,
      projectStatus,
      liveScore: liveScore.total,
      progress: this.overallProgress,
      phaseLabel: this.activePhaseLabel,
      cash: Math.floor(this.cash),
      crewCount: 1 + this.workers.length,
      hireCost: this.hireCost,
      nextHireRoleLabel: nextRole.label,
      deliveryCost: GAME.deliveryCost,
      materials: this.getMaterialTotals(),
      materialInventory,
      materialAlerts,
      carrying: this.player.carrying,
      canHire: this.cash >= this.hireCost && this.workers.length < 8,
      canOrder: this.cash >= GAME.deliveryCost,
      selectedWorker: selected ? selected.getInfoSnapshot() : null,
      progression: this.progressStore.getSnapshot(SITES),
      score: this.lastScore,
      tasks,
      taskSummary: {
        completed: completedTasks,
        total: tasks.length,
        blocked: blockedTasks,
        active: activeTasks,
      },
      crewSummary: this.workers.map((w) => {
        const status = w.getStatusInfo();
        return {
          id: w.id,
          name: w.name,
          shortLabel: w.roleMeta.shortLabel,
          hatColor: w.hatColor,
          accentColor: w.accentColor,
          statusColor: status.color,
          statusLabel: status.label,
          selected: w.selected,
          pinned: Boolean(w.priorityZoneId),
        };
      }),
    };
  }

  startGame() {
    if (this.mode === 'title') {
      this.mode = 'playing';
      this.events.emit('state:changed', this.getSnapshot());
    }
  }

  togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.events.emit('state:changed', this.getSnapshot());
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.events.emit('state:changed', this.getSnapshot());
    }
  }

  hireWorker() {
    if (this.mode !== 'playing') return false;
    if (this.workers.length >= 8) {
      this.events.emit('hud:toast', 'Crew cap reached (9 total)');
      return false;
    }
    const cost = this.hireCost;
    if (this.cash < cost) {
      this.events.emit('hud:toast', `Need $${cost} to hire a worker`);
      return false;
    }
    const nextRole = this.nextHireRole;
    this.cash -= cost;
    this.hireCount += 1;
    const worker = this._spawnAIWorker(this.workers.length, nextRole.id);
    this._spawnDustBurst(worker.x, worker.y, 10, worker.accentColor);
    this._spawnFloatingText(worker.x, worker.y - 24, `+${worker.name} (${nextRole.shortLabel})`, worker.accentColor);
    this.events.emit('sfx:cash');
    this.events.emit('hud:toast', `${worker.name} (${nextRole.label}) joined the crew!`);
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  orderSupply(free = false) {
    if (!free && this.mode !== 'playing') return false;
    if (!free && this.cash < GAME.deliveryCost) {
      this.events.emit('hud:toast', `Need $${GAME.deliveryCost} for a supply drop`);
      return false;
    }

    const hasRoom = this.pallets.some((pallet) => pallet.quantity < pallet.maxQuantity);
    if (!hasRoom) {
      if (!free) {
        this.events.emit('hud:toast', 'Yard pallets are already full');
      }
      return false;
    }

    if (!free) {
      this.cash -= GAME.deliveryCost;
    }

    let delivered = 0;
    for (const pallet of this.pallets) {
      const amount = free ? 2 : 3;
      delivered += pallet.restock(amount);
    }

    this.truckActive = true;
    this.truckTimer = 2.6;
    const bay = this.site.deliveryBay;
    this._spawnDustBurst(bay.x + bay.width * 0.5, bay.y + bay.height * 0.5, 12, '#e2e8f0');

    this._spawnFloatingText(bay.x + bay.width * 0.5, bay.y, `+${delivered} Supply`, '#4ade80');
    if (!free) {
      this.events.emit('sfx:cash');
      this.events.emit('hud:toast', 'Supply truck unloaded materials');
    }
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  /**
   * Targeted delivery for a single material type (cement, bricks, steel, electrical, timber).
   */
  orderMaterial(rawType) {
    if (this.mode !== 'playing') return false;
    const type = normalizeMaterialType(rawType);
    const meta = MATERIALS[type];
    const pallet = this.pallets.find((p) => p.type === type);
    if (!pallet) return false;

    if (pallet.quantity >= pallet.maxQuantity) {
      this.events.emit('hud:toast', `${meta.label} storage is already full`);
      this.events.emit('sfx:invalid');
      return false;
    }

    if (this.cash < meta.orderCost) {
      this.events.emit('hud:toast', `Need $${meta.orderCost} to order ${meta.label}`);
      this.events.emit('sfx:invalid');
      return false;
    }

    this.cash -= meta.orderCost;
    const added = pallet.restock(meta.orderQty);
    this.truckActive = true;
    this.truckTimer = 2.2;
    this._spawnDustBurst(pallet.x, pallet.y, 9, meta.accent);
    this._spawnFloatingText(pallet.x, pallet.y - 28, `+${added} ${meta.short}`, meta.accent);
    this.events.emit('sfx:cash');
    this.events.emit('hud:toast', `Delivered +${added} ${meta.label} (-$${meta.orderCost})`);
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  /**
   * Emergency express supply drop: prioritizes the most critically needed material
   * (+4) and tops up any other low pallets (+2).
   */
  orderEmergencySupply() {
    if (this.mode !== 'playing') return false;
    const cost = 65;
    if (this.cash < cost) {
      this.events.emit('hud:toast', `Need $${cost} for an emergency drop`);
      this.events.emit('sfx:invalid');
      return false;
    }
    const needList = this.getMaterialAlerts().sort((a, b) => a.stock - b.stock);
    const targetPallet = needList.length > 0
      ? this.pallets.find((p) => p.type === needList[0].id && p.quantity < p.maxQuantity)
      : this.pallets.find((p) => p.quantity < p.maxQuantity);
    if (!targetPallet) {
      this.events.emit('hud:toast', 'All storage pallets are already full');
      this.events.emit('sfx:invalid');
      return false;
    }
    this.cash -= cost;
    let totalAdded = targetPallet.restock(4);
    for (const p of this.pallets) {
      if (p.id !== targetPallet.id && p.isLow()) {
        totalAdded += p.restock(2);
      }
    }
    this.truckActive = true;
    this.truckTimer = 2.6;
    this._spawnFloatingText(targetPallet.x, targetPallet.y - 30, `SOS +${totalAdded}`, '#fbbf24');
    this.events.emit('sfx:assign');
    this.events.emit('hud:toast', `Emergency drop: +${totalAdded} supplies delivered!`);
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  toggleZonePriority(zoneId) {
    const zone = this.zones.find((z) => z.zoneId === zoneId);
    if (!zone || zone.completed) return false;
    zone.priority = zone.priority === 'high' ? 'normal' : 'high';
    this.events.emit('sfx:pickup');
    this.events.emit('hud:toast', `${zone.name}: ${zone.priority === 'high' ? 'HIGH PRIORITY' : 'Normal priority'}`);
    this.events.emit('state:changed', this.getSnapshot());
    return true;
  }

  update(simDt, realDt, input) {
    this.worldTime += realDt;
    // Ambient crane jib sway stays alive on title screen too.
    this.craneAngle = -0.35 + Math.sin(this.worldTime * 0.22) * 0.42;

    if (this.mode !== 'playing') {
      this._updateEffects(realDt * 0.65);
      return;
    }

    this.elapsed += simDt;
    if (this.timeLimit !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - simDt);
      if (this.timeRemaining <= 0 && !this.zones.every((z) => z.completed)) {
        this.mode = 'gameover';
        this.events.emit('sfx:invalid');
        this.events.emit('state:gameover', this.getSnapshot());
        return;
      }
    }
    if (this.dragWorkerId !== null && input.isDragging && input.pointerWorld) {
      this.dragPoint = input.pointerWorld;
    } else if (!input.isPointerDown) {
      this.dragWorkerId = null;
      this.dragPoint = null;
    }

    if (input.consumeRightClick() || input.consumeClearSelection()) {
      this.clearSelection();
    }
    if (input.consumeCycleWorker()) {
      this.cycleSelection();
    }

    const downPt = input.consumePointerDown();
    if (downPt) {
      this.handlePointerDown(downPt);
    }

    const upEvt = input.consumePointerUp();
    if (upEvt) {
      this.handlePointerUp(upEvt);
    }

    const clickedPt = input.consumeClick();
    if (clickedPt) {
      this.handleCanvasClick(clickedPt, input);
    }

    this.updateHover(input.pointerWorld, input);

    this.restockTimer -= simDt;
    if (this.restockTimer <= 0) {
      this.restockTimer = GAME.autoRestockInterval;
      this.orderSupply(true);
    }

    if (this.truckTimer > 0) {
      this.truckTimer -= simDt;
      if (this.truckTimer <= 0) {
        this.truckActive = false;
      }
    }

    for (const pallet of this.pallets) pallet.update(simDt);
    for (const zone of this.zones) {
      zone.update(simDt);
      zone.obstructedBy = null;
    }

    // Update moving construction blockers & mark any obstructed build zones.
    const allCrew = this.allCrew;
    for (const blocker of this.blockers) {
      blocker.update(simDt, allCrew);
      blocker.blockingZones = [];
      for (const zone of this.zones) {
        if (blocker.isBlockingZone(zone)) {
          zone.obstructedBy = blocker;
          blocker.blockingZones.push(zone.zoneId);
        }
      }
    }

    // Update proximity warning flags before actor steps.
    for (const actor of allCrew) {
      actor.nearBlocker = this.blockers.some(
        (b) => Math.hypot(actor.x - b.x, actor.y - b.y) <= b.hazardRadius + actor.radius
      );
    }

    this._updatePlayer(simDt, input);
    for (const worker of this.workers) {
      this._updateAIWorker(worker, simDt);
    }

    // Resolve all world collisions (crew<->crew, pallets, completed zones, structures, blockers).
    this.lastCollisionStats = resolveWorldCollisions({
      actors: allCrew,
      blockers: this.blockers,
      pallets: this.pallets,
      zones: this.zones,
      obstacles: this.obstacles,
    });

    this._updateEffects(simDt);

    if (this.zones.every((z) => z.completed)) {
      this.mode = 'complete';
      const totalDeliveries = this.allCrew.reduce((sum, w) => sum + w.deliveriesCompleted, 0);
      this.lastScore = calculateLevelScore({
        completedTasks: this.zones.length,
        totalTasks: this.zones.length,
        deliveries: totalDeliveries,
        specialtyBonuses: this.specialtyBonusCount,
        cash: this.cash,
        timeLimit: this.timeLimit,
        timeRemaining: this.timeRemaining,
        isTraining: Boolean(this.site.isTraining),
        invalidAttempts: this.invalidActionCount,
        wastedUnits: this.wastedUnits,
      });
      this.progressStore.recordCompletion(
        this.site.id,
        this.siteIndex,
        this.elapsed,
        this.cash,
        SITES.length,
        this.lastScore.total,
        this.lastScore.stars
      );
      this.events.emit('sfx:siteComplete');
      for (const z of this.zones) {
        this._spawnConfetti(z.x, z.y, 14);
      }
      this.events.emit('state:complete', this.getSnapshot());
    }
  }

  _updatePlayer(dt, input) {
    const p = this.player;
    p.workingZone = null;

    const move = input.getMoveVector();
    const interactPressed = input.consumeInteract();

    if (move.active) {
      p.x += move.x * p.moveSpeed * dt;
      p.y += move.y * p.moveSpeed * dt;
      p.vx = move.x * p.moveSpeed;
      p.vy = move.y * p.moveSpeed;
      p.facing = Math.atan2(move.y, move.x);
      p.walkPhase += dt * 13;
      p.clampToWorld();
    } else if (input.pointerTarget) {
      const arrived = p.moveToward(input.pointerTarget.x, input.pointerTarget.y, dt, 10, this.blockers);
      if (arrived) {
        input.clearPointerTarget();
        this._tryPlayerInteract();
      }
    } else {
      p.vx = 0;
      p.vy = 0;
    }

    if (interactPressed) {
      this._tryPlayerInteract();
    }

    // Smooth auto-dropoff when walking onto a matching blueprint zone.
    if (p.carrying) {
      const zone = this._findNearbyZoneForDrop(p, p.carrying);
      if (zone) {
        this._depositToZone(p, zone);
      }
    } else {
      // Auto-build when standing next to a ready zone.
      const readyZone = this._findNearbyReadyZone(p);
      if (readyZone) {
        this._workOnZone(p, readyZone, dt);
      }
    }

    p.updateAnimation(dt);
  }

  _tryPlayerInteract() {
    const p = this.player;
    if (p.carrying) {
      const zone = this._findNearbyZoneForDrop(p, p.carrying, 26);
      if (zone) {
        this._depositToZone(p, zone);
        return;
      }

      // Check for conflicting drop attempts (wrong material or completed zone).
      const nearbyAnyZone = this.zones.find((z) => z.distanceToEdge(p.x, p.y) <= 56);
      if (nearbyAnyZone) {
        if (nearbyAnyZone.completed) {
          this._spawnFloatingText(nearbyAnyZone.x, nearbyAnyZone.rectY + 8, 'COMPLETE ✓', '#64748b');
          this.events.emit('sfx:invalid');
          this.events.emit('hud:toast', `${nearbyAnyZone.name} is already complete`);
          return;
        }
        if (!nearbyAnyZone.wantsSpecificDropoff(p.carrying)) {
          const needed = nearbyAnyZone.getMissingMaterials().map((m) => m.short).join('/');
          nearbyAnyZone.errorFlashTimer = 0.3;
          this._spawnFloatingText(nearbyAnyZone.x, nearbyAnyZone.rectY + 8, `NEEDS ${needed}`, '#f97316');
          this.events.emit('sfx:invalid');
          this.events.emit('hud:toast', `${nearbyAnyZone.name} needs ${needed}, not ${MATERIALS[p.carrying].label}`);
          return;
        }
      }

      // Check if player tried picking up while hands are already full.
      const nearbyPallet = this._findNearbyPallet(p, 24);
      if (nearbyPallet) {
        this._spawnFloatingText(p.x, p.y - 26, `FULL (${MATERIALS[p.carrying].short})`, '#f59e0b');
        this.events.emit('sfx:invalid');
        this.events.emit('hud:toast', `Hands full (${MATERIALS[p.carrying].label}) — drop at blueprint zone first`);
      }
      return;
    }

    const pallet = this._findNearbyPallet(p, 24);
    if (pallet) {
      if (pallet.quantity > 0) {
        const picked = pallet.takeOne();
        if (picked) {
          p.carrying = picked;
          this.events.emit('sfx:pickup');
          this._spawnDustBurst(pallet.x, pallet.y, 5, MATERIALS[picked].accent);
          this._spawnFloatingText(p.x, p.y - 26, `+1 ${MATERIALS[picked].label}`, MATERIALS[picked].accent);
          this.events.emit('state:changed', this.getSnapshot());
        }
      } else {
        pallet.pulseTimer = 0.3;
        this._spawnFloatingText(pallet.x, pallet.y - 26, `EMPTY! ORDER ${pallet.meta.short}`, '#ef4444');
        this.events.emit('sfx:invalid');
        this.events.emit('hud:toast', `${pallet.meta.label} pallet is empty — click ${pallet.meta.short} chip to deliver`);
      }
    }
  }

  _updateAIWorker(worker, dt) {
    worker.workingZone = null;

    if (worker.state === 'idle') {
      worker.vx = 0;
      worker.vy = 0;
      worker.idleTimer -= dt;
      if (worker.idleTimer <= 0) {
        this._assignWorkerTask(worker);
      }
    } else if (worker.state === 'toPallet') {
      const pallet = worker.targetPallet;
      const zone = worker.targetZone;
      if (!pallet || !zone || zone.completed || pallet.quantity <= 0) {
        worker.releaseReservations();
        worker.state = 'idle';
        worker.idleTimer = 0.25;
      } else {
        const arrived = worker.moveToward(pallet.x, pallet.y + 18, dt, 24, this.blockers);
        if (arrived) {
          const picked = pallet.takeOne(worker.id);
          worker.targetPallet = null;
          if (picked) {
            worker.carrying = picked;
            worker.state = 'toZone';
            this._spawnDustBurst(pallet.x, pallet.y, 4, MATERIALS[picked].accent);
          } else {
            worker.releaseReservations();
            worker.state = 'idle';
            worker.idleTimer = 0.25;
          }
        }
      }
    } else if (worker.state === 'toZone') {
      const zone = worker.targetZone;
      if (!zone || zone.completed || !zone.wantsSpecificDropoff(worker.carrying)) {
        // Re-target another incomplete zone needing this exact material.
        if (worker.targetZone) worker.targetZone.releaseDelivery(worker.id);
        const fallback = this.zones.find(
          (z) => !z.completed && z.wantsSpecificDropoff(worker.carrying)
        );
        if (fallback) {
          fallback.reserveDelivery(worker.id, worker.carrying);
          worker.targetZone = fallback;
        } else {
          // Put material back on matching pallet so nothing is lost.
          const home = this.pallets.find((pl) => pl.type === worker.carrying);
          if (home) home.restock(1);
          worker.carrying = null;
          worker.targetZone = null;
          worker.state = 'idle';
          worker.idleTimer = 0.4;
          worker.updateAnimation(dt);
          return;
        }
      }

      const targetZone = worker.targetZone;
      const stand = targetZone.closestStandPoint(worker.x, worker.y, 18);
      const arrived = worker.moveToward(stand.x, stand.y, dt, 10, this.blockers);
      if (arrived) {
        this._depositToZone(worker, targetZone);
        worker.state = 'building';
      }
    } else if (worker.state === 'building') {
      const zone = worker.targetZone;
      if (!zone || zone.completed || !zone.isReadyToBuild) {
        worker.targetZone = null;
        worker.state = 'idle';
        worker.idleTimer = 0.2;
      } else {
        const stand = zone.closestStandPoint(worker.x, worker.y, 18);
        const arrived = worker.moveToward(stand.x, stand.y, dt, 12, this.blockers);
        if (arrived) {
          this._workOnZone(worker, zone, dt);
        }
      }
    }

    worker.updateAnimation(dt);
  }

  _assignWorkerTask(worker) {
    worker.selectNextTask(this.zones, this.pallets);
  }

  _depositToZone(actor, zone) {
    if (!actor.carrying) return;
    const matType = actor.carrying;
    const ok = zone.depositMaterial(matType, actor.id);
    if (!ok) return;

    actor.carrying = null;
    actor.deliveriesCompleted += 1;
    if (actor.hasSpecialtyFor(matType)) {
      this.specialtyBonusCount += 1;
    }
    this.cash += GAME.deliveryRewardPerBuild;
    this.events.emit('sfx:drop');
    this._spawnDustBurst(actor.x, actor.y, 7, MATERIALS[matType].accent);
    this._spawnFloatingText(zone.x, zone.rectY + 8, `+$${GAME.deliveryRewardPerBuild}`, '#4ade80');
    this.events.emit('state:changed', this.getSnapshot());
  }

  _workOnZone(actor, zone, dt) {
    // Evaluate strict material, minimum worker count, and specialist role requirements.
    const activeActors = this.getActiveActorsAtZone(zone);
    if (!activeActors.includes(actor) && !actor.carrying && zone.distanceToEdge(actor.x, actor.y) <= 48) {
      activeActors.push(actor);
    }

    const readiness = zone.evaluateReadiness(activeActors);
    if (!readiness.canExecute) {
      // Strictly block execution & progress when any requirement is incomplete.
      actor.workingZone = null;
      zone.lastActive = false;
      zone.lastBlockReason = readiness.reason;
      if (zone.blockNoticeCooldown <= 0 && (actor.isPlayer || actor.selected)) {
        zone.blockNoticeCooldown = 2.0;
        this._spawnFloatingText(zone.x, zone.rectY + 8, `BLOCKED: ${readiness.reason}`, readiness.color);
      }
      return false;
    }

    actor.workingZone = zone;
    actor.facing = Math.atan2(zone.y - actor.y, zone.x - actor.x);

    if (actor.hammerSoundCooldown <= 0) {
      actor.hammerSoundCooldown = actor.role === 'electrician' ? 0.36 : 0.42;
      if (actor.isPlayer) {
        this.events.emit('sfx:hammer');
      }
      const sparkColor = actor.role === 'electrician' ? '#7dd3fc' : actor.role === 'mason' ? '#fdba74' : '#fde68a';
      this._spawnDustBurst(
        (actor.x + Math.max(zone.rectX, Math.min(actor.x, zone.rectX + zone.width))) * 0.5,
        (actor.y + Math.max(zone.rectY, Math.min(actor.y, zone.rectY + zone.height))) * 0.5,
        3,
        sparkColor
      );
    }

    const finishedNow = zone.applyWork(dt, actor.buildPower, activeActors);
    if (finishedNow) {
      actor.tasksCompleted += 1;
      if (actor.priorityZoneId === zone.zoneId) actor.priorityZoneId = null;
      this.cash += GAME.zoneCompleteBonus;
      this.events.emit('sfx:zoneComplete');
      this._spawnConfetti(zone.x, zone.y, 18);
      this._spawnFloatingText(zone.x, zone.rectY - 8, `${zone.name} Done! +$${GAME.zoneCompleteBonus}`, '#fde047');
      this.events.emit('hud:toast', `${zone.name} completed (+$${GAME.zoneCompleteBonus})`);
      this.updateZoneDependencies(true);
      this.events.emit('state:changed', this.getSnapshot());
    }
    return true;
  }

  _findNearbyPallet(actor, bonusRadius = 0) {
    let best = null;
    let bestDist = Infinity;
    for (const pallet of this.pallets) {
      const d = actor.distanceTo(pallet);
      if (d <= pallet.radius + actor.radius + 14 + bonusRadius && d < bestDist) {
        best = pallet;
        bestDist = d;
      }
    }
    return best;
  }

  _findNearbyZoneForDrop(actor, materialType, bonusRadius = 0) {
    for (const zone of this.zones) {
      if (zone.completed || !zone.wantsSpecificDropoff(materialType)) continue;
      if (zone.distanceToEdge(actor.x, actor.y) <= GAME.interactRadius * 0.65 + bonusRadius) {
        return zone;
      }
    }
    return null;
  }

  _findNearbyReadyZone(actor) {
    let best = null;
    let bestDist = Infinity;
    for (const zone of this.zones) {
      if (!zone.isReadyToBuild) continue;
      const d = zone.distanceToEdge(actor.x, actor.y);
      if (d <= 36 && d < bestDist) {
        best = zone;
        bestDist = d;
      }
    }
    return best;
  }

  _spawnDustBurst(x, y, count = 6, color = '#e6d8bd') {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 56;
      this.particles.push(
        new Particle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          size: 3 + Math.random() * 4,
          color,
          life: 0.32 + Math.random() * 0.28,
        })
      );
    }
  }

  _spawnConfetti(x, y, count = 16) {
    const colors = ['#f5b31a', '#4ade80', '#38bdf8', '#fb7185', '#fef08a'];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 120;
      this.particles.push(
        new Particle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 50,
          size: 4 + Math.random() * 4,
          color: colors[i % colors.length],
          life: 0.65 + Math.random() * 0.45,
          gravity: 165,
          shape: 'square',
        })
      );
    }
  }

  _spawnFloatingText(x, y, text, color) {
    this.floatingTexts.push(new FloatingText({ x, y, text, color }));
  }

  _updateEffects(dt) {
    this.particles = this.particles.filter((p) => p.update(dt));
    this.floatingTexts = this.floatingTexts.filter((t) => t.update(dt));
  }
}
