import * as THREE from "three";
import { sound } from "./sound";
import {
  AMONGUS_ROLE_INFO,
  type AmongUsBodyHud,
  type AmongUsChatMsg,
  type AmongUsHudState,
  type AmongUsMapId,
  type AmongUsRole,
  type AmongUsSabotageKind,
  type AmongUsTaskHud,
  type AmongUsPopup,
  useGameStore,
} from "../store/useGameStore";
import { addDynamicBox, collides, moveWithCollision, rayBlocked, removeDynamicBox, setCustomWorldBoxes, type Box } from "./world";

export const AMONGUS_COLORS: readonly { name: string; hex: string }[] = [
  { name: "Red", hex: "#ef4444" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#eab308" },
  { name: "Black", hex: "#334155" },
  { name: "White", hex: "#f8fafc" },
  { name: "Purple", hex: "#a855f7" },
  { name: "Brown", hex: "#92400e" },
  { name: "Cyan", hex: "#06b6d4" },
  { name: "Lime", hex: "#84cc16" },
  { name: "Maroon", hex: "#9f1239" },
  { name: "Coral", hex: "#fb7185" },
  { name: "Rose", hex: "#f472b6" },
  { name: "Banana", hex: "#fef08a" },
  { name: "Tan", hex: "#d6b88d" },
  { name: "Gray", hex: "#94a3b8" },
  { name: "Gold", hex: "#fbbf24" },
  { name: "Crimson", hex: "#dc2626" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Olive", hex: "#65a30d" },
  { name: "Mint", hex: "#6ee7b7" },
  { name: "Lavender", hex: "#c4b5fd" },
  { name: "Peach", hex: "#fdba74" },
  { name: "Indigo", hex: "#4f46e5" },
  { name: "Magenta", hex: "#d946ef" },
  { name: "Turquoise", hex: "#2dd4bf" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Salmon", hex: "#fca5a5" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Jade", hex: "#10b981" },
  { name: "Ruby", hex: "#e11d48" },
  { name: "Emerald", hex: "#059669" },
  { name: "Sapphire", hex: "#2563eb" },
  { name: "Plum", hex: "#7e22ce" },
  { name: "Silver", hex: "#cbd5e1" },
  { name: "Cobalt", hex: "#1d4ed8" },
  { name: "Scarlet", hex: "#b91c1c" },
  { name: "Chartreuse", hex: "#bef264" },
  { name: "Fuchsia", hex: "#c026d3" },
  { name: "Khaki", hex: "#c2b280" },
  { name: "Ochre", hex: "#b45309" },
  { name: "Periwinkle", hex: "#818cf8" },
  { name: "Orchid", hex: "#e879f9" },
  { name: "Azure", hex: "#0284c7" },
  { name: "Tangerine", hex: "#ea580c" },
  { name: "Honey", hex: "#fcd34d" },
  { name: "Berry", hex: "#be185d" },
  { name: "Forest", hex: "#166534" },
  { name: "Sky", hex: "#38bdf8" },
  { name: "Sand", hex: "#e7d3a7" },
  { name: "Chocolate", hex: "#78350f" },
  { name: "Lemon", hex: "#fde047" },
  { name: "Grape", hex: "#6b21a8" },
  { name: "Aqua", hex: "#22d3ee" },
  { name: "Brick", hex: "#991b1b" },
  { name: "Flame", hex: "#f95f2e" },
  { name: "Ice", hex: "#bae6fd" },
  { name: "Moss", hex: "#4d7c0f" },
  { name: "Steel", hex: "#64748b" },
  { name: "Lilac", hex: "#d8b4fe" },
  { name: "Bronze", hex: "#a16207" },
  { name: "Neon", hex: "#a3e635" },
  { name: "Denim", hex: "#1e40af" },
  { name: "Rust", hex: "#9a3412" },
  { name: "Pear", hex: "#d9f99d" },
  { name: "Ink", hex: "#1e293b" },
  { name: "Cream", hex: "#fef3c7" },
  { name: "Dusk", hex: "#4338ca" },
  { name: "Rosewood", hex: "#881337" },
  { name: "Sage", hex: "#86efac" },
  { name: "Topaz", hex: "#fb923c" },
  { name: "Cerulean", hex: "#0ea5e9" },
  { name: "Wine", hex: "#7f1d1d" },
  { name: "Mustard", hex: "#ca8a04" },
  { name: "Bubblegum", hex: "#f9a8d4" },
  { name: "Glacier", hex: "#67e8f9" },
  { name: "Ash", hex: "#6b7280" },
  { name: "Espresso", hex: "#451a03" },
  { name: "Papaya", hex: "#ff8a65" },
  { name: "Spruce", hex: "#115e59" },
  { name: "Wisteria", hex: "#a78bfa" },
  { name: "Apricot", hex: "#fed7aa" },
  { name: "Malachite", hex: "#16a34a" },
  { name: "Bordeaux", hex: "#701a75" },
  { name: "Canary", hex: "#facc15" },
  { name: "Marine", hex: "#155e75" },
  { name: "Saffron", hex: "#eab308" },
  { name: "Cactus", hex: "#15803d" },
  { name: "Charcoal", hex: "#374151" },
  { name: "Pearl", hex: "#e2e8f0" },
  { name: "Iris", hex: "#6366f1" },
  { name: "Cinnamon", hex: "#c2410c" },
  { name: "Garnet", hex: "#9d174d" },
  { name: "Cornflower", hex: "#60a5fa" },
  { name: "Pistachio", hex: "#bbf7d0" },
  { name: "Mauve", hex: "#c084fc" },
  { name: "Copper", hex: "#b45309" },
];

function fastHslToHex(hDeg: number, satPct: number, lightPct: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = satPct / 100;
  const l = lightPct / 100;
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (tIn: number) => {
      let t = tIn;
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    r = hue2rgb(h + 1 / 3);
    g = hue2rgb(h);
    b = hue2rgb(h - 1 / 3);
  }
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const EXTRA_HUES: readonly [string, number, number][] = [
  ["Red", 0, 88], ["Crimson", 350, 86], ["Scarlet", 6, 90], ["Ruby", 346, 84], ["Carmine", 348, 82],
  ["Vermilion", 10, 92], ["Garnet", 342, 76], ["Wine", 352, 68], ["Maroon", 356, 66], ["Bordeaux", 322, 66],
  ["Rosewood", 344, 62], ["Brick", 4, 74], ["Coral", 15, 88], ["Salmon", 12, 82], ["Flamingo", 336, 88],
  ["Peach", 22, 88], ["Apricot", 26, 86], ["Orange", 28, 92], ["Tangerine", 24, 94], ["Persimmon", 18, 90],
  ["Copper", 24, 72], ["Cinnamon", 20, 76], ["Rust", 16, 74], ["Sienna", 20, 68], ["Bronze", 34, 72],
  ["Ochre", 36, 78], ["Amber", 38, 90], ["Honey", 42, 88], ["Marigold", 44, 92], ["Saffron", 46, 90],
  ["Gold", 48, 88], ["Canary", 52, 92], ["Yellow", 56, 90], ["Lemon", 58, 92], ["Dandelion", 50, 90],
  ["Citron", 66, 86], ["Banana", 54, 84], ["Cream", 46, 72], ["Chartreuse", 88, 86], ["Pear", 76, 82],
  ["Lime", 96, 88], ["Kiwi", 104, 82], ["Pistachio", 112, 70], ["Neon", 102, 94], ["Green", 128, 78],
  ["Emerald", 150, 82], ["Malachite", 142, 80], ["Shamrock", 136, 82], ["Forest", 134, 66], ["Cactus", 140, 72],
  ["Fern", 118, 68], ["Olive", 80, 64], ["Moss", 92, 62], ["Sage", 138, 56], ["Jade", 158, 76],
  ["Mint", 162, 72], ["Seafoam", 168, 74], ["Spruce", 172, 64], ["Teal", 178, 76], ["Turquoise", 174, 84],
  ["Aqua", 184, 88], ["Cyan", 190, 88], ["Glacier", 194, 80], ["Ice", 198, 82], ["Sky", 202, 86],
  ["Cerulean", 206, 86], ["Azure", 212, 88], ["Lagoon", 196, 82], ["Cornflower", 218, 84], ["Cobalt", 226, 84],
  ["Sapphire", 222, 86], ["Blue", 220, 86], ["Denim", 224, 68], ["Navy", 230, 72], ["Marine", 204, 72],
  ["Indigo", 246, 78], ["Dusk", 240, 64], ["Periwinkle", 236, 82], ["Iris", 248, 82], ["Violet", 266, 84],
  ["Lavender", 262, 78], ["Wisteria", 268, 76], ["Lilac", 278, 76], ["Amethyst", 274, 78], ["Purple", 282, 80],
  ["Plum", 296, 72], ["Grape", 286, 74], ["Mauve", 292, 66], ["Orchid", 302, 82], ["Magenta", 314, 88],
  ["Fuchsia", 310, 90], ["Berry", 326, 78], ["Mulberry", 318, 70], ["Hibiscus", 338, 86], ["Pink", 332, 88],
  ["Bubblegum", 330, 86], ["Blush", 340, 78], ["Rose", 345, 84], ["Silver", 210, 34], ["Pearl", 200, 38],
];

const SHADE_MODIFIERS: readonly [string, number, number, number][] = [
  ["Bright", 8, 60, 0], ["Deep", 6, 30, -2], ["Vivid", 12, 50, -6], ["Pale", -24, 78, 3], ["Dark", -6, 22, -3],
  ["Light", -10, 72, 2], ["Soft", -20, 68, 2], ["Pure", 0, 50, 0], ["Rich", 8, 36, 1], ["Bold", 12, 46, -2],
  ["Royal", 4, 38, -1], ["Velvet", -8, 34, 2], ["Silk", -12, 64, 3], ["Satin", -6, 56, -2], ["Matte", -22, 44, 1],
  ["Glossy", 10, 58, 3], ["Shimmer", 6, 66, -3], ["Chrome", -18, 62, 4], ["Metallic", -14, 48, -4], ["Iridescent", 14, 62, 5],
  ["Neon", 14, 56, 2], ["Electric", 12, 52, 4], ["Hyper", 14, 54, 7], ["Ultra", 14, 46, -4], ["Laser", 12, 60, -7],
  ["Cyber", 10, 62, 5], ["Plasma", 14, 50, 6], ["Ion", 10, 54, -5], ["Atomic", 12, 52, 8], ["Cosmic", 2, 42, 5],
  ["Astral", -4, 40, 7], ["Galactic", 4, 36, -6], ["Nebula", 8, 48, 4], ["Solar", 10, 64, 4], ["Lunar", -16, 66, -7],
  ["Starlit", -8, 52, 6], ["Twilight", -14, 32, 4], ["Dusky", -26, 44, -3], ["Dawn", -6, 70, 5], ["Midnight", -10, 18, 3],
  ["Shadow", -22, 26, -5], ["Horizon", -8, 56, -4], ["Eclipse", -12, 24, 6], ["Aurora", 8, 62, -6], ["Frost", -18, 74, -4],
  ["Icy", -12, 82, -3], ["Arctic", -14, 70, -6], ["Frozen", -16, 76, 4], ["Glacial", -10, 74, -5], ["Misty", -24, 66, 2],
  ["Foggy", -28, 60, -2], ["Smoky", -32, 40, -1], ["Dusty", -28, 58, -4], ["Cloudy", -26, 72, 3], ["Hazy", -22, 64, -3],
  ["Warm", 6, 54, 6], ["Hot", 10, 58, 1], ["Blazing", 14, 52, 7], ["Fiery", 12, 48, -8], ["Ember", 6, 38, 8],
  ["Radiant", 10, 64, -2], ["Glowing", 12, 60, 2], ["Luminous", 8, 68, -4], ["Brilliant", 12, 56, 3], ["Dazzling", 14, 62, -5],
  ["Sparkling", 6, 70, 4], ["Glazed", -6, 72, 3], ["Frosted", -14, 78, -2], ["Candy", 4, 70, 5], ["Sugar", -8, 80, 2],
  ["Pastel", -28, 80, -2], ["Muted", -30, 52, 1], ["Faded", -32, 62, -2], ["Washed", -24, 70, 4], ["Vintage", -20, 46, -5],
  ["Antique", -18, 42, 6], ["Burnished", -10, 36, 7], ["Brushed", -16, 54, -4], ["Polished", 4, 48, 3], ["Raw", -14, 44, -6],
  ["Earthy", -22, 38, 5], ["Wild", 10, 46, -7], ["Tropical", 8, 56, -5], ["Coastal", -6, 60, 4], ["Alpine", -10, 58, -3],
  ["Canyon", -4, 44, 6], ["Meadow", -2, 56, -4], ["Desert", -16, 62, 5], ["Monsoon", -8, 34, -6], ["Oceanic", 4, 44, 3],
  ["Tidal", 2, 52, -3], ["Stormy", -18, 30, 2], ["Velveteen", -10, 38, -2], ["Regal", 6, 34, 4], ["Imperial", 8, 32, -4],
  ["Noble", 2, 40, 5], ["Mystic", -4, 48, 6], ["Arcane", 4, 36, -7], ["Phantom", -20, 50, 7], ["Dreamy", -16, 74, -5],
];

function buildAmongUsColorPalette(count: number): { name: string; hex: string }[] {
  const base = [...AMONGUS_COLORS];
  for (let i = base.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [base[i], base[j]] = [base[j]!, base[i]!];
  }
  if (count <= base.length) return base.slice(0, count);

  const out: { name: string; hex: string }[] = [...base];
  const needed = count - base.length;
  const usedHex = new Set<string>(base.map((b) => b.hex.toLowerCase()));
  const totalCombos = SHADE_MODIFIERS.length * EXTRA_HUES.length;
  const start = Math.floor(Math.random() * totalCombos);
  // Coprime stride guarantees we visit unique (modifier, hue) pairs evenly without allocating all 10,000 when fewer are needed
  let stride = 7919;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  while (gcd(stride, totalCombos) !== 1) stride++;

  for (let k = 0; k < needed && k < totalCombos; k++) {
    const idx = (start + k * stride) % totalCombos;
    const mi = Math.floor(idx / EXTRA_HUES.length);
    const hi = idx % EXTRA_HUES.length;
    const [mod, satDelta, lightBase, hueDelta] = SHADE_MODIFIERS[mi]!;
    const [hueName, hueDeg, hueSat] = EXTRA_HUES[hi]!;
    let l = Math.max(16, Math.min(86, lightBase + ((hi % 3) - 1) * 2));
    let s = Math.max(32, Math.min(98, hueSat + satDelta));
    let h = hueDeg + hueDelta;
    let hex = fastHslToHex(h, s, l);
    let tries = 0;
    while (usedHex.has(hex) && tries < 24) {
      tries++;
      h += 1.9;
      l = l > 52 ? l - 2 : l + 2;
      if (tries % 6 === 0) s = s > 60 ? s - 4 : s + 4;
      hex = fastHslToHex(h, s, l);
    }
    usedHex.add(hex);
    out.push({ name: `${mod} ${hueName}`, hex });
  }

  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type AmongUsRoom = {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cx: number;
  cz: number;
  doors: { to: string; x: number; z: number }[];
};

export type AmongUsVent = {
  id: number;
  room: string;
  x: number;
  z: number;
  links: number[];
};

export type AmongUsCam = {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
};

export type AmongUsSabotageStation = {
  kind: AmongUsSabotageKind;
  slot: "a" | "b";
  room: string;
  x: number;
  z: number;
};

export type AmongUsDoorLock = {
  id: number;
  room: string;
  x: number;
  z: number;
  w: number;
  d: number;
  closedLeft: number;
  box: Box | null;
};

export type AmongUsActor = {
  id: number;
  isPlayer: boolean;
  colorName: string;
  colorHex: string;
  role: AmongUsRole;
  team: "crewmate" | "impostor" | "neutral";
  alive: boolean;
  pos: THREE.Vector3;
  yaw: number;
  moving: boolean;
  invisibleUntil: number;
  shieldUntil: number;
  disguisedAsId: number | null;
  disguiseUntil: number;
  ventId: number | null;
  ventStayLeft: number;
  ventCd: number;
  killCd: number;
  kills: number;
  abilityCd: number;
  visualPulseUntil: number;
  visualKind: "medbay" | "weapons" | null;
  tasksTotal: number;
  tasksDone: number;
  route: { x: number; z: number; room: string }[];
  pauseUntil: number;
  doingTaskAtSpot: boolean;
  lookSweepPhase: number;
  lookTargetYaw: number;
  stuckTimer: number;
  lastProgressPos: THREE.Vector3;
  lastRoom: string;
  lastRoomAt: number;
  cachedRoom?: AmongUsRoom;
  seenKill: { killerColor: string; room: string; at: number } | null;
  seenVent: { whoColor: string; room: string; at: number } | null;
  seenShapeshift: { whoColor: string; targetColor: string; room: string; at: number } | null;
  foundShiftEvidence: { room: string; at: number } | null;
  pendingReportBody: { id: number; wait: number } | null;
  recentSightings: { color: string; room: string; at: number }[];
  roomHistory: Map<string, number>;
};

export type AmongUsBody = {
  id: number;
  victimId: number;
  colorName: string;
  colorHex: string;
  killerId: number;
  killerColorName: string;
  wasDisguised?: boolean;
  room: string;
  x: number;
  z: number;
  diedAt: number;
  viperAcid: boolean;
  dissolveLeft: number;
  dissolved: boolean;
  noisemakerLeft: number;
  reported: boolean;
  visitors: string[];
};

export type AmongUsShiftEvidence = {
  id: number;
  room: string;
  x: number;
  z: number;
  expiresAt: number;
};

export type AmongUsFootprint = {
  x: number;
  z: number;
  yaw: number;
  colorHex: string;
  expiresAt: number;
};

export type AmongUsVisualFx = {
  kind: "shift" | "vanish" | "shield" | "acid";
  x: number;
  y: number;
  z: number;
  color: string;
  expiresAt: number;
};

type ArenaBlueprint = {
  arena: AmongUsMapId;
  halfW: number;
  halfD: number;
  boxes: Box[];
  rooms: AmongUsRoom[];
  taskSpots: { kind: AmongUsTaskHud["kind"]; label: string; room: string; x: number; z: number; visual?: boolean }[];
  vents: AmongUsVent[];
  cams: AmongUsCam[];
  sabStations: AmongUsSabotageStation[];
  doors: { room: string; x: number; z: number; w: number; d: number }[];
  adminSpot: { x: number; z: number; room: string };
  camsSpot: { x: number; z: number; room: string };
  emergencySpot: { x: number; z: number; room: string };
};

export const amongUsRuntime = {
  active: false,
  arena: "skeld" as AmongUsMapId,
  clock: 0,
  halfW: 150,
  halfD: 115,
  rooms: [] as AmongUsRoom[],
  roomMap: new Map<string, AmongUsRoom>(),
  allTaskSpots: [] as ArenaBlueprint["taskSpots"],
  actors: [] as AmongUsActor[],
  playerTasks: [] as AmongUsTaskHud[],
  vents: [] as AmongUsVent[],
  cams: [] as AmongUsCam[],
  sabStations: [] as AmongUsSabotageStation[],
  doors: [] as AmongUsDoorLock[],
  adminSpot: { x: 0, z: 0, room: "Admin" },
  camsSpot: { x: 0, z: 0, room: "Security" },
  emergencySpot: { x: 0, z: 0, room: "Cafeteria" },
  bodies: [] as AmongUsBody[],
  footprints: [] as AmongUsFootprint[],
  shiftEvidence: [] as AmongUsShiftEvidence[],
  vfx: [] as AmongUsVisualFx[],
  lastNoisemakerAlertAt: -10,
  sabotage: null as null | { kind: AmongUsSabotageKind; timer: number; maxTimer: number; fixA: boolean; fixB: boolean; label: string },
  sabotageCd: 15,
  doorCd: 8,
  meetingsLeft: 1,
  meetingsUsed: 0,
  meetingCd: 15,
  killGraceLeft: 20,
  roleBannerLeft: 4.8,
  trackedBotId: null as number | null,
  trackedUntil: -1,
  meeting: null as null | {
    reason: "body" | "emergency";
    callerId: number;
    callerName: string;
    callerColorHex: string;
    bodyColorName?: string;
    bodyColorHex?: string;
    bodyRoom?: string;
    timer: number;
    discussionLeft: number;
    phase: "voting" | "results";
    resultsTimer: number;
    chat: AmongUsChatMsg[];
    pendingChat: { wait: number; sender: string; colorHex: string; text: string }[];
    votes: Map<number, number>;
    ejectText: string | null;
    ejectedId: number | null;
    botVoteCds: Map<number, number>;
    suspectWeights: Map<number, number>;
  },
  popup: null as AmongUsPopup,
  winner: null as null | { winner: "crewmate" | "impostor" | "jester"; title: string; subtitle: string },
  hudAccum: 0,
  footprintAccum: 0,
  pendingPlayerSync: false,
  nextId: 1,
};

function turnAngleToward(cur: number, target: number, maxStep: number): number {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + THREE.MathUtils.clamp(diff, -maxStep, maxStep);
}

function addRoomPerimeter(
  boxes: Box[],
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  openings: { side: "n" | "s" | "w" | "e"; center: number; width: number }[],
  wallColor: string,
  h = 5.4,
  t = 1.1,
) {
  const pushSpan = (fixed: number, a: number, b: number, horiz: boolean) => {
    const cuts = openings
      .filter((o) =>
        horiz
          ? (o.side === "n" && Math.abs(fixed - z0) < 0.25) || (o.side === "s" && Math.abs(fixed - z1) < 0.25)
          : (o.side === "w" && Math.abs(fixed - x0) < 0.25) || (o.side === "e" && Math.abs(fixed - x1) < 0.25),
      )
      .map((o) => ({ s: o.center - o.width / 2, e: o.center + o.width / 2 }))
      .sort((u, v) => u.s - v.s);
    let cur = a;
    for (const c of cuts) {
      if (c.s - cur > 0.6) {
        const len = c.s - cur;
        const mid = (cur + c.s) / 2;
        boxes.push(
          horiz
            ? { x: mid, z: fixed, w: len, d: t, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" }
            : { x: fixed, z: mid, w: t, d: len, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" },
        );
      }
      cur = Math.max(cur, c.e);
    }
    if (b - cur > 0.6) {
      const len = b - cur;
      const mid = (cur + b) / 2;
      boxes.push(
        horiz
          ? { x: mid, z: fixed, w: len, d: t, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" }
          : { x: fixed, z: mid, w: t, d: len, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" },
      );
    }
  };
  pushSpan(z0, x0, x1, true);
  pushSpan(z1, x0, x1, true);
  pushSpan(x0, z0, z1, false);
  pushSpan(x1, z0, z1, false);
}

/**
 * Iconic Classic Among Us "The Skeld" layout:
 * - Cafeteria at top-center, Medbay South-West, Upper Engine & Lower Engine at left wings
 * - Reactor at far-west tip, Security facing Reactor vertical corridor
 * - Electrical dead-end off lower-left hallway
 * - Storage at bottom-center, Admin branching off the Cafeteria-Storage spine
 * - Weapons top-right, O2 inner top-right branch, Navigation at far-east nose
 * - Shields & Communications dead-end at bottom-right
 */
function buildSkeldArena(): ArenaBlueprint {
  const S = 2.2;
  const boxes: Box[] = [];
  const wallColors: Record<string, string> = {
    cafeteria: "#5b82b8",
    medbay: "#38a89d",
    electrical: "#b58d22",
    reactor: "#4e4cb8",
    upper_engine: "#c26d38",
    lower_engine: "#c26d38",
    security: "#567396",
    storage: "#a86432",
    admin: "#2585b8",
    weapons: "#2f8f5b",
    o2: "#249c74",
    navigation: "#4666c4",
    shields: "#3a82c9",
    comms: "#8b52b8",
  };
  const hallWallColor = "#6b7f99";

  const rooms: AmongUsRoom[] = [
    {
      id: "cafeteria", name: "Cafeteria", x0: -16, x1: 16, z0: -28, z1: 2, cx: 0, cz: -13,
      doors: [
        { to: "upper_hall", x: -16, z: -13 },
        { to: "weapons", x: 16, z: -15 },
        { to: "caf_storage_hall", x: 0, z: 2 },
      ],
    },
    {
      id: "upper_hall", name: "West Upper Hall", x0: -36, x1: -16, z0: -18, z1: -6, cx: -26, cz: -12,
      doors: [
        { to: "cafeteria", x: -16, z: -13 },
        { to: "medbay", x: -26, z: -6 },
        { to: "upper_engine", x: -36, z: -12 },
      ],
    },
    {
      id: "medbay", name: "Medbay", x0: -34, x1: -18, z0: -6, z1: 14, cx: -26, cz: 4,
      doors: [{ to: "upper_hall", x: -26, z: -6 }],
    },
    {
      id: "upper_engine", name: "Upper Engine", x0: -56, x1: -36, z0: -26, z1: -2, cx: -46, cz: -14,
      doors: [
        { to: "upper_hall", x: -36, z: -12 },
        { to: "reactor_hall", x: -42, z: -2 },
      ],
    },
    {
      id: "reactor_hall", name: "Reactor Corridor", x0: -46, x1: -36, z0: -2, z1: 22, cx: -41, cz: 10,
      doors: [
        { to: "upper_engine", x: -42, z: -2 },
        { to: "lower_engine", x: -42, z: 22 },
        { to: "reactor", x: -46, z: 10 },
        { to: "security", x: -36, z: 10 },
      ],
    },
    {
      id: "reactor", name: "Reactor", x0: -66, x1: -46, z0: -4, z1: 24, cx: -56, cz: 10,
      doors: [{ to: "reactor_hall", x: -46, z: 10 }],
    },
    {
      id: "security", name: "Security", x0: -36, x1: -24, z0: 3, z1: 17, cx: -30, cz: 10,
      doors: [{ to: "reactor_hall", x: -36, z: 10 }],
    },
    {
      id: "lower_engine", name: "Lower Engine", x0: -56, x1: -36, z0: 22, z1: 46, cx: -46, cz: 34,
      doors: [
        { to: "reactor_hall", x: -42, z: 22 },
        { to: "lower_hall", x: -36, z: 34 },
      ],
    },
    {
      id: "lower_hall", name: "Lower Left Hall", x0: -36, x1: -14, z0: 28, z1: 40, cx: -25, cz: 34,
      doors: [
        { to: "lower_engine", x: -36, z: 34 },
        { to: "electrical", x: -25, z: 28 },
        { to: "storage", x: -14, z: 34 },
      ],
    },
    {
      id: "electrical", name: "Electrical", x0: -33, x1: -17, z0: 14, z1: 28, cx: -25, cz: 21,
      doors: [{ to: "lower_hall", x: -25, z: 28 }],
    },
    {
      id: "caf_storage_hall", name: "Central Hall", x0: -5, x1: 5, z0: 2, z1: 20, cx: 0, cz: 11,
      doors: [
        { to: "cafeteria", x: 0, z: 2 },
        { to: "storage", x: 0, z: 20 },
        { to: "admin", x: 5, z: 11 },
      ],
    },
    {
      id: "admin", name: "Admin", x0: 5, x1: 26, z0: 3, z1: 20, cx: 15.5, cz: 11.5,
      doors: [{ to: "caf_storage_hall", x: 5, z: 11 }],
    },
    {
      id: "storage", name: "Storage", x0: -14, x1: 14, z0: 20, z1: 44, cx: 0, cz: 32,
      doors: [
        { to: "caf_storage_hall", x: 0, z: 20 },
        { to: "lower_hall", x: -14, z: 34 },
        { to: "shields_hall", x: 14, z: 34 },
      ],
    },
    {
      id: "weapons", name: "Weapons", x0: 16, x1: 42, z0: -26, z1: -5, cx: 29, cz: -15.5,
      doors: [
        { to: "cafeteria", x: 16, z: -15 },
        { to: "east_hall", x: 35, z: -5 },
      ],
    },
    {
      id: "east_hall", name: "East Nav Corridor", x0: 30, x1: 46, z0: -5, z1: 28, cx: 38, cz: 11.5,
      doors: [
        { to: "weapons", x: 35, z: -5 },
        { to: "o2", x: 30, z: 6 },
        { to: "navigation", x: 46, z: 11 },
        { to: "shields", x: 38, z: 28 },
      ],
    },
    {
      id: "o2", name: "O2", x0: 16, x1: 30, z0: -2, z1: 14, cx: 23, cz: 6,
      doors: [{ to: "east_hall", x: 30, z: 6 }],
    },
    {
      id: "navigation", name: "Navigation", x0: 46, x1: 68, z0: -2, z1: 24, cx: 57, cz: 11,
      doors: [{ to: "east_hall", x: 46, z: 11 }],
    },
    {
      id: "shields", name: "Shields", x0: 28, x1: 46, z0: 28, z1: 44, cx: 37, cz: 36,
      doors: [
        { to: "east_hall", x: 38, z: 28 },
        { to: "shields_hall", x: 28, z: 36 },
      ],
    },
    {
      id: "shields_hall", name: "Comms Corridor", x0: 14, x1: 28, z0: 30, z1: 42, cx: 21, cz: 36,
      doors: [
        { to: "shields", x: 28, z: 36 },
        { to: "storage", x: 14, z: 34 },
        { to: "comms", x: 21, z: 42 },
      ],
    },
    {
      id: "comms", name: "Communications", x0: 12, x1: 30, z0: 42, z1: 54, cx: 21, cz: 48,
      doors: [{ to: "shields_hall", x: 21, z: 42 }],
    },
  ];

  for (const r of rooms) {
    const ops: { side: "n" | "s" | "w" | "e"; center: number; width: number }[] = [];
    for (const d of r.doors) {
      if (Math.abs(d.z - r.z0) < 0.25) ops.push({ side: "n", center: d.x * S, width: 10.5 });
      else if (Math.abs(d.z - r.z1) < 0.25) ops.push({ side: "s", center: d.x * S, width: 10.5 });
      else if (Math.abs(d.x - r.x0) < 0.25) ops.push({ side: "w", center: d.z * S, width: 10.5 });
      else if (Math.abs(d.x - r.x1) < 0.25) ops.push({ side: "e", center: d.z * S, width: 10.5 });
    }
    const roomWall = wallColors[r.id] ?? hallWallColor;
    addRoomPerimeter(boxes, r.x0 * S, r.x1 * S, r.z0 * S, r.z1 * S, ops, roomWall, 6.2, 1.2);
  }

  // Cafeteria Emergency Table pedestal (classic royal blue) + colorful Storage cargo crates
  boxes.push({ x: 0, z: -13 * S, w: 3.8, d: 3.8, h: 1.25, y0: 0, kind: "wall", color: "#2563eb", g: 0, mat: "metal" });
  boxes.push({ x: -8 * S, z: 37 * S, w: 5.5, d: 5.5, h: 2.8, y0: 0, kind: "wall", color: "#dc2626", g: 0, mat: "wood" });
  boxes.push({ x: 8 * S, z: 26 * S, w: 5.0, d: 5.0, h: 2.6, y0: 0, kind: "wall", color: "#16a34a", g: 0, mat: "wood" });

  const scaledRooms = rooms.map((r) => ({
    ...r,
    x0: r.x0 * S,
    x1: r.x1 * S,
    z0: r.z0 * S,
    z1: r.z1 * S,
    cx: r.cx * S,
    cz: r.cz * S,
    doors: r.doors.map((d) => ({ to: d.to, x: d.x * S, z: d.z * S })),
  }));

  const taskSpots: ArenaBlueprint["taskSpots"] = [
    { kind: "upload", label: "Upload Cafeteria Data", room: "Cafeteria", x: 11 * S, z: -24 * S },
    { kind: "filter", label: "Empty Cafeteria Chute", room: "Cafeteria", x: 12 * S, z: -4 * S },
    { kind: "asteroids", label: "Clear Asteroids", room: "Weapons", x: 34 * S, z: -20 * S, visual: true },
    { kind: "filter", label: "Clean O2 Filter", room: "O2", x: 22 * S, z: 3 * S },
    { kind: "upload", label: "Chart Course", room: "Navigation", x: 63 * S, z: 11 * S },
    { kind: "shields", label: "Prime Shields", room: "Shields", x: 39 * S, z: 39 * S, visual: true },
    { kind: "wires", label: "Download Comms Data", room: "Communications", x: 21 * S, z: 50 * S },
    { kind: "upload", label: "Swipe Admin Card", room: "Admin", x: 20 * S, z: 14 * S },
    { kind: "wires", label: "Fix Admin Wiring", room: "Admin", x: 15 * S, z: 6 * S },
    { kind: "wires", label: "Fix Electrical Wiring", room: "Electrical", x: -25 * S, z: 18 * S },
    { kind: "reactor_seq", label: "Calibrate Distributor", room: "Electrical", x: -29 * S, z: 22 * S },
    { kind: "medbay", label: "Submit Medbay Scan", room: "Medbay", x: -26 * S, z: 8 * S, visual: true },
    { kind: "reactor_seq", label: "Start Reactor", room: "Reactor", x: -60 * S, z: 10 * S },
    { kind: "upload", label: "Align Upper Engine", room: "Upper Engine", x: -50 * S, z: -20 * S },
    { kind: "filter", label: "Fuel Lower Engine", room: "Lower Engine", x: -50 * S, z: 39 * S },
  ];

  const vents: AmongUsVent[] = [
    { id: 0, room: "Upper Engine", x: -49 * S, z: -6 * S, links: [1, 2] },
    { id: 1, room: "Reactor", x: -52 * S, z: 18 * S, links: [0, 2] },
    { id: 2, room: "Lower Engine", x: -49 * S, z: 26 * S, links: [0, 1] },
    { id: 3, room: "Medbay", x: -21 * S, z: 10 * S, links: [4, 5] },
    { id: 4, room: "Security", x: -28 * S, z: 6 * S, links: [3, 5] },
    { id: 5, room: "Electrical", x: -29 * S, z: 17 * S, links: [3, 4] },
    { id: 6, room: "Cafeteria", x: 11 * S, z: -6 * S, links: [7, 8] },
    { id: 7, room: "Admin", x: 18 * S, z: 7 * S, links: [6, 8] },
    { id: 8, room: "Navigation", x: 52 * S, z: 3 * S, links: [6, 7, 9, 10] },
    { id: 9, room: "Weapons", x: 24 * S, z: -21 * S, links: [8, 10] },
    { id: 10, room: "Shields", x: 32 * S, z: 40 * S, links: [8, 9] },
  ];

  const cams: AmongUsCam[] = [
    { id: 0, name: "West Upper Hall / Medbay", x: -26 * S, z: -12 * S, radius: 18 * S },
    { id: 1, name: "Reactor / Security Cross", x: -41 * S, z: 10 * S, radius: 18 * S },
    { id: 2, name: "Admin / Central Hall", x: 0 * S, z: 11 * S, radius: 18 * S },
    { id: 3, name: "East Navigation Airlock", x: 38 * S, z: 11 * S, radius: 18 * S },
  ];

  const sabStations: AmongUsSabotageStation[] = [
    { kind: "lights", slot: "a", room: "Electrical", x: -20 * S, z: 18 * S },
    { kind: "reactor", slot: "a", room: "Reactor", x: -60 * S, z: 2 * S },
    { kind: "reactor", slot: "b", room: "Reactor", x: -60 * S, z: 18 * S },
    { kind: "o2", slot: "a", room: "O2", x: 21 * S, z: 10 * S },
    { kind: "o2", slot: "b", room: "Admin", x: 11 * S, z: 16 * S },
    { kind: "comms", slot: "a", room: "Communications", x: 21 * S, z: 50 * S },
  ];

  const doors: ArenaBlueprint["doors"] = [
    { room: "Cafeteria West", x: -16 * S, z: -13 * S, w: 1.2, d: 10.5 },
    { room: "Cafeteria South", x: 0, z: 2 * S, w: 10.5, d: 1.2 },
    { room: "Cafeteria East", x: 16 * S, z: -15 * S, w: 1.2, d: 10.5 },
    { room: "Medbay", x: -26 * S, z: -6 * S, w: 10.5, d: 1.2 },
    { room: "Electrical", x: -25 * S, z: 28 * S, w: 10.5, d: 1.2 },
    { room: "Security", x: -36 * S, z: 10 * S, w: 1.2, d: 10.5 },
  ];

  return {
    arena: "skeld",
    halfW: 70 * S,
    halfD: 56 * S,
    boxes,
    rooms: scaledRooms,
    taskSpots,
    vents,
    cams,
    sabStations,
    doors,
    adminSpot: { x: 18 * S, z: 11 * S, room: "Admin" },
    camsSpot: { x: -28 * S, z: 13 * S, room: "Security" },
    emergencySpot: { x: 0, z: -13 * S, room: "Cafeteria" },
  };
}

function buildMiniBackroomsArena(): ArenaBlueprint {
  const S = 2.2;
  const boxes: Box[] = [];
  const wallColor = "#d9c273";

  const rooms: AmongUsRoom[] = [
    {
      id: "lobby", name: "Main Lobby", x0: -16, x1: 16, z0: -16, z1: 16, cx: 0, cz: 0,
      doors: [
        { to: "north_gen", x: 0, z: -16 },
        { to: "south_archive", x: 0, z: 16 },
        { to: "west_breakers", x: -16, z: 0 },
        { to: "east_bio", x: 16, z: 0 },
      ],
    },
    {
      id: "north_gen", name: "North Generator", x0: -16, x1: 16, z0: -48, z1: -16, cx: 0, cz: -32,
      doors: [
        { to: "lobby", x: 0, z: -16 },
        { to: "nw_obs", x: -16, z: -32 },
        { to: "ne_ducts", x: 16, z: -32 },
      ],
    },
    {
      id: "south_archive", name: "Archive Room", x0: -16, x1: 16, z0: 16, z1: 48, cx: 0, cz: 32,
      doors: [
        { to: "lobby", x: 0, z: 16 },
        { to: "sw_maze", x: -16, z: 32 },
        { to: "se_armory", x: 16, z: 32 },
      ],
    },
    {
      id: "west_breakers", name: "Breaker Vault", x0: -48, x1: -16, z0: -16, z1: 16, cx: -32, cz: 0,
      doors: [
        { to: "lobby", x: -16, z: 0 },
        { to: "nw_obs", x: -32, z: -16 },
        { to: "sw_maze", x: -32, z: 16 },
      ],
    },
    {
      id: "east_bio", name: "Bio-Alcove", x0: 16, x1: 48, z0: -16, z1: 16, cx: 32, cz: 0,
      doors: [
        { to: "lobby", x: 16, z: 0 },
        { to: "ne_ducts", x: 32, z: -16 },
        { to: "se_armory", x: 32, z: 16 },
      ],
    },
    {
      id: "nw_obs", name: "Observation", x0: -48, x1: -16, z0: -48, z1: -16, cx: -32, cz: -32,
      doors: [
        { to: "north_gen", x: -16, z: -32 },
        { to: "west_breakers", x: -32, z: -16 },
      ],
    },
    {
      id: "ne_ducts", name: "Ventilation Ducts", x0: 16, x1: 48, z0: -48, z1: -16, cx: 32, cz: -32,
      doors: [
        { to: "north_gen", x: 16, z: -32 },
        { to: "east_bio", x: 32, z: -16 },
      ],
    },
    {
      id: "sw_maze", name: "Yellow Maze", x0: -48, x1: -16, z0: 16, z1: 48, cx: -32, cz: 32,
      doors: [
        { to: "west_breakers", x: -32, z: 16 },
        { to: "south_archive", x: -16, z: 32 },
      ],
    },
    {
      id: "se_armory", name: "Backrooms Armory", x0: 16, x1: 48, z0: 16, z1: 48, cx: 32, cz: 32,
      doors: [
        { to: "east_bio", x: 32, z: 16 },
        { to: "south_archive", x: 16, z: 32 },
      ],
    },
  ];

  for (const r of rooms) {
    const ops: { side: "n" | "s" | "w" | "e"; center: number; width: number }[] = [];
    for (const d of r.doors) {
      if (Math.abs(d.z - r.z0) < 0.25) ops.push({ side: "n", center: d.x * S, width: 11.0 });
      else if (Math.abs(d.z - r.z1) < 0.25) ops.push({ side: "s", center: d.x * S, width: 11.0 });
      else if (Math.abs(d.x - r.x0) < 0.25) ops.push({ side: "w", center: d.z * S, width: 11.0 });
      else if (Math.abs(d.x - r.x1) < 0.25) ops.push({ side: "e", center: d.z * S, width: 11.0 });
    }
    addRoomPerimeter(boxes, r.x0 * S, r.x1 * S, r.z0 * S, r.z1 * S, ops, wallColor, 6.2, 1.2);
  }

  boxes.push({ x: 0, z: 0, w: 3.8, d: 3.8, h: 1.25, y0: 0, kind: "wall", color: "#854d0e", g: 0, mat: "wood" });
  boxes.push({ x: -38 * S, z: 24 * S, w: 9, d: 1.5, h: 5.5, y0: 0, kind: "wall", color: wallColor, g: 0 });
  boxes.push({ x: 38 * S, z: -24 * S, w: 1.5, d: 9, h: 5.5, y0: 0, kind: "wall", color: wallColor, g: 0 });
  boxes.push({ x: 38 * S, z: 38 * S, w: 7, d: 7, h: 5.5, y0: 0, kind: "wall", color: wallColor, g: 0 });

  const scaledRooms = rooms.map((r) => ({
    ...r,
    x0: r.x0 * S,
    x1: r.x1 * S,
    z0: r.z0 * S,
    z1: r.z1 * S,
    cx: r.cx * S,
    cz: r.cz * S,
    doors: r.doors.map((d) => ({ to: d.to, x: d.x * S, z: d.z * S })),
  }));

  const taskSpots: ArenaBlueprint["taskSpots"] = [
    { kind: "wires", label: "Fix Breaker Wiring", room: "Breaker Vault", x: -42 * S, z: -8 * S },
    { kind: "reactor_seq", label: "Stabilize Generator", room: "North Generator", x: 0, z: -42 * S },
    { kind: "medbay", label: "Bio-Alcove Scan", room: "Bio-Alcove", x: 42 * S, z: 0, visual: true },
    { kind: "upload", label: "Upload Archive Logs", room: "Archive Room", x: 9 * S, z: 42 * S },
    { kind: "filter", label: "Clean Duct Filters", room: "Ventilation Ducts", x: 42 * S, z: -42 * S },
    { kind: "asteroids", label: "Laser Turret Test", room: "Backrooms Armory", x: 43 * S, z: 22 * S, visual: true },
    { kind: "shields", label: "Prime Containment", room: "Yellow Maze", x: -42 * S, z: 42 * S, visual: true },
    { kind: "wires", label: "Reconnect Observation", room: "Observation", x: -42 * S, z: -42 * S },
    { kind: "upload", label: "Sync Lobby Terminal", room: "Main Lobby", x: 11 * S, z: -11 * S },
  ];

  const vents: AmongUsVent[] = [
    { id: 0, room: "Observation", x: -24 * S, z: -42 * S, links: [1, 2] },
    { id: 1, room: "Breaker Vault", x: -42 * S, z: 9 * S, links: [0, 2] },
    { id: 2, room: "Yellow Maze", x: -24 * S, z: 42 * S, links: [0, 1, 3] },
    { id: 3, room: "Archive Room", x: -10 * S, z: 42 * S, links: [2, 4] },
    { id: 4, room: "Backrooms Armory", x: 24 * S, z: 42 * S, links: [3, 5] },
    { id: 5, room: "Bio-Alcove", x: 42 * S, z: -9 * S, links: [4, 6] },
    { id: 6, room: "Ventilation Ducts", x: 24 * S, z: -42 * S, links: [5, 0] },
  ];

  const cams: AmongUsCam[] = [
    { id: 0, name: "Main Lobby Hall", x: 0, z: 8 * S, radius: 18 * S },
    { id: 1, name: "North Generator", x: 0, z: -26 * S, radius: 18 * S },
    { id: 2, name: "West Breaker Cross", x: -28 * S, z: 0, radius: 18 * S },
    { id: 3, name: "East Bio Corridor", x: 28 * S, z: 0, radius: 18 * S },
  ];

  const sabStations: AmongUsSabotageStation[] = [
    { kind: "lights", slot: "a", room: "Breaker Vault", x: -43 * S, z: 0 },
    { kind: "reactor", slot: "a", room: "North Generator", x: -10 * S, z: -43 * S },
    { kind: "reactor", slot: "b", room: "North Generator", x: 10 * S, z: -43 * S },
    { kind: "o2", slot: "a", room: "Ventilation Ducts", x: 42 * S, z: -22 * S },
    { kind: "o2", slot: "b", room: "Archive Room", x: -10 * S, z: 34 * S },
    { kind: "comms", slot: "a", room: "Archive Room", x: 10 * S, z: 36 * S },
  ];

  const doors: ArenaBlueprint["doors"] = [
    { room: "Lobby North", x: 0, z: -16 * S, w: 11.0, d: 1.2 },
    { room: "Lobby South", x: 0, z: 16 * S, w: 11.0, d: 1.2 },
    { room: "Lobby West", x: -16 * S, z: 0, w: 1.2, d: 11.0 },
    { room: "Lobby East", x: 16 * S, z: 0, w: 1.2, d: 11.0 },
  ];

  return {
    arena: "mini_backrooms",
    halfW: 50 * S,
    halfD: 50 * S,
    boxes,
    rooms: scaledRooms,
    taskSpots,
    vents,
    cams,
    sabStations,
    doors,
    adminSpot: { x: 0, z: 22 * S, room: "Archive Room" },
    camsSpot: { x: -26 * S, z: -24 * S, room: "Observation" },
    emergencySpot: { x: 0, z: 0, room: "Main Lobby" },
  };
}

export function getAmongUsRoomAt(x: number, z: number): AmongUsRoom {
  for (const r of amongUsRuntime.rooms) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  }
  let best = amongUsRuntime.rooms[0]!;
  let bestD = Infinity;
  for (const r of amongUsRuntime.rooms) {
    const d = Math.hypot(x - r.cx, z - r.cz);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function buildWaypointRoute(fromX: number, fromZ: number, fromRoomId: string, toRoomId: string, tx: number, tz: number): { x: number; z: number; room: string }[] {
  const from = amongUsRuntime.roomMap.get(fromRoomId);
  const to = amongUsRuntime.roomMap.get(toRoomId);
  if (!from || !to) return [{ x: tx, z: tz, room: toRoomId }];
  const steps: { x: number; z: number; room: string }[] = [];
  const es = amongUsRuntime.emergencySpot;

  const pushAvoidTable = (list: { x: number; z: number; room: string }[], ax: number, az: number, bx: number, bz: number, roomName: string) => {
    const dxA = ax - es.x;
    const dzA = az - es.z;
    const dxB = bx - es.x;
    const dzB = bz - es.z;
    // Route safely around the central Emergency Table pedestal if crossing through Cafeteria/Lobby center
    if ((dxA * dxB < 0 || dzA * dzB < 0) && Math.hypot(dxA, dzA) < 22) {
      const spreadX = 6.8 + Math.random() * 3.4;
      const spreadZ = 6.8 + Math.random() * 3.4;
      const sxSign = Math.abs(ax - es.x) >= Math.abs(bx - es.x) ? (bx >= es.x ? 1 : -1) : (ax >= es.x ? 1 : -1);
      const szSign = Math.abs(az - es.z) >= Math.abs(bz - es.z) ? (bz >= es.z ? 1 : -1) : (az >= es.z ? 1 : -1);
      let wx = es.x + sxSign * spreadX;
      let wz = es.z + szSign * spreadZ;
      if (collides(wx, wz, 1.0, 0)) {
        wx = es.x + sxSign * 7.5;
        wz = es.z + szSign * 7.5;
      }
      list.push({ x: wx, z: wz, room: roomName });
    }
  };

  if (from.id === to.id) {
    if (from.id === "cafeteria" || from.id === "lobby") {
      pushAvoidTable(steps, fromX, fromZ, tx, tz, from.name);
    }
    steps.push({ x: tx, z: tz, room: to.name });
    return steps;
  }

  const queue: string[] = [from.id];
  const parent = new Map<string, { prev: string; doorX: number; doorZ: number } | null>([[from.id, null]]);
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (curId === to.id) break;
    const cur = amongUsRuntime.roomMap.get(curId);
    if (!cur) continue;
    for (const d of cur.doors) {
      if (!parent.has(d.to)) {
        parent.set(d.to, { prev: curId, doorX: d.x, doorZ: d.z });
        queue.push(d.to);
      }
    }
  }

  // Reconstruct room-by-room path with straight perpendicular door entry -> door exit corridors so bots never clip walls!
  const edges: { fromRoom: AmongUsRoom; toRoom: AmongUsRoom; doorX: number; doorZ: number }[] = [];
  let cur: string | undefined = to.id;
  while (cur && cur !== from.id) {
    const link = parent.get(cur);
    if (!link) break;
    const prevObj = amongUsRuntime.roomMap.get(link.prev);
    const toObj = amongUsRuntime.roomMap.get(cur);
    if (prevObj && toObj) edges.push({ fromRoom: prevObj, toRoom: toObj, doorX: link.doorX, doorZ: link.doorZ });
    cur = link.prev;
  }
  edges.reverse();

  let prevX = fromX;
  let prevZ = fromZ;
  for (let ei = 0; ei < edges.length; ei++) {
    const ed = edges[ei]!;
    const horizontalWall = Math.abs(ed.doorZ - ed.fromRoom.z0) < 1.5 || Math.abs(ed.doorZ - ed.fromRoom.z1) < 1.5;
    // Spread bots across the full 10.5m doorway opening while staying perpendicular to avoid frame clips
    const doorLane = (Math.random() * 2 - 1) * 3.4;
    let entryX = ed.doorX;
    let entryZ = ed.doorZ;
    let exitX = ed.doorX;
    let exitZ = ed.doorZ;

    if (horizontalWall) {
      const dzSign = ed.toRoom.cz >= ed.fromRoom.cz ? 1 : -1;
      const minX = Math.max(ed.fromRoom.x0, ed.toRoom.x0) + 3.2;
      const maxX = Math.min(ed.fromRoom.x1, ed.toRoom.x1) - 3.2;
      const passX = minX <= maxX ? Math.min(Math.max(ed.doorX + doorLane, minX), maxX) : ed.doorX;
      entryX = passX;
      exitX = passX;
      entryZ = ed.doorZ - dzSign * 3.4;
      exitZ = ed.doorZ + dzSign * 3.4;
    } else {
      const dxSign = ed.toRoom.cx >= ed.fromRoom.cx ? 1 : -1;
      const minZ = Math.max(ed.fromRoom.z0, ed.toRoom.z0) + 3.2;
      const maxZ = Math.min(ed.fromRoom.z1, ed.toRoom.z1) - 3.2;
      const passZ = minZ <= maxZ ? Math.min(Math.max(ed.doorZ + doorLane, minZ), maxZ) : ed.doorZ;
      entryZ = passZ;
      exitZ = passZ;
      entryX = ed.doorX - dxSign * 3.4;
      exitX = ed.doorX + dxSign * 3.4;
    }

    if (ed.fromRoom.id === "cafeteria" || ed.fromRoom.id === "lobby") {
      pushAvoidTable(steps, prevX, prevZ, entryX, entryZ, ed.fromRoom.name);
    }
    steps.push({ x: entryX, z: entryZ, room: ed.fromRoom.name });
    steps.push({ x: exitX, z: exitZ, room: ed.toRoom.name });

    if (ei < edges.length - 1) {
      const nextEdge = edges[ei + 1]!;
      if (ed.toRoom.id === "cafeteria" || ed.toRoom.id === "lobby") {
        pushAvoidTable(steps, exitX, exitZ, nextEdge.doorX, nextEdge.doorZ, ed.toRoom.name);
        prevX = ed.toRoom.cx;
        prevZ = ed.toRoom.cz;
      } else {
        const spanX = Math.max(0, Math.min(8.5, (ed.toRoom.x1 - ed.toRoom.x0 - 9.0) * 0.42));
        const spanZ = Math.max(0, Math.min(8.5, (ed.toRoom.z1 - ed.toRoom.z0 - 9.0) * 0.42));
        let midX = ed.toRoom.cx + (Math.random() * 2 - 1) * spanX;
        let midZ = ed.toRoom.cz + (Math.random() * 2 - 1) * spanZ;
        if (collides(midX, midZ, 1.0, 0)) {
          midX = ed.toRoom.cx;
          midZ = ed.toRoom.cz;
        }
        steps.push({ x: midX, z: midZ, room: ed.toRoom.name });
        prevX = midX;
        prevZ = midZ;
      }
    } else {
      prevX = exitX;
      prevZ = exitZ;
    }
  }

  if (to.id === "cafeteria" || to.id === "lobby") {
    pushAvoidTable(steps, prevX, prevZ, tx, tz, to.name);
  }
  steps.push({ x: tx, z: tz, room: to.name });
  return steps;
}

const CREW_SPECIALS: AmongUsRole[] = ["engineer", "scientist", "noisemaker", "tracker", "detective"];
const IMP_SPECIALS: AmongUsRole[] = ["shapeshifter", "phantom", "viper"];

export function dismissRoleBanner() {
  if (!amongUsRuntime.active) return;
  amongUsRuntime.roleBannerLeft = 0;
  syncAmongUsHud();
}

export function toggleAmongUsMapPopup() {
  if (!amongUsRuntime.active || amongUsRuntime.winner || amongUsRuntime.meeting) return;
  amongUsRuntime.popup = amongUsRuntime.popup?.type === "map" ? null : { type: "map" };
  if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
  syncAmongUsHud();
}

export function initAmongUsMatch(playerOutPos: THREE.Vector3) {
  const st = useGameStore.getState();
  const arena = st.amongUsMap;
  const bp = arena === "mini_backrooms" ? buildMiniBackroomsArena() : buildSkeldArena();
  setCustomWorldBoxes(bp.boxes);

  amongUsRuntime.active = true;
  amongUsRuntime.arena = bp.arena;
  amongUsRuntime.clock = 0;
  amongUsRuntime.halfW = bp.halfW;
  amongUsRuntime.halfD = bp.halfD;
  amongUsRuntime.rooms = bp.rooms;
  amongUsRuntime.roomMap = new Map(bp.rooms.map((r) => [r.id, r]));
  amongUsRuntime.allTaskSpots = bp.taskSpots.map((t) => ({ ...t }));
  amongUsRuntime.vents = bp.vents.map((v) => ({ ...v, links: [...v.links] }));
  amongUsRuntime.cams = bp.cams.map((c) => ({ ...c }));
  amongUsRuntime.sabStations = bp.sabStations.map((s) => ({ ...s }));
  amongUsRuntime.doors = bp.doors.map((d, id) => ({ ...d, id, closedLeft: 0, box: null }));
  amongUsRuntime.adminSpot = bp.adminSpot;
  amongUsRuntime.camsSpot = bp.camsSpot;
  amongUsRuntime.emergencySpot = bp.emergencySpot;
  amongUsRuntime.bodies = [];
  amongUsRuntime.footprints = [];
  amongUsRuntime.shiftEvidence = [];
  amongUsRuntime.pendingPlayerSync = true;
  amongUsRuntime.vfx = [];
  amongUsRuntime.lastNoisemakerAlertAt = -10;
  amongUsRuntime.sabotage = null;
  amongUsRuntime.sabotageCd = 18;
  amongUsRuntime.doorCd = 10;
  amongUsRuntime.meetingsUsed = 0;
  amongUsRuntime.meetingsLeft = st.amongUsNoReporting ? 2 : 1;
  amongUsRuntime.meetingCd = 15;
  amongUsRuntime.killGraceLeft = 20;
  amongUsRuntime.roleBannerLeft = 4.8;
  amongUsRuntime.trackedBotId = null;
  amongUsRuntime.trackedUntil = -1;
  amongUsRuntime.meeting = null;
  amongUsRuntime.popup = null;
  amongUsRuntime.winner = null;
  amongUsRuntime.hudAccum = 0;
  amongUsRuntime.footprintAccum = 0;

  const totalPlayers = Math.max(8, Math.min(10000, st.amongUsPlayers));
  const maxHealthyImps = Math.max(1, Math.floor((totalPlayers - 1) / 2));
  const impCount = Math.min(Math.max(1, st.amongUsImpostors), maxHealthyImps);
  const pickedColors = buildAmongUsColorPalette(totalPlayers);

  const roles = new Array<AmongUsRole>(totalPlayers).fill("crewmate");
  const pref = st.amongUsRolePref;
  const counts = st.amongUsRoleCounts;
  const isPrefImp = pref === "impostor" || pref === "shapeshifter" || pref === "phantom" || pref === "viper";
  const isPrefCrew = pref === "crewmate" || pref === "engineer" || pref === "scientist" || pref === "noisemaker" || pref === "tracker" || pref === "detective" || pref === "guardian_angel";
  const isPrefJester = pref === "jester";

  const playerStartsImp = isPrefImp || (pref === "random" && Math.random() < impCount / totalPlayers);
  const impIndices = new Set<number>();
  if (playerStartsImp) impIndices.add(0);
  const botIdxPool = Array.from({ length: totalPlayers - 1 }, (_, i) => i + 1);
  for (let i = botIdxPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [botIdxPool[i], botIdxPool[j]] = [botIdxPool[j]!, botIdxPool[i]!];
  }
  for (const r of botIdxPool) {
    if (impIndices.size >= impCount) break;
    impIndices.add(r);
  }

  // Assign Impostor specials strictly according to custom role counts (leftover Impostors = classic impostor)
  const impList = Array.from(impIndices);
  for (const idx of impList) roles[idx] = "impostor";
  const impSpecialPool: AmongUsRole[] = [];
  for (const sr of IMP_SPECIALS) {
    const need = Math.max(0, counts[sr] - (isPrefImp && pref === sr ? 1 : 0));
    for (let k = 0; k < need && impSpecialPool.length < impCount; k++) impSpecialPool.push(sr);
  }
  for (let i = impSpecialPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [impSpecialPool[i], impSpecialPool[j]] = [impSpecialPool[j]!, impSpecialPool[i]!];
  }
  if (playerStartsImp && isPrefImp && pref !== "impostor") {
    roles[0] = pref;
  }
  const botImpSlots = impList.filter((idx) => !(idx === 0 && isPrefImp && pref !== "impostor")).sort(() => Math.random() - 0.5);
  botImpSlots.forEach((idx, k) => {
    if (k < impSpecialPool.length) roles[idx] = impSpecialPool[k]!;
  });

  // Assign Jesters according to custom count (leaving at least impCount + 1 Crewmates so match doesn't insta-end)
  const nonImpPool = Array.from({ length: totalPlayers }, (_, i) => i).filter((i) => !impIndices.has(i));
  const maxSafeJesters = Math.max(0, nonImpPool.length - (impCount + 1));
  const wantedJesters = Math.min(maxSafeJesters, Math.max(isPrefJester ? 1 : 0, counts.jester));
  const jesterAssigned = new Set<number>();
  if (isPrefJester && maxSafeJesters > 0) {
    roles[0] = "jester";
    jesterAssigned.add(0);
  }
  const jesterCands = nonImpPool.filter((idx) => idx !== 0 || (!isPrefCrew && pref === "random")).sort(() => Math.random() - 0.5);
  for (const idx of jesterCands) {
    if (jesterAssigned.size >= wantedJesters) break;
    if (!jesterAssigned.has(idx)) {
      roles[idx] = "jester";
      jesterAssigned.add(idx);
    }
  }

  // Assign Crewmate special roles strictly according to custom role counts (leftovers stay classic crewmate)
  const crewIndices = nonImpPool.filter((i) => !jesterAssigned.has(i));
  if (isPrefCrew && !jesterAssigned.has(0) && !impIndices.has(0)) {
    roles[0] = pref === "guardian_angel" ? "crewmate" : pref;
  }
  const crewSpecialPool: AmongUsRole[] = [];
  for (const cr of CREW_SPECIALS) {
    const need = Math.max(0, counts[cr] - (isPrefCrew && pref === cr ? 1 : 0));
    for (let k = 0; k < need && crewSpecialPool.length < crewIndices.length; k++) crewSpecialPool.push(cr);
  }
  for (let i = crewSpecialPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [crewSpecialPool[i], crewSpecialPool[j]] = [crewSpecialPool[j]!, crewSpecialPool[i]!];
  }
  const botCrewSlots = crewIndices.filter((idx) => !(idx === 0 && isPrefCrew)).sort(() => Math.random() - 0.5);
  botCrewSlots.forEach((idx, k) => {
    if (k < crewSpecialPool.length) roles[idx] = crewSpecialPool[k]!;
  });

  const ringCount = Math.max(1, Math.min(22, Math.ceil(totalPlayers / 45)));
  amongUsRuntime.actors = pickedColors.map((col, idx) => {
    const ringIdx = idx % ringCount;
    const perRing = Math.ceil(pickedColors.length / ringCount);
    const posInRing = Math.floor(idx / ringCount);
    const ang = (posInRing / Math.max(1, perRing)) * Math.PI * 2 + ringIdx * 0.35;
    const rSpawn = ringCount === 1 ? 8.2 : 4.2 + ringIdx * 1.15;
    const sx = bp.emergencySpot.x + Math.cos(ang) * rSpawn;
    const sz = bp.emergencySpot.z + Math.sin(ang) * rSpawn;
    const role = roles[idx]!;
    const team: AmongUsActor["team"] =
      role === "jester" ? "neutral" : role === "impostor" || role === "shapeshifter" || role === "phantom" || role === "viper" ? "impostor" : "crewmate";
    return {
      id: idx,
      isPlayer: idx === 0,
      colorName: idx === 0 ? `${col.name} (YOU)` : col.name,
      colorHex: col.hex,
      role,
      team,
      alive: true,
      pos: new THREE.Vector3(sx, 0, sz),
      yaw: ang + Math.PI,
      moving: false,
      invisibleUntil: -1,
      shieldUntil: -1,
      disguisedAsId: null,
      disguiseUntil: -1,
      ventId: null,
      ventStayLeft: 0,
      ventCd: 0,
      killCd: st.amongUsKillCd * 0.75,
      kills: 0,
      abilityCd: 6,
      visualPulseUntil: -1,
      visualKind: null,
      tasksTotal: team === "crewmate" ? 7 : 0,
      tasksDone: 0,
      route: [],
      pauseUntil: st.amongUsHighEfficiencyMode && totalPlayers > 400 ? 0.4 + Math.random() * 6.0 : 0.6 + Math.random() * 1.6,
      doingTaskAtSpot: false,
      lookSweepPhase: Math.random() * Math.PI * 2,
      lookTargetYaw: ang + Math.PI,
      stuckTimer: st.amongUsHighEfficiencyMode ? (idx % 20) * 0.03 : 0,
      lastProgressPos: new THREE.Vector3(sx, 0, sz),
      lastRoom: bp.emergencySpot.room,
      lastRoomAt: 0,
      cachedRoom: amongUsRuntime.roomMap.get(bp.arena === "mini_backrooms" ? "lobby" : "cafeteria"),
      seenKill: null,
      seenVent: null,
      seenShapeshift: null,
      foundShiftEvidence: null,
      pendingReportBody: null,
      recentSightings: [],
      roomHistory: new Map([[bp.emergencySpot.room, 0]]),
    };
  });

  const shuffledSpots = [...bp.taskSpots].sort(() => Math.random() - 0.5).slice(0, 6);
  amongUsRuntime.playerTasks = shuffledSpots.map((t, i) => ({
    id: i,
    kind: t.kind,
    label: t.label,
    room: t.room,
    x: t.x,
    z: t.z,
    done: false,
    visual: t.visual,
  }));

  const pActor = amongUsRuntime.actors[0]!;
  amongUsRuntime.pendingPlayerSync = true;
  playerOutPos.copy(pActor.pos);
  if (typeof document !== "undefined") document.exitPointerLock?.();
  syncAmongUsHud();
}

export function getDisplayAppearance(actor: AmongUsActor): { name: string; colorName: string; colorHex: string } {
  if (actor.disguisedAsId !== null && amongUsRuntime.clock < actor.disguiseUntil) {
    const target = amongUsRuntime.actors[actor.disguisedAsId];
    if (target) {
      return { name: target.colorName, colorName: target.colorName.replace(" (YOU)", ""), colorHex: target.colorHex };
    }
  }
  return { name: actor.colorName, colorName: actor.colorName.replace(" (YOU)", ""), colorHex: actor.colorHex };
}

function getEffectiveSightDist(actor: AmongUsActor): number {
  if (amongUsRuntime.sabotage?.kind === "lights" && actor.team !== "impostor") return 12;
  return 34;
}

const TMP_EYE = new THREE.Vector3();
const TMP_TGT = new THREE.Vector3();
const TMP_DIR = new THREE.Vector3();

function recordShapeshiftEvent(shifter: AmongUsActor, disguisedColorName: string, reverting: boolean) {
  const realColor = shifter.colorName.replace(" (YOU)", "");
  const room = getAmongUsRoomAt(shifter.pos.x, shifter.pos.z);
  const eff = useGameStore.getState().amongUsEfficiencyMode || useGameStore.getState().amongUsHighEfficiencyMode;
  amongUsRuntime.vfx.push({ kind: "shift", x: shifter.pos.x, y: 1.2, z: shifter.pos.z, color: "#c084fc", expiresAt: amongUsRuntime.clock + 1.1 });
  amongUsRuntime.shiftEvidence.push({
    id: amongUsRuntime.nextId++,
    room: room.name,
    x: shifter.pos.x,
    z: shifter.pos.z,
    expiresAt: amongUsRuntime.clock + 32,
  });

  // Live witnesses catch Shapeshifter morphing OR reverting in line of sight!
  let rays = 0;
  for (const w of amongUsRuntime.actors) {
    if (!w.alive || w.isPlayer || w.id === shifter.id || w.team === "impostor") continue;
    const sight = getEffectiveSightDist(w);
    if (Math.abs(w.pos.x - shifter.pos.x) > sight || Math.abs(w.pos.z - shifter.pos.z) > sight) continue;
    const dist = Math.hypot(w.pos.x - shifter.pos.x, w.pos.z - shifter.pos.z);
    if (dist <= sight) {
      if (eff && dist >= 2.6 && rays >= 8) continue;
      if (dist >= 2.6) rays++;
      TMP_EYE.set(w.pos.x, 1.5, w.pos.z);
      TMP_TGT.set(shifter.pos.x, 1.4, shifter.pos.z);
      TMP_DIR.copy(TMP_TGT).sub(TMP_EYE).normalize();
      if (dist < 2.6 || !rayBlocked(TMP_EYE, TMP_DIR, Math.max(0.1, dist - 0.6))) {
        w.seenShapeshift = { whoColor: realColor, targetColor: disguisedColorName, room: room.name, at: amongUsRuntime.clock };
        w.yaw = Math.atan2(shifter.pos.x - w.pos.x, shifter.pos.z - w.pos.z);
      }
    }
  }
  if (shifter.isPlayer && !reverting) {
    useGameStore.getState().pushFeed(`🧬 Shapeshift residue dropped in ${room.name} (lasts 32s)!`);
  }
}

function checkWinConditions() {
  if (amongUsRuntime.winner) return;
  let aliveCrew = 0;
  let aliveImp = 0;
  let aliveNeutral = 0;
  let tasksDone = 0;
  let tasksTotal = 0;
  for (const a of amongUsRuntime.actors) {
    if (a.alive) {
      if (a.team === "crewmate") aliveCrew++;
      else if (a.team === "impostor") aliveImp++;
      else aliveNeutral++;
    }
    if (a.team === "crewmate") {
      if (a.isPlayer) {
        tasksTotal += amongUsRuntime.playerTasks.length;
        for (const t of amongUsRuntime.playerTasks) {
          if (t.done) tasksDone++;
        }
      } else {
        tasksTotal += a.tasksTotal;
        tasksDone += a.tasksDone;
      }
    }
  }
  const noTasks = useGameStore.getState().amongUsNoTasks;
  if (!noTasks && tasksTotal > 0 && tasksDone >= tasksTotal) {
    finishAmongUsMatch("crewmate", "CREWMATES VICTORY!", "All ship tasks were completed cleanly!");
    return;
  }
  if (aliveImp <= 0) {
    finishAmongUsMatch("crewmate", "CREWMATES VICTORY!", "Every Impostor has been ejected into space!");
    return;
  }
  if (aliveImp >= aliveCrew + aliveNeutral) {
    finishAmongUsMatch("impostor", "IMPOSTORS VICTORY!", "Impostors overwhelmed the remaining Crewmates!");
  }
}

function finishAmongUsMatch(winner: "crewmate" | "impostor" | "jester", title: string, subtitle: string) {
  if (amongUsRuntime.winner) return;
  amongUsRuntime.winner = { winner, title, subtitle };
  amongUsRuntime.popup = null;
  amongUsRuntime.meeting = null;
  const p = amongUsRuntime.actors[0];
  const playerWon = p ? p.team === winner || (winner === "jester" && p.role === "jester") : false;
  sound.matchResult(playerWon);
  useGameStore.getState().recordCareerEnd(playerWon);
  useGameStore.setState({ phase: playerWon ? "won" : "dead", paused: false });
  syncAmongUsHud();
}

function toggleBlastDoorsForSabotage() {
  const st = useGameStore.getState();
  amongUsRuntime.doorCd = 20;
  for (const door of amongUsRuntime.doors) {
    if (door.closedLeft <= 0) {
      const box: Box = { x: door.x, z: door.z, w: door.w, d: door.d, h: 5.5, y0: 0, kind: "wall", color: "#991b1b", g: 0, mat: "metal" };
      door.box = box;
      addDynamicBox(box);
    }
    door.closedLeft = 10;
  }
  sound.bossAlert();
  st.pushFeed("🚪 BLAST DOORS SEALED across sector corridors for 10s!");
}

export function triggerSabotage(kind: AmongUsSabotageKind | "doors", fromPlayer = false) {
  if (amongUsRuntime.winner || amongUsRuntime.meeting) return false;
  if (kind === "doors") {
    if (amongUsRuntime.doorCd > 0) return false;
    toggleBlastDoorsForSabotage();
    if (fromPlayer) {
      amongUsRuntime.popup = null;
      syncAmongUsHud();
    }
    return true;
  }
  if (amongUsRuntime.sabotage || amongUsRuntime.sabotageCd > 0) return false;
  const labels: Record<AmongUsSabotageKind, string> = {
    lights: "💡 LIGHTS OUT — Repair Electrical Breaker!",
    reactor: "☢️ REACTOR MELTDOWN — Hold Both Pads!",
    o2: "💨 O2 DEPLETING — Reset O2 + Admin Filters!",
    comms: "📡 COMMS JAMMED — Restore Comms Panel!",
  };
  const maxTimer = kind === "reactor" || kind === "o2" ? 45 : 999;
  amongUsRuntime.sabotage = { kind, timer: maxTimer, maxTimer, fixA: false, fixB: false, label: labels[kind] };
  amongUsRuntime.sabotageCd = 30;
  sound.bossAlert();
  useGameStore.getState().pushFeed(`🚨 SABOTAGE: ${labels[kind]}`);
  if (fromPlayer) {
    amongUsRuntime.popup = null;
    syncAmongUsHud();
  }
  return true;
}

export function fixSabotageSlot(slot: "a" | "b") {
  const sab = amongUsRuntime.sabotage;
  if (!sab) return;
  if (sab.kind === "lights" || sab.kind === "comms") {
    amongUsRuntime.sabotage = null;
    sound.consumableDone("shield");
    useGameStore.getState().pushFeed(`🔧 ${sab.kind === "lights" ? "Lights restored" : "Comms restored"}!`);
    syncAmongUsHud();
    return;
  }
  if (slot === "a") sab.fixA = true;
  if (slot === "b") sab.fixB = true;
  sound.uiClick();
  if (sab.fixA && sab.fixB) {
    amongUsRuntime.sabotage = null;
    sound.consumableDone("shield");
    useGameStore.getState().pushFeed(`✅ ${sab.kind === "reactor" ? "Reactor Stabilized" : "O2 Restored"}!`);
  }
  syncAmongUsHud();
}

export function attemptKillActor(killer: AmongUsActor, target: AmongUsActor, deferWinCheck = false): boolean {
  if (!killer.alive || !target.alive || killer.id === target.id || target.team === "impostor") return false;
  if (amongUsRuntime.killGraceLeft > 0) return false;
  if (killer.killCd > 0 || killer.ventId !== null || target.ventId !== null) return false;
  if (amongUsRuntime.clock < killer.invisibleUntil) return false;

  const eff = useGameStore.getState().amongUsEfficiencyMode || useGameStore.getState().amongUsHighEfficiencyMode;
  if (amongUsRuntime.clock < target.shieldUntil) {
    killer.killCd = useGameStore.getState().amongUsKillCd * 0.5;
    target.shieldUntil = -1;
    amongUsRuntime.vfx.push({ kind: "shield", x: target.pos.x, y: 1.4, z: target.pos.z, color: "#38bdf8", expiresAt: amongUsRuntime.clock + 1.2 });
    sound.hitmarker(false);
    if (killer.isPlayer || target.isPlayer) {
      useGameStore.getState().pushFeed(`🛡 Guardian Angel Shield deflected an assassination on ${target.colorName}!`);
    }
    return false;
  }

  killer.killCd = useGameStore.getState().amongUsKillCd;
  killer.kills++;
  target.alive = false;
  target.moving = false;
  target.route = [];
  const killApp = getDisplayAppearance(killer);
  const room = getAmongUsRoomAt(target.pos.x, target.pos.z);

  killer.pos.x = target.pos.x;
  killer.pos.z = target.pos.z;

  const nearbyRoomVisitors: string[] = [];
  const visitorSet = new Set<string>();
  for (const a of amongUsRuntime.actors) {
    if (!a.alive || a.id === target.id) continue;
    if (eff) {
      if (Math.abs(a.pos.x - target.pos.x) > 26 || Math.abs(a.pos.z - target.pos.z) > 26) continue;
      if (amongUsRuntime.clock >= a.invisibleUntil && Math.hypot(a.pos.x - target.pos.x, a.pos.z - target.pos.z) <= 26) {
        const app = getDisplayAppearance(a);
        if (!visitorSet.has(app.colorName)) {
          visitorSet.add(app.colorName);
          nearbyRoomVisitors.push(app.colorName);
          if (nearbyRoomVisitors.length >= 12) break;
        }
      }
    } else {
      const seenAt = a.roomHistory.get(room.name);
      const inRoomOrClose =
        Math.hypot(a.pos.x - target.pos.x, a.pos.z - target.pos.z) <= 26 ||
        (seenAt !== undefined && amongUsRuntime.clock - seenAt <= 14);
      if (inRoomOrClose && amongUsRuntime.clock >= a.invisibleUntil) {
        const app = getDisplayAppearance(a);
        if (!visitorSet.has(app.colorName)) {
          visitorSet.add(app.colorName);
          nearbyRoomVisitors.push(app.colorName);
        }
      }
    }
  }

  const body: AmongUsBody = {
    id: amongUsRuntime.nextId++,
    victimId: target.id,
    colorName: target.colorName.replace(" (YOU)", ""),
    colorHex: target.colorHex,
    killerId: killer.id,
    killerColorName: killApp.colorName,
    wasDisguised: killer.disguisedAsId !== null && amongUsRuntime.clock < killer.disguiseUntil,
    room: room.name,
    x: target.pos.x,
    z: target.pos.z,
    diedAt: amongUsRuntime.clock,
    viperAcid: killer.role === "viper",
    dissolveLeft: killer.role === "viper" ? 15 : 9999,
    dissolved: false,
    noisemakerLeft: target.role === "noisemaker" ? 11 : 0,
    reported: false,
    visitors: nearbyRoomVisitors,
  };
  amongUsRuntime.bodies.push(body);

  if (killer.role === "viper") {
    amongUsRuntime.vfx.push({ kind: "acid", x: target.pos.x, y: 0.3, z: target.pos.z, color: "#84cc16", expiresAt: amongUsRuntime.clock + 1.5 });
  }
  if (target.role === "noisemaker") {
    if (!eff || amongUsRuntime.clock - amongUsRuntime.lastNoisemakerAlertAt > 1.2) {
      amongUsRuntime.lastNoisemakerAlertAt = amongUsRuntime.clock;
      sound.bossAlert();
      useGameStore.getState().pushFeed(`📢 NOISEMAKER ALERT! ${body.colorName}'s distress siren is ringing in ${room.name}!`);
    }
  }

  const gaMax = Math.max(0, useGameStore.getState().amongUsRoleCounts.guardian_angel);
  if (gaMax > 0 && target.team === "crewmate" && amongUsRuntime.actors.filter((a) => a.role === "guardian_angel").length < gaMax) {
    target.role = "guardian_angel";
    target.abilityCd = 8;
    if (target.isPlayer) {
      useGameStore.getState().pushFeed("🪽 You fell and awakened as GUARDIAN ANGEL! Press [T] near teammates to Shield them!");
    }
  }

  if (target.isPlayer) {
    sound.hurt(false);
    useGameStore.getState().pushFeed(`☠ Eliminated by ${killer.colorName}! Complete Ghost Tasks through walls!`);
  } else if (killer.isPlayer) {
    sound.elim();
    useGameStore.getState().pushFeed(`🗡 Eliminated ${body.colorName}${killer.role === "viper" ? " (Viper Acid dissolving in 15s!)" : ""}`);
  }

  // Witness checks — bot stares at the crime scene and reports after a ~5s reaction gap so kills don't auto-report instantaneously!
  let rayChecks = 0;
  for (const w of amongUsRuntime.actors) {
    if (!w.alive || w.isPlayer || w.id === killer.id || w.id === target.id) continue;
    const sight = getEffectiveSightDist(w);
    if (Math.abs(w.pos.x - body.x) > sight || Math.abs(w.pos.z - body.z) > sight) continue;
    const dist = Math.hypot(w.pos.x - body.x, w.pos.z - body.z);
    if (dist <= sight) {
      if (eff && dist >= 2.4 && rayChecks >= 8) continue;
      if (dist >= 2.4) rayChecks++;
      TMP_EYE.set(w.pos.x, 1.5, w.pos.z);
      TMP_TGT.set(body.x, 1.4, body.z);
      TMP_DIR.copy(TMP_TGT).sub(TMP_EYE).normalize();
      if (dist < 2.4 || !rayBlocked(TMP_EYE, TMP_DIR, Math.max(0.1, dist - 0.6))) {
        w.seenKill = { killerColor: killApp.colorName, room: room.name, at: amongUsRuntime.clock };
        w.yaw = Math.atan2(body.x - w.pos.x, body.z - w.pos.z);
        if (w.team === "crewmate" && !w.pendingReportBody && !useGameStore.getState().amongUsNoReporting) {
          w.pendingReportBody = { id: body.id, wait: 4.8 + Math.random() * 0.9 };
        }
      }
    }
  }

  if (!deferWinCheck) checkWinConditions();
  return true;
}

export function startAmongUsMeeting(caller: AmongUsActor, reason: "body" | "emergency", body?: AmongUsBody) {
  if (amongUsRuntime.winner || amongUsRuntime.meeting) return;
  const st = useGameStore.getState();
  if (reason === "body" && st.amongUsNoReporting) return;
  if (reason === "emergency") {
    const maxMeetings = st.amongUsNoReporting ? 2 : 1;
    const left = Math.max(0, maxMeetings - amongUsRuntime.meetingsUsed);
    if (amongUsRuntime.sabotage || amongUsRuntime.meetingCd > 0 || left <= 0) return;
    amongUsRuntime.meetingsUsed++;
    amongUsRuntime.meetingsLeft = Math.max(0, maxMeetings - amongUsRuntime.meetingsUsed);
  }
  if (body) body.reported = true;
  // Snapshot players caught near the fresh body OR still inside the crime room BEFORE resetting positions!
  const caughtNearBody: { id: number; colorName: string; dist: number }[] = [];
  if (reason === "body" && body) {
    const bodyAge = amongUsRuntime.clock - body.diedAt;
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.id === caller.id || a.ventId !== null || amongUsRuntime.clock < a.invisibleUntil) continue;
      const dToBody = Math.hypot(a.pos.x - body.x, a.pos.z - body.z);
      const curRoomName = getAmongUsRoomAt(a.pos.x, a.pos.z).name;
      const recentlyInRoom = (a.roomHistory.get(body.room) ?? -999) >= body.diedAt - 4;
      if (dToBody <= 22 || curRoomName === body.room || (bodyAge <= 10 && recentlyInRoom)) {
        const app = getDisplayAppearance(a);
        caughtNearBody.push({ id: a.id, colorName: app.colorName, dist: dToBody });
      }
    }
    caughtNearBody.sort((u, v) => u.dist - v.dist);
  }
  amongUsRuntime.popup = null;
  amongUsRuntime.sabotage = null;
  for (const d of amongUsRuntime.doors) {
    d.closedLeft = 0;
    if (d.box) { removeDynamicBox(d.box); d.box = null; }
  }
  const n = amongUsRuntime.actors.length;
  const ringCount = Math.max(1, Math.min(22, Math.ceil(n / 45)));
  amongUsRuntime.actors.forEach((a, idx) => {
    a.ventId = null;
    a.invisibleUntil = -1;
    a.disguisedAsId = null;
    a.moving = false;
    a.route = [];
    a.pendingReportBody = null;
    if (a.alive) {
      const ringIdx = idx % ringCount;
      const perRing = Math.ceil(n / ringCount);
      const posInRing = Math.floor(idx / ringCount);
      const ang = (posInRing / Math.max(1, perRing)) * Math.PI * 2 + ringIdx * 0.35;
      const rSpawn = ringCount === 1 ? 8.2 : 4.2 + ringIdx * 1.15;
      a.pos.set(amongUsRuntime.emergencySpot.x + Math.cos(ang) * rSpawn, 0, amongUsRuntime.emergencySpot.z + Math.sin(ang) * rSpawn);
      a.yaw = ang + Math.PI;
    }
  });
  amongUsRuntime.bodies = [];
  amongUsRuntime.footprints = [];
  amongUsRuntime.shiftEvidence = [];
  amongUsRuntime.pendingPlayerSync = true;

  const chat: AmongUsChatMsg[] = [];
  const pendingChat: { wait: number; sender: string; colorHex: string; text: string }[] = [];
  const callerName = caller.colorName;
  if (reason === "body" && body) {
    chat.push({ id: 1, sender: callerName, colorHex: caller.colorHex, text: `Body (${body.colorName}) reported in ${body.room}! Everyone share locations!` });
  } else {
    chat.push({ id: 1, sender: callerName, colorHex: caller.colorHex, text: `Emergency Meeting called! Where is everyone right now?` });
  }

  const byShortName = new Map<string, AmongUsActor>();
  const allLivingBots: AmongUsActor[] = [];
  for (const a of amongUsRuntime.actors) {
    if (!a.alive) continue;
    byShortName.set(a.colorName.replace(" (YOU)", ""), a);
    if (!a.isPlayer) allLivingBots.push(a);
  }
  const suspectWeights = new Map<number, number>();
  // Caught-near-body / fleeing-crime-scene deductions carry real weight when a reporter finds a body!
  if (reason === "body" && body && caughtNearBody.length > 0) {
    const topSus = caughtNearBody[0]!;
    const secondSus = caughtNearBody[1];
    const suspectEntity = amongUsRuntime.actors[topSus.id];
    const nearLine = secondSus
      ? `WHOA! ${topSus.colorName} and ${secondSus.colorName} were right near ${body.room} when I found ${body.colorName}!`
      : `CAUGHT RED-HANDED! ${topSus.colorName} was right next to ${body.colorName}'s body in ${body.room}!!`;
    chat.push({ id: chat.length + 1, sender: callerName, colorHex: caller.colorHex, text: nearLine });
    if (suspectEntity) {
      const targetRealId = byShortName.get(topSus.colorName)?.id ?? topSus.id;
      suspectWeights.set(targetRealId, (suspectWeights.get(targetRealId) ?? 0) + (topSus.dist <= 16 ? 5 : 4));
    }
    if (secondSus) {
      const secId = byShortName.get(secondSus.colorName)?.id ?? secondSus.id;
      suspectWeights.set(secId, (suspectWeights.get(secId) ?? 0) + 2);
    }
  }

  for (let i = allLivingBots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allLivingBots[i], allLivingBots[j]] = [allLivingBots[j]!, allLivingBots[i]!];
  }
  const speakingBots = allLivingBots.length > 90 ? allLivingBots.slice(0, 90) : allLivingBots;
  const shiftAlertNear = speakingBots.some((o) => o.foundShiftEvidence && amongUsRuntime.clock - o.foundShiftEvidence.at < 40);
  let msgDelay = 1.6;

  for (const bot of speakingBots) {
    let line = "";
    if (bot.team === "crewmate") {
      if (bot.seenShapeshift && amongUsRuntime.clock - bot.seenShapeshift.at < 35) {
        const ss = bot.seenShapeshift;
        line = `CAUGHT ${ss.whoColor} SHAPESHIFTING (${ss.targetColor}) in ${ss.room}!! Vote ${ss.whoColor}!`;
        const realShifter = byShortName.get(ss.whoColor);
        if (realShifter) suspectWeights.set(realShifter.id, (suspectWeights.get(realShifter.id) ?? 0) + 6);
        const framedInnocent = byShortName.get(ss.targetColor);
        if (framedInnocent) suspectWeights.set(framedInnocent.id, Math.max(0, (suspectWeights.get(framedInnocent.id) ?? 0) - 3));
      } else if (bot.foundShiftEvidence && amongUsRuntime.clock - bot.foundShiftEvidence.at < 40) {
        const ev = bot.foundShiftEvidence;
        line = `Found Shapeshift residue in ${ev.room}! Someone morphed recently — check alibis before voting!`;
      } else if (bot.seenKill && amongUsRuntime.clock - bot.seenKill.at < 35) {
        const kCol = bot.seenKill.killerColor;
        const blamed = byShortName.get(kCol);
        const otherWitnessAlibi = speakingBots.some(
          (o) =>
            o.id !== bot.id &&
            o.team === "crewmate" &&
            o.recentSightings.some((s) => s.color === kCol && s.room !== bot.seenKill!.room && Math.abs(s.at - bot.seenKill!.at) <= 10),
        );
        if ((blamed && !blamed.alive) || otherWitnessAlibi) {
          line = `I saw "${kCol}" kill in ${bot.seenKill.room}, wait—${kCol} was seen elsewhere! It's a SHAPESHIFTER!`;
          if (blamed && blamed.alive) suspectWeights.set(blamed.id, Math.max(0, (suspectWeights.get(blamed.id) ?? 0) - 2));
        } else if (shiftAlertNear) {
          line = `Saw ${kCol} kill in ${bot.seenKill.room} — though someone found Shapeshift residue nearby, check ${kCol}'s alibi!`;
          if (blamed && blamed.alive) suspectWeights.set(blamed.id, (suspectWeights.get(blamed.id) ?? 0) + 3);
        } else {
          line = `I SAW ${kCol} kill in ${bot.seenKill.room} right in front of me!! Vote ${kCol}!`;
          if (blamed && blamed.alive) suspectWeights.set(blamed.id, (suspectWeights.get(blamed.id) ?? 0) + 6);
        }
      } else if (bot.seenVent && amongUsRuntime.clock - bot.seenVent.at < 28) {
        line = `Saw ${bot.seenVent.whoColor} hop into a vent around ${bot.seenVent.room}!`;
        const blamed = byShortName.get(bot.seenVent.whoColor);
        if (blamed) suspectWeights.set(blamed.id, (suspectWeights.get(blamed.id) ?? 0) + 4);
      } else if (bot.role === "scientist" && body) {
        const ago = Math.max(1, Math.round(amongUsRuntime.clock - body.diedAt));
        line = ago <= 5
          ? `Scientist Vitals: ${body.colorName} JUST died ${ago}s ago! Whoever is near ${body.room} did it!`
          : `Scientist Vitals: ${body.colorName} dropped ${ago}s ago near ${body.room}.`;
      } else if (bot.role === "detective" && body) {
        const recent = body.visitors.filter((v) => v !== body.colorName && v !== caller.colorName.replace(" (YOU)", "")).slice(-2);
        for (const visName of recent) {
          const visActor = byShortName.get(visName);
          if (visActor && visActor.id !== bot.id) suspectWeights.set(visActor.id, (suspectWeights.get(visActor.id) ?? 0) + 2);
        }
        line = body.wasDisguised
          ? `Detective Forensics: Morph slime on ${body.colorName} in ${body.room} — a SHAPESHIFTER did this! Visitors: ${recent.join(" / ") || "None"}`
          : recent.length > 0
            ? `Detective Forensics: Prints in ${body.room} match ${recent.join(" / ")}!`
            : `Checked ${body.room} — no prints left.`;
      } else if (bot.recentSightings.length > 0 && Math.random() < 0.72) {
        const s = bot.recentSightings[bot.recentSightings.length - 1]!;
        if (body && s.room === body.room) {
          const blamed = byShortName.get(s.color);
          if (blamed) suspectWeights.set(blamed.id, (suspectWeights.get(blamed.id) ?? 0) + 2);
          line = `Wait — I passed ${s.color} right near ${body.room} just before the body!`;
        } else {
          line = `I was in ${bot.lastRoom} looking around — passed ${s.color} by ${s.room}.`;
        }
      } else if (pendingChat.length < 5) {
        line = `Doing tasks in ${bot.lastRoom}. Any solid leads before voting?`;
      }
    } else if (bot.role === "jester") {
      line = `Totally was NOT near ${body?.room ?? "Vents"}... stop looking at me 👀`;
    } else {
      if (caughtNearBody.length > 0 && caughtNearBody[0]!.id !== bot.id && Math.random() < 0.75) {
        const framed = caughtNearBody[0]!;
        line = `I agree with ${callerName}, ${framed.colorName} was acting weird around ${body?.room ?? "there"}!`;
      } else if (Math.random() < 0.45 && bot.recentSightings.length > 0) {
        const frame = bot.recentSightings[0]!;
        line = `Hold on, I saw ${frame.color} acting super sketchy near ${body?.room ?? frame.room}.`;
        const blamed = byShortName.get(frame.color);
        if (blamed && blamed.team !== "impostor") suspectWeights.set(blamed.id, (suspectWeights.get(blamed.id) ?? 0) + 2);
      } else if (pendingChat.length < 6) {
        line = `I was clear on the opposite side in ${bot.lastRoom}.`;
      }
    }
    if (line && pendingChat.length < 12) {
      pendingChat.push({ wait: msgDelay, sender: bot.colorName, colorHex: bot.colorHex, text: line });
      msgDelay += Math.max(0.85, 1.9 - Math.min(1.0, speakingBots.length * 0.015)) + Math.random() * 1.1;
    }
  }

  const botVoteCds = new Map<number, number>();
  allLivingBots.forEach((a, orderIdx) => {
    const spread = 2.8 + (orderIdx / Math.max(1, allLivingBots.length)) * 20.0 + Math.random() * 2.5;
    botVoteCds.set(a.id, spread);
  });

  amongUsRuntime.meeting = {
    reason,
    callerId: caller.id,
    callerName,
    callerColorHex: caller.colorHex,
    bodyColorName: body?.colorName,
    bodyColorHex: body?.colorHex,
    bodyRoom: body?.room,
    timer: 44,
    discussionLeft: 9,
    phase: "voting",
    resultsTimer: 0,
    chat,
    pendingChat,
    votes: new Map(),
    ejectText: null,
    ejectedId: null,
    botVoteCds,
    suspectWeights,
  };

  if (typeof document !== "undefined") document.exitPointerLock?.();
  sound.bossAlert();
  syncAmongUsHud();
}

export function castAmongUsVote(voterId: number, targetId: number, aliveCountOverride?: number) {
  const m = amongUsRuntime.meeting;
  if (!m || m.phase !== "voting" || m.discussionLeft > 0) return;
  const voter = amongUsRuntime.actors[voterId];
  if (!voter || !voter.alive || m.votes.has(voterId)) return;
  m.votes.set(voterId, targetId);
  if (voterId === 0) sound.uiClick();

  const aliveCount = aliveCountOverride ?? amongUsRuntime.actors.filter((a) => a.alive).length;
  if (m.votes.size >= aliveCount) {
    resolveAmongUsVotes();
  } else {
    syncAmongUsHud();
  }
}

export function sendPlayerMeetingChat(text: string) {
  const m = amongUsRuntime.meeting;
  const p = amongUsRuntime.actors[0];
  const clean = text.trim();
  if (!m || !p || !p.alive || !clean) return;
  const playerShort = p.colorName.replace(" (YOU)", "");
  m.chat.push({ id: m.chat.length + 1, sender: p.colorName, colorHex: p.colorHex, text: clean.slice(0, 110) });

  const lower = clean.toLowerCase();
  const isSkipCall = /\b(skip|no proof|save vote|wait before voting)\b/.test(lower);
  const isWhereAsk = /\bwhere\b/.test(lower) && !/\bi was\b/.test(lower);
  const isWhoAsk = /\b(who|any sus|suspect|who did|who are we voting|who is imp)\b/.test(lower);
  const isSelfCall = /\b(self|self report|caller sus)\b/.test(lower);
  const isVitalsAsk = /\b(vitals|when did|how long ago)\b/.test(lower);
  const isPrintsAsk = /\b(cams|cameras|admin|prints|footprints|visitors)\b/.test(lower);
  const isAccuse = /\b(sus|kill|killed|vent|vented|vote|imp|impostor|saw|murder|chase|chased|followed|blame|eject|faked|faking|lying|liar|cap|if not|did it)\b/.test(lower);
  const isClear = /\b(clear|safe|with me|together|visual|medbay scan|scan|asteroids|innocent|trust|vouch|not me|why me)\b/.test(lower);

  const rawMatches: { actor: AmongUsActor; idx: number; len: number }[] = [];
  for (const a of amongUsRuntime.actors) {
    if (a.isPlayer) continue;
    const short = a.colorName.replace(" (YOU)", "").toLowerCase();
    if (!lower.includes(short)) continue;
    const match = new RegExp(`\\b${short}\\b`, "i").exec(lower);
    if (match) rawMatches.push({ actor: a, idx: match.index, len: short.length });
  }
  rawMatches.sort((u, v) => v.len - u.len || u.idx - v.idx);
  const claimedSpans: [number, number][] = [];
  const actorMatches: { actor: AmongUsActor; idx: number }[] = [];
  for (const rm of rawMatches) {
    const end = rm.idx + rm.len;
    if (claimedSpans.some(([s, e]) => rm.idx < e && end > s)) continue;
    claimedSpans.push([rm.idx, end]);
    actorMatches.push({ actor: rm.actor, idx: rm.idx });
  }
  actorMatches.sort((u, v) => u.idx - v.idx);
  const mentionedAlive = actorMatches.map((x) => x.actor).filter((a) => a.alive);

  const ROOM_ALIASES: [string, string][] = [
    ["caf", "Cafeteria"],
    ["med", "Medbay"],
    ["elec", "Electrical"],
    ["reac", "Reactor"],
    ["sec", "Security"],
    ["nav", "Navigation"],
    ["admin", "Admin"],
    ["stor", "Storage"],
    ["weap", "Weapons"],
    ["comms", "Communications"],
    ["shield", "Shields"],
    ["upper", "Upper Engine"],
    ["lower", "Lower Engine"],
  ];
  let mentionedRoom = amongUsRuntime.rooms.find(
    (r) => !r.id.includes("hall") && lower.includes(r.name.toLowerCase()),
  );
  if (!mentionedRoom) {
    for (const [alias, fullName] of ROOM_ALIASES) {
      if (new RegExp(`\\b${alias}`, "i").test(lower)) {
        mentionedRoom = amongUsRuntime.rooms.find((r) => r.name === fullName);
        if (mentionedRoom) break;
      }
    }
  }
  if (!mentionedRoom) {
    mentionedRoom = amongUsRuntime.rooms.find(
      (r) => r.name.length > 4 && lower.includes(r.name.toLowerCase().slice(0, 4)),
    );
  }

  const queueReply = (wait: number, senderActor: AmongUsActor, msgText: string) => {
    if (m.pendingChat.length < 11) {
      m.pendingChat.push({ wait, sender: senderActor.colorName, colorHex: senderActor.colorHex, text: msgText });
    }
  };
  const findCrew = (excludeId = -1) =>
    amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && a.id !== excludeId && a.team === "crewmate") ??
    amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && a.id !== excludeId);

  if (isWhereAsk && mentionedAlive.length === 0) {
    const responder = amongUsRuntime.actors[m.callerId]?.alive && m.callerId !== 0 ? amongUsRuntime.actors[m.callerId]! : findCrew();
    if (responder) {
      const reply = m.reason === "body" && m.bodyRoom
        ? `${m.bodyColorName}'s body was right in ${m.bodyRoom}!`
        : "Emergency button pressed in Cafeteria — no body yet, share where you were!";
      queueReply(0.85, responder, reply);
    }
  } else if (isSelfCall && m.callerId !== 0 && amongUsRuntime.actors[m.callerId]?.alive) {
    const callerBot = amongUsRuntime.actors[m.callerId]!;
    queueReply(
      0.85,
      callerBot,
      callerBot.team === "impostor"
        ? "Whoa definitely NOT a self report! Why pin it on the reporter?!"
        : `NOT a self!! I walked up to ${m.bodyColorName} in ${m.bodyRoom ?? "that room"} — check footprints/Vitals!`,
    );
    const checker = findCrew(callerBot.id);
    if (checker) {
      const sawCallerFar = checker.recentSightings.some((s) => s.color === callerBot.colorName && s.room !== m.bodyRoom);
      if (sawCallerFar) {
        queueReply(1.9, checker, `Wait, I actually crossed ${callerBot.colorName} away from ${m.bodyRoom ?? "there"} earlier — doubt it's a self.`);
      } else {
        m.suspectWeights.set(callerBot.id, (m.suspectWeights.get(callerBot.id) ?? 0) + 2);
        queueReply(1.9, checker, `Wait... ${callerBot.colorName} WAS right on top of the body. Kinda sus tbh 🤔`);
      }
    }
  } else if (isVitalsAsk) {
    const sci = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && a.role === "scientist") ?? findCrew();
    if (sci) {
      const reply = m.bodyRoom
        ? `${m.bodyColorName} dropped near ${m.bodyRoom} right before the report — whoever's in ${m.bodyRoom} needs an alibi!`
        : "Nobody's dead on Vitals yet — watch out for solo wanderers!";
      queueReply(0.9, sci, reply);
    }
  } else if (isPrintsAsk) {
    const det = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && a.role === "detective") ?? findCrew();
    if (det) {
      const sighted = det.recentSightings.slice(-2).map((s) => `${s.color} (${s.room})`);
      const reply = sighted.length > 0
        ? `From what I checked on the way: saw ${sighted.join(", ")}. Anyone else near ${m.bodyRoom ?? "there"}?`
        : `Cams/Admin didn't ping much — keep eyes peeled near ${m.bodyRoom ?? "the hallways"}.`;
      queueReply(0.9, det, reply);
    }
  } else if (isWhoAsk && mentionedAlive.length === 0 && !mentionedRoom) {
    let topId = -1;
    let topW = 1;
    for (const [sid, w] of m.suspectWeights.entries()) {
      const cand = amongUsRuntime.actors[sid];
      if (cand && cand.alive && w > topW) { topW = w; topId = sid; }
    }
    const responder = findCrew(topId);
    if (responder) {
      if (topId >= 0) {
        const topActor = amongUsRuntime.actors[topId]!;
        queueReply(0.95, responder, `Most clues point to ${topActor.colorName} right now${m.bodyRoom ? ` (near ${m.bodyRoom})` : ""}!`);
      } else {
        queueReply(0.95, responder, "No hard proof yet — share what rooms you were in or let's skip!");
      }
    }
  } else if (isSkipCall && mentionedAlive.length === 0) {
    const crewResponder = findCrew();
    if (crewResponder) {
      queueReply(0.9, crewResponder, "Fair, let's skip for now and keep eyes on Admin/Cams.");
    }
    for (const [k, v] of m.suspectWeights.entries()) {
      m.suspectWeights.set(k, Math.max(0, v - 1));
    }
  } else if (mentionedAlive.length >= 2) {
    const first = mentionedAlive[0]!;
    const second = mentionedAlive[1]!;
    if (isClear && !isAccuse) {
      m.suspectWeights.set(first.id, Math.max(0, (m.suspectWeights.get(first.id) ?? 0) - 2));
      m.suspectWeights.set(second.id, Math.max(0, (m.suspectWeights.get(second.id) ?? 0) - 2));
      queueReply(0.9, first, `Yep! ${second.colorName} and I have solid alibis.`);
      queueReply(1.85, second, `Can confirm — ${first.colorName} is safe too!`);
    } else {
      m.suspectWeights.set(first.id, (m.suspectWeights.get(first.id) ?? 0) + 2);
      m.suspectWeights.set(second.id, (m.suspectWeights.get(second.id) ?? 0) + 2);
      queueReply(0.9, first, `Hold on, don't lump me with ${second.colorName}! I was in ${first.lastRoom}!`);
      queueReply(1.9, second, `Wait WHAT?! ${first.colorName} was the one acting shady around ${mentionedRoom?.name ?? second.lastRoom}!`);
    }
  } else if (mentionedAlive.length === 1) {
    const target = mentionedAlive[0]!;
    const isWherePerson = /\b(where is|where was|anyone see|who saw|vouch)\b/.test(lower);
    if (isWherePerson && !isAccuse) {
      const spotter = amongUsRuntime.actors.find(
        (a) => a.alive && !a.isPlayer && a.id !== target.id && a.recentSightings.some((s) => s.color === target.colorName),
      );
      if (spotter) {
        const sg = spotter.recentSightings.find((s) => s.color === target.colorName)!;
        queueReply(0.95, spotter, `I passed ${target.colorName} near ${sg.room} recently!`);
      } else {
        queueReply(0.95, target, `I was right over in ${target.lastRoom} doing tasks!`);
      }
    } else if (isClear && !isAccuse) {
      m.suspectWeights.set(target.id, Math.max(0, (m.suspectWeights.get(target.id) ?? 0) - 2));
      queueReply(0.95, target, `Thanks ${playerShort}! I'll vouch for you too.`);
    } else {
      const strongBoost = /\b(if not|kill|killed|vent|vented|chased|faked|faking)\b/.test(lower) ? 4 : isAccuse ? 3 : 2;
      m.suspectWeights.set(target.id, (m.suspectWeights.get(target.id) ?? 0) + strongBoost);
      let defense = `Not me! Check tasks/Vitals — I was in ${target.lastRoom}!`;
      if (target.role === "jester") {
        defense = "Uh oh... go ahead and eject me then 👀";
      } else if (/\bfak(ed|ing)\b/.test(lower)) {
        defense = `I did NOT fake tasks — it's a multi-step task in ${target.lastRoom}!`;
      } else if (/\bchase|followed\b/.test(lower)) {
        defense = `I wasn't chasing you, we were literally heading to the same hallway!`;
      } else if (/\bvent(ed)?\b/.test(lower)) {
        defense = target.role === "engineer" ? "Chill I'm Engineer!! Crew can use vents!" : `Zero chance I vented! Check Security cams!`;
      } else if (target.team === "impostor") {
        defense = `Stop lying ${playerShort}!! I was nowhere near ${mentionedRoom?.name ?? m.bodyRoom ?? "there"} — I was in ${target.lastRoom}!`;
      }
      queueReply(0.85, target, defense);

      const backup = findCrew(target.id);
      if (backup) {
        const sawTarget = backup.recentSightings.some((s) => s.color === target.colorName);
        const isIfNot = /\bif not\b/.test(lower);
        const backupMsg = isIfNot
          ? `Alright, locking ${target.colorName} — if it's NOT ${target.colorName}, we vote ${playerShort} next!`
          : sawTarget
            ? `Wait, I actually passed ${target.colorName} too — locking my vote on ${target.colorName}.`
            : `If ${playerShort} is sure, I can vote ${target.colorName} — don't throw!`;
        queueReply(2.0, backup, backupMsg);
      }
    }
  } else if (/\b(i was|in |check)\b/.test(lower) && mentionedRoom) {
    if (/\bwho was in\b/.test(lower)) {
      const inThere = amongUsRuntime.actors.filter(
        (a) => a.alive && !a.isPlayer && (a.lastRoom === mentionedRoom!.name || (a.roomHistory.get(mentionedRoom!.name) ?? -999) >= amongUsRuntime.clock - 18),
      );
      if (inThere.length > 0) {
        queueReply(0.95, inThere[0]!, `I was in ${mentionedRoom.name} just before this!`);
      } else {
        const helper = findCrew();
        if (helper) queueReply(0.95, helper, `Nobody's claiming ${mentionedRoom.name}... super sketchy!`);
      }
    } else {
      const witness = amongUsRuntime.actors.find(
        (a) => a.alive && !a.isPlayer && a.recentSightings.some((s) => s.color === playerShort && s.room === mentionedRoom!.name),
      );
      if (witness) {
        m.suspectWeights.set(0, Math.max(0, (m.suspectWeights.get(0) ?? 0) - 1));
        queueReply(1.0, witness, `Yep, can confirm I saw you in ${mentionedRoom.name}!`);
      } else {
        const checker = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && a.lastRoom === mentionedRoom!.name);
        if (checker) {
          queueReply(1.0, checker, `Wait... I was in ${mentionedRoom.name} and didn't see you there 🤔`);
          m.suspectWeights.set(0, (m.suspectWeights.get(0) ?? 0) + 2);
        } else {
          const crew = findCrew();
          if (crew) queueReply(1.0, crew, `Noted — I didn't check ${mentionedRoom.name}, anyone else see ${playerShort}?`);
        }
      }
    }
  } else if (isClear) {
    if (/\b(scan|asteroids|visual|shields)\b/.test(lower)) {
      m.suspectWeights.set(0, Math.max(0, (m.suspectWeights.get(0) ?? 0) - 1));
    }
    const crew = findCrew();
    if (crew) {
      const mySus = m.suspectWeights.get(0) ?? 0;
      const reply = mySus >= 2
        ? `Hard to clear you right now — you were flagged near ${m.bodyRoom ?? "the scene"}!`
        : "Gotcha — stay safe and watch each other on tasks.";
      queueReply(0.95, crew, reply);
    }
  } else if (m.pendingChat.length < 3) {
    const crew = findCrew();
    if (crew) queueReply(1.1, crew, "Stay grouped in pairs and keep checking tasks/cams!");
  }

  syncAmongUsHud();
}

function resolveAmongUsVotes() {
  const m = amongUsRuntime.meeting;
  if (!m || m.phase !== "voting") return;
  const tally = new Map<number, number>();
  for (const target of m.votes.values()) {
    tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  let topTarget = -1;
  let topVotes = 0;
  let tie = false;
  for (const [target, count] of tally.entries()) {
    if (count > topVotes) {
      topVotes = count;
      topTarget = target;
      tie = false;
    } else if (count === topVotes) {
      tie = true;
    }
  }

  let ejectText = tie ? "No one was ejected. (Tie Vote)" : topTarget === -1 ? "No one was ejected. (Skipped)" : "";
  let ejectedId: number | null = null;
  if (!tie && topTarget >= 0) {
    const ejected = amongUsRuntime.actors[topTarget];
    if (ejected && ejected.alive) {
      ejected.alive = false;
      ejectedId = ejected.id;
      const confirm = useGameStore.getState().amongUsConfirmEjects;
      const roleWord = ejected.team === "impostor" ? `An Impostor (${AMONGUS_ROLE_INFO[ejected.role].name})` : ejected.role === "jester" ? "The Jester!" : `not An Impostor`;
      const remImp = amongUsRuntime.actors.filter((a) => a.alive && a.team === "impostor").length;
      ejectText = confirm
        ? `${ejected.colorName} was ${roleWord}. ${remImp} Impostor${remImp === 1 ? "" : "s"} remain.`
        : `${ejected.colorName} was ejected.`;
    }
  }
  m.phase = "results";
  m.resultsTimer = 5.6;
  m.ejectText = ejectText;
  m.ejectedId = ejectedId;
  sound.supplyDropSignal();
  syncAmongUsHud();
}

export function completePlayerTask(taskId: number) {
  const t = amongUsRuntime.playerTasks.find((x) => x.id === taskId);
  if (!t || t.done) return;
  t.done = true;
  const p = amongUsRuntime.actors[0];
  if (p) {
    p.tasksDone++;
    if (t.visual && useGameStore.getState().amongUsVisualTasks) {
      p.visualKind = t.kind === "medbay" ? "medbay" : "weapons";
      p.visualPulseUntil = amongUsRuntime.clock + 4.5;
    }
  }
  amongUsRuntime.popup = null;
  sound.consumableDone("shield");
  useGameStore.getState().pushFeed(`✅ Completed Task: ${t.label}`);
  checkWinConditions();
  syncAmongUsHud();
}

export function triggerPlayerAmongUsAction(action: "kill" | "report" | "vent" | "task" | "ability" | "emergency" | "sab_fix" | "cam_switch", extra?: number) {
  if (!amongUsRuntime.active || amongUsRuntime.winner || amongUsRuntime.meeting || amongUsRuntime.roleBannerLeft > 0) return;
  const p = amongUsRuntime.actors[0];
  if (!p) return;

  if (action === "kill") {
    if (p.role === "tracker" && p.alive) {
      const target = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 6.2);
      if (target && p.abilityCd <= 0) {
        amongUsRuntime.trackedBotId = target.id;
        amongUsRuntime.trackedUntil = amongUsRuntime.clock + 25;
        p.abilityCd = 26;
        sound.uiClick();
        useGameStore.getState().pushFeed(`📍 Planted Tracker on ${target.colorName} (25s)!`);
        syncAmongUsHud();
      }
      return;
    }
    if (p.team !== "impostor" || !p.alive) return;
    let best: AmongUsActor | null = null;
    let bestD = 5.4;
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.id === 0 || a.team === "impostor") continue;
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) {
      attemptKillActor(p, best);
      syncAmongUsHud();
    }
  } else if (action === "report") {
    if (!p.alive || useGameStore.getState().amongUsNoReporting) return;
    for (const b of amongUsRuntime.bodies) {
      if (b.dissolved || b.reported) continue;
      if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) <= 7.5) {
        startAmongUsMeeting(p, "body", b);
        return;
      }
    }
  } else if (action === "vent") {
    if (!p.alive || (p.team !== "impostor" && p.role !== "engineer")) return;
    if (p.ventId !== null) {
      const cur = amongUsRuntime.vents[p.ventId];
      if (extra !== undefined && cur && cur.links.includes(extra)) {
        const nextV = amongUsRuntime.vents[extra];
        if (nextV) {
          p.ventId = nextV.id;
          p.pos.set(nextV.x, 0, nextV.z);
          sound.uiClick();
          syncAmongUsHud();
        }
        return;
      }
      p.ventId = null;
      p.ventCd = p.role === "engineer" ? 20 : 2;
      sound.gliderDeploy();
      syncAmongUsHud();
      return;
    }
    if (p.ventCd > 0) return;
    for (const v of amongUsRuntime.vents) {
      if (Math.hypot(v.x - p.pos.x, v.z - p.pos.z) <= 5.2) {
        p.ventId = v.id;
        p.ventStayLeft = p.role === "engineer" ? 12 : 999;
        p.pos.set(v.x, 0, v.z);
        sound.uiClick();
        const app = getDisplayAppearance(p);
        const r = getAmongUsRoomAt(v.x, v.z);
        for (const w of amongUsRuntime.actors) {
          if (!w.alive || w.isPlayer) continue;
          if (Math.hypot(w.pos.x - v.x, w.pos.z - v.z) <= getEffectiveSightDist(w)) {
            w.seenVent = { whoColor: app.colorName, room: r.name, at: amongUsRuntime.clock };
          }
        }
        syncAmongUsHud();
        return;
      }
    }
  } else if (action === "task") {
    if (p.ventId !== null) return;
    if (amongUsRuntime.sabotage && p.alive) {
      for (const s of amongUsRuntime.sabStations) {
        if (s.kind === amongUsRuntime.sabotage.kind && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) <= 6.2) {
          fixSabotageSlot(s.slot);
          return;
        }
      }
    }
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.emergencySpot.x, p.pos.z - amongUsRuntime.emergencySpot.z) <= 6.0) {
      const maxMeetings = useGameStore.getState().amongUsNoReporting ? 2 : 1;
      amongUsRuntime.meetingsLeft = Math.max(0, maxMeetings - amongUsRuntime.meetingsUsed);
      if (amongUsRuntime.meetingsLeft > 0 && !amongUsRuntime.sabotage && amongUsRuntime.meetingCd <= 0) {
        startAmongUsMeeting(p, "emergency");
        return;
      }
    }
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.adminSpot.x, p.pos.z - amongUsRuntime.adminSpot.z) <= 6.0) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "admin" ? null : { type: "admin" };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
      return;
    }
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.camsSpot.x, p.pos.z - amongUsRuntime.camsSpot.z) <= 6.0) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "cameras" ? null : { type: "cameras", camIdx: 0 };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
      return;
    }
    for (const t of amongUsRuntime.playerTasks) {
      if (!t.done && Math.hypot(t.x - p.pos.x, t.z - p.pos.z) <= 6.0) {
        if (p.team === "crewmate" || p.role === "jester") {
          amongUsRuntime.popup = { type: "task", taskId: t.id, kind: t.kind, label: t.label, room: t.room };
          if (typeof document !== "undefined") document.exitPointerLock?.();
          syncAmongUsHud();
          return;
        }
      }
    }
  } else if (action === "ability") {
    if (p.role === "scientist" && p.alive) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "vitals" ? null : { type: "vitals" };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
    } else if (p.role === "shapeshifter" && p.alive) {
      if (p.disguisedAsId !== null && amongUsRuntime.clock < p.disguiseUntil) {
        const prevName = amongUsRuntime.actors[p.disguisedAsId]?.colorName.replace(" (YOU)", "") ?? "Crewmate";
        p.disguiseUntil = -1;
        p.disguisedAsId = null;
        recordShapeshiftEvent(p, prevName, true);
        syncAmongUsHud();
      } else if (amongUsRuntime.popup?.type === "morph") {
        amongUsRuntime.popup = null;
        syncAmongUsHud();
      } else if (p.abilityCd <= 0) {
        amongUsRuntime.popup = { type: "morph" };
        if (typeof document !== "undefined") document.exitPointerLock?.();
        syncAmongUsHud();
      }
    } else if (p.role === "phantom" && p.alive && p.abilityCd <= 0) {
      if (amongUsRuntime.clock < p.invisibleUntil) {
        p.invisibleUntil = -1;
        p.abilityCd = 20;
      } else {
        p.invisibleUntil = amongUsRuntime.clock + 12;
        p.abilityCd = 25;
      }
      amongUsRuntime.vfx.push({ kind: "vanish", x: p.pos.x, y: 1.2, z: p.pos.z, color: "#e9d5ff", expiresAt: amongUsRuntime.clock + 1.0 });
      sound.gliderDeploy();
      syncAmongUsHud();
    } else if (p.role === "tracker" && p.alive && p.abilityCd <= 0) {
      const target = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 7.0);
      if (target) {
        amongUsRuntime.trackedBotId = target.id;
        amongUsRuntime.trackedUntil = amongUsRuntime.clock + 25;
        p.abilityCd = 25;
        sound.uiClick();
        useGameStore.getState().pushFeed(`📍 Tracking ${target.colorName} for 25s!`);
        syncAmongUsHud();
      }
    } else if (p.role === "detective" && p.alive) {
      if (amongUsRuntime.popup?.type === "forensics") {
        amongUsRuntime.popup = null;
        syncAmongUsHud();
        return;
      }
      const nearBody = amongUsRuntime.bodies.find((b) => !b.dissolved && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) <= 8.5);
      if (nearBody) {
        amongUsRuntime.popup = {
          type: "forensics",
          report: {
            victimName: nearBody.colorName,
            colorHex: nearBody.colorHex,
            room: nearBody.room,
            ageSec: Math.max(1, Math.round(amongUsRuntime.clock - nearBody.diedAt)),
            killerHint: nearBody.wasDisguised
              ? "Morph slime residue on wound! Killer may have SHAPESHIFTED!"
              : nearBody.viperAcid
                ? "Corrosive Viper Venom detected — Footprints lit!"
                : "Sharp blade strike — Glowing killer footprints lit!",
            visitors: nearBody.visitors.slice(-5),
          },
        };
        if (typeof document !== "undefined") document.exitPointerLock?.();
        syncAmongUsHud();
      }
    } else if (p.role === "guardian_angel" && !p.alive && p.abilityCd <= 0) {
      const friend = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 8.5);
      if (friend) {
        friend.shieldUntil = amongUsRuntime.clock + 6;
        p.abilityCd = 28;
        amongUsRuntime.vfx.push({ kind: "shield", x: friend.pos.x, y: 1.4, z: friend.pos.z, color: "#38bdf8", expiresAt: amongUsRuntime.clock + 1.2 });
        sound.consumableDone("shield");
        useGameStore.getState().pushFeed(`🪽 Shielded ${friend.colorName} for 6s!`);
        syncAmongUsHud();
      }
    } else {
      toggleAmongUsMapPopup();
    }
  } else if (action === "emergency") {
    if (p.team === "impostor" && p.alive) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "sabotage" ? null : { type: "sabotage" };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
    }
  } else if (action === "cam_switch" && typeof extra === "number") {
    if (amongUsRuntime.popup?.type === "cameras") {
      amongUsRuntime.popup = { type: "cameras", camIdx: ((extra % amongUsRuntime.cams.length) + amongUsRuntime.cams.length) % amongUsRuntime.cams.length };
      syncAmongUsHud();
    }
  }
}

export function morphPlayerAs(targetId: number) {
  const p = amongUsRuntime.actors[0];
  if (!p || p.role !== "shapeshifter" || !p.alive) return;
  p.disguisedAsId = targetId;
  p.disguiseUntil = amongUsRuntime.clock + 25;
  p.abilityCd = 22;
  amongUsRuntime.popup = null;
  const targ = amongUsRuntime.actors[targetId];
  const targShort = targ?.colorName.replace(" (YOU)", "") ?? "Crewmate";
  recordShapeshiftEvent(p, targShort, false);
  sound.supplyDropSignal();
  if (targ) useGameStore.getState().pushFeed(`🎭 Shapeshifted into ${targ.colorName} for 25s!`);
  syncAmongUsHud();
}

export function closeAmongUsPopup() {
  amongUsRuntime.popup = null;
  syncAmongUsHud();
}

export function tickAmongUs(dt: number, playerPos: THREE.Vector3) {
  if (!amongUsRuntime.active || amongUsRuntime.winner) return;
  amongUsRuntime.clock += dt;

  if (amongUsRuntime.roleBannerLeft > 0) {
    amongUsRuntime.roleBannerLeft = Math.max(0, amongUsRuntime.roleBannerLeft - dt);
    amongUsRuntime.hudAccum += dt;
    if (amongUsRuntime.hudAccum >= 0.1 || amongUsRuntime.roleBannerLeft <= 0) {
      amongUsRuntime.hudAccum = 0;
      syncAmongUsHud();
    }
    return;
  }

  const p = amongUsRuntime.actors[0];
  if (p) {
    if (amongUsRuntime.pendingPlayerSync) {
      playerPos.x = p.pos.x;
      playerPos.z = p.pos.z;
    } else {
      p.pos.x = THREE.MathUtils.clamp(playerPos.x, -amongUsRuntime.halfW + 1.5, amongUsRuntime.halfW - 1.5);
      p.pos.z = THREE.MathUtils.clamp(playerPos.z, -amongUsRuntime.halfD + 1.5, amongUsRuntime.halfD - 1.5);
      playerPos.x = p.pos.x;
      playerPos.z = p.pos.z;
    }
    const maxKillCd = useGameStore.getState().amongUsKillCd;
    p.killCd = Math.min(maxKillCd, Math.max(0, p.killCd - dt));
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.ventCd = Math.max(0, p.ventCd - dt);
    if (p.ventId !== null && p.role === "engineer") {
      p.ventStayLeft -= dt;
      if (p.ventStayLeft <= 0) {
        p.ventId = null;
        p.ventCd = 20;
      }
    }
    const pr = getAmongUsRoomAt(p.pos.x, p.pos.z).name;
    p.lastRoom = pr;
    p.roomHistory.set(pr, amongUsRuntime.clock);
  }

  if (amongUsRuntime.meeting) {
    const m = amongUsRuntime.meeting;
    if (m.phase === "voting") {
      if (m.discussionLeft > 0) {
        m.discussionLeft = Math.max(0, m.discussionLeft - dt);
      } else {
        m.timer = Math.max(0, m.timer - dt);
      }

      const delivered: number[] = [];
      m.pendingChat.forEach((pc, idx) => {
        pc.wait -= dt;
        if (pc.wait <= 0) {
          m.chat.push({ id: m.chat.length + 1, sender: pc.sender, colorHex: pc.colorHex, text: pc.text });
          delivered.push(idx);
        }
      });
      for (let i = delivered.length - 1; i >= 0; i--) {
        m.pendingChat.splice(delivered[i]!, 1);
      }

      if (m.discussionLeft <= 0) {
        const byShortName = new Map<string, AmongUsActor>();
        let aliveTotal = 0;
        let firstJester: AmongUsActor | undefined;
        let firstNonImp: AmongUsActor | undefined;
        for (const x of amongUsRuntime.actors) {
          if (!x.alive) continue;
          aliveTotal++;
          byShortName.set(x.colorName.replace(" (YOU)", ""), x);
          if (!firstJester && x.role === "jester") firstJester = x;
          if (!firstNonImp && x.team !== "impostor") firstNonImp = x;
        }
        let bestCrewSusId = -1;
        let bestCrewSusW = 1;
        let bestImpFrameId = -1;
        let bestImpFrameW = 1;
        for (const [sid, w] of m.suspectWeights.entries()) {
          const cand = amongUsRuntime.actors[sid];
          if (!cand || !cand.alive) continue;
          if (w > bestCrewSusW) { bestCrewSusW = w; bestCrewSusId = sid; }
          if (cand.team !== "impostor" && w > bestImpFrameW) { bestImpFrameW = w; bestImpFrameId = sid; }
        }
        for (const a of amongUsRuntime.actors) {
          if (!a.alive || a.isPlayer || m.votes.has(a.id)) continue;
          const left = (m.botVoteCds.get(a.id) ?? 5) - dt;
          m.botVoteCds.set(a.id, left);
          if (left <= 0) {
            let voteTarget = -1; // Default smart crewmate behavior: SKIP if no suspicion
            if (a.seenShapeshift && amongUsRuntime.clock - a.seenShapeshift.at < 35) {
              const ss = byShortName.get(a.seenShapeshift.whoColor);
              if (ss) voteTarget = ss.id;
            } else if (a.seenKill && amongUsRuntime.clock - a.seenKill.at < 35) {
              const k = byShortName.get(a.seenKill.killerColor);
              const sVal = k ? (m.suspectWeights.get(k.id) ?? 0) : 0;
              if (k && sVal >= 2) voteTarget = k.id;
            } else if (a.seenVent && amongUsRuntime.clock - a.seenVent.at < 28) {
              const v = byShortName.get(a.seenVent.whoColor);
              if (v) voteTarget = v.id;
            }
            if (voteTarget < 0 && a.team === "crewmate") {
              if (bestCrewSusId >= 0 && bestCrewSusId !== a.id) voteTarget = bestCrewSusId;
              else if (firstJester && Math.random() < 0.08) voteTarget = firstJester.id;
            } else if (a.team === "impostor") {
              if (bestImpFrameId >= 0) {
                voteTarget = bestImpFrameId;
              } else if (firstNonImp && Math.random() < 0.35) {
                voteTarget = firstNonImp.id;
              }
            }
            castAmongUsVote(a.id, voteTarget, aliveTotal);
          }
        }
      }
      if (m.timer <= 0) resolveAmongUsVotes();
    } else {
      m.resultsTimer -= dt;
      if (m.resultsTimer <= 0) {
        const ej = m.ejectedId !== null ? amongUsRuntime.actors[m.ejectedId] : null;
        amongUsRuntime.meeting = null;
        amongUsRuntime.pendingPlayerSync = true;
        amongUsRuntime.meetingCd = 15;
        amongUsRuntime.killGraceLeft = 20;
        const maxKillCd = useGameStore.getState().amongUsKillCd;
        for (const a of amongUsRuntime.actors) {
          a.seenKill = null;
          a.seenVent = null;
          a.seenShapeshift = null;
          a.foundShiftEvidence = null;
          if (a.team === "impostor") a.killCd = Math.min(maxKillCd, Math.max(a.killCd, maxKillCd * 0.7));
        }
        if (ej && ej.role === "jester") {
          finishAmongUsMatch("jester", "JESTER VICTORY!", `${ej.colorName} tricked everyone into voting them out!`);
          return;
        }
        checkWinConditions();
      }
    }
    const meetingHudInt = amongUsRuntime.actors.length > 500 ? 0.35 : 0.15;
    amongUsRuntime.hudAccum += dt;
    if (amongUsRuntime.hudAccum >= meetingHudInt) {
      amongUsRuntime.hudAccum = 0;
      syncAmongUsHud();
    }
    return;
  }

  amongUsRuntime.sabotageCd = Math.max(0, amongUsRuntime.sabotageCd - dt);
  amongUsRuntime.doorCd = Math.max(0, amongUsRuntime.doorCd - dt);
  amongUsRuntime.meetingCd = Math.max(0, amongUsRuntime.meetingCd - dt);
  amongUsRuntime.killGraceLeft = Math.max(0, amongUsRuntime.killGraceLeft - dt);

  for (const door of amongUsRuntime.doors) {
    if (door.closedLeft > 0) {
      door.closedLeft = Math.max(0, door.closedLeft - dt);
      if (door.closedLeft <= 0 && door.box) {
        removeDynamicBox(door.box);
        door.box = null;
      }
    }
  }

  for (const b of amongUsRuntime.bodies) {
    if (b.dissolved) continue;
    if (b.noisemakerLeft > 0) b.noisemakerLeft = Math.max(0, b.noisemakerLeft - dt);
    if (b.viperAcid) {
      b.dissolveLeft -= dt;
      if (b.dissolveLeft <= 0) {
        b.dissolved = true;
        b.noisemakerLeft = 0;
      }
    }
  }

  const st = useGameStore.getState();
  const hiEff = st.amongUsHighEfficiencyMode;
  const eff = st.amongUsEfficiencyMode || hiEff;
  const noReporting = st.amongUsNoReporting;
  const noTasks = st.amongUsNoTasks;
  const maxMeetings = noReporting ? 2 : 1;
  amongUsRuntime.meetingsLeft = Math.max(0, maxMeetings - amongUsRuntime.meetingsUsed);
  const fpInterval = hiEff && amongUsRuntime.actors.length > 500 ? 1.1 : eff && amongUsRuntime.actors.length > 50 ? 0.65 : 0.35;
  const fpLife = eff && amongUsRuntime.actors.length > 50 ? 7.0 : 11.0;
  amongUsRuntime.footprintAccum += dt;
  if (amongUsRuntime.footprintAccum >= fpInterval) {
    amongUsRuntime.footprintAccum = 0;
    for (const a of amongUsRuntime.actors) {
      if (a.alive && a.moving && a.ventId === null && a.team === "impostor") {
        amongUsRuntime.footprints.push({ x: a.pos.x, z: a.pos.z, yaw: a.yaw, colorHex: "#ef4444", expiresAt: amongUsRuntime.clock + fpLife });
        if (hiEff && amongUsRuntime.footprints.length > 240) break;
      }
    }
    if (eff && amongUsRuntime.footprints.length > 240) {
      amongUsRuntime.footprints.splice(0, amongUsRuntime.footprints.length - 240);
    }
  }
  amongUsRuntime.footprints = amongUsRuntime.footprints.filter((f) => f.expiresAt > amongUsRuntime.clock);
  amongUsRuntime.shiftEvidence = amongUsRuntime.shiftEvidence.filter((e) => e.expiresAt > amongUsRuntime.clock);
  amongUsRuntime.vfx = amongUsRuntime.vfx.filter((v) => v.expiresAt > amongUsRuntime.clock);

  // Auto-revert expired Shapeshifter disguises cleanly & drop revert skin evidence!
  for (const act of amongUsRuntime.actors) {
    if (act.alive && act.disguisedAsId !== null && amongUsRuntime.clock >= act.disguiseUntil) {
      const prevName = amongUsRuntime.actors[act.disguisedAsId]?.colorName.replace(" (YOU)", "") ?? "Crewmate";
      act.disguisedAsId = null;
      act.disguiseUntil = -1;
      recordShapeshiftEvent(act, prevName, true);
    }
  }

  if (amongUsRuntime.sabotage) {
    const sab = amongUsRuntime.sabotage;
    if (sab.kind === "reactor" || sab.kind === "o2") {
      sab.timer -= dt;
      if (sab.timer <= 0) {
        finishAmongUsMatch("impostor", "IMPOSTORS VICTORY!", `${sab.kind === "reactor" ? "Reactor Meltdown" : "O2 Depletion"} went critical!`);
        return;
      }
    }
  }

  const tickFrame = Math.floor(amongUsRuntime.clock * 60);
  const effN = amongUsRuntime.actors.length;
  const botBuckets = hiEff
    ? (effN > 5000 ? 6 : effN > 1800 ? 4 : effN > 400 ? 2 : 1)
    : eff
      ? (effN > 4500 ? 3 : effN > 1500 ? 2 : 1)
      : 1;

  // Pre-bin living visible actors, active bodies & shift evidence by room once per frame so up to 10,000 bots simulate cleanly!
  const actorsByRoom = new Map<string, AmongUsActor[]>();
  const roomObjByActor = new Map<number, AmongUsRoom>();
  for (const a of amongUsRuntime.actors) {
    if (!a.alive) continue;
    let r = a.cachedRoom;
    if (!r || !hiEff || effN <= 1000 || botBuckets === 1 || (a.id + tickFrame) % botBuckets === 0) {
      r = getAmongUsRoomAt(a.pos.x, a.pos.z);
      a.cachedRoom = r;
    }
    roomObjByActor.set(a.id, r);
    if (a.ventId === null && amongUsRuntime.clock >= a.invisibleUntil) {
      let arr = actorsByRoom.get(r.id);
      if (!arr) { arr = []; actorsByRoom.set(r.id, arr); }
      arr.push(a);
    }
  }
  const activeBodiesByRoom = new Map<string, AmongUsBody[]>();
  let firstNmBody: AmongUsBody | null = null;
  for (const b of amongUsRuntime.bodies) {
    if (b.dissolved || b.reported) continue;
    if (!firstNmBody && b.noisemakerLeft > 0) firstNmBody = b;
    let bArr = activeBodiesByRoom.get(b.room);
    if (!bArr) { bArr = []; activeBodiesByRoom.set(b.room, bArr); }
    bArr.push(b);
  }
  const shiftEvByRoom = new Map<string, AmongUsShiftEvidence[]>();
  for (const ev of amongUsRuntime.shiftEvidence) {
    let eArr = shiftEvByRoom.get(ev.room);
    if (!eArr) { eArr = []; shiftEvByRoom.set(ev.room, eArr); }
    eArr.push(ev);
  }
  let lonePreyGlobal: { roomId: string; x: number; z: number } | null = null;
  for (const [rId, rList] of actorsByRoom) {
    if (rList.length <= 2) {
      const prey = rList.find((c) => c.team !== "impostor");
      if (prey) {
        lonePreyGlobal = { roomId: rId, x: prey.pos.x, z: prey.pos.z };
        break;
      }
    }
  }

  const crowdThrottle = eff
    ? (effN > 2500 ? 24 : effN > 1000 ? 15 : effN > 220 ? 10 : effN > 60 ? 5 : 1)
    : (effN > 60 ? 3 : 1);
  const sightMod = Math.max(1, Math.round(crowdThrottle / botBuckets));
  const sightFrame = Math.floor(tickFrame / botBuckets);
  const bDt = Math.min(hiEff ? 0.11 : 0.15, dt * botBuckets);
  const firstLivingCrew = amongUsRuntime.actors.find((x) => x.alive && x.team === "crewmate");
  let winDirty = false;
  const maxKillCd = useGameStore.getState().amongUsKillCd;
  // Update Smart AI Bots
  for (const bot of amongUsRuntime.actors) {
    if (bot.isPlayer) continue;
    if (botBuckets > 1 && (bot.id + tickFrame) % botBuckets !== 0) continue;
    bot.killCd = Math.min(maxKillCd, Math.max(0, bot.killCd - bDt));
    bot.abilityCd = Math.max(0, bot.abilityCd - bDt);
    bot.ventCd = Math.max(0, bot.ventCd - bDt);

    if (!bot.alive) {
      if (bot.role === "guardian_angel" && bot.abilityCd <= 0 && firstLivingCrew) {
        firstLivingCrew.shieldUntil = amongUsRuntime.clock + 6;
        bot.abilityCd = 32;
      }
      if (!noTasks && bot.team === "crewmate" && bot.tasksDone < bot.tasksTotal && amongUsRuntime.clock >= bot.pauseUntil) {
        bot.pauseUntil = amongUsRuntime.clock + 28 + Math.random() * 14;
        bot.tasksDone++;
        if (eff) winDirty = true;
        else checkWinConditions();
      }
      continue;
    }

    const curRoom = roomObjByActor.get(bot.id) ?? bot.cachedRoom ?? getAmongUsRoomAt(bot.pos.x, bot.pos.z);
    if (!hiEff || effN <= 1000 || bot.lastRoom !== curRoom.name) {
      bot.lastRoom = curRoom.name;
      bot.lastRoomAt = amongUsRuntime.clock;
      bot.roomHistory.set(curRoom.name, amongUsRuntime.clock);
    } else {
      bot.lastRoomAt = amongUsRuntime.clock;
    }

    const sight = getEffectiveSightDist(bot);
    const sameRoomList = actorsByRoom.get(curRoom.id) ?? [];
    if ((bot.id + sightFrame) % sightMod === 0 && sameRoomList.length > 1) {
      const sampleCap = eff ? Math.min(6, sameRoomList.length) : sameRoomList.length;
      const startOff = eff ? (bot.id * 11 + tickFrame * 3) % sameRoomList.length : 0;
      for (let si = 0; si < sampleCap; si++) {
        const other = sameRoomList[(startOff + si) % sameRoomList.length]!;
        if (other.id === bot.id) continue;
        if (Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z) <= sight * 0.72) {
          const app = getDisplayAppearance(other);
          const last = bot.recentSightings[bot.recentSightings.length - 1];
          if (!last || last.color !== app.colorName || curRoom.name !== last.room) {
            bot.recentSightings.push({ color: app.colorName, room: curRoom.name, at: amongUsRuntime.clock });
            if (bot.recentSightings.length > 5) bot.recentSightings.shift();
          }
        }
      }
    }

    if (bot.pendingReportBody) {
      if (noReporting) {
        bot.pendingReportBody = null;
      } else {
        bot.pendingReportBody.wait -= bDt;
        if (bot.pendingReportBody.wait <= 0) {
          const bObj = amongUsRuntime.bodies.find((x) => x.id === bot.pendingReportBody!.id && !x.dissolved && !x.reported);
          bot.pendingReportBody = null;
          if (bObj) {
            startAmongUsMeeting(bot, "body", bObj);
            return;
          }
        }
      }
    }

    if (
      noReporting &&
      bot.team === "crewmate" &&
      amongUsRuntime.meetingsLeft > 0 &&
      amongUsRuntime.meetingCd <= 0 &&
      !amongUsRuntime.sabotage &&
      (curRoom.id === "cafeteria" || curRoom.id === "lobby")
    ) {
      const hasFreshEvidence =
        (bot.seenKill && amongUsRuntime.clock - bot.seenKill.at < 35) ||
        (bot.seenShapeshift && amongUsRuntime.clock - bot.seenShapeshift.at < 35);
      if (
        hasFreshEvidence &&
        Math.hypot(bot.pos.x - amongUsRuntime.emergencySpot.x, bot.pos.z - amongUsRuntime.emergencySpot.z) <= 8.5
      ) {
        startAmongUsMeeting(bot, "emergency");
        return;
      }
    }

    if (bot.team === "crewmate" && (bot.id + sightFrame) % sightMod === 0) {
      // Crewmate bots also notice leftover Shapeshift skin peel evidence on the floor!
      const evSource = eff ? (shiftEvByRoom.get(curRoom.name) ?? []) : amongUsRuntime.shiftEvidence;
      const evCap = eff ? Math.min(4, evSource.length) : evSource.length;
      for (let ei = 0; ei < evCap; ei++) {
        const ev = evSource[ei]!;
        if (Math.abs(ev.x - bot.pos.x) > 14 || Math.abs(ev.z - bot.pos.z) > 14) continue;
        const dEv = Math.hypot(ev.x - bot.pos.x, ev.z - bot.pos.z);
        if (dEv <= 14) {
          TMP_EYE.set(bot.pos.x, 1.5, bot.pos.z);
          TMP_TGT.set(ev.x, 0.5, ev.z);
          TMP_DIR.copy(TMP_TGT).sub(TMP_EYE).normalize();
          if (dEv < 2.8 || !rayBlocked(TMP_EYE, TMP_DIR, Math.max(0.1, dEv - 0.5))) {
            bot.foundShiftEvidence = { room: ev.room, at: amongUsRuntime.clock };
            if (eff) break;
          }
        }
      }

      if (!noReporting) {
        const bodySource = eff ? (activeBodiesByRoom.get(curRoom.name) ?? []) : amongUsRuntime.bodies;
        const bodyCap = eff ? Math.min(8, bodySource.length) : bodySource.length;
        let rayB = 0;
        for (let bi = 0; bi < bodyCap; bi++) {
          const b = bodySource[bi]!;
          if (b.dissolved || b.reported) continue;
          if (Math.abs(b.x - bot.pos.x) > 28 || Math.abs(b.z - bot.pos.z) > 28) continue;
          const d = Math.hypot(b.x - bot.pos.x, b.z - bot.pos.z);
          if (d <= Math.min(28, sight)) {
            if (eff && d >= 3.2 && rayB >= 3) continue;
            if (d >= 3.2) rayB++;
            TMP_EYE.set(bot.pos.x, 1.5, bot.pos.z);
            TMP_TGT.set(b.x, 1.35, b.z);
            TMP_DIR.copy(TMP_TGT).sub(TMP_EYE).normalize();
            if (d < 3.2 || !rayBlocked(TMP_EYE, TMP_DIR, Math.max(0.1, d - 0.6))) {
              const bodyAge = amongUsRuntime.clock - b.diedAt;
              // Respect the ~5s post-kill report window so kills near bots never instant-report at 0s!
              if (bodyAge < 5.0) {
                bot.yaw = Math.atan2(b.x - bot.pos.x, b.z - bot.pos.z);
                if (!bot.pendingReportBody) {
                  bot.pendingReportBody = { id: b.id, wait: Math.max(0.45, 5.0 - bodyAge) + Math.random() * 0.6 };
                }
                break;
              }
              if (!bot.pendingReportBody) {
                startAmongUsMeeting(bot, "body", b);
                return;
              }
            }
          }
        }
      }
    }

    // Impostor AI Stealth, Stalking, Sabotage & Kill
    if (bot.team === "impostor") {
      if (!amongUsRuntime.sabotage && amongUsRuntime.sabotageCd <= 0 && Math.random() < dt * 0.08) {
        const sabKinds: AmongUsSabotageKind[] = ["lights", "reactor", "o2", "comms"];
        triggerSabotage(sabKinds[Math.floor(Math.random() * sabKinds.length)]!);
      }
      if (bot.role === "shapeshifter" && bot.abilityCd <= 0 && Math.random() < dt * 0.14) {
        const livingNonImps = amongUsRuntime.actors.filter((a) => a.alive && a.team !== "impostor");
        if (livingNonImps.length > 0) {
          const pick = livingNonImps[Math.floor(Math.random() * livingNonImps.length)]!;
          bot.disguisedAsId = pick.id;
          bot.disguiseUntil = amongUsRuntime.clock + 24;
          bot.abilityCd = 28;
          recordShapeshiftEvent(bot, pick.colorName.replace(" (YOU)", ""), false);
        }
      }
      if (amongUsRuntime.killGraceLeft <= 0 && bot.killCd <= 0 && bot.ventId === null) {
        const preyCap = eff ? Math.min(18, sameRoomList.length) : sameRoomList.length;
        const pOff = eff && sameRoomList.length > 0 ? (bot.id * 5 + tickFrame) % sameRoomList.length : 0;
        let prey: AmongUsActor | undefined;
        for (let pi = 0; pi < preyCap; pi++) {
          const a = sameRoomList[(pOff + pi) % sameRoomList.length]!;
          if (a.team !== "impostor" && Math.abs(a.pos.x - bot.pos.x) <= 4.6 && Math.abs(a.pos.z - bot.pos.z) <= 4.6 && Math.hypot(a.pos.x - bot.pos.x, a.pos.z - bot.pos.z) <= 4.6) {
            prey = a;
            break;
          }
        }
        if (prey) {
          const wRadius = amongUsRuntime.sabotage?.kind === "lights" ? 10 : 22;
          let witnesses = 0;
          if (!(bot.disguisedAsId !== null && amongUsRuntime.clock < bot.disguiseUntil)) {
            const wCap = eff ? Math.min(20, sameRoomList.length) : sameRoomList.length;
            for (let wi = 0; wi < wCap; wi++) {
              const w = sameRoomList[wi]!;
              if (w.id !== bot.id && w.id !== prey.id && w.team !== "impostor" && Math.hypot(w.pos.x - bot.pos.x, w.pos.z - bot.pos.z) < wRadius) {
                witnesses++;
                if (witnesses > 0) break;
              }
            }
          }
          if (witnesses === 0 || (bot.disguisedAsId !== null && amongUsRuntime.clock < bot.disguiseUntil)) {
            if (attemptKillActor(bot, prey, eff)) {
              winDirty = true;
              if (bot.role === "phantom" && bot.abilityCd <= 0) {
                bot.invisibleUntil = amongUsRuntime.clock + 10;
                bot.abilityCd = 24;
              }
              const nearV = amongUsRuntime.vents.find((v) => Math.hypot(v.x - bot.pos.x, v.z - bot.pos.z) <= 16);
              if (nearV && nearV.links.length > 0 && Math.random() < 0.7) {
                const destV = amongUsRuntime.vents[nearV.links[Math.floor(Math.random() * nearV.links.length)]!]!;
                bot.pos.set(destV.x, 0, destV.z);
              }
              const farRoom = amongUsRuntime.rooms.find((r) => r.id !== curRoom.id && Math.hypot(r.cx - bot.pos.x, r.cz - bot.pos.z) > 45) ?? amongUsRuntime.rooms[0]!;
              bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, farRoom.id, farRoom.cx, farRoom.cz);
            }
          }
        }
      }
    }

    if (bot.route.length === 0) {
      bot.moving = false;
      // Look around realistically while checking a terminal or room!
      bot.lookSweepPhase += bDt * 1.9;
      if (amongUsRuntime.clock < bot.pauseUntil) {
        const glanceYaw = bot.lookTargetYaw + Math.sin(bot.lookSweepPhase) * 0.85;
        bot.yaw = turnAngleToward(bot.yaw, glanceYaw, 4.5 * bDt);
        continue;
      }
      if (bot.doingTaskAtSpot && !noTasks && bot.team === "crewmate" && bot.tasksDone < bot.tasksTotal) {
        bot.doingTaskAtSpot = false;
        bot.tasksDone++;
        if (eff) winDirty = true;
        else checkWinConditions();
      }
      if (amongUsRuntime.sabotage && bot.team === "crewmate" && (amongUsRuntime.sabotage.kind === "reactor" || amongUsRuntime.sabotage.kind === "o2" || Math.random() < 0.75)) {
        const sab = amongUsRuntime.sabotage;
        const station = amongUsRuntime.sabStations.find((s) => s.kind === sab.kind && ((s.slot === "a" && !sab.fixA) || (s.slot === "b" && !sab.fixB) || sab.kind === "lights" || sab.kind === "comms"));
        if (station) {
          const destRoom = amongUsRuntime.rooms.find((r) => r.name === station.room) ?? curRoom;
          bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, destRoom.id, station.x, station.z);
        }
      }
      if (!noReporting && bot.route.length === 0 && firstNmBody && bot.team === "crewmate") {
        const destRoom = amongUsRuntime.rooms.find((r) => r.name === firstNmBody!.room) ?? curRoom;
        bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, destRoom.id, firstNmBody.x, firstNmBody.z);
      }
      if (bot.route.length === 0 && bot.team === "impostor" && bot.killCd <= 2.5 && lonePreyGlobal) {
        bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, lonePreyGlobal.roomId, lonePreyGlobal.x, lonePreyGlobal.z);
      }
      if (bot.route.length === 0) {
        // Pick an actual Task Terminal or Room Center so bots visit real stations!
        const useTask = amongUsRuntime.allTaskSpots.length > 0 && Math.random() < 0.72;
        if (useTask) {
          const spot = amongUsRuntime.allTaskSpots[Math.floor(Math.random() * amongUsRuntime.allTaskSpots.length)]!;
          const destRoom = amongUsRuntime.rooms.find((r) => r.name === spot.room) ?? curRoom;
          let tx = spot.x;
          let tz = spot.z;
          const tries = hiEff && effN > 1000 ? 1 : 4;
          for (let tri = 0; tri < tries; tri++) {
            const candX = THREE.MathUtils.clamp(spot.x + (Math.random() * 2 - 1) * 2.5, destRoom.x0 + 2.2, destRoom.x1 - 2.2);
            const candZ = THREE.MathUtils.clamp(spot.z + (Math.random() * 2 - 1) * 2.5, destRoom.z0 + 2.2, destRoom.z1 - 2.2);
            if (!collides(candX, candZ, 0.9, 0)) {
              tx = candX;
              tz = candZ;
              break;
            }
          }
          bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, destRoom.id, tx, tz);
          bot.doingTaskAtSpot = bot.team === "crewmate";
        } else {
          const nextRoom = amongUsRuntime.rooms[Math.floor(Math.random() * amongUsRuntime.rooms.length)]!;
          const pad = Math.min(5.0, Math.max(2.2, (nextRoom.x1 - nextRoom.x0) * 0.2));
          let tx = nextRoom.cx;
          let tz = nextRoom.cz;
          const roomTries = hiEff && effN > 1000 ? 1 : 5;
          for (let tri = 0; tri < roomTries; tri++) {
            const cxTry = THREE.MathUtils.lerp(nextRoom.x0 + pad, nextRoom.x1 - pad, Math.random());
            const czTry = THREE.MathUtils.lerp(nextRoom.z0 + pad, nextRoom.z1 - pad, Math.random());
            if (!collides(cxTry, czTry, 1.1, 0)) {
              tx = cxTry;
              tz = czTry;
              break;
            }
          }
          if (!(hiEff && effN > 1000) && collides(tx, tz, 1.0, 0)) {
            tx = nextRoom.cx + 5.5;
            tz = nextRoom.cz + 5.5;
          }
          bot.route = buildWaypointRoute(bot.pos.x, bot.pos.z, curRoom.id, nextRoom.id, tx, tz);
          bot.doingTaskAtSpot = false;
        }
      }
      bot.stuckTimer = 0;
      bot.lastProgressPos.copy(bot.pos);
    }

    const wp = bot.route[0];
    if (wp) {
      const dx = wp.x - bot.pos.x;
      const dz = wp.z - bot.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.6) {
        bot.route.shift();
        if (bot.route.length === 0) {
          bot.pauseUntil = amongUsRuntime.clock + (bot.doingTaskAtSpot ? 6.5 + Math.random() * 5.0 : 2.8 + Math.random() * 2.5);
          bot.lookTargetYaw = bot.yaw;
          if (amongUsRuntime.sabotage && bot.team === "crewmate") {
            const sab = amongUsRuntime.sabotage;
            const hit = amongUsRuntime.sabStations.find((s) => s.kind === sab.kind && Math.hypot(s.x - bot.pos.x, s.z - bot.pos.z) <= 6.2);
            if (hit) fixSabotageSlot(hit.slot);
          }
          if (bot.team === "crewmate" && useGameStore.getState().amongUsVisualTasks && (curRoom.name === "Medbay" || curRoom.name === "Weapons")) {
            bot.visualKind = curRoom.name === "Medbay" ? "medbay" : "weapons";
            bot.visualPulseUntil = amongUsRuntime.clock + 4.5;
          }
        }
      } else {
        bot.moving = true;
        const speedMul = useGameStore.getState().amongUsSpeed || 1;
        const speedVar = 0.88 + ((bot.id * 37) % 27) * 0.01;
        const spd = (amongUsRuntime.clock < bot.invisibleUntil ? 7.8 : 5.8 * speedVar) * speedMul;
        const step = Math.min(dist, spd * bDt);
        const dirX = dx / dist;
        const dirZ = dz / dist;
        // Subtle lateral weave + O(1)-capped soft peer separation so crowds fill the corridor
        const weave = Math.sin(amongUsRuntime.clock * 1.7 + bot.id * 1.9) * 0.28;
        let repX = 0;
        let repZ = 0;
        if (sameRoomList.length > 1) {
          const checkCap = Math.min(hiEff ? 3 : 8, sameRoomList.length);
          const startIdx = (bot.id * 7 + tickFrame * 3) % sameRoomList.length;
          for (let ci = 0; ci < checkCap; ci++) {
            const peer = sameRoomList[(startIdx + ci) % sameRoomList.length]!;
            if (peer.id === bot.id) continue;
            const ox = bot.pos.x - peer.pos.x;
            const oz = bot.pos.z - peer.pos.z;
            const odSq = ox * ox + oz * oz;
            if (odSq > 0.0001 && odSq < 3.4) {
              const od = Math.sqrt(odSq);
              const strength = (1.85 - od) * 0.45;
              repX += (ox / od) * strength;
              repZ += (oz / od) * strength;
            }
          }
          const repLen = Math.hypot(repX, repZ);
          const maxRep = step * 0.55;
          if (repLen > maxRep && repLen > 0.0001) {
            repX = (repX / repLen) * maxRep;
            repZ = (repZ / repLen) * maxRep;
          }
        }
        moveWithCollision(
          bot.pos,
          dirX * step - dirZ * weave * step + repX,
          dirZ * step + dirX * weave * step + repZ,
          0.42,
          0,
        );
        bot.pos.x = THREE.MathUtils.clamp(bot.pos.x, -amongUsRuntime.halfW + 1.5, amongUsRuntime.halfW - 1.5);
        bot.pos.z = THREE.MathUtils.clamp(bot.pos.z, -amongUsRuntime.halfD + 1.5, amongUsRuntime.halfD - 1.5);

        bot.stuckTimer += bDt;
        const stuckCheckInterval = hiEff && effN > 1000 ? 0.75 : 0.38;
        if (bot.stuckTimer >= stuckCheckInterval) {
          const moved = Math.hypot(bot.pos.x - bot.lastProgressPos.x, bot.pos.z - bot.lastProgressPos.z);
          bot.lastProgressPos.copy(bot.pos);
          bot.stuckTimer = 0;
          if (moved < 0.45) {
            // Nudge toward current room's open center and immediately reset route so bots never keep running into walls!
            const safeX = curRoom.id === "cafeteria" || curRoom.id === "lobby" ? curRoom.cx + (bot.pos.x >= curRoom.cx ? 7.5 : -7.5) : curRoom.cx;
            const safeZ = curRoom.id === "cafeteria" || curRoom.id === "lobby" ? curRoom.cz + (bot.pos.z >= curRoom.cz ? 7.5 : -7.5) : curRoom.cz;
            const toCenterD = Math.hypot(safeX - bot.pos.x, safeZ - bot.pos.z);
            if (toCenterD > 1.2) {
              moveWithCollision(bot.pos, ((safeX - bot.pos.x) / toCenterD) * 1.8, ((safeZ - bot.pos.z) / toCenterD) * 1.8, 0.42, 0);
            }
            bot.route = [];
            bot.pauseUntil = amongUsRuntime.clock + 0.15;
          }
        }
        // Subtle natural look-around sway while walking down corridors
        const walkGlance = Math.sin(amongUsRuntime.clock * 1.4 + bot.id) * 0.22;
        bot.yaw = turnAngleToward(bot.yaw, Math.atan2(dx, dz) + walkGlance, 10 * bDt);
      }
    }
  }

  if (winDirty) checkWinConditions();

  const hudInterval = hiEff && effN > 500 ? 0.65 : eff && effN > 1500 ? 0.45 : eff && effN > 100 ? 0.25 : 0.1;
  amongUsRuntime.hudAccum += dt;
  if (amongUsRuntime.hudAccum >= hudInterval) {
    amongUsRuntime.hudAccum = 0;
    syncAmongUsHud();
  }
}

export function syncAmongUsHud() {
  const p = amongUsRuntime.actors[0];
  if (!p) return;

  let tasksDone = 0;
  let tasksTotal = 0;
  let crewAliveCount = 0;
  let impostorAliveCount = 0;
  let totalAliveCount = 0;
  let totalImpostorCount = 0;
  const impostorsSample: AmongUsActor[] = [];
  const topImps: AmongUsActor[] = [];
  let playerKillRank = 1;
  const impCompare = (a: AmongUsActor, b: AmongUsActor) =>
    b.kills - a.kills || (b.isPlayer ? 1 : 0) - (a.isPlayer ? 1 : 0) || (b.alive ? 1 : 0) - (a.alive ? 1 : 0) || a.id - b.id;

  for (const a of amongUsRuntime.actors) {
    if (a.alive) {
      totalAliveCount++;
      if (a.team === "crewmate") crewAliveCount++;
      else if (a.team === "impostor") impostorAliveCount++;
    }
    if (a.team === "impostor") {
      totalImpostorCount++;
      if (p.team === "impostor") {
        if (a.isPlayer || impostorsSample.length < 60) {
          impostorsSample.push(a);
        }
        if (!a.isPlayer && impCompare(a, p) < 0) {
          playerKillRank++;
        }
        if (topImps.length < 8 || impCompare(a, topImps[topImps.length - 1]!) < 0) {
          topImps.push(a);
          topImps.sort(impCompare);
          if (topImps.length > 8) topImps.pop();
        }
      }
    }
    if (a.team === "crewmate") {
      if (a.isPlayer) {
        tasksTotal += amongUsRuntime.playerTasks.length;
        for (const t of amongUsRuntime.playerTasks) {
          if (t.done) tasksDone++;
        }
      } else {
        tasksTotal += a.tasksTotal;
        tasksDone += a.tasksDone;
      }
    }
  }

  let canKillId: number | null = null;
  if (p.alive && p.team === "impostor" && amongUsRuntime.killGraceLeft <= 0 && p.killCd <= 0 && p.ventId === null && amongUsRuntime.clock >= p.invisibleUntil) {
    let bestD = 5.4;
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.isPlayer || a.team === "impostor") continue;
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
      if (d < bestD) { bestD = d; canKillId = a.id; }
    }
  }

  const stHud = useGameStore.getState();
  const maxMeetings = stHud.amongUsNoReporting ? 2 : 1;
  amongUsRuntime.meetingsLeft = Math.max(0, maxMeetings - amongUsRuntime.meetingsUsed);

  let canReportBodyId: number | null = null;
  if (p.alive && !stHud.amongUsNoReporting) {
    let bestD = 7.5;
    for (const b of amongUsRuntime.bodies) {
      if (b.dissolved || b.reported) continue;
      const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
      if (d < bestD) { bestD = d; canReportBodyId = b.id; }
    }
  }

  let canVentId: number | null = p.ventId;
  if (canVentId === null && p.alive && (p.team === "impostor" || p.role === "engineer") && p.ventCd <= 0) {
    for (const v of amongUsRuntime.vents) {
      if (Math.hypot(v.x - p.pos.x, v.z - p.pos.z) <= 5.2) { canVentId = v.id; break; }
    }
  }

  let canFixSabotageSlot: "a" | "b" | null = null;
  if (p.alive && amongUsRuntime.sabotage) {
    for (const s of amongUsRuntime.sabStations) {
      if (s.kind === amongUsRuntime.sabotage.kind && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) <= 6.2) {
        canFixSabotageSlot = s.slot;
        break;
      }
    }
  }

  const canEmergency = p.alive && Math.hypot(p.pos.x - amongUsRuntime.emergencySpot.x, p.pos.z - amongUsRuntime.emergencySpot.z) <= 6.0 && amongUsRuntime.meetingsLeft > 0 && !amongUsRuntime.sabotage && amongUsRuntime.meetingCd <= 0;
  const canAdmin = p.alive && Math.hypot(p.pos.x - amongUsRuntime.adminSpot.x, p.pos.z - amongUsRuntime.adminSpot.z) <= 6.0 && amongUsRuntime.sabotage?.kind !== "comms";
  const canCameras = p.alive && Math.hypot(p.pos.x - amongUsRuntime.camsSpot.x, p.pos.z - amongUsRuntime.camsSpot.z) <= 6.0 && amongUsRuntime.sabotage?.kind !== "comms";

  let canTaskId: number | null = null;
  if (p.ventId === null && (p.team === "crewmate" || p.role === "jester")) {
    for (const t of amongUsRuntime.playerTasks) {
      if (!t.done && Math.hypot(t.x - p.pos.x, t.z - p.pos.z) <= 6.0) { canTaskId = t.id; break; }
    }
  }

  let canTrackId: number | null = null;
  if (p.alive && p.role === "tracker" && p.abilityCd <= 0) {
    const t = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 7.0);
    if (t) canTrackId = t.id;
  }

  let canInspectBodyId: number | null = null;
  if (p.alive && p.role === "detective") {
    const b = amongUsRuntime.bodies.find((x) => !x.dissolved && Math.hypot(x.x - p.pos.x, x.z - p.pos.z) <= 8.5);
    if (b) canInspectBodyId = b.id;
  }

  let canProtectId: number | null = null;
  if (!p.alive && p.role === "guardian_angel" && p.abilityCd <= 0) {
    const f = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 8.5);
    if (f) canProtectId = f.id;
  }

  let nearbyPrompt: string | null = null;
  if (canFixSabotageSlot) nearbyPrompt = "[F] REPAIR SABOTAGE";
  else if (canReportBodyId !== null) nearbyPrompt = "[R] REPORT DEAD BODY";
  else if (canEmergency) nearbyPrompt = `[F] CALL EMERGENCY MEETING (${amongUsRuntime.meetingsLeft} left)`;
  else if (canTaskId !== null) nearbyPrompt = `[F] OPEN TASK: ${amongUsRuntime.playerTasks.find((t) => t.id === canTaskId)?.label ?? "Task"}`;
  else if (canAdmin) nearbyPrompt = "[F] OPEN ADMIN MAP";
  else if (canCameras) nearbyPrompt = "[F] OPEN SECURITY CAMS";
  else if (canVentId !== null) nearbyPrompt = p.ventId !== null ? "[V] EXIT VENT" : "[V] ENTER VENT";

  const trackedActor = amongUsRuntime.trackedBotId !== null && amongUsRuntime.clock < amongUsRuntime.trackedUntil ? amongUsRuntime.actors[amongUsRuntime.trackedBotId] : null;
  const trackedTarget = trackedActor && trackedActor.alive
    ? {
        name: trackedActor.colorName,
        colorHex: trackedActor.colorHex,
        room: getAmongUsRoomAt(trackedActor.pos.x, trackedActor.pos.z).name,
        dist: Math.round(Math.hypot(trackedActor.pos.x - p.pos.x, trackedActor.pos.z - p.pos.z)),
        angle: Math.atan2(trackedActor.pos.x - p.pos.x, trackedActor.pos.z - p.pos.z),
        left: Math.ceil(amongUsRuntime.trackedUntil - amongUsRuntime.clock),
      }
    : null;

  const hiEff = stHud.amongUsHighEfficiencyMode;
  const eff = stHud.amongUsEfficiencyMode || hiEff;
  const commsJammed = amongUsRuntime.sabotage?.kind === "comms";
  const roomCountMap = new Map<string, number>();
  const camOccupants: { name: string; colorHex: string }[][] = amongUsRuntime.cams.map(() => []);
  const checkCamsNow = !hiEff || amongUsRuntime.actors.length <= 500 || amongUsRuntime.popup?.type === "cameras";
  if (!commsJammed) {
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.ventId !== null) continue;
      const rId = (hiEff && a.cachedRoom ? a.cachedRoom : getAmongUsRoomAt(a.pos.x, a.pos.z)).id;
      roomCountMap.set(rId, (roomCountMap.get(rId) ?? 0) + 1);
      if (checkCamsNow && amongUsRuntime.clock >= a.invisibleUntil) {
        for (let ci = 0; ci < amongUsRuntime.cams.length; ci++) {
          const c = amongUsRuntime.cams[ci]!;
          if (Math.hypot(a.pos.x - c.x, a.pos.z - c.z) <= c.radius) {
            const app = getDisplayAppearance(a);
            camOccupants[ci]!.push({ name: app.name, colorHex: app.colorHex });
          }
        }
      }
    }
  }
  const deadRooms = new Set<string>();
  const recentDeadIds = new Set<number>();
  for (const b of amongUsRuntime.bodies) {
    if (b.dissolved) continue;
    deadRooms.add(b.room);
    if (amongUsRuntime.clock - b.diedAt < 14) recentDeadIds.add(b.victimId);
  }
  const adminRooms = amongUsRuntime.rooms.map((r) => ({
    name: r.name,
    count: commsJammed ? 0 : (roomCountMap.get(r.id) ?? 0),
    hasDead: !commsJammed && deadRooms.has(r.name),
  }));

  const cameras = amongUsRuntime.cams.map((c, ci) => ({
    name: c.name,
    x: c.x,
    z: c.z,
    occupants: camOccupants[ci] ?? [],
  }));

  const impostorPartners = p.team === "impostor"
    ? impostorsSample.map((a) => ({
        id: a.id,
        name: a.colorName,
        colorHex: a.colorHex,
        roleName: AMONGUS_ROLE_INFO[a.role].name,
        isSelf: a.isPlayer,
      }))
    : [];

  const impostorLeaderboard = p.team === "impostor"
    ? topImps.map((a, idx) => ({
        id: a.id,
        rank: idx + 1,
        name: a.colorName,
        colorHex: a.colorHex,
        roleName: AMONGUS_ROLE_INFO[a.role].name,
        kills: a.kills,
        alive: a.alive,
        isSelf: a.isPlayer,
      }))
    : [];
  if (p.team === "impostor" && !impostorLeaderboard.some((r) => r.isSelf)) {
    impostorLeaderboard.push({
      id: p.id,
      rank: playerKillRank,
      name: p.colorName,
      colorHex: p.colorHex,
      roleName: AMONGUS_ROLE_INFO[p.role].name,
      kills: p.kills,
      alive: p.alive,
      isSelf: true,
    });
  }

  const curRoomObj = getAmongUsRoomAt(p.pos.x, p.pos.z);
  const disguiseTarget = p.disguisedAsId !== null && amongUsRuntime.clock < p.disguiseUntil ? amongUsRuntime.actors[p.disguisedAsId] : null;
  const hudState: AmongUsHudState = {
    arena: amongUsRuntime.arena,
    role: p.role,
    team: p.team,
    playerColorName: p.colorName.replace(" (YOU)", ""),
    playerColorHex: p.colorHex,
    alive: p.alive,
    roleBannerLeft: amongUsRuntime.roleBannerLeft,
    impostorPartners,
    impostorLeaderboard,
    totalImpostorCount,
    playerNormX: THREE.MathUtils.clamp((p.pos.x + amongUsRuntime.halfW) / (amongUsRuntime.halfW * 2), 0, 1),
    playerNormZ: THREE.MathUtils.clamp((p.pos.z + amongUsRuntime.halfD) / (amongUsRuntime.halfD * 2), 0, 1),
    currentRoom: curRoomObj.name,
    killCd: p.killCd,
    killGraceLeft: amongUsRuntime.killGraceLeft,
    abilityCd: p.abilityCd,
    abilityActiveLeft: p.role === "phantom" ? Math.max(0, p.invisibleUntil - amongUsRuntime.clock) : p.role === "shapeshifter" && disguiseTarget ? Math.max(0, p.disguiseUntil - amongUsRuntime.clock) : 0,
    ventInside: p.ventId !== null,
    ventCd: p.ventCd,
    ventStayLeft: p.ventStayLeft,
    sabotageCd: amongUsRuntime.sabotageCd,
    doorCd: amongUsRuntime.doorCd,
    meetingsLeft: amongUsRuntime.meetingsLeft,
    meetingCd: amongUsRuntime.meetingCd,
    noReporting: stHud.amongUsNoReporting,
    noTasks: stHud.amongUsNoTasks,
    disguisedAs: disguiseTarget ? { name: disguiseTarget.colorName, colorName: disguiseTarget.colorName, colorHex: disguiseTarget.colorHex } : null,
    trackedTarget,
    tasks: amongUsRuntime.playerTasks.map((t) => ({ ...t })),
    globalTasksDone: tasksDone,
    globalTasksTotal: tasksTotal,
    sabotage: amongUsRuntime.sabotage ? { ...amongUsRuntime.sabotage } : null,
    lightsOut: amongUsRuntime.sabotage?.kind === "lights",
    commsJammed,
    bodies: amongUsRuntime.bodies
      .filter((b) => !b.dissolved && (!eff || amongUsRuntime.actors.length <= 100 || b.noisemakerLeft > 0))
      .slice(0, eff ? 24 : 9999)
      .map((b) => ({
        id: b.id,
        colorName: b.colorName,
        colorHex: b.colorHex,
        room: b.room,
        x: b.x,
        z: b.z,
        stage: !b.viperAcid ? "fresh" : b.dissolveLeft > 7.5 ? "dissolving" : "skeleton",
        dissolveLeft: b.dissolveLeft,
        noisemakerLeft: b.noisemakerLeft,
      })),
    meeting: amongUsRuntime.meeting
      ? {
          reason: amongUsRuntime.meeting.reason,
          callerName: amongUsRuntime.meeting.callerName,
          callerColorHex: amongUsRuntime.meeting.callerColorHex,
          bodyColorName: amongUsRuntime.meeting.bodyColorName,
          bodyColorHex: amongUsRuntime.meeting.bodyColorHex,
          bodyRoom: amongUsRuntime.meeting.bodyRoom,
          timer: Math.ceil(amongUsRuntime.meeting.timer),
          discussionLeft: Math.ceil(amongUsRuntime.meeting.discussionLeft),
          phase: amongUsRuntime.meeting.phase,
          chat: [...amongUsRuntime.meeting.chat],
          participants: amongUsRuntime.actors.map((a) => ({
            id: a.id,
            name: a.colorName,
            colorName: a.colorName.replace(" (YOU)", ""),
            colorHex: a.colorHex,
            alive: a.alive,
            hasVoted: amongUsRuntime.meeting!.votes.has(a.id),
            votedFor: amongUsRuntime.meeting!.phase === "results" ? (amongUsRuntime.meeting!.votes.get(a.id) ?? null) : null,
          })),
          playerVoted: amongUsRuntime.meeting.votes.get(0) ?? null,
          ejectText: amongUsRuntime.meeting.ejectText,
        }
      : null,
    popup: amongUsRuntime.popup,
    nearbyPrompt,
    canKillId,
    canReportBodyId,
    canVentId,
    canTaskId,
    canFixSabotageSlot,
    canEmergency,
    canAdmin,
    canCameras,
    canTrackId,
    canInspectBodyId,
    canProtectId,
    vitals:
      eff && amongUsRuntime.actors.length > 100 && amongUsRuntime.popup?.type !== "vitals" && amongUsRuntime.popup?.type !== "morph"
        ? []
        : amongUsRuntime.actors.map((a) => ({
            id: a.id,
            name: a.colorName,
            colorName: a.colorName.replace(" (YOU)", ""),
            colorHex: a.colorHex,
            alive: a.alive,
            recentlyDead: !a.alive && recentDeadIds.has(a.id),
          })),
    adminRooms,
    cameras,
    crewAliveCount,
    impostorAliveCount,
    winnerBanner: amongUsRuntime.winner,
  };

  useGameStore.setState({
    amongUsState: hudState,
    prompt: nearbyPrompt,
    alive: totalAliveCount,
  });
}
