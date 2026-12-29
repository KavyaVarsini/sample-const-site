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
      hireBtn: document.getElementById('btn-hire'),
      hireTitle: document.getElementById('hire-title'),
      hireCost: document.getElementById('hire-cost'),
      deliveryBtn: document.getElementById('btn-delivery'),
      deliveryCost: document.getElementById('delivery-cost'),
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
      completeTitle: document.getElementById('complete-title'),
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

    this.el.hireBtn.addEventListener('click', () => this.actions.hireWorker());
    this.el.deliveryBtn.addEventListener('click', () => this.actions.orderSupply());
    this.el.resetBtn.addEventListener('click', () => this.actions.restart());
    this.el.pauseBtn.addEventListener('click', () => this.actions.togglePause());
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
    this.events.on('hud:toast', (msg) => this.showToast(msg));
  }

  sync(snap) {
    const pct = Math.round(snap.progress * 100);
    this.el.siteName.textContent = snap.siteName;
    this.el.clock.textContent = formatClock(snap.elapsed);
    this.el.phaseLabel.textContent = snap.phaseLabel;
    this.el.progressPct.textContent = `${pct}%`;
    this.el.progressFill.style.width = `${pct}%`;
    this.el.progressTrack.setAttribute('aria-valuenow', String(pct));

    this.el.cash.textContent = `$${snap.cash}`;
    this.el.crew.textContent = String(snap.crewCount);

    this.el.matConcrete.textContent = String(snap.materials.concrete ?? 0);
    this.el.matTimber.textContent = String(snap.materials.timber ?? 0);
    this.el.matBrick.textContent = String(snap.materials.brick ?? 0);
    this.el.matSteel.textContent = String(snap.materials.steel ?? 0);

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

    // Overlays
    this.el.overlayStart.classList.toggle('hidden', snap.mode !== 'title');
    this.el.overlayPause.classList.toggle('hidden', snap.mode !== 'paused');
    this.el.overlayComplete.classList.toggle('hidden', snap.mode !== 'complete');

    this.el.pauseBtn.setAttribute('aria-pressed', String(snap.mode === 'paused'));
    this.el.pauseBtn.classList.toggle('is-active', snap.mode === 'paused');

    if (snap.mode === 'complete') {
      this.el.completeTitle.textContent = 'SITE COMPLETE';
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
      this.el.ttBlocked.textContent = `${blocked} WAIT`;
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
      const matClass = t.delivered >= t.required ? 'is-met' : t.delivered > 0 ? '' : 'is-missing';
      const crewClass = t.hasMinWorkers ? 'is-met' : 'is-missing';
      const roleChip = t.requiredRoleShort
        ? `<span class="tt-req ${t.hasRequiredRole ? 'is-met' : 'is-missing'}">${t.requiredRoleShort}</span>`
        : '';

      btn.innerHTML =
        `<div class="tt-row-top">` +
        `<span class="tt-name">${t.name}</span>` +
        `<span class="tt-badge" style="background:${t.statusColor}">${t.completed ? 'DONE' : t.statusReason}</span>` +
        `</div>` +
        `<div class="tt-reqs">` +
        `<span class="tt-req ${matClass}">${t.materialShort} ${t.delivered}/${t.required}</span>` +
        `<span class="tt-req ${crewClass}">CREW ${t.activeWorkers}/${t.requiredWorkers}</span>` +
        roleChip +
        `</div>` +
        `<div class="tt-bar"><div class="tt-bar-fill" style="width:${pct}%;background:${t.completed ? '#22c55e' : t.statusColor}"></div></div>`;

      btn.addEventListener('click', () => {
        if (!t.completed) {
          this.actions.assignSelectedToZone(t.id);
        }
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
