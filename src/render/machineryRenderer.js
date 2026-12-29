import { PALETTE, WORLD } from '../core/config.js';
import { roundRect } from './siteRenderer.js';

/**
 * Draws animated heavy construction machinery and ambient environment elements:
 * excavator with slewing boom, dump truck, road roller, rotating cement mixer,
 * tower crane with swinging trolley hook & beacon, traffic, barricades,
 * windsock, drifting cloud shadows, and subtle dust motes.
 */

export function drawMachinery(ctx, state) {
  const list = state.site.machinery || [];
  const t = state.worldTime;

  for (const m of list) {
    if (m.kind === 'excavator') {
      drawExcavator(ctx, m.x, m.y, m.baseAngle || 0, t);
    } else if (m.kind === 'dumpTruck') {
      drawDumpTruck(ctx, m.x, m.y, m.angle || 0, t);
    } else if (m.kind === 'roller') {
      drawRoadRoller(ctx, m.x, m.y, m.angle || 0, t);
    }
  }

  // Animated cement mixer drum from props list
  for (const prop of state.site.props || []) {
    if (prop.kind === 'mixer') {
      drawAnimatedMixer(ctx, prop.x, prop.y, t);
    }
  }
}

function drawExcavator(ctx, x, y, baseAngle, t) {
  const slew = baseAngle + Math.sin(t * 0.65) * 0.36;
  const reach = 1 + Math.sin(t * 1.3) * 0.14;
  const beaconPulse = 0.5 + 0.5 * Math.sin(t * 6.5);

  ctx.save();
  ctx.translate(x, y);

  // Tracked undercarriage shadow + treads
  ctx.save();
  ctx.rotate(baseAngle * 0.25);
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -28, -22, 62, 50, 7);
  ctx.fill();

  // Left & right steel tracks
  ctx.fillStyle = '#2d333b';
  roundRect(ctx, -30, -24, 60, 14, 4);
  ctx.fill();
  roundRect(ctx, -30, 10, 60, 14, 4);
  ctx.fill();

  // Track grouser lines
  ctx.strokeStyle = '#525b66';
  ctx.lineWidth = 1.6;
  for (let tx = -24; tx <= 24; tx += 8) {
    ctx.beginPath();
    ctx.moveTo(tx, -23); ctx.lineTo(tx, -11);
    ctx.moveTo(tx, 11); ctx.lineTo(tx, 23);
    ctx.stroke();
  }
  ctx.fillStyle = '#475569';
  ctx.fillRect(-16, -12, 32, 24);
  ctx.restore();

  // Upper slewing body
  ctx.save();
  ctx.rotate(slew);

  // Cab body shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  roundRect(ctx, -20, -14, 44, 34, 6);
  ctx.fill();

  // Counterweight & yellow housing
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.8;
  roundRect(ctx, -22, -16, 42, 32, 6);
  ctx.fill();
  ctx.stroke();

  // Rear dark stripe / radiator grill
  ctx.fillStyle = '#2b3036';
  roundRect(ctx, -21, -13, 10, 26, 3);
  ctx.fill();

  // Glass operator cabin
  ctx.fillStyle = '#cbd5e1';
  roundRect(ctx, -4, -14, 19, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#334155';
  roundRect(ctx, -1, -12, 13, 9, 2);
  ctx.fill();

  // Articulated hydraulic boom
  const armLen = 44 * reach;
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#d97706';
  roundRect(ctx, 14, -4, armLen, 9, 3);
  ctx.fill();
  ctx.stroke();

  // Hydraulic cylinder piston rod
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(12, -8);
  ctx.lineTo(14 + armLen * 0.58, -4);
  ctx.stroke();

  // Dipper stick + digging bucket
  ctx.save();
  ctx.translate(14 + armLen, 0);
  ctx.rotate(0.25 + Math.sin(t * 1.3 + 0.8) * 0.25);
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, -4, -3, 24, 6, 2);
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Bucket scoop
  ctx.fillStyle = '#334155';
  roundRect(ctx, 18, -7, 13, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(29, -5, 3, 10);
  ctx.restore();

  // Amber safety beacon on roof
  ctx.fillStyle = `rgba(251, 191, 36, ${0.4 + beaconPulse * 0.6})`;
  ctx.beginPath();
  ctx.arc(-8, 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(251, 191, 36, ${0.18 + beaconPulse * 0.16})`;
  ctx.beginPath();
  ctx.arc(-8, 6, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawDumpTruck(ctx, x, y, angle, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.5 + 1.2);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft shadow
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -40, -18, 86, 44, 6);
  ctx.fill();

  // Tires
  ctx.fillStyle = '#1f2937';
  const wheels = [
    [-30, -23], [-12, -23], [22, -23],
    [-30, 15], [-12, 15], [22, 15],
  ];
  for (const [wx, wy] of wheels) {
    ctx.fillRect(wx, wy, 12, 8);
  }

  // Steel dump bed
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  roundRect(ctx, -40, -18, 52, 36, 4);
  ctx.fill();
  ctx.stroke();

  // Pile of sand/gravel inside bed
  ctx.fillStyle = '#bfa074';
  roundRect(ctx, -35, -13, 42, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#d4b88d';
  ctx.beginPath();
  ctx.ellipse(-14, 0, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cab hood
  ctx.fillStyle = '#f5b31a';
  roundRect(ctx, 14, -17, 28, 34, 6);
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Windshield
  ctx.fillStyle = '#1e293b';
  roundRect(ctx, 29, -13, 9, 26, 2);
  ctx.fill();

  // Headlight glow & beacon
  ctx.fillStyle = `rgba(254, 240, 138, ${0.45 + pulse * 0.35})`;
  ctx.fillRect(41, -13, 3, 6);
  ctx.fillRect(41, 7, 3, 6);
  ctx.fillStyle = `rgba(251, 146, 60, ${0.45 + pulse * 0.55})`;
  ctx.beginPath();
  ctx.arc(21, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRoadRoller(ctx, x, y, angle, t) {
  const rumble = Math.sin(t * 22) * 0.45;
  ctx.save();
  ctx.translate(x + rumble, y);
  ctx.rotate(angle);

  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -26, -15, 58, 34, 6);
  ctx.fill();

  // Front steel vibrating drum
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.6;
  roundRect(ctx, 12, -16, 16, 32, 3);
  ctx.fill();
  ctx.stroke();

  // Drum side braces
  ctx.fillStyle = '#eab308';
  ctx.fillRect(6, -18, 12, 4);
  ctx.fillRect(6, 14, 12, 4);

  // Rear yellow body
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, -26, -12, 34, 24, 5);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Roll cage roof
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, -18, -10, 14, 20, 3);
  ctx.fill();

  // Rear rubber tires
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-24, -17, 14, 5);
  ctx.fillRect(-24, 12, 14, 5);

  ctx.restore();
}

function drawAnimatedMixer(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);

  // Base shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(4, 6, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Steel frame & wheels
  ctx.fillStyle = '#334155';
  ctx.fillRect(-18, -6, 36, 12);
  ctx.fillStyle = '#111827';
  ctx.fillRect(-14, -11, 8, 4);
  ctx.fillRect(-14, 7, 8, 4);

  // Spinning concrete drum
  ctx.save();
  ctx.rotate(0.28 + Math.sin(t * 2.1) * 0.08);
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating drum stripe bands
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 12, 0, 0, Math.PI * 2);
  ctx.clip();
  const stripeShift = (t * 24) % 16;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(-20 + stripeShift, -14, 5, 28);
  ctx.fillRect(-4 + stripeShift, -14, 5, 28);
  ctx.restore();

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Drum mouth showing churning wet concrete
  ctx.fillStyle = '#9ca3af';
  ctx.beginPath();
  ctx.ellipse(12, 0, 5, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Draws the elevated tower crane base, sweeping ground shadow, truss boom,
 * moving trolley hook cable, counterweight slabs, and blinking aviation beacons.
 */
export function drawTowerCrane(ctx, state) {
  const { crane } = state.site;
  if (!crane) return;
  const angle = state.craneAngle;
  const arm = crane.armLength;
  const trolleyRatio = 0.56 + 0.16 * Math.sin(state.worldTime * 0.45);
  const trolleyDist = arm * trolleyRatio;
  const blink = Math.sin(state.worldTime * 5.2) > 0.25;

  // Sweeping ground shadow of crane boom & hook
  ctx.save();
  ctx.translate(crane.x + 28, crane.y + 38);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(18, 22, 16, 0.12)';
  ctx.fillRect(-68, -8, arm + 68, 16);
  ctx.beginPath();
  ctx.arc(trolleyDist, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Reinforced crane foundation pad + outrigger bolts
  ctx.save();
  ctx.translate(crane.x, crane.y);
  ctx.fillStyle = '#94a3b8';
  roundRect(ctx, -30, -30, 60, 60, 6);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Anchor plates
  ctx.fillStyle = '#334155';
  const corners = [[-22, -22], [14, -22], [-22, 14], [14, 14]];
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, 8, 8);
  }

  // Yellow lattice mast core
  ctx.fillStyle = '#eab308';
  roundRect(ctx, -14, -14, 28, 28, 4);
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -12); ctx.lineTo(12, 12);
  ctx.moveTo(12, -12); ctx.lineTo(-12, 12);
  ctx.stroke();

  // Rotating jib boom
  ctx.rotate(angle);

  // Counter-jib truss & stacked concrete ballast weights
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-74, -7, 74, 14);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-74, -7, 74, 14);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-78, -14, 26, 28);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-75, -11, 20, 6);
  ctx.fillRect(-75, 5, 20, 6);

  // Main boom lattice truss
  ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.fillRect(0, -6.5, arm, 13);
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.9;
  ctx.strokeRect(0, -6.5, arm, 13);
  ctx.beginPath();
  for (let i = 0; i < arm; i += 22) {
    const next = Math.min(arm, i + 22);
    ctx.moveTo(i, -6.5);
    ctx.lineTo(next, 6.5);
    ctx.moveTo(next, -6.5);
    ctx.lineTo(i, 6.5);
  }
  ctx.stroke();

  // Operator cabin with tinted glass highlight
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, -6, 8, 22, 15, 3);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-2, 12, 14, 8);

  // Moving trolley & hook block
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(trolleyDist - 7, -9, 14, 18);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(trolleyDist - 7, -9, 14, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(trolleyDist, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  // Boom tip aviation beacon
  if (blink) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.beginPath();
    ctx.arc(arm - 3, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.beginPath();
    ctx.arc(arm - 3, 0, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mast pivot cap
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
  ctx.beginPath();
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws ambient animated environmental details above the ground plane:
 * blinking hazard barricades, fluttering windsock, passing road traffic,
 * drifting soft cloud shadows, and light windblown dust motes.
 */
export function drawAmbientEnvironment(ctx, state) {
  const t = state.worldTime;

  // Blinking corner barricade warning lights around the active work zone
  for (let i = 0; i < (state.site.barricades || []).length; i += 1) {
    const b = state.site.barricades[i];
    const lit = Math.sin(t * 4.2 + i * 1.4) > 0;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = PALETTE.shadow;
    ctx.fillRect(-11, -3, 24, 9);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-12, -5, 24, 7);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-6, -5, 5, 7);
    ctx.fillRect(4, -5, 5, 7);
    ctx.fillStyle = lit ? '#fef08a' : '#78350f';
    ctx.beginPath();
    ctx.arc(0, -6, 3, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath();
      ctx.arc(0, -6, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Fluttering orange/white windsock + spinning AC fan on site office
  for (const s of state.site.structures || []) {
    if (s.kind === 'windsock') {
      drawWindsock(ctx, s.x, s.y, t);
    }
  }
  const office = state.site.office;
  if (office) {
    ctx.save();
    ctx.translate(office.x + office.width - 28, office.y + 32);
    ctx.rotate(t * 5.2);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.2;
    for (let k = 0; k < 3; k += 1) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Gently swaying trees around the site perimeter
  for (let i = 0; i < (state.site.props || []).length; i += 1) {
    const p = state.site.props[i];
    if (p.kind !== 'tree') continue;
    const swayX = Math.sin(t * 1.1 + i * 2.1) * 1.8;
    const swayY = Math.cos(t * 0.9 + i * 1.7) * 1.2;
    ctx.save();
    ctx.translate(p.x + swayX, p.y + swayY);
    ctx.fillStyle = 'rgba(134, 189, 98, 0.35)';
    ctx.beginPath();
    ctx.arc(-6, -6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ambient passing traffic on the bottom asphalt access road
  drawPassingRoadVehicle(ctx, t);

  // Subtle floating dust motes drifting across the graded work pad
  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 214, 0.36)';
  for (let i = 0; i < 16; i += 1) {
    const mx = ((i * 97 + t * (14 + (i % 4) * 4)) % (WORLD.width - 140)) + 70;
    const my = 160 + ((i * 53 + Math.sin(t * 0.8 + i) * 18) % 460);
    const r = 1.1 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft translucent cloud shadows drifting across the whole site
  ctx.save();
  ctx.fillStyle = 'rgba(22, 34, 28, 0.055)';
  const c1x = ((t * 16) % (WORLD.width + 520)) - 260;
  const c2x = ((t * 11 + 680) % (WORLD.width + 520)) - 260;
  drawCloudBlob(ctx, c1x, 210, 1.0);
  drawCloudBlob(ctx, c2x, 510, 1.25);
  ctx.restore();
}

function drawWindsock(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  const wave = Math.sin(t * 4.2) * 0.14;
  ctx.rotate(0.18 + wave);
  const segs = 4;
  for (let i = 0; i < segs; i += 1) {
    const sx = 3 + i * 6;
    const w = 6.5 - i * 0.7;
    const dy = Math.sin(t * 5.2 - i * 0.9) * 1.4;
    ctx.fillStyle = i % 2 === 0 ? '#f97316' : '#f8fafc';
    ctx.fillRect(sx, -w * 0.5 + dy, 6, w);
  }
  ctx.restore();
}

function drawPassingRoadVehicle(ctx, t) {
  const cycle = 16;
  const u = (t % cycle) / cycle;
  if (u > 0.72) return;
  const progress = u / 0.72;
  const x = -120 + progress * (WORLD.width + 240);
  const y = WORLD.height - 20;

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  roundRect(ctx, -28, -9, 58, 22, 6);
  ctx.fill();

  // Pickup truck silhouette
  ctx.fillStyle = '#dc2626';
  roundRect(ctx, -28, -11, 56, 20, 5);
  ctx.fill();
  ctx.fillStyle = '#991b1b';
  roundRect(ctx, -24, -8, 24, 14, 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  roundRect(ctx, 10, -8, 8, 14, 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(26, -9, 3, 4);
  ctx.fillRect(26, 3, 3, 4);
  ctx.restore();
}

function drawCloudBlob(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, 145, 58, -0.1, 0, Math.PI * 2);
  ctx.ellipse(90, 16, 110, 44, -0.05, 0, Math.PI * 2);
  ctx.ellipse(-85, 22, 95, 38, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws moving construction blockers (forklifts, supply carts, temporary equipment)
 * along with subtle patrol route indicators, safety halos, braking lights,
 * and countdown rings so collisions & temporary blocks stay fair and readable.
 */
export function drawBlockers(ctx, state) {
  const blockers = state.blockers || [];
  if (blockers.length === 0) return;
  const t = state.worldTime;

  // 1. Subtle dashed patrol paths on the ground for fair anticipation
  for (const b of blockers) {
    if (b.waypoints.length < 2) continue;
    ctx.save();
    ctx.strokeStyle =
      b.kind === 'forklift'
        ? 'rgba(245, 179, 26, 0.28)'
        : b.kind === 'cart'
          ? 'rgba(249, 115, 22, 0.25)'
          : 'rgba(239, 68, 68, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(b.waypoints[0].x, b.waypoints[0].y);
    for (let i = 1; i < b.waypoints.length; i += 1) {
      ctx.lineTo(b.waypoints[i].x, b.waypoints[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. Blocker bodies & warning halos
  for (const b of blockers) {
    const pulse = 0.5 + 0.5 * Math.sin(t * (b.braking ? 12 : 6));
    const isBlocking = b.blockingZones.length > 0;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Caution perimeter ring on ground
    ctx.strokeStyle = isBlocking || b.braking
      ? `rgba(239, 68, 68, ${0.42 + pulse * 0.42})`
      : `rgba(245, 179, 26, ${0.26 + pulse * 0.22})`;
    ctx.lineWidth = isBlocking || b.braking ? 2.6 : 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotate sprite toward movement heading
    ctx.save();
    ctx.rotate(b.facing);
    if (b.kind === 'forklift') {
      drawForkliftSprite(ctx, b, pulse);
    } else if (b.kind === 'cart') {
      drawDeliveryCartSprite(ctx, b);
    } else {
      drawTempEquipmentSprite(ctx, b, pulse);
    }
    ctx.restore();

    // Pause countdown arc (fair indicator showing when blocker moves on)
    if (b.isPaused) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 13, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (1 - b.pauseProgress));
      ctx.stroke();
    }

    // Compact warning label chip
    const chipColor = isBlocking || b.braking ? '#ef4444' : '#f5b31a';
    const label = b.braking ? 'YIELD!' : isBlocking ? `BLOCKING` : b.shortLabel;
    ctx.font = '800 8px "Consolas", monospace';
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    roundRect(ctx, -w * 0.5, -b.radius - 19, w, 13, 6);
    ctx.fill();
    ctx.fillStyle = chipColor;
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, -b.radius - 9.5);

    ctx.restore();
  }
}

function drawForkliftSprite(ctx, b, pulse) {
  // Soft shadow
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -20, -13, 46, 30, 5);
  ctx.fill();

  // Rubber tires
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-16, -16, 10, 5);
  ctx.fillRect(4, -16, 10, 5);
  ctx.fillRect(-16, 11, 10, 5);
  ctx.fillRect(4, 11, 10, 5);

  // Front steel forks + carried wooden pallet load
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(14, -9, 17, 3.5);
  ctx.fillRect(14, 5.5, 17, 3.5);
  ctx.fillStyle = '#c78b47';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.2;
  ctx.fillRect(18, -11, 13, 22);
  ctx.strokeRect(18, -11, 13, 22);

  // Yellow body & counterweight
  ctx.fillStyle = '#f5b31a';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -20, -12, 34, 24, 5);
  ctx.fill();
  ctx.stroke();

  // Rear black hazard stripe counterweight
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-20, -10, 8, 20);

  // Roll cage overhead bars
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(-8, -9, 16, 18);

  // Beacon & brake tail lamps
  ctx.fillStyle = `rgba(251, 191, 36, ${0.45 + pulse * 0.55})`;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  if (b.braking) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-22, -9, 3, 5);
    ctx.fillRect(-22, 4, 3, 5);
  }
}

function drawDeliveryCartSprite(ctx) {
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -18, -11, 38, 26, 4);
  ctx.fill();

  // Wheeled steel deck
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  roundRect(ctx, -17, -11, 34, 22, 3);
  ctx.fill();
  ctx.stroke();

  // Orange safety push-bar
  ctx.fillStyle = '#f97316';
  ctx.fillRect(-19, -11, 4, 22);

  // Stacked bricks & pipes load
  ctx.fillStyle = '#c8543d';
  ctx.fillRect(-10, -8, 12, 16);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(4, -8, 10, 6);
  ctx.fillRect(4, 2, 10, 6);
}

function drawTempEquipmentSprite(ctx, b, pulse) {
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, -20, -14, 44, 32, 5);
  ctx.fill();

  // Hazard deck base
  ctx.fillStyle = '#334155';
  roundRect(ctx, -20, -14, 40, 28, 4);
  ctx.fill();
  ctx.strokeStyle = '#f5b31a';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Inner scissor platform X-bars
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -9); ctx.lineTo(14, 9);
  ctx.moveTo(-14, 9); ctx.lineTo(14, -9);
  ctx.stroke();

  // Flashing amber corners
  ctx.fillStyle = pulse > 0.5 ? '#fde047' : '#b45309';
  ctx.beginPath();
  ctx.arc(-16, -10, 2.5, 0, Math.PI * 2);
  ctx.arc(16, -10, 2.5, 0, Math.PI * 2);
  ctx.arc(-16, 10, 2.5, 0, Math.PI * 2);
  ctx.arc(16, 10, 2.5, 0, Math.PI * 2);
  ctx.fill();
}
