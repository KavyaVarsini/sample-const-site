import { GAME, MATERIALS, MATERIAL_LIST, HIRE_ROLE_ORDER, WORKER_ROLES } from '../core/config.js';
import { resetEntityIds } from '../entities/entity.js';
import { MaterialPallet } from '../entities/material.js';
import { BuildZone } from '../entities/buildZone.js';
import { Worker } from '../entities/worker.js';
import { Particle, FloatingText } from '../entities/particle.js';
import { getSiteConfig } from './siteLayout.js';

const WORKER_NAMES = ['Sam', 'Maya', 'Leo', 'Tariq', 'Nora', 'Ben', 'Jules', 'Owen', 'Kira'];

/**
 * Authoritative simulation state for the construction site game.
 */
export class GameState {
  constructor(eventBus) {
    this.events = eventBus;
    this.siteIndex = 0;
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'complete'
    this.loadSite(0, 'title');
  }

  loadSite(index = 0, mode = 'playing') {
    resetEntityIds();
    this.siteIndex = index;
    this.site = getSiteConfig(index);
    this.mode = mode;

    this.elapsed = 0;
    this.worldTime = 0;
    this.cash = this.site.startingCash;
    this.hireCount = 0;
    this.restockTimer = GAME.autoRestockInterval;
    this.truckTimer = 0;
    this.truckActive = false;

    this.pallets = this.site.pallets.map((p) => new MaterialPallet(p));
    this.zones = this.site.zones.map((z) => new BuildZone(z));
    this.particles = [];
    this.floatingTexts = [];
    this.craneAngle = -0.35;
    this.selectedWorkerId = null;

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
    if (this.selectedWorkerId === null) return;
    this.selectedWorkerId = null;
    for (const w of this.allCrew) w.selected = false;
    this.events.emit('state:changed', this.getSnapshot());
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

  updateHover(worldPt) {
    if (!worldPt || this.mode !== 'playing') {
      for (const w of this.allCrew) w.hovered = false;
      return false;
    }
    const target = this.findWorkerAt(worldPt);
    for (const w of this.allCrew) {
      w.hovered = Boolean(target && w.id === target.id);
    }
    return Boolean(target);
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

    // 2. If an AI worker is selected and the player clicks an incomplete build zone, dispatch them!
    const selected = this.getSelectedWorker();
    if (selected && !selected.isPlayer) {
      const clickedZone = this.zones.find((z) => !z.completed && z.containsPoint(worldPt.x, worldPt.y, 6));
      if (clickedZone) {
        const assigned = selected.assignDirectZone(clickedZone, this.pallets);
        if (assigned) {
          this._spawnFloatingText(clickedZone.x, clickedZone.rectY + 12, `→ ${selected.name}`, selected.accentColor);
          this._spawnDustBurst(selected.x, selected.y, 6, selected.accentColor);
          this.events.emit('sfx:drop');
          this.events.emit('hud:toast', `${selected.name} dispatched to ${clickedZone.name}`);
          this.events.emit('state:changed', this.getSnapshot());
          return;
        }
      }
    }

    // 3. Otherwise move the Foreman and queue interaction (preserving existing controls).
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

  getSnapshot() {
    const selected = this.getSelectedWorker();
    const nextRole = this.nextHireRole;
    return {
      mode: this.mode,
      siteIndex: this.siteIndex,
      siteName: this.site.name,
      elapsed: this.elapsed,
      progress: this.overallProgress,
      phaseLabel: this.activePhaseLabel,
      cash: Math.floor(this.cash),
      crewCount: 1 + this.workers.length,
      hireCost: this.hireCost,
      nextHireRoleLabel: nextRole.label,
      deliveryCost: GAME.deliveryCost,
      materials: this.getMaterialTotals(),
      carrying: this.player.carrying,
      canHire: this.cash >= this.hireCost && this.workers.length < 8,
      canOrder: this.cash >= GAME.deliveryCost,
      selectedWorker: selected ? selected.getInfoSnapshot() : null,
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

  update(simDt, realDt, input) {
    this.worldTime += realDt;
    // Ambient crane jib sway stays alive on title screen too.
    this.craneAngle = -0.35 + Math.sin(this.worldTime * 0.22) * 0.42;

    if (this.mode !== 'playing') {
      this._updateEffects(realDt * 0.65);
      return;
    }

    this.elapsed += simDt;
    this.updateHover(input.pointerWorld);

    if (input.consumeClearSelection()) {
      this.clearSelection();
    }
    if (input.consumeCycleWorker()) {
      this.cycleSelection();
    }
    const clickedPt = input.consumeClick();
    if (clickedPt) {
      this.handleCanvasClick(clickedPt, input);
    }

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
    for (const zone of this.zones) zone.update(simDt);

    this._updatePlayer(simDt, input);
    for (const worker of this.workers) {
      this._updateAIWorker(worker, simDt);
    }

    this._updateEffects(simDt);

    if (this.zones.every((z) => z.completed)) {
      this.mode = 'complete';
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
      const arrived = p.moveToward(input.pointerTarget.x, input.pointerTarget.y, dt, 10);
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
      }
      return;
    }

    const pallet = this._findNearbyPallet(p, 24);
    if (pallet && pallet.quantity > 0) {
      const picked = pallet.takeOne();
      if (picked) {
        p.carrying = picked;
        this.events.emit('sfx:pickup');
        this._spawnDustBurst(pallet.x, pallet.y, 5, MATERIALS[picked].accent);
        this._spawnFloatingText(p.x, p.y - 26, `+1 ${MATERIALS[picked].label}`, MATERIALS[picked].accent);
        this.events.emit('state:changed', this.getSnapshot());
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
        const arrived = worker.moveToward(pallet.x, pallet.y + 18, dt, 24);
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
      if (!zone || zone.completed || !zone.wantsDropoff) {
        // Re-target another matching zone if possible.
        if (worker.targetZone) worker.targetZone.releaseDelivery(worker.id);
        const fallback = this.zones.find(
          (z) => !z.completed && z.materialType === worker.carrying && z.wantsDropoff
        );
        if (fallback) {
          fallback.reserveDelivery(worker.id);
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
      const arrived = worker.moveToward(stand.x, stand.y, dt, 10);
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
        const arrived = worker.moveToward(stand.x, stand.y, dt, 12);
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
    this.cash += GAME.deliveryRewardPerBuild;
    this.events.emit('sfx:drop');
    this._spawnDustBurst(actor.x, actor.y, 7, MATERIALS[matType].accent);
    this._spawnFloatingText(zone.x, zone.rectY + 8, `+$${GAME.deliveryRewardPerBuild}`, '#4ade80');
    this.events.emit('state:changed', this.getSnapshot());
  }

  _workOnZone(actor, zone, dt) {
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

    const finishedNow = zone.applyWork(dt, actor.buildPower);
    if (finishedNow) {
      actor.tasksCompleted += 1;
      if (actor.priorityZoneId === zone.zoneId) actor.priorityZoneId = null;
      this.cash += GAME.zoneCompleteBonus;
      this.events.emit('sfx:zoneComplete');
      this._spawnConfetti(zone.x, zone.y, 18);
      this._spawnFloatingText(zone.x, zone.rectY - 8, `${zone.name} Done! +$${GAME.zoneCompleteBonus}`, '#fde047');
      this.events.emit('hud:toast', `${zone.name} completed (+$${GAME.zoneCompleteBonus})`);
      this.events.emit('state:changed', this.getSnapshot());
    }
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
      if (zone.completed || zone.materialType !== materialType || !zone.wantsDropoff) continue;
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
