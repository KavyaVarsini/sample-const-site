/**
 * Unified keyboard and pointer input handler mapped to world coordinates.
 * Exposes separate click consumption so clicking a worker selects them cleanly
 * without unintentionally moving the player Foreman.
 */
export class InputController {
  constructor(canvas, getTransform) {
    this.canvas = canvas;
    this.getTransform = getTransform;
    this.keys = new Set();
    this.interactQueued = false;
    this.pauseQueued = false;
    this.clearSelectionQueued = false;
    this.cycleWorkerQueued = false;
    this.clickQueued = null;
    this.pointerTarget = null;
    this.pointerWorld = null;
    this._enabled = true;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onBlur = this._onBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('pointerdown', this._onPointerDown);
    canvas.addEventListener('pointermove', this._onPointerMove);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
  }

  setEnabled(enabled) {
    this._enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.pointerTarget = null;
      this.interactQueued = false;
      this.clickQueued = null;
    }
  }

  getMoveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    if (x !== 0 || y !== 0) {
      // Manual keyboard steering overrides click-to-move destination.
      this.pointerTarget = null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len, active: true };
    }
    return { x: 0, y: 0, active: false };
  }

  consumeInteract() {
    if (!this.interactQueued) return false;
    this.interactQueued = false;
    return true;
  }

  consumePause() {
    if (!this.pauseQueued) return false;
    this.pauseQueued = false;
    return true;
  }

  consumeClick() {
    const pt = this.clickQueued;
    this.clickQueued = null;
    return pt;
  }

  consumeClearSelection() {
    if (!this.clearSelectionQueued) return false;
    this.clearSelectionQueued = false;
    return true;
  }

  consumeCycleWorker() {
    if (!this.cycleWorkerQueued) return false;
    this.cycleWorkerQueued = false;
    return true;
  }

  setPointerTarget(worldPt) {
    this.pointerTarget = worldPt;
  }

  clearPointerTarget() {
    this.pointerTarget = null;
  }

  _clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const { offsetX, offsetY, scale } = this.getTransform();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - offsetX) / scale,
      y: (cy - offsetY) / scale,
    };
  }

  _onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === 'KeyP' && !event.repeat) {
      this.pauseQueued = true;
      return;
    }
    if (event.code === 'Escape' && !event.repeat) {
      this.clearSelectionQueued = true;
      return;
    }
    if (!this._enabled) return;

    if (event.code === 'Tab' && !event.repeat) {
      this.cycleWorkerQueued = true;
      return;
    }

    this.keys.add(event.code);
    if ((event.code === 'KeyE' || event.code === 'Space') && !event.repeat) {
      this.interactQueued = true;
    }
  }

  _onKeyUp(event) {
    this.keys.delete(event.code);
  }

  _onPointerDown(event) {
    if (!this._enabled || event.button !== 0) return;
    const worldPt = this._clientToWorld(event.clientX, event.clientY);
    this.pointerWorld = worldPt;
    this.clickQueued = worldPt;
  }

  _onPointerMove(event) {
    this.pointerWorld = this._clientToWorld(event.clientX, event.clientY);
  }

  _onBlur() {
    this.keys.clear();
  }
}
