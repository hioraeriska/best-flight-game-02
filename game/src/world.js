// Azura Atoll world data: one deterministic island, its city, runway and rings.
// Coordinates are metres: x east, y up, z north. Heading 0 faces north (+z).

export const WORLD = {
  islandRadius: 5200,
  seaLevel: 0,
  runway: { x: -650, z: -2350, heading: 0.12, length: 1500, width: 92, elevation: 26 },
  lighthouse: { x: 2850, z: 1750, height: 150 },
  cityCentre: { x: 1350, z: -1250 },
};

function hashNoise(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hashNoise(xi, zi), b = hashNoise(xi + 1, zi);
  const c = hashNoise(xi, zi + 1), d = hashNoise(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function terrainHeight(x, z) {
  const d = Math.hypot(x, z) / WORLD.islandRadius;
  if (d > 1.25) return -18;
  const coast = Math.max(0, 1 - d * d);
  const ridge = Math.pow(Math.max(0, smoothNoise(x / 1500 + 7, z / 1500 - 3)), 1.6);
  const hills = smoothNoise(x / 520, z / 520) * 130 + smoothNoise(x / 170, z / 170) * 26;
  let h = coast * (90 + ridge * 780) + coast * hills - 14;
  // Flatten the airfield plateau and the harbour city shelf so both read clearly.
  const rw = WORLD.runway;
  const rd = Math.hypot(x - rw.x, z - rw.z);
  if (rd < 1150) h = h * (rd / 1150) + rw.elevation * (1 - rd / 1150);
  const cd = Math.hypot(x - WORLD.cityCentre.x, z - WORLD.cityCentre.z);
  if (cd < 1050) h = h * (cd / 1050) + 34 * (1 - cd / 1050);
  const ld = Math.hypot(x - WORLD.lighthouse.x, z - WORLD.lighthouse.z);
  if (ld < 520) h = h * (ld / 520) + 58 * (1 - ld / 520);
  return h;
}

export function terrainColour(height, slope, x, z) {
  const jitter = hashNoise(Math.floor(x / 120), Math.floor(z / 120)) * 14 - 7;
  if (height < 4) return `rgb(${226 + jitter},${203 + jitter},${140 + jitter})`;
  if (height < 70) return `rgb(${86 + jitter},${168 + jitter},${82 + jitter})`;
  if (height < 240) return slope > 0.55
    ? `rgb(${118 + jitter},${128 + jitter},${92 + jitter})`
    : `rgb(${52 + jitter},${138 + jitter},${70 + jitter})`;
  if (height < 470) return `rgb(${104 + jitter},${112 + jitter},${96 + jitter})`;
  if (height < 650) return `rgb(${132 + jitter},${126 + jitter},${122 + jitter})`;
  return `rgb(${238 + jitter},${244 + jitter},${248 + jitter})`;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildCity() {
  const rnd = seededRandom(20261219);
  const buildings = [];
  for (let i = 0; i < 150; i++) {
    const angle = rnd() * Math.PI * 2;
    const radius = 90 + Math.pow(rnd(), 0.7) * 780;
    const x = WORLD.cityCentre.x + Math.cos(angle) * radius * 1.15;
    const z = WORLD.cityCentre.z + Math.sin(angle) * radius * 0.82;
    const downtown = Math.max(0, 1 - radius / 850);
    buildings.push({
      x, z,
      w: 42 + rnd() * 58, d: 42 + rnd() * 58,
      h: 45 + rnd() * 90 + downtown * downtown * 330,
      tone: rnd(),
      roof: rnd(),
    });
  }
  return buildings.sort((a, b) => b.h - a.h);
}

export function buildForest() {
  const rnd = seededRandom(77123);
  const trees = [];
  for (let i = 0; i < 900 && trees.length < 420; i++) {
    const angle = rnd() * Math.PI * 2;
    const radius = 500 + rnd() * 3900;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    const h = terrainHeight(x, z);
    if (h > 18 && h < 330) trees.push({ x, z, y: h, size: 20 + rnd() * 26, tone: rnd() });
  }
  return trees;
}

export function buildClouds() {
  const rnd = seededRandom(4451);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 15000, z: (rnd() - 0.5) * 15000,
      y: 950 + rnd() * 650, scale: 150 + rnd() * 300, puff: 4 + Math.floor(rnd() * 4),
    });
  }
  return clouds;
}

export const MISSIONS = [
  {
    id: 'rings', name: '1 · GOLD RING RUN', goal: 'Thread 8 gold rings over harbour and ridge',
    fuel: 100, time: 240,
    rings: [
      [250, 430, -2100], [1150, 520, -1500], [2050, 610, -650], [1900, 760, 650],
      [850, 880, 1450], [-250, 960, 1250], [-1350, 820, 350], [-1250, 560, -950],
    ],
    start: { x: -450, y: 390, z: -3050, heading: 0.55, speed: 92 },
  },
  {
    id: 'tour', name: '2 · AZURA ISLAND TOUR', goal: 'Visit 10 sky gates: city, lighthouse, summit, falls',
    fuel: 100, time: 360,
    rings: [
      [900, 480, -1900], [2100, 560, -1100], [2850, 500, 500], [2850, 430, 1750],
      [1700, 900, 2300], [250, 1120, 1900], [-1150, 1050, 950], [-2150, 760, -150],
      [-1750, 520, -1450], [-650, 420, -2350],
    ],
    start: { x: 100, y: 430, z: -2850, heading: 0.75, speed: 90 },
  },
  {
    id: 'landing', name: '3 · RUNWAY 36 LANDING', goal: 'Clear 3 approach rings, gear down, land on runway 36',
    fuel: 82, time: 300,
    rings: [[-350, 620, -4300], [-520, 430, -3650], [-610, 250, -3150]],
    start: { x: -180, y: 760, z: -5200, heading: 0.05, speed: 88 },
  },
];

export function runwayCorners() {
  const r = WORLD.runway;
  const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
  const rx = Math.cos(r.heading), rz = -Math.sin(r.heading);
  const corner = (along, side) => ({
    x: r.x + fx * along + rx * side,
    y: r.elevation,
    z: r.z + fz * along + rz * side,
  });
  return {
    nearLeft: corner(-r.length / 2, -r.width / 2),
    nearRight: corner(-r.length / 2, r.width / 2),
    farRight: corner(r.length / 2, r.width / 2),
    farLeft: corner(r.length / 2, -r.width / 2),
    centreAt: (along) => corner(along, 0),
    sideAt: (along, side) => corner(along, side),
  };
}
