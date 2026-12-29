/**
 * Procedural offscreen Canvas2D tile patterns so every site surface reads
 * as visually distinct and tactile without external image dependencies.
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

    for (let i = 0; i < 190; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 2.6;
      g.fillStyle = rand() > 0.48 ? 'rgba(162, 128, 86, 0.24)' : 'rgba(246, 229, 198, 0.28)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    // Graded grader/tire ripples
    g.strokeStyle = 'rgba(145, 112, 68, 0.12)';
    g.lineWidth = 2;
    for (let y = 18; y < size; y += 32) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y + (rand() - 0.5) * 3);
      g.stroke();
    }
  });

  const excavatedSoil = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(17);
    g.fillStyle = '#c4a274';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 2.8;
      g.fillStyle = rand() > 0.5 ? 'rgba(130, 96, 56, 0.28)' : 'rgba(222, 192, 148, 0.22)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });

  const gravel = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(99);
    g.fillStyle = '#b9bfc7';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 220; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 1.4 + rand() * 2.6;
      g.fillStyle =
        rand() > 0.52 ? 'rgba(84, 92, 102, 0.30)' : 'rgba(242, 245, 248, 0.38)';
      g.fillRect(x, y, w, w);
    }
  });

  const concreteApron = makePattern(ctx, 64, (g, size) => {
    const rand = seededRandom(31);
    g.fillStyle = '#cfd4da';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(120, 130, 142, 0.14)' : 'rgba(255, 255, 255, 0.2)';
      g.fillRect(rand() * size, rand() * size, 2, 2);
    }
    g.strokeStyle = 'rgba(105, 114, 125, 0.22)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, size - 1, size - 1);
  });

  const asphalt = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(73);
    g.fillStyle = '#474e57';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 200; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      g.fillStyle = rand() > 0.5 ? 'rgba(25, 29, 34, 0.28)' : 'rgba(160, 168, 178, 0.14)';
      g.fillRect(x, y, 1.8, 1.8);
    }
  });

  const grass = makePattern(ctx, 96, (g, size) => {
    const rand = seededRandom(7);
    g.fillStyle = '#6b9150';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      g.fillStyle = rand() > 0.45 ? 'rgba(68, 99, 45, 0.28)' : 'rgba(148, 186, 108, 0.24)';
      g.beginPath();
      g.arc(x, y, 1.4 + rand() * 2.8, 0, Math.PI * 2);
      g.fill();
    }
    // Fine grass blade flicks
    g.strokeStyle = 'rgba(54, 82, 34, 0.25)';
    g.lineWidth = 1;
    for (let i = 0; i < 28; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 4, y - 4);
      g.stroke();
    }
  });

  return { dirt, excavatedSoil, gravel, concreteApron, asphalt, grass };
}
