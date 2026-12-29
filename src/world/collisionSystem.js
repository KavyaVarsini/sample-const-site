import { WORLD } from '../core/config.js';

/**
 * Centralized collision detection, solid obstacle resolution, and blocked-path
 * inspection shared by workers, player Foreman, moving blockers, storage
 * locations (pallets), construction zones, and fixed site structures.
 */

export function resolveCircleRect(actor, rect, padding = 0) {
  const rx = rect.x - padding;
  const ry = rect.y - padding;
  const rw = rect.width + padding * 2;
  const rh = rect.height + padding * 2;

  const closestX = Math.max(rx, Math.min(actor.x, rx + rw));
  const closestY = Math.max(ry, Math.min(actor.y, ry + rh));
  const dx = actor.x - closestX;
  const dy = actor.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = actor.radius;

  if (distSq >= r * r) return false;

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    actor.x += (dx / dist) * push;
    actor.y += (dy / dist) * push;
  } else {
    // Center is inside rect: push out along shortest axis.
    const left = Math.abs(actor.x - rx);
    const right = Math.abs(rx + rw - actor.x);
    const top = Math.abs(actor.y - ry);
    const bottom = Math.abs(ry + rh - actor.y);
    const min = Math.min(left, right, top, bottom);
    if (min === left) actor.x = rx - r;
    else if (min === right) actor.x = rx + rw + r;
    else if (min === top) actor.y = ry - r;
    else actor.y = ry + rh + r;
  }

  clampActor(actor);
  return true;
}

export function resolveCircleCircle(actor, cx, cy, cr) {
  const minDist = actor.radius + cr;
  let dx = actor.x - cx;
  let dy = actor.y - cy;
  let distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;

  let dist = Math.sqrt(distSq);
  if (dist < 0.001) {
    dx = 1;
    dy = 0;
    dist = 1;
  }
  const push = minDist - dist;
  actor.x += (dx / dist) * push;
  actor.y += (dy / dist) * push;
  clampActor(actor);
  return true;
}

export function resolveActorPair(a, b) {
  const minDist = (a.radius + b.radius) * 0.88;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;

  let dist = Math.sqrt(distSq);
  if (dist < 0.001) {
    dx = 1;
    dy = 0;
    dist = 1;
  }
  const overlap = minDist - dist;
  const nx = dx / dist;
  const ny = dy / dist;

  // Player pushes AI slightly more gently so control stays crisp.
  const aWeight = a.isPlayer ? 0.25 : 0.5;
  const bWeight = b.isPlayer ? 0.25 : 0.5;
  const sum = aWeight + bWeight;

  a.x -= nx * overlap * (aWeight / sum);
  a.y -= ny * overlap * (aWeight / sum);
  b.x += nx * overlap * (bWeight / sum);
  b.y += ny * overlap * (bWeight / sum);

  clampActor(a);
  clampActor(b);
  return true;
}

export function clampActor(actor) {
  const pad = WORLD.padding;
  actor.x = Math.max(pad, Math.min(WORLD.width - pad, actor.x));
  actor.y = Math.max(pad, Math.min(WORLD.height - pad, actor.y));
}

/**
 * Extracts solid world colliders from fixed site layout data so workers and
 * the player walk naturally around buildings, containers, and parked machinery.
 */
export function buildSiteObstacles(site) {
  const rects = [];
  const circles = [];

  if (site.office) {
    rects.push({ x: site.office.x, y: site.office.y, width: site.office.width, height: site.office.height, label: 'Site Office' });
  }

  for (const s of site.structures || []) {
    if (s.kind === 'container' || s.kind === 'unfinishedWing' || s.kind === 'portaPotty' || s.kind === 'generator') {
      rects.push({ x: s.x, y: s.y, width: s.width, height: s.height, label: s.label || s.kind });
    } else if (s.kind === 'dirtMound') {
      circles.push({ x: s.x, y: s.y, r: Math.min(s.rx, s.ry) * 0.92, label: 'Dirt Mound' });
    }
  }

  for (const m of site.machinery || []) {
    if (m.kind === 'excavator') {
      circles.push({ x: m.x, y: m.y, r: 28, label: 'Excavator' });
    } else if (m.kind === 'dumpTruck') {
      circles.push({ x: m.x, y: m.y, r: 29, label: 'Dump Truck' });
    } else if (m.kind === 'roller') {
      circles.push({ x: m.x, y: m.y, r: 22, label: 'Road Roller' });
    }
  }

  return { rects, circles };
}

/**
 * Resolves all world collisions for crew actors in a consistent, non-trapping order.
 * Returns a summary object of collision counts for telemetry & tests.
 */
export function resolveWorldCollisions({ actors, blockers, pallets, zones, obstacles }) {
  let blockerHits = 0;
  let structureHits = 0;
  let palletHits = 0;
  let crowdHits = 0;

  // 1. Workers <-> Workers soft separation
  for (let i = 0; i < actors.length; i += 1) {
    for (let j = i + 1; j < actors.length; j += 1) {
      if (resolveActorPair(actors[i], actors[j])) {
        crowdHits += 1;
      }
    }
  }

  // 2. Each actor vs storage pallets, completed buildings, fixed props, and moving blockers
  for (const actor of actors) {
    // Solid inner footprint of storage pallets (pickup radius remains generously reachable outside)
    for (const pallet of pallets) {
      const rect = {
        x: pallet.x - 24,
        y: pallet.y - 16,
        width: 48,
        height: 32,
      };
      if (resolveCircleRect(actor, rect)) {
        palletHits += 1;
      }
    }

    // Completed construction zones become solid structures
    for (const zone of zones) {
      if (!zone.completed) continue;
      if (
        resolveCircleRect(actor, {
          x: zone.rectX,
          y: zone.rectY,
          width: zone.width,
          height: zone.height,
        })
      ) {
        structureHits += 1;
      }
    }

    // Fixed site buildings, containers, and parked machinery
    if (obstacles) {
      for (const rect of obstacles.rects) {
        if (resolveCircleRect(actor, rect)) structureHits += 1;
      }
      for (const c of obstacles.circles) {
        if (resolveCircleCircle(actor, c.x, c.y, c.r)) structureHits += 1;
      }
    }

    // Moving blockers resolved last so nobody ever gets pushed inside a forklift/cart
    for (const blocker of blockers) {
      if (blocker.resolveActorCollision(actor)) {
        blockerHits += 1;
      }
    }
  }

  return { blockerHits, structureHits, palletHits, crowdHits };
}

/**
 * Checks whether a straight line segment from (x1, y1) to (x2, y2) is currently
 * intersected by any moving blocker's caution radius.
 */
export function findBlockerOnSegment(x1, y1, x2, y2, blockers = []) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return null;

  for (const b of blockers) {
    const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / lenSq));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    if (Math.hypot(b.x - px, b.y - py) <= b.radius + 14) {
      return b;
    }
  }
  return null;
}

/**
 * Checks whether a target click point sits inside a solid building/obstacle
 * and returns a descriptive label if blocked.
 */
export function findSolidAtPoint(pt, zones, obstacles) {
  if (!pt) return null;

  for (const zone of zones) {
    if (zone.completed && zone.containsPoint(pt.x, pt.y, 0)) {
      return { kind: 'completedZone', label: `${zone.name} (Complete)`, zone };
    }
  }

  if (obstacles) {
    for (const r of obstacles.rects) {
      if (pt.x >= r.x && pt.x <= r.x + r.width && pt.y >= r.y && pt.y <= r.y + r.height) {
        return { kind: 'structure', label: r.label };
      }
    }
    for (const c of obstacles.circles) {
      if (Math.hypot(pt.x - c.x, pt.y - c.y) <= c.r) {
        return { kind: 'machinery', label: c.label };
      }
    }
  }

  return null;
}
