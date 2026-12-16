import type { Box, ChestSpot, Lamp, Neon, Poi } from "./world";

export const BACKROOMS_TRANSIT_LANES = [-528, -336, -144, 144, 336, 528] as const;

export const BACKROOMS_LAYER_H = 6;
export const BACKROOMS_INTERIOR_LAYERS = 6; // Floors 0..5 at y = 0, 6, 12, 18, 24, 30
export const BACKROOMS_TOP_Y = BACKROOMS_INTERIOR_LAYERS * BACKROOMS_LAYER_H; // 36m Top Layer

export type BackroomsHatch = {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  roof: boolean;
};

export const BACKROOMS_POIS: Poi[] = [
  { name: "Pitfalls Atrium", x: 0, z: 0, big: true },
  { name: "Breach Airfield (Top)", x: 590, z: -456 },
  { name: "Fluorescent Hall", x: 0, z: -456 },
  { name: "Poolrooms Wing", x: 0, z: 456 },
  { name: "Concrete Stairwells", x: 456, z: 0 },
  { name: "Server Lobby", x: -456, z: 0 },
  { name: "Moldy Archives", x: -480, z: -480 },
  { name: "Red Rooms Wing", x: 480, z: 480 },
  { name: "Yellow Void Pillars", x: -480, z: 480 },
  { name: "Liminal Junction", x: -240, z: -240 },
  { name: "Static Gallery", x: 240, z: -240 },
  { name: "Wallpaper Rotunda", x: -240, z: 240 },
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

const inRect = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) =>
  x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Ground-level (L0) boxes cannot intrude on bus/taxi transit corridors. */
function blocksTransitLane(x: number, z: number, w: number, d: number, y0: number): boolean {
  if (y0 >= BACKROOMS_LAYER_H - 0.6) return false;
  for (const lane of BACKROOMS_TRANSIT_LANES) {
    if (Math.abs(x - lane) < w / 2 + 6.8) return true;
    if (Math.abs(z - lane) < d / 2 + 6.8) return true;
  }
  return false;
}

/** Giant open sky shafts plunging straight through all layers from TOP_Y down to ground. */
function inSkyShaft(x: number, z: number): boolean {
  if (inRect(x, z, -52, 52, -52, 52)) return true; // Central Pitfalls Atrium
  if (inRect(x, z, -44, 44, 412, 500)) return true; // Poolrooms skylight court
  if (inRect(x, z, 444, 516, 444, 516)) return true; // Red Rooms lightwell
  if (inRect(x, z, -516, -444, -516, -444)) return true; // Moldy Archives shaft
  if (inRect(x, z, -516, -444, 444, 516)) return true; // Yellow Void Pillars well
  // Periodic skylight wells above major ground transit hubs so sunbeams hit buses & taxis
  for (const lx of [-336, 336]) {
    for (const lz of [-336, 336]) {
      if (inRect(x, z, lx - 14, lx + 14, lz - 14, lz + 14)) return true;
    }
  }
  return false;
}

/** Top Layer clear areas (runway tarmac & helipad aprons) where maze walls stay omitted. */
function inTopAirfield(x: number, z: number): boolean {
  return inRect(x, z, 468, 700, -640, -340);
}

const WALL_PALETTE = ["#ddd088", "#d6c87c", "#cfc174", "#e3d692", "#c8b96d"];
const RED_WALL = "#6e1f1f";
const POOL_WALL = "#dce6ef";
const DARK_RACK = "#1e2430";
const B_CELL = 24;
const B_N = 27; // -27..27 => 55x55 cells spanning [-660, +660]
const WALL_T = 2.1;
const FLOOR_T = 0.45;
const LAYER_WALL_H = BACKROOMS_LAYER_H - FLOOR_T; // exact flush fit below next slab
const TOP_WALL_H = 8.0; // Open-top upper maze walls from 36m -> 44m

function buildBackrooms() {
  const rnd = seeded(20261215);
  const boxes: Box[] = [];
  const neon: Neon[] = [];
  const lamps: Lamp[] = [];
  const hatches: BackroomsHatch[] = [];
  const rawChests: ChestSpot[] = [];
  const groups: Group[] = [];
  let gi = 0;
  let gStart = 0;

  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]!;
  const add = (b: Omit<Box, "g">) => boxes.push({ ...b, g: gi });
  const closeGroup = () => {
    const items = boxes.slice(gStart);
    gStart = boxes.length;
    if (!items.length) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let top = 0;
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

  const stairs = (x: number, z: number, dx: number, dz: number, top: number, base: number, sw = 3.0, col = "#8f8352") => {
    const rise = 0.5;
    const run = 0.85;
    const steps = Math.round((top - base) / rise);
    for (let s = 0; s < steps; s++) {
      const stepTop = base + (s + 1) * rise;
      const cx = x + dx * (s + 0.5) * run;
      const cz = z + dz * (s + 0.5) * run;
      add({ x: cx, z: cz, w: dx ? run : sw, d: dz ? run : sw, h: rise, y0: stepTop - rise, kind: "step", color: col });
    }
  };

  const deck = (x: number, z: number, w: number, d: number, top: number, col = "#b5a664", tubeCol = "#fef3c7") => {
    add({ x, z, w, d, h: FLOOR_T, y0: top - FLOOR_T, kind: "floor", color: col });
    neon.push({ x, y: top - FLOOR_T - 0.04, z: z + d / 2, w, h: 0.1, d: 0.1, color: tubeCol });
    neon.push({ x, y: top - FLOOR_T - 0.04, z: z - d / 2, w, h: 0.1, d: 0.1, color: tubeCol });
  };

  const tower = (x: number, z: number, yBase: number, w: number, d: number, h: number, col = "#d6c87c", strip = "#fef9c3") => {
    add({ x, z, w, d, h, y0: yBase, kind: "tower", color: col });
    neon.push({ x, y: yBase + h + 0.12, z, w: w + 0.2, h: 0.18, d: d + 0.2, color: strip });
    rawChests.push({ x, z, y: yBase + h, rot: 0 });
  };

  const isRedZone = (x: number, z: number) => x > 320 && z > 320;
  const isPoolZone = (x: number, z: number) => Math.abs(x) < 160 && z > 340;

  const cols = B_N * 2 + 1; // 55
  const idxOf = (gi0: number, gj0: number) => (gj0 + B_N) * cols + (gi0 + B_N);
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  type StairSpec = { ci: number; cj: number; alongX: boolean };
  const stairsByLayer: StairSpec[][] = Array.from({ length: BACKROOMS_INTERIOR_LAYERS }, () => []);
  const stairMapByUpperLayer = Array.from({ length: BACKROOMS_INTERIOR_LAYERS + 1 }, () => new Map<number, StairSpec>());

  // Choose ~50 staggered staircases per floor so you climb L0->L1->...->L5->TOP via meandering routes
  for (let layer = 0; layer < BACKROOMS_INTERIOR_LAYERS; layer++) {
    const phaseX = (layer * 3) % 7;
    const phaseZ = (layer * 5 + 2) % 7;
    for (let ci = -B_N + 1; ci <= B_N - 1; ci++) {
      for (let cj = -B_N + 1; cj <= B_N - 1; cj++) {
        if (((ci + B_N + phaseX) % 7 !== 0) || ((cj + B_N + phaseZ) % 7 !== 0)) continue;
        const cx = ci * B_CELL;
        const cz = cj * B_CELL;
        if (inSkyShaft(cx, cz)) continue;
        if (layer === 0 && blocksTransitLane(cx, cz, 14, 14, 0)) continue;
        if (layer === BACKROOMS_INTERIOR_LAYERS - 1 && inTopAirfield(cx, cz)) continue;
        const alongX = (ci + cj + layer) % 2 === 0;
        const spec: StairSpec = { ci, cj, alongX };
        stairsByLayer[layer]!.push(spec);
        stairMapByUpperLayer[layer + 1]!.set(idxOf(ci, cj), spec);
      }
    }
  }

  // Also add dedicated Top-Layer Breach Airfield access hatch right beside the runway
  {
    const ci = 19; // x = 456
    const cj = -19; // z = -456
    const spec: StairSpec = { ci, cj, alongX: true };
    stairsByLayer[BACKROOMS_INTERIOR_LAYERS - 1]!.push(spec);
    stairMapByUpperLayer[BACKROOMS_INTERIOR_LAYERS]!.set(idxOf(ci, cj), spec);
  }

  // Navigation graph across all 7 maze layers (bits: 1=-X, 2=+X, 4=-Z, 8=+Z, 16=UP, 32=DOWN)
  const totalLayers = BACKROOMS_INTERIOR_LAYERS + 1; // 0..5 covered + 6 = TOP open-air maze
  const cellCount = cols * cols;
  const nodeCount = totalLayers * cellCount;
  const navOpen = new Uint8Array(nodeCount);
  const stairDir = new Uint8Array(nodeCount); // 1 = alongX, 2 = alongZ
  const nodeOf = (layer: number, ci: number, cj: number) => layer * cellCount + (cj + B_N) * cols + (ci + B_N);

  for (let layer = 0; layer < BACKROOMS_INTERIOR_LAYERS; layer++) {
    for (const st of stairsByLayer[layer]!) {
      const nLo = nodeOf(layer, st.ci, st.cj);
      const nHi = nodeOf(layer + 1, st.ci, st.cj);
      navOpen[nLo] |= 16;
      navOpen[nHi] |= 32;
      const d = st.alongX ? 1 : 2;
      stairDir[nLo] = d;
      stairDir[nHi] = d;
    }
  }

  // ---------------- 1. Build 7 Stacked Intricate Maze Layers ----------------
  for (let layer = 0; layer < totalLayers; layer++) {
    const yBase = layer * BACKROOMS_LAYER_H;
    const isTop = layer === BACKROOMS_INTERIOR_LAYERS;
    const wallH = isTop ? TOP_WALL_H : LAYER_WALL_H;
    const visited = new Uint8Array(cols * cols);
    const northWall = new Uint8Array(cols * cols).fill(1);
    const eastWall = new Uint8Array(cols * cols).fill(1);

    const stack: [number, number][] = [[((layer * 5) % 9) - 4, ((layer * 7) % 9) - 4]];
    visited[idxOf(stack[0]![0], stack[0]![1])] = 1;

    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const [ci, cj] = top;
      const nbrs: [number, number][] = [];
      for (const [di, dj] of DIRS) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < -B_N || ni > B_N || nj < -B_N || nj > B_N) continue;
        if (!visited[idxOf(ni, nj)]) nbrs.push([ni, nj]);
      }
      if (nbrs.length === 0) {
        stack.pop();
        continue;
      }
      const [ni, nj] = nbrs[Math.floor(rnd() * nbrs.length)]!;
      if (ni === ci + 1) eastWall[idxOf(ci, cj)] = 0;
      else if (ni === ci - 1) eastWall[idxOf(ni, nj)] = 0;
      else if (nj === cj + 1) northWall[idxOf(ni, nj)] = 0;
      else if (nj === cj - 1) northWall[idxOf(ci, cj)] = 0;
      visited[idxOf(ni, nj)] = 1;
      stack.push([ni, nj]);
    }

    // Braid ~22% of walls for dense multi-loop routing without frustrating traps
    for (let ci = -B_N; ci < B_N; ci++) {
      for (let cj = -B_N; cj < B_N; cj++) {
        const k = idxOf(ci, cj);
        if (rnd() < 0.22) eastWall[k] = 0;
        if (rnd() < 0.22) northWall[k] = 0;
      }
    }

    // Ensure every stairwell entry & trapdoor exit stays unblocked
    if (layer < BACKROOMS_INTERIOR_LAYERS) {
      for (const st of stairsByLayer[layer]!) {
        const k = idxOf(st.ci, st.cj);
        if (st.ci > -B_N) eastWall[idxOf(st.ci - 1, st.cj)] = 0;
        northWall[k] = 0;
      }
    }
    for (const st of stairMapByUpperLayer[layer]!.values()) {
      const k = idxOf(st.ci, st.cj);
      eastWall[k] = 0;
      if (st.cj < B_N) northWall[idxOf(st.ci, st.cj + 1)] = 0;
    }

    // --- Floor Slab at y = yBase (with open trapdoors above stairs & giant sky shafts!) ---
    if (layer > 0) {
      const holeMap = stairMapByUpperLayer[layer]!;
      for (let cj = -B_N; cj <= B_N; cj++) {
        const cz = cj * B_CELL;
        let runStart: number | null = null;

        const flushRun = (endCi: number) => {
          if (runStart === null) return;
          const x0 = runStart * B_CELL - B_CELL / 2;
          const x1 = endCi * B_CELL + B_CELL / 2;
          const w = x1 - x0;
          add({
            x: (x0 + x1) / 2,
            z: cz,
            w,
            d: B_CELL,
            h: FLOOR_T,
            y0: yBase - FLOOR_T,
            kind: "floor",
            color: isTop ? "#bfb06e" : "#aa9b5a",
          });
          runStart = null;
        };

        for (let ci = -B_N; ci <= B_N; ci++) {
          const cx = ci * B_CELL;
          const shaft = inSkyShaft(cx, cz);
          const stair = holeMap.get(idxOf(ci, cj));

          if (shaft) {
            flushRun(ci - 1);
            continue;
          }

          if (!stair) {
            if (runStart === null) runStart = ci;
            continue;
          }

          // Flush contiguous solid floor run before this stairwell cutout cell
          flushRun(ci - 1);

          // Carve exact rectangular trapdoor cutout directly above the stairs below!
          const halfHoleW = stair.alongX ? 5.2 : 1.85;
          const halfHoleD = stair.alongX ? 1.85 : 5.2;
          const hx0 = cx - halfHoleW;
          const hx1 = cx + halfHoleW;
          const hz0 = cz - halfHoleD;
          const hz1 = cz + halfHoleD;
          const cX0 = cx - B_CELL / 2;
          const cX1 = cx + B_CELL / 2;
          const cZ0 = cz - B_CELL / 2;
          const cZ1 = cz + B_CELL / 2;
          const slabCol = isTop ? "#bfb06e" : "#aa9b5a";

          // 4 surrounding sub-slabs forming the exact trapdoor stairwell opening
          add({ x: (cX0 + hx0) / 2, z: cz, w: hx0 - cX0, d: B_CELL, h: FLOOR_T, y0: yBase - FLOOR_T, kind: "floor", color: slabCol });
          add({ x: (hx1 + cX1) / 2, z: cz, w: cX1 - hx1, d: B_CELL, h: FLOOR_T, y0: yBase - FLOOR_T, kind: "floor", color: slabCol });
          add({ x: cx, z: (cZ0 + hz0) / 2, w: hx1 - hx0, d: hz0 - cZ0, h: FLOOR_T, y0: yBase - FLOOR_T, kind: "floor", color: slabCol });
          add({ x: cx, z: (hz1 + cZ1) / 2, w: hx1 - hx0, d: cZ1 - hz1, h: FLOOR_T, y0: yBase - FLOOR_T, kind: "floor", color: slabCol });

          // Low curb + fluorescent trim around trapdoor / roof hatch rim (leaving exit side open!)
          const trimCol = isTop ? "#facc15" : "#fef08a";
          if (stair.alongX) {
            add({ x: cx, z: hz0 - 0.12, w: hx1 - hx0, d: 0.24, h: 0.45, y0: yBase, kind: "wall", color: "#5c472c" });
            add({ x: cx, z: hz1 + 0.12, w: hx1 - hx0, d: 0.24, h: 0.45, y0: yBase, kind: "wall", color: "#5c472c" });
            add({ x: hx0 - 0.12, z: cz, w: 0.24, d: hz1 - hz0 + 0.48, h: 0.55, y0: yBase, kind: "wall", color: isTop ? "#eab308" : "#5c472c" });
            neon.push({ x: hx0 - 0.12, y: yBase + 0.62, z: cz, w: 0.26, h: 0.08, d: hz1 - hz0, color: trimCol });
            hatches.push({ x: hx0, y: yBase + 0.12, z: cz, w: 3.4, d: 3.8, rotY: 0, roof: isTop });
          } else {
            add({ x: hx0 - 0.12, z: cz, w: 0.24, d: hz1 - hz0, h: 0.45, y0: yBase, kind: "wall", color: "#5c472c" });
            add({ x: hx1 + 0.12, z: cz, w: 0.24, d: hz1 - hz0, h: 0.45, y0: yBase, kind: "wall", color: "#5c472c" });
            add({ x: cx, z: hz0 - 0.12, w: hx1 - hx0 + 0.48, d: 0.24, h: 0.55, y0: yBase, kind: "wall", color: isTop ? "#eab308" : "#5c472c" });
            neon.push({ x: cx, y: yBase + 0.62, z: hz0 - 0.12, w: hx1 - hx0, h: 0.08, d: 0.26, color: trimCol });
            hatches.push({ x: cx, y: yBase + 0.12, z: hz0, w: 3.4, d: 3.8, rotY: -Math.PI / 2, roof: isTop });
          }
        }
        flushRun(B_N);
        closeGroup();
      }
    }

    // --- Emit Staircases leading from this layer UP to (layer + 1) ---
    if (layer < BACKROOMS_INTERIOR_LAYERS) {
      for (const st of stairsByLayer[layer]!) {
        const cx = st.ci * B_CELL;
        const cz = st.cj * B_CELL;
        if (st.alongX) stairs(cx - 5.1, cz, 1, 0, yBase + BACKROOMS_LAYER_H, yBase, 3.0);
        else stairs(cx, cz - 5.1, 0, 1, yBase + BACKROOMS_LAYER_H, yBase, 3.0);
        closeGroup();
      }
    }

    // --- Emit Greedy-Merged Horizontal (North) & Vertical (East) Maze Walls ---
    // North walls merged along X
    for (let cj = -B_N + 1; cj <= B_N; cj++) {
      const wz = cj * B_CELL - B_CELL / 2;
      let runStart: number | null = null;
      const flushN = (endCi: number) => {
        if (runStart === null) return;
        const x0 = runStart * B_CELL - B_CELL / 2 - WALL_T / 2;
        const x1 = endCi * B_CELL + B_CELL / 2 + WALL_T / 2;
        const mx = (x0 + x1) / 2;
        const w = x1 - x0;
        const red = isRedZone(mx, wz);
        const pool = isPoolZone(mx, wz);
        const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
        add({ x: mx, z: wz, w, d: WALL_T, h: wallH, y0: yBase, kind: "wall", color: col });
        if (rnd() < 0.42) {
          neon.push({
            x: mx,
            y: yBase + wallH - 0.18,
            z: wz,
            w: w * 0.72,
            h: 0.12,
            d: WALL_T + 0.14,
            color: red ? "#ef4444" : pool ? "#7dd3fc" : "#fef9c3",
          });
        }
        closeGroup();
        runStart = null;
      };
      for (let ci = -B_N; ci <= B_N; ci++) {
        const wx = ci * B_CELL;
        const has =
          !!northWall[idxOf(ci, cj)] &&
          !inSkyShaft(wx, wz) &&
          !(isTop && inTopAirfield(wx, wz)) &&
          !(layer === 0 && blocksTransitLane(wx, wz, B_CELL, WALL_T, 0));
        if (has) {
          if (runStart === null) runStart = ci;
        } else {
          flushN(ci - 1);
        }
      }
      flushN(B_N);
    }

    // East walls merged along Z
    for (let ci = -B_N; ci < B_N; ci++) {
      const wx = ci * B_CELL + B_CELL / 2;
      let runStart: number | null = null;
      const flushE = (endCj: number) => {
        if (runStart === null) return;
        const z0 = runStart * B_CELL - B_CELL / 2 - WALL_T / 2;
        const z1 = endCj * B_CELL + B_CELL / 2 + WALL_T / 2;
        const mz = (z0 + z1) / 2;
        const d = z1 - z0;
        const red = isRedZone(wx, mz);
        const pool = isPoolZone(wx, mz);
        const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
        add({ x: wx, z: mz, w: WALL_T, d, h: wallH, y0: yBase, kind: "wall", color: col });
        if (rnd() < 0.42) {
          neon.push({
            x: wx,
            y: yBase + wallH - 0.18,
            z: mz,
            w: WALL_T + 0.14,
            h: 0.12,
            d: d * 0.72,
            color: red ? "#ef4444" : pool ? "#7dd3fc" : "#fef9c3",
          });
        }
        closeGroup();
        runStart = null;
      };
      for (let cj = -B_N; cj <= B_N; cj++) {
        const wz = cj * B_CELL;
        const has =
          !!eastWall[idxOf(ci, cj)] &&
          !inSkyShaft(wx, wz) &&
          !(isTop && inTopAirfield(wx, wz)) &&
          !(layer === 0 && blocksTransitLane(wx, wz, WALL_T, B_CELL, 0));
        if (!has && ci < B_N) {
          navOpen[nodeOf(layer, ci, cj)] |= 2; // +X
          navOpen[nodeOf(layer, ci + 1, cj)] |= 1; // -X
        }
        if (has) {
          if (runStart === null) runStart = ci < B_N ? cj : null;
        } else {
          flushE(cj - 1);
        }
      }
      flushE(B_N);
    }

    // Record North/South (-Z/+Z) passability on navOpen
    for (let cj = -B_N + 1; cj <= B_N; cj++) {
      const wz = cj * B_CELL - B_CELL / 2;
      for (let ci = -B_N; ci <= B_N; ci++) {
        const wx = ci * B_CELL;
        const has =
          !!northWall[idxOf(ci, cj)] &&
          !inSkyShaft(wx, wz) &&
          !(isTop && inTopAirfield(wx, wz)) &&
          !(layer === 0 && blocksTransitLane(wx, wz, B_CELL, WALL_T, 0));
        if (!has) {
          navOpen[nodeOf(layer, ci, cj)] |= 4; // -Z
          navOpen[nodeOf(layer, ci, cj - 1)] |= 8; // +Z
        }
      }
    }

    // Intricate sub-maze interior baffles & Backrooms columns inside open maze cells
    const downSet = layer < BACKROOMS_INTERIOR_LAYERS ? new Set(stairsByLayer[layer]!.map((s) => idxOf(s.ci, s.cj))) : null;
    const upMap = stairMapByUpperLayer[layer]!;
    for (let ci = -B_N; ci <= B_N; ci += 2) {
      for (let cj = -B_N; cj <= B_N; cj += 2) {
        const cx = ci * B_CELL;
        const cz = cj * B_CELL;
        const k = idxOf(ci, cj);
        if (downSet?.has(k) || upMap.has(k)) continue;
        if (inSkyShaft(cx, cz)) continue;
        if (isTop && inTopAirfield(cx, cz)) continue;
        if (layer === 0 && blocksTransitLane(cx, cz, B_CELL - 2, B_CELL - 2, 0)) continue;

        const r = rnd();
        const red = isRedZone(cx, cz);
        const pool = isPoolZone(cx, cz);
        const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
        const tube = red ? "#ef4444" : pool ? "#7dd3fc" : "#fef3c7";

        if (r < 0.34) {
          // Staggered off-center baffle creating nested tight Level-0 corridors
          const horiz = (ci + cj + layer) % 2 === 0;
          const off = (rnd() < 0.5 ? 1 : -1) * 4.5;
          const px = cx + (horiz ? 0 : off);
          const pz = cz + (horiz ? off : 0);
          add({ x: px, z: pz, w: horiz ? 11 : 1.5, d: horiz ? 1.5 : 11, h: wallH, y0: yBase, kind: "wall", color: col });
          neon.push({ x: px, y: yBase + wallH - 0.2, z: pz, w: horiz ? 6 : 0.4, h: 0.1, d: horiz ? 0.4 : 6, color: tube });
          if (rnd() < 0.35) rawChests.push({ x: cx - (horiz ? 0 : off), z: cz - (horiz ? off : 0), y: yBase, rot: rnd() * 3 });
          closeGroup();
        } else if (r < 0.54) {
          // Classic Backrooms column quad
          for (const [sx, sz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]] as const) {
            add({ x: cx + sx, z: cz + sz, w: 2.0, d: 2.0, h: wallH, y0: yBase, kind: "wall", color: col });
          }
          if (rnd() < 0.4) rawChests.push({ x: cx, z: cz, y: yBase, rot: rnd() * 3 });
          closeGroup();
        }
      }
    }
  }

  // Outer Perimeter Maze Wall enclosing all 7 layers (L0 -> TOP open sky edge)
  const PERIM = B_N * B_CELL + B_CELL / 2; // 660
  const PERIM_H = BACKROOMS_TOP_Y + TOP_WALL_H;
  for (const s of [-1, 1]) {
    add({ x: 0, z: s * PERIM, w: PERIM * 2 + WALL_T, d: WALL_T, h: PERIM_H, y0: 0, kind: "wall", color: "#cfc174" });
    add({ x: s * PERIM, z: 0, w: WALL_T, d: PERIM * 2 + WALL_T, h: PERIM_H, y0: 0, kind: "wall", color: "#cfc174" });
    neon.push({ x: 0, y: PERIM_H + 0.08, z: s * PERIM, w: PERIM * 2, h: 0.16, d: 0.5, color: "#fef3c7" });
    neon.push({ x: s * PERIM, y: PERIM_H + 0.08, z: 0, w: 0.5, h: 0.16, d: PERIM * 2, color: "#fef3c7" });
  }
  closeGroup();

  // ---------------- 2. Central Pitfalls Atrium Catwalk Tiers ----------------
  {
    const levels = [6, 12, 18, 24, 30, BACKROOMS_TOP_Y];
    for (let li = 0; li < levels.length; li++) {
      const yTop = levels[li]!;
      const bridgeLen = 96;
      if (li % 2 === 0) deck(0, 0, bridgeLen, 4.5, yTop, "#b5a664", "#fef08a");
      else deck(0, 0, 4.5, bridgeLen, yTop, "#b5a664", "#fef08a");
      rawChests.push({ x: li % 2 === 0 ? 10 : 0, z: li % 2 === 0 ? 0 : 10, y: yTop, rot: 0 });
    }
    // Tall iconic Pitfalls square pillars rising straight up through the open atrium sky-shaft
    for (const [px, pz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]] as const) {
      add({ x: px, z: pz, w: 3.4, d: 3.4, h: BACKROOMS_TOP_Y + 6, y0: 0, kind: "wall", color: "#dfd28c" });
      neon.push({ x: px, y: BACKROOMS_TOP_Y + 6.08, z: pz, w: 3.5, h: 0.15, d: 3.5, color: "#fef9c3" });
    }
    closeGroup();
  }

  // ---------------- 3. Breach Airfield & Helipad Towers (STRICTLY ON TOP LAYER y = 36m!) ----------------
  {
    const ty = BACKROOMS_TOP_Y;
    // Open tarmac pad on Top Layer NE (jets take off above the open-top maze!)
    add({ x: 585, z: -480, w: 200, d: 190, h: 0.2, y0: ty, kind: "floor", color: "#57534e" });
    for (let x = 500; x <= 670; x += 14) {
      add({ x, z: -456, w: 7, d: 0.45, h: 0.05, y0: ty + 0.2, kind: "floor", color: "#fef08a" });
      neon.push({ x, y: ty + 0.24, z: -436, w: 0.35, h: 0.08, d: 0.35, color: "#fef9c3" });
      neon.push({ x, y: ty + 0.24, z: -476, w: 0.35, h: 0.08, d: 0.35, color: "#fef9c3" });
    }
    for (const hx of [540, 625]) {
      add({ x: hx - 18, z: -585, w: 2, d: 28, h: 9, y0: ty, kind: "wall", color: "#cfc174" });
      add({ x: hx + 18, z: -585, w: 2, d: 28, h: 9, y0: ty, kind: "wall", color: "#cfc174" });
      add({ x: hx, z: -598, w: 38, d: 2, h: 9, y0: ty, kind: "wall", color: "#cfc174" });
      rawChests.push({ x: hx, z: -585, y: ty, rot: 0 });
    }
    tower(665, -380, ty, 12, 12, 18, "#cfc174", "#fef08a");
    closeGroup();
  }

  // Landmarks at ground/sub-layers (Server Lobby, Poolrooms basin, Red Rooms lights)
  {
    // Poolrooms shimmering shallow water basin at y = 0 inside central south sky-shaft
    add({ x: 0, z: 456, w: 86, d: 86, h: 0.16, y0: 0, kind: "floor", color: "#cbd5e1" });
    add({ x: 0, z: 456, w: 62, d: 62, h: 0.08, y0: 0.16, kind: "floor", color: "#38bdf8" });
    // Server Lobby dark humming server cabinets on L0..L2 west
    for (const yB of [0, 6]) {
      for (const sx of [-468, -444]) {
        for (const sz of [-18, 18]) {
          add({ x: sx, z: sz, w: 3.5, d: 8, h: 5, y0: yB, kind: "wall", color: DARK_RACK });
          neon.push({ x: sx + 1.8, y: yB + 3.6, z: sz, w: 0.1, h: 0.35, d: 6.5, color: "#22d3ee" });
        }
      }
    }
    closeGroup();
  }

  // 10 Helipad Observation Towers standing STRICTLY on the Top Layer (y = 36m -> 46..54m!)
  const HELI_TOWERS: [number, number, number][] = [
    [-240, -240, 12],
    [240, -240, 14],
    [-240, 240, 12],
    [240, 240, 12],
    [0, -216, 10],
    [0, 216, 10],
    [-216, 0, 10],
    [216, 0, 10],
    [-456, -408, 14],
    [456, 408, 14],
  ];
  for (const [tx, tz, th] of HELI_TOWERS) {
    tower(tx, tz, BACKROOMS_TOP_Y, 12, 12, th, isRedZone(tx, tz) ? RED_WALL : "#d6c87c", isRedZone(tx, tz) ? "#ef4444" : "#fef08a");
    // Staircase climbing from TOP_Y (36m) right up onto the helipad roof!
    stairs(tx - 6 - 0.85 * Math.round(th / 0.5), tz, 1, 0, BACKROOMS_TOP_Y + th, BACKROOMS_TOP_Y, 2.8);
    closeGroup();
  }

  // ---------------- 4. Multi-Layer Chests, Ground Cars & Launch Pads ----------------
  for (let layer = 0; layer <= BACKROOMS_INTERIOR_LAYERS; layer++) {
    const yBase = layer * BACKROOMS_LAYER_H;
    for (let n = 0; n < 95; n++) {
      const i = Math.floor((rnd() - 0.5) * 2 * (B_N - 1));
      const j = Math.floor((rnd() - 0.5) * 2 * (B_N - 1));
      const x = i * B_CELL + (rnd() - 0.5) * 12;
      const z = j * B_CELL + (rnd() - 0.5) * 12;
      rawChests.push({ x, z, y: yBase, rot: rnd() * 6 });
    }
  }

  // Spatial bucket check strictly for Backrooms geometry validation
  const CELL = 24;
  const grid = new Map<number, Box[]>();
  const key = (cx: number, cz: number) => cx * 100003 + cz;
  for (const b of boxes) {
    const x0 = Math.floor((b.x - b.w / 2) / CELL);
    const x1 = Math.floor((b.x + b.w / 2) / CELL);
    const z0 = Math.floor((b.z - b.d / 2) / CELL);
    const z1 = Math.floor((b.z + b.d / 2) / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = key(cx, cz);
        let arr = grid.get(k);
        if (!arr) grid.set(k, (arr = []));
        arr.push(b);
      }
    }
  }
  const brCollides = (x: number, z: number, r: number, y = 0) => {
    const x0 = Math.floor((x - r) / CELL);
    const x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL);
    const z1 = Math.floor((z + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const arr = grid.get(key(cx, cz));
        if (!arr) continue;
        for (const b of arr) {
          if (
            Math.abs(x - b.x) < b.w / 2 + r &&
            Math.abs(z - b.z) < b.d / 2 + r &&
            b.y0 + b.h > y + 0.65 &&
            b.y0 < y + 1.8
          ) {
            return true;
          }
        }
      }
    }
    return false;
  };
  const brFloorCheck = (x: number, z: number, y: number) => {
    if (y <= 0.1) return true;
    const arr = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!arr) return false;
    for (const b of arr) {
      if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && Math.abs(b.y0 + b.h - y) < 0.6) {
        return true;
      }
    }
    return false;
  };
  const brFree = (x: number, z: number, r: number, y = 0) => {
    if (!brCollides(x, z, r, y) && brFloorCheck(x, z, y)) return { x, z };
    for (let rad = 2; rad < 60; rad += 2) {
      for (let a = 0; a < 16; a++) {
        const nx = x + Math.cos((a / 16) * Math.PI * 2) * rad;
        const nz = z + Math.sin((a / 16) * Math.PI * 2) * rad;
        if (Math.abs(nx) < 640 && Math.abs(nz) < 640 && !brCollides(nx, nz, r, y) && brFloorCheck(nx, nz, y)) {
          return { x: nx, z: nz };
        }
      }
    }
    return { x, z };
  };

  const chests = rawChests.filter(
    (c) => Math.abs(c.x) < 650 && Math.abs(c.z) < 650 && !brCollides(c.x, c.z, 0.85, c.y) && brFloorCheck(c.x, c.z, c.y),
  );

  // Launch pads on ground & top atriums
  const pads = BACKROOMS_POIS.flatMap((p, i) =>
    [0, 1].map((k) => {
      const a = i * 1.7 + k * Math.PI;
      const sx = Math.max(-640, Math.min(640, p.x + Math.cos(a) * 28));
      const sz = Math.max(-640, Math.min(640, p.z + Math.sin(a) * 28));
      return brFree(sx, sz, 2, 0);
    }),
  );

  // Cars parked cleanly along ground-floor (y = 0) transit lanes & shafts
  const carSeeds: [number, number][] = [];
  for (const lx of BACKROOMS_TRANSIT_LANES) {
    for (const lz of [-440, -240, -60, 60, 240, 440]) {
      carSeeds.push([lx + (carSeeds.length % 2 ? 4 : -4), lz]);
    }
  }
  BACKROOMS_POIS.forEach((p, i) => carSeeds.push([p.x + 16, p.z + 16 + (i % 4)]));
  const vehicleSpots = carSeeds.map(([x, z], i) => ({
    ...brFree(Math.max(-630, Math.min(630, x)), Math.max(-630, Math.min(630, z)), 2.2, 0),
    yaw: (i * 1.15) % (Math.PI * 2),
  }));

  const tops: { x: number; z: number; y: number }[] = [];
  const sortedTowers = boxes.filter((b) => b.kind === "tower").sort((a, b) => b.y0 + b.h - (a.y0 + a.h));
  for (const t of sortedTowers) {
    if (tops.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 120)) continue;
    tops.push({ x: t.x, z: t.z, y: t.y0 + t.h });
    if (tops.length >= 10) break;
  }

  return {
    boxes,
    groups,
    neon,
    lamps,
    hatches,
    chests,
    pads,
    vehicleSpots,
    tops,
    pois: BACKROOMS_POIS,
    nav: {
      cols,
      cellCount,
      totalLayers,
      nodeCount,
      navOpen,
      stairDir,
    },
  };
}

export const BACKROOMS_WORLD = buildBackrooms();

const baseNavOpen = new Uint8Array(BACKROOMS_WORLD.nav.navOpen);
const flowDist = new Int32Array(BACKROOMS_WORLD.nav.nodeCount);
const flowNext = new Int32Array(BACKROOMS_WORLD.nav.nodeCount);
const flowQueue = new Int32Array(BACKROOMS_WORLD.nav.nodeCount);
let cachedFlowX = NaN;
let cachedFlowZ = NaN;

export function resetBackroomsNav() {
  BACKROOMS_WORLD.nav.navOpen.set(baseNavOpen);
  cachedFlowX = NaN;
  cachedFlowZ = NaN;
}

/** Opens maze corridor/floor links in navOpen where explosions blasted away walls or slabs. */
export function breakBackroomsNavAt(x: number, y: number, z: number, radius: number) {
  const { totalLayers, navOpen } = BACKROOMS_WORLD.nav;
  const rCells = Math.max(1, Math.ceil(radius / B_CELL));
  const c0 = cellClamp(x);
  const r0 = cellClamp(z);
  const l0 = Math.max(0, Math.min(totalLayers - 1, Math.floor((y - radius * 0.5) / BACKROOMS_LAYER_H)));
  const l1 = Math.max(0, Math.min(totalLayers - 1, Math.ceil((y + radius) / BACKROOMS_LAYER_H)));

  for (let l = l0; l <= l1; l++) {
    for (let dc = -rCells; dc <= rCells; dc++) {
      for (let dr = -rCells; dr <= rCells; dr++) {
        const ci = c0 + dc;
        const cj = r0 + dr;
        if (ci < -B_N || ci > B_N || cj < -B_N || cj > B_N) continue;
        if (Math.hypot(ci * B_CELL - x, cj * B_CELL - z) > radius + B_CELL * 0.6) continue;
        const cur = nodeIndex(l, ci, cj);
        if (ci < B_N) {
          navOpen[cur] |= 2;
          navOpen[nodeIndex(l, ci + 1, cj)] |= 1;
        }
        if (ci > -B_N) {
          navOpen[cur] |= 1;
          navOpen[nodeIndex(l, ci - 1, cj)] |= 2;
        }
        if (cj < B_N) {
          navOpen[cur] |= 8;
          navOpen[nodeIndex(l, ci, cj + 1)] |= 4;
        }
        if (cj > -B_N) {
          navOpen[cur] |= 4;
          navOpen[nodeIndex(l, ci, cj - 1)] |= 8;
        }
        if (l > 0) navOpen[cur] |= 32;
      }
    }
  }
  cachedFlowX = NaN;
}

function cellClamp(v: number) {
  return Math.max(-B_N, Math.min(B_N, Math.round(v / B_CELL)));
}

function nodeIndex(layer: number, ci: number, cj: number) {
  const { cols, cellCount, totalLayers } = BACKROOMS_WORLD.nav;
  const l = Math.max(0, Math.min(totalLayers - 1, layer));
  const x = Math.max(-B_N, Math.min(B_N, ci));
  const z = Math.max(-B_N, Math.min(B_N, cj));
  return l * cellCount + (z + B_N) * cols + (x + B_N);
}

/** Recomputes a single O(V) multi-layer BFS flow-field toward (targetX, targetZ) across all 7 maze layers. */
export function updateBackroomsFlow(targetX: number, targetZ: number) {
  if (!Number.isNaN(cachedFlowX) && Math.hypot(targetX - cachedFlowX, targetZ - cachedFlowZ) <= 12) return;
  cachedFlowX = targetX;
  cachedFlowZ = targetZ;

  const { cols, cellCount, totalLayers, navOpen } = BACKROOMS_WORLD.nav;
  flowDist.fill(-1);
  flowNext.fill(-1);
  let head = 0;
  let tail = 0;

  const tCi = cellClamp(targetX);
  const tCj = cellClamp(targetZ);
  for (let l = 0; l < totalLayers; l++) {
    const start = nodeIndex(l, tCi, tCj);
    flowDist[start] = 0;
    flowNext[start] = start;
    flowQueue[tail++] = start;
  }

  while (head < tail) {
    const cur = flowQueue[head++]!;
    const layer = Math.floor(cur / cellCount);
    const rem = cur - layer * cellCount;
    const cj = Math.floor(rem / cols) - B_N;
    const ci = (rem - (cj + B_N) * cols) - B_N;
    const mask = navOpen[cur]!;
    const nd = flowDist[cur]! + 1;

    const pushNbr = (nbr: number) => {
      if (flowDist[nbr] !== -1) return;
      flowDist[nbr] = nd;
      flowNext[nbr] = cur;
      flowQueue[tail++] = nbr;
    };

    if ((mask & 1) && ci > -B_N) pushNbr(cur - 1);
    if ((mask & 2) && ci < B_N) pushNbr(cur + 1);
    if ((mask & 4) && cj > -B_N) pushNbr(cur - cols);
    if ((mask & 8) && cj < B_N) pushNbr(cur + cols);
    // Reverse link: if cur has stair DOWN from layer -> layer-1, then layer-1 can climb UP into cur;
    // since every stair has symmetric UP on layer-1 and DOWN on layer, checking UP/DOWN suffices!
    if ((mask & 16) && layer + 1 < totalLayers) pushNbr(cur + cellCount);
    if ((mask & 32) && layer > 0) pushNbr(cur - cellCount);
  }
}

/** Returns a walkable maze corridor or staircase waypoint guiding a bot safely toward targetX/Z. */
export function getBackroomsFlowTarget(
  x: number,
  y: number,
  z: number,
  targetX: number,
  targetZ: number,
  groundOnly = false,
): { x: number; z: number } {
  const { cols, cellCount, totalLayers, navOpen, stairDir } = BACKROOMS_WORLD.nav;
  const layer = Math.max(0, Math.min(totalLayers - 1, groundOnly ? 0 : Math.round(y / BACKROOMS_LAYER_H)));
  const ci = cellClamp(x);
  const cj = cellClamp(z);
  const cur = nodeIndex(layer, ci, cj);

  let next = flowNext[cur]!;
  if (next < 0 || next === cur) return { x: targetX, z: targetZ };

  let nLayer = Math.floor(next / cellCount);
  // Vehicles on L0 cannot climb foot staircases; stay on layer 0 open corridors if possible
  if (groundOnly && nLayer !== 0) {
    const mask = navOpen[cur]!;
    let bestNbr = -1;
    let bestD = Infinity;
    const cands: [number, number][] = [];
    if (mask & 1) cands.push([ci - 1, cj]);
    if (mask & 2) cands.push([ci + 1, cj]);
    if (mask & 4) cands.push([ci, cj - 1]);
    if (mask & 8) cands.push([ci, cj + 1]);
    for (const [nci, ncj] of cands) {
      const ni = nodeIndex(0, nci, ncj);
      const d = flowDist[ni]!;
      const score = d >= 0 ? d * 24 : Math.hypot(nci * B_CELL - targetX, ncj * B_CELL - targetZ);
      if (score < bestD) {
        bestD = score;
        bestNbr = ni;
      }
    }
    if (bestNbr >= 0) {
      next = bestNbr;
      nLayer = 0;
    }
  }

  const rem = next - nLayer * cellCount;
  const nCj = Math.floor(rem / cols) - B_N;
  const nCi = rem - (nCj + B_N) * cols - B_N;
  const cx = ci * B_CELL;
  const cz = cj * B_CELL;

  if (nLayer === layer + 1) {
    const alongX = stairDir[cur] === 1;
    if (alongX) {
      if (Math.abs(z - cz) > 2.2 || (x > cx - 4 && y < layer * BACKROOMS_LAYER_H + 0.7)) {
        return { x: cx - 7.5, z: cz };
      }
      return { x: cx + 8.5, z: cz };
    }
    if (Math.abs(x - cx) > 2.2 || (z > cz - 4 && y < layer * BACKROOMS_LAYER_H + 0.7)) {
      return { x: cx, z: cz - 7.5 };
    }
    return { x: cx, z: cz + 8.5 };
  }

  if (nLayer === layer - 1) {
    const alongX = stairDir[cur] === 1;
    if (alongX) {
      if (Math.abs(z - cz) > 2.2 || (x < cx + 4 && y > nLayer * BACKROOMS_LAYER_H + 4.5)) {
        return { x: cx + 7.5, z: cz };
      }
      return { x: cx - 8.5, z: cz };
    }
    if (Math.abs(x - cx) > 2.2 || (z < cz + 4 && y > nLayer * BACKROOMS_LAYER_H + 4.5)) {
      return { x: cx, z: cz + 7.5 };
    }
    return { x: cx, z: cz - 8.5 };
  }

  return { x: nCi * B_CELL, z: nCj * B_CELL };
}

/** Picks an open adjacent corridor or stair target when wandering the Backrooms maze. */
export function getBackroomsExploreTarget(x: number, y: number, z: number, seed: number, clock: number): { x: number; z: number } {
  const { navOpen, stairDir, totalLayers } = BACKROOMS_WORLD.nav;
  const layer = Math.max(0, Math.min(totalLayers - 1, Math.round(y / BACKROOMS_LAYER_H)));
  const ci = cellClamp(x);
  const cj = cellClamp(z);
  const cur = nodeIndex(layer, ci, cj);
  const mask = navOpen[cur]!;
  const opts: { x: number; z: number }[] = [];
  const cx = ci * B_CELL;
  const cz = cj * B_CELL;

  if (mask & 1) opts.push({ x: (ci - 1) * B_CELL, z: cz });
  if (mask & 2) opts.push({ x: (ci + 1) * B_CELL, z: cz });
  if (mask & 4) opts.push({ x: cx, z: (cj - 1) * B_CELL });
  if (mask & 8) opts.push({ x: cx, z: (cj + 1) * B_CELL });
  if (mask & 16) {
    const alongX = stairDir[cur] === 1;
    opts.push(alongX ? { x: cx + 8.5, z: cz } : { x: cx, z: cz + 8.5 });
  }
  if (mask & 32) {
    const alongX = stairDir[cur] === 1;
    opts.push(alongX ? { x: cx - 8.5, z: cz } : { x: cx, z: cz - 8.5 });
  }
  if (opts.length === 0) return { x: cx, z: cz };
  const h = Math.abs((seed * 73856093) ^ (Math.floor(clock * 0.4) * 19349663));
  return opts[h % opts.length]!;
}
