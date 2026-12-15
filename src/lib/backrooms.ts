import type { Box, ChestSpot, Lamp, Neon, Poi } from "./world";

export const BACKROOMS_TRANSIT_LANES = [-528, -336, -144, 144, 336, 528] as const;

export const BACKROOMS_POIS: Poi[] = [
  { name: "Pitfalls Atrium", x: 0, z: 0, big: true },
  { name: "Breach Airfield", x: 590, z: -456 },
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

/** Returns true if a ground-level box (y0 < 5) would intrude on any bus/taxi transit avenue. */
function blocksTransitLane(x: number, z: number, w: number, d: number, y0: number): boolean {
  if (y0 >= 5.5) return false;
  for (const lane of BACKROOMS_TRANSIT_LANES) {
    if (Math.abs(x - lane) < w / 2 + 6.8) return true;
    if (Math.abs(z - lane) < d / 2 + 6.8) return true;
  }
  return false;
}

function inLandmark(x: number, z: number): boolean {
  return (
    inRect(x, z, -80, 80, -80, 80) || // Pitfalls Atrium
    inRect(x, z, 540, 720, -670, -340) || // Breach Airfield (east of x=528 lane)
    inRect(x, z, -70, 70, -510, -400) || // Fluorescent Hall
    inRect(x, z, -70, 70, 400, 510) || // Poolrooms Wing
    inRect(x, z, 400, 510, -70, 70) || // Concrete Stairwells
    inRect(x, z, -510, -400, -70, 70) || // Server Lobby
    inRect(x, z, -515, -420, -515, -420) || // Moldy Archives
    inRect(x, z, 415, 515, 415, 515) || // Red Rooms Wing
    inRect(x, z, -515, -415, 415, 515) || // Yellow Void Pillars
    inRect(x, z, -295, -185, -295, -185) || // Liminal Junction
    inRect(x, z, 185, 295, -295, -185) || // Static Gallery
    inRect(x, z, -295, -185, 185, 295) // Wallpaper Rotunda
  );
}

const WALL_PALETTE = ["#ddd088", "#d6c87c", "#cfc174", "#e3d692", "#c8b96d"];
const RED_WALL = "#6e1f1f";
const POOL_WALL = "#dce6ef";
const DARK_RACK = "#1e2430";
const MAZE_H = 10;
const WALL_T = 2.4;
const B_CELL = 24;
const B_N = 28; // -28..28 => 57x57 cells spanning [-684, +684]

function buildBackrooms() {
  const rnd = seeded(20261215);
  const boxes: Box[] = [];
  const neon: Neon[] = [];
  const lamps: Lamp[] = [];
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

  const stairs = (x: number, z: number, dx: number, dz: number, top: number, base: number, sw = 2.6, col = "#8f8352") => {
    const rise = 0.32;
    const run = 0.48;
    for (let s = 0; ; s++) {
      const t = top - (s + 1) * rise;
      if (t <= base + 0.01) break;
      const cx = x + dx * (s + 0.5) * run;
      const cz = z + dz * (s + 0.5) * run;
      add({ x: cx, z: cz, w: dx ? run : sw, d: dz ? run : sw, h: 0.32, y0: t - 0.32, kind: "step", color: col });
    }
  };

  const deck = (x: number, z: number, w: number, d: number, top: number, col = "#b5a664", tubeCol = "#fef3c7") => {
    add({ x, z, w, d, h: 0.45, y0: top - 0.45, kind: "floor", color: col });
    neon.push({ x, y: top - 0.42, z: z + d / 2, w, h: 0.12, d: 0.12, color: tubeCol });
    neon.push({ x, y: top - 0.42, z: z - d / 2, w, h: 0.12, d: 0.12, color: tubeCol });
    neon.push({ x: x + w / 2, y: top - 0.42, z, w: 0.12, h: 0.12, d, color: tubeCol });
    neon.push({ x: x - w / 2, y: top - 0.42, z, w: 0.12, h: 0.12, d, color: tubeCol });
  };

  const tower = (x: number, z: number, w: number, d: number, h: number, col = "#d6c87c", strip = "#fef9c3") => {
    add({ x, z, w, d, h, y0: 0, kind: "tower", color: col });
    neon.push({ x, y: h + 0.12, z, w: w + 0.2, h: 0.2, d: d + 0.2, color: strip });
    rawChests.push({ x, z, y: h, rot: 0 });
  };

  // ---------------- 1. Massive Open-Top Maze Grid ----------------
  const cols = B_N * 2 + 1; // 57
  const visited = new Uint8Array(cols * cols);
  // northWall[idx] = wall on -z edge of cell; eastWall[idx] = wall on +x edge of cell
  const northWall = new Uint8Array(cols * cols).fill(1);
  const eastWall = new Uint8Array(cols * cols).fill(1);
  const idxOf = (gi0: number, gj0: number) => (gj0 + B_N) * cols + (gi0 + B_N);

  const stack: [number, number][] = [[0, 0]];
  visited[idxOf(0, 0)] = 1;
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  const carveBetween = (ci: number, cj: number, ni: number, nj: number) => {
    if (ni === ci + 1) eastWall[idxOf(ci, cj)] = 0;
    else if (ni === ci - 1) eastWall[idxOf(ni, nj)] = 0;
    else if (nj === cj + 1) northWall[idxOf(ni, nj)] = 0;
    else if (nj === cj - 1) northWall[idxOf(ci, cj)] = 0;
  };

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
    carveBetween(ci, cj, ni, nj);
    visited[idxOf(ni, nj)] = 1;
    stack.push([ni, nj]);
  }

  // Braid ~26% of extra internal walls so bots & vehicles flow dynamically without dead-end traps
  for (let i = -B_N; i < B_N; i++) {
    for (let j = -B_N; j < B_N; j++) {
      const k = idxOf(i, j);
      if (rnd() < 0.26) eastWall[k] = 0;
      if (rnd() < 0.26) northWall[k] = 0;
    }
  }

  const isRedZone = (x: number, z: number) => x > 300 && z > 300;
  const isPoolZone = (x: number, z: number) => Math.abs(x) < 220 && z > 300;

  // Emit merged maze wall segments (open-top 10m yellow walls + fluorescent edge strips)
  for (let i = -B_N; i <= B_N; i++) {
    for (let j = -B_N; j <= B_N; j++) {
      const cx = i * B_CELL;
      const cz = j * B_CELL;
      const k = idxOf(i, j);

      // East wall edge at x = cx + B_CELL / 2
      if (i < B_N && eastWall[k]) {
        const wx = cx + B_CELL / 2;
        const wz = cz;
        if (!inLandmark(wx, wz) && !blocksTransitLane(wx, wz, WALL_T, B_CELL + WALL_T, 0)) {
          const red = isRedZone(wx, wz);
          const pool = isPoolZone(wx, wz);
          const h = rnd() < 0.14 ? 14 : MAZE_H;
          const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
          add({ x: wx, z: wz, w: WALL_T, d: B_CELL + WALL_T, h, y0: 0, kind: "wall", color: col });
          if (rnd() < 0.45) {
            neon.push({
              x: wx,
              y: h + 0.05,
              z: wz,
              w: 0.45,
              h: 0.1,
              d: B_CELL * 0.55,
              color: red ? "#ef4444" : pool ? "#7dd3fc" : "#fef9c3",
            });
          }
          closeGroup();
        }
      }

      // North wall edge at z = cz - B_CELL / 2
      if (j > -B_N && northWall[k]) {
        const wx = cx;
        const wz = cz - B_CELL / 2;
        if (!inLandmark(wx, wz) && !blocksTransitLane(wx, wz, B_CELL + WALL_T, WALL_T, 0)) {
          const red = isRedZone(wx, wz);
          const pool = isPoolZone(wx, wz);
          const h = rnd() < 0.14 ? 14 : MAZE_H;
          const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
          add({ x: wx, z: wz, w: B_CELL + WALL_T, d: WALL_T, h, y0: 0, kind: "wall", color: col });
          if (rnd() < 0.45) {
            neon.push({
              x: wx,
              y: h + 0.05,
              z: wz,
              w: B_CELL * 0.55,
              h: 0.1,
              d: 0.45,
              color: red ? "#ef4444" : pool ? "#7dd3fc" : "#fef9c3",
            });
          }
          closeGroup();
        }
      }

      // Interior room baffles, support pillars, & wall-top catwalks inside open maze cells
      if (!inLandmark(cx, cz) && !blocksTransitLane(cx, cz, B_CELL - 2, B_CELL - 2, 0)) {
        const r = rnd();
        const red = isRedZone(cx, cz);
        const pool = isPoolZone(cx, cz);
        const col = red ? RED_WALL : pool ? POOL_WALL : pick(WALL_PALETTE);
        const tube = red ? "#ef4444" : pool ? "#7dd3fc" : "#fef3c7";

        if (r < 0.24) {
          // Staggered off-center interior Level-0 partition with wide doorway gap
          const horiz = rnd() < 0.5;
          const off = (rnd() < 0.5 ? 1 : -1) * 4.5;
          const px = cx + (horiz ? off * 0.6 : off);
          const pz = cz + (horiz ? off : off * 0.6);
          const w = horiz ? 11 : 1.6;
          const d = horiz ? 1.6 : 11;
          add({ x: px, z: pz, w, d, h: MAZE_H, y0: 0, kind: "wall", color: col });
          neon.push({ x: px, y: MAZE_H + 0.05, z: pz, w: horiz ? 6 : 0.4, h: 0.1, d: horiz ? 0.4 : 6, color: tube });
          if (rnd() < 0.3) rawChests.push({ x: px + (horiz ? 0 : 2.6), z: pz + (horiz ? 2.6 : 0), y: 0, rot: rnd() * 3 });
          closeGroup();
        } else if (r < 0.38) {
          // Classic Backrooms 4-pillar room
          for (const [sx, sz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]] as const) {
            add({ x: cx + sx, z: cz + sz, w: 2.2, d: 2.2, h: MAZE_H, y0: 0, kind: "wall", color: col });
            neon.push({ x: cx + sx, y: MAZE_H + 0.05, z: cz + sz, w: 1.6, h: 0.1, d: 1.6, color: tube });
          }
          if (rnd() < 0.38) rawChests.push({ x: cx, z: cz, y: 0, rot: rnd() * 3 });
          closeGroup();
        } else if (r < 0.46) {
          // Elevated observation platform + staircase up onto maze-top walkways (y = 6)
          deck(cx, cz, 8, 8, 6, "#b7a762", tube);
          for (const [sx, sz] of [[-3.5, -3.5], [3.5, 3.5]] as const) {
            add({ x: cx + sx, z: cz + sz, w: 1.1, d: 1.1, h: 5.6, y0: 0, kind: "wall", color: col });
          }
          const dir = Math.floor(rnd() * 4);
          const [dx, dz] = DIRS[dir]!;
          stairs(cx + dx * 4, cz + dz * 4, dx, dz, 6, 0, 2.4);
          if (rnd() < 0.7) rawChests.push({ x: cx, z: cz, y: 6, rot: rnd() * 3 });
          closeGroup();
        }
      }
    }
  }

  // Outer perimeter maze wall enclosing the 1500m world (leaving gaps at transit lanes near corners? No, loops stay inside ±528!)
  const PERIM = B_N * B_CELL + B_CELL / 2; // 684
  for (const s of [-1, 1]) {
    add({ x: 0, z: s * PERIM, w: PERIM * 2 + WALL_T, d: WALL_T, h: 16, y0: 0, kind: "wall", color: "#cfc174" });
    add({ x: s * PERIM, z: 0, w: WALL_T, d: PERIM * 2 + WALL_T, h: 16, y0: 0, kind: "wall", color: "#cfc174" });
    neon.push({ x: 0, y: 16.08, z: s * PERIM, w: PERIM * 2, h: 0.16, d: 0.5, color: "#fef3c7" });
    neon.push({ x: s * PERIM, y: 16.08, z: 0, w: 0.5, h: 0.16, d: PERIM * 2, color: "#fef3c7" });
  }
  closeGroup();

  // ---------------- 2. Overhead Catwalk Bridges over Transit Corridors ----------------
  for (const lane of [-336, -144, 144, 336]) {
    for (const off of [-240, 240]) {
      deck(lane, off, 24, 3.6, 8.2, "#a39454", "#fef3c7");
      add({ x: lane - 13, z: off, w: 2.2, d: 3.6, h: 8.2, y0: 0, kind: "wall", color: "#cfc174" });
      add({ x: lane + 13, z: off, w: 2.2, d: 3.6, h: 8.2, y0: 0, kind: "wall", color: "#cfc174" });
      stairs(lane - 14.1, off, -1, 0, 8.2, 0, 2.8);
      stairs(lane + 14.1, off, 1, 0, 8.2, 0, 2.8);
      closeGroup();

      deck(off, lane, 3.6, 24, 8.2, "#a39454", "#fef3c7");
      add({ x: off, z: lane - 13, w: 3.6, d: 2.2, h: 8.2, y0: 0, kind: "wall", color: "#cfc174" });
      add({ x: off, z: lane + 13, w: 3.6, d: 2.2, h: 8.2, y0: 0, kind: "wall", color: "#cfc174" });
      stairs(off, lane - 14.1, 0, -1, 8.2, 0, 2.8);
      stairs(off, lane + 14.1, 0, 1, 8.2, 0, 2.8);
      closeGroup();
    }
  }

  // ---------------- 3. Twelve Open-Top Landmarks & Helipad Towers ----------------
  // (A) Pitfalls Atrium (Center 0, 0)
  {
    const A = 68;
    for (const side of [-1, 1]) {
      const seg = A - 7;
      for (const s of [-1, 1]) {
        const off = s * (7 + seg / 2);
        add({ x: off, z: side * A, w: seg, d: 2.2, h: 12, y0: 0, kind: "wall", color: "#d9ca7c" });
        add({ x: side * A, z: off, w: 2.2, d: seg, h: 12, y0: 0, kind: "wall", color: "#d9ca7c" });
      }
      neon.push({ x: 0, y: 12.08, z: side * A, w: A * 2, h: 0.16, d: 0.5, color: "#fef3c7" });
      neon.push({ x: side * A, y: 12.08, z: 0, w: 0.5, h: 0.16, d: A * 2, color: "#fef3c7" });
    }
    // Perimeter upper catwalk ring + center command deck
    for (const side of [-1, 1]) {
      deck(0, side * (A - 4), A * 2 - 4, 5, 5, "#b5a664", "#fef08a");
      deck(side * (A - 4), 0, 5, A * 2 - 14, 5, "#b5a664", "#fef08a");
    }
    deck(0, 0, 18, 18, 5, "#c4b572", "#fde047");
    deck(0, 0, 9, 9, 9, "#d4c57e", "#fef9c3");
    stairs(0, 4.5, 0, 1, 9, 5, 2.6);
    stairs(-9, 0, -1, 0, 5, 0, 3);
    stairs(9, 0, 1, 0, 5, 0, 3);
    for (const [bx, bz] of [[0, -34], [0, 34], [-34, 0], [34, 0]] as const) {
      deck(bx, bz, Math.abs(bx) ? 50 : 4, Math.abs(bz) ? 50 : 4, 5, "#b5a664", "#fef3c7");
    }
    // Tall iconic central yellow pillars
    for (const [px, pz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]] as const) {
      add({ x: px, z: pz, w: 3.5, d: 3.5, h: 14, y0: 0, kind: "wall", color: "#dfd28c" });
      neon.push({ x: px, y: 14.08, z: pz, w: 3.6, h: 0.16, d: 3.6, color: "#fef9c3" });
    }
    rawChests.push({ x: 0, z: 0, y: 9, rot: 0 }, { x: 5, z: -5, y: 5, rot: 0.4 }, { x: -5, z: 5, y: 5, rot: 1.2 }, { x: 20, z: 0, y: 0, rot: 0 });
    closeGroup();
  }

  // (B) Breach Airfield (NE: jets parked clear of x=528 and z=-528/-336 lanes)
  {
    // Tarmac runway along z = -448, x = 555..705 (completely east of x=528)
    add({ x: 630, z: -448, w: 150, d: 34, h: 0.16, y0: 0, kind: "floor", color: "#57534e" });
    for (let x = 565; x <= 695; x += 12) {
      add({ x, z: -448, w: 6, d: 0.4, h: 0.04, y0: 0.16, kind: "floor", color: "#fef08a" });
      neon.push({ x, y: 0.2, z: -432, w: 0.35, h: 0.08, d: 0.35, color: "#fef9c3" });
      neon.push({ x, y: 0.2, z: -464, w: 0.35, h: 0.08, d: 0.35, color: "#fef9c3" });
    }
    // Open concrete hangars at z = -610
    for (const hx of [580, 645]) {
      add({ x: hx, z: -610, w: 42, d: 28, h: 0.2, y0: 0, kind: "floor", color: "#686259" });
      add({ x: hx - 20, z: -610, w: 2, d: 28, h: 12, y0: 0, kind: "wall", color: "#cfc174" });
      add({ x: hx + 20, z: -610, w: 2, d: 28, h: 12, y0: 0, kind: "wall", color: "#cfc174" });
      add({ x: hx, z: -623, w: 42, d: 2, h: 12, y0: 0, kind: "wall", color: "#cfc174" });
      rawChests.push({ x: hx, z: -612, y: 0, rot: 0 });
    }
    tower(675, -372, 12, 12, 34, "#cfc174", "#fef08a");
    closeGroup();
  }

  // (C) Fluorescent Hall (North: 0, -456)
  {
    for (let x = -54; x <= 54; x += 18) {
      for (const zOff of [-22, 22]) {
        add({ x, z: -456 + zOff, w: 3, d: 3, h: 14, y0: 0, kind: "wall", color: "#e5d894" });
        neon.push({ x, y: 14.08, z: -456 + zOff, w: 3.2, h: 0.2, d: 3.2, color: "#ffffff" });
      }
    }
    deck(0, -456, 110, 6, 8, "#d4c57e", "#fef9c3");
    stairs(-55, -456, -1, 0, 8, 0, 3);
    stairs(55, -456, 1, 0, 8, 0, 3);
    rawChests.push({ x: 0, z: -456, y: 8, rot: 0 }, { x: 24, z: -456, y: 0, rot: 0 });
    closeGroup();
  }

  // (D) Poolrooms Wing (South: 0, 456)
  {
    add({ x: 0, z: 456, w: 120, d: 96, h: 0.25, y0: 0, kind: "floor", color: "#cbd5e1" });
    add({ x: 0, z: 456, w: 72, d: 48, h: 0.08, y0: 0.25, kind: "floor", color: "#38bdf8" });
    for (const [px, pz] of [[-48, 424], [48, 424], [-48, 488], [48, 488]] as const) {
      add({ x: px, z: pz, w: 5, d: 5, h: 12, y0: 0, kind: "wall", color: POOL_WALL });
      neon.push({ x: px, y: 12.1, z: pz, w: 5.2, h: 0.16, d: 5.2, color: "#7dd3fc" });
    }
    deck(0, 456, 14, 14, 4, POOL_WALL, "#7dd3fc");
    stairs(-7, 456, -1, 0, 4, 0, 3);
    rawChests.push({ x: 0, z: 456, y: 4, rot: 0 }, { x: -42, z: 456, y: 0.25, rot: 0 });
    closeGroup();
  }

  // (E) Concrete Stairwells (East: 456, 0)
  {
    deck(456, 0, 16, 16, 10, "#9ca3af", "#fef3c7");
    deck(456, 0, 10, 10, 18, "#6b7280", "#fde047");
    stairs(464, 0, 1, 0, 10, 0, 3.2, "#6b7280");
    stairs(448, 0, -1, 0, 10, 0, 3.2, "#6b7280");
    stairs(456, 5, 0, 1, 18, 10, 2.8, "#6b7280");
    rawChests.push({ x: 456, z: 0, y: 18, rot: 0 }, { x: 456, z: -6, y: 10, rot: 0 });
    closeGroup();
  }

  // (F) Server Lobby (West: -456, 0)
  {
    for (let sx = -492; sx <= -420; sx += 18) {
      for (const sz of [-36, -12, 12, 36]) {
        add({ x: sx, z: sz, w: 4, d: 10, h: 6, y0: 0, kind: "wall", color: DARK_RACK });
        neon.push({ x: sx + 2.05, y: 4.5, z: sz, w: 0.1, h: 0.4, d: 8, color: "#22d3ee" });
      }
    }
    rawChests.push({ x: -456, z: 0, y: 0, rot: 0 }, { x: -438, z: -24, y: 0, rot: 1 });
    closeGroup();
  }

  // (G) Red Rooms Wing (SE: 480, 480) & Moldy Archives (NW: -480, -480) & Yellow Void Pillars (SW: -480, 480)
  {
    for (let x = 432; x <= 504; x += 24) {
      for (const z of [432, 464, 496]) {
        if (blocksTransitLane(x, z, 2.2, 16, 0)) continue;
        add({ x, z, w: 2.2, d: 16, h: 11, y0: 0, kind: "wall", color: RED_WALL });
        neon.push({ x, y: 11.08, z, w: 0.4, h: 0.14, d: 14, color: "#ef4444" });
      }
    }
    for (let x = -504; x <= -432; x += 18) {
      if (blocksTransitLane(x, -468, 2, 24, 0)) continue;
      add({ x, z: -468, w: 2, d: 24, h: 8, y0: 0, kind: "wall", color: "#9c8b4e" });
      neon.push({ x, y: 8.05, z: -468, w: 0.35, h: 0.1, d: 22, color: "#fde68a" });
    }
    for (const px of [-496, -464, -432]) {
      for (const pz of [432, 464, 496]) {
        if (blocksTransitLane(px, pz, 4, 4, 0)) continue;
        add({ x: px, z: pz, w: 4, d: 4, h: 16, y0: 0, kind: "wall", color: "#e0d288" });
        neon.push({ x: px, y: 16.08, z: pz, w: 4.1, h: 0.15, d: 4.1, color: "#fef08a" });
      }
    }
    rawChests.push({ x: 468, z: 468, y: 0, rot: 0 }, { x: -468, z: -468, y: 0, rot: 0 }, { x: -468, z: 468, y: 0, rot: 0 });
    closeGroup();
  }

  // (H) 10 Helipad Observation Towers spread >= 120m apart across the maze
  const HELI_TOWERS: [number, number, number][] = [
    [-240, -240, 22],
    [240, -240, 24],
    [-240, 240, 22],
    [240, 240, 20],
    [0, -216, 20],
    [0, 216, 20],
    [-216, 0, 20],
    [216, 0, 20],
    [-468, -432, 26],
    [468, 432, 26],
  ];
  for (const [tx, tz, th] of HELI_TOWERS) {
    // Keep tower clear of transit lanes
    const gx = Math.abs(tx) % 48 === 0 && BACKROOMS_TRANSIT_LANES.includes(tx as 144) ? tx + 24 : tx;
    const gz = Math.abs(tz) % 48 === 0 && BACKROOMS_TRANSIT_LANES.includes(tz as 144) ? tz + 24 : tz;
    tower(gx, gz, 12, 12, th, isRedZone(gx, gz) ? RED_WALL : "#d6c87c", isRedZone(gx, gz) ? "#ef4444" : "#fef08a");
    closeGroup();
  }

  // ---------------- 4. Scatter Maze Corridor Chests & Lamps ----------------
  for (let n = 0; n < 300; n++) {
    const i = Math.floor((rnd() - 0.5) * 2 * (B_N - 1));
    const j = Math.floor((rnd() - 0.5) * 2 * (B_N - 1));
    const x = i * B_CELL + (rnd() - 0.5) * 14;
    const z = j * B_CELL + (rnd() - 0.5) * 14;
    rawChests.push({ x, z, y: 0, rot: rnd() * 6 });
  }

  // Collision helpers strictly on Backrooms boxes to validate chests, pads, & vehicle spawns
  const brCollides = (x: number, z: number, r: number, y = 0) => {
    for (const b of boxes) {
      if (
        Math.abs(x - b.x) < b.w / 2 + r &&
        Math.abs(z - b.z) < b.d / 2 + r &&
        b.y0 + b.h > y + 0.65 &&
        b.y0 < y + 1.8
      ) {
        return true;
      }
    }
    return false;
  };
  const brFree = (x: number, z: number, r: number, y = 0) => {
    if (!brCollides(x, z, r, y)) return { x, z };
    for (let rad = 2; rad < 60; rad += 2) {
      for (let a = 0; a < 16; a++) {
        const nx = x + Math.cos((a / 16) * Math.PI * 2) * rad;
        const nz = z + Math.sin((a / 16) * Math.PI * 2) * rad;
        if (Math.abs(nx) < 720 && Math.abs(nz) < 720 && !brCollides(nx, nz, r, y)) return { x: nx, z: nz };
      }
    }
    return { x, z };
  };

  const chests = rawChests.filter((c) => Math.abs(c.x) < 730 && Math.abs(c.z) < 730 && !brCollides(c.x, c.z, 0.85, c.y));

  const pads = BACKROOMS_POIS.flatMap((p, i) =>
    [0, 1].map((k) => {
      const a = i * 1.7 + k * Math.PI;
      const sx = Math.max(-720, Math.min(720, p.x + Math.cos(a) * 32));
      const sz = Math.max(-720, Math.min(720, p.z + Math.sin(a) * 32));
      return brFree(sx, sz, 2);
    }),
  );

  // Cars parked cleanly along corridors & transit avenues
  const carSeeds: [number, number][] = [];
  for (const lx of BACKROOMS_TRANSIT_LANES) {
    for (const lz of [-440, -240, -60, 60, 240, 440]) {
      carSeeds.push([lx + (carSeeds.length % 2 ? 4 : -4), lz]);
    }
  }
  BACKROOMS_POIS.forEach((p, i) => carSeeds.push([p.x + 18, p.z + 18 + (i % 4)]));
  const vehicleSpots = carSeeds.map(([x, z], i) => ({
    ...brFree(Math.max(-710, Math.min(710, x)), Math.max(-710, Math.min(710, z)), 2.2),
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
    chests,
    pads,
    vehicleSpots,
    tops,
    pois: BACKROOMS_POIS,
  };
}

export const BACKROOMS_WORLD = buildBackrooms();
