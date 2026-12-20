import type { Box, ChestSpot, Lamp, Neon, Poi } from "./world";

export const MEGA_SIZE = 5000;
export const MEGA_HALF = MEGA_SIZE / 2; // 2500m -> 5x5 km arena

export const MEGA_TRANSIT_LANES = [-1450, -720, 0, 720, 1450] as const;

export type MegaBiomeId = "volcano" | "moon" | "alpine" | "desert" | "venice" | "highway";
/** 0 = land, 1 = molten lava pit, 2 = frozen ice lake, 3 = navigable canal / reservoir water */
export type MegaSurface = 0 | 1 | 2 | 3;

export type MegaTerrain = {
  half: number;
  step: number;
  cols: number;
  heights: Float32Array;
  /** 0=grassland/highway, 1=volcano basalt, 2=moon regolith, 3=alpine snow, 4=desert canyon, 5=venice stone/plaza */
  biome: Uint8Array;
  surface: Uint8Array;
};

export type MegaTree = {
  x: number;
  y: number;
  z: number;
  s: number;
  kind: "pine" | "burnt" | "palm" | "cactus";
};

function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 1442695041;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridged(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(smoothNoise(x * freq, z * freq) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Organic caldera lava boundary radius at `(x, z)` so shoreline is ragged and natural. */
function volcanoLavaDist(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  const wobble = Math.sin(ang * 5 + 0.6) * 18 + Math.cos(ang * 9 - 1.1) * 11 + fbm(x * 0.008, z * 0.008, 2) * 24;
  return Math.hypot(x, z) + wobble;
}

export function megaBiomeAt(x: number, z: number): { id: MegaBiomeId; label: string } {
  const wx = x + fbm(x * 0.0014 + 3.1, z * 0.0014 - 1.7, 2) * 150;
  const wz = z + fbm(x * 0.0014 - 4.2, z * 0.0014 + 5.4, 2) * 150;
  if (Math.hypot(x, z) <= 585 + fbm(x * 0.006, z * 0.006, 2) * 55) return { id: "volcano", label: "🌋 Volcanic Caldera" };
  if (wx < -580 && wz < -580) return { id: "moon", label: "🌙 Orbital Moon Base (0.5g)" };
  if (wx > 580 && wz < -580) return { id: "alpine", label: "🏔️ Alpine Glacier" };
  if (wx < -580 && wz > 580) return { id: "desert", label: "🏜️ Desert Canyon Base" };
  if (wx > 580 && wz > 580) return { id: "venice", label: "🌊 Flooded Cyber-Venice" };
  return { id: "highway", label: "🛣️ Cross-Biome Highlands" };
}

/** True when standing directly in the glowing molten lava inside the central Volcanic Caldera. */
export function isInMegaLava(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r < 68 || r > 375) return false;
  if (volcanoLavaDist(x, z) > 352) return false;
  // Core Citadel island & 4 cross-caldera bridges sit safely above y = 1.35
  if (y > 1.35) return false;
  return true;
}

export function megaTerrainHeightAt(t: MegaTerrain, x: number, z: number): number {
  const gx = (x + t.half) / t.step;
  const gz = (z + t.half) / t.step;
  if (gx < 0 || gz < 0 || gx >= t.cols - 1 || gz >= t.cols - 1) return 0;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const c = t.cols;
  const i00 = iz * c + ix;
  const h00 = t.heights[i00]!;
  const h10 = t.heights[i00 + 1]!;
  const h01 = t.heights[i00 + c]!;
  const h11 = t.heights[i00 + c + 1]!;
  const h0 = h00 + (h10 - h00) * fx;
  const h1 = h01 + (h11 - h01) * fx;
  return h0 + (h1 - h0) * fz;
}

export function megaSurfaceAt(t: MegaTerrain, x: number, z: number): MegaSurface {
  const ix = Math.max(0, Math.min(t.cols - 1, Math.round((x + t.half) / t.step)));
  const iz = Math.max(0, Math.min(t.cols - 1, Math.round((z + t.half) / t.step)));
  return t.surface[iz * t.cols + ix]! as MegaSurface;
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

// Irregular organic Cyber-Venice lagoon islands (multi-lobed via phase/harmonics)
const VENICE_ISLANDS: readonly { x: number; z: number; rx: number; rz: number; seed: number; h: number }[] = [
  { x: 1450, z: 1450, rx: 145, rz: 135, seed: 1.1, h: 2.8 },
  { x: 1200, z: 1180, rx: 115, rz: 96, seed: 2.4, h: 2.7 },
  { x: 1720, z: 1180, rx: 118, rz: 108, seed: 3.7, h: 2.8 },
  { x: 1200, z: 1740, rx: 110, rz: 114, seed: 4.9, h: 2.7 },
  { x: 1780, z: 1740, rx: 128, rz: 118, seed: 6.2, h: 3.1 },
  { x: 1450, z: 1120, rx: 95, rz: 82, seed: 7.4, h: 2.6 },
  { x: 1450, z: 1780, rx: 98, rz: 88, seed: 8.6, h: 2.6 },
  { x: 1120, z: 1450, rx: 86, rz: 95, seed: 9.8, h: 2.6 },
  { x: 1780, z: 1450, rx: 92, rz: 104, seed: 11.1, h: 2.8 },
  { x: 960, z: 960, rx: 96, rz: 84, seed: 12.4, h: 2.6 },
  { x: 2040, z: 1360, rx: 105, rz: 122, seed: 13.7, h: 3.4 },
  { x: 2020, z: 1960, rx: 118, rz: 108, seed: 14.9, h: 3.2 },
  { x: 1020, z: 2020, rx: 112, rz: 96, seed: 16.3, h: 2.9 },
  { x: 1520, z: 2120, rx: 120, rz: 86, seed: 17.5, h: 2.9 },
];

const MOON_CRATERS: readonly [number, number, number, number][] = [
  [-1820, -1680, 128, 9.5],
  [-1080, -1120, 108, 8.2],
  [-1850, -1080, 95, 7.6],
  [-1120, -1780, 106, 8.8],
  [-2120, -1420, 118, 9.4],
  [-1450, -2120, 112, 9.0],
  [-920, -1480, 86, 6.8],
  [-1640, -860, 88, 7.2],
  [-2080, -2060, 136, 11.2],
  [-860, -2060, 98, 7.8],
];

function buildMegaTerrain(): MegaTerrain {
  const step = 20;
  const cols = Math.floor(MEGA_SIZE / step) + 1; // 251x251
  const heights = new Float32Array(cols * cols);
  const biome = new Uint8Array(cols * cols);
  const surface = new Uint8Array(cols * cols);

  for (let iz = 0; iz < cols; iz++) {
    const z = -MEGA_HALF + iz * step;
    for (let ix = 0; ix < cols; ix++) {
      const x = -MEGA_HALF + ix * step;
      const idx = iz * cols + ix;

      // Domain warp for completely organic, non-boxy coastlines & biome transitions
      const wx = x + fbm(x * 0.0014 + 3.1, z * 0.0014 - 1.7, 2) * 150;
      const wz = z + fbm(x * 0.0014 - 4.2, z * 0.0014 + 5.4, 2) * 150;

      const dLava = volcanoLavaDist(x, z);
      const dVolcanoOuter = Math.hypot(x, z) + fbm(x * 0.004, z * 0.004, 3) * 60;

      // Weights for each quadrant biome
      const wMoon = smoothstep(-420, -760, wx) * smoothstep(-420, -760, wz);
      const wAlpine = smoothstep(420, 760, wx) * smoothstep(-420, -760, wz);
      const wDesert = smoothstep(-420, -760, wx) * smoothstep(420, 760, wz);
      const wVenice = smoothstep(420, 760, wx) * smoothstep(420, 760, wz);
      const wVolcano = 1 - smoothstep(440, 660, dVolcanoOuter);

      // Base rolling highlands / grasslands
      let h = 1.1 + fbm(x * 0.0022, z * 0.0022, 3) * 2.4 + ridged(x * 0.005, z * 0.005, 2) * 1.4;
      let bTag = 0;
      let sTag: MegaSurface = 0;

      // 1. Orbital Moon Base (NW): regolith hills + irregular bowled craters
      if (wMoon > 0.01) {
        let mh = 1.6 + fbm(x * 0.0032 + 9, z * 0.0032 - 4, 3) * 3.4;
        for (const [cx, cz, cr, ch] of MOON_CRATERS) {
          const ang = Math.atan2(z - cz, x - cx);
          const dist = Math.hypot(x - cx, z - cz) + Math.sin(ang * 4 + cx) * (cr * 0.1) + fbm(x * 0.012, z * 0.012, 2) * (cr * 0.12);
          if (dist < cr * 1.45) {
            const u = dist / cr;
            if (u < 0.78) {
              // Concave sunken bowl
              const bowl = (1 - (u / 0.78) * (u / 0.78)) * (ch * 0.45);
              mh -= bowl;
            } else {
              // Raised irregular ejecta rim peaking near u = 1.0
              const rim = Math.exp(-Math.pow((u - 1.0) / 0.22, 2)) * ch;
              mh += rim;
            }
          }
        }
        // Flatten central Moon Base & Lunar Starport Runway plateaus
        const dHub = Math.hypot(x + 1450, z + 1450);
        const flatHub = 1 - smoothstep(130, 260, dHub);
        const dRunway = Math.max(Math.abs(x + 1780) - 140, Math.abs(z + 1150) - 42);
        const flatRunway = 1 - smoothstep(0, 65, dRunway);
        const flat = Math.max(flatHub, flatRunway);
        mh = mh * (1 - flat) + 1.6 * flat;
        h = h * (1 - wMoon) + mh * wMoon;
        if (wMoon > 0.45) bTag = 2;
      }

      // 2. Alpine Glacier (NE): sculpted mountain ridges + Frozen Mirror Lake
      if (wAlpine > 0.01) {
        const ridge = ridged(x * 0.0024 + 1.7, z * 0.0024 - 2.3, 4);
        const slopeBoost = smoothstep(750, 2150, Math.hypot(x - 600, z + 600));
        let ah = 1.4 + ridge * (10 + slopeBoost * 22) + fbm(x * 0.006, z * 0.006, 2) * 2.2;
        // Summit Lodge & Ridge Overlook flattened pads atop mountains
        const dSummit = Math.hypot(x - 1640, z + 1640);
        const flatSummit = 1 - smoothstep(55, 130, dSummit);
        ah = ah * (1 - flatSummit) + 14.5 * flatSummit;

        // Frozen Mirror Lake basin (irregular kidney shoreline)
        const lx = (x - 1320) / 185;
        const lz = (z + 1240 + Math.sin(x * 0.012) * 32) / 140;
        const lakeD = Math.hypot(lx, lz) + fbm(x * 0.009, z * 0.009, 2) * 0.22;
        if (lakeD < 1.18) {
          const shore = smoothstep(0.84, 1.18, lakeD);
          ah = -2.2 * (1 - shore) + ah * shore;
          if (lakeD < 0.96 && wAlpine > 0.5) sTag = 2; // Frozen ice sheet at y=0.25 over -2.2m bed
        }
        h = h * (1 - wAlpine) + ah * wAlpine;
        if (wAlpine > 0.45) bTag = 3;
      }

      // 3. Desert Canyon & Mega Dam (SW): stepped red-rock mesas + winding gorge + Dam Reservoir
      if (wDesert > 0.01) {
        const rawMesa = fbm(x * 0.0021 - 5.2, z * 0.0021 + 2.8, 3) * 0.5 + 0.5;
        // Stepped sandstone strata quantization
        const steps = 4;
        const strata = Math.floor(rawMesa * steps) + smoothstep(0.18, 0.82, (rawMesa * steps) % 1);
        let dh = 0.9 + (strata / steps) * 16 + ridged(x * 0.0045, z * 0.0045, 2) * 3.5;

        // Winding canyon gorge running N-S past (-1450, 960 -> 1420)
        const gorgeCenter = -1450 + Math.sin(z * 0.0045) * 115;
        const gorgeDist = Math.abs(x - gorgeCenter);
        if (z > 650 && z < 1600 && gorgeDist < 245) {
          const gSlope = smoothstep(105, 245, gorgeDist);
          dh = Math.min(dh, 0.8 + gSlope * dh);
        }

        // Flatten Area 52 Airfield plateau
        const dA52 = Math.max(Math.abs(x + 1350) - 210, Math.abs(z - 1700) - 110);
        const flatA52 = 1 - smoothstep(0, 75, dA52);
        dh = dh * (1 - flatA52) + 1.2 * flatA52;

        // Dam Reservoir north of Concrete Mega Dam (z < 1162)
        const resWarp = fbm(x * 0.008, z * 0.008, 2) * 35;
        const resEdge = Math.max(Math.abs(x + 1450) - (195 + resWarp), z - 1158, 760 + resWarp - z);
        if (resEdge < 50 && z < 1170) {
          const shore = smoothstep(-20, 50, resEdge);
          dh = -2.5 * (1 - shore) + dh * shore;
          if (resEdge < 12 && wDesert > 0.5) sTag = 3; // Turquoise reservoir water
        }

        h = h * (1 - wDesert) + dh * wDesert;
        if (wDesert > 0.45) bTag = 4;
      }

      // 4. Flooded Cyber-Venice (SE): irregular organic lagoon + 14 sculpted islands
      if (wVenice > 0.01) {
        let islandMask = 0;
        let islandTargetH = 2.6;
        for (const isl of VENICE_ISLANDS) {
          const ang = Math.atan2(z - isl.z, x - isl.x);
          const radWarp =
            1 +
            0.22 * Math.sin(ang * 3 + isl.seed) +
            0.13 * Math.cos(ang * 5 - isl.seed * 1.4) +
            fbm(x * 0.012 + isl.seed, z * 0.012, 2) * 0.14;
          const d = Math.hypot((x - isl.x) / (isl.rx * radWarp), (z - isl.z) / (isl.rz * radWarp));
          const m = 1 - smoothstep(0.76, 1.06, d);
          if (m > islandMask) {
            islandMask = m;
            islandTargetH = isl.h;
          }
        }
        const vh = -2.4 * (1 - islandMask) + islandTargetH * islandMask;
        h = h * (1 - wVenice) + vh * wVenice;
        if (wVenice > 0.5) {
          bTag = 5;
          if (islandMask < 0.28) sTag = 3; // Navigable canal water at y = 0.0 over -2.4m bed
        }
      }

      // 5. Cross-Biome Expressways & Outer Ring (carved cleanly into land corridors; skips lava/canals)
      if (sTag === 0 && dLava > 395) {
        const dAxis = Math.min(Math.abs(x), Math.abs(z));
        const dRing = Math.min(Math.abs(Math.abs(x) - 1450), Math.abs(Math.abs(z) - 1450));
        const roadDist = Math.min(dAxis, dRing);
        if (roadDist < 34) {
          const shoulder = smoothstep(11, 34, roadDist);
          const roadY = 0.45;
          h = roadY * (1 - shoulder) + h * shoulder;
          if (roadDist < 12) bTag = 6; // Painted asphalt road surface
        }
      }

      // 6. Central Volcanic Caldera (0, 0) — overrides center cleanly with deep lava pit & jagged obsidian rim
      if (wVolcano > 0.01) {
        const rCenter = Math.hypot(x, z);
        let vh = h;
        if (rCenter < 68) {
          // Central Citadel rocky mound rising safely above lava
          vh = 0.35;
        } else if (dLava < 358) {
          // Depressed pit bed (-2.4m) so animated Lava surface at y = -0.15 NEVER z-fights!
          const bowlEdge = smoothstep(320, 358, dLava);
          vh = -2.4 * (1 - bowlEdge) + 1.5 * bowlEdge;
          if (dLava < 348) sTag = 1;
        } else {
          // Jagged multi-peaked irregular Caldera rim ridge
          const rimBell = Math.exp(-Math.pow((dLava - 435) / 72, 2));
          const crag = ridged(x * 0.011, z * 0.011, 3);
          let rimH = 2.2 + rimBell * (6 + crag * 12.5);
          // 4 bridge & highway passes carved cleanly through N/S/E/W rim
          const passDist = Math.min(Math.abs(x), Math.abs(z));
          if (passDist < 26) {
            const cut = 1 - smoothstep(12, 26, passDist);
            rimH = rimH * (1 - cut) + 2.4 * cut;
          }
          vh = rimH;
        }
        h = h * (1 - wVolcano) + vh * wVolcano;
        if (wVolcano > 0.48) bTag = 1;
      }

      heights[idx] = h;
      biome[idx] = bTag;
      surface[idx] = sTag;
    }
  }

  return { half: MEGA_HALF, step, cols, heights, biome, surface };
}

function buildMega() {
  const rnd = seeded(20265505);
  const terrain = buildMegaTerrain();
  const hAt = (x: number, z: number) => megaTerrainHeightAt(terrain, x, z);

  const boxes: Box[] = [];
  const neon: Neon[] = [];
  const lamps: Lamp[] = [];
  const chests: ChestSpot[] = [];
  const tops: { x: number; z: number; y: number }[] = [];
  const pads: { x: number; z: number }[] = [];
  const vehicleSpots: { x: number; z: number; yaw: number }[] = [];
  const trees: MegaTree[] = [];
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

  /** Add a building embedded cleanly into uneven terrain (-3m foundation skirt up to surfaceY + h). */
  const groundedBox = (x: number, z: number, w: number, d: number, h: number, color: string, kind: Box["kind"] = "building") => {
    const gy = Math.max(0, hAt(x, z));
    add({ x, z, w, d, h: h + 3, y0: gy - 3, kind, color });
    return gy + h;
  };

  const stairs = (x: number, z: number, dx: number, dz: number, top: number, base: number, sw = 3.6, color = "#475569") => {
    const rise = 0.45;
    const run = 0.72;
    const steps = Math.max(1, Math.floor((top - base) / rise));
    for (let s = 0; s < steps; s++) {
      const t = top - (s + 1) * rise;
      const cx = x + dx * (s + 0.5) * run;
      const cz = z + dz * (s + 0.5) * run;
      add({ x: cx, z: cz, w: dx ? run : sw, d: dz ? run : sw, h: 0.45, y0: t - 0.45, kind: "step", color });
    }
  };

  const bridge = (x0: number, z0: number, x1: number, z1: number, top: number, color: string, nc: string, bw = 5) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const w = alongX ? len : bw;
    const d = alongX ? bw : len;
    add({ x: cx, z: cz, w, d, h: 0.75, y0: top - 0.75, kind: "floor", color });
    // Guardrails & pillars
    for (const s of [-1, 1] as const) {
      if (alongX) {
        add({ x: cx, z: cz + s * (bw / 2 - 0.12), w: len, d: 0.22, h: 0.85, y0: top, kind: "wall", color: "#475569" });
      } else {
        add({ x: cx + s * (bw / 2 - 0.12), z: cz, w: 0.22, d: len, h: 0.85, y0: top, kind: "wall", color: "#475569" });
      }
    }
    const posts = Math.max(2, Math.floor(len / 48));
    for (let p = 1; p < posts; p++) {
      const f = p / posts;
      add({ x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, w: 1.4, d: 1.4, h: top + 3, y0: -3, kind: "wall", color: "#334155" });
    }
    if (nc) {
      neon.push({ x: cx, y: top + 0.9, z: cz, w: alongX ? len : 0.24, h: 0.16, d: alongX ? 0.24 : len, color: nc });
    }
  };

  const addChest = (x: number, z: number, y?: number) => {
    const cy = y ?? Math.max(0.1, hAt(x, z));
    chests.push({ x, z, y: cy, rot: rnd() * Math.PI * 2 });
  };

  const addRock = (x: number, z: number, w: number, h: number, d: number, color: string, baseOffset = 0) => {
    const surf = megaSurfaceAt(terrain, x, z);
    if (surf === 1 || surf === 3) return;
    const gy = Math.max(0, hAt(x, z)) + baseOffset;
    add({ x, z, w, h, d, y0: gy - h * 0.2, kind: "rock", color });
  };

  // =========================================================================
  // 1. VOLCANIC CALDERA & CORE CITADEL (CENTER: 0, 0)
  // =========================================================================
  add({ x: 0, z: 0, w: 120, d: 120, h: 10, y0: -2, kind: "building", color: "#27272a" });
  add({ x: 0, z: 0, w: 126, d: 126, h: 0.7, y0: 7.4, kind: "floor", color: "#3f3f46" });
  neon.push({ x: 0, y: 8.2, z: 62.5, w: 124, h: 0.32, d: 0.32, color: "#fb923c" });
  neon.push({ x: 0, y: 8.2, z: -62.5, w: 124, h: 0.32, d: 0.32, color: "#fb923c" });
  for (const [tx, tz] of [[-46, -46], [46, -46], [-46, 46], [46, 46]] as const) {
    add({ x: tx, z: tz, w: 18, d: 18, h: 16, y0: 8, kind: "tower", color: "#18181b" });
    tops.push({ x: tx, z: tz, y: 24 });
    addChest(tx, tz, 24);
  }
  add({ x: 0, z: 0, w: 30, d: 30, h: 14, y0: 8, kind: "tower", color: "#292524" });
  tops.push({ x: 0, z: 0, y: 22 });
  stairs(0, 15, 0, 1, 22, 8, 4.5, "#57534e");
  addChest(-12, -12, 8.1);
  addChest(12, 12, 8.1);
  addChest(0, 0, 22);
  closeGroup();

  // 4 Steel Cross-Caldera Bridges spanning over the sunken molten lava pit
  bridge(-395, 0, -60, 0, 2.8, "#334155", "#f97316", 18);
  bridge(60, 0, 395, 0, 2.8, "#334155", "#f97316", 18);
  bridge(0, -395, 0, -60, 2.8, "#334155", "#f97316", 18);
  bridge(0, 60, 0, 395, 2.8, "#334155", "#f97316", 18);
  stairs(-60, 0, -1, 0, 8, 2.8, 7, "#475569");
  stairs(60, 0, 1, 0, 8, 2.8, 7, "#475569");
  stairs(0, -60, 0, -1, 8, 2.8, 7, "#475569");
  stairs(0, 60, 0, 1, 8, 2.8, 7, "#475569");
  closeGroup();

  // Obsidian research bunkers, volcanic spires & smelting outposts along the caldera rim
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.19;
    const rad = 435 + (i % 3) * 38;
    const ox = Math.cos(ang) * rad;
    const oz = Math.sin(ang) * rad;
    if (Math.abs(ox) < 38 || Math.abs(oz) < 38) continue;
    const topY = groundedBox(ox, oz, 24 + (i % 2) * 8, 20 + ((i + 1) % 2) * 8, 8 + (i % 3) * 4, "#27272a", i % 2 === 0 ? "building" : "tower");
    if (i % 2 === 0) addChest(ox, oz, topY);
    if (i % 4 === 1) pads.push({ x: ox * 1.14, z: oz * 1.14 });
    closeGroup();
  }
  pads.push({ x: 32, z: -32 }, { x: -32, z: 32 });
  vehicleSpots.push(
    { x: 0, z: -500, yaw: 0 },
    { x: 0, z: 500, yaw: Math.PI },
    { x: -500, z: 0, yaw: Math.PI / 2 },
    { x: 500, z: 0, yaw: -Math.PI / 2 },
  );

  // =========================================================================
  // 2. ORBITAL MOON BASE (NW: -1450, -1450) — Multi-Wing Geodesic Habitats
  // =========================================================================
  const buildLunarDome = (dx: number, dz: number, radius: number, h: number, addStair: boolean) => {
    const base = Math.max(0, hAt(dx, dz));
    // Octagonal-like crossed footprint rings (not a single cube!)
    add({ x: dx, z: dz, w: radius * 1.35, d: radius * 0.78, h: h * 0.65 + 3, y0: base - 3, kind: "building", color: "#cbd5e1" });
    add({ x: dx, z: dz, w: radius * 0.78, d: radius * 1.35, h: h * 0.65 + 3, y0: base - 3, kind: "building", color: "#cbd5e1" });
    add({ x: dx, z: dz, w: radius * 1.05, d: radius * 1.05, h: h * 0.72 + 3, y0: base - 3, kind: "building", color: "#e2e8f0" });
    add({ x: dx, z: dz, w: radius * 0.68, d: radius * 0.68, h: h * 0.35, y0: base + h * 0.68, kind: "floor", color: "#f1f5f9" });
    neon.push({ x: dx, y: base + h * 0.7, z: dz + radius * 0.54, w: radius * 1.06, h: 0.34, d: 0.34, color: "#38bdf8" });
    neon.push({ x: dx, y: base + h * 0.7, z: dz - radius * 0.54, w: radius * 1.06, h: 0.34, d: 0.34, color: "#38bdf8" });
    const topY = base + h * 1.03;
    if (addStair) stairs(dx, dz + radius * 0.68, 0, 1, topY, base, 4.4, "#94a3b8");
    tops.push({ x: dx, z: dz, y: topY });
    addChest(dx, dz, topY);
    closeGroup();
  };

  buildLunarDome(-1450, -1450, 56, 17, true);
  buildLunarDome(-1220, -1450, 38, 12, true);
  buildLunarDome(-1680, -1450, 38, 12, true);
  buildLunarDome(-1450, -1220, 38, 12, true);
  buildLunarDome(-1450, -1680, 38, 12, true);
  buildLunarDome(-1120, -1780, 44, 24, true); // Observatory
  buildLunarDome(-1980, -1760, 34, 14, false); // Outer crater outpost
  buildLunarDome(-940, -1160, 32, 13, false);

  // Pressurized Sky-Walkways & Solar Wing Arrays across Moon Base
  const moonHubY = Math.max(0, hAt(-1450, -1450)) + 12.2;
  bridge(-1680, -1450, -1220, -1450, moonHubY, "#64748b", "#38bdf8", 5.5);
  bridge(-1450, -1680, -1450, -1220, moonHubY, "#64748b", "#38bdf8", 5.5);
  closeGroup();
  for (let i = 0; i < 6; i++) {
    // Tilted-profile dark-blue solar panel banks
    const sx = -1600 + i * 62;
    const sz = -1320 + (i % 2) * 260;
    groundedBox(sx, sz, 22, 9, 4.2, "#1e3a8a", "building");
    closeGroup();
  }
  // Lunar Starport Runway + Hangar Bays + Comms Towers
  groundedBox(-1780, -1150, 250, 46, 0.5, "#334155", "floor");
  neon.push({ x: -1780, y: Math.max(0, hAt(-1780, -1150)) + 0.65, z: -1173, w: 244, h: 0.2, d: 0.35, color: "#38bdf8" });
  neon.push({ x: -1780, y: Math.max(0, hAt(-1780, -1150)) + 0.65, z: -1127, w: 244, h: 0.2, d: 0.35, color: "#38bdf8" });
  for (const hx of [-1870, -1780, -1690]) {
    groundedBox(hx, -1085, 28, 22, 10, "#475569", "building");
    addChest(hx, -1104);
  }
  const obsTop = groundedBox(-1600, -1150, 14, 14, 26, "#94a3b8", "tower");
  tops.push({ x: -1600, z: -1150, y: obsTop });
  closeGroup();

  for (const [cx, cz] of MOON_CRATERS) {
    addChest(cx, cz);
    pads.push({ x: cx + 22, z: cz });
  }
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const vx = -1450 + Math.cos(angle) * 265;
    const vz = -1450 + Math.sin(angle) * 265;
    vehicleSpots.push({ x: vx, z: vz, yaw: angle });
  }

  // =========================================================================
  // 3. ALPINE GLACIER & SKI RESORT (NE: 1450, -1450)
  // =========================================================================
  const chalets: [number, number, number, number, number][] = [
    [1640, -1640, 28, 22, 8],
    [1690, -1600, 22, 18, 7],
    [1595, -1680, 20, 16, 6.5],
    [1080, -1720, 26, 20, 8],
    [1820, -1220, 24, 18, 7],
    [1180, -960, 24, 20, 7],
    [1520, -1180, 26, 18, 7], // Lakeside ski lodge
    [1180, -1420, 22, 18, 7],
    [1940, -1840, 28, 22, 9],
    [980, -1260, 20, 16, 6],
    [2060, -1480, 24, 20, 8],
    [1380, -1960, 24, 20, 7],
  ];
  for (const [cx, cz, cw, cd, ch] of chalets) {
    const wallTop = groundedBox(cx, cz, cw, cd, ch, "#78350f", "building");
    // Stepped snow-laden roof tiers
    add({ x: cx, z: cz, w: cw + 4, d: cd + 4, h: 1.6, y0: wallTop, kind: "floor", color: "#f8fafc" });
    add({ x: cx, z: cz, w: cw * 0.65, d: cd * 0.65, h: 2.2, y0: wallTop + 1.6, kind: "building", color: "#e2e8f0" });
    stairs(cx, cz + cd / 2 + 2, 0, 1, wallTop, Math.max(0, hAt(cx, cz)), 4.2, "#92400e");
    tops.push({ x: cx, z: cz, y: wallTop + 3.8 });
    addChest(cx, cz, wallTop + 3.8);
    addChest(cx - cw * 0.65, cz + cd * 0.4);
    closeGroup();
  }
  // High-altitude Gondola Sky-Bridges spanning mountain ridges over Frozen Mirror Lake
  const summitY = Math.max(0, hAt(1640, -1640)) + 4.5;
  const ridgeY = Math.max(0, hAt(1080, -1720)) + 5;
  const gTop = Math.max(summitY, ridgeY, 19);
  bridge(1080, -1720, 1640, -1640, gTop, "#78350f", "#7dd3fc", 5);
  bridge(1640, -1640, 1820, -1220, gTop, "#78350f", "#7dd3fc", 5);
  bridge(1180, -960, 1520, -1180, 12, "#78350f", "#bae6fd", 4.5);
  // Ice fishing pier extending onto Frozen Mirror Lake
  bridge(1320, -1080, 1320, -1210, 2.2, "#78350f", "#bae6fd", 6);
  addChest(1320, -1210, 2.2);
  pads.push({ x: 1320, z: -1240 }, { x: 1510, z: -1450 }, { x: 1080, z: -1830 }, { x: 1900, z: -1780 });
  closeGroup();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const vx = 1480 + Math.cos(angle) * 280;
    const vz = -1520 + Math.sin(angle) * 280;
    vehicleSpots.push({ x: vx, z: vz, yaw: angle });
  }

  // =========================================================================
  // 4. DESERT CANYON BASE & MEGA DAM (SW: -1450, 1450)
  // =========================================================================
  // Massive Stepped Concrete Mega Dam + Spillway Buttresses + Powerhouse
  add({ x: -1450, z: 1180, w: 400, d: 44, h: 22, y0: -3, kind: "building", color: "#94a3b8" });
  add({ x: -1450, z: 1180, w: 404, d: 46, h: 0.7, y0: 18.3, kind: "floor", color: "#cbd5e1" });
  // 5 Sloped Spillway Buttresses on the downstream side
  for (const bx of [-1600, -1525, -1450, -1375, -1300]) {
    add({ x: bx, z: 1212, w: 18, d: 28, h: 14, y0: -2, kind: "building", color: "#64748b" });
    add({ x: bx, z: 1230, w: 14, d: 18, h: 7, y0: -2, kind: "building", color: "#475569" });
  }
  stairs(-1245, 1180, 1, 0, 19, Math.max(0, hAt(-1230, 1180)), 6, "#64748b");
  stairs(-1655, 1180, -1, 0, 19, Math.max(0, hAt(-1670, 1180)), 6, "#64748b");
  tops.push({ x: -1450, z: 1180, y: 19 });
  addChest(-1450, 1180, 19);
  addChest(-1560, 1180, 19);
  addChest(-1340, 1180, 19);
  closeGroup();

  // Area 52 Military Hangars, Fuel Depots, Control Tower, Barracks & Mesa Outposts
  groundedBox(-1350, 1740, 290, 48, 0.5, "#334155", "floor");
  for (const hx of [-1490, -1400, -1310, -1220]) {
    const hTop = groundedBox(hx, 1665, 36, 28, 12, "#475569", "building");
    add({ x: hx, z: 1665, w: 38, d: 30, h: 2, y0: hTop, kind: "floor", color: "#64748b" });
    addChest(hx, 1688);
  }
  for (const bx of [-1460, -1340, -1220]) {
    groundedBox(bx, 1825, 32, 22, 9, "#78716c", "building");
    addChest(bx, 1825);
  }
  const a52TowerTop = groundedBox(-1590, 1740, 18, 18, 32, "#64748b", "tower");
  tops.push({ x: -1590, z: 1740, y: a52TowerTop });
  addChest(-1590, 1740, a52TowerTop);
  // Desert canyon bunkers & watchtowers atop mesas
  for (const [bx, bz] of [[-1860, 1520], [-1060, 1560], [-1760, 1880], [-1080, 1920], [-1960, 1080], [-980, 1120]] as const) {
    const bt = groundedBox(bx, bz, 26, 22, 10, "#92400e", "building");
    addChest(bx, bz, bt);
    tops.push({ x: bx, z: bz, y: bt });
    closeGroup();
  }
  pads.push({ x: -1450, z: 1380 }, { x: -1200, z: 1740 }, { x: -1650, z: 1450 }, { x: -1860, z: 1520 });
  closeGroup();
  for (let i = 0; i < 10; i++) {
    vehicleSpots.push({ x: -1720 + i * 70, z: 1440 + (i % 3) * 90, yaw: Math.PI / 2 });
  }

  // =========================================================================
  // 5. FLOODED CYBER-VENICE (SE: 1450, 1450) — Dense Canal Skyline on Organic Islands
  // =========================================================================
  const neonColors = ["#22d3ee", "#f0abfc", "#facc15", "#34d399", "#fb7185", "#60a5fa"];
  // Dense Venetian palazzo districts & skyscrapers clustered across the 14 irregular islands
  for (let ii = 0; ii < VENICE_ISLANDS.length; ii++) {
    const isl = VENICE_ISLANDS[ii]!;
    // Grand central piazza has stepped monument + low arcades, outer islands have dense towers
    const buildingsOnIsle = ii === 0 ? 5 : 4 + (ii % 3);
    for (let k = 0; k < buildingsOnIsle; k++) {
      const ang = (k / buildingsOnIsle) * Math.PI * 2 + ii * 0.7;
      const dist = ii === 0 ? 44 : 26 + (k % 2) * 26;
      const bx = isl.x + Math.cos(ang) * dist;
      const bz = isl.z + Math.sin(ang) * dist;
      const bw = 18 + ((ii + k) % 3) * 7;
      const bd = 18 + ((ii * 2 + k) % 3) * 7;
      const bh = ii === 0 && k === 0 ? 34 : 10 + ((ii * 5 + k * 7) % 28);
      const nc = neonColors[(ii + k) % neonColors.length]!;
      const col = bh > 22 ? "#1e293b" : "#334155";
      const base = Math.max(2.6, hAt(bx, bz));
      add({ x: bx, z: bz, w: bw, d: bd, h: bh + 3, y0: base - 3, kind: bh > 18 ? "tower" : "building", color: col });
      neon.push({ x: bx, y: base + bh + 0.2, z: bz + bd / 2, w: bw, h: 0.35, d: 0.35, color: nc });
      neon.push({ x: bx, y: base + bh + 0.2, z: bz - bd / 2, w: bw, h: 0.35, d: 0.35, color: nc });
      if (k === 0) {
        tops.push({ x: bx, z: bz, y: base + bh });
        addChest(bx, bz, base + bh);
      }
      if (k === 1) addChest(bx + bw * 0.65, bz, Math.max(2.6, hAt(bx + bw * 0.65, bz)));
      closeGroup();
    }
    // Stone waterfront stairs down toward canal edge
    stairs(isl.x, isl.z + isl.rz * 0.78, 0, 1, isl.h, 0.2, 6, "#94a3b8");
    addChest(isl.x, isl.z, isl.h);
  }
  // 14 Canal Bridges & High Neon Sky-Bridges linking the Venetian islands
  const vBridges: [number, number, number, number, number, string][] = [
    [1200, 1180, 1720, 1180, 18, "#f0abfc"],
    [1200, 1740, 1780, 1740, 18, "#22d3ee"],
    [1200, 1180, 1200, 1740, 18, "#facc15"],
    [1780, 1180, 1780, 1740, 18, "#34d399"],
    // Canal-level road & pedestrian bridges (keep transit lanes navigable!)
    [1120, 1450, 1780, 1450, 3.0, "#22d3ee"],
    [1450, 1120, 1450, 1780, 3.0, "#f0abfc"],
    [1450, 480, 1450, 1120, 3.0, "#38bdf8"],
    [1450, 1780, 1450, 2320, 3.0, "#38bdf8"],
    [480, 1450, 1120, 1450, 3.0, "#38bdf8"],
    [1780, 1450, 2320, 1450, 3.0, "#38bdf8"],
    [960, 960, 1200, 1180, 3.2, "#fb7185"],
    [1780, 1450, 2040, 1360, 3.2, "#60a5fa"],
    [1780, 1740, 2020, 1960, 3.2, "#34d399"],
    [1200, 1740, 1020, 2020, 3.2, "#facc15"],
  ];
  for (const [x0, z0, x1, z1, yTop, nc] of vBridges) {
    bridge(x0, z0, x1, z1, yTop, "#334155", nc, yTop < 5 ? 8 : 4.5);
  }
  pads.push({ x: 1450, z: 1450 }, { x: 1200, z: 1450 }, { x: 1450, z: 1200 }, { x: 1780, z: 1450 });
  closeGroup();
  for (let i = 0; i < 8; i++) {
    const isl = VENICE_ISLANDS[i % VENICE_ISLANDS.length]!;
    vehicleSpots.push({ x: isl.x - 16, z: isl.z + 18, yaw: i });
  }

  // =========================================================================
  // 6. CROSS-BIOME HIGHWAY OUTPOSTS, FORTIFICATIONS, CHECKPOINTS & COVER
  // =========================================================================
  const outposts: [number, number][] = [
    [-950, 0], [950, 0], [0, -950], [0, 950],
    [-1950, 0], [1950, 0], [0, -1950], [0, 1950],
    [-1450, 0], [1450, 0], [0, -1450], [0, 1450],
    [-720, -720], [720, -720], [-720, 720], [720, 720],
    [-720, 0], [720, 0], [0, -720], [0, 720],
    [-2180, -720], [2180, -720], [-720, 2180], [720, -2180],
  ];
  for (let oi = 0; oi < outposts.length; oi++) {
    const [ox, oz] = outposts[oi]!;
    const surf = megaSurfaceAt(terrain, ox + 28, oz + 28);
    if (surf === 1 || surf === 3) continue;
    const h = 8 + (oi % 3) * 4;
    const topY = groundedBox(ox + 28, oz + 28, 22, 20, h, "#3f3f46", oi % 3 === 0 ? "tower" : "building");
    groundedBox(ox - 24, oz - 24, 14, 10, 4.5, "#475569", "wall");
    addChest(ox + 28, oz + 28, topY);
    addChest(ox - 20, oz - 20);
    if (oi % 2 === 0) pads.push({ x: ox - 28, z: oz + 28 });
    closeGroup();
  }

  for (const pos of [-2100, -1700, -1100, -720, 720, 1100, 1700, 2100]) {
    lamps.push({ x: pos, z: -14 }, { x: -14, z: pos }, { x: pos, z: -1464 }, { x: -1464, z: pos });
    if (Math.abs(pos) > 650) {
      vehicleSpots.push({ x: pos, z: 0, yaw: Math.PI / 2 }, { x: 0, z: pos, yaw: 0 });
    }
  }

  // =========================================================================
  // 7. IRREGULAR ROCK CLUSTERS (~750 DODECAHEDRONS) & BIOME TREES (~850)
  // =========================================================================
  const rockTarget = 760;
  let rockAdded = 0;
  for (let attempt = 0; attempt < 2600 && rockAdded < rockTarget; attempt++) {
    const rx = (rnd() * 2 - 1) * (MEGA_HALF - 45);
    const rz = (rnd() * 2 - 1) * (MEGA_HALF - 45);
    // Keep major expressways & runways open for smooth driving/takeoffs
    if (Math.abs(rx) < 26 || Math.abs(rz) < 26 || Math.abs(Math.abs(rx) - 1450) < 26 || Math.abs(Math.abs(rz) - 1450) < 26) continue;
    if (Math.hypot(rx, rz) < 76) continue;
    if (Math.abs(rx + 1780) < 160 && Math.abs(rz + 1150) < 50) continue;
    if (Math.abs(rx + 1350) < 180 && Math.abs(rz - 1740) < 55) continue;
    const surf = megaSurfaceAt(terrain, rx, rz);
    if (surf !== 0) continue;

    const b = megaBiomeAt(rx, rz).id;
    const cluster = b === "desert" || b === "volcano" ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 2);
    for (let c = 0; c < cluster && rockAdded < rockTarget; c++) {
      const x = rx + (rnd() - 0.5) * 26;
      const z = rz + (rnd() - 0.5) * 26;
      if (megaSurfaceAt(terrain, x, z) !== 0) continue;
      const w = 6 + rnd() * (b === "desert" ? 22 : b === "alpine" ? 18 : 14);
      const d = 6 + rnd() * (b === "desert" ? 20 : 14);
      const h = 4 + rnd() * (b === "volcano" ? 18 : b === "desert" ? 19 : b === "alpine" ? 14 : 9);
      const col =
        b === "volcano"
          ? rnd() < 0.35 ? "#292524" : "#1c1917"
          : b === "moon"
            ? rnd() < 0.5 ? "#94a3b8" : "#64748b"
            : b === "alpine"
              ? rnd() < 0.45 ? "#cbd5e1" : "#64748b"
              : b === "desert"
                ? rnd() < 0.5 ? "#b45309" : "#9a3412"
                : b === "venice"
                  ? "#475569"
                  : "#57534e";
      addRock(x, z, w, h, d, col);
      rockAdded++;
    }
    closeGroup();
  }

  // Dense biome-matched trees across Alpine Glacier, Highlands, Venice Piazzas, Desert & Volcano fringes
  const treeTarget = 860;
  let treeAttempts = 0;
  while (trees.length < treeTarget && treeAttempts < 3200) {
    treeAttempts++;
    const tx = (rnd() * 2 - 1) * (MEGA_HALF - 40);
    const tz = (rnd() * 2 - 1) * (MEGA_HALF - 40);
    if (Math.abs(tx) < 28 || Math.abs(tz) < 28 || Math.abs(Math.abs(tx) - 1450) < 28 || Math.abs(Math.abs(tz) - 1450) < 28) continue;
    if (Math.hypot(tx, tz) < 395) continue;
    const b = megaBiomeAt(tx, tz).id;
    if (b === "moon") continue; // Airless Moon Base has no trees
    if (megaSurfaceAt(terrain, tx, tz) !== 0) continue;
    const gy = hAt(tx, tz);
    if (gy < 0.3 || gy > 24) continue;
    if (Math.abs(tx + 1350) < 190 && Math.abs(tz - 1740) < 70) continue;
    const kind: MegaTree["kind"] =
      b === "alpine"
        ? "pine"
        : b === "volcano"
          ? "burnt"
          : b === "desert"
            ? "cactus"
            : b === "venice"
              ? "palm"
              : rnd() < 0.7 ? "pine" : "palm";
    trees.push({ x: tx, y: gy, z: tz, s: 1.0 + rnd() * 1.4, kind });
  }

  // Outer perimeter walls (5000 x 5000 arena border)
  add({ x: 0, z: -MEGA_HALF, w: MEGA_SIZE, d: 10, h: 16, y0: -2, kind: "wall", color: "#1e293b" });
  add({ x: 0, z: MEGA_HALF, w: MEGA_SIZE, d: 10, h: 16, y0: -2, kind: "wall", color: "#1e293b" });
  add({ x: -MEGA_HALF, z: 0, w: 10, d: MEGA_SIZE, h: 16, y0: -2, kind: "wall", color: "#1e293b" });
  add({ x: MEGA_HALF, z: 0, w: 10, d: MEGA_SIZE, h: 16, y0: -2, kind: "wall", color: "#1e293b" });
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
    terrain,
    trees,
  };
}

export const MEGA_WORLD = buildMega();
