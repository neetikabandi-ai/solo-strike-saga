import type { NavalBox, NavalChest, NavalPoi, NavalTop } from "./naval";

export const SKY_SIZE = 1500;
export const SKY_HALF = SKY_SIZE / 2;
export const SKY_DECK_Y = 18;
export const SKY_HANGAR_Y = 34;

/** Continuous 38m-wide Orbital Ring & Cardinal Skybridge avenues at y = SKY_DECK_Y. */
export const SKY_TRANSIT_LANES = [-360, 0, 360] as const;

export const SKY_JET_SPOTS: readonly [number, number][] = [
  [-422, -48],
  [-422, -16],
  [-422, 16],
  [-422, 48],
  [-305, -48],
  [-305, 48],
  [-22, -415],
  [22, -415],
];

export const SKY_TANK_SPOTS: readonly [number, number, number][] = [
  [0, -76, 0],
  [-360, -290, Math.PI / 2],
  [360, 290, -Math.PI / 2],
];

export const SKY_MECH_SPOTS: readonly [number, number, number][] = [
  [64, 64, -Math.PI * 0.75],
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
  [-185, -185, Math.PI * 0.75],
  [185, 185, -Math.PI * 0.25],
];

export const SKY_FUEL_SEEDS: { name: string; x: number; z: number; baseY: number }[] = [
  { name: "Citadel Central Fuel", x: 0, z: 76, baseY: SKY_DECK_Y },
  { name: "Starfighter Hangar Fuel", x: -360, z: -80, baseY: SKY_DECK_Y },
  { name: "Observatory Deck Fuel", x: 0, z: -360, baseY: SKY_DECK_Y },
  { name: "Solar Crucible Fuel", x: 360, z: 0, baseY: SKY_DECK_Y },
  { name: "Warp Core Docks Fuel", x: 0, z: 360, baseY: SKY_DECK_Y },
  { name: "Nova Gardens NW Fuel", x: -185, z: -185, baseY: SKY_DECK_Y },
  { name: "Eclipse Armory SE Fuel", x: 185, z: 185, baseY: SKY_DECK_Y },
  { name: "Valkyrie NW Fuel", x: -360, z: -360, baseY: SKY_DECK_Y },
  { name: "Aurora NE Fuel", x: 360, z: -360, baseY: SKY_DECK_Y },
  { name: "Helios SE Fuel", x: 360, z: 360, baseY: SKY_DECK_Y },
];

export const SKY_DYNAMITE_SEEDS: readonly [number, number][] = [
  [40, -40], [-40, 40], [0, 180], [0, -180], [-180, 0], [180, 0],
  [-185, -185], [185, -185], [-185, 185], [185, 185],
  [-360, 180], [360, -180], [180, 360], [-180, -360],
  [-360, -360], [360, -360], [-360, 360], [360, 360],
  [-420, 0], [420, 0], [0, -420], [0, 420],
  [76, 76], [-76, -76], [340, 36], [-340, -36],
  [-560, 0], [560, 0], [0, -560], [0, 560],
];

export type SkyNeon = { x: number; y: number; z: number; w: number; h: number; d: number; color: string };
export type SkyLamp = { x: number; z: number };

export function isInSkyLowGravity(x: number, y: number, z: number): boolean {
  if (y >= SKY_HANGAR_Y - 2.5) return true;
  if (Math.abs(x + 360) < 105 && Math.abs(z) < 125 && y >= SKY_DECK_Y - 1) return true;
  if (Math.abs(x) < 95 && Math.abs(z + 360) < 95 && y >= SKY_DECK_Y - 1) return true;
  if (Math.abs(x - 185) < 65 && Math.abs(z + 185) < 65 && y >= SKY_DECK_Y - 1) return true;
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

  const addRamp = (
    cx: number,
    cz: number,
    width: number,
    runLen: number,
    yFrom: number,
    yTo: number,
    axis: "x" | "z",
    dir: 1 | -1,
    color = "#60a5fa",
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
    if (axis === "x") addNeon(cx, yTo + 0.14, cz, runLen, 0.25, 0.4, "#7dd3fc");
    else addNeon(cx, yTo + 0.14, cz, 0.4, 0.25, runLen, "#7dd3fc");
  };

  const addIsland = (
    x: number,
    z: number,
    w: number,
    d: number,
    topY = SKY_DECK_Y,
    trim = "#38bdf8",
    hull = "#8c9bb5",
    topMat: NavalBox["mat"] = "concrete",
    withThruster = true,
  ) => {
    const grp = g++;
    // Upper stone / metal terrace deck + metallic under-hull + anti-gravity reactor cone
    push(x, z, w, d, 3.6, topY - 3.6, "floor", hull, topMat, grp);
    push(x, z, w * 0.78, d * 0.78, 4.4, topY - 8.0, "floor", "#475569", "metal", grp);
    push(x, z, w * 0.48, d * 0.48, 5.2, topY - 13.2, "floor", "#1e293b", "metal", grp);
    if (withThruster && w >= 100) {
      push(x, z, w * 0.18, d * 0.18, 4.8, topY - 18.0, "floor", "#0f172a", "metal", grp);
      addNeon(x, topY - 18.1, z, w * 0.14, 0.9, d * 0.14, trim);
    }
    // Glowing perimeter containment rails
    addNeon(x, topY + 0.14, z - d / 2 + 1.2, w - 4, 0.35, 0.85, trim);
    addNeon(x, topY + 0.14, z + d / 2 - 1.2, w - 4, 0.35, 0.85, trim);
    addNeon(x - w / 2 + 1.2, topY + 0.14, z, 0.85, 0.35, d - 4, trim);
    addNeon(x + w / 2 - 1.2, topY + 0.14, z, 0.85, 0.35, d - 4, trim);
    lamps.push({ x: x - w * 0.32, z: z - d * 0.32 }, { x: x + w * 0.32, z: z + d * 0.32 });
  };

  const addBridge = (x: number, z: number, w: number, d: number, topY = SKY_DECK_Y, trim = "#0ea5e9") => {
    const grp = g++;
    push(x, z, w, d, 2.2, topY - 2.2, "floor", "#64748b", "metal", grp);
    if (w >= d) {
      addNeon(x, topY + 0.14, z - d / 2 + 0.8, w - 2, 0.25, 0.65, trim);
      addNeon(x, topY + 0.14, z + d / 2 - 0.8, w - 2, 0.25, 0.65, trim);
    } else {
      addNeon(x - w / 2 + 0.8, topY + 0.14, z, 0.65, 0.25, d - 2, trim);
      addNeon(x + w / 2 - 0.8, topY + 0.14, z, 0.65, 0.25, d - 2, trim);
    }
  };

  const addBioPark = (x: number, z: number, w: number, d: number, topY = SKY_DECK_Y) => {
    // Lush elevated grass garden bed + wooden gazebo/benches for realistic biome contrast
    push(x, z, w, d, 0.7, topY, "step", "#4ea854", "grass");
    push(x - w * 0.28, z, 2.5, d * 0.55, 1.1, topY + 0.7, "wall", "#9c6b43", "wood");
    push(x + w * 0.28, z, 2.5, d * 0.55, 1.1, topY + 0.7, "wall", "#9c6b43", "wood");
    push(x, z, 7, 7, 6.2, topY + 0.7, "rock", "#34d399", "rock");
  };

  const pois: NavalPoi[] = [
    { name: "Aether Citadel Keep", x: 0, z: 0, big: true },
    { name: "Starfighter Hangar", x: -360, z: 0, big: true },
    { name: "North Observatory", x: 0, z: -360, big: true },
    { name: "East Solar Crucible", x: 360, z: 0, big: true },
    { name: "South Warp Core", x: 0, z: 360, big: true },
    { name: "Nova Sky-Gardens", x: -185, z: -185 },
    { name: "Starlight Foundry", x: 185, z: -185 },
    { name: "Plasma Hydroponics", x: -185, z: 185 },
    { name: "Eclipse Armory", x: 185, z: 185 },
    { name: "Valkyrie Bastion", x: -360, z: -360 },
    { name: "Aurora Biodome", x: 360, z: -360 },
    { name: "Chronos Reactor", x: -360, z: 360 },
    { name: "Helios Spire", x: 360, z: 360 },
    { name: "West Star Gate", x: -560, z: 0 },
    { name: "East Zenith Spire", x: 560, z: 0 },
    { name: "Apex Orbital Crown", x: 0, z: -560 },
    { name: "South Starport Pier", x: 0, z: 560 },
  ];

  // 1. Primary Floating Citadel Islands (all main decks sit at SKY_DECK_Y = 18)
  addIsland(0, 0, 250, 250, SKY_DECK_Y, "#38bdf8", "#a8b4c9", "concrete"); // Central Citadel Keep
  addIsland(-360, 0, 230, 270, SKY_DECK_Y, "#22d3ee", "#7c8ca3", "metal"); // Starfighter Hangar Bay
  addIsland(0, -360, 210, 190, SKY_DECK_Y, "#a855f7", "#8d96b8", "concrete"); // North Observatory
  addIsland(360, 0, 210, 210, SKY_DECK_Y, "#f59e0b", "#9e988c", "metal"); // East Solar Crucible
  addIsland(0, 360, 215, 195, SKY_DECK_Y, "#10b981", "#7e999f", "metal"); // South Warp Core Docks

  // 4 Dense Mid-Ring Quadrant Districts (eliminating the open center voids!)
  addIsland(-185, -185, 140, 140, SKY_DECK_Y, "#34d399", "#85a392", "grass");
  addIsland(185, -185, 140, 140, SKY_DECK_Y, "#f59e0b", "#8a94a6", "metal");
  addIsland(-185, 185, 140, 140, SKY_DECK_Y, "#38bdf8", "#7d9c92", "grass");
  addIsland(185, 185, 140, 140, SKY_DECK_Y, "#fbbf24", "#9ca3af", "concrete");

  // 4 Corner Orbital Ring Bastions
  addIsland(-360, -360, 175, 175, SKY_DECK_Y, "#f43f5e", "#8e8da8", "concrete");
  addIsland(360, -360, 175, 175, SKY_DECK_Y, "#34d399", "#749e89", "grass");
  addIsland(-360, 360, 175, 175, SKY_DECK_Y, "#60a5fa", "#7f8fb0", "metal");
  addIsland(360, 360, 175, 175, SKY_DECK_Y, "#fbbf24", "#9d92a6", "concrete");

  // 6 Outer Rim Satellites & Star-Outposts (North, South, East, West + NE/SW outposts)
  addIsland(-560, 0, 130, 130, SKY_DECK_Y, "#38bdf8", "#7c8ca3", "metal");
  addIsland(560, 0, 130, 130, SKY_DECK_Y, "#f59e0b", "#9b9384", "metal");
  addIsland(0, -560, 130, 130, SKY_DECK_Y, "#c084fc", "#8988ab", "concrete");
  addIsland(0, 560, 130, 130, SKY_DECK_Y, "#10b981", "#7c999c", "concrete");
  addIsland(-545, -245, 110, 110, SKY_DECK_Y, "#22d3ee", "#8492a6", "concrete");
  addIsland(545, 245, 110, 110, SKY_DECK_Y, "#fbbf24", "#948e9c", "metal");

  // Elevated Stepping Sky-Atolls filling outer air quadrants
  const skyAtolls: [number, number, number, string, NavalBox["mat"]][] = [
    [-250, -530, SKY_DECK_Y + 4, "#f43f5e", "concrete"],
    [250, -530, SKY_DECK_Y + 6, "#34d399", "grass"],
    [-250, 530, SKY_DECK_Y + 4, "#60a5fa", "concrete"],
    [250, 530, SKY_DECK_Y + 6, "#fbbf24", "metal"],
    [-545, 245, SKY_DECK_Y + 4, "#38bdf8", "metal"],
    [545, -245, SKY_DECK_Y + 6, "#34d399", "grass"],
  ];
  for (const [ax, az, ay, col, mat] of skyAtolls) {
    addIsland(ax, az, 90, 90, ay, col, "#8896ab", mat, false);
    pads.push({ x: ax, z: az });
  }

  // 2. Unbroken Orbital Ring Boulevards + Cardinal & Diagonal Skybridges (top = SKY_DECK_Y)
  addBridge(-180, 0, 150, 44);
  addBridge(180, 0, 150, 44);
  addBridge(0, -180, 44, 150);
  addBridge(0, 180, 44, 150);
  addBridge(-485, 0, 72, 36, SKY_DECK_Y, "#22d3ee");
  addBridge(485, 0, 72, 36, SKY_DECK_Y, "#fbbf24");
  addBridge(0, -480, 36, 72, SKY_DECK_Y, "#c084fc");
  addBridge(0, 480, 36, 72, SKY_DECK_Y, "#10b981");

  // Continuous Orbital Ring segments along x = ±360 & z = ±360
  addBridge(-360, -195, 40, 175, SKY_DECK_Y, "#67e8f9");
  addBridge(-360, 195, 40, 175, SKY_DECK_Y, "#67e8f9");
  addBridge(360, -195, 40, 175, SKY_DECK_Y, "#fbbf24");
  addBridge(360, 195, 40, 175, SKY_DECK_Y, "#fbbf24");
  addBridge(-195, -360, 175, 40, SKY_DECK_Y, "#c084fc");
  addBridge(195, -360, 175, 40, SKY_DECK_Y, "#c084fc");
  addBridge(-195, 360, 175, 40, SKY_DECK_Y, "#34d399");
  addBridge(195, 360, 175, 40, SKY_DECK_Y, "#34d399");

  // Inner cross-links connecting Mid-Ring Districts (±185, ±185) to N/S/E/W hubs!
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      addBridge(sx * 185, sz * 95, 28, 86, SKY_DECK_Y, "#7dd3fc");
      addBridge(sx * 95, sz * 185, 86, 28, SKY_DECK_Y, "#7dd3fc");
      addBridge(sx * 272, sz * 185, 76, 26, SKY_DECK_Y, "#38bdf8");
      addBridge(sx * 185, sz * 272, 26, 76, SKY_DECK_Y, "#38bdf8");
    }
  }
  // Outer outpost bridges
  addBridge(-465, -245, 75, 24, SKY_DECK_Y, "#22d3ee");
  addBridge(465, 245, 75, 24, SKY_DECK_Y, "#fbbf24");

  // 3. Upper 0.55g Low-Gravity Orbital Ring & Starfighter Overlook (SKY_HANGAR_Y = 34)
  addIsland(0, 0, 102, 102, SKY_HANGAR_Y, "#facc15", "#94a3b8", "metal");
  addIsland(-360, 0, 118, 96, SKY_HANGAR_Y, "#38bdf8", "#7e90a8", "metal");
  addIsland(0, -360, 92, 92, SKY_HANGAR_Y, "#c084fc", "#8c87ad", "concrete");
  addIsland(345, 0, 82, 82, SKY_HANGAR_Y, "#fbbf24", "#9e988c", "metal");
  addIsland(0, 345, 82, 82, SKY_HANGAR_Y, "#10b981", "#7e999f", "metal");
  addIsland(185, -185, 68, 68, SKY_HANGAR_Y, "#f59e0b", "#8a94a6", "metal");
  addIsland(-185, 185, 68, 68, SKY_HANGAR_Y, "#38bdf8", "#7f8fb0", "concrete");

  // Upper 0.55g skywalks linking upper tiers
  addBridge(-180, 0, 270, 20, SKY_HANGAR_Y, "#7dd3fc");
  addBridge(0, -180, 20, 270, SKY_HANGAR_Y, "#d8b4fe");
  addBridge(175, 0, 255, 18, SKY_HANGAR_Y, "#fde047");
  addBridge(0, 175, 18, 255, SKY_HANGAR_Y, "#34d399");

  // Stepped Sky-Ramps from SKY_DECK_Y (18) -> SKY_HANGAR_Y (34)
  addRamp(76, 0, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "x", -1);
  addRamp(-76, 0, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "x", 1);
  addRamp(0, 76, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(-360, -82, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", 1);
  addRamp(-360, 82, 16, 48, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(0, -300, 16, 44, SKY_DECK_Y, SKY_HANGAR_Y, "z", -1);
  addRamp(288, 0, 16, 44, SKY_DECK_Y, SKY_HANGAR_Y, "x", 1);
  addRamp(0, 290, 16, 44, SKY_DECK_Y, SKY_HANGAR_Y, "z", 1);

  // 4. Architectural Landmarks, Bio-Parks, Reactor Spires, Hangar Bays & Cover
  // Bio-park gardens inside Aurora, Nova Gardens & Plasma Hydroponics
  addBioPark(-185, -185, 58, 58, SKY_DECK_Y);
  addBioPark(-185, 185, 52, 52, SKY_DECK_Y);
  addBioPark(360, -360, 74, 74, SKY_DECK_Y);

  // Foundry / Crucible industrial structures & Solar Array wings
  push(185, -225, 42, 18, 12, SKY_DECK_Y, "building", "#64748b", "metal");
  push(185, -145, 42, 18, 12, SKY_DECK_Y, "building", "#64748b", "metal");
  push(185, 225, 36, 18, 10, SKY_DECK_Y, "building", "#94a3b8", "concrete");
  push(185, 145, 36, 18, 10, SKY_DECK_Y, "building", "#94a3b8", "concrete");
  tops.push({ x: 185, z: -225, y: SKY_DECK_Y + 12 }, { x: 185, z: 225, y: SKY_DECK_Y + 10 });

  // Runway markings & Flight Control on Starfighter Hangar
  for (let rz = -90; rz <= 90; rz += 30) {
    addNeon(-422, SKY_DECK_Y + 0.12, rz, 3, 0.18, 14, "#38bdf8");
  }
  push(-442, -96, 32, 40, 15, SKY_DECK_Y, "building", "#7c8ca3", "metal");
  push(-278, 96, 32, 40, 15, SKY_DECK_Y, "building", "#7c8ca3", "metal");
  tops.push({ x: -442, z: -96, y: SKY_DECK_Y + 15 }, { x: -278, z: 96, y: SKY_DECK_Y + 15 });

  // Citadel Keep Reactor Pylons & Upper Towers (clear of road axes x = 0, z = 0!)
  const pillarOffsets: [number, number][] = [
    [-92, -92], [92, -92], [-92, 92], [92, 92],
    [-30, -30], [30, -30], [-30, 30], [30, 30],
  ];
  for (const [px, pz] of pillarOffsets) {
    const h = Math.abs(px) < 42 ? 22 : 28;
    const baseY = Math.abs(px) < 42 ? SKY_HANGAR_Y : SKY_DECK_Y;
    push(px, pz, 12, 12, h, baseY, "tower", "#7e90ad", "metal");
    addNeon(px, baseY + h * 0.72, pz, 12.5, 0.75, 12.5, "#38bdf8");
    tops.push({ x: px, z: pz, y: baseY + h });
  }

  // Observatory, Crucible, Warp Core & Corner Bastion Towers
  const bigTowers: [number, number, number, string, NavalBox["mat"]][] = [
    [-58, -405, 22, "#7c6ae6", "concrete"],
    [58, -405, 22, "#7c6ae6", "concrete"],
    [420, -64, 24, "#b45309", "metal"],
    [420, 64, 24, "#b45309", "metal"],
    [-58, 405, 20, "#059669", "metal"],
    [58, 405, 20, "#059669", "metal"],
    [-412, -412, 20, "#e11d48", "concrete"],
    [412, -412, 20, "#059669", "concrete"],
    [-412, 412, 20, "#2563eb", "metal"],
    [412, 412, 20, "#d97706", "metal"],
    [-590, -36, 18, "#0284c7", "metal"],
    [590, 36, 18, "#ca8a04", "metal"],
    [36, -590, 18, "#7e22ce", "concrete"],
    [36, 590, 18, "#10b981", "concrete"],
  ];
  for (const [bx, bz, bh, col, mat] of bigTowers) {
    push(bx, bz, 20, 20, bh, SKY_DECK_Y, "tower", "#64748b", mat);
    addNeon(bx, SKY_DECK_Y + bh - 0.5, bz, 20.6, 0.7, 20.6, col);
    tops.push({ x: bx, z: bz, y: SKY_DECK_Y + bh });
  }

  // Tactical sci-fi cover barricades across Citadel terraces
  const coverSpots: [number, number, number, number, number][] = [
    [-52, -28, 12, 3, SKY_DECK_Y], [52, 28, 12, 3, SKY_DECK_Y],
    [-28, 52, 3, 12, SKY_DECK_Y], [28, -52, 3, 12, SKY_DECK_Y],
    [-325, -45, 10, 3, SKY_DECK_Y], [-395, 45, 10, 3, SKY_DECK_Y],
    [325, -45, 10, 3, SKY_DECK_Y], [395, 45, 10, 3, SKY_DECK_Y],
    [-40, -325, 3, 10, SKY_DECK_Y], [40, 325, 3, 10, SKY_DECK_Y],
    [-145, -185, 3, 12, SKY_DECK_Y], [145, 185, 3, 12, SKY_DECK_Y],
    [-22, 0, 3, 12, SKY_HANGAR_Y], [22, 0, 3, 12, SKY_HANGAR_Y],
    [-335, 28, 10, 3, SKY_HANGAR_Y], [340, -24, 10, 3, SKY_HANGAR_Y],
  ];
  for (const [cx, cz, w, d, y0] of coverSpots) {
    push(cx, cz, w, d, 2.2, y0, "wall", "#64748b", "metal");
  }

  // Floating Crystal Clusters across islands
  const crystalSpots: [number, number, string][] = [
    [320, -405, "#34d399"], [405, -320, "#2dd4bf"],
    [-325, -325, "#38bdf8"], [325, 325, "#fbbf24"],
    [-325, 325, "#818cf8"], [540, -35, "#fbbf24"],
    [-540, 35, "#38bdf8"], [0, -530, "#c084fc"],
    [0, 530, "#34d399"], [-225, -145, "#6ee7b7"],
    [225, 145, "#fde047"], [-225, 225, "#38bdf8"],
  ];
  for (const [rx, rz, col] of crystalSpots) {
    push(rx, rz, 7, 7, 6.5, SKY_DECK_Y, "rock", col, "rock");
  }

  // 5. Launch Pads across islands & outposts
  const padSeeds: [number, number][] = [
    [52, -52], [-52, 52],
    [-315, -62], [-315, 62],
    [45, -325], [-45, -395],
    [315, -45], [315, 45],
    [-45, 325], [45, 395],
    [-145, -145], [145, -145], [-145, 145], [145, 145],
    [-325, -325], [325, -325], [-325, 325], [325, 325],
    [-545, 32], [545, -32], [32, -545], [-32, 545],
    [-545, -245], [545, 245],
  ];
  for (const [px, pz] of padSeeds) pads.push({ x: px, z: pz });

  // 6. Vehicle Spawn Spots on islands & skybridges
  const vSeeds: [number, number, number][] = [
    [-65, -24, 0], [65, 24, Math.PI], [24, -65, Math.PI / 2], [-24, 65, -Math.PI / 2],
    [-185, -145, 0], [185, -145, Math.PI], [-185, 145, 0], [185, 145, Math.PI],
    [-330, -24, 0], [-390, 24, Math.PI], [-360, -195, 0], [-360, 195, Math.PI],
    [330, -24, 0], [390, 24, Math.PI], [360, -195, 0], [360, 195, Math.PI],
    [-24, -330, Math.PI / 2], [24, 330, -Math.PI / 2], [-195, -360, Math.PI / 2], [195, 360, -Math.PI / 2],
    [-335, -385, 0.5], [335, -385, -0.5], [-335, 385, 2.1], [335, 385, -2.1],
    [-180, -12, Math.PI / 2], [180, 12, -Math.PI / 2], [12, -180, 0], [-12, 180, Math.PI],
    [-540, -22, 0.4], [540, 22, -2.4], [-22, -540, 1.2], [22, 540, -1.2],
  ];
  for (const [vx, vz, yaw] of vSeeds) vehicleSpots.push({ x: vx, z: vz, yaw });

  // 7. Loot Chests across Citadel Deck, Mid-Ring Parks & Upper Orbital Ring
  const chestSeeds: [number, number, number, number][] = [
    [0, 0, SKY_HANGAR_Y, 0], [-32, -32, SKY_HANGAR_Y, 0.8], [32, 32, SKY_HANGAR_Y, -0.8],
    [-360, 0, SKY_HANGAR_Y, 0], [0, -360, SKY_HANGAR_Y, 0], [345, 0, SKY_HANGAR_Y, 0], [0, 345, SKY_HANGAR_Y, 0],
    [185, -185, SKY_HANGAR_Y, 0.4], [-185, 185, SKY_HANGAR_Y, -0.4],
    [-85, 45, SKY_DECK_Y, 0.3], [85, -45, SKY_DECK_Y, -0.3],
    [-45, -85, SKY_DECK_Y, 1.1], [45, 85, SKY_DECK_Y, -1.1],
    [-160, -210, SKY_DECK_Y + 0.7, 0.2], [160, 210, SKY_DECK_Y, -0.2],
    [-210, 160, SKY_DECK_Y + 0.7, 0.7], [210, -160, SKY_DECK_Y, -0.7],
    [-315, -90, SKY_DECK_Y, 0], [-405, 90, SKY_DECK_Y, 0],
    [-55, -325, SKY_DECK_Y, 0.5], [55, -425, SKY_DECK_Y, -0.5],
    [325, -72, SKY_DECK_Y, 0], [425, 72, SKY_DECK_Y, 0],
    [-55, 325, SKY_DECK_Y, 0], [55, 425, SKY_DECK_Y, 0],
    [-385, -325, SKY_DECK_Y, 0], [-325, -385, SKY_DECK_Y, 0],
    [385, -325, SKY_DECK_Y, 0], [325, -385, SKY_DECK_Y, 0],
    [-385, 325, SKY_DECK_Y, 0], [-325, 385, SKY_DECK_Y, 0],
    [385, 325, SKY_DECK_Y, 0], [325, 385, SKY_DECK_Y, 0],
    [-560, -25, SKY_DECK_Y, 0], [560, 25, SKY_DECK_Y, 0],
    [25, -560, SKY_DECK_Y, 0], [-25, 560, SKY_DECK_Y, 0],
    [-545, -245, SKY_DECK_Y, 0], [545, 245, SKY_DECK_Y, 0],
    [-180, -14, SKY_DECK_Y, 0], [180, 14, SKY_DECK_Y, 0],
    [-14, -180, SKY_DECK_Y, 0], [14, 180, SKY_DECK_Y, 0],
  ];
  for (const [cx, cz, cy, rot] of chestSeeds) chests.push({ x: cx, y: cy, z: cz, rot });

  for (let i = 0; i < Math.min(14, tops.length); i++) {
    const tp = tops[i]!;
    chests.push({ x: tp.x, y: tp.y, z: tp.z, rot: (i * 0.9) % (Math.PI * 2) });
  }

  return { boxes, neon, lamps, chests, pads, vehicleSpots, tops, pois };
}

export const SKY_WORLD = buildSkyWorld();
