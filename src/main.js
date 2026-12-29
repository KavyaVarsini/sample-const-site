import { EventBus } from './core/eventBus.js';
import { GameLoop } from './core/gameLoop.js';
import { InputController } from './core/input.js';
import { AudioManager } from './core/audio.js';
import { GameState } from './world/gameState.js';
import { Renderer } from './render/renderer.js';
import { HUDController } from './ui/hud.js';

/**
 * Application bootstrap wiring together simulation, renderer, input, audio, and HUD.
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('Game canvas element (#game-canvas) was not found.');
  }

  const events = new EventBus();
  const audio = new AudioManager();
  const state = new GameState(events);
  const renderer = new Renderer(canvas);
  const input = new InputController(canvas, () => renderer.getTransform());

  // Wire synthesized SFX events
  events.on('sfx:pickup', () => audio.playPickup());
  events.on('sfx:drop', () => audio.playDrop());
  events.on('sfx:hammer', () => audio.playHammer());
  events.on('sfx:zoneComplete', () => audio.playZoneComplete());
  events.on('sfx:cash', () => audio.playCash());
  events.on('sfx:assign', () => audio.playAssign());
  events.on('sfx:invalid', () => audio.playInvalid());
  events.on('sfx:siteComplete', () => audio.playSiteComplete());

  let speedMultiplier = 1;
  let hudSyncAccum = 0;

  const loop = new GameLoop({
    update(simDt, realDt) {
      if (input.consumePause()) {
        state.togglePause();
        loop.setPaused(state.mode !== 'playing');
        input.setEnabled(state.mode === 'playing');
      }

      state.update(simDt, realDt, input);
      hud.tick(realDt);

      // Periodic lightweight HUD sync for smooth progress bars & shift clock
      hudSyncAccum += realDt;
      if (hudSyncAccum >= 0.14 && state.mode === 'playing') {
        hudSyncAccum = 0;
        hud.sync(state.getSnapshot());
      }
    },
    render() {
      renderer.render(state, input);
    },
  });

  const actions = {
    start() {
      audio.unlock();
      state.startGame();
      input.setEnabled(true);
      loop.setPaused(false);
    },
    selectLevel(levelIndex) {
      audio.unlock();
      input.clearPointerTarget();
      state.loadSite(levelIndex, 'title');
    },
    goToLevel(levelIndex) {
      audio.unlock();
      input.clearPointerTarget();
      state.loadSite(levelIndex, 'playing');
      input.setEnabled(true);
      loop.setPaused(false);
    },
    togglePause() {
      audio.unlock();
      if (state.mode === 'title' || state.mode === 'complete') return;
      state.togglePause();
      const active = state.mode === 'playing';
      input.setEnabled(active);
      loop.setPaused(!active);
    },
    restart() {
      audio.unlock();
      input.clearPointerTarget();
      state.loadSite(state.siteIndex, 'playing');
      input.setEnabled(true);
      loop.setPaused(false);
      hud.showToast('Site reset — ready to build');
    },
    nextSite() {
      audio.unlock();
      input.clearPointerTarget();
      state.loadSite(state.siteIndex + 1, 'playing');
      input.setEnabled(true);
      loop.setPaused(false);
      hud.showToast(`Loaded ${state.site.name}`);
    },
    hireWorker() {
      audio.unlock();
      state.hireWorker();
    },
    orderSupply() {
      audio.unlock();
      state.orderSupply(false);
    },
    orderMaterial(type) {
      audio.unlock();
      state.orderMaterial(type);
    },
    orderEmergency() {
      audio.unlock();
      state.orderEmergencySupply();
    },
    togglePriority(zoneId) {
      audio.unlock();
      state.toggleZonePriority(zoneId);
    },
    clearSelection() {
      state.clearSelection();
    },
    selectWorker(workerId) {
      audio.unlock();
      state.selectWorker(workerId);
    },
    unassignWorker(workerId) {
      audio.unlock();
      state.unassignWorker(workerId);
    },
    assignSelectedToZone(zoneId) {
      audio.unlock();
      const worker = state.getSelectedWorker();
      if (!worker || worker.isPlayer) {
        hud.showToast('Select an AI worker first to assign a task');
        return;
      }
      const zone = state.zones.find((z) => z.zoneId === zoneId);
      if (zone) {
        state.assignWorkerToZone(worker, zone);
      }
    },
    toggleSpeed() {
      speedMultiplier = speedMultiplier === 1 ? 2 : 1;
      loop.setSpeed(speedMultiplier);
      return speedMultiplier;
    },
    toggleAudio() {
      audio.unlock();
      return audio.toggle();
    },
  };

  const hud = new HUDController({ eventBus: events, actions });
  hud.sync(state.getSnapshot());

  // Unlock Web Audio on first pointer/key gesture anywhere
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  input.setEnabled(false);
  loop.start();

  // Expose minimal read-only debug handle for inspection
  window.__SITEWORKS__ = { state, renderer, loop };
}

bootstrap();
