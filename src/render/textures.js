/**
 * Procedural offscreen Canvas2D tile patterns so ground surfaces feel rich and tactile.
 */
function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makePattern(ctx, size, drawFn) {
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  drawFn(octx, size);
  return ctx.createPattern(off, 'repeat');
}

export function createSitePatterns(ctx) {
  const dirt = makePattern(ctx, 128, (g, size) => {
    const rand = seededRandom(42);
    g.fillStyle = '#d6ba90';
    g.fillRect(0, 0, size, size);

    for (let i = 0; i < 160; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 2.5;
      g.fillStyle = rand() > 0.45 ? 'rgba(166, 134, 92, 0.22)' : 'rgba(244, 226, 194, 0.26)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    // Subtle bulldozer tread arcs
    g.strokeStyle = 'rgba(155, 122, 78, 0.1)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(size, 32);
    g.moveTo(0, 96);
    g.lineTo(size, 96);
    g.stroke();
  });

  const gravel = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(99);
    g.fillStyle = '#bcc1c7';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 190; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 1.5 + rand() * 2.5;
      g.fillStyle =
        rand() > 0.5 ? 'rgba(92, 99, 108, 0.28)' : 'rgba(240, 244, 248, 0.36)';
      g.fillRect(x, y, w, w);
    }
  });

  const grass = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(7);
    g.fillStyle = '#6f9454';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 110; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      g.fillStyle = rand() > 0.5 ? 'rgba(72, 104, 48, 0.28)' : 'rgba(146, 184, 106, 0.24)';
      g.beginPath();
      g.arc(x, y, 1.5 + rand() * 2.8, 0, Math.PI * 2);
      g.fill();
    }
  });

  return { dirt, gravel, grass };
}
