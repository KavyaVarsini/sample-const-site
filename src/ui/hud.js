import { MATERIALS } from '../core/config.js';

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * DOM HUD controller subscribed to GameState snapshots and EventBus notifications.
 */
export class HUDController {
  constructor({ eventBus, actions }) {
    this.events = eventBus;
    this.actions = actions;
    this.toastTimer = 0;

    this.el = {
      siteCard: document.getElementById('hud-site-card'),
      statusPill: document.getElementById('hud-status-pill'),
      score: document.getElementById('hud-score'),
      crewChip: document.getElementById('hud-crew-chip'),
      siteName: document.getElementById('hud-site-name'),
      clock: document.getElementById('hud-clock'),
      phaseLabel: document.getElementById('hud-phase-label'),
      progressPct: document.getElementById('hud-progress-pct'),
      progressTrack: document.getElementById('hud-progress-bar-track'),
      progressFill: document.getElementById('hud-progress-fill'),
      cash: document.getElementById('hud-cash'),
      crew: document.getElementById('hud-crew'),
      matConcrete: document.getElementById('hud-mat-concrete'),
      matTimber: document.getElementById('hud-mat-timber'),
      matBrick: document.getElementById('hud-mat-brick'),
      matSteel: document.getElementById('hud-mat-steel'),
      matElectrical: document.getElementById('hud-mat-electrical'),
      matBtns: {
        concrete: document.getElementById('mat-btn-concrete'),
        brick: document.getElementById('mat-btn-brick'),
        steel: document.getElementById('mat-btn-steel'),
        electrical: document.getElementById('mat-btn-electrical'),
        timber: document.getElementById('mat-btn-timber'),
      },
      shortageBanner: document.getElementById('hud-shortage-banner'),
      objectiveBanner: document.getElementById('hud-objective'),
      objBadge: document.getElementById('obj-badge'),
      objText: document.getElementById('obj-text'),
      levelPills: Array.from(document.querySelectorAll('.level-pill')),
      hireBtn: document.getElementById('btn-hire'),
      hireTitle: document.getElementById('hire-title'),
      hireCost: document.getElementById('hire-cost'),
      deliveryBtn: document.getElementById('btn-delivery'),
      deliveryCost: document.getElementById('delivery-cost'),
      emergencyBtn: document.getElementById('btn-emergency'),
      resetBtn: document.getElementById('btn-reset'),
      speedBtn: document.getElementById('btn-speed'),
      audioBtn: document.getElementById('btn-audio'),
      pauseBtn: document.getElementById('btn-pause'),
      carryPill: document.getElementById('hud-carry-pill'),
      carryDot: document.getElementById('carry-dot'),
      carryLabel: document.getElementById('carry-label'),
      crewStrip: document.getElementById('crew-strip'),
      taskTracker: document.getElementById('task-tracker'),
      ttSummary: document.getElementById('tt-summary'),
      ttBlocked: document.getElementById('tt-blocked'),
      ttList: document.getElementById('tt-list'),
      workerInspector: document.getElementById('worker-inspector'),
      wiHat: document.getElementById('wi-hat'),
      wiName: document.getElementById('wi-name'),
      wiRole: document.getElementById('wi-role'),
      wiStatus: document.getElementById('wi-status-badge'),
      wiTask: document.getElementById('wi-task'),
      wiAutoBtn: document.getElementById('wi-auto-btn'),
      wiSpecialty: document.getElementById('wi-specialty'),
      wiSpeed: document.getElementById('wi-speed'),
      wiHauled: document.getElementById('wi-hauled'),
      wiHint: document.getElementById('wi-hint'),
      wiClose: document.getElementById('wi-close'),
      toast: document.getElementById('hud-toast'),
      overlayStart: document.getElementById('overlay-start'),
      overlayPause: document.getElementById('overlay-pause'),
      overlayComplete: document.getElementById('overlay-complete'),
      overlayGameover: document.getElementById('overlay-gameover'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverTasks: document.getElementById('gameover-tasks'),
      gameoverProgress: document.getElementById('gameover-progress'),
      gameoverCash: document.getElementById('gameover-cash'),
      gameoverCrew: document.getElementById('gameover-crew'),
      btnRetryLevel: document.getElementById('btn-retry-level'),
      btnGameoverL1: document.getElementById('btn-gameover-l1'),
      completeEyebrow: document.getElementById('complete-eyebrow'),
      completeTitle: document.getElementById('complete-title'),
      completeStars: document.getElementById('complete-stars'),
      completeScore: document.getElementById('complete-score'),
      completeNextNote: document.getElementById('complete-next-note'),
      completeTasks: document.getElementById('complete-tasks'),
      completeTime: document.getElementById('complete-time'),
      completeCash: document.getElementById('complete-cash'),
      completeCrew: document.getElementById('complete-crew'),
      btnStart: document.getElementById('btn-start'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnNextSite: document.getElementById('btn-next-site'),
      btnReplaySite: document.getElementById('btn-replay-site'),
    };

    this._bindButtons();
    this._bindEvents();
  }

  _bindButtons() {
    this.el.btnStart.addEventListener('click', () => this.actions.start());
    this.el.btnResume.addEventListener('click', () => this.actions.togglePause());
    this.el.btnPauseRestart.addEventListener('click', () => this.actions.restart());
    this.el.btnNextSite.addEventListener('click', () => this.actions.nextSite());
    this.el.btnReplaySite.addEventListener('click', () => this.actions.restart());
    this.el.btnRetryLevel.addEventListener('click', () => this.actions.restart());
    this.el.btnGameoverL1.addEventListener('click', () => this.actions.goToLevel(0));
    for (const pill of this.el.levelPills) {
      pill.addEventListener('click', () => {
        if (pill.disabled) return;
        const levelIndex = Number(pill.dataset.level) || 0;
        this.actions.selectLevel(levelIndex);
      });
    }

    this.el.hireBtn.addEventListener('click', () => this.actions.hireWorker());
    this.el.deliveryBtn.addEventListener('click', () => this.actions.orderSupply());
    if (this.el.emergencyBtn) {
      this.el.emergencyBtn.addEventListener('click', () => this.actions.orderEmergency());
    }
    this.el.resetBtn.addEventListener('click', () => this.actions.restart());
    this.el.pauseBtn.addEventListener('click', () => this.actions.togglePause());
    for (const [type, btn] of Object.entries(this.el.matBtns)) {
      if (btn) {
        btn.addEventListener('click', () => this.actions.orderMaterial(type));
      }
    }
    this._shortageTargetType = null;
    this.el.shortageBanner.addEventListener('click', () => {
      if (this._shortageTargetType) {
        this.actions.orderMaterial(this._shortageTargetType);
      }
    });
    this.el.wiClose.addEventListener('click', () => this.actions.clearSelection());
    this.el.wiAutoBtn.addEventListener('click', () => {
      if (this._selectedWorkerId !== null) {
        this.actions.unassignWorker(this._selectedWorkerId);
      }
    });
    this._selectedWorkerId = null;
    this.el.speedBtn.addEventListener('click', () => {
      const next = this.actions.toggleSpeed();
      this.el.speedBtn.textContent = `${next}x`;
      this.el.speedBtn.classList.toggle('is-active', next > 1);
    });
    this.el.audioBtn.addEventListener('click', () => {
      const enabled = this.actions.toggleAudio();
      this.el.audioBtn.textContent = enabled ? 'SFX' : 'OFF';
      this.el.audioBtn.setAttribute('aria-pressed', String(enabled));
      this.el.audioBtn.classList.toggle('is-active', !enabled);
    });
  }

  _bindEvents() {
    this.events.on('state:loaded', (snap) => this.sync(snap));
    this.events.on('state:changed', (snap) => this.sync(snap));
    this.events.on('state:complete', (snap) => this.sync(snap));
    this.events.on('state:gameover', (snap) => this.sync(snap));
    this.events.on('hud:toast', (msg) => this.showToast(msg));
  }

  sync(snap) {
    const pct = Math.round(snap.progress * 100);
    this.el.siteName.textContent = snap.siteName;
    if (snap.isTimed && typeof snap.timeRemaining === 'number') {
      this.el.clock.textContent = formatClock(snap.timeRemaining);
      this.el.clock.title = 'Time remaining';
      this.el.clock.classList.toggle('is-low', Boolean(snap.isLowTime));
      this.el.clock.classList.toggle('is-critical', Boolean(snap.isCriticalTime));
    } else {
      this.el.clock.textContent = formatClock(snap.elapsed);
      this.el.clock.title = 'Shift elapsed time';
      this.el.clock.classList.remove('is-low', 'is-critical');
    }
    this.el.phaseLabel.textContent = snap.phaseLabel;
    this.el.progressPct.textContent = `${pct}%`;
    this.el.progressFill.style.width = `${pct}%`;
    this.el.progressTrack.setAttribute('aria-valuenow', String(pct));

    if (this.el.siteCard) {
      this.el.siteCard.classList.toggle('is-urgent', Boolean(snap.mode === 'playing' && snap.isCriticalTime));
    }
    if (this.el.statusPill && snap.projectStatus) {
      this.el.statusPill.textContent = snap.projectStatus.label;
      this.el.statusPill.style.background = snap.projectStatus.color;
    }
    if (this.el.score && typeof snap.liveScore === 'number') {
      this.el.score.textContent = String(snap.liveScore);
    }
    if (this.el.crewChip && typeof snap.idleWorkers === 'number') {
      this.el.crewChip.title = `Crew: ${snap.crewCount} total • ${snap.idleWorkers} idle available`;
    }
    this.el.cash.textContent = `$${snap.cash}`;
    this.el.crew.textContent = String(snap.crewCount);

    this.el.matConcrete.textContent = String(snap.materials.concrete ?? 0);
    this.el.matTimber.textContent = String(snap.materials.timber ?? 0);
    this.el.matBrick.textContent = String(snap.materials.brick ?? 0);
    this.el.matSteel.textContent = String(snap.materials.steel ?? 0);
    if (this.el.matElectrical) {
      this.el.matElectrical.textContent = String(snap.materials.electrical ?? 0);
    }

    // Show only material chips relevant to the active site (keeps Level 1 clean)
    const available = Array.isArray(snap.availableMaterials) ? snap.availableMaterials : null;
    if (snap.materialInventory) {
      for (const [type, info] of Object.entries(snap.materialInventory)) {
        const btn = this.el.matBtns[type];
        if (!btn) continue;
        btn.classList.toggle('hidden', Boolean(available && !available.includes(type)));
        btn.classList.toggle('is-critical', info.isCritical);
        btn.classList.toggle('is-low', info.isLow);
        btn.title = `${info.label}: ${info.stock}/${info.maxStock} (need ${info.needed}) — Click to order +${info.orderQty} ($${info.orderCost})`;
      }
    }

    // Active guided objective banner
    if (snap.mode === 'playing' && snap.guidedObjective) {
      this.el.objectiveBanner.classList.remove('hidden');
      this.el.objBadge.textContent = snap.guidedObjective.stepLabel;
      this.el.objText.textContent = snap.guidedObjective.text;
    } else {
      this.el.objectiveBanner.classList.add('hidden');
    }

    // Surface shortage warning banner for critical/low materials
    const alerts = snap.materialAlerts || [];
    const critical = alerts.find((a) => a.isCritical) || alerts[0] || null;
    if (snap.mode === 'playing' && critical) {
      this._shortageTargetType = critical.id;
      this.el.shortageBanner.classList.remove('hidden');
      this.el.shortageBanner.textContent = critical.isCritical
        ? `⚠ SHORTAGE: ${critical.label} OUT (need ${critical.needed}) — Click to order +${critical.orderQty} ($${critical.orderCost})`
        : `⚠ LOW STOCK: ${critical.label} (${critical.stock} left) — Click to order +${critical.orderQty} ($${critical.orderCost})`;
    } else {
      this._shortageTargetType = null;
      this.el.shortageBanner.classList.add('hidden');
    }

    if (this.el.hireTitle) {
      const compactRole = (snap.nextHireRoleLabel || 'Worker').replace('General ', '');
      this.el.hireTitle.textContent =
        snap.crewCount >= 9 ? 'Crew Full' : `Hire ${compactRole}`;
    }
    this.el.hireCost.textContent = snap.crewCount >= 9 ? 'MAX' : `$${snap.hireCost}`;
    this.el.hireBtn.disabled = snap.mode !== 'playing' || !snap.canHire;
    this.el.deliveryCost.textContent = `$${snap.deliveryCost}`;
    this.el.deliveryBtn.disabled = snap.mode !== 'playing' || !snap.canOrder;

    // Compact quick-select crew strip & construction task tracker
    this._renderCrewStrip(snap);
    this._renderTaskTracker(snap);

    // Selected worker inspector card
    if (snap.selectedWorker && snap.mode === 'playing') {
      const w = snap.selectedWorker;
      this._selectedWorkerId = w.id;
      this.el.workerInspector.classList.remove('hidden');
      this.el.wiHat.style.background = w.hatColor;
      this.el.wiName.textContent = w.name;
      this.el.wiRole.textContent = w.isPinned ? `${w.roleLabel} • PINNED` : w.roleLabel;
      this.el.wiStatus.textContent = w.statusLabel;
      this.el.wiStatus.style.background = w.statusColor;
      this.el.wiTask.textContent = w.taskText;
      this.el.wiAutoBtn.classList.toggle('hidden', w.isPlayer || !w.isPinned);
      this.el.wiSpecialty.textContent = w.specialtyLabel;
      this.el.wiSpeed.textContent = w.speedLabel;
      this.el.wiHauled.textContent = String(w.deliveriesCompleted);
      this.el.wiHint.innerHTML = w.isPlayer
        ? 'Use <kbd>WASD</kbd>/<kbd>Arrows</kbd> or click ground • <kbd>Tab</kbd> cycle'
        : 'Drag onto zone or click zone to assign • <kbd>Right-Click</kbd> clear';
    } else {
      this._selectedWorkerId = null;
      this.el.workerInspector.classList.add('hidden');
    }

    // Carry status pill
    if (snap.carrying && MATERIALS[snap.carrying]) {
      const mat = MATERIALS[snap.carrying];
      this.el.carryPill.classList.remove('hidden');
      this.el.carryDot.className = `mat-dot dot-${mat.id}`;
      this.el.carryLabel.textContent = `Carrying ${mat.label} — drop at blue zone`;
    } else {
      this.el.carryPill.classList.add('hidden');
    }

    // Update sequential level unlock & completion badges on selector pills
    if (snap.progression && Array.isArray(snap.progression.levels)) {
      for (const pill of this.el.levelPills) {
        const idx = Number(pill.dataset.level);
        const info = snap.progression.levels[idx];
        if (!info) continue;
        pill.disabled = !info.unlocked;
        pill.classList.toggle('is-locked', !info.unlocked);
        pill.classList.toggle('is-completed', info.completed);
        pill.classList.toggle('is-active', snap.siteIndex === idx);
        const baseLabel = pill.dataset.baseLabel || pill.textContent.replace(/\s*(✓|🔒)$/, '');
        pill.dataset.baseLabel = baseLabel;
        if (!info.unlocked) {
          pill.textContent = `${baseLabel} 🔒`;
          pill.title = `Complete Level ${idx} to unlock`;
        } else if (info.completed) {
          pill.textContent = `${baseLabel} ✓`;
          pill.title = `Best: ${formatClock(info.bestTime)} • $${info.bestCash} (${info.completions}x)`;
        } else {
          pill.textContent = baseLabel;
          pill.title = `Play ${info.name}`;
        }
      }
    }

    // Overlays
    this.el.overlayStart.classList.toggle('hidden', snap.mode !== 'title');
    this.el.overlayPause.classList.toggle('hidden', snap.mode !== 'paused');
    this.el.overlayComplete.classList.toggle('hidden', snap.mode !== 'complete');
    this.el.overlayGameover.classList.toggle('hidden', snap.mode !== 'gameover');

    this.el.pauseBtn.setAttribute('aria-pressed', String(snap.mode === 'paused'));
    this.el.pauseBtn.classList.toggle('is-active', snap.mode === 'paused');

    if (snap.mode === 'gameover') {
      const done = snap.taskSummary ? `${snap.taskSummary.completed}/${snap.taskSummary.total}` : '0/0';
      this.el.gameoverTitle.textContent = `LEVEL ${snap.levelNumber} FAILED`;
      this.el.gameoverTasks.textContent = done;
      this.el.gameoverProgress.textContent = `${pct}%`;
      this.el.gameoverCash.textContent = `$${snap.cash}`;
      this.el.gameoverCrew.textContent = String(snap.crewCount);
    }

    if (snap.mode === 'complete') {
      const done = snap.taskSummary ? `${snap.taskSummary.completed}/${snap.taskSummary.total}` : 'ALL';
      const levels = snap.progression?.levels || [];
      const totalCampaignScore = levels.reduce((sum, l) => sum + (l.bestScore || 0), 0);
      const totalCampaignStars = levels.reduce((sum, l) => sum + (l.bestStars || 0), 0);
      const maxCampaignStars = levels.length * 3;
      const isCampaignEnd = !snap.hasNextLevel;
      this.el.completeEyebrow.textContent = isCampaignEnd
        ? 'CAMPAIGN COMPLETE'
        : snap.isTraining
          ? 'TRAINING COMPLETE'
          : 'INSPECTION PASSED';
      this.el.completeTitle.textContent = isCampaignEnd
        ? 'GRAND VICTORY'
        : `LEVEL ${snap.levelNumber} COMPLETE`;
      if (snap.score) {
        this.el.completeStars.textContent = snap.score.starString;
        this.el.completeScore.textContent = isCampaignEnd
          ? `Stage: ${snap.score.total} • Campaign: ${totalCampaignScore} (${totalCampaignStars}/${maxCampaignStars}★)`
          : `Score: ${snap.score.total}`;
      }
      this.el.completeNextNote.textContent = snap.hasNextLevel
        ? `Next: ${snap.nextSiteName}`
        : 'All construction stages conquered! Replay any level from the menu.';
      this.el.btnNextSite.textContent = snap.hasNextLevel ? 'Next Level' : 'Replay Campaign';
      this.el.completeTasks.textContent = done;
      this.el.completeTime.textContent = formatClock(snap.elapsed);
      this.el.completeCash.textContent = `$${snap.cash}`;
      this.el.completeCrew.textContent = String(snap.crewCount);
    }
  }

  _renderTaskTracker(snap) {
    const panel = this.el.taskTracker;
    const list = this.el.ttList;
    if (!panel || !list) return;
    if (snap.mode !== 'playing' || !Array.isArray(snap.tasks)) {
      panel.classList.add('hidden');
      this._lastTaskSig = '';
      return;
    }

    panel.classList.remove('hidden');
    if (snap.taskSummary) {
      this.el.ttSummary.textContent = `${snap.taskSummary.completed}/${snap.taskSummary.total}`;
      const blocked = snap.taskSummary.blocked;
      this.el.ttBlocked.classList.toggle('hidden', blocked === 0);
      this.el.ttBlocked.textContent = `${blocked} BLOCKED`;
    }

    const sig = snap.tasks
      .map(
        (t) =>
          `${t.id}:${t.delivered}:${Math.round(t.progress * 100)}:${t.statusState}:${t.statusReason}:${t.activeWorkers}:${t.hasRequiredRole ? 1 : 0}:${t.hasMinWorkers ? 1 : 0}`
      )
      .join('|');
    if (this._lastTaskSig === sig) return;
    this._lastTaskSig = sig;

    list.innerHTML = '';
    for (const t of snap.tasks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = t.completed;
      btn.className = `tt-row is-${t.statusState}`;
      btn.title = t.completed
        ? `${t.name} completed`
        : `Click to assign selected worker to ${t.name}`;

      const pct = Math.round(t.progress * 100);
      const crewClass = t.hasMinWorkers ? 'is-met' : 'is-missing';
      const matChips = Array.isArray(t.materials) && t.materials.length > 0
        ? t.materials
            .map((m) => {
              const cls = m.complete ? 'is-met' : m.delivered > 0 ? '' : 'is-missing';
              return `<span class="tt-req ${cls}">${m.short} ${m.delivered}/${m.required}</span>`;
            })
            .join('')
        : `<span class="tt-req">${t.materialShort} ${t.delivered}/${t.required}</span>`;
      const roleChip = t.requiredRoleShort
        ? `<span class="tt-req ${t.hasRequiredRole ? 'is-met' : 'is-missing'}">${t.requiredRoleShort}</span>`
        : '';

      btn.innerHTML =
        `<div class="tt-row-top">` +
        `<span class="tt-name">${t.name}</span>` +
        `<span class="tt-badge" style="background:${t.statusColor}">${t.completed ? 'DONE' : t.statusReason}</span>` +
        `</div>` +
        `<div class="tt-reqs">` +
        matChips +
        `<span class="tt-req ${crewClass}">CREW ${t.activeWorkers}/${t.requiredWorkers}</span>` +
        roleChip +
        `</div>` +
        `<div class="tt-bar"><div class="tt-bar-fill" style="width:${pct}%;background:${t.completed ? '#22c55e' : t.statusColor}"></div></div>`;

      btn.addEventListener('click', (e) => {
        if (t.completed) return;
        if (e.shiftKey) {
          this.actions.togglePriority(t.id);
        } else {
          this.actions.assignSelectedToZone(t.id);
        }
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!t.completed) this.actions.togglePriority(t.id);
      });
      list.appendChild(btn);
    }
  }

  _renderCrewStrip(snap) {
    const strip = this.el.crewStrip;
    if (!strip) return;
    if (snap.mode !== 'playing' || !Array.isArray(snap.crewSummary)) {
      this._lastCrewSig = '';
      strip.innerHTML = '';
      return;
    }

    const sig = snap.crewSummary
      .map((c) => `${c.id}:${c.name}:${c.statusColor}:${c.selected ? 1 : 0}:${c.pinned ? 1 : 0}`)
      .join('|');
    if (this._lastCrewSig === sig) return;
    this._lastCrewSig = sig;

    strip.innerHTML = '';
    for (const c of snap.crewSummary) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `crew-chip${c.selected ? ' is-selected' : ''}`;
      btn.title = `${c.name} (${c.shortLabel}) — ${c.statusLabel}${c.pinned ? ' • Pinned' : ''}`;
      btn.innerHTML =
        `<span class="crew-chip-hat" style="background:${c.hatColor}"></span>` +
        `<span>${c.name}</span>` +
        `<span class="crew-chip-role">${c.shortLabel}</span>` +
        `<span class="crew-chip-status" style="background:${c.statusColor}"></span>`;
      btn.addEventListener('click', () => {
        if (c.selected) {
          this.actions.clearSelection();
        } else {
          this.actions.selectWorker(c.id);
        }
      });
      strip.appendChild(btn);
    }
  }

  updateClock(elapsed) {
    this.el.clock.textContent = formatClock(elapsed);
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.setAttribute('aria-hidden', 'false');
    this.el.toast.classList.add('visible');
    this.toastTimer = 2.4;
  }

  tick(realDt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= realDt;
      if (this.toastTimer <= 0) {
        this.el.toast.classList.remove('visible');
        this.el.toast.setAttribute('aria-hidden', 'true');
      }
    }
  }
}
