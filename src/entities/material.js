import { Entity } from './entity.js';
import { MATERIALS } from '../core/config.js';

/**
 * Pallet / stockpile of a construction material inside the yard.
 * Workers and the player pick units up from pallets and carry them to build zones.
 */
export class MaterialPallet extends Entity {
  constructor({ type, x, y, quantity = 6, maxQuantity = 10, label = '' }) {
    super(x, y);
    this.type = type;
    this.quantity = quantity;
    this.maxQuantity = maxQuantity;
    this.label = label || MATERIALS[type].label;
    this.width = 66;
    this.height = 50;
    this.radius = 36;
    this.pulseTimer = 0;
    this.reservedBy = new Set();
  }

  get meta() {
    return MATERIALS[this.type];
  }

  availableCount() {
    return Math.max(0, this.quantity - this.reservedBy.size);
  }

  canReserve() {
    return this.availableCount() > 0;
  }

  reserve(workerId) {
    if (!this.canReserve()) return false;
    this.reservedBy.add(workerId);
    return true;
  }

  release(workerId) {
    this.reservedBy.delete(workerId);
  }

  takeOne(workerId = null) {
    if (workerId !== null) {
      this.reservedBy.delete(workerId);
    }
    if (this.quantity <= 0) return null;
    this.quantity -= 1;
    this.pulseTimer = 0.25;
    return this.type;
  }

  isLow() {
    return this.quantity > 0 && this.quantity <= this.meta.lowThreshold;
  }

  isEmpty() {
    return this.quantity <= 0;
  }

  restock(amount) {
    const added = Math.min(amount, this.maxQuantity - this.quantity);
    this.quantity += added;
    if (added > 0) {
      this.pulseTimer = 0.35;
    }
    return added;
  }

  update(dt) {
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    }
  }
}
