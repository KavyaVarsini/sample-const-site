import { MATERIALS, PALETTE } from '../core/config.js';
import { roundRect } from './siteRenderer.js';

/**
 * Renders blueprint build zones, material pallets, workers, player foreman,
 * carried crates, particles, and floating feedback text.
 */
export function drawBuildZones(ctx, state) {
  const carrying = state.player.carrying;
  const pulse = 0.5 + 0.5 * Math.sin(state.worldTime * 6);
  const activeWorker = state.getDraggingWorker?.() || state.getSelectedWorker?.();
  const isAllocating = Boolean(activeWorker && !activeWorker.isPlayer);

  for (const zone of state.zones) {
    const meta = zone.meta;
    const isMatch = Boolean(carrying && zone.wantsSpecificDropoff(carrying));
    const isHoveredTarget = isAllocating && state.hoveredZoneId === zone.zoneId;
    const check = isAllocating ? state.validateWorkerAssignment?.(activeWorker, zone) : null;
    const assignedWorkers = state.getWorkersAssignedToZone ? state.getWorkersAssignedToZone(zone) : [];

    ctx.save();
    // Base blueprint pad
    if (zone.completed) {
      drawCompletedStructure(ctx, zone);
    } else {
      ctx.fillStyle = isMatch
        ? `rgba(56, 189, 248, ${0.24 + pulse * 0.16})`
        : isHoveredTarget && check
          ? check.valid
            ? `rgba(34, 197, 94, ${0.18 + pulse * 0.14})`
            : 'rgba(239, 68, 68, 0.22)'
          : PALETTE.blueprintBg;
      roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
      ctx.fill();

      // Partial construction visual scaled by progress
      if (zone.progress > 0.01) {
        ctx.save();
        roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
        ctx.clip();
        drawPartialStructure(ctx, zone, zone.progress);
        ctx.restore();
      }

      // Dashed architectural outline (reacts live to allocation validation)
      let outlineColor = isMatch
        ? '#38bdf8'
        : zone.isReadyToBuild
          ? '#fbbf24'
          : PALETTE.blueprintLine;
      let outlineWidth = isMatch ? 3.5 : 2.2;

      if (isAllocating && check) {
        if (isHoveredTarget) {
          outlineColor = check.color;
          outlineWidth = 4;
        } else if (check.valid) {
          outlineColor = check.hasSpecialty ? '#fbbf24' : '#4ade80';
          outlineWidth = check.hasSpecialty ? 3 : 2.4;
        } else if (check.code === 'zoneFull' || check.code === 'noMaterial') {
          outlineColor = 'rgba(248, 113, 113, 0.72)';
        }
      }

      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = outlineWidth;
      ctx.setLineDash([10, 6]);
      roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
      ctx.stroke();
      ctx.setLineDash([]);

      // Corner registration marks
      drawCornerTicks(ctx, zone.rectX, zone.rectY, zone.width, zone.height, isMatch ? '#e0f2fe' : '#60a5fa');
    }

    // Flash highlight on deposit / completion
    if (zone.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${zone.flashTimer * 0.55})`;
      roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
      ctx.fill();
    }

    // Red flash highlight on invalid assignment attempt
    if (zone.errorFlashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${zone.errorFlashTimer * 0.6})`;
      roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
      ctx.fill();
    }

    // Obstructed hazard hatch overlay when a moving blocker occupies this zone
    if (!zone.completed && zone.obstructedBy) {
      ctx.save();
      roundRect(ctx, zone.rectX, zone.rectY, zone.width, zone.height, 8);
      ctx.clip();
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.22 + pulse * 0.16})`;
      ctx.lineWidth = 6;
      for (let hx = zone.rectX - zone.height; hx < zone.rectX + zone.width; hx += 22) {
        ctx.beginPath();
        ctx.moveTo(hx, zone.rectY + zone.height);
        ctx.lineTo(hx + zone.height, zone.rectY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Zone HUD badge centered on footprint with live requirement & blocker state
    const activeActors = state.getActiveActorsAtZone ? state.getActiveActorsAtZone(zone) : [];
    const taskStatus = zone.evaluateReadiness(activeActors);
    drawZoneBadge(ctx, zone, meta, isMatch, taskStatus);

    // Assigned worker slot dots on bottom-right corner of incomplete zones
    if (!zone.completed && zone.maxWorkers > 0) {
      drawZoneSlots(ctx, zone, assignedWorkers);
    }
    ctx.restore();
  }
}

function drawZoneSlots(ctx, zone, assignedWorkers) {
  const count = assignedWorkers.length;
  const max = zone.maxWorkers;
  const pillW = max * 13 + 12;
  const pillH = 16;
  const px = zone.rectX + zone.width - pillW - 6;
  const py = zone.rectY + zone.height - pillH - 6;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  roundRect(ctx, px, py, pillW, pillH, 8);
  ctx.fill();

  for (let i = 0; i < max; i += 1) {
    const dx = px + 11 + i * 13;
    const dy = py + pillH * 0.5;
    const worker = assignedWorkers[i];
    ctx.fillStyle = worker ? worker.hatColor : 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(dx, dy, 4, 0, Math.PI * 2);
    ctx.fill();
    if (worker && count >= max) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawPartialStructure(ctx, zone, progress) {
  const { rectX: x, rectY: y, width: w, height: h, visual } = zone;
  const fillW = w * progress;

  if (visual === 'foundation') {
    // Timber formwork border around excavated pour
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

    // Wet concrete pour advancing across rebar mat
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(x, y, fillW, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(Math.max(x, x + fillW - 14), y, 14, h);

    // Exposed steel rebar grid across the whole slab
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.42)';
    ctx.lineWidth = 1.4;
    for (let gx = x + 16; gx < x + w; gx += 22) {
      ctx.beginPath();
      ctx.moveTo(gx, y + 6);
      ctx.lineTo(gx, y + h - 6);
      ctx.stroke();
    }
    for (let gy = y + 18; gy < y + h; gy += 22) {
      ctx.beginPath();
      ctx.moveTo(x + 6, gy);
      ctx.lineTo(x + w - 6, gy);
      ctx.stroke();
    }
  } else if (visual === 'timber') {
    // Decking subfloor
    ctx.fillStyle = 'rgba(199, 139, 71, 0.56)';
    ctx.fillRect(x, y, fillW, h);
    // Joists & top/bottom sill plates
    ctx.fillStyle = '#8a5923';
    for (let tx = x + 8; tx < x + fillW; tx += 22) {
      ctx.fillRect(tx, y + 5, 7, h - 10);
    }
    ctx.fillRect(x, y + 7, fillW, 7);
    ctx.fillRect(x, y + h - 14, fillW, 7);
    // Diagonal shear brace
    ctx.strokeStyle = '#6f4216';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 12);
    ctx.lineTo(Math.min(x + w - 10, x + fillW), y + h - 12);
    ctx.stroke();
  } else if (visual === 'brick') {
    ctx.fillStyle = '#b94a36';
    ctx.fillRect(x, y, fillW, h);
    // Staggered running-bond brick mortar lines
    ctx.strokeStyle = 'rgba(245, 232, 224, 0.48)';
    ctx.lineWidth = 1.2;
    for (let row = 0, by = y + 12; by < y + h; row += 1, by += 12) {
      ctx.beginPath();
      ctx.moveTo(x, by);
      ctx.lineTo(x + fillW, by);
      const offset = row % 2 === 0 ? 0 : 12;
      for (let bx = x + offset; bx < x + fillW; bx += 24) {
        ctx.moveTo(bx, by - 12);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
  } else {
    // Structural steel frame & cross-bracing
    ctx.fillStyle = 'rgba(65, 97, 130, 0.5)';
    ctx.fillRect(x, y, fillW, h);
    ctx.strokeStyle = '#2d5278';
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 3, y + 3, Math.max(0, fillW - 6), h - 6);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#7aa4cf';
    ctx.beginPath();
    for (let sx = x; sx < x + fillW; sx += 34) {
      const next = Math.min(x + fillW, sx + 34);
      ctx.moveTo(sx, y + 5);
      ctx.lineTo(next, y + h - 5);
      ctx.moveTo(next, y + 5);
      ctx.lineTo(sx, y + h - 5);
    }
    ctx.stroke();
  }
}

function drawCompletedStructure(ctx, zone) {
  const { rectX: x, rectY: y, width: w, height: h, visual } = zone;

  // Ground shadow
  ctx.fillStyle = PALETTE.shadow;
  roundRect(ctx, x + 6, y + 7, w, h, 8);
  ctx.fill();

  if (visual === 'foundation') {
    ctx.fillStyle = '#aeb6bf';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#5f6b77';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Control expansion joints & subtle highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + 8);
    ctx.lineTo(x + w * 0.5, y + h - 8);
    ctx.moveTo(x + 8, y + h * 0.5);
    ctx.lineTo(x + w - 8, y + h * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 12, y + 12, 8, 8);
    ctx.fillRect(x + w - 20, y + 12, 8, 8);
    ctx.fillRect(x + 12, y + h - 20, 8, 8);
    ctx.fillRect(x + w - 20, y + h - 20, 8, 8);
  } else if (visual === 'timber') {
    ctx.fillStyle = '#c98e49';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#7c4d1a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110, 66, 20, 0.36)';
    ctx.lineWidth = 2;
    for (let py = y + 14; py < y + h; py += 14) {
      ctx.beginPath();
      ctx.moveTo(x + 6, py);
      ctx.lineTo(x + w - 6, py);
      ctx.stroke();
    }
    // Roof ridge beam
    ctx.fillStyle = '#8b5722';
    ctx.fillRect(x + 6, y + h * 0.5 - 3, w - 12, 6);
  } else if (visual === 'brick') {
    ctx.fillStyle = '#bf4f3a';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#7c2d1d';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 229, 220, 0.38)';
    ctx.lineWidth = 1.2;
    for (let row = 0, py = y + 14; py < y + h; row += 1, py += 14) {
      ctx.beginPath();
      ctx.moveTo(x + 4, py);
      ctx.lineTo(x + w - 4, py);
      const offset = row % 2 === 0 ? 0 : 12;
      for (let bx = x + 6 + offset; bx < x + w - 6; bx += 24) {
        ctx.moveTo(bx, py - 14);
        ctx.lineTo(bx, py);
      }
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#4a7399';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#253f59';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(196, 226, 255, 0.6)';
    ctx.lineWidth = 3;
    for (let sx = x + 22; sx < x + w; sx += 32) {
      ctx.beginPath();
      ctx.moveTo(sx, y + 6);
      ctx.lineTo(sx, y + h - 6);
      ctx.stroke();
    }
    // Corner gusset plates
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(x + 4, y + 4, 12, 12);
    ctx.fillRect(x + w - 16, y + 4, 12, 12);
    ctx.fillRect(x + 4, y + h - 16, 12, 12);
    ctx.fillRect(x + w - 16, y + h - 16, 12, 12);
  }
}

function drawCornerTicks(ctx, x, y, w, h, color) {
  const len = 10;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  // TL
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  // TR
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  // BL
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  // BR
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
}

function drawZoneBadge(ctx, zone, meta, isMatch, taskStatus) {
  const cx = zone.x;
  const cy = zone.y;

  const badgeW = Math.min(zone.width - 14, 166);
  const badgeH = zone.completed ? 26 : 56;
  const bx = cx - badgeW / 2;
  const by = cy - badgeH / 2;

  ctx.fillStyle = zone.completed
    ? 'rgba(20, 83, 45, 0.90)'
    : zone.isLocked
      ? 'rgba(30, 41, 59, 0.86)'
      : isMatch
        ? 'rgba(12, 74, 110, 0.94)'
        : 'rgba(19, 25, 33, 0.85)';
  roundRect(ctx, bx, by, badgeW, badgeH, 7);
  ctx.fill();

  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = zone.completed ? '#bbf7d0' : zone.isLocked ? '#94a3b8' : '#f8fafc';
  ctx.fillText(zone.completed ? `${zone.name} ✓` : zone.isLocked ? `LOCKED • ${zone.name}` : zone.name, cx, by + 15, badgeW - 10);

  if (zone.completed) return;

  if (zone.isLocked) {
    const reqText = zone.lockedByNames.length > 0 ? `FINISH: ${zone.lockedByNames[0]}` : 'WAIT FOR PREREQ';
    ctx.font = '700 9px "Consolas", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(reqText, cx, by + 32, badgeW - 10);
    return;
  }

  // Compact multi-material requirements line + optional specialist role & crew count
  const matBreakdown = zone.getMaterialBreakdown();
  const reqParts = matBreakdown.map((m) => `${m.short} ${m.delivered}/${m.required}`);
  if (zone.requiredRoleMeta) reqParts.push(zone.requiredRoleMeta.shortLabel);
  if (zone.requiredWorkers > 1) reqParts.push(`${zone.requiredWorkers} CREW`);
  ctx.font = '700 9px "Consolas", monospace';
  ctx.fillStyle = meta.accent;
  const reqLine = reqParts.join(' • ');
  ctx.fillText(reqLine, cx, by + 29, badgeW - 10);

  // Live execution status (BUILDING / NEED MSN / NEED CON / NEED 2 CREW)
  const statusText = taskStatus ? taskStatus.reason : 'READY';
  const statusColor = taskStatus ? taskStatus.color : '#38bdf8';
  ctx.font = '800 9px "Consolas", monospace';
  ctx.fillStyle = statusColor;
  ctx.fillText(`${statusText}  •  ${Math.round(zone.progress * 100)}%`, cx, by + 42);

  const barW = badgeW - 18;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, cx - barW / 2, by + 47, barW, 5, 3);
  ctx.fill();

  ctx.fillStyle = taskStatus?.state === 'active' ? '#4ade80' : statusColor;
  roundRect(ctx, cx - barW / 2, by + 47, barW * zone.progress, 5, 3);
  ctx.fill();
}

export function drawPallets(ctx, state) {
  for (const pallet of state.pallets) {
    const meta = pallet.meta;
    const scale = 1 + pallet.pulseTimer * 0.28;
    const nearPlayer = state.player.distanceTo(pallet) <= pallet.radius + state.player.radius + 36;

    ctx.save();
    ctx.translate(pallet.x, pallet.y);
    ctx.scale(scale, scale);

    // Highlight ring if player can pick up
    if (nearPlayer && !state.player.carrying && pallet.quantity > 0 && state.mode === 'playing') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      roundRect(ctx, -38, -29, 76, 58, 10);
      ctx.stroke();
    }

    // Shadow & wooden pallet slats
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, -30, -21, 66, 50, 5);
    ctx.fill();

    ctx.fillStyle = '#9c7143';
    roundRect(ctx, -33, -25, 66, 50, 5);
    ctx.fill();
    ctx.strokeStyle = '#684723';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (let sy = -15; sy <= 15; sy += 10) {
      ctx.beginPath();
      ctx.moveTo(-31, sy);
      ctx.lineTo(31, sy);
      ctx.stroke();
    }

    // Stacked material visual items based on quantity
    const visible = Math.min(6, pallet.quantity);
    for (let i = 0; i < visible; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const ix = -22 + col * 17;
      const iy = -14 + row * 14;
      drawMaterialIcon(ctx, pallet.type, ix, iy, 14, 11);
    }

    // Quantity pill
    ctx.fillStyle = pallet.quantity > 0 ? 'rgba(17, 24, 39, 0.9)' : 'rgba(127, 29, 29, 0.92)';
    roundRect(ctx, 10, -32, 28, 16, 8);
    ctx.fill();
    ctx.fillStyle = pallet.quantity > 0 ? '#f8fafc' : '#fecaca';
    ctx.font = '700 10px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(pallet.quantity), 24, -20);

    // Shortage warning badge pulsing on low/empty pallets
    if (pallet.isEmpty() || pallet.isLow()) {
      const warnPulse = 0.55 + 0.45 * Math.sin(state.worldTime * 7);
      const isEmpty = pallet.isEmpty();
      ctx.save();
      ctx.globalAlpha = warnPulse;
      ctx.fillStyle = isEmpty ? '#ef4444' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(-26, -24, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 11px "Segoe UI", sans-serif';
      ctx.fillText('!', -26, -20);
      ctx.restore();
    }

    // Label below pallet
    ctx.fillStyle = 'rgba(30, 36, 44, 0.8)';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.fillText(meta.short, 0, 36);

    ctx.restore();
  }
}

export function drawMaterialIcon(ctx, type, x, y, w = 16, h = 12) {
  const meta = MATERIALS[type];
  ctx.fillStyle = meta.color;
  ctx.strokeStyle = meta.dark;
  ctx.lineWidth = 1.4;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  if (type === 'timber') {
    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h * 0.5);
    ctx.lineTo(x + w - 2, y + h * 0.5);
    ctx.stroke();
  } else if (type === 'brick') {
    ctx.strokeStyle = '#f3d8cf';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.moveTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.5, y + h * 0.5);
    ctx.stroke();
  } else if (type === 'steel') {
    ctx.fillStyle = meta.accent;
    ctx.fillRect(x + 1, y + 2, w - 2, 2.5);
    ctx.fillRect(x + 1, y + h - 4.5, w - 2, 2.5);
  } else if (type === 'electrical') {
    // Insulated electrical supply box with bright lightning bolt
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.55, y + 1.5);
    ctx.lineTo(x + w * 0.34, y + h * 0.54);
    ctx.lineTo(x + w * 0.52, y + h * 0.54);
    ctx.lineTo(x + w * 0.42, y + h - 1.5);
    ctx.lineTo(x + w * 0.68, y + h * 0.45);
    ctx.lineTo(x + w * 0.5, y + h * 0.45);
    ctx.closePath();
    ctx.fill();
  } else {
    // Cement bags band
    ctx.fillStyle = meta.accent;
    ctx.fillRect(x + 3, y + 3, w - 6, 3);
  }
}

export function drawPointerMarker(ctx, input, state) {
  if (!input.pointerTarget || state.mode !== 'playing') return;
  const pt = input.pointerTarget;
  const pulse = 0.5 + 0.5 * Math.sin(state.worldTime * 8);
  ctx.save();
  ctx.strokeStyle = `rgba(59, 130, 246, ${0.45 + pulse * 0.45})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 10 + pulse * 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawWorkers(ctx, state) {
  const selected = state.getSelectedWorker?.();
  const dragging = state.getDraggingWorker?.();
  const t = state.worldTime;

  // 1. Subtle ambient curved task connections for all assigned AI workers
  for (const w of state.workers) {
    const isSel = selected && selected.id === w.id;
    const isDrag = dragging && dragging.id === w.id;
    const target = w.state === 'toPallet' ? w.targetPallet : w.targetZone;
    if (!target || isDrag) continue;
    drawTaskArc(ctx, w.x, w.y, target.x, target.y, {
      color: w.accentColor || '#38bdf8',
      alpha: isSel ? 0.85 : 0.26,
      width: isSel ? 2.8 : 1.5,
      dashOffset: isSel ? -t * 32 : -t * 14,
      showArrow: isSel,
      pinned: Boolean(w.priorityZoneId),
    });
  }

  // 2. Depth-sorted crew sprites
  const all = [...state.workers, state.player].sort((a, b) => a.y - b.y);
  for (const w of all) {
    drawWorker(ctx, w, t);
  }

  // 3. Live drag-to-assign curved tether & cursor validation badge
  if (dragging && state.dragPoint) {
    const val = state.hoverValidation;
    const arcColor = val ? val.color : dragging.accentColor;
    drawTaskArc(ctx, dragging.x, dragging.y, state.dragPoint.x, state.dragPoint.y, {
      color: arcColor,
      alpha: 0.95,
      width: 3.4,
      dashOffset: -t * 44,
      showArrow: true,
      pinned: true,
    });
    if (val) {
      drawValidationTag(ctx, state.dragPoint.x, state.dragPoint.y - 20, val.label, val.color);
    } else {
      drawValidationTag(ctx, state.dragPoint.x, state.dragPoint.y - 20, `DROP ${dragging.name.toUpperCase()} ON ZONE`, dragging.accentColor);
    }
  } else if (selected && !selected.isPlayer && state.hoveredZoneId && state.hoverValidation) {
    const zone = state.zones.find((z) => z.zoneId === state.hoveredZoneId);
    if (zone) {
      drawValidationTag(ctx, zone.x, zone.rectY - 10, state.hoverValidation.label, state.hoverValidation.color);
    }
  }
}

function drawTaskArc(ctx, x1, y1, x2, y2, opts) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 18) return;

  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5 - Math.min(48, dist * 0.16);

  ctx.save();
  ctx.globalAlpha = opts.alpha;
  ctx.strokeStyle = opts.color;
  ctx.lineWidth = opts.width;
  ctx.setLineDash(opts.pinned ? [8, 5] : [5, 7]);
  ctx.lineDashOffset = opts.dashOffset;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (opts.showArrow) {
    const ang = Math.atan2(y2 - my, x2 - mx);
    ctx.fillStyle = opts.color;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(ang - 0.48) * 11, y2 - Math.sin(ang - 0.48) * 11);
    ctx.lineTo(x2 - Math.cos(ang + 0.48) * 11, y2 - Math.sin(ang + 0.48) * 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawValidationTag(ctx, x, y, text, color) {
  ctx.save();
  ctx.font = '800 10px "Consolas", monospace';
  const w = ctx.measureText(text).width + 16;
  const h = 20;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  roundRect(ctx, x - w * 0.5, y - h * 0.5, w, h, 999);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y + 3.5);
  ctx.restore();
}

function drawWorker(ctx, worker, worldTime) {
  const anim = worker.animState;
  const status = worker.getStatusInfo();
  const isIdle = anim === 'idle';
  const pulse = 0.5 + 0.5 * Math.sin(worldTime * 6.2);

  const bob = worker.isMoving
    ? Math.sin(worker.walkPhase) * 2.3
    : Math.sin(worldTime * 2.6 + worker.id) * 0.85;
  const swing = worker.isMoving ? Math.sin(worker.walkPhase) * 5.2 : 0;
  const hammerOffset = worker.isHammering ? Math.sin(worker.hammerTimer) * 7.5 : 0;
  const headAngle = isIdle ? worker.idleLookAngle : 0;

  ctx.save();
  ctx.translate(worker.x, worker.y);

  // Hover highlight halo
  if (worker.hovered && !worker.selected) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 6, 22, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Selected pulsing ring (for any selected worker)
  if (worker.selected) {
    ctx.strokeStyle = worker.accentColor || '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 6, 23 + pulse * 3, 14 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -worldTime * 18;
    ctx.beginPath();
    ctx.ellipse(0, 6, 27 + pulse * 3, 16.5 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (worker.isPlayer) {
    // Subtle permanent blue ring under player Foreman
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 6, 20, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Active working ground ring
  if (worker.isHammering) {
    ctx.strokeStyle = status.color;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.35 + pulse * 0.35;
    ctx.beginPath();
    ctx.ellipse(0, 7, 17 + pulse * 4, 10 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Caution proximity warning halo when close to a moving forklift/cart/equipment
  if (worker.nearBlocker) {
    ctx.strokeStyle = `rgba(245, 179, 26, ${0.42 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 6, 25 + pulse * 3, 15 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Contact shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(2, 8, 13.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body & tools rotated toward facing direction
  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(worker.facing - Math.PI * 0.5);

  // Subtle shoulder sway during idle breathing
  if (isIdle) {
    ctx.scale(1 + Math.sin(worldTime * 2.6 + worker.id) * 0.03, 1);
  }

  // Shoulders / role hi-vis vest torso
  ctx.fillStyle = worker.vestColor;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -13.5, -7, 27, 15, 7);
  ctx.fill();
  ctx.stroke();

  // Reflective hi-vis stripes (unique trim per role)
  ctx.fillStyle = worker.role === 'electrician' ? 'rgba(224, 242, 254, 0.85)' : 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(-9.5, -6, 3, 13);
  ctx.fillRect(6.5, -6, 3, 13);

  // Tool belt / waist pouch detail for Mason & Electrician
  if (worker.role === 'mason' || worker.role === 'electrician') {
    ctx.fillStyle = worker.beltColor;
    ctx.fillRect(-11, -7, 22, 3.2);
    ctx.fillStyle = worker.role === 'electrician' ? '#38bdf8' : '#b45309';
    ctx.fillRect(-12, -5, 4.5, 5);
    ctx.fillRect(7.5, -5, 4.5, 5);
  }

  // Radio badge on Foreman shoulder
  if (worker.role === 'foreman') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-11.5, -2, 3.5, 5);
  }

  // Hands / arms
  ctx.fillStyle = PALETTE.skin;
  const idleArmShift = isIdle ? Math.sin(worldTime * 2 + worker.id) * 1.1 : 0;
  ctx.beginPath();
  ctx.arc(-12, 6 + swing * 0.6 + idleArmShift, 4.5, 0, Math.PI * 2);
  ctx.arc(12, 6 - swing * 0.6 + hammerOffset * 0.5 - idleArmShift * 0.4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Role-specific idle prop (Foreman holds clipboard while standing by)
  if (isIdle && worker.role === 'foreman' && !worker.carrying) {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-16, 4, 8, 10);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-14.5, 5.5, 5, 7);
  }

  // Role-specific animated work tools when building
  if (worker.isHammering) {
    drawWorkerTool(ctx, worker, hammerOffset, worldTime);
  }

  // Head / Hardhat (turns subtly during idle look-around)
  ctx.save();
  ctx.rotate(headAngle);
  ctx.fillStyle = worker.hatColor;
  ctx.strokeStyle = worker.role === 'electrician' ? 'rgba(15, 23, 42, 0.72)' : 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -1, 10.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hardhat brim & center ridge
  ctx.fillStyle = worker.hatColor;
  ctx.beginPath();
  ctx.ellipse(0, 4.2, 9.6, 4.4, 0, 0, Math.PI);
  ctx.fill();

  if (worker.role === 'electrician') {
    // Crisp insulated blue lightning stripe on white helmet
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-2.2, -9.2, 4.4, 11);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-1, -6, 2, 5);
  } else if (worker.role === 'mason') {
    // White safety stripe on orange mason helmet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillRect(-2, -9, 4, 11);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-2, -9, 4, 11);
  }
  ctx.restore();

  // Carried material crate rendered clearly in front of the worker
  if (worker.carrying) {
    drawMaterialIcon(ctx, worker.carrying, -10, 8, 20, 14);
  }

  ctx.restore();

  // Floating role badge + name tag + visual status dot
  const labelY = -22 + bob;
  const tagText = worker.isPlayer ? 'YOU' : worker.name;
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';

  // Status indicator pill behind name for instant readability
  const pillW = Math.max(44, ctx.measureText(tagText).width + 20);
  ctx.fillStyle = worker.selected ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.76)';
  roundRect(ctx, -pillW * 0.5, labelY - 10, pillW, 14, 7);
  ctx.fill();
  if (worker.selected) {
    ctx.strokeStyle = worker.accentColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Colored live status dot (Green=Build, Amber=Haul, Blue=Fetch, Grey=Idle)
  ctx.fillStyle = status.color;
  ctx.beginPath();
  ctx.arc(-pillW * 0.5 + 7, labelY - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = worker.isPlayer ? '#dbeafe' : '#f8fafc';
  ctx.fillText(tagText, 4, labelY + 0.5);

  // Subtle fatigue meter under AI workers once fatigue builds up
  if (!worker.isPlayer && worker.fatigue >= 45) {
    const fw = 30;
    const ratio = Math.min(1, worker.fatigue / 100);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRect(ctx, -fw * 0.5, 14, fw, 4, 2);
    ctx.fill();
    ctx.fillStyle = worker.isTired ? '#ef4444' : '#f59e0b';
    roundRect(ctx, -fw * 0.5, 14, fw * ratio, 4, 2);
    ctx.fill();
  }

  // Tiny role code pill above selected or idle/working AI workers
  if (!worker.isPlayer && (worker.selected || worker.hovered || worker.isHammering)) {
    const roleTag = worker.isHammering && worker.hasSpecialtyFor(worker.workingZone?.materialType)
      ? `${worker.roleMeta.shortLabel} ★`
      : worker.roleMeta.shortLabel;
    ctx.font = '800 8px "Consolas", monospace';
    ctx.fillStyle = worker.accentColor;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.strokeText(roleTag, 0, labelY - 13);
    ctx.fillText(roleTag, 0, labelY - 13);
  }

  ctx.restore();
}

function drawWorkerTool(ctx, worker, swingOffset, worldTime) {
  const tool = worker.roleMeta.tool;

  if (tool === 'trowel') {
    // Mason: horizontal sweeping masonry trowel + mortar glint
    ctx.save();
    ctx.translate(12 + swingOffset * 0.35, 9);
    ctx.rotate(-0.55 + swingOffset * 0.08);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-1.5, -2, 3, 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, 17);
    ctx.lineTo(-5, 6);
    ctx.lineTo(5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  } else if (tool === 'wrench') {
    // Electrician: insulated wrench/probe with flickering cyan arc sparks
    ctx.save();
    ctx.translate(13, 8 + swingOffset * 0.45);
    ctx.rotate(-0.35 + swingOffset * 0.07);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-1.8, -2, 3.6, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-2.6, 7, 5.2, 6);
    if (Math.sin(worldTime * 28 + worker.id) > 0.25) {
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(0, 14, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 14, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // General Labourer / Foreman: claw hammer swing
    ctx.save();
    ctx.translate(13, 8 + swingOffset * 0.6);
    ctx.rotate(-0.4 + swingOffset * 0.08);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-1.5, -2, 3, 12);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-5, 7, 10, 5);
    ctx.restore();
  }
}

export function drawGuidedIndicator(ctx, state) {
  if (state.mode !== 'playing' || !state.site?.isTraining) return;
  const guide = state.getGuidedObjective?.();
  if (!guide || !guide.targetType || !guide.targetId) return;

  let tx = 0;
  let ty = 0;
  if (guide.targetType === 'pallet') {
    const pallet = state.pallets.find((p) => p.type === guide.targetId);
    if (!pallet) return;
    tx = pallet.x;
    ty = pallet.y - 44;
  } else {
    const zone = state.zones.find((z) => z.zoneId === guide.targetId);
    if (!zone || zone.completed) return;
    tx = zone.x;
    ty = zone.rectY - 18;
  }

  const bounce = Math.sin(state.worldTime * 5.2) * 5;
  ctx.save();
  ctx.translate(tx, ty + bounce);

  ctx.font = '800 10px "Consolas", monospace';
  const text = guide.stepLabel;
  const w = Math.max(48, ctx.measureText(text).width + 14);
  ctx.fillStyle = 'rgba(245, 179, 26, 0.96)';
  roundRect(ctx, -w * 0.5, -16, w, 17, 8);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Downward pointer arrow
  ctx.fillStyle = '#f5b31a';
  ctx.beginPath();
  ctx.moveTo(-5, 1);
  ctx.lineTo(5, 1);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, -4);
  ctx.restore();
}

export function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    if (p.shape === 'square') {
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '800 13px "Segoe UI", sans-serif';
  for (const t of state.floatingTexts) {
    ctx.globalAlpha = t.alpha;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
}
