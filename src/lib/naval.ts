import { SKY_DECK_Y, SKY_HYDROFOIL_SPOTS } from "./sky";

export type MapId = "city" | "naval" | "backrooms" | "mega" | "sky";

export type NavalMat = "sand" | "grass" | "wood" | "metal" | "concrete" | "rock";

export type NavalBox = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  y0: number;
  kind: "building" | "wall" | "rock" | "floor" | "step" | "tower";
  color: string;
  g: number;
  visual?: boolean;
  mat?: NavalMat;
};

export type NavalTerrain = {
  half: number;
  step: number;
  cols: number;
  heights: Float32Array;
  /** 0 = lush highland grass, 1 = golden sand/shore, 2 = industrial rock/concrete */
  biome: Uint8Array;
};

export type NavalPoi = { name: string; x: number; z: number; big?: boolean };
export type NavalChest = { x: number; z: number; y: number; rot: number };
export type NavalTop = { x: number; z: number; y: number };
export type NavalIsland = {
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  top: number;
  color: string;
  beach?: boolean;
};
export type NavalSector = { x: number; z: number; w: number; d: number; beach: boolean };
export type NavalBoulder = { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rz: number };
export type NavalMooredShip = {
  id: number;
  name: string;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  w: number;
  d: number;
  deckY: number;
  color: string;
};
export type NavalHydrofoil = {
  id: number;
  name: string;
  pilotBotId: number | null;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  airborne: boolean;
};
export type NavalPalm = { x: number; z: number; y: number; scale: number; rot: number };
export type NavalLounger = { x: number; z: number; y: number; yaw: number; color: string; umbrella: boolean };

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

export function terrainHeightAt(t: NavalTerrain, x: number, z: number): number {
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
  const h = h0 + (h1 - h0) * fz;
  return h > 0 ? h : 0;
}

export function terrainBiomeAt(t: NavalTerrain, x: number, z: number): number {
  const ix = Math.max(0, Math.min(t.cols - 1, Math.round((x + t.half) / t.step)));
  const iz = Math.max(0, Math.min(t.cols - 1, Math.round((z + t.half) / t.step)));
  return t.biome[iz * t.cols + ix]!;
}

const ROUTE_CLEARANCE = [
  { x: -145, z: 0, rx: 118, rz: 46, rect: true },
  { x: 180, z: 5, rx: 158, rz: 132, rect: false },
  { x: 395, z: 345, rx: 116, rz: 108, rect: false },
  { x: 680, z: -130, rx: 126, rz: 116, rect: false },
  { x: -700, z: 70, rx: 118, rz: 132, rect: false },
  { x: 65, z: -515, rx: 148, rz: 82, rect: false },
  { x: -375, z: 250, rx: 114, rz: 94, rect: false },
  { x: 110, z: 605, rx: 144, rz: 82, rect: false },
  { x: 290, z: -180, rx: 92, rz: 88, rect: false },
  { x: -220, z: -250, rx: 122, rz: 96, rect: false },
  { x: 700, z: -500, rx: 102, rz: 84, rect: false },
  { x: 720, z: 390, rx: 84, rz: 118, rect: false },
  { x: -700, z: 305, rx: 108, rz: 118, rect: false },
  { x: 80, z: 735, rx: 205, rz: 68, rect: false },
] as const;

function channelSignedDist(x: number, z: number): number {
  let minD = 9999;
  for (const r of ROUTE_CLEARANCE) {
    if (r.rect) {
      const dx = Math.abs(x - r.x) - r.rx;
      const dz = Math.abs(z - r.z) - r.rz;
      const d = Math.max(dx, dz);
      if (d < minD) minD = d;
    } else {
      const nx = (x - r.x) / r.rx;
      const nz = (z - r.z) / r.rz;
      const len = Math.hypot(nx, nz);
      const d = (len - 1) * Math.min(r.rx, r.rz);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

function overlapsChannel(x: number, z: number, hw: number, hd: number) {
  for (const r of ROUTE_CLEARANCE) {
    if (r.rect) {
      if (Math.abs(x - r.x) < hw + r.rx && Math.abs(z - r.z) < hd + r.rz) return true;
    } else {
      const cx = Math.max(x - hw, Math.min(x + hw, r.x));
      const cz = Math.max(z - hd, Math.min(z + hd, r.z));
      const dx = (cx - r.x) / r.rx;
      const dz = (cz - r.z) / r.rz;
      if (dx * dx + dz * dz < 1) return true;
    }
  }
  return false;
}

function buildArchipelago() {
  const rnd = seeded(20261212);
  const boxes: NavalBox[] = [];
  const chests: NavalChest[] = [];
  const palms: NavalPalm[] = [];
  const loungers: NavalLounger[] = [];
  const sectors: NavalSector[] = [];
  const boulders: NavalBoulder[] = [];
  const mooredShips: NavalMooredShip[] = [];
  const groupFor = (x: number, z: number) => Math.floor(x / 180) * 10000 + Math.floor(z / 180);
  const add = (box: Omit<NavalBox, "g">) => boxes.push({ ...box, g: groupFor(box.x, box.z) });
  const floor = (x: number, z: number, w: number, d: number, top: number, color = "#d4d4d8", mat: NavalMat = "concrete") => {
    add({ x, z, w, d, h: 0.5, y0: top - 0.5, kind: "floor", color, mat });
  };
  const platform = (
    x: number,
    z: number,
    w: number,
    d: number,
    top: number,
    rockColor: string,
    deckColor = "#d8d6cf",
    deckMat: NavalMat = "concrete",
  ) => {
    add({ x, z, w, d, h: 6, y0: top - 6, kind: "rock", color: rockColor, mat: "rock" });
    floor(x, z, w, d, top, deckColor, deckMat);
  };
  const stairs = (x: number, z: number, direction: "north" | "south" | "east" | "west", top: number, count: number, color = "#c4b59d", mat: NavalMat = "wood") => {
    const dx = direction === "east" ? 1 : direction === "west" ? -1 : 0;
    const dz = direction === "south" ? 1 : direction === "north" ? -1 : 0;
    for (let i = 0; i < count; i++) {
      const stepTop = top - ((i + 1) * top) / count;
      add({
        x: x + dx * (i + 0.5) * 1.2,
        z: z + dz * (i + 0.5) * 1.2,
        w: dx === 0 ? 3.6 : 1.2,
        d: dz === 0 ? 3.6 : 1.2,
        h: 0.65,
        y0: stepTop - 0.65,
        kind: "step",
        color,
        mat,
      });
    }
  };
  const container = (x: number, z: number, top: number, color: string, w = 12, d = 5) => {
    add({ x, z, w, d, h: 2.8, y0: top, kind: "wall", color, mat: "metal" });
    add({ x, z, w: w - 0.4, d: d - 0.4, h: 0.12, y0: top + 2.8, kind: "floor", color: "#b8c0c4", mat: "metal" });
  };

  /** Axis-aligned wooden/steel bridge span with guardrails and support pilings. */
  const span = (x0: number, z0: number, x1: number, z1: number, top: number, timber: boolean, bw = 6) => {
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    if (len < 2) return;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const w = alongX ? len : bw;
    const d = alongX ? bw : len;
    const deckColor = timber ? "#e2cbb2" : "#cbd5e1";
    const railColor = timber ? "#78573a" : "#64748b";
    const mat: NavalMat = timber ? "wood" : "metal";
    add({ x: cx, z: cz, w, d, h: 0.45, y0: top - 0.45, kind: "floor", color: deckColor, mat });
    for (const s of [-1, 1] as const) {
      if (alongX) {
        add({ x: cx, z: cz + s * (bw / 2 - 0.08), w: len, d: 0.16, h: 0.75, y0: top, kind: "wall", color: railColor, mat });
      } else {
        add({ x: cx + s * (bw / 2 - 0.08), z: cz, w: 0.16, d: len, h: 0.75, y0: top, kind: "wall", color: railColor, mat });
      }
    }
    const posts = Math.max(2, Math.floor(len / 32));
    for (let p = 1; p < posts; p++) {
      const t = p / posts;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      add({ x: px, z: pz, w: 0.85, d: 0.85, h: top, y0: 0, kind: "wall", color: "#5c4a38", mat: "wood" });
    }
  };

  const islands: NavalIsland[] = [
    { name: "North Breakwater", x: -145, z: -405, w: 120, d: 92, top: 3, color: "#687878" },
    { name: "East Offshore Rig", x: 470, z: -365, w: 112, d: 92, top: 3, color: "#6e7672" },
    { name: "West Crane Port", x: -610, z: -95, w: 128, d: 106, top: 3, color: "#727b79" },
    { name: "East Salvage Yard", x: 585, z: 150, w: 122, d: 98, top: 3, color: "#767d75" },
    { name: "South Cargo Cay", x: -165, z: 470, w: 138, d: 104, top: 3, color: "#757e76" },
    { name: "Southwest Fuel Pier", x: -555, z: 505, w: 108, d: 94, top: 3, color: "#667674" },
    { name: "Outer North Atoll", x: 340, z: -650, w: 108, d: 92, top: 3, color: "#6f7d78" },
    { name: "South Radar Island", x: 515, z: 595, w: 118, d: 102, top: 3, color: "#6f7b77" },
    { name: "Sunset Beach", x: 190, z: 260, w: 136, d: 100, top: 3, color: "#e6cc8f", beach: true },
    { name: "Coral Lagoon Cay", x: -390, z: -260, w: 98, d: 84, top: 3, color: "#e2c788", beach: true },
    { name: "Emerald Palm Isle", x: 110, z: -340, w: 102, d: 88, top: 3, color: "#dfd0a8", beach: true },
    { name: "North Central Sandbar", x: -100, z: -690, w: 108, d: 84, top: 3, color: "#e6cc8f", beach: true },
    { name: "Southeast Palm Haven", x: 260, z: 480, w: 114, d: 92, top: 3, color: "#e4ca8b", beach: true },
    { name: "Northwest Reef", x: -540, z: -480, w: 104, d: 90, top: 3, color: "#6a7e78" },
    { name: "Far Northwest Atoll", x: -730, z: -680, w: 100, d: 88, top: 3, color: "#6c7d77" },
    { name: "Northeast Beacon Key", x: 740, z: -720, w: 98, d: 88, top: 3, color: "#707c75" },
    { name: "Southwest Outer Key", x: -740, z: 680, w: 102, d: 90, top: 3, color: "#697975" },
    { name: "Southeast Outer Reef", x: 750, z: 730, w: 100, d: 88, top: 3, color: "#6d7b76" },
  ];

  // Build continuous fused landmass heightfield (~70.6% continuous land + ~4.5% ships & bridges = ~75% coverage)
  const tHalf = 900;
  const tStep = 10;
  const tCols = 181;
  const rawField = new Float32Array(tCols * tCols);
  const above = new Uint8Array(tCols * tCols);

  const sampleRawField = (x: number, z: number) => {
    const warp =
      32 * Math.sin(x * 0.0052 + z * 0.0041) +
      22 * Math.cos(x * 0.0091 - z * 0.0074) +
      12 * Math.sin(x * 0.0155 + z * 0.0128) +
      6 * Math.cos(x * 0.024 - z * 0.021);
    const cd = channelSignedDist(x, z);
    const edgeDist = 890 - Math.max(Math.abs(x), Math.abs(z));
    let f = Math.min(cd - 22 + warp * 0.72, edgeDist + warp * 0.55);

    // Ensure all named islands (except the offshore rig) fuse seamlessly into continuous landmasses
    for (const isl of islands) {
      if (isl.x === 470 && isl.z === -365) continue;
      const rad = Math.max(isl.w, isl.d) * 0.55;
      const d = rad - Math.hypot(x - isl.x, z - isl.z) + warp * 0.25;
      if (d > f) f = d;
    }

    if (cd < 0) f = Math.min(f, cd);
    const rigDist = Math.hypot(x - 470, z + 365) - 44;
    if (rigDist < 0) f = Math.min(f, rigDist);
    return f;
  };

  for (let iz = 0; iz < tCols; iz++) {
    const pz = -tHalf + iz * tStep;
    for (let ix = 0; ix < tCols; ix++) {
      const px = -tHalf + ix * tStep;
      const idx = iz * tCols + ix;
      const val = sampleRawField(px, pz);
      rawField[idx] = val;
      if (val > 0) above[idx] = 1;
    }
  }

  // Delete any small isolated fragments (< 45 cells) so only continuous landmasses remain
  const visited = new Uint8Array(tCols * tCols);
  const queue = new Int32Array(tCols * tCols);
  const compIndices = new Int32Array(tCols * tCols);
  for (let i = 0; i < tCols * tCols; i++) {
    if (!above[i] || visited[i]) continue;
    let qHead = 0;
    let qTail = 0;
    let compLen = 0;
    visited[i] = 1;
    queue[qTail++] = i;
    while (qHead < qTail) {
      const cur = queue[qHead++]!;
      compIndices[compLen++] = cur;
      const cx = cur % tCols;
      const cz = Math.floor(cur / tCols);
      if (cx > 0) {
        const ni = cur - 1;
        if (above[ni] && !visited[ni]) { visited[ni] = 1; queue[qTail++] = ni; }
      }
      if (cx + 1 < tCols) {
        const ni = cur + 1;
        if (above[ni] && !visited[ni]) { visited[ni] = 1; queue[qTail++] = ni; }
      }
      if (cz > 0) {
        const ni = cur - tCols;
        if (above[ni] && !visited[ni]) { visited[ni] = 1; queue[qTail++] = ni; }
      }
      if (cz + 1 < tCols) {
        const ni = cur + tCols;
        if (above[ni] && !visited[ni]) { visited[ni] = 1; queue[qTail++] = ni; }
      }
    }
    if (compLen < 45) {
      for (let k = 0; k < compLen; k++) {
        const ci = compIndices[k]!;
        above[ci] = 0;
        rawField[ci] = -4;
      }
    }
  }

  const heights = new Float32Array(tCols * tCols);
  const biome = new Uint8Array(tCols * tCols);
  const beachIslands = islands.filter((isl) => isl.beach);
  const industrialIslands = islands.filter((isl) => !isl.beach && !(isl.x === 470 && isl.z === -365));

  for (let iz = 0; iz < tCols; iz++) {
    const pz = -tHalf + iz * tStep;
    for (let ix = 0; ix < tCols; ix++) {
      const px = -tHalf + ix * tStep;
      const idx = iz * tCols + ix;
      const f = rawField[idx]!;
      let h: number;
      if (f <= -4) {
        h = -1.4;
      } else if (f < 11) {
        const t = (f + 4) / 15;
        h = -1.4 + t * 4.4;
      } else {
        // Keep named base hubs flat at y=3.0; allow gentle rolling hills deeper inland
        let minNamedDist = 9999;
        for (const isl of islands) {
          const d = Math.hypot(px - isl.x, pz - isl.z);
          if (d < minNamedDist) minNamedDist = d;
        }
        const hillBlend = minNamedDist < 55 ? 0 : Math.min(1, (minNamedDist - 55) / 45);
        const inlandFactor = Math.min(1, Math.max(0, (f - 28) / 80));
        const hill = (0.5 + 0.5 * Math.sin(px * 0.011) * Math.cos(pz * 0.011)) * 1.6;
        h = 3.0 + hillBlend * inlandFactor * hill;
      }
      heights[idx] = h;

      const nearIndustrial = industrialIslands.some((isl) => Math.hypot(px - isl.x, pz - isl.z) < 56);
      const nearBeach = beachIslands.some((isl) => Math.hypot(px - isl.x, pz - isl.z) < 88);
      const sandCoastWave = Math.sin(px * 0.007 + pz * 0.0055) > -0.15;
      if (nearIndustrial && h >= 2.2) {
        biome[idx] = 2;
      } else if (h < 2.05 || (f < 26 && (nearBeach || sandCoastWave))) {
        biome[idx] = 1;
      } else {
        biome[idx] = 0;
      }
    }
  }

  const terrain: NavalTerrain = { half: tHalf, step: tStep, cols: tCols, heights, biome };
  const umbrellaColors = ["#f43f5e", "#0ea5e9", "#f59e0b", "#10b981", "#ec4899"];

  // Named island landmarks: beaches, palms, loungers, and chests perched accurately on continuous terrain
  for (const [idx, island] of islands.entries()) {
    const groundY = Math.max(3, terrainHeightAt(terrain, island.x, island.z));
    sectors.push({ x: island.x, z: island.z, w: island.w, d: island.d, beach: !!island.beach });

    if (island.beach) {
      for (let p = 0; p < 10; p++) {
        const ang = (p / 10) * Math.PI * 2 + rnd() * 0.35;
        const dist = 16 + rnd() * 34;
        const px = island.x + Math.cos(ang) * dist;
        const pz = island.z + Math.sin(ang) * dist;
        const py = terrainHeightAt(terrain, px, pz);
        if (py < 1.8) continue;
        palms.push({ x: px, z: pz, y: py + 0.1, scale: 0.95 + rnd() * 0.35, rot: idx * 1.1 + p * 0.9 });
      }
      const bedCount = island.w >= 120 ? 11 : 8;
      for (let b = 0; b < bedCount; b++) {
        const ang = 0.25 + (b / bedCount) * Math.PI * 1.3;
        const dist = 18 + (b % 3) * 8;
        const lx = island.x + Math.cos(ang) * dist;
        const lz = island.z + Math.sin(ang) * dist;
        const ly = terrainHeightAt(terrain, lx, lz);
        if (ly < 2.0) continue;
        loungers.push({
          x: lx,
          z: lz,
          y: ly,
          yaw: -ang + Math.PI / 2,
          color: umbrellaColors[(idx + b) % umbrellaColors.length]!,
          umbrella: b % 2 === 0,
        });
      }
    }

    chests.push(
      { x: island.x - 14, z: island.z - 8, y: groundY + 0.2, rot: 0.2 },
      { x: island.x + 15, z: island.z + 10, y: groundY + 0.2, rot: 1.2 },
      { x: island.x + 2, z: island.z - 18, y: groundY + 0.2, rot: 0.6 },
    );
  }

  // Scatter coastal boulders, continuous-beach coconut palms, sunbeds, containers & chests across the landmass
  const shipColors = ["#52626d", "#74503e", "#3d5e66", "#d8e0e6", "#4f6258"];
  const shipNames = ["Cargo Freighter", "Harbor Tanker", "Patrol Frigate", "Supply Cruiser", "Coastal Cutter"];

  for (let gx = -840; gx <= 840; gx += 70) {
    for (let gz = -840; gz <= 840; gz += 70) {
      const px = gx + (rnd() - 0.5) * 32;
      const pz = gz + (rnd() - 0.5) * 32;
      const h = terrainHeightAt(terrain, px, pz);
      if (h <= 0.1) continue;
      const b = terrainBiomeAt(terrain, px, pz);

      if (h < 1.8 && b !== 1 && boulders.length < 95 && rnd() < 0.45) {
        boulders.push({
          x: px,
          y: h * 0.5 + 0.2,
          z: pz,
          sx: 3.4 + rnd() * 4.5,
          sy: 1.5 + rnd() * 2.2,
          sz: 3.4 + rnd() * 4.5,
          ry: rnd() * Math.PI * 2,
          rz: (rnd() - 0.5) * 0.35,
        });
      }
      if (b === 1 && h >= 1.9 && palms.length < 150 && rnd() < 0.35) {
        palms.push({
          x: px,
          z: pz,
          y: h + 0.1,
          scale: 0.95 + rnd() * 0.35,
          rot: rnd() * Math.PI * 2,
        });
      }
      if (b === 1 && h >= 2.2 && loungers.length < 115 && rnd() < 0.18) {
        loungers.push({
          x: px,
          z: pz,
          y: h,
          yaw: rnd() * Math.PI * 2,
          color: umbrellaColors[Math.floor(rnd() * umbrellaColors.length)]!,
          umbrella: rnd() < 0.65,
        });
      }
      if (b !== 1 && h >= 2.95 && h <= 3.15 && rnd() < 0.14) {
        const nearNamed = islands.some((isl) => Math.hypot(px - isl.x, pz - isl.z) < 60);
        if (!nearNamed) {
          container(px, pz, h, shipColors[Math.floor(rnd() * shipColors.length)]!);
        }
      }
      if (h >= 2.5 && chests.length < 240 && rnd() < 0.18) {
        chests.push({ x: px + (rnd() - 0.5) * 10, z: pz + (rnd() - 0.5) * 10, y: h + 0.2, rot: rnd() * 3 });
      }
    }
  }

  // Dock ~20 ridable moored harbor ships cleanly along coastal bay waters clear of moving channels
  let mooredId = 0;
  for (let gx = -780; gx <= 780 && mooredId < 20; gx += 120) {
    for (let gz = -780; gz <= 780 && mooredId < 20; gz += 120) {
      if (overlapsChannel(gx, gz, 38, 38)) continue;
      if (channelSignedDist(gx, gz) > 10) continue;
      if (terrainHeightAt(terrain, gx, gz) > 0) continue;
      const alongX = Math.abs(gx) > Math.abs(gz);
      const id = mooredId++;
      mooredShips.push({
        id,
        name: `${shipNames[id % shipNames.length]} ${id + 1}`,
        homeX: gx,
        homeZ: gz,
        homeYaw: alongX ? Math.PI / 2 : 0,
        x: gx,
        z: gz,
        yaw: alongX ? Math.PI / 2 : 0,
        speed: 0,
        w: alongX ? 58 : 18,
        d: alongX ? 18 : 58,
        deckY: 4.2,
        color: shipColors[id % shipColors.length]!,
      });
    }
  }

  // Carrier flight deck is walkable and the supplied model renders its hull and island.
  const carrierX = -145;
  add({ x: carrierX, z: 0, w: 190, d: 56, h: 0.6, y0: 16.2, kind: "floor", color: "#778081", visual: false, mat: "metal" });
  for (let x = carrierX - 70; x <= carrierX + 70; x += 35) {
    add({ x, z: 0, w: 0.18, d: 42, h: 0.04, y0: 16.82, kind: "floor", color: "#d8d8ca", mat: "concrete" });
  }
  chests.push(
    { x: carrierX - 58, z: -15, y: 16.8, rot: 0 },
    { x: carrierX - 12, z: 18, y: 16.8, rot: 1 },
    { x: carrierX + 47, z: -17, y: 16.8, rot: 0.5 },
    { x: carrierX + 66, z: 12, y: 16.8, rot: 1.8 },
  );

  // Offshore platform with 4 towers and stairs.
  const rigX = 470;
  const rigZ = -365;
  platform(rigX, rigZ, 70, 56, 20, "#6e7775", "#b8c0c4", "metal");
  for (const [x, z] of [[rigX - 25, rigZ - 15], [rigX + 25, rigZ - 15], [rigX - 25, rigZ + 15], [rigX + 25, rigZ + 15]] as const) {
    add({ x, z, w: 2.4, d: 2.4, h: 20, y0: 0, kind: "tower", color: "#64748b", mat: "metal" });
  }
  floor(rigX, rigZ, 78, 64, 20, "#b8c0c4", "metal");
  stairs(rigX - 42, rigZ + 24, "east", 20, 17, "#94a3b8", "metal");
  chests.push({ x: rigX - 18, z: rigZ + 8, y: 20, rot: 0.7 }, { x: rigX + 20, z: rigZ - 10, y: 20, rot: 1.4 });

  // Container parkour on named industrial islands.
  const cargo = [
    { x: -610, z: -95 }, { x: 585, z: 150 }, { x: -165, z: 470 }, { x: -555, z: 505 },
    { x: -145, z: -405 }, { x: 340, z: -650 }, { x: 515, z: 595 },
    { x: -540, z: -480 }, { x: -730, z: -680 }, { x: 740, z: -720 }, { x: -740, z: 680 }, { x: 750, z: 730 },
  ];
  cargo.forEach(({ x, z }, i) => {
    const base = 3;
    const colors = ["#c26446", "#5b8696", "#64806c", "#c89d4e"];
    const color = colors[i % colors.length] ?? "#5b8696";
    container(x - 20, z - 10, base, color);
    container(x - 20, z - 10, base + 2.92, "#749098", 11.6, 4.7);
    container(x + 2, z + 10, base, "#93604a", 12, 5);
    container(x + 24, z - 12, base, "#67806c", 12, 5);
    add({ x: x - 6, z: z + 10, w: 9, d: 2.6, h: 0.4, y0: base + 2.6, kind: "step", color: "#d8bfa0", mat: "wood" });
    add({ x: x - 1, z: z + 10, w: 9, d: 2.6, h: 0.4, y0: base + 5.2, kind: "step", color: "#d8bfa0", mat: "wood" });
    floor(x + 1, z + 10, 4, 4, base + 5.6, "#b8c0c4", "metal");
  });

  // Carrier-area catwalks
  const bridge = (x: number, z: number, w: number, d: number, top: number) => {
    add({ x, z, w, d, h: 0.45, y0: top - 0.45, kind: "floor", color: "#cbd5e1", mat: "metal" });
    add({ x, z: z - d / 2, w, d: 0.14, h: 0.75, y0: top, kind: "wall", color: "#64748b", mat: "metal" });
    add({ x, z: z + d / 2, w, d: 0.14, h: 0.75, y0: top, kind: "wall", color: "#64748b", mat: "metal" });
  };
  bridge(-145, -245, 4, 106, 8);
  bridge(-145, 245, 4, 106, 8);
  bridge(175, 0, 116, 4, 8);
  bridge(-390, -95, 104, 4, 7);
  bridge(425, 150, 100, 4, 7);
  stairs(-145, -298, "south", 8, 7, "#94a3b8", "metal");
  stairs(-145, 298, "north", 8, 7, "#94a3b8", "metal");
  stairs(117, 0, "west", 8, 7, "#94a3b8", "metal");
  stairs(-442, -95, "east", 7, 6, "#94a3b8", "metal");
  stairs(375, 150, "east", 7, 6, "#94a3b8", "metal");

  // Wide wooden boardwalks & elevated steel highway bridges across channels
  const islandLinks: { from: [number, number]; to: [number, number]; top: number; timber: boolean; bw: number }[] = [
    { from: [190, 305], to: [255, 440], top: 8, timber: true, bw: 8 },
    { from: [128, 260], to: [-102, 430], top: 8.5, timber: true, bw: 8 },
    { from: [-345, -260], to: [-198, -365], top: 14, timber: true, bw: 8 },
    { from: [-435, -225], to: [-560, -142], top: 8, timber: true, bw: 8 },
    { from: [65, -340], to: [-88, -380], top: 8, timber: true, bw: 8 },
    { from: [155, -340], to: [418, -365], top: 14, timber: false, bw: 8 },
    { from: [-50, -690], to: [290, -650], top: 8, timber: true, bw: 8 },
    { from: [-148, -660], to: [-495, -515], top: 14, timber: false, bw: 8 },
    { from: [312, 480], to: [460, 560], top: 8, timber: true, bw: 8 },
    { from: [-505, 505], to: [-232, 470], top: 8, timber: false, bw: 8 },
    { from: [390, -650], to: [695, -700], top: 9, timber: false, bw: 8 },
    { from: [-588, -515], to: [-685, -645], top: 9, timber: false, bw: 8 },
    { from: [-340, 0], to: [430, 0], top: 14.5, timber: false, bw: 10 },
    { from: [180, -300], to: [180, 210], top: 14.5, timber: true, bw: 10 },
    { from: [-690, -45], to: [-690, 440], top: 14.5, timber: false, bw: 9 },
    { from: [680, -340], to: [680, 480], top: 14.5, timber: false, bw: 9 },
  ];

  for (const link of islandLinks) {
    const [x0, z0] = link.from;
    const [x1, z1] = link.to;
    const deckColor = link.timber ? "#e2cbb2" : "#cbd5e1";
    const mat: NavalMat = link.timber ? "wood" : "metal";
    const h = link.top + (rnd() < 0.5 ? 0 : 0.8);
    const cornerX = x1;
    const cornerZ = z0;
    span(x0, z0, cornerX, cornerZ, h, link.timber, link.bw);
    span(cornerX, cornerZ, x1, z1, h, link.timber, link.bw);
    floor(cornerX, cornerZ, link.bw + 2, link.bw + 2, h, deckColor, mat);
    const stairSteps = Math.max(5, Math.round(h / 0.85));
    stairs(x0, z0, x1 >= x0 ? "west" : "east", h, stairSteps, deckColor, mat);
    stairs(x1, z1, z1 >= z0 ? "north" : "south", h, stairSteps, deckColor, mat);
  }

  const dockSeeds: [number, number][] = [
    [25, -180], [285, 130], [-290, -140], [50, 390],
    [390, -180], [-280, 330], [180, -520], [-420, -410],
  ];
  for (const [dx, dz] of dockSeeds) {
    const horiz = rnd() < 0.5;
    const count = 3 + Math.floor(rnd() * 3);
    const step = 14 + rnd() * 5;
    const top = 1.6 + rnd() * 1.8;
    for (let k = 0; k < count; k++) {
      const px = dx + (horiz ? (k - count / 2) * step : (rnd() - 0.5) * 6);
      const pz = dz + (horiz ? (rnd() - 0.5) * 6 : (k - count / 2) * step);
      floor(px, pz, 8, 6, top, "#e2cbb2", "wood");
    }
  }

  const pois: NavalPoi[] = [
    { name: "Fleet Carrier", x: carrierX, z: 0, big: true },
    ...islands.map(({ name, x, z }) => ({ name, x, z })),
    { name: "Rig Helipad", x: rigX, z: rigZ },
  ];
  const tops: NavalTop[] = [
    { x: rigX - 25, z: rigZ - 15, y: 32 }, { x: rigX + 25, z: rigZ - 15, y: 32 },
    { x: rigX - 25, z: rigZ + 15, y: 32 }, { x: rigX + 25, z: rigZ + 15, y: 32 },
    { x: -610, z: -95, y: 12 }, { x: 585, z: 150, y: 12 }, { x: -165, z: 470, y: 12 },
    { x: -555, z: 505, y: 12 }, { x: 340, z: -650, y: 12 }, { x: 515, z: 595, y: 12 },
    { x: -145, z: -405, y: 12 }, { x: -540, z: -480, y: 12 }, { x: -730, z: -680, y: 12 },
    { x: 740, z: -720, y: 12 }, { x: -740, z: 680, y: 12 }, { x: 750, z: 730, y: 12 },
  ];
  const pads = pois.slice(1).map((poi, i) => ({ x: poi.x + (i % 2 === 0 ? 23 : -23), z: poi.z + 20 }));
  const vehicleSpots: { x: number; z: number; yaw: number }[] = [
    { x: -205, z: -18, yaw: 0 }, { x: -170, z: 19, yaw: 1 }, { x: -105, z: -17, yaw: 0 },
    { x: -72, z: 18, yaw: 2 }, { x: -620, z: -80, yaw: 0 }, { x: -600, z: -115, yaw: 1 },
    { x: 570, z: 135, yaw: 0 }, { x: 595, z: 165, yaw: 1 }, { x: -180, z: 450, yaw: 2 },
    { x: -145, z: 490, yaw: 0 }, { x: -570, z: 490, yaw: 2 }, { x: 520, z: 575, yaw: 1 },
    { x: 190, z: 245, yaw: 0 }, { x: 260, z: 465, yaw: 1.5 },
  ];
  for (let gx = -760; gx <= 760 && vehicleSpots.length < 50; gx += 190) {
    for (let gz = -760; gz <= 760 && vehicleSpots.length < 50; gz += 190) {
      if (overlapsChannel(gx, gz, 18, 18)) continue;
      const h = terrainHeightAt(terrain, gx, gz);
      if (h < 2.75 || h > 4.2) continue;
      if (vehicleSpots.some((v) => Math.hypot(v.x - gx, v.z - gz) < 40)) continue;
      vehicleSpots.push({ x: gx, z: gz, yaw: rnd() * Math.PI * 2 });
    }
  }
  const lamps = islands.filter((i) => !i.beach).map(({ x, z }) => ({ x, z }));
  const neon = [] as { x: number; y: number; z: number; w: number; h: number; d: number; color: string }[];

  return {
    size: 1800,
    pois,
    boxes,
    terrain,
    chests,
    tops,
    pads,
    vehicleSpots,
    islands,
    sectors,
    boulders,
    mooredShips,
    palms,
    loungers,
    lamps,
    neon,
    trees: [] as { x: number; z: number; s: number }[],
  };
}

export const ARCHIPELAGO_WORLD = buildArchipelago();
export const NAVAL_SUB_COUNT = 5;
export const NAVAL_SUBSONIC_SPEED = 420;
export const NAVAL_MISSILE_SPEED = 520;
export const SPEED_OF_SOUND_NAVAL = 343;
export const HYDROFOIL_WATER_SPEED = 120;
export const HYDROFOIL_MACH30_SPEED = SPEED_OF_SOUND_NAVAL * 30; // 10,290 m/s (Mach 30)

export type NavalVessel = {
  id: number;
  kind: "liner" | "corvette";
  name: string;
  pilotBotId: number | null;
  fireCd: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  prevYaw: number;
  speed: number;
  route: { x: number; z: number; rx: number; rz: number; rate: number; phase: number };
  deckW: number;
  deckL: number;
  deckY: number;
};

export type NavalSubmarine = {
  id: number;
  name: string;
  pilotBotId: number | null;
  fireCd: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  route: { x: number; z: number; rx: number; rz: number; rate: number; phase: number };
};

export type NavalMissile = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  life: number;
  shooterBotId?: number | null;
};

export const navalFleet: {
  vessels: NavalVessel[];
  submarines: NavalSubmarine[];
  hydrofoils: NavalHydrofoil[];
  missiles: NavalMissile[];
} = {
  vessels: [],
  submarines: [],
  hydrofoils: [],
  missiles: [],
};

const HYDROFOIL_SPOTS: [number, number, number][] = [
  [-145, 52, -Math.PI / 2],
  [120, 175, 0.6],
  [-310, -205, -0.8],
  [375, -310, 1.2],
  [-535, -10, 0],
  [-75, 395, 2.2],
  [190, 260, -1.2],
  [585, 110, 2.5],
  [-580, -60, 0.3],
  [-145, -365, 1.7],
];

const CITY_HYDROFOIL_SPOTS: [number, number, number][] = [
  [615, -365, Math.PI / 2],
  [-432, 60, -Math.PI / 2],
];

const BACKROOMS_HYDROFOIL_SPOTS: [number, number, number][] = [
  [500, -490, -Math.PI / 2],
  [-190, -140, 0.7],
  [190, 140, -2.3],
  [-380, 260, 0.4],
  [380, -240, 2.1],
  [0, 144, Math.PI],
];

const MEGA_HYDROFOIL_SPOTS: [number, number, number][] = [
  [1320, 1320, -Math.PI / 4],
  [1580, 1580, (Math.PI * 3) / 4],
  [1320, 1620, 0.5],
  [1620, 1300, -1.8],
  [-460, 0, Math.PI / 2],
  [460, 0, -Math.PI / 2],
];

export function resetNavalFleet(mapId: MapId = "naval", vehicleMode: boolean | "all" | "only" | "normal" | "off" = "all") {
  const mode = vehicleMode === true ? "all" : vehicleMode === false ? "off" : vehicleMode;
  const includeOp = mode === "all" || mode === "only";
  const isOnly = mode === "only";
  navalFleet.missiles.splice(0, navalFleet.missiles.length);
  if (mode === "off") {
    navalFleet.hydrofoils.splice(0, navalFleet.hydrofoils.length);
    navalFleet.vessels.splice(0, navalFleet.vessels.length);
    navalFleet.submarines.splice(0, navalFleet.submarines.length);
    return;
  }
  const spots =
    mapId === "city"
      ? CITY_HYDROFOIL_SPOTS
      : mapId === "backrooms"
        ? BACKROOMS_HYDROFOIL_SPOTS
        : mapId === "mega"
          ? MEGA_HYDROFOIL_SPOTS
          : mapId === "sky"
            ? SKY_HYDROFOIL_SPOTS
            : HYDROFOIL_SPOTS;
  if (includeOp) {
    const baseHydro = spots.map(([x, z, yaw], id) => ({
      id,
      name: `Hydrofoil ${id + 1}`,
      pilotBotId: null as number | null,
      hp: 380,
      maxHp: 380,
      destroyed: false,
      homeX: x,
      homeZ: z,
      homeYaw: yaw,
      x,
      y: mapId === "backrooms" ? 36.85 : mapId === "sky" ? SKY_DECK_Y + 0.85 : 0.85,
      z,
      yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      airborne: false,
    }));
    if (isOnly) {
      const rMax = mapId === "mega" ? 1650 : 620;
      for (let k = baseHydro.length; k < 24; k++) {
        const ang = k * 2.3999632 + 0.3;
        const rad = 120 + Math.sqrt((k + 0.5) / 24) * (rMax - 120);
        const hx = Math.cos(ang) * rad;
        const hz = Math.sin(ang) * rad;
        baseHydro.push({
          id: k,
          name: `Hydrofoil ${k + 1}`,
          pilotBotId: null,
          hp: 380,
          maxHp: 380,
          destroyed: false,
          homeX: hx,
          homeZ: hz,
          homeYaw: ang,
          x: hx,
          y: mapId === "backrooms" ? 36.85 : mapId === "sky" ? SKY_DECK_Y + 0.85 : 0.85,
          z: hz,
          yaw: ang,
          pitch: 0,
          roll: 0,
          speed: 0,
          airborne: false,
        });
      }
    }
    navalFleet.hydrofoils.splice(0, navalFleet.hydrofoils.length, ...baseHydro);
  } else {
    navalFleet.hydrofoils.splice(0, navalFleet.hydrofoils.length);
  }
  if (mapId !== "naval") {
    navalFleet.vessels.splice(0, navalFleet.vessels.length);
    navalFleet.submarines.splice(0, navalFleet.submarines.length);
    return;
  }
  for (const ms of ARCHIPELAGO_WORLD.mooredShips) {
    ms.x = ms.homeX;
    ms.z = ms.homeZ;
    ms.yaw = ms.homeYaw;
    ms.speed = 0;
  }
  navalFleet.vessels.splice(0, navalFleet.vessels.length,
    { id: 0, kind: "liner", name: "Oceanic Empress", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 180, z: 5, rx: 120, rz: 95, rate: 0.09, phase: 0 }, deckW: 18, deckL: 86, deckY: 8 },
    { id: 1, kind: "liner", name: "Aurora Star", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 395, z: 345, rx: 75, rz: 70, rate: 0.085, phase: 1.1 }, deckW: 18, deckL: 86, deckY: 8 },
    { id: 2, kind: "corvette", name: "Corvette One", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 680, z: -130, rx: 100, rz: 90, rate: 0.11, phase: 2.1 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 3, kind: "corvette", name: "Corvette Two", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: -700, z: 70, rx: 90, rz: 105, rate: 0.1, phase: 4.2 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 4, kind: "corvette", name: "Corvette Three", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 65, z: -515, rx: 120, rz: 55, rate: 0.115, phase: 0.8 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 5, kind: "corvette", name: "Corvette Four", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: -375, z: 250, rx: 85, rz: 65, rate: 0.11, phase: 2.8 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 6, kind: "corvette", name: "Corvette Five", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 110, z: 605, rx: 115, rz: 55, rate: 0.11, phase: 4.9 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 7, kind: "corvette", name: "Corvette Six", pilotBotId: null, fireCd: 0, x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 290, z: -180, rx: 65, rz: 60, rate: 0.125, phase: 5.1 }, deckW: 10, deckL: 42, deckY: 5 },
  );
  if (includeOp) {
    navalFleet.submarines.splice(0, navalFleet.submarines.length,
      ...[
        { x: -220, z: -250, rx: 100, rz: 76, rate: 0.08, phase: 0.5 },
        { x: 700, z: -500, rx: 78, rz: 62, rate: 0.07, phase: 1.6 },
        { x: 720, z: 390, rx: 62, rz: 95, rate: 0.075, phase: 2.7 },
        { x: -700, z: 305, rx: 84, rz: 95, rate: 0.065, phase: 3.8 },
        { x: 80, z: 735, rx: 175, rz: 46, rate: 0.06, phase: 4.9 },
      ].map((route, id) => ({
        id,
        name: `Missile Sub ${id + 1}`,
        pilotBotId: null,
        fireCd: 0,
        x: route.x + Math.cos(route.phase) * route.rx,
        y: 0.8,
        z: route.z + Math.sin(route.phase) * route.rz,
        yaw: 0,
        speed: 48,
        route,
      })),
    );
  } else {
    navalFleet.submarines.splice(0, navalFleet.submarines.length);
  }
  updateNavalFleet(0, -1, -1);
}

function updateRoute(
  item: { x: number; z: number; yaw: number; speed: number; route: { x: number; z: number; rx: number; rz: number; rate: number; phase: number } },
  time: number,
) {
  const angle = item.route.phase + time * item.route.rate;
  const dx = -Math.sin(angle) * item.route.rx * item.route.rate;
  const dz = Math.cos(angle) * item.route.rz * item.route.rate;
  item.x = item.route.x + Math.cos(angle) * item.route.rx;
  item.z = item.route.z + Math.sin(angle) * item.route.rz;
  item.yaw = Math.atan2(-dx, -dz);
  item.speed = Math.hypot(dx, dz);
}

export function updateNavalFleet(time: number, pilotedSubmarineId: number, pilotedVesselId = -1) {
  for (const vessel of navalFleet.vessels) {
    vessel.prevX = vessel.x;
    vessel.prevY = vessel.y;
    vessel.prevZ = vessel.z;
    vessel.prevYaw = vessel.yaw;
    if (vessel.id === pilotedVesselId || vessel.pilotBotId !== null) continue;
    updateRoute(vessel, time);
  }
  for (const submarine of navalFleet.submarines) {
    if (submarine.id === pilotedSubmarineId || submarine.pilotBotId !== null) continue;
    updateRoute(submarine, time);
    submarine.y = 0.8;
  }
}

export function updateSubmarineSpeed(speed: number, throttle: number, afterburner: boolean, dt: number) {
  if (throttle > 0) {
    const max = afterburner ? NAVAL_SUBSONIC_SPEED : 80;
    const acceleration = afterburner ? 500 : 55;
    return Math.min(max, speed + acceleration * dt);
  }
  if (throttle < 0) return Math.max(0, speed - 90 * dt);
  return speed * Math.exp(-0.2 * dt);
}

export function updateShipSpeed(speed: number, throttle: number, boost: boolean, dt: number, isLiner: boolean) {
  if (throttle > 0) {
    const max = boost ? (isLiner ? 52 : 70) : isLiner ? 28 : 42;
    const acc = boost ? 38 : 22;
    return Math.min(max, speed + acc * dt);
  }
  if (throttle < 0) return Math.max(-14, speed - 26 * dt);
  return speed * Math.exp(-0.5 * dt);
}

export function updateHydrofoilSpeed(speed: number, throttle: number, afterburner: boolean, dt: number) {
  if (afterburner) {
    const acc = throttle < 0 ? -650 : 280;
    return Math.max(0, Math.min(HYDROFOIL_MACH30_SPEED, speed + acc * dt));
  }
  if (throttle > 0) {
    return Math.min(HYDROFOIL_WATER_SPEED, speed + 75 * dt);
  }
  if (throttle < 0) {
    return Math.max(-25, speed - 140 * dt);
  }
  return speed * Math.exp(-0.35 * dt);
}

export function makeNavalMissile(sub: NavalSubmarine, id: number, shooterBotId: number | null = null): NavalMissile {
  const vx = -Math.sin(sub.yaw) * NAVAL_MISSILE_SPEED;
  const vz = -Math.cos(sub.yaw) * NAVAL_MISSILE_SPEED;
  return { id, x: sub.x + vx * 0.035, y: sub.y + 2.2, z: sub.z + vz * 0.035, vx, vy: 0, vz, yaw: sub.yaw, life: 3.2, shooterBotId };
}

export function makeVesselShot(v: { x: number; z: number; yaw: number; deckY: number }, id: number, shooterBotId: number | null = null): NavalMissile {
  const speed = 340;
  const vx = -Math.sin(v.yaw) * speed;
  const vz = -Math.cos(v.yaw) * speed;
  return { id, x: v.x + vx * 0.08, y: v.deckY + 2.2, z: v.z + vz * 0.08, vx, vy: 0, vz, yaw: v.yaw, life: 2.4, shooterBotId };
}

export function makeHydrofoilShot(h: NavalHydrofoil, id: number, shooterBotId: number | null = null): NavalMissile {
  const speed = Math.max(600, Math.abs(h.speed) + 450);
  const cp = Math.cos(h.pitch);
  const vx = -Math.sin(h.yaw) * cp * speed;
  const vy = Math.sin(h.pitch) * speed;
  const vz = -Math.cos(h.yaw) * cp * speed;
  return { id, x: h.x - Math.sin(h.yaw) * 7, y: h.y + 1.4, z: h.z - Math.cos(h.yaw) * 7, vx, vy, vz, yaw: h.yaw, life: 2.0, shooterBotId };
}

export function shipOnDeck(x: number, z: number, y: number) {
  for (const vessel of navalFleet.vessels) {
    const dx = x - vessel.x;
    const dz = z - vessel.z;
    const c = Math.cos(vessel.yaw);
    const s = Math.sin(vessel.yaw);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    if (Math.abs(localX) <= vessel.deckW / 2 && Math.abs(localZ) <= vessel.deckL / 2 && Math.abs(y - (vessel.y + vessel.deckY)) <= 2) {
      return vessel.id;
    }
  }
  return -1;
}

resetNavalFleet();
