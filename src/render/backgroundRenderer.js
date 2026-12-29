import { WORLD, PALETTE } from '../core/config.js';
import { roundRect } from './siteRenderer.js';

/**
 * Builds and caches the static background layer onto an offscreen canvas so
 * terrain, distinct site zones, roads, fences, and fixed construction structures
 * render crisply in a single fast drawImage call each frame.
 */
export class BackgroundLayer {
  constructor(patterns) {
    this.patterns = patterns;
    this.cache = document.createElement('canvas');
    this.cache.width = WORLD.width;
    this.cache.height = WORLD.height;
    this.cachedSiteId = null;
  }

  ensureSite(site) {
    if (this.cachedSiteId === site.id) return;
    this.cachedSiteId = site.id;
    const ctx = this.cache.getContext('2d');
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    this._renderStaticSite(ctx, site);
  }

  draw(ctx, site) {
    this.ensureSite(site);
    ctx.drawImage(this.cache, 0, 0);
  }

  _renderStaticSite(ctx, site) {
    const { patterns } = this;

    // Outer landscaped grass lawn
    ctx.fillStyle = patterns.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Subtle meadow soil shoulder along the road
    ctx.fillStyle = '#9b8d72';
    ctx.fillRect(0, WORLD.height - 69, WORLD.width, 7);

    // Access road along bottom perimeter
    ctx.fillStyle = patterns.asphalt;
    ctx.fillRect(0, WORLD.height - 62, WORLD.width, 62);
    ctx.fillStyle = '#cfd5dc';
    ctx.fillRect(0, WORLD.height - 62, WORLD.width, 3);

    // Dashed yellow center stripe
    ctx.save();
    ctx.strokeStyle = PALETTE.roadStripe;
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 18]);
    ctx.beginPath();
    ctx.moveTo(0, WORLD.height - 31);
    ctx.lineTo(WORLD.width, WORLD.height - 31);
    ctx.stroke();
    ctx.setLineDash([]);

    // Driveway ramp connecting bottom road into delivery bay gate
    ctx.fillStyle = '#5c646f';
    ctx.fillRect(80, WORLD.height - 76, 158, 18);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let cx = 92; cx <= 222; cx += 22) {
      ctx.moveTo(cx, WORLD.height - 59);
      ctx.lineTo(cx, WORLD.height - 46);
    }
    ctx.stroke();
    ctx.restore();

    // Main graded earth construction pad
    const padX = 46;
    const padY = 44;
    const padW = WORLD.width - 92;
    const padH = WORLD.height - 118;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 22, 18, 0.22)';
    roundRect(ctx, padX + 5, padY + 6, padW, padH, 16);
    ctx.fill();

    ctx.fillStyle = patterns.dirt;
    roundRect(ctx, padX, padY, padW, padH, 16);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#9a7e56';
    ctx.stroke();
    ctx.restore();

    // Distinct functional site areas
    this._drawDistinctAreas(ctx, site, patterns);

    // Tire haul lanes connecting Storage Yard -> Work Zone -> Equipment Zone
    this._drawHaulTracks(ctx);

    // Fixed background construction structures (containers, scaffolding, unfinished wing)
    this._drawStructures(ctx, site.structures || []);

    // Perimeter fence & site office
    this._drawPerimeterFence(ctx, padX, padY, padW, padH);
    this._drawOfficeTrailer(ctx, site.office);

    // Static site props (cones, barrels, trees, safety sign; mixer is animated separately)
    this._drawStaticProps(ctx, site.props || []);
  }

  _drawDistinctAreas(ctx, site, patterns) {
    const areas = site.areas;
    if (!areas) return;

    // 1. Admin & Safety Zone (concrete apron)
    if (areas.admin) {
      const a = areas.admin;
      ctx.save();
      ctx.fillStyle = patterns.concreteApron;
      roundRect(ctx, a.x, a.y, a.width, a.height, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.font = '800 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(a.label, a.x + 10, a.y + a.height - 8);
      ctx.restore();
    }

    // 2. Storage & Material Yard (compacted gravel with painted bay lines)
    if (areas.storage) {
      const s = areas.storage;
      ctx.save();
      ctx.fillStyle = patterns.gravel;
      roundRect(ctx, s.x, s.y, s.width, s.height, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 79, 89, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Painted bay stalls dynamically matching the site's actual yard pallets
      ctx.strokeStyle = 'rgba(245, 179, 26, 0.48)';
      ctx.lineWidth = 1.6;
      for (const p of site.pallets || []) {
        if (p.type === 'electrical') continue;
        ctx.strokeRect(p.x - 40, p.y - 30, 80, 60);
      }

      ctx.fillStyle = 'rgba(35, 42, 50, 0.66)';
      ctx.font = '800 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.label, s.x + s.width * 0.5 + 14, s.y + 18);
      ctx.restore();

      // Dedicated Electrical Supplies Lockup pad only on sites with electrical supplies
      const hasElectrical = (site.pallets || []).some((p) => p.type === 'electrical');
      if (hasElectrical) {
        ctx.save();
        ctx.fillStyle = 'rgba(14, 116, 144, 0.16)';
        roundRect(ctx, 252, 464, 86, 86, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        roundRect(ctx, 252, 464, 86, 86, 10);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(12, 74, 110, 0.78)';
        ctx.font = '800 8.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ELECTRICAL', 295, 476);
        ctx.restore();
      }
    }

    // 3. Active Construction Work Zone (excavated sandy soil + drafting grid)
    if (areas.workZone) {
      const w = areas.workZone;
      ctx.save();
      ctx.fillStyle = patterns.excavatedSoil;
      roundRect(ctx, w.x, w.y, w.width, w.height, 12);
      ctx.fill();

      // Subtle architectural blueprint survey grid
      ctx.save();
      roundRect(ctx, w.x, w.y, w.width, w.height, 12);
      ctx.clip();
      ctx.strokeStyle = 'rgba(72, 54, 34, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = w.x; gx <= w.x + w.width; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, w.y);
        ctx.lineTo(gx, w.y + w.height);
        ctx.stroke();
      }
      for (let gy = w.y; gy <= w.y + w.height; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(w.x, gy);
        ctx.lineTo(w.x + w.width, gy);
        ctx.stroke();
      }
      ctx.restore();

      // Caution perimeter outline
      ctx.strokeStyle = 'rgba(245, 179, 26, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([14, 10]);
      roundRect(ctx, w.x, w.y, w.width, w.height, 12);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(66, 48, 28, 0.65)';
      ctx.font = '800 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(w.label, w.x + 14, w.y + 18);
      ctx.restore();
    }

    // 4. Heavy Equipment & Staging Zone (reinforced gravel-concrete pad)
    if (areas.equipment) {
      const e = areas.equipment;
      ctx.save();
      ctx.fillStyle = 'rgba(130, 138, 148, 0.44)';
      roundRect(ctx, e.x, e.y, e.width, e.height, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.48)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hazard diagonal border corner strip
      ctx.fillStyle = 'rgba(245, 179, 26, 0.65)';
      ctx.fillRect(e.x + 14, e.y + 12, 36, 4);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.68)';
      ctx.font = '800 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(e.label, e.x + e.width * 0.5, e.y + 28);
      ctx.restore();
    }
  }

  _drawHaulTracks(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 88, 52, 0.22)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    // Twin wheel ruts connecting material yard to main site center
    ctx.beginPath();
    ctx.moveTo(258, 392); ctx.lineTo(410, 392);
    ctx.moveTo(258, 412); ctx.lineTo(410, 412);
    // Secondary route toward equipment pad
    ctx.moveTo(990, 405); ctx.lineTo(1065, 405);
    ctx.stroke();
    ctx.restore();
  }

  _drawStructures(ctx, structures) {
    for (const s of structures) {
      ctx.save();
      if (s.kind === 'container') {
        this._drawShippingContainer(ctx, s);
      } else if (s.kind === 'unfinishedWing') {
        this._drawUnfinishedBuildingWing(ctx, s);
      } else if (s.kind === 'scaffolding') {
        this._drawScaffolding(ctx, s);
      } else if (s.kind === 'pipeRack') {
        this._drawPipeRack(ctx, s);
      } else if (s.kind === 'spool') {
        this._drawCableSpool(ctx, s);
      } else if (s.kind === 'dirtMound') {
        this._drawDirtMound(ctx, s);
      } else if (s.kind === 'portaPotty') {
        this._drawPortaPotty(ctx, s);
      } else if (s.kind === 'generator') {
        this._drawGenerator(ctx, s);
      }
      ctx.restore();
    }
  }

  _drawShippingContainer(ctx, s) {
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, s.x + 5, s.y + 6, s.width, s.height, 4);
    ctx.fill();

    ctx.fillStyle = s.color || '#2b5f8c';
    roundRect(ctx, s.x, s.y, s.width, s.height, 4);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Corrugated steel roof ribs
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    for (let ry = s.y + 10; ry < s.y + s.height - 6; ry += 10) {
      ctx.beginPath();
      ctx.moveTo(s.x + 4, ry);
      ctx.lineTo(s.x + s.width - 4, ry);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(s.x + s.width * 0.5, s.y + s.height * 0.5);
    ctx.rotate(-Math.PI * 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '800 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label || 'STORE', 0, 3);
    ctx.restore();
  }

  _drawUnfinishedBuildingWing(ctx, s) {
    // Adjacent background building under construction (concrete columns + rebar + blue tarp)
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, s.x + 6, s.y + 7, s.width, s.height, 5);
    ctx.fill();

    // Poured slab base
    ctx.fillStyle = '#aeb6bf';
    roundRect(ctx, s.x, s.y, s.width, s.height, 4);
    ctx.fill();
    ctx.strokeStyle = '#5c6670';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Partial masonry wall on top edge
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(s.x, s.y, s.width, 12);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(s.x + 16, s.y + 12, 82, 34);

    // Blue waterproof construction tarp draped over wing corner
    ctx.fillStyle = 'rgba(37, 99, 235, 0.72)';
    roundRect(ctx, s.x + s.width - 78, s.y + 8, 68, 42, 4);
    ctx.fill();
    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Exposed concrete rebar columns
    for (let cx = s.x + 18; cx < s.x + s.width; cx += 62) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx - 5, s.y + s.height - 14, 10, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx - 2, s.y + s.height - 11, 2, 2);
      ctx.fillRect(cx + 1, s.y + s.height - 11, 2, 2);
    }

    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.font = '800 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLOCK B — UNDER CONSTRUCTION', s.x + s.width * 0.5, s.y + 34);
  }

  _drawScaffolding(ctx, s) {
    ctx.fillStyle = 'rgba(148, 108, 66, 0.85)';
    ctx.fillRect(s.x, s.y, s.width, s.height);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x, s.y, s.width, s.height);

    // Cross tubular frames
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    const isHorizontal = s.width > s.height;
    if (isHorizontal) {
      for (let x = s.x + 22; x < s.x + s.width; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, s.y);
        ctx.lineTo(x, s.y + s.height);
        ctx.stroke();
      }
    } else {
      for (let y = s.y + 22; y < s.y + s.height; y += 26) {
        ctx.beginPath();
        ctx.moveTo(s.x, y);
        ctx.lineTo(s.x + s.width, y);
        ctx.stroke();
      }
    }
  }

  _drawPipeRack(ctx, s) {
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, s.x + 4, s.y + 5, s.width, s.height, 4);
    ctx.fill();

    // Wooden skids
    ctx.fillStyle = '#7c552d';
    ctx.fillRect(s.x, s.y + 12, s.width, 6);
    ctx.fillRect(s.x, s.y + s.height - 18, s.width, 6);

    // Steel/PVC stacked pipes
    const pipeColors = ['#64748b', '#94a3b8', '#475569', '#38bdf8'];
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = pipeColors[i % pipeColors.length];
      roundRect(ctx, s.x + 4 + i * 10, s.y + 2, 8, s.height - 4, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  _drawCableSpool(ctx, s) {
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.arc(s.x + 3, s.y + 4, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b4804a';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6c4722';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawDirtMound(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(38, 28, 16, 0.24)';
    ctx.beginPath();
    ctx.ellipse(5, 7, s.rx, s.ry, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a48152';
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ba9768';
    ctx.beginPath();
    ctx.ellipse(-6, -5, s.rx * 0.72, s.ry * 0.65, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cda97c';
    ctx.beginPath();
    ctx.ellipse(-11, -9, s.rx * 0.38, s.ry * 0.35, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawPortaPotty(ctx, s) {
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, s.x + 3, s.y + 4, s.width, s.height, 4);
    ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    roundRect(ctx, s.x, s.y, s.width, s.height, 4);
    ctx.fill();
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    roundRect(ctx, s.x + 6, s.y + 6, s.width - 12, s.height - 12, 3);
    ctx.fill();
  }

  _drawGenerator(ctx, s) {
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, s.x + 3, s.y + 4, s.width, s.height, 4);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    roundRect(ctx, s.x, s.y, s.width, s.height, 4);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(s.x + 5, s.y + 6, s.width - 10, s.height - 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 7px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GEN', s.x + s.width * 0.5, s.y + s.height * 0.5 + 3);
  }

  _drawPerimeterFence(ctx, x, y, w, h) {
    ctx.save();
    const postGap = 62;
    const gateLeft = 78;
    const gateRight = 244;
    ctx.strokeStyle = '#6c5a44';
    ctx.lineWidth = 2.2;

    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y);
    ctx.moveTo(x, y + h); ctx.lineTo(gateLeft, y + h);
    ctx.moveTo(gateRight, y + h); ctx.lineTo(x + w, y + h);
    ctx.moveTo(x, y); ctx.lineTo(x, y + h);
    ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h);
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

    // Yellow swing gate pillars
    ctx.fillStyle = PALETTE.hazardYellow;
    ctx.fillRect(gateLeft - 4, y + h - 6, 8, 12);
    ctx.fillRect(gateRight - 4, y + h - 6, 8, 12);
    ctx.restore();
  }

  _drawOfficeTrailer(ctx, office) {
    ctx.save();
    ctx.fillStyle = PALETTE.shadow;
    roundRect(ctx, office.x + 6, office.y + 8, office.width, office.height, 8);
    ctx.fill();

    ctx.fillStyle = '#edf1f5';
    roundRect(ctx, office.x, office.y, office.width, office.height, 8);
    ctx.fill();
    ctx.strokeStyle = '#7b8794';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ribbed roof seams
    ctx.strokeStyle = 'rgba(123, 135, 148, 0.35)';
    ctx.lineWidth = 1.5;
    for (let rx = office.x + 18; rx < office.x + office.width; rx += 18) {
      ctx.beginPath();
      ctx.moveTo(rx, office.y + 6);
      ctx.lineTo(rx, office.y + office.height - 6);
      ctx.stroke();
    }

    // Wooden entrance steps
    ctx.fillStyle = '#8b633c';
    ctx.fillRect(office.x + 24, office.y + office.height - 2, 34, 8);

    // AC housing (fan blades animated on top in drawAmbientEnvironment)
    ctx.fillStyle = '#9aa5b1';
    roundRect(ctx, office.x + office.width - 42, office.y + 18, 28, 28, 4);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(office.x + office.width - 28, office.y + 32, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#334e68';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SITE OFFICE', office.x + 14, office.y + 44);
    ctx.restore();
  }

  _drawStaticProps(ctx, props) {
    for (const prop of props) {
      if (prop.kind === 'mixer') continue; // Rendered dynamically in machineryRenderer
      ctx.save();
      ctx.translate(prop.x, prop.y);

      if (prop.kind === 'cones') {
        const pts = [[-14, -6], [4, 4], [18, -10]];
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
      } else if (prop.kind === 'barrels') {
        // Yellow spill containment berm
        ctx.fillStyle = 'rgba(245, 179, 26, 0.28)';
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 2;
        roundRect(ctx, -28, -26, 56, 56, 6);
        ctx.fill();
        ctx.stroke();

        const offsets = [[-12, -8, '#2563eb'], [12, -2, '#dc2626'], [-2, 13, '#2563eb']];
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
        ctx.arc(6, 8, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#486e34';
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#609044';
        ctx.beginPath();
        ctx.arc(-5, -5, 19, 0, Math.PI * 2);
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
}
