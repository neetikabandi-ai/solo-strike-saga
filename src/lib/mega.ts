import type { Box, ChestSpot, Lamp, Neon, Poi } from "./world";

export const MEGA_SIZE = 5000;
export const MEGA_HALF = MEGA_SIZE / 2; // 2500m -> 5x5 km arena

export const MEGA_TRANSIT_LANES = [-1450, -720, 0, 720, 1450] as const;

export type MegaBiomeId = "volcano" | "moon" | "alpine" | "desert" | "venice" | "highway";

export function megaBiomeAt(x: number, z: number): { id: MegaBiomeId; label: string } {
  if (Math.hypot(x, z) <= 560) return { id: "volcano", label: "🌋 Volcanic Caldera" };
  if (x < -650 && z < -650) return { id: "moon", label: "🌙 Orbital Moon Base (0.5g)" };
  if (x > 650 && z < -650) return { id: "alpine", label: "🏔️ Alpine Glacier" };
  if (x < -650 && z > 650) return { id: "desert", label: "🏜️ Desert Canyon Base" };
  if (x > 650 && z > 650) return { id: "venice", label: "🌊 Flooded Cyber-Venice" };
  return { id: "highway", label: "🛣️ Cross-Biome Expressway" };
}

/** True when standing directly in the glowing molten lava inside the central Volcanic Caldera. */
export function isInMegaLava(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r > 345) return false;
  // Core Citadel island & 4 cross-caldera bridges sit above y = 1.4
  if (y > 1.35) return false;
  return true;
}

export const MEGA_POIS: Poi[] = [
  { name: "Volcanic Core Citadel", x: 0, z: 0, big: true },
  { name: "Volcano North Rim", x: 0, z: -480 },
  { name: "Volcano South Rim", x: 0, z: 480 },
  { name: "Orbital Moon Base", x: -1450, z: -1450, big: true },
  { name: "Lunar Starport Runway", x: -1780, z: -1150 },
  { name: "Observatory Crater", x: -1120, z: -1780 },
  { name: "Alpine Summit Lodge", x: 1640, z: -1640, big: true },
  { name: "Frozen Mirror Lake", x: 1320, z: -1240 },
  { name: "Glacier Ridge Overlook", x: 1080, z: -1720 },
  { name: "Desert Mega Dam", x: -1450, z: 1180, big: true },
  { name: "Area 52 Airfield", x: -1350, z: 1740 },
  { name: "Red Rock Mesa", x: -1860, z: 1520 },
  { name: "Cyber-Venice Piazza", x: 1450, z: 1450, big: true },
  { name: "Grand Canal Docks", x: 1200, z: 1180 },
  { name: "Neon Venice Towers", x: 1780, z: 1740 },
];

type Group = { minX: number; maxX: number; minZ: number; maxZ: number; top: number; items: Box[] };

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMega() {
  const rnd = seeded(20265505);
  const boxes: Box[] = [];
  const neon: Neon[] = [];
  const lamps: Lamp[] = [];
  const chests: ChestSpot[] = [];
  const tops: { x: number; z: number; y: number }[] = [];
  const pads: { x: number; z: number }[] = [];
  const vehicleSpots: { x: number; z: number; yaw: number }[] = [];
  const groups: Group[] = [];

  let gi = 0;
  let gStart = 0;
  const add = (b: Omit<Box, "g">) => boxes.push({ ...b, g: gi });
  const closeGroup = () => {
    const items = boxes.slice(gStart);
    gStart = boxes.length;
    if (!items.length) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, top = 0;
    for (const b of items) {
      minX = Math.min(minX, b.x - b.w / 2);
      maxX = Math.max(maxX, b.x + b.w / 2);
      minZ = Math.min(minZ, b.z - b.d / 2);
      maxZ = Math.max(maxZ, b.z + b.d / 2);
      top = Math.max(top, b.y0 + b.h);
    }
    groups.push({ minX: minX - 0.2, maxX: maxX + 0.2, minZ: minZ - 0.2, maxZ: maxZ + 0.2, top, items });
    gi++;
  };

  const stairs = (x: number, z: number, dx: number, dz: number, top: number, base: number, sw = 3.2, color = "#475569") => {
    const rise = 0.45;
    const run = 0.7;
    const steps = Math.max(1, Math.floor((top - base) / rise));
    for (let s = 0; s < steps; s++) {
      const t = top - (s + 1) * rise;
      const cx = x + dx * (s + 0.5) * run;
      const cz = z + dz * (s + 0.5) * run;
      add({ x: cx, z: cz, w: dx ? run : sw, d: dz ? run : sw, h: 0.45, y0: t - 0.45, kind: "step", color });
    }
  };

  const bridge = (x0: number, z0: number, x1: number, z1: number, top: number, color: string, nc: string, bw = 4.2) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const w = alongX ? len : bw;
    const d = alongX ? bw : len;
    add({ x: cx, z: cz, w, d, h: 0.65, y0: top - 0.65, kind: "floor", color });
    if (nc) {
      neon.push({ x: cx, y: top + 0.15, z: cz, w: alongX ? len : 0.22, h: 0.14, d: alongX ? 0.22 : len, color: nc });
    }
  };

  const addChest = (x: number, z: number, y = 0) => {
    chests.push({ x, z, y, rot: rnd() * Math.PI * 2 });
  };

  // =========================================================================
  // 1. VOLCANIC CALDERA (CENTER: 0, 0)
  // =========================================================================
  // Core Citadel raised fortress above molten lava
  add({ x: 0, z: 0, w: 120, d: 120, h: 8, y0: 0, kind: "building", color: "#27272a" });
  add({ x: 0, z: 0, w: 124, d: 124, h: 0.6, y0: 7.4, kind: "floor", color: "#3f3f46" });
  neon.push({ x: 0, y: 8.15, z: 62, w: 122, h: 0.3, d: 0.3, color: "#fb923c" });
  neon.push({ x: 0, y: 8.15, z: -62, w: 122, h: 0.3, d: 0.3, color: "#fb923c" });
  // 4 corner bastion towers + central spire on Core Citadel
  for (const [tx, tz] of [[-46, -46], [46, -46], [-46, 46], [46, 46]] as const) {
    add({ x: tx, z: tz, w: 18, d: 18, h: 16, y0: 8, kind: "tower", color: "#18181b" });
    tops.push({ x: tx, z: tz, y: 24 });
    addChest(tx, tz, 24);
  }
  add({ x: 0, z: 0, w: 28, d: 28, h: 14, y0: 8, kind: "tower", color: "#292524" });
  tops.push({ x: 0, z: 0, y: 22 });
  stairs(0, 14, 0, 1, 22, 8, 4.5, "#57534e");
  addChest(-10, -10, 8);
  addChest(10, 10, 8);
  addChest(0, 0, 22);
  closeGroup();

  // 4 Steel Bridges spanning across the molten lava (y = 2.6 -> sloping up to 8m at citadel)
  bridge(-380, 0, -60, 0, 2.8, "#334155", "#f97316", 18);
  bridge(60, 0, 380, 0, 2.8, "#334155", "#f97316", 18);
  bridge(0, -380, 0, -60, 2.8, "#334155", "#f97316", 18);
  bridge(0, 60, 0, 380, 2.8, "#334155", "#f97316", 18);
  stairs(-60, 0, -1, 0, 8, 2.8, 7, "#475569");
  stairs(60, 0, 1, 0, 8, 2.8, 7, "#475569");
  stairs(0, -60, 0, -1, 8, 2.8, 7, "#475569");
  stairs(0, 60, 0, 1, 8, 2.8, 7, "#475569");
  closeGroup();

  // Obsidian Caldera Rim Cliffs (leaving wide gaps at N/S/E/W highways)
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const ox = Math.cos(ang) * 435;
    const oz = Math.sin(ang) * 435;
    if (Math.abs(ox) < 42 || Math.abs(oz) < 42) continue;
    const h = 8 + (i % 4) * 5;
    add({ x: ox, z: oz, w: 38 + (i % 3) * 12, d: 38 + ((i + 1) % 3) * 12, h, y0: 0, kind: "building", color: "#1c1917" });
    if (i % 3 === 0) addChest(ox, oz, h);
    if (i % 6 === 1) pads.push({ x: ox * 1.16, z: oz * 1.16 });
    closeGroup();
  }
  pads.push({ x: 32, z: -32 }, { x: -32, z: 32 });
  vehicleSpots.push(
    { x: 0, z: -495, yaw: 0 },
    { x: 0, z: 495, yaw: Math.PI },
    { x: -495, z: 0, yaw: Math.PI / 2 },
    { x: 495, z: 0, yaw: -Math.PI / 2 },
  );

  // =========================================================================
  // 2. ORBITAL MOON BASE (NW: -1450, -1450)
  // =========================================================================
  // Pressurized Moon Domes & Central Lunar Command Hub
  const domes: [number, number, number, number][] = [
    [-1450, -1450, 74, 18],
    [-1220, -1450, 48, 13],
    [-1680, -1450, 48, 13],
    [-1450, -1220, 48, 13],
    [-1450, -1680, 48, 13],
    [-1120, -1780, 56, 26], // Observatory
  ];
  for (const [dx, dz, sz, h] of domes) {
    add({ x: dx, z: dz, w: sz, d: sz, h: h * 0.65, y0: 0, kind: "building", color: "#cbd5e1" });
    add({ x: dx, z: dz, w: sz * 0.72, d: sz * 0.72, h: h * 0.35, y0: h * 0.65, kind: "floor", color: "#e2e8f0" });
    neon.push({ x: dx, y: h * 0.66, z: dz + sz / 2 + 0.2, w: sz, h: 0.35, d: 0.3, color: "#38bdf8" });
    stairs(dx, dz + sz / 2, 0, 1, h, 0, 4.2, "#94a3b8");
    tops.push({ x: dx, z: dz, y: h });
    addChest(dx, dz, h);
    addChest(dx + 12, dz - 12, 0);
    closeGroup();
  }
  // Elevated solar walkways linking Moon Base domes
  bridge(-1680, -1450, -1220, -1450, 12.2, "#64748b", "#38bdf8", 5);
  bridge(-1450, -1680, -1450, -1220, 12.2, "#64748b", "#38bdf8", 5);
  closeGroup();

  // Moon Craters (stepped ring walls)
  for (const [cx, cz, cr] of [[-1820, -1680, 85], [-1080, -1120, 75], [-1850, -1080, 65]] as const) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      add({ x: cx + Math.cos(a) * cr, z: cz + Math.sin(a) * cr, w: 32, d: 32, h: 6 + (k % 3) * 3, y0: 0, kind: "rock", color: "#64748b" });
    }
    addChest(cx, cz, 0);
    pads.push({ x: cx, z: cz });
    closeGroup();
  }
  // Lunar Starport Runway
  add({ x: -1780, z: -1150, w: 240, d: 44, h: 0.5, y0: 0, kind: "floor", color: "#475569" });
  neon.push({ x: -1780, y: 0.6, z: -1172, w: 236, h: 0.2, d: 0.3, color: "#38bdf8" });
  neon.push({ x: -1780, y: 0.6, z: -1128, w: 236, h: 0.2, d: 0.3, color: "#38bdf8" });
  closeGroup();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    vehicleSpots.push({ x: -1450 + Math.cos(angle) * 260, z: -1450 + Math.sin(angle) * 260, yaw: angle });
  }

  // =========================================================================
  // 3. ALPINE GLACIER & SKI RESORT (NE: 1450, -1450)
  // =========================================================================
  // Frozen Mirror Lake (solid walkable bright ice slab)
  add({ x: 1320, z: -1240, w: 340, d: 280, h: 0.4, y0: 0, kind: "floor", color: "#bae6fd" });
  closeGroup();

  // Tiered Glacier Mountain Peaks & Summit Lodge
  const peaks: [number, number, number, number][] = [
    [1640, -1640, 140, 22], // Summit Peak
    [1080, -1720, 110, 16], // Ridge Overlook
    [1820, -1220, 96, 15],  // East Spur
    [1180, -960, 84, 12],   // South Glacier Foot
  ];
  for (const [px, pz, pw, ph] of peaks) {
    add({ x: px, z: pz, w: pw, d: pw, h: ph * 0.45, y0: 0, kind: "building", color: "#e2e8f0" });
    add({ x: px, z: pz, w: pw * 0.7, d: pw * 0.7, h: ph * 0.35, y0: ph * 0.45, kind: "floor", color: "#f1f5f9" });
    add({ x: px, z: pz, w: pw * 0.42, d: pw * 0.42, h: ph * 0.2, y0: ph * 0.8, kind: "floor", color: "#93c5fd" });
    stairs(px, pz + pw * 0.35, 0, 1, ph * 0.45, 0, 5, "#cbd5e1");
    stairs(px, pz + pw * 0.21, 0, 1, ph, ph * 0.45, 4.5, "#78350f");
    // Timber ski lodge cabin at summit
    add({ x: px, z: pz, w: 24, d: 18, h: 6, y0: ph, kind: "building", color: "#78350f" });
    tops.push({ x: px, z: pz, y: ph + 6 });
    addChest(px, pz, ph + 6);
    addChest(px - 18, pz + 16, ph * 0.45);
    closeGroup();
  }
  // Gondola Sky-Bridges spanning between glacier peaks over Frozen Lake
  bridge(1080, -1720, 1640, -1640, 18, "#78350f", "#7dd3fc", 4.5);
  bridge(1640, -1640, 1820, -1220, 18, "#78350f", "#7dd3fc", 4.5);
  pads.push({ x: 1320, z: -1240 }, { x: 1510, z: -1450 }, { x: 1080, z: -1830 });
  closeGroup();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    vehicleSpots.push({ x: 1380 + Math.cos(angle) * 240, z: -1420 + Math.sin(angle) * 240, yaw: angle });
  }

  // =========================================================================
  // 4. DESERT CANYON BASE & MEGA DAM (SW: -1450, 1450)
  // =========================================================================
  // Concrete Mega Dam spanning the gorge
  add({ x: -1450, z: 1180, w: 380, d: 44, h: 20, y0: 0, kind: "building", color: "#94a3b8" });
  add({ x: -1450, z: 1180, w: 384, d: 46, h: 0.7, y0: 19.3, kind: "floor", color: "#cbd5e1" });
  stairs(-1255, 1180, 1, 0, 20, 0, 6, "#64748b");
  stairs(-1645, 1180, -1, 0, 20, 0, 6, "#64748b");
  tops.push({ x: -1450, z: 1180, y: 20 });
  addChest(-1450, 1180, 20);
  addChest(-1560, 1180, 20);
  addChest(-1340, 1180, 20);
  // Dam Reservoir Water Slab behind Dam
  add({ x: -1450, z: 1020, w: 340, d: 240, h: 0.35, y0: 0, kind: "floor", color: "#0284c7" });
  closeGroup();

  // Red-Rock Canyon Mesas
  const mesas: [number, number, number, number, number][] = [
    [-1860, 1520, 120, 95, 22],
    [-1060, 1560, 100, 110, 18],
    [-1760, 1880, 130, 80, 16],
    [-1080, 1920, 95, 85, 14],
  ];
  for (const [mx, mz, mw, md, mh] of mesas) {
    add({ x: mx, z: mz, w: mw, d: md, h: mh, y0: 0, kind: "building", color: "#b45309" });
    add({ x: mx, z: mz, w: mw * 0.78, d: md * 0.78, h: 4, y0: mh, kind: "floor", color: "#d97706" });
    stairs(mx, mz - md / 2, 0, -1, mh + 4, 0, 5, "#92400e");
    tops.push({ x: mx, z: mz, y: mh + 4 });
    addChest(mx, mz, mh + 4);
    closeGroup();
  }

  // Area 52 Military Hangars & Runway
  add({ x: -1350, z: 1740, w: 280, d: 46, h: 0.5, y0: 0, kind: "floor", color: "#334155" });
  for (const hx of [-1480, -1350, -1220]) {
    add({ x: hx, z: 1660, w: 34, d: 26, h: 12, y0: 0, kind: "building", color: "#475569" });
    addChest(hx, 1682, 0);
  }
  add({ x: -1580, z: 1740, w: 18, d: 18, h: 30, y0: 0, kind: "tower", color: "#64748b" }); // Control Tower
  tops.push({ x: -1580, z: 1740, y: 30 });
  pads.push({ x: -1450, z: 1380 }, { x: -1200, z: 1740 }, { x: -1650, z: 1450 });
  closeGroup();
  for (let i = 0; i < 8; i++) {
    vehicleSpots.push({ x: -1650 + i * 75, z: 1440 + (i % 2) * 85, yaw: Math.PI / 2 });
  }

  // =========================================================================
  // 5. FLOODED CYBER-VENICE (SE: 1450, 1450)
  // =========================================================================
  // Shimmering Cyan Flooded Water Basin covering SE quadrant
  add({ x: 1450, z: 1450, w: 1500, d: 1500, h: 0.2, y0: 0, kind: "floor", color: "#0369a1" });
  closeGroup();

  // Elevated Piazza Islands & Neon Skyscrapers rising from the canals
  const veniceTowers: [number, number, number, number, string][] = [
    [1450, 1450, 86, 2.8, "#22d3ee"], // Central Grand Piazza
    [1200, 1180, 42, 24, "#f0abfc"],
    [1720, 1180, 44, 32, "#22d3ee"],
    [1200, 1740, 44, 28, "#facc15"],
    [1780, 1740, 48, 40, "#34d399"],
    [1450, 1120, 38, 20, "#60a5fa"],
    [1450, 1780, 38, 26, "#fb7185"],
    [1120, 1450, 38, 22, "#e879f9"],
    [1780, 1450, 40, 36, "#22d3ee"],
  ];
  for (const [vx, vz, vw, vh, nc] of veniceTowers) {
    if (vh <= 4) {
      add({ x: vx, z: vz, w: vw, d: vw, h: vh, y0: 0, kind: "floor", color: "#cbd5e1" });
      stairs(vx, vz + vw / 2, 0, 1, vh, 0, 6, "#94a3b8");
      stairs(vx - vw / 2, vz, -1, 0, vh, 0, 6, "#94a3b8");
      addChest(vx, vz, vh);
    } else {
      // Stone dock skirt + glowing glass tower
      add({ x: vx, z: vz, w: vw + 14, d: vw + 14, h: 2.6, y0: 0, kind: "floor", color: "#475569" });
      add({ x: vx, z: vz, w: vw, d: vw, h: vh, y0: 2.6, kind: "tower", color: "#1e293b" });
      neon.push({ x: vx, y: vh + 2.8, z: vz + vw / 2, w: vw, h: 0.45, d: 0.45, color: nc });
      neon.push({ x: vx, y: vh + 2.8, z: vz - vw / 2, w: vw, h: 0.45, d: 0.45, color: nc });
      stairs(vx, vz + vw / 2 + 7, 0, 1, 2.6, 0, 4, "#94a3b8");
      tops.push({ x: vx, z: vz, y: vh + 2.6 });
      addChest(vx, vz, vh + 2.6);
      addChest(vx, vz + vw / 2 + 4, 2.6);
    }
    closeGroup();
  }
  // Canal Walkways & Rooftop Neon Sky-Bridges
  bridge(1200, 1180, 1720, 1180, 18, "#1e293b", "#f0abfc", 4.5);
  bridge(1200, 1740, 1780, 1740, 18, "#1e293b", "#22d3ee", 4.5);
  bridge(1200, 1180, 1200, 1740, 18, "#1e293b", "#facc15", 4.5);
  bridge(1780, 1180, 1780, 1740, 18, "#1e293b", "#34d399", 4.5);
  bridge(1120, 1450, 1780, 1450, 3.0, "#334155", "#22d3ee", 6);
  bridge(1450, 1120, 1450, 1780, 3.0, "#334155", "#f0abfc", 6);
  pads.push({ x: 1450, z: 1450 }, { x: 1200, z: 1450 }, { x: 1450, z: 1200 });
  closeGroup();
  for (let i = 0; i < 6; i++) {
    vehicleSpots.push({ x: 1050 + i * 130, z: 980 + (i % 2) * 350, yaw: 0 });
  }

  // =========================================================================
  // 6. CROSS-BIOME EXPRESSWAYS, OUTER RING & PERIMETER WALLS
  // =========================================================================
  // Cross highways linking Volcano Rim -> Outer Loop
  for (const [hx, hz, hw, hd] of [
    [-1450, 0, 1940, 22],
    [1450, 0, 1940, 22],
    [0, -1450, 22, 1940],
    [0, 1450, 22, 1940],
    // Outer ring connecting the 4 Biome Hubs
    [0, -1450, 2900, 20],
    [0, 1450, 2900, 20],
    [-1450, 0, 20, 2900],
    [1450, 0, 20, 2900],
  ] as const) {
    add({ x: hx, z: hz, w: hw, d: hd, h: 0.28, y0: 0, kind: "floor", color: "#334155" });
    closeGroup();
  }
  // Roadside highway cover barricades & lamps
  for (const pos of [-2000, -1000, -720, 720, 1000, 2000]) {
    lamps.push({ x: pos, z: -13 }, { x: -13, z: pos });
    vehicleSpots.push({ x: pos, z: 0, yaw: Math.PI / 2 }, { x: 0, z: pos, yaw: 0 });
  }
  // Highway outpost ruins with chests along the 4 cardinal avenues
  for (const [ox, oz] of [[-950, 0], [950, 0], [0, -950], [0, 950], [-1450, 0], [1450, 0], [0, -1450], [0, 1450]] as const) {
    add({ x: ox + 28, z: oz + 28, w: 22, d: 22, h: 10, y0: 0, kind: "building", color: "#3f3f46" });
    addChest(ox + 28, oz + 28, 10);
    addChest(ox - 24, oz - 24, 0);
    pads.push({ x: ox - 28, z: oz + 28 });
    closeGroup();
  }

  // Outer perimeter walls (5000 x 5000 arena border)
  add({ x: 0, z: -MEGA_HALF, w: MEGA_SIZE, d: 10, h: 16, y0: 0, kind: "wall", color: "#1e293b" });
  add({ x: 0, z: MEGA_HALF, w: MEGA_SIZE, d: 10, h: 16, y0: 0, kind: "wall", color: "#1e293b" });
  add({ x: -MEGA_HALF, z: 0, w: 10, d: MEGA_SIZE, h: 16, y0: 0, kind: "wall", color: "#1e293b" });
  add({ x: MEGA_HALF, z: 0, w: 10, d: MEGA_SIZE, h: 16, y0: 0, kind: "wall", color: "#1e293b" });
  closeGroup();

  return {
    boxes,
    neon,
    lamps,
    chests,
    tops,
    pads,
    vehicleSpots,
    pois: MEGA_POIS,
    groups,
  };
}

export const MEGA_WORLD = buildMega();
