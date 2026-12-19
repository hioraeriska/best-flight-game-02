// Software 3D renderer: painter-sorted terrain, city, runway, rings and aircraft.
// No library, no network — every polygon is projected here each frame.
import { WORLD, terrainHeight, terrainColour, runwayCorners } from './world.js';

export function makeCamera(flight, view) {
  const fx = Math.sin(flight.heading), fz = Math.cos(flight.heading);
  if (view === 'cockpit') {
    return {
      x: flight.x + fx * 6, y: flight.y + 7, z: flight.z + fz * 6,
      heading: flight.heading, pitch: flight.pitch, bank: flight.bank * 0.55,
    };
  }
  const back = view === 'tour' ? 105 : 88;
  return {
    x: flight.x - fx * back, y: flight.y + 34 - flight.pitch * 42, z: flight.z - fz * back,
    heading: flight.heading, pitch: flight.pitch * 0.72 - 0.045, bank: flight.bank * 0.38,
  };
}

export function projector(camera, width, height) {
  const fx = Math.sin(camera.heading), fz = Math.cos(camera.heading);
  const rx = Math.cos(camera.heading), rz = -Math.sin(camera.heading);
  const focal = height * 1.18;
  const cosP = Math.cos(camera.pitch), sinP = Math.sin(camera.pitch);
  const cosB = Math.cos(camera.bank), sinB = Math.sin(camera.bank);
  return (x, y, z) => {
    const dx = x - camera.x, dy = y - camera.y, dz = z - camera.z;
    const right = dx * rx + dz * rz;
    const forwardFlat = dx * fx + dz * fz;
    const forward = forwardFlat * cosP + dy * sinP;
    const up = dy * cosP - forwardFlat * sinP;
    if (forward < 8) return null;
    let sx = right / forward, sy = up / forward;
    const bx = sx * cosB - sy * sinB, by = sx * sinB + sy * cosB;
    return {
      x: width / 2 + bx * focal,
      y: height * 0.52 - by * focal,
      depth: forward,
      scale: focal / forward,
    };
  };
}

function polygon(ctx, points, fill, stroke) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  return true;
}

export function drawSky(ctx, w, h, pitch, golden = false) {
  const horizon = h * 0.52 + pitch * h * 0.9;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  if (golden) {
    sky.addColorStop(0, '#274b8f'); sky.addColorStop(0.45, '#6f9fd8');
    sky.addColorStop(0.8, '#f6b26b'); sky.addColorStop(1, '#ffd9a0');
  } else {
    sky.addColorStop(0, '#1d5fae'); sky.addColorStop(0.42, '#4f9be0');
    sky.addColorStop(0.78, '#a8dcf2'); sky.addColorStop(1, '#e8f7ff');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun with halo, high right so the cover reads instantly as open sky.
  const sunX = w * 0.82, sunY = h * 0.13 + pitch * h * 0.5;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255,250,205,0.95)');
  halo.addColorStop(0.25, 'rgba(255,230,150,0.45)');
  halo.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = '#fff7cf';
  ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();
  return horizon;
}

export function drawSea(ctx, project, camera, w, h, time) {
  const sea = ctx.createLinearGradient(0, h * 0.42, 0, h);
  sea.addColorStop(0, '#7fd0e8'); sea.addColorStop(0.35, '#1e8fc4'); sea.addColorStop(1, '#0b5f96');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.40, w, h * 0.60);
  // Sparkling wave strokes in world space so the sea moves with the flight.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const step = 420;
  const cx = Math.round(camera.x / step) * step, cz = Math.round(camera.z / step) * step;
  for (let ix = -9; ix <= 9; ix++) {
    for (let iz = -2; iz <= 12; iz++) {
      const x = cx + ix * step + ((ix * 37 + iz * 91) % 130);
      const z = cz + iz * step;
      if (terrainHeight(x, z) > 2) continue;
      const a = project(x, 1, z), b = project(x + 90 + Math.sin(time + ix) * 18, 1, z);
      if (!a || !b || a.y < h * 0.4) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

export function drawTerrain(ctx, project, camera) {
  const step = 190, range = 19;
  const cx = Math.round(camera.x / step) * step, cz = Math.round(camera.z / step) * step;
  const cells = [];
  for (let ix = -range; ix < range; ix++) {
    for (let iz = -4; iz < range; iz++) {
      const x = cx + ix * step, z = cz + iz * step;
      const corners = [
        [x, z], [x + step, z], [x + step, z + step], [x, z + step],
      ].map(([px, pz]) => [px, terrainHeight(px, pz), pz]);
      const maxH = Math.max(...corners.map((c) => c[1]));
      if (maxH < 1) continue;
      const midX = x + step / 2, midZ = z + step / 2;
      const depth = Math.hypot(midX - camera.x, midZ - camera.z);
      cells.push({ corners, depth, midX, midZ, maxH });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) {
    const pts = cell.corners.map(([x, y, z]) => project(x, Math.max(y, 0), z));
    if (pts.some((p) => !p)) continue;
    const avgH = cell.corners.reduce((s, c) => s + c[1], 0) / 4;
    const slope = (cell.maxH - Math.min(...cell.corners.map((c) => c[1]))) / step;
    const fog = Math.min(0.55, Math.max(0, (cell.depth - 2600) / 7000));
    polygon(ctx, pts, terrainColour(avgH, slope, cell.midX, cell.midZ));
    if (fog > 0.03) polygon(ctx, pts, `rgba(190,225,245,${fog})`);
    if (avgH > 6 && avgH < 90 && cell.depth < 3200) {
      ctx.strokeStyle = 'rgba(30,90,40,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
    }
  }
}

function boxFaces(ctx, project, b) {
  const ground = Math.max(6, terrainHeight(b.x, b.z));
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const top = ground + b.h;
  const tones = ['#d9e6f2', '#f2dfc4', '#cfe3d8', '#e8d5e8', '#f6e7b8'];
  const base = tones[Math.floor(b.tone * tones.length) % tones.length];
  const faces = [
    { pts: [[x0, ground, z0], [x1, ground, z0], [x1, top, z0], [x0, top, z0]], fill: shade(base, -28) },
    { pts: [[x1, ground, z0], [x1, ground, z1], [x1, top, z1], [x1, top, z0]], fill: shade(base, -52) },
    { pts: [[x0, ground, z1], [x1, ground, z1], [x1, top, z1], [x0, top, z1]], fill: shade(base, -12) },
    { pts: [[x0, ground, z0], [x0, ground, z1], [x0, top, z1], [x0, top, z0]], fill: shade(base, -40) },
    { pts: [[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], fill: b.roof > 0.72 ? '#b8543f' : shade(base, 22) },
  ];
  const projected = faces.map((f) => ({
    fill: f.fill,
    pts: f.pts.map(([x, y, z]) => project(x, y, z)),
  })).filter((f) => f.pts.every(Boolean));
  projected.sort((a, b2) => avgDepth(b2.pts) - avgDepth(a.pts));
  for (const f of projected) polygon(ctx, f.pts, f.fill, 'rgba(40,60,90,0.25)');
  // Lit windows on the tallest towers.
  if (b.h > 210) {
    const c = project(b.x, top - 24, b.z);
    if (c && c.scale > 0.08) {
      ctx.fillStyle = 'rgba(255,226,130,0.9)';
      const s = Math.max(2, c.scale * 9);
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(c.x - s * 2 + (i % 4) * s * 1.15, c.y + Math.floor(i / 4) * s * 1.5, s * 0.7, s * 0.9);
      }
    }
  }
}

function avgDepth(pts) { return pts.reduce((s, p) => s + p.depth, 0) / pts.length; }

export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

export function drawCityAndForest(ctx, project, camera, buildings, trees) {
  const sortedTrees = trees
    .map((t) => ({ t, depth: Math.hypot(t.x - camera.x, t.z - camera.z) }))
    .filter((e) => e.depth < 4600)
    .sort((a, b) => b.depth - a.depth);
  for (const { t } of sortedTrees) {
    const base = project(t.x, t.y, t.z);
    const tip = project(t.x, t.y + t.size * 1.7, t.z);
    if (!base || !tip) continue;
    const half = Math.max(1.5, base.scale * t.size * 0.42);
    ctx.fillStyle = t.tone > 0.5 ? '#1e6b38' : '#2c8a46';
    ctx.beginPath();
    ctx.moveTo(base.x - half, base.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(base.x + half, base.y);
    ctx.closePath(); ctx.fill();
  }
  const sorted = buildings
    .map((b) => ({ b, depth: Math.hypot(b.x - camera.x, b.z - camera.z) }))
    .filter((e) => e.depth < 7200)
    .sort((a, b) => b.depth - a.depth);
  for (const { b } of sorted) boxFaces(ctx, project, b);
}

export function drawLighthouse(ctx, project, time) {
  const L = WORLD.lighthouse;
  const ground = terrainHeight(L.x, L.z);
  const base = project(L.x, ground, L.z);
  const top = project(L.x, ground + L.height, L.z);
  if (!base || !top) return;
  const half = Math.max(3, base.scale * 26);
  const stripes = ['#f4f1e8', '#d63c32', '#f4f1e8', '#d63c32', '#f4f1e8'];
  for (let i = 0; i < stripes.length; i++) {
    const y0 = base.y + (top.y - base.y) * (i / stripes.length);
    const y1 = base.y + (top.y - base.y) * ((i + 1) / stripes.length);
    const w0 = half * (1 - i * 0.09), w1 = half * (1 - (i + 1) * 0.09);
    ctx.fillStyle = stripes[i];
    ctx.beginPath();
    ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x + w0, y0);
    ctx.lineTo(top.x + w1, y1); ctx.lineTo(top.x - w1, y1);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#243447';
  ctx.fillRect(top.x - half * 0.62, top.y - half * 0.75, half * 1.24, half * 0.75);
  const beam = 0.55 + 0.45 * Math.sin(time * 1.7);
  const glow = ctx.createRadialGradient(top.x, top.y - half * 0.4, 1, top.x, top.y - half * 0.4, half * 5);
  glow.addColorStop(0, `rgba(255,240,160,${0.75 * beam})`);
  glow.addColorStop(1, 'rgba(255,240,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(top.x - half * 5, top.y - half * 5.4, half * 10, half * 10);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(top.x, top.y - half * 0.4, Math.max(2, half * 0.3), 0, Math.PI * 2); ctx.fill();
}

export function drawRunway(ctx, project, time) {
  const c = runwayCorners();
  const pts = [c.nearLeft, c.nearRight, c.farRight, c.farLeft].map((p) => project(p.x, p.y, p.z));
  if (pts.some((p) => !p)) return;
  polygon(ctx, pts, '#333a44', 'rgba(255,255,255,0.5)');
  // Threshold piano keys, centreline dashes, touchdown zone and the 36 numerals.
  ctx.fillStyle = '#f5f7fa';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = c.sideAt(-WORLD.runway.length / 2 + 26, i * 11);
    const b = c.sideAt(-WORLD.runway.length / 2 + 150, i * 11);
    const pa = project(a.x, a.y + 1, a.z), pb = project(b.x, b.y + 1, b.z);
    if (pa && pb) {
      ctx.lineWidth = Math.max(1.5, pa.scale * 5);
      ctx.strokeStyle = '#f5f7fa';
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }
  for (let along = -560; along < 720; along += 150) {
    const a = c.centreAt(along), b = c.centreAt(along + 78);
    const pa = project(a.x, a.y + 1, a.z), pb = project(b.x, b.y + 1, b.z);
    if (pa && pb) {
      ctx.lineWidth = Math.max(1.5, pa.scale * 6);
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }
  // Edge lights + PAPI row, blinking in sequence toward the threshold.
  for (let along = -720; along <= 720; along += 120) {
    for (const side of [-52, 52]) {
      const p = c.sideAt(along, side);
      const s = project(p.x, p.y + 4, p.z);
      if (!s) continue;
      const on = Math.sin(time * 4 - along / 130) > -0.2;
      ctx.fillStyle = on ? '#ffe98a' : '#8a7a3a';
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.6, s.scale * 4), 0, Math.PI * 2); ctx.fill();
    }
  }
  const papiBase = c.sideAt(-430, -78);
  for (let i = 0; i < 4; i++) {
    const s = project(papiBase.x + i * 16, papiBase.y + 6, papiBase.z);
    if (!s) continue;
    ctx.fillStyle = i < 2 ? '#ff4747' : '#ffffff';
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(2, s.scale * 6), 0, Math.PI * 2); ctx.fill();
  }
  // Small terminal + tower beside the strip.
  const term = c.sideAt(120, 190);
  const tp = project(term.x, term.y, term.z);
  const tt = project(term.x, term.y + 74, term.z);
  if (tp && tt) {
    const half = Math.max(4, tp.scale * 95);
    ctx.fillStyle = '#e8eef5';
    ctx.fillRect(tp.x - half, tt.y, half * 2, tp.y - tt.y);
    ctx.fillStyle = '#2b6cb0';
    ctx.fillRect(tp.x - half, tt.y, half * 2, Math.max(2, (tp.y - tt.y) * 0.28));
    ctx.fillStyle = '#334155';
    ctx.fillRect(tp.x + half * 0.55, tt.y - (tp.y - tt.y) * 0.85, half * 0.22, (tp.y - tt.y) * 0.85);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(tp.x + half * 0.48, tt.y - (tp.y - tt.y) * 1.02, half * 0.36, (tp.y - tt.y) * 0.2);
  }
}

export function drawRings(ctx, project, flight, time) {
  flight.mission.rings.forEach((ring, index) => {
    if (index < flight.ringIndex) return;
    const active = index === flight.ringIndex;
    const radius = active ? 118 : 92;
    const headingToRing = Math.atan2(ring[0] - flight.x, ring[2] - flight.z);
    const rx = Math.cos(headingToRing), rz = -Math.sin(headingToRing);
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const p = project(
        ring[0] + rx * Math.cos(a) * radius,
        ring[1] + Math.sin(a) * radius,
        ring[2] + rz * Math.cos(a) * radius,
      );
      if (!p) return;
      pts.push(p);
    }
    const centre = project(ring[0], ring[1], ring[2]);
    if (!centre) return;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = active ? 'rgba(255,176,0,0.35)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(5, centre.scale * 30);
    ctx.stroke();
    ctx.strokeStyle = active ? '#ffb000' : 'rgba(220,235,250,0.75)';
    ctx.lineWidth = Math.max(2.5, centre.scale * 13);
    ctx.stroke();
    ctx.strokeStyle = active ? '#fff3c4' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1.2, centre.scale * 4.5);
    ctx.stroke();
    if (active) {
      // Rotating chevrons + number badge make the target unmissable at thumbnail size.
      for (let i = 0; i < 4; i++) {
        const a = time * 1.4 + i * Math.PI / 2;
        const p = pts[Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * 36) % 36];
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, centre.scale * 11), 0, Math.PI * 2); ctx.fill();
      }
      const label = `${index + 1}`;
      ctx.font = `900 ${Math.max(15, centre.scale * 62)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(90,50,0,0.75)';
      ctx.strokeText(label, centre.x, centre.y - radius * centre.scale - 24);
      ctx.fillStyle = '#ffd34d';
      ctx.fillText(label, centre.x, centre.y - radius * centre.scale - 24);
    }
  });
}

export function drawClouds(ctx, project, clouds, time) {
  const sorted = clouds
    .map((c) => ({ c, p: project(c.x + Math.sin(time * 0.03 + c.z) * 60, c.y, c.z) }))
    .filter((e) => e.p && e.p.depth > 500)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of sorted) {
    const s = c.scale * p.scale;
    if (s < 8) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (let i = 0; i < c.puff; i++) {
      const ox = (i - c.puff / 2) * s * 0.42;
      const oy = Math.sin(i * 2.1 + c.x) * s * 0.08;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, s * (0.42 - Math.abs(i - c.puff / 2) * 0.05), s * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(180,215,240,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.16, s * 0.95, s * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAircraftChase(ctx, w, h, flight, time) {
  const cx = w / 2, cy = h * 0.70;
  const size = Math.min(w, h) * 0.52;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.bank * 0.82);
  const bob = Math.sin(time * 2.2) * 3;
  ctx.translate(0, bob);
  const s = size / 300;
  ctx.scale(s, s);
  // Exhaust shimmer + wingtip vortices.
  const flame = 26 + flight.throttle * 54 + Math.sin(time * 31) * 7;
  const grad = ctx.createLinearGradient(0, 52, 0, 52 + flame);
  grad.addColorStop(0, 'rgba(140,220,255,0.95)');
  grad.addColorStop(0.5, 'rgba(255,170,60,0.75)');
  grad.addColorStop(1, 'rgba(255,90,40,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-13, 50); ctx.lineTo(13, 50); ctx.lineTo(0, 52 + flame); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 168, 26);
    ctx.quadraticCurveTo(side * 196, 58, side * 178, 104);
    ctx.stroke();
  }
  // Main wing with red tips and panel lines.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, -6);
    ctx.lineTo(side * 172, 30);
    ctx.lineTo(side * 176, 48);
    ctx.lineTo(side * 28, 34);
    ctx.closePath();
  };
  for (const side of [-1, 1]) {
    wing(side);
    ctx.fillStyle = side < 0 ? '#dbe7f3' : '#f2f7fc';
    ctx.fill();
    ctx.strokeStyle = '#5b7a99'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 138, 20); ctx.lineTo(side * 172, 30); ctx.lineTo(side * 176, 48); ctx.lineTo(side * 140, 40);
    ctx.closePath();
    ctx.fillStyle = '#e63946'; ctx.fill();
    ctx.strokeStyle = 'rgba(70,100,135,0.55)'; ctx.lineWidth = 1.6;
    for (const t of [0.35, 0.55, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(side * (28 + 140 * t), 34 - 4 * t);
      ctx.lineTo(side * (18 + 154 * t), -6 + 36 * t);
      ctx.stroke();
    }
    // Navigation lights: red left, green right, strobing white.
    ctx.fillStyle = side < 0 ? '#ff2d2d' : '#22e07a';
    ctx.beginPath(); ctx.arc(side * 174, 40, 6, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(time * 6) > 0.82) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(side * 174, 40, 13, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Tailplane + fin.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, 38); ctx.lineTo(side * 76, 58); ctx.lineTo(side * 78, 70); ctx.lineTo(side * 14, 56);
    ctx.closePath();
    ctx.fillStyle = '#e63946'; ctx.fill();
    ctx.strokeStyle = '#8f1d2c'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-7, 18); ctx.lineTo(0, -34); ctx.lineTo(9, 18); ctx.lineTo(12, 52); ctx.lineTo(-12, 52);
  ctx.closePath();
  ctx.fillStyle = '#c81f36'; ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AZ', 0, 8);
  // Fuselage, spine stripe, canopy glass with sun glint.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#9fb8cf'); body.addColorStop(0.42, '#ffffff');
  body.addColorStop(0.62, '#eef6fd'); body.addColorStop(1, '#7e9cba');
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(24, -88, 30, -30, 27, 28);
  ctx.bezierCurveTo(25, 52, 14, 62, 0, 62);
  ctx.bezierCurveTo(-14, 62, -25, 52, -27, 28);
  ctx.bezierCurveTo(-30, -30, -24, -88, 0, -118);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = '#55748f'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#1463a8';
  ctx.beginPath();
  ctx.moveTo(-6, -104); ctx.lineTo(6, -104); ctx.lineTo(9, 52); ctx.lineTo(-9, 52); ctx.closePath(); ctx.fill();
  const canopy = ctx.createLinearGradient(-16, -86, 16, -28);
  canopy.addColorStop(0, '#bfe9ff'); canopy.addColorStop(0.45, '#1d6fa8'); canopy.addColorStop(1, '#0b2f4d');
  ctx.beginPath();
  ctx.ellipse(0, -58, 16, 31, 0, 0, Math.PI * 2);
  ctx.fillStyle = canopy; ctx.fill();
  ctx.strokeStyle = '#d9f2ff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-9, -80); ctx.quadraticCurveTo(-13, -58, -8, -38); ctx.stroke();
  // Intakes, gear doors / deployed gear, beacon.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#22384f';
    ctx.beginPath(); ctx.ellipse(side * 25, 6, 8, 20, side * 0.12, 0, Math.PI * 2); ctx.fill();
    if (flight.gearDown) {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 20, 30); ctx.lineTo(side * 30, 66); ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.ellipse(side * 32, 72, 9, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.arc(side * 32, 72, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (Math.sin(time * 5) > 0.4) {
    ctx.fillStyle = '#ff3344';
    ctx.beginPath(); ctx.arc(0, 30, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawCockpit(ctx, w, h, flight, time) {
  // Windshield pillars and glareshield.
  ctx.fillStyle = '#101820';
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, h * 0.30); ctx.lineTo(w * 0.13, h * 0.60); ctx.lineTo(w * 0.16, h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, h); ctx.lineTo(w, h * 0.30); ctx.lineTo(w * 0.87, h * 0.60); ctx.lineTo(w * 0.84, h);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.055);
  // Nose cone ahead.
  const nose = ctx.createLinearGradient(w * 0.42, 0, w * 0.58, 0);
  nose.addColorStop(0, '#8fb0cc'); nose.addColorStop(0.5, '#ffffff'); nose.addColorStop(1, '#7e9cba');
  ctx.beginPath();
  ctx.moveTo(w * 0.455, h * 0.68); ctx.lineTo(w * 0.5, h * 0.545); ctx.lineTo(w * 0.545, h * 0.68);
  ctx.closePath(); ctx.fillStyle = nose; ctx.fill();
  ctx.fillStyle = '#1463a8';
  ctx.beginPath();
  ctx.moveTo(w * 0.492, h * 0.68); ctx.lineTo(w * 0.5, h * 0.545); ctx.lineTo(w * 0.508, h * 0.68);
  ctx.closePath(); ctx.fill();
  // Dashboard slab.
  const dashY = h * 0.665;
  const dash = ctx.createLinearGradient(0, dashY, 0, h);
  dash.addColorStop(0, '#2a3542'); dash.addColorStop(0.12, '#161e28'); dash.addColorStop(1, '#0a0f16');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(w * 0.10, h); ctx.lineTo(w * 0.13, dashY + 14);
  ctx.quadraticCurveTo(w * 0.5, dashY - 26, w * 0.87, dashY + 14);
  ctx.lineTo(w * 0.90, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(125,211,252,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  drawGaugeCluster(ctx, w, h, flight, time);
  // Control stick + throttle quadrant.
  ctx.strokeStyle = '#0b0f14'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.99);
  ctx.lineTo(w * 0.5 - flight.bank * w * 0.035, h * 0.845 + flight.pitch * h * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(w * 0.5 - flight.bank * w * 0.035, h * 0.84 + flight.pitch * h * 0.05, 21, 27, -flight.bank * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.arc(w * 0.5 - flight.bank * w * 0.035, h * 0.815 + flight.pitch * h * 0.05, 6, 0, Math.PI * 2);
  ctx.fill();
  const tx = w * 0.205, ty = h * 0.93;
  ctx.fillStyle = '#111827';
  roundRect(ctx, tx - 42, ty - 74, 84, 96, 10); ctx.fill();
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', tx, ty - 56);
  ctx.strokeStyle = '#64748b'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(tx, ty + 8); ctx.lineTo(tx, ty - 42); ctx.stroke();
  const leverY = ty + 8 - flight.throttle * 50;
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, tx - 17, leverY - 9, 34, 18, 6); ctx.fill();
  ctx.fillStyle = '#e63946'; ctx.fillRect(tx - 17, leverY - 2, 34, 4);
}

function drawGaugeCluster(ctx, w, h, flight, time) {
  const cy = h * 0.80;
  const gauges = [
    { x: 0.335, label: 'AIRSPEED', value: `${Math.round(flight.speed * 1.944)}`, unit: 'KT', frac: flight.speed / 180 },
    { x: 0.435, label: 'ALTITUDE', value: `${Math.round(flight.y * 3.281)}`, unit: 'FT', frac: flight.y / 1600 },
    { x: 0.565, label: 'HEADING', value: `${String(Math.round(((flight.heading * 180 / Math.PI) % 360 + 360) % 360)).padStart(3, '0')}°`, unit: 'HDG', frac: (((flight.heading * 180 / Math.PI) % 360 + 360) % 360) / 360 },
    { x: 0.665, label: 'VERT SPEED', value: `${flight.verticalSpeed >= 0 ? '+' : ''}${Math.round(flight.verticalSpeed * 197)}`, unit: 'FPM', frac: 0.5 + flight.verticalSpeed / 90 },
  ];
  for (const g of gauges) {
    const cx = w * g.x, r = h * 0.082;
    ctx.fillStyle = '#05090f';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2.5; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 11;
      ctx.strokeStyle = i > 8 ? '#fbbf24' : '#cbd5e1'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    const needle = Math.PI * 0.75 + Math.max(0, Math.min(1, g.frac)) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * r * 0.72, cy + Math.sin(needle) * r * 0.72); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.max(12, h * 0.026)}px system-ui, sans-serif`;
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText(g.value, cx, cy + r * 0.52);
    ctx.font = `700 ${Math.max(8, h * 0.014)}px system-ui, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${g.label} ${g.unit}`, cx, cy + r * 0.78);
  }
  // Attitude ball centre.
  const ax = w * 0.5, ay = h * 0.735, ar = h * 0.058;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.clip();
  ctx.translate(ax, ay); ctx.rotate(-flight.bank);
  ctx.fillStyle = '#2f7fc4'; ctx.fillRect(-ar, -ar + flight.pitch * ar * 1.6, ar * 2, ar * 2);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-ar, flight.pitch * ar * 1.6, ar * 2, ar * 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-ar, flight.pitch * ar * 1.6); ctx.lineTo(ar, flight.pitch * ar * 1.6); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax - ar * 0.65, ay); ctx.lineTo(ax - ar * 0.18, ay); ctx.lineTo(ax, ay + 7);
  ctx.lineTo(ax + ar * 0.18, ay); ctx.lineTo(ax + ar * 0.65, ay); ctx.stroke();
  // Warning lamps row.
  const lamps = [
    ['GEAR', flight.gearDown ? '#22e07a' : '#334155'],
    ['STALL', flight.stalled && Math.sin(time * 9) > 0 ? '#ff3344' : '#334155'],
    ['FUEL', flight.fuel < 22 && Math.sin(time * 7) > 0 ? '#ffb000' : '#334155'],
    ['DMG', flight.damage > 45 ? '#ff7a1a' : '#334155'],
  ];
  lamps.forEach(([label, colour], i) => {
    const lx = w * (0.405 + i * 0.065), ly = h * 0.898;
    ctx.fillStyle = colour;
    roundRect(ctx, lx - 30, ly - 13, 60, 26, 5); ctx.fill();
    ctx.fillStyle = colour === '#334155' ? '#94a3b8' : '#08111c';
    ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 4);
  });
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
