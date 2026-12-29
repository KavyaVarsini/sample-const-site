/**
 * Unified keyboard and pointer input handler mapped to world coordinates.
 * Supports distinct click, drag-start, drag-move, drop, and right-click cancel
 * events for intuitive mouse-based worker allocation alongside WASD movement.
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

    // Pointer gesture queues
    this.clickQueued = null;
    this.pointerDownQueued = null;
    this.pointerUpQueued = null;
    this.rightClickQueued = false;
    this.isPointerDown = false;
    this.pointerDownPos = null;
    this.isDragging = false;
    this.dragThreshold = 8;

    this.pointerTarget = null;
    this.pointerWorld = null;
    this._enabled = true;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onContextMenu = this._onContextMenu.bind(this);
    this._onBlur = this._onBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
  }

  setEnabled(enabled) {
    this._enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.pointerTarget = null;
      this.interactQueued = false;
      this.clickQueued = null;
      this.pointerDownQueued = null;
      this.pointerUpQueued = null;
      this.rightClickQueued = false;
      this.isPointerDown = false;
      this.isDragging = false;
      this.pointerDownPos = null;
    }
  }

  setCursor(cursorStyle) {
    if (this.canvas.style.cursor !== cursorStyle) {
      this.canvas.style.cursor = cursorStyle;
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

  consumePointerDown() {
    const pt = this.pointerDownQueued;
    this.pointerDownQueued = null;
    return pt;
  }

  consumePointerUp() {
    const evt = this.pointerUpQueued;
    this.pointerUpQueued = null;
    return evt;
  }

  consumeRightClick() {
    if (!this.rightClickQueued) return false;
    this.rightClickQueued = false;
    return true;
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
    if (!this._enabled) return;
    if (event.button === 2) {
      this.rightClickQueued = true;
      return;
    }
    if (event.button !== 0) return;

    const worldPt = this._clientToWorld(event.clientX, event.clientY);
    this.pointerWorld = worldPt;
    this.isPointerDown = true;
    this.pointerDownPos = worldPt;
    this.isDragging = false;
    this.pointerDownQueued = worldPt;
  }

  _onPointerMove(event) {
    const worldPt = this._clientToWorld(event.clientX, event.clientY);
    this.pointerWorld = worldPt;
    if (this.isPointerDown && this.pointerDownPos) {
      const dist = Math.hypot(
        worldPt.x - this.pointerDownPos.x,
        worldPt.y - this.pointerDownPos.y
      );
      if (dist >= this.dragThreshold) {
        this.isDragging = true;
      }
    }
  }

  _onPointerUp(event) {
    if (event.button !== 0 || !this.isPointerDown) return;
    const worldPt = this._clientToWorld(event.clientX, event.clientY);
    const wasDrag = this.isDragging;
    this.isPointerDown = false;
    this.isDragging = false;
    this.pointerDownPos = null;
    this.pointerWorld = worldPt;

    if (!this._enabled) return;
    this.pointerUpQueued = { point: worldPt, wasDrag };
    if (!wasDrag) {
      this.clickQueued = worldPt;
    }
  }

  _onContextMenu(event) {
    if (!this._enabled) return;
    event.preventDefault();
  }

  _onBlur() {
    this.keys.clear();
    this.isPointerDown = false;
    this.isDragging = false;
    this.pointerDownPos = null;
  }
}
