import { WORLD, PALETTE, GAME } from '../core/config.js';

/**
 * Draws the static and ambient environment of the construction site:
 * terrain, perimeter road, gravel material yard, fencing, office trailer,
 * delivery bay (with animated truck), props, and overhead tower crane.
 */
export function drawSiteGround(ctx, state, patterns) {
  const { site } = state;

  // Outer grass lawn
  ctx.fillStyle = patterns.grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Access road along the left/bottom border
  ctx.fillStyle = PALETTE.roadAsphalt;
  ctx.fillRect(0, WORLD.height - 62, WORLD.width, 62);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height - 62);
  ctx.lineTo(WORLD.width, WORLD.height - 62);
  ctx.stroke();

  // Dashed lane divider
  ctx.save();
  ctx.strokeStyle = PALETTE.roadStripe;
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height - 31);
  ctx.lineTo(WORLD.width, WORLD.height - 31);
  ctx.stroke();
  ctx.restore();

  // Main graded construction earth pad
  const padX = 46;
  const padY = 44;
  const padW = WORLD.width - 92;
  const padH = WORLD.height - 118;

  ctx.save();
  ctx.fillStyle = 'rgba(20, 22, 18, 0.2)';
  roundRect(ctx, padX + 5, padY + 6, padW, padH, 16);
  ctx.fill();

  ctx.fillStyle = patterns.dirt;
  roundRect(ctx, padX, padY, padW, padH, 16);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#9a7e56';
  ctx.stroke();
  ctx.restore();

  // West gravel staging yard for material pallets
  ctx.save();
  ctx.fillStyle = patterns.gravel;
  roundRect(ctx, 72, 190, 178, 456, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 79, 89, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Yard label stenciled on gravel
  ctx.fillStyle = 'rgba(42, 48, 56, 0.55)';
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MATERIAL YARD', 161, 212);
  ctx.restore();

  // Subtle concrete pad grid under the main build area
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 74, 48, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 320; x <= 1080; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 120);
    ctx.lineTo(x, 640);
    ctx.stroke();
  }
  for (let y = 120; y <= 640; y += 64) {
    ctx.beginPath();
    ctx.moveTo(320, y);
    ctx.lineTo(1080, y);
    ctx.stroke();
  }
  ctx.restore();

  // Tire haul path linking yard to construction area
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 102, 66, 0.24)';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(260, 400);
  ctx.lineTo(420, 400);
  ctx.stroke();
  ctx.restore();

  drawDeliveryBay(ctx, site.deliveryBay, state);
  drawPerimeterFence(ctx, padX, padY, padW, padH);
  drawOfficeTrailer(ctx, site.office);
  drawProps(ctx, site.props);
}

function drawDeliveryBay(ctx, bay, state) {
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

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DELIVERY BAY', bay.x + bay.width * 0.5, bay.y + 24);

  // Restock countdown bar
  const ratio = Math.max(0, Math.min(1, 1 - state.restockTimer / GAME.autoRestockInterval));
  const barW = bay.width - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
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
    const ty = bay.y + 18;
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, tx + 4, ty + 6, 114, 48, 6);
    ctx.fill();
    // Bed
    ctx.fillStyle = '#d9dee3';
    roundRect(ctx, tx, ty + 4, 76, 40, 4);
    ctx.fill();
    ctx.fillStyle = '#c78b47';
    ctx.fillRect(tx + 8, ty + 10, 26, 12);
    ctx.fillStyle = '#c8543d';
    ctx.fillRect(tx + 38, ty + 10, 26, 12);
    ctx.fillStyle = '#547da3';
    ctx.fillRect(tx + 12, ty + 26, 48, 12);
    // Cab
    ctx.fillStyle = '#f5b31a';
    roundRect(ctx, tx + 78, ty + 2, 34, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(tx + 94, ty + 7, 13, 34);
  }
  ctx.restore();
}

function drawPerimeterFence(ctx, x, y, w, h) {
  ctx.save();
  const postGap = 62;
  ctx.strokeStyle = '#6c5a44';
  ctx.lineWidth = 2;

  // Top & Bottom rails (bottom gate aligns under delivery bay)
  const gateLeft = 78;
  const gateRight = 244;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.moveTo(x, y + h);
  ctx.lineTo(gateLeft, y + h);
  ctx.moveTo(gateRight, y + h);
  ctx.lineTo(x + w, y + h);
  // Left & Right rails
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.stroke();

  ctx.fillStyle = '#806444';
  for (let px = x; px <= x + w; px += postGap) {
    ctx.fillRect(px - 3, y - 3, 6, 6);
    if (px < gateLeft || px > gateRight) {
      ctx.fillRect(px - 3, y + h - 3, 6, 6);
    }
  }
  for (let py = y; py <= y + h; py += postGap) {
    ctx.fillRect(x - 3, py - 3, 6, 6);
    ctx.fillRect(x + w - 3, py - 3, 6, 6);
  }
  ctx.restore();
}

function drawOfficeTrailer(ctx, office) {
  ctx.save();
  // Drop shadow
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, office.x + 6, office.y + 8, office.width, office.height, 8);
  ctx.fill();

  // Body roof
  ctx.fillStyle = '#edf1f5';
  roundRect(ctx, office.x, office.y, office.width, office.height, 8);
  ctx.fill();
  ctx.strokeStyle = '#7b8794';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Roof ridge lines
  ctx.strokeStyle = 'rgba(123, 135, 148, 0.35)';
  ctx.lineWidth = 1.5;
  for (let rx = office.x + 18; rx < office.x + office.width; rx += 18) {
    ctx.beginPath();
    ctx.moveTo(rx, office.y + 6);
    ctx.lineTo(rx, office.y + office.height - 6);
    ctx.stroke();
  }

  // AC unit on roof
  ctx.fillStyle = '#9aa5b1';
  roundRect(ctx, office.x + office.width - 42, office.y + 18, 28, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#52606d';
  ctx.beginPath();
  ctx.arc(office.x + office.width - 28, office.y + 32, 9, 0, Math.PI * 2);
  ctx.fill();

  // Label
  ctx.fillStyle = '#334e68';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SITE OFFICE', office.x + 14, office.y + 44);
  ctx.restore();
}

function drawProps(ctx, props) {
  for (const prop of props) {
    ctx.save();
    ctx.translate(prop.x, prop.y);

    if (prop.kind === 'cones') {
      const pts = [
        [-14, -6],
        [4, 4],
        [18, -10],
      ];
      for (const [cx, cy] of pts) {
        ctx.fillStyle = PALETTE.shadow;
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 3, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (prop.kind === 'mixer') {
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(3, 5, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#374151';
      ctx.fillRect(-16, -6, 32, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 13, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (prop.kind === 'barrels') {
      const offsets = [
        [-12, -8, '#2563eb'],
        [12, -2, '#dc2626'],
        [-2, 13, '#2563eb'],
      ];
      for (const [bx, by, color] of offsets) {
        ctx.fillStyle = PALETTE.shadow;
        ctx.beginPath();
        ctx.arc(bx + 3, by + 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bx, by, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (prop.kind === 'tree') {
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.arc(6, 8, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c7538';
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#659449';
      ctx.beginPath();
      ctx.arc(-6, -6, 20, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'sign') {
      ctx.fillStyle = PALETTE.shadow;
      roundRect(ctx, -26 + 3, -10 + 3, 52, 20, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.hazardYellow;
      roundRect(ctx, -26, -10, 52, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.font = '800 8px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HARD HAT', 0, -1);
      ctx.fillText('AREA', 0, 7);
    }

    ctx.restore();
  }
}

/**
 * Draws the tower crane base and sweeping translucent overhead jib shadow + truss.
 */
export function drawTowerCrane(ctx, state) {
  const { crane } = state.site;
  if (!crane) return;
  const angle = state.craneAngle;
  const arm = crane.armLength;

  // Soft ground shadow from sweeping crane boom
  ctx.save();
  ctx.translate(crane.x + 26, crane.y + 34);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(20, 24, 18, 0.12)';
  ctx.fillRect(-58, -8, arm + 58, 16);
  ctx.restore();

  // Concrete mast base pad
  ctx.save();
  ctx.translate(crane.x, crane.y);
  ctx.fillStyle = '#8b949e';
  roundRect(ctx, -26, -26, 52, 52, 6);
  ctx.fill();
  ctx.strokeStyle = '#4b5563';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lattice mast core
  ctx.fillStyle = '#eab308';
  roundRect(ctx, -14, -14, 28, 28, 4);
  ctx.fill();

  // Rotating jib boom
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(245, 179, 26, 0.9)';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.6;

  // Counter-jib & counterweight
  ctx.fillRect(-66, -7, 66, 14);
  ctx.fillStyle = '#52606d';
  ctx.fillRect(-72, -13, 24, 26);

  // Main boom truss
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.fillRect(0, -6, arm, 12);
  ctx.strokeRect(0, -6, arm, 12);
  ctx.beginPath();
  for (let i = 0; i < arm; i += 22) {
    ctx.moveTo(i, -6);
    ctx.lineTo(Math.min(arm, i + 22), 6);
    ctx.moveTo(Math.min(arm, i + 22), -6);
    ctx.lineTo(i, 6);
  }
  ctx.stroke();

  // Operator cab
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, -6, 8, 20, 14, 3);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Hook trolley pulsing beacon
  const trolleyX = arm * (0.58 + 0.14 * Math.sin(state.worldTime * 0.45));
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(trolleyX - 6, -8, 12, 16);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(trolleyX, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Center pivot ring
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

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
