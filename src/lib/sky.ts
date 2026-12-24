import type { NavalBox, NavalChest, NavalPoi, NavalTop } from "./naval";

export const SKY_SIZE = 1500;
export const SKY_HALF = SKY_SIZE / 2;
export const SKY_DECK_Y = 18;
export const SKY_HANGAR_Y = 34;

/** Continuous 36m-wide Orbital Ring & Cardinal Skybridge avenues at y = SKY_DECK_Y. */
export const SKY_TRANSIT_LANES = [-360, 0, 360] as const;

export const SKY_JET_SPOTS: readonly [number, number][] = [
  [-415, -45],
  [-415, -15],
  [-415, 15],
  [-415, 45],
  [-345, -45],
  [-345, 45],
  [-20, -415],
  [20, -415],
];

export const SKY_TANK_SPOTS: readonly [number, number, number][] = [
  [0, -72, 0],
  [-360, -290, Math.PI / 2],
  [360, 290, -Math.PI / 2],
];

export const SKY_MECH_SPOTS: readonly [number, number, number][] = [
  [58, 58, -Math.PI * 0.75],
  [360, 0, Math.PI],
  [-360, 360, 0],
];

export const SKY_IRONMAN_SPOTS: readonly [number, number, number][] = [
  [0, SKY_DECK_Y, 44],
  [-360, SKY_HANGAR_Y, 0],
  [360, SKY_DECK_Y, -360],
  [0, SKY_DECK_Y, -360],
];

export const SKY_HYDROFOIL_SPOTS: readonly [number, number, number][] = [
  [360, -360, -Math.PI * 0.75],
  [-360, 360, Math.PI * 0.25],
  [0, 360, Math.PI],
  [0, -360, 0],
  [-360, 0, Math.PI / 2],
  [360, 0, -Math.PI / 2],
];

export const SKY_FUEL_SEEDS: { name: string; x: number; z: number; baseY: number }[] = [
  { name: "Citadel Central Fuel", x: 0, z: 74, baseY: SKY_DECK_Y },
  { name: "Starfighter Hangar Fuel", x: -360, z: -76, baseY: SKY_DECK_Y },
  { name: "Observatory Deck Fuel", x: 0, z: -360, baseY: SKY_DECK_Y },
  { name: "Solar Crucible Fuel", x: 360, z: 0, baseY: SKY_DECK_Y },
  { name: "Warp Core Docks Fuel", x: 0, z: 360, baseY: SKY_DECK_Y },
  { name: "Valkyrie NW Fuel", x: -360, z: -360, baseY: SKY_DECK_Y },
  { name: "Aurora NE Fuel", x: 360, z: -360, baseY: SKY_DECK_Y },
  { name: "Helios SE Fuel", x: 360, z: 360, baseY: SKY_DECK_Y },
];

export const SKY_DYNAMITE_SEEDS: readonly [number, number][] = [
  [38, -38], [-38, 38], [0, 180], [0, -180], [-180, 0], [180, 0],
  [-360, 180], [360, -180], [180, 360], [-180, -360],
  [-360, -360], [360, -360], [-360, 360], [360, 360],
  [-410, 0], [410, 0], [0, -410], [0, 410],
  [70, 70], [-70, -70], [340, 30], [-340, -30],
];

export type SkyNeon = { x: number; y: number; z: number; w: number; h: number; d: number; color: string };
export type SkyLamp = { x: number; z: number };

export function isInSkyLowGravity(x: number, y: number, z: number): boolean {
  if (y >= SKY_HANGAR_Y - 2.5) return true;
  // Upper Hangar Bay & North Observatory anti-gravity fields
  if (Math.abs(x + 360) < 95 && Math.abs(z) < 110 && y >= SKY_DECK_Y - 1) return true;
  if (Math.abs(x) < 85 && Math.abs(z + 360) < 85 && y >= SKY_DECK_Y - 1) return true;
  return false;
}

export function buildSkyWorld() {
  const boxes: NavalBox[] = [];
  const neon: SkyNeon[] = [];
  const lamps: SkyLamp[] = [];
  const chests: NavalChest[] = [];
  const tops: NavalTop[] = [];
  const pads: { x: number; z: number }[] = [];
  const vehicleSpots: { x: number; z: number; yaw: number }[] = [];

  let g = 1;
  const push = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    y0: number,
    kind: NavalBox["kind"],
    color: string,
    mat: NavalBox["mat"] = "metal",
    grp = g++,
  ) => {
    boxes.push({ x, z, w, d, h, y0, kind, color, g: grp, mat });
  };

  const addNeon = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) => {
    neon.push({ x, y, z, w, h, d, color });
  };

  // Helper: add stepped sky-ramp from yFrom up to yTo oriented along +X, -X, +Z, or -Z
  const addRamp = (
    cx: number,
    cz: number,
    width: number,
    runLen: number,
    yFrom: number,
    yTo: number,
    axis: "x" | "z",
    dir: 1 | -1,
    color = "#38bdf8",
  ) => {
    const steps = 16;
    const grp = g++;
    const stepLen = runLen / steps;
    const dy = (yTo - yFrom) / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps - 0.5;
      const top = yFrom + (i + 1) * dy;
      const x = axis === "x" ? cx + t * runLen * dir : cx;
      const z = axis === "z" ? cz + t * runLen * dir : cz;
      push(
        x,
        z,
        axis === "x" ? stepLen + 0.35 : width,
        axis === "z" ? stepLen + 0.35 : width,
        1.15,
        top - 1.15,
        "step",
        color,
        "metal",
        grp,
      );
    }
    if (axis === "x") addNeon(cx, yTo + 0.15, cz, runLen, 0.25, 0.4, "#7dd3fc");
    else addNeon(cx, yTo + 0.15, cz, 0.4, 0.25, runLen, "#7dd3fc");
  };

  // Helper: floating citadel island slab + tapered crystal-metal underbelly + glowing trim
  const addIsland = (x: number, z: number, w: number, d: number, topY = SKY_DECK_Y, trim = "#38bdf8", hull = "#334155") => {
    const grp = g++;
    push(x, z, w, d, 3.6, topY - 3.6, "floor", hull, "concrete", grp);
    push(x, z, w * 0.72, d * 0.72, 4.2, topY - 7.8, "floor", "#1e293b", "metal", grp);
    push(x, z, w * 0.42, d * 0.42, 4.5, topY - 12.3, "floor", "#0f172a", "metal", grp);
    // Glowing orbital rim strips around deck edge
    addNeon(x, topY + 0.15, z - d / 2 + 1.2, w - 4, 0.35, 0.9, trim);
    addNeon(x, topY + 0.15, z + d / 2 - 1.2, w - 4, 0.35, 0.9, trim);
    addNeon(x - w / 2 + 1.2, topY + 0.15, z, 0.9, 0.35, d - 4, trim);
    addNeon(x + w / 2 - 1.2, topY + 0.15, z, 0.9, 0.35, d - 4, trim);
    lamps.push({ x: x - w * 0.32, z: z - d * 0.32 }, { x: x + w * 0.32, z: z + d * 0.32 });
  };

  const pois: NavalPoi[] = [
    { name: "Aether Citadel Keep", x: 0, z: 0, big: true },
    { name: "Starfighter Hangar", x: -360, z: 0, big: true },
    { name: "North Observatory", x: 0, z: -360, big: true },
    { name: "East Solar Crucible", x: 360, z: 0, big: true },
    { name: "South Warp Core", x: 0, z: 360 },
    { name: "Valkyrie Bastion", x: -360, z: -360 },
    { name: "Aurora Biodome", x: 360, z: -360 },
    { name: "Chronos Reactor", x: -360, z: 360 },
    { name: "Helios Spire", x: 360, z: 360 },
    { name: "West Star Gate", x: -560, z: 0 },
    { name: "East Zenith Spire", x: 560, z: 0 },
    { name: "Apex Orbital Crown", x: 0, z: -560 },
  ];

  // 1. Primary Floating Citadel Islands (all main decks sit at SKY_DECK_Y = 18)
  addIsland(0, 0, 230, 230, SKY_DECK_Y, "#38bdf8", "#3b4963"); // Central Citadel Keep
  addIsland(-360, 0, 210, 250, SKY_DECK_Y, "#22d3ee", "#2e3b52"); // Starfighter Hangar Bay
  addIsland(0, -360, 190, 175, SKY_DECK_Y, "#a855f7", "#343b5c"); // North Observatory
  addIsland(360, 0, 185, 195, SKY_DECK_Y, "#f59e0b", "#3f4354"); // East Solar Crucible
  addIsland(0, 360, 195, 175, SKY_DECK_Y, "#10b981", "#2c3d4f"); // South Warp Core Docks

  // 4 Corner Orbital Ring Bastions
  addIsland(-360, -360, 160, 160, SKY_DECK_Y, "#f43f5e", "#363852");
  addIsland(360, -360, 160, 160, SKY_DECK_Y, "#34d399", "#2e4747");
  addIsland(-360, 360, 160, 160, SKY_DECK_Y, "#60a5fa", "#2b3854");
  addIsland(360, 360, 160, 160, SKY_DECK_Y, "#fbbf24", "#40384f");

  // 3 Outer Rim Satellites
  addIsland(-560, 0, 120, 120, SKY_DECK_Y, "#38bdf8", "#2b374d");
  addIsland(560, 0, 120, 120, SKY_DECK_Y, "#f59e0b", "#3e374a");
  addIsland(0, -560, 120, 120, SKY_DECK_Y, "#c084fc", "#333252");

  // 2. Unbroken 38m-wide Orbital Ring Boulevards + Cardinal Energy Skybridges (top = SKY_DECK_Y)
  const addBridge = (x: number, z: number, w: number, d: number, topY = SKY_DECK_Y, trim = "#0ea5e9") => {
    const grp = g++;
    push(x, z, w, d, 2.2, topY - 2.2, "floor", "#263449", "metal", grp);
    if (w >= d) {
      addNeon(x, topY + 0.14, z - d / 2 + 0.8, w - 2, 0.25, 0.65, trim);
      addNeon(x, topY + 0.14, z + d / 2 - 0.8, w - 2, 0.25, 0.65, trim);
    } else {
      addNeon(x - w / 2 + 0.8, topY + 0.14, z, 0.65, 0.25, d - 2, trim);
      addNeon(x + w / 2 - 0.8, topY + 0.14, z, 0.65, 0.25, d - 2, trim);
    }
  };

  // Cardinal bridges from Citadel Keep to N/S/E/W + outer satellites
  addBridge(-180, 0, 150, 42);
  addBridge(180, 0, 150, 42);
  addBridge(0, -180, 42, 150);
  addBridge(0, 180, 42, 150);
  addBridge(-485, 0, 68, 34, SKY_DECK_Y, "#22d3ee");
  addBridge(480, 0, 74, 34, SKY_DECK_Y, "#fbbf24");
  addBridge(0, -475, 34, 72, SKY_DECK_Y, "#c084fc");

  // Continuous Orbital Ring segments connecting corners along x = ±360 & z = ±360
  addBridge(-360, -195, 38, 175, SKY_DECK_Y, "#67e8f9");
  addBridge(-360, 195, 38, 175, SKY_DECK_Y, "#67e8f9");
  addBridge(360, -195, 38, 175, SKY_DECK_Y, "#fbbf24");
  addBridge(360, 195, 38, 175, SKY_DECK_Y, "#fbbf24");
  addBridge(-195, -360, 175, 38, SKY_DECK_Y, "#c084fc");
  addBridge(195, -360, 175, 38, SKY_DECK_Y, "#c084fc");
  addBridge(-195, 360, 175, 38, SKY_DECK_Y, "#34d399");
  addBridge(195, 360, 175, 38, SKY_DECK_Y, "#34d399");

  // 3. Upper 0.55g Low-Gravity Orbital Ring & Starfighter Overlook (SKY_HANGAR_Y = 34)
  addIsland(0, 0, 96, 96, SKY_HANGAR_Y, "#facc15", "#475569"); // Central Upper Crown Overlook (hollow out center arch below? No, clean raised sanctum with 4 ramps!)
  addIsland(-360, 0, 110, 92, SKY_HANGAR_Y, "#38bdf8", "#3b4963"); // Hangar Upper Carrier Control Deck
  addIsland(0, -360, 88, 88, SKY_HANGAR_Y, "#c084fc", "#3f3863"); // Observatory Upper Dome Platform

  // High-altitude energy walkways linking upper decks
  addBridge(-180, 0, 270, 18, SKY_HANGAR_Y, "#7dd3fc");
  addBridge(0, -180, 18, 270, SKY_HANGAR_Y, "#d8b4fe");
  addBridge(180, 0, 250, 16, SKY_HANGAR_Y, "#fde047");
  addIsland(340, 0, 74, 74, SKY_HANGAR_Y, "#fbbf24", "#475569");

  // Stepped Sky-Ramps up from SKY_DECK_Y (18) -> SKY_HANGAR_Y (34)
  addRamp(76, 0, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "x", -1);
  addRamp(-76, 0, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "x", 1);
  addRamp(0, 76, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(-360, -78, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", 1);
  addRamp(-360, 78, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(0, -300, 16, 44, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(288, 0, 16, 44, SKY_DECK_Y, SKY_HANGAR_Y, "x", 1);

  // 4. Landmarks, Pillars, Cover Walls, & Helipad Towers
  // Keep clear of transit lanes x = ±360, 0 and z = ±360, 0 (central road corridors ±20m)!
  const pillarOffsets: [number, number][] = [
    [-85, -85], [85, -85], [-85, 85], [85, 85],
    [-26, -26], [26, -26], [-26, 26], [26, 26],
  ];
  for (const [px, pz] of pillarOffsets) {
    const h = Math.abs(px) < 40 ? 22 : 28;
    const baseY = Math.abs(px) < 40 ? SKY_HANGAR_Y : SKY_DECK_Y;
    push(px, pz, 11, 11, h, baseY, "tower", "#475569", "metal");
    addNeon(px, baseY + h * 0.72, pz, 11.4, 0.7, 11.4, "#38bdf8");
    tops.push({ x: px, z: pz, y: baseY + h });
  }

  // Hangar bays & Radar Towers
  push(-425, -88, 30, 36, 14, SKY_DECK_Y, "building", "#334155", "metal");
  push(-295, 88, 30, 36, 14, SKY_DECK_Y, "building", "#334155", "metal");
  tops.push({ x: -425, z: -88, y: SKY_DECK_Y + 14 }, { x: -295, z: 88, y: SKY_DECK_Y + 14 });

  // Observatory Dome & Solar Crucible Towers
  push(-55, -395, 22, 22, 20, SKY_DECK_Y, "tower", "#4c1d95", "concrete");
  push(55, -395, 22, 22, 20, SKY_DECK_Y, "tower", "#4c1d95", "concrete");
  push(415, -58, 22, 22, 24, SKY_DECK_Y, "tower", "#78350f", "metal");
  push(415, 58, 22, 22, 24, SKY_DECK_Y, "tower", "#78350f", "metal");
  tops.push(
    { x: -55, z: -395, y: SKY_DECK_Y + 20 },
    { x: 55, z: -395, y: SKY_DECK_Y + 20 },
    { x: 415, z: -58, y: SKY_DECK_Y + 24 },
    { x: 415, z: 58, y: SKY_DECK_Y + 24 },
  );

  // Bastion corner towers (with helipads on top!)
  const cornerBastions: [number, number, string][] = [
    [-405, -405, "#e11d48"],
    [405, -405, "#059669"],
    [-405, 405, "#2563eb"],
    [405, 405, "#d97706"],
    [-585, -32, "#0284c7"],
    [585, 32, "#ca8a04"],
    [32, -585, "#7e22ce"],
    [-32, 395, "#0d9488"],
  ];
  for (const [bx, bz, col] of cornerBastions) {
    push(bx, bz, 20, 20, 18, SKY_DECK_Y, "tower", "#334155", "concrete");
    addNeon(bx, SKY_DECK_Y + 17.6, bz, 20.4, 0.6, 20.4, col);
    tops.push({ x: bx, z: bz, y: SKY_DECK_Y + 18 });
  }

  // Tactical sci-fi cover barricades on main decks (placed cleanly off avenue centerlines)
  const coverSpots: [number, number, number, number, number][] = [
    [-52, -28, 12, 3, SKY_DECK_Y], [52, 28, 12, 3, SKY_DECK_Y],
    [-28, 52, 3, 12, SKY_DECK_Y], [28, -52, 3, 12, SKY_DECK_Y],
    [-325, -45, 10, 3, SKY_DECK_Y], [-395, 45, 10, 3, SKY_DECK_Y],
    [325, -45, 10, 3, SKY_DECK_Y], [395, 45, 10, 3, SKY_DECK_Y],
    [-40, -325, 3, 10, SKY_DECK_Y], [40, 325, 3, 10, SKY_DECK_Y],
    [-22, 0, 3, 12, SKY_HANGAR_Y], [22, 0, 3, 12, SKY_HANGAR_Y],
    [-335, 28, 10, 3, SKY_HANGAR_Y], [340, -24, 10, 3, SKY_HANGAR_Y],
  ];
  for (const [cx, cz, w, d, y0] of coverSpots) {
    push(cx, cz, w, d, 2.2, y0, "wall", "#475569", "metal");
  }

  // Decorative floating crystal boulders in biodome & citadel corners
  const crystalSpots: [number, number, string][] = [
    [325, -395, "#34d399"], [395, -325, "#2dd4bf"],
    [-325, -325, "#38bdf8"], [325, 325, "#fbbf24"],
    [-325, 325, "#818cf8"], [540, -35, "#fbbf24"],
    [-540, 35, "#38bdf8"], [0, -530, "#c084fc"],
  ];
  for (const [rx, rz, col] of crystalSpots) {
    push(rx, rz, 7, 7, 6.5, SKY_DECK_Y, "rock", col, "rock");
  }

  // 5. Launch Pads across all floating islands
  const padSeeds: [number, number][] = [
    [52, -52], [-52, 52],
    [-315, -62], [-315, 62],
    [45, -325], [-45, -395],
    [315, -45], [315, 45],
    [-45, 325], [45, 395],
    [-325, -325], [325, -325], [-325, 325], [325, 325],
    [-545, 32], [545, -32], [32, -545],
  ];
  for (const [px, pz] of padSeeds) pads.push({ x: px, z: pz });

  // 6. Vehicle Spawn Spots on islands & skybridges
  const vSeeds: [number, number, number][] = [
    [-65, -24, 0], [65, 24, Math.PI], [24, -65, Math.PI / 2], [-24, 65, -Math.PI / 2],
    [-330, -24, 0], [-390, 24, Math.PI], [-360, -195, 0], [-360, 195, Math.PI],
    [330, -24, 0], [390, 24, Math.PI], [360, -195, 0], [360, 195, Math.PI],
    [-24, -330, Math.PI / 2], [24, 330, -Math.PI / 2], [-195, -360, Math.PI / 2], [195, 360, -Math.PI / 2],
    [-335, -385, 0.5], [335, -385, -0.5], [-335, 385, 2.1], [335, 385, -2.1],
    [-180, -12, Math.PI / 2], [180, 12, -Math.PI / 2], [12, -180, 0], [-12, 180, Math.PI],
    [-540, -22, 0.4], [540, 22, -2.4], [-22, -540, 1.2],
  ];
  for (const [vx, vz, yaw] of vSeeds) vehicleSpots.push({ x: vx, z: vz, yaw });

  // 7. Loot Chests across Citadel Deck & Upper Orbital Ring
  const chestSeeds: [number, number, number, number][] = [
    [0, 0, SKY_HANGAR_Y, 0],
    [-32, -32, SKY_HANGAR_Y, 0.8],
    [32, 32, SKY_HANGAR_Y, -0.8],
    [-360, 0, SKY_HANGAR_Y, 0],
    [0, -360, SKY_HANGAR_Y, 0],
    [340, 0, SKY_HANGAR_Y, 0],
    [-85, 45, SKY_DECK_Y, 0.3], [85, -45, SKY_DECK_Y, -0.3],
    [-45, -85, SKY_DECK_Y, 1.1], [45, 85, SKY_DECK_Y, -1.1],
    [-315, -90, SKY_DECK_Y, 0], [-405, 90, SKY_DECK_Y, 0],
    [-55, -325, SKY_DECK_Y, 0.5], [55, -425, SKY_DECK_Y, -0.5],
    [325, -72, SKY_DECK_Y, 0], [425, 72, SKY_DECK_Y, 0],
    [-55, 325, SKY_DECK_Y, 0], [55, 425, SKY_DECK_Y, 0],
    [-385, -325, SKY_DECK_Y, 0], [-325, -385, SKY_DECK_Y, 0],
    [385, -325, SKY_DECK_Y, 0], [325, -385, SKY_DECK_Y, 0],
    [-385, 325, SKY_DECK_Y, 0], [-325, 385, SKY_DECK_Y, 0],
    [385, 325, SKY_DECK_Y, 0], [325, 385, SKY_DECK_Y, 0],
    [-560, -25, SKY_DECK_Y, 0], [560, 25, SKY_DECK_Y, 0],
    [25, -560, SKY_DECK_Y, 0], [-25, -560, SKY_DECK_Y, 0],
    [-180, -14, SKY_DECK_Y, 0], [180, 14, SKY_DECK_Y, 0],
    [-14, -180, SKY_DECK_Y, 0], [14, 180, SKY_DECK_Y, 0],
  ];
  for (const [cx, cz, cy, rot] of chestSeeds) chests.push({ x: cx, y: cy, z: cz, rot });

  // Plus a dozen spire-top chests
  for (let i = 0; i < Math.min(12, tops.length); i++) {
    const tp = tops[i]!;
    chests.push({ x: tp.x, y: tp.y, z: tp.z, rot: (i * 0.9) % (Math.PI * 2) });
  }

  return { boxes, neon, lamps, chests, pads, vehicleSpots, tops, pois };
}

export const SKY_WORLD = buildSkyWorld();
