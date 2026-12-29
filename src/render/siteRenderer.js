import { PALETTE, GAME } from '../core/config.js';

/**
 * Shared site drawing helpers (delivery bay with animated supply truck & rounded rects).
 * Static terrain/structures live in backgroundRenderer.js; machinery lives in machineryRenderer.js.
 */
export function drawDeliveryBay(ctx, bay, state) {
  ctx.save();
  ctx.fillStyle = '#5c636c';
  roundRect(ctx, bay.x, bay.y, bay.width, bay.height, 8);
  ctx.fill();

  // Hazard border stripes
  ctx.strokeStyle = PALETTE.hazardYellow;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  roundRect(ctx, bay.x + 5, bay.y + 5, bay.width - 10, bay.height - 10, 5);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DELIVERY BAY', bay.x + bay.width * 0.5, bay.y + 24);

  // Restock countdown bar
  const ratio = Math.max(0, Math.min(1, 1 - state.restockTimer / GAME.autoRestockInterval));
  const barW = bay.width - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  roundRect(ctx, bay.x + 17, bay.y + bay.height - 20, barW, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#4ade80';
  roundRect(ctx, bay.x + 17, bay.y + bay.height - 20, barW * ratio, 8, 4);
  ctx.fill();

  // Animated supply truck when restocking
  if (state.truckActive) {
    const t = Math.max(0, Math.min(1, state.truckTimer / 2.6));
    const slide = t > 0.75 ? (1 - t) / 0.25 : t < 0.2 ? t / 0.2 : 1;
    const tx = bay.x - 120 + slide * 130;
    const ty = bay.y + 17;
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, tx + 4, ty + 6, 114, 48, 6);
    ctx.fill();
    // Bed with palletized load
    ctx.fillStyle = '#d9dee3';
    roundRect(ctx, tx, ty + 4, 76, 40, 4);
    ctx.fill();
    ctx.fillStyle = '#c78b47';
    ctx.fillRect(tx + 8, ty + 10, 26, 12);
    ctx.fillStyle = '#c8543d';
    ctx.fillRect(tx + 38, ty + 10, 26, 12);
    ctx.fillStyle = '#547da3';
    ctx.fillRect(tx + 10, ty + 26, 30, 12);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(tx + 44, ty + 26, 22, 12);
    // Cab
    ctx.fillStyle = '#f5b31a';
    roundRect(ctx, tx + 78, ty + 2, 34, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(tx + 94, ty + 7, 13, 34);
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
