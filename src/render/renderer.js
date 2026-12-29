import { WORLD } from '../core/config.js';
import { createSitePatterns } from './textures.js';
import { drawSiteGround, drawTowerCrane } from './siteRenderer.js';
import {
  drawBuildZones,
  drawPallets,
  drawPointerMarker,
  drawWorkers,
  drawEffects,
} from './entityRenderer.js';

/**
 * Orchestrates responsive DPR-aware Canvas2D sizing and layered scene rendering.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.patterns = createSitePatterns(this.ctx);
    this.transform = { scale: 1, offsetX: 0, offsetY: 0, width: 1280, height: 760 };
    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
  }

  getTransform() {
    return this.transform;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.min(width / WORLD.width, height / WORLD.height);
    const offsetX = (width - WORLD.width * scale) * 0.5;
    const offsetY = (height - WORLD.height * scale) * 0.5;
    this.transform = { scale, offsetX, offsetY, width, height };
  }

  render(state, input) {
    const { ctx } = this;
    const { scale, offsetX, offsetY, width, height } = this.transform;

    // Warm dark backdrop fills any letterbox bands seamlessly
    ctx.fillStyle = '#253122';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Clip to logical world frame
    ctx.beginPath();
    ctx.rect(0, 0, WORLD.width, WORLD.height);
    ctx.clip();

    drawSiteGround(ctx, state, this.patterns);
    drawBuildZones(ctx, state);
    drawPallets(ctx, state);
    drawPointerMarker(ctx, input, state);
    drawWorkers(ctx, state);
    drawTowerCrane(ctx, state);
    drawEffects(ctx, state);

    ctx.restore();
  }
}
