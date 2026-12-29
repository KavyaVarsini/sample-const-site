import { WORLD } from '../core/config.js';
import { createSitePatterns } from './textures.js';
import { BackgroundLayer } from './backgroundRenderer.js';
import { drawDeliveryBay } from './siteRenderer.js';
import {
  drawMachinery,
  drawBlockers,
  drawTowerCrane,
  drawAmbientEnvironment,
} from './machineryRenderer.js';
import {
  drawBuildZones,
  drawPallets,
  drawPointerMarker,
  drawWorkers,
  drawGuidedIndicator,
  drawEffects,
} from './entityRenderer.js';

/**
 * Orchestrates responsive DPR-aware Canvas2D sizing (via ResizeObserver) and
 * an organized multi-layer rendering pipeline:
 *   Layer 0: Offscreen-cached static terrain, zones, roads, fences & structures
 *   Layer 1: Delivery bay & animated supply truck
 *   Layer 2: Blueprint build zones & material yard pallets
 *   Layer 3: Animated heavy machinery & ground pointer marker
 *   Layer 4: Depth-sorted crew workers & player foreman
 *   Layer 5: Overhead sweeping tower crane & hook shadow
 *   Layer 6: Ambient atmosphere (beacons, windsock, road traffic, clouds, dust)
 *   Layer 7: Gameplay particles & floating text popups
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.patterns = createSitePatterns(this.ctx);
    this.background = new BackgroundLayer(this.patterns);
    this.transform = { scale: 1, offsetX: 0, offsetY: 0, width: WORLD.width, height: WORLD.height };

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);

    this._resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(this._onResize);
      this._resizeObserver.observe(canvas.parentElement);
    }

    this.resize();
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  getTransform() {
    return this.transform;
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Preserve full playable world inside any aspect ratio with crisp centering.
    const scale = Math.min(width / WORLD.width, height / WORLD.height);
    const offsetX = (width - WORLD.width * scale) * 0.5;
    const offsetY = (height - WORLD.height * scale) * 0.5;
    this.transform = { scale, offsetX, offsetY, width, height };
  }

  render(state, input) {
    const { ctx } = this;
    const { scale, offsetX, offsetY, width, height } = this.transform;

    // Seamless lawn-tinted backdrop fills any aspect-ratio margin
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#364d2d');
    bgGrad.addColorStop(1, '#263422');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Clip to logical world frame
    ctx.beginPath();
    ctx.rect(0, 0, WORLD.width, WORLD.height);
    ctx.clip();

    // Subtle outer frame polish
    this.background.draw(ctx, state.site);     // Layer 0
    drawDeliveryBay(ctx, state.site.deliveryBay, state); // Layer 1
    drawBuildZones(ctx, state);                // Layer 2a
    drawPallets(ctx, state);                   // Layer 2b
    drawMachinery(ctx, state);                 // Layer 3a
    drawBlockers(ctx, state);                  // Layer 3b
    drawPointerMarker(ctx, input, state);      // Layer 3c
    drawWorkers(ctx, state);                   // Layer 4
    drawTowerCrane(ctx, state);                // Layer 5
    drawAmbientEnvironment(ctx, state);        // Layer 6
    drawGuidedIndicator(ctx, state);           // Layer 7a (training guidance)
    drawEffects(ctx, state);                   // Layer 7b

    // Subtle warm sunlit vignette to frame the site diorama cleanly
    const vig = ctx.createRadialGradient(
      WORLD.width * 0.5,
      WORLD.height * 0.45,
      WORLD.width * 0.32,
      WORLD.width * 0.5,
      WORLD.height * 0.5,
      WORLD.width * 0.66
    );
    vig.addColorStop(0, 'rgba(255, 248, 224, 0)');
    vig.addColorStop(1, 'rgba(18, 26, 20, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.restore();
  }
}
