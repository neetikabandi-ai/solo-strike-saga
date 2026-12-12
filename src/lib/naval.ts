export type MapId = "city" | "naval";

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

export type NavalOrganicIsland = {
  id: number;
  name?: string;
  x: number;
  z: number;
  top: number;
  beach: boolean;
  slopeWidth: number;
  maxR: number;
  radii: number[];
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

export function sampleIslandRadius(isl: NavalOrganicIsland, angle: number): number {
  const n = isl.radii.length;
  const tau = Math.PI * 2;
  const norm = ((angle % tau) + tau) % tau;
  const f = (norm / tau) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const frac = f - Math.floor(f);
  return isl.radii[i0]! * (1 - frac) + isl.radii[i1]! * frac;
}

export function islandHeightAt(isl: NavalOrganicIsland, px: number, pz: number, radius = 0): number {
  const dx = px - isl.x;
  const dz = pz - isl.z;
  const dist = Math.hypot(dx, dz);
  if (dist > isl.maxR + radius) return 0;
  const r = sampleIslandRadius(isl, Math.atan2(dz, dx));
  const outer = r + radius * 0.35;
  if (dist >= outer) return 0;
  const inner = Math.max(2, r - isl.slopeWidth);
  if (dist <= inner) return isl.top;
  return isl.top * ((outer - dist) / Math.max(0.5, outer - inner));
}

const ROUTE_CLEARANCE = [
  { x: -145, z: 0, rx: 108, rz: 38, rect: true },
  { x: 180, z: 5, rx: 155, rz: 130, rect: false },
  { x: 395, z: 345, rx: 110, rz: 105, rect: false },
  { x: 680, z: -130, rx: 122, rz: 112, rect: false },
  { x: -700, z: 70, rx: 112, rz: 127, rect: false },
  { x: 65, z: -515, rx: 142, rz: 77, rect: false },
  { x: -375, z: 250, rx: 107, rz: 87, rect: false },
  { x: 110, z: 605, rx: 137, rz: 77, rect: false },
  { x: 290, z: -180, rx: 87, rz: 82, rect: false },
  { x: -220, z: -250, rx: 118, rz: 94, rect: false },
  { x: 700, z: -500, rx: 96, rz: 80, rect: false },
  { x: 720, z: 390, rx: 80, rz: 113, rect: false },
  { x: -700, z: 305, rx: 102, rz: 113, rect: false },
  { x: 80, z: 735, rx: 193, rz: 64, rect: false },
] as const;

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
  const organicIslands: NavalOrganicIsland[] = [];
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

  let organicId = 0;
  /** Creates a curved, multi-harmonic irregular organic island with sloped sandy/rocky shores. */
  const makeOrganicIsland = (
    cx: number,
    cz: number,
    baseRx: number,
    baseRz: number,
    top: number,
    beach: boolean,
    name?: string,
  ): NavalOrganicIsland => {
    const N = 40;
    const a1 = 0.24 + rnd() * 0.14;
    const a2 = 0.15 + rnd() * 0.12;
    const a3 = 0.09 + rnd() * 0.09;
    const a4 = 0.05 + rnd() * 0.06;
    const p1 = rnd() * Math.PI * 2;
    const p2 = rnd() * Math.PI * 2;
    const p3 = rnd() * Math.PI * 2;
    const p4 = rnd() * Math.PI * 2;
    const coveAngle = rnd() * Math.PI * 2;
    const radii: number[] = [];
    let maxR = 0;

    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      const ell = (baseRx * baseRz) / Math.hypot(baseRz * Math.cos(th), baseRx * Math.sin(th));
      const wave =
        1 +
        a1 * Math.sin(2 * th + p1) +
        a2 * Math.cos(3 * th + p2) +
        a3 * Math.sin(5 * th + p3) +
        a4 * Math.cos(7 * th + p4);
      // Carve an asymmetric bay/cove on one side for unmistakably organic coastlines
      const coveDiff = Math.atan2(Math.sin(th - coveAngle), Math.cos(th - coveAngle));
      const cove = Math.exp(-coveDiff * coveDiff * 2.2) * 0.26;
      const r = Math.max(16, ell * wave * (1 - cove));
      radii.push(r);
      if (r > maxR) maxR = r;
    }

    const slopeWidth = beach ? 11 : 7;
    const isl: NavalOrganicIsland = {
      id: organicId++,
      ...(name !== undefined ? { name } : {}),
      x: cx,
      z: cz,
      top,
      beach,
      slopeWidth,
      maxR,
      radii,
    };
    organicIslands.push(isl);
    sectors.push({ x: cx, z: cz, w: maxR * 1.6, d: maxR * 1.6, beach });

    // Scatter jagged coastal boulders right along the curved shoreline
    const rockCount = beach ? 4 : 6;
    for (let k = 0; k < rockCount; k++) {
      const ang = rnd() * Math.PI * 2;
      const sr = sampleIslandRadius(isl, ang);
      const rx = cx + Math.cos(ang) * (sr - 1.5);
      const rz = cz + Math.sin(ang) * (sr - 1.5);
      if (overlapsChannel(rx, rz, 4, 4)) continue;
      boulders.push({
        x: rx,
        y: 0.4 + rnd() * 0.6,
        z: rz,
        sx: 3.2 + rnd() * 4.8,
        sy: 1.4 + rnd() * 2.4,
        sz: 3.2 + rnd() * 4.8,
        ry: rnd() * Math.PI * 2,
        rz: (rnd() - 0.5) * 0.35,
      });
    }
    return isl;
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

  const umbrellaColors = ["#f43f5e", "#0ea5e9", "#f59e0b", "#10b981", "#ec4899"];
  const beachIslands = islands.filter((isl) => isl.beach);

  for (const [idx, island] of islands.entries()) {
    const org = makeOrganicIsland(
      island.x,
      island.z,
      island.w * 0.58,
      island.d * 0.58,
      island.top,
      !!island.beach,
      island.name,
    );

    if (island.beach) {
      for (let p = 0; p < 9; p++) {
        const ang = (p / 9) * Math.PI * 2 + rnd() * 0.35;
        const sr = sampleIslandRadius(org, ang);
        const dist = sr * (0.25 + rnd() * 0.42);
        palms.push({
          x: island.x + Math.cos(ang) * dist,
          z: island.z + Math.sin(ang) * dist,
          y: island.top + 0.15,
          scale: 0.95 + rnd() * 0.35,
          rot: idx * 1.1 + p * 0.9,
        });
      }

      const bedCount = island.w >= 120 ? 11 : 8;
      for (let b = 0; b < bedCount; b++) {
        const ang = 0.25 + (b / bedCount) * Math.PI * 1.3;
        const sr = sampleIslandRadius(org, ang);
        const dist = Math.max(8, sr - org.slopeWidth - 3.5);
        loungers.push({
          x: island.x + Math.cos(ang) * dist,
          z: island.z + Math.sin(ang) * dist,
          y: island.top,
          yaw: -ang + Math.PI / 2,
          color: umbrellaColors[(idx + b) % umbrellaColors.length]!,
          umbrella: b % 2 === 0,
        });
      }
    } else if (idx >= 13) {
      for (let p = 0; p < 3; p++) {
        const ang = rnd() * Math.PI * 2;
        const sr = sampleIslandRadius(org, ang);
        palms.push({
          x: island.x + Math.cos(ang) * sr * 0.45,
          z: island.z + Math.sin(ang) * sr * 0.45,
          y: island.top + 0.2,
          scale: 1.05 + rnd() * 0.2,
          rot: idx + p,
        });
      }
    }

    chests.push(
      { x: island.x - 14, z: island.z - 8, y: island.top + 0.2, rot: 0.2 },
      { x: island.x + 15, z: island.z + 10, y: island.top + 0.2, rot: 1.2 },
      { x: island.x + 2, z: island.z - 18, y: island.top + 0.2, rot: 0.6 },
    );
  }

  // Dense irregular organic island network + moored harbor ship fleets across non-channel waters
  const shipColors = ["#52626d", "#74503e", "#3d5e66", "#d8e0e6", "#4f6258"];
  const shipNames = ["Cargo Freighter", "Harbor Tanker", "Patrol Frigate", "Supply Cruiser", "Coastal Cutter"];
  let mooredId = 0;

  for (let gx = -840; gx <= 840; gx += 105) {
    for (let gz = -840; gz <= 840; gz += 105) {
      if (overlapsChannel(gx, gz, 46, 46)) continue;
      if (Math.abs(gx - 470) < 70 && Math.abs(gz - -365) < 60) continue;
      const onNamedIsland = islands.some(
        (isl) => Math.hypot(gx - isl.x, gz - isl.z) < Math.max(isl.w, isl.d) * 0.72,
      );
      if (onNamedIsland) continue;

      const roll = rnd();
      const nearBeach = beachIslands.some((b) => Math.hypot(gx - b.x, gz - b.z) < 250);

      if (roll < 0.24) {
        const alongX = rnd() < 0.5;
        const deckY = 4.2;
        for (const offset of [-18, 18] as const) {
          const sx = alongX ? gx : gx + offset;
          const sz = alongX ? gz + offset : gz;
          const sw = alongX ? 60 : 19;
          const sd = alongX ? 19 : 60;
          const color = shipColors[Math.floor(rnd() * shipColors.length)]!;
          const yaw = alongX ? Math.PI / 2 : 0;
          const id = mooredId++;
          mooredShips.push({
            id,
            name: `${shipNames[id % shipNames.length]} ${id + 1}`,
            homeX: sx,
            homeZ: sz,
            homeYaw: yaw,
            x: sx,
            z: sz,
            yaw,
            speed: 0,
            w: sw,
            d: sd,
            deckY,
            color,
          });
        }
        floor(gx, gz, alongX ? 10 : 54, alongX ? 54 : 10, deckY, "#d8bfa0", "wood");
        stairs(gx, gz + (alongX ? 27 : 0), alongX ? "south" : "east", deckY, 6, "#d8bfa0", "wood");
        if (rnd() < 0.32) chests.push({ x: gx, z: gz, y: deckY, rot: rnd() * 3 });
      } else {
        const isBeach = nearBeach || roll < 0.5;
        const jx = gx + (rnd() - 0.5) * 28;
        const jz = gz + (rnd() - 0.5) * 28;
        const rx = 56 + rnd() * 34;
        const rz = 56 + rnd() * 34;
        if (overlapsChannel(jx, jz, rx * 0.72, rz * 0.72)) continue;
        const top = 2.4 + Math.floor(rnd() * 3) * 0.8;
        const org = makeOrganicIsland(jx, jz, rx, rz, top, isBeach);

        if (isBeach && palms.length < 150 && rnd() < 0.55) {
          const ang = rnd() * Math.PI * 2;
          const sr = sampleIslandRadius(org, ang);
          palms.push({
            x: jx + Math.cos(ang) * sr * 0.42,
            z: jz + Math.sin(ang) * sr * 0.42,
            y: top + 0.15,
            scale: 0.95 + rnd() * 0.35,
            rot: rnd() * Math.PI * 2,
          });
        }
        if (isBeach && loungers.length < 115 && rnd() < 0.3) {
          const ang = rnd() * Math.PI * 2;
          const sr = sampleIslandRadius(org, ang);
          const dist = Math.max(6, sr - org.slopeWidth - 3);
          loungers.push({
            x: jx + Math.cos(ang) * dist,
            z: jz + Math.sin(ang) * dist,
            y: top,
            yaw: -ang + Math.PI / 2,
            color: umbrellaColors[Math.floor(rnd() * umbrellaColors.length)]!,
            umbrella: rnd() < 0.65,
          });
        }
        if (!isBeach && rnd() < 0.25) {
          container(jx + (rnd() - 0.5) * 16, jz + (rnd() - 0.5) * 16, top, shipColors[Math.floor(rnd() * shipColors.length)]!);
        }
        if (chests.length < 240 && rnd() < 0.26) {
          chests.push({ x: jx + (rnd() - 0.5) * 14, z: jz + (rnd() - 0.5) * 14, y: top + 0.2, rot: rnd() * 3 });
        }
      }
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
  ];
  const pads = pois.slice(1).map((poi, i) => ({ x: poi.x + (i % 2 === 0 ? 23 : -23), z: poi.z + 20 }));
  const vehicleSpots = [
    { x: -205, z: -18, yaw: 0 }, { x: -170, z: 19, yaw: 1 }, { x: -105, z: -17, yaw: 0 },
    { x: -72, z: 18, yaw: 2 }, { x: -620, z: -80, yaw: 0 }, { x: -600, z: -115, yaw: 1 },
    { x: 570, z: 135, yaw: 0 }, { x: 595, z: 165, yaw: 1 }, { x: -180, z: 450, yaw: 2 },
    { x: -145, z: 490, yaw: 0 }, { x: -570, z: 490, yaw: 2 }, { x: 520, z: 575, yaw: 1 },
    { x: 190, z: 245, yaw: 0 }, { x: 260, z: 465, yaw: 1.5 },
  ];
  const lamps = islands.filter((i) => !i.beach).map(({ x, z }) => ({ x, z }));
  const neon = [] as { x: number; y: number; z: number; w: number; h: number; d: number; color: string }[];

  return {
    size: 1800,
    pois,
    boxes,
    organicIslands,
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
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  route: { x: number; z: number; rx: number; rz: number; rate: number; phase: number };
};

export type NavalMissile = { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; life: number };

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
];

const CITY_HYDROFOIL_SPOTS: [number, number, number][] = [
  [615, -365, Math.PI / 2],
  [-432, 60, -Math.PI / 2],
];

export function resetNavalFleet(mapId: MapId = "naval") {
  navalFleet.missiles.splice(0, navalFleet.missiles.length);
  const spots = mapId === "city" ? CITY_HYDROFOIL_SPOTS : HYDROFOIL_SPOTS;
  navalFleet.hydrofoils.splice(
    0,
    navalFleet.hydrofoils.length,
    ...spots.map(([x, z, yaw], id) => ({
      id,
      name: `Hydrofoil ${id + 1}`,
      pilotBotId: null,
      homeX: x,
      homeZ: z,
      homeYaw: yaw,
      x,
      y: 0.7,
      z,
      yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      airborne: false,
    })),
  );
  if (mapId === "city") {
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
    { id: 0, kind: "liner", name: "Oceanic Empress", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 180, z: 5, rx: 120, rz: 95, rate: 0.09, phase: 0 }, deckW: 18, deckL: 86, deckY: 8 },
    { id: 1, kind: "liner", name: "Aurora Star", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 395, z: 345, rx: 75, rz: 70, rate: 0.085, phase: 1.1 }, deckW: 18, deckL: 86, deckY: 8 },
    { id: 2, kind: "corvette", name: "Corvette One", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 680, z: -130, rx: 100, rz: 90, rate: 0.11, phase: 2.1 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 3, kind: "corvette", name: "Corvette Two", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: -700, z: 70, rx: 90, rz: 105, rate: 0.1, phase: 4.2 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 4, kind: "corvette", name: "Corvette Three", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 65, z: -515, rx: 120, rz: 55, rate: 0.115, phase: 0.8 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 5, kind: "corvette", name: "Corvette Four", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: -375, z: 250, rx: 85, rz: 65, rate: 0.11, phase: 2.8 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 6, kind: "corvette", name: "Corvette Five", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 110, z: 605, rx: 115, rz: 55, rate: 0.11, phase: 4.9 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 7, kind: "corvette", name: "Corvette Six", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 290, z: -180, rx: 65, rz: 60, rate: 0.125, phase: 5.1 }, deckW: 10, deckL: 42, deckY: 5 },
  );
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
      x: route.x + Math.cos(route.phase) * route.rx,
      y: 0.8,
      z: route.z + Math.sin(route.phase) * route.rz,
      yaw: 0,
      speed: 48,
      route,
    })),
  );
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
    if (vessel.id === pilotedVesselId) continue;
    updateRoute(vessel, time);
  }
  for (const submarine of navalFleet.submarines) {
    if (submarine.id === pilotedSubmarineId) continue;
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
    const acc = throttle < 0 ? -2400 : 3400;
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

export function makeNavalMissile(sub: NavalSubmarine, id: number): NavalMissile {
  const vx = -Math.sin(sub.yaw) * NAVAL_MISSILE_SPEED;
  const vz = -Math.cos(sub.yaw) * NAVAL_MISSILE_SPEED;
  return { id, x: sub.x + vx * 0.035, y: sub.y + 2.2, z: sub.z + vz * 0.035, vx, vy: 0, vz, yaw: sub.yaw, life: 3.2 };
}

export function makeVesselShot(v: { x: number; z: number; yaw: number; deckY: number }, id: number): NavalMissile {
  const speed = 340;
  const vx = -Math.sin(v.yaw) * speed;
  const vz = -Math.cos(v.yaw) * speed;
  return { id, x: v.x + vx * 0.08, y: v.deckY + 2.2, z: v.z + vz * 0.08, vx, vy: 0, vz, yaw: v.yaw, life: 2.4 };
}

export function makeHydrofoilShot(h: NavalHydrofoil, id: number): NavalMissile {
  const speed = Math.max(600, Math.abs(h.speed) + 450);
  const cp = Math.cos(h.pitch);
  const vx = -Math.sin(h.yaw) * cp * speed;
  const vy = Math.sin(h.pitch) * speed;
  const vz = -Math.cos(h.yaw) * cp * speed;
  return { id, x: h.x - Math.sin(h.yaw) * 7, y: h.y + 1.4, z: h.z - Math.cos(h.yaw) * 7, vx, vy, vz, yaw: h.yaw, life: 2.0 };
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
