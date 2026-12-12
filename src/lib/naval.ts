export type MapId = "city" | "naval";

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
export type NavalMooredShip = {
  x: number;
  z: number;
  w: number;
  d: number;
  deckY: number;
  alongX: boolean;
  color: string;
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
  const chests: NavalChest[] = [];
  const palms: NavalPalm[] = [];
  const loungers: NavalLounger[] = [];
  const sectors: NavalSector[] = [];
  const mooredShips: NavalMooredShip[] = [];
  const groupFor = (x: number, z: number) => Math.floor(x / 180) * 10000 + Math.floor(z / 180);
  const add = (box: Omit<NavalBox, "g">) => boxes.push({ ...box, g: groupFor(box.x, box.z) });
  const floor = (x: number, z: number, w: number, d: number, top: number, color = "#777d7d") => {
    add({ x, z, w, d, h: 0.5, y0: top - 0.5, kind: "floor", color });
  };
  const platform = (x: number, z: number, w: number, d: number, top: number, color: string, deckColor = "#8a8b80") => {
    add({ x, z, w, d, h: 6, y0: top - 6, kind: "rock", color });
    floor(x, z, w, d, top, deckColor);
  };
  const stairs = (x: number, z: number, direction: "north" | "south" | "east" | "west", top: number, count: number, color = "#777b7b") => {
    const dx = direction === "east" ? 1 : direction === "west" ? -1 : 0;
    const dz = direction === "south" ? 1 : direction === "north" ? -1 : 0;
    for (let i = 0; i < count; i++) {
      const stepTop = top - ((i + 1) * top) / count;
      add({
        x: x + dx * (i + 0.5) * 1.2,
        z: z + dz * (i + 0.5) * 1.2,
        w: dx === 0 ? 3.4 : 1.2,
        d: dz === 0 ? 3.4 : 1.2,
        h: 0.65,
        y0: stepTop - 0.65,
        kind: "step",
        color,
      });
    }
  };
  const container = (x: number, z: number, top: number, color: string, w = 12, d = 5) => {
    add({ x, z, w, d, h: 2.8, y0: top, kind: "wall", color });
    add({ x, z, w: w - 0.4, d: d - 0.4, h: 0.12, y0: top + 2.8, kind: "floor", color: "#9ba0a0" });
    for (let rib = -2; rib <= 2; rib++) {
      add({ x: x + rib * 1.9, z: z + d / 2 + 0.04, w: 0.12, d: 0.1, h: 2.6, y0: top + 0.1, kind: "wall", color: "#a4a8a6" });
    }
  };

  /** Axis-aligned wooden/steel bridge span with guardrails and support pilings. */
  const span = (x0: number, z0: number, x1: number, z1: number, top: number, deckColor: string, railColor: string, bw = 6) => {
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    if (len < 2) return;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const w = alongX ? len : bw;
    const d = alongX ? bw : len;
    add({ x: cx, z: cz, w, d, h: 0.45, y0: top - 0.45, kind: "floor", color: deckColor });
    for (const s of [-1, 1] as const) {
      if (alongX) {
        add({ x: cx, z: cz + s * (bw / 2 - 0.08), w: len, d: 0.14, h: 0.75, y0: top, kind: "wall", color: railColor });
      } else {
        add({ x: cx + s * (bw / 2 - 0.08), z: cz, w: 0.14, d: len, h: 0.75, y0: top, kind: "wall", color: railColor });
      }
    }
    const posts = Math.max(2, Math.floor(len / 32));
    for (let p = 1; p < posts; p++) {
      const t = p / posts;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      add({ x: px, z: pz, w: 0.8, d: 0.8, h: top, y0: 0, kind: "wall", color: "#4d4338" });
    }
  };

  const islands: NavalIsland[] = [
    { name: "North Breakwater", x: -145, z: -405, w: 116, d: 88, top: 3, color: "#546f6e" },
    { name: "East Offshore Rig", x: 470, z: -365, w: 112, d: 92, top: 3, color: "#656c68" },
    { name: "West Crane Port", x: -610, z: -95, w: 126, d: 104, top: 3, color: "#69716f" },
    { name: "East Salvage Yard", x: 585, z: 150, w: 120, d: 96, top: 3, color: "#6e746d" },
    { name: "South Cargo Cay", x: -165, z: 470, w: 138, d: 102, top: 3, color: "#6d756e" },
    { name: "Southwest Fuel Pier", x: -555, z: 505, w: 104, d: 92, top: 3, color: "#586967" },
    { name: "Outer North Atoll", x: 340, z: -650, w: 104, d: 88, top: 3, color: "#65736e" },
    { name: "South Radar Island", x: 515, z: 595, w: 116, d: 100, top: 3, color: "#65716d" },
    { name: "Sunset Beach", x: 190, z: 260, w: 132, d: 96, top: 3, color: "#c2a56b", beach: true },
    { name: "Coral Lagoon Cay", x: -390, z: -260, w: 94, d: 78, top: 3, color: "#c4a86e", beach: true },
    { name: "Emerald Palm Isle", x: 110, z: -340, w: 96, d: 82, top: 3, color: "#b99f68", beach: true },
    { name: "North Central Sandbar", x: -100, z: -690, w: 102, d: 78, top: 3, color: "#c7ab72", beach: true },
    { name: "Southeast Palm Haven", x: 260, z: 480, w: 108, d: 88, top: 3, color: "#bfa36a", beach: true },
    { name: "Northwest Reef", x: -540, z: -480, w: 100, d: 86, top: 3, color: "#5d726c" },
    { name: "Far Northwest Atoll", x: -730, z: -680, w: 96, d: 84, top: 3, color: "#62736d" },
    { name: "Northeast Beacon Key", x: 740, z: -720, w: 94, d: 86, top: 3, color: "#66726b" },
    { name: "Southwest Outer Key", x: -740, z: 680, w: 98, d: 88, top: 3, color: "#5c6d69" },
    { name: "Southeast Outer Reef", x: 750, z: 730, w: 96, d: 86, top: 3, color: "#61706b" },
  ];

  const umbrellaColors = ["#f43f5e", "#0ea5e9", "#f59e0b", "#10b981", "#ec4899"];
  const beachIslands = islands.filter((isl) => isl.beach);

  for (const [idx, island] of islands.entries()) {
    if (island.beach) {
      platform(island.x, island.z, island.w, island.d, island.top, island.color, "#e6cc8f");
      add({ x: island.x, z: island.z + island.d / 2 + 5, w: island.w - 10, d: 12, h: 1.6, y0: -0.2, kind: "floor", color: "#dfc07b" });
      add({ x: island.x, z: island.z + island.d / 2 + 12, w: island.w - 20, d: 8, h: 0.7, y0: -0.2, kind: "floor", color: "#d6b56d" });
      add({ x: island.x, z: island.z - island.d / 2 - 4, w: island.w - 14, d: 10, h: 1.4, y0: -0.2, kind: "floor", color: "#dfc07b" });
      add({ x: island.x, z: island.z - island.d * 0.14, w: island.w * 0.56, d: island.d * 0.36, h: 0.25, y0: island.top - 0.15, kind: "floor", color: "#4d7c4f" });

      const palmOffsets: [number, number, number][] = [
        [-0.36, -0.28, 1.15],
        [-0.18, -0.32, 1.3],
        [0.02, -0.3, 1.05],
        [0.24, -0.31, 1.25],
        [0.37, -0.2, 1.1],
        [-0.38, 0.05, 1.2],
        [0.38, 0.08, 1.15],
        [-0.26, -0.1, 0.95],
        [0.22, -0.12, 1.08],
      ];
      palmOffsets.forEach(([ox, oz, scale], pIdx) => {
        palms.push({
          x: island.x + ox * island.w,
          z: island.z + oz * island.d,
          y: island.top,
          scale,
          rot: idx * 1.1 + pIdx * 0.9,
        });
      });

      const bedCount = island.w >= 120 ? 7 : 5;
      const spacing = (island.w * 0.68) / Math.max(1, bedCount - 1);
      for (let b = 0; b < bedCount; b++) {
        const bx = island.x - island.w * 0.34 + b * spacing;
        const bz = island.z + island.d * 0.26;
        loungers.push({
          x: bx,
          z: bz,
          y: island.top,
          yaw: 0,
          color: umbrellaColors[(idx + b) % umbrellaColors.length]!,
          umbrella: b % 2 === 0,
        });
      }
      for (let b = 0; b < bedCount - 1; b++) {
        const bx = island.x - island.w * 0.28 + b * spacing;
        const bz = island.z + island.d * 0.41;
        loungers.push({
          x: bx,
          z: bz,
          y: island.top,
          yaw: 0.08 * ((b % 3) - 1),
          color: umbrellaColors[(idx + b + 2) % umbrellaColors.length]!,
          umbrella: b % 2 === 1,
        });
      }
    } else {
      platform(island.x, island.z, island.w, island.d, island.top, island.color);
      for (const side of [-1, 1]) {
        add({ x: island.x + side * (island.w / 2 - 0.6), z: island.z, w: 1.2, d: island.d, h: 1.5, y0: island.top, kind: "wall", color: "#59615f" });
        add({ x: island.x, z: island.z + side * (island.d / 2 - 0.6), w: island.w, d: 1.2, h: 1.5, y0: island.top, kind: "wall", color: "#59615f" });
      }
      if (idx >= 13) {
        palms.push(
          { x: island.x - island.w * 0.28, z: island.z - island.d * 0.22, y: island.top, scale: 1.1, rot: idx },
          { x: island.x + island.w * 0.26, z: island.z + island.d * 0.24, y: island.top, scale: 1.2, rot: idx + 1.4 },
        );
      }
    }
    chests.push(
      { x: island.x - 18, z: island.z - 10, y: island.top, rot: 0.2 },
      { x: island.x + 19, z: island.z + 12, y: island.top, rot: 1.2 },
      { x: island.x + 2, z: island.z - 28, y: island.top, rot: 0.6 },
    );
  }

  // Dense 75x75m archipelago expansion (islands, beaches, moored ship convoys, and piers)
  // covering ~75% of the 1800x1800 map while keeping every moving ship & sub channel open.
  const shipColors = ["#52626d", "#74503e", "#3d5e66", "#d8e0e6", "#4f6258"];
  for (let gx = -862.5; gx <= 862.5; gx += 75) {
    for (let gz = -862.5; gz <= 862.5; gz += 75) {
      if (overlapsChannel(gx, gz, 36, 36)) continue;
      if (Math.abs(gx - 470) < 62 && Math.abs(gz - -365) < 52) continue;
      const onNamedIsland = islands.some(
        (isl) => Math.abs(gx - isl.x) < isl.w / 2 + 12 && Math.abs(gz - isl.z) < isl.d / 2 + 12,
      );
      if (onNamedIsland) continue;

      const roll = rnd();
      const nearBeach = beachIslands.some((b) => Math.hypot(gx - b.x, gz - b.z) < 230);

      if (roll < 0.24) {
        // Moored ship harbor sector: 2 walkable moored cargo/escort ships + connecting pier
        const alongX = rnd() < 0.5;
        const deckY = 4.2;
        for (const offset of [-18, 18] as const) {
          const sx = alongX ? gx : gx + offset;
          const sz = alongX ? gz + offset : gz;
          const sw = alongX ? 60 : 19;
          const sd = alongX ? 19 : 60;
          const color = shipColors[Math.floor(rnd() * shipColors.length)]!;
          mooredShips.push({ x: sx, z: sz, w: sw, d: sd, deckY, alongX, color });
          // Walkable ship deck collider (visual rendered by InstancedMooredShips)
          add({ x: sx, z: sz, w: sw - 1, d: sd - 1, h: deckY, y0: 0, kind: "floor", color, visual: false });
        }
        // Timber pier connecting the two moored ships with stairs down to water level
        floor(gx, gz, alongX ? 10 : 54, alongX ? 54 : 10, deckY, "#8d6e4e");
        stairs(gx, gz + (alongX ? 27 : 0), alongX ? "south" : "east", deckY, 6, "#8d6e4e");
        if (rnd() < 0.35) chests.push({ x: gx, z: gz, y: deckY, rot: rnd() * 3 });
      } else {
        // Seamless island or sandy beach expansion sector
        const isBeach = nearBeach || roll < 0.42;
        const deckColor = isBeach ? "#e6cc8f" : roll < 0.72 ? "#7f8782" : "#67726d";
        const baseColor = isBeach ? "#c4a86e" : "#566864";
        platform(gx, gz, 75, 75, 3, baseColor, deckColor);
        sectors.push({ x: gx, z: gz, w: 75, d: 75, beach: isBeach });

        // Water-facing beach/dock entry ramps so players can climb straight out of the water
        if (overlapsChannel(gx, gz + 75, 34, 34)) {
          add({ x: gx, z: gz + 38, w: 32, d: 8, h: 1.6, y0: -0.2, kind: "floor", color: isBeach ? "#dfc07b" : "#707875" });
        }
        if (overlapsChannel(gx, gz - 75, 34, 34)) {
          add({ x: gx, z: gz - 38, w: 32, d: 8, h: 1.6, y0: -0.2, kind: "floor", color: isBeach ? "#dfc07b" : "#707875" });
        }
        if (isBeach && palms.length < 130 && rnd() < 0.45) {
          palms.push({
            x: gx + (rnd() - 0.5) * 34,
            z: gz + (rnd() - 0.5) * 34,
            y: 3,
            scale: 0.95 + rnd() * 0.35,
            rot: rnd() * Math.PI * 2,
          });
        }
        if (isBeach && loungers.length < 110 && rnd() < 0.25) {
          loungers.push({
            x: gx + (rnd() - 0.5) * 26,
            z: gz + (rnd() - 0.5) * 26,
            y: 3,
            yaw: rnd() * Math.PI,
            color: umbrellaColors[Math.floor(rnd() * umbrellaColors.length)]!,
            umbrella: rnd() < 0.6,
          });
        }
        if (!isBeach && rnd() < 0.25) {
          container(gx + (rnd() - 0.5) * 22, gz + (rnd() - 0.5) * 22, 3, shipColors[Math.floor(rnd() * shipColors.length)]!);
        }
        if (chests.length < 220 && rnd() < 0.24) {
          chests.push({ x: gx + (rnd() - 0.5) * 20, z: gz + (rnd() - 0.5) * 20, y: 3, rot: rnd() * 3 });
        }
      }
    }
  }

  // Carrier flight deck is walkable and the supplied model renders its hull and island.
  const carrierX = -145;
  add({ x: carrierX, z: 0, w: 190, d: 56, h: 0.6, y0: 16.2, kind: "floor", color: "#778081", visual: false });
  for (let x = carrierX - 70; x <= carrierX + 70; x += 35) {
    add({ x, z: 0, w: 0.18, d: 42, h: 0.04, y0: 16.82, kind: "floor", color: "#d8d8ca" });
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
  platform(rigX, rigZ, 70, 56, 20, "#475351");
  for (const [x, z] of [[rigX - 25, rigZ - 15], [rigX + 25, rigZ - 15], [rigX - 25, rigZ + 15], [rigX + 25, rigZ + 15]] as const) {
    add({ x, z, w: 2.4, d: 2.4, h: 20, y0: 0, kind: "tower", color: "#424b49" });
  }
  floor(rigX, rigZ, 78, 64, 20, "#6a7471");
  stairs(rigX - 42, rigZ + 24, "east", 20, 17);
  chests.push({ x: rigX - 18, z: rigZ + 8, y: 20, rot: 0.7 }, { x: rigX + 20, z: rigZ - 10, y: 20, rot: 1.4 });

  // Container parkour on named industrial islands.
  const cargo = [
    { x: -610, z: -95 }, { x: 585, z: 150 }, { x: -165, z: 470 }, { x: -555, z: 505 },
    { x: -145, z: -405 }, { x: 340, z: -650 }, { x: 515, z: 595 },
    { x: -540, z: -480 }, { x: -730, z: -680 }, { x: 740, z: -720 }, { x: -740, z: 680 }, { x: 750, z: 730 },
  ];
  cargo.forEach(({ x, z }, i) => {
    const base = 3;
    const colors = ["#a95137", "#527582", "#586d5e", "#b28a42"];
    const color = colors[i % colors.length] ?? "#527582";
    container(x - 20, z - 10, base, color);
    container(x - 20, z - 10, base + 2.92, "#657f86", 11.6, 4.7);
    container(x + 2, z + 10, base, "#7d503e", 12, 5);
    container(x + 24, z - 12, base, "#596e5d", 12, 5);
    add({ x: x - 6, z: z + 10, w: 9, d: 2.6, h: 0.4, y0: base + 2.6, kind: "step", color: "#8e9491" });
    add({ x: x - 1, z: z + 10, w: 9, d: 2.6, h: 0.4, y0: base + 5.2, kind: "step", color: "#8e9491" });
    floor(x + 1, z + 10, 4, 4, base + 5.6, "#68716f");
  });

  // Original carrier-area catwalks
  const bridge = (x: number, z: number, w: number, d: number, top: number) => {
    add({ x, z, w, d, h: 0.45, y0: top - 0.45, kind: "floor", color: "#78817f" });
    add({ x, z: z - d / 2, w, d: 0.12, h: 0.75, y0: top, kind: "wall", color: "#495250" });
    add({ x, z: z + d / 2, w, d: 0.12, h: 0.75, y0: top, kind: "wall", color: "#495250" });
  };
  bridge(-145, -245, 4, 106, 8);
  bridge(-145, 245, 4, 106, 8);
  bridge(175, 0, 116, 4, 8);
  bridge(-390, -95, 104, 4, 7);
  bridge(425, 150, 100, 4, 7);
  stairs(-145, -298, "south", 8, 7);
  stairs(-145, 298, "north", 8, 7);
  stairs(117, 0, "west", 8, 7);
  stairs(-442, -95, "east", 7, 6);
  stairs(375, 150, "east", 7, 6);

  // Wide elevated bridges & inter-island highway boardwalks spanning across ship channels (y = 14m clears ships underneath)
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
    { from: [-340, 0], to: [430, 0], top: 14.5, timber: false, bw: 10 },       // High east-west harbor overpass
    { from: [180, -300], to: [180, 210], top: 14.5, timber: true, bw: 10 },    // High north-south harbor overpass
    { from: [-690, -45], to: [-690, 440], top: 14.5, timber: false, bw: 9 },   // West channel overpass
    { from: [680, -340], to: [680, 480], top: 14.5, timber: false, bw: 9 },    // East channel overpass
  ];

  for (const link of islandLinks) {
    const [x0, z0] = link.from;
    const [x1, z1] = link.to;
    const deckColor = link.timber ? "#9b7653" : "#78817f";
    const railColor = link.timber ? "#5d442d" : "#475250";
    const h = link.top + (rnd() < 0.5 ? 0 : 0.8);
    const cornerX = x1;
    const cornerZ = z0;
    span(x0, z0, cornerX, cornerZ, h, deckColor, railColor, link.bw);
    span(cornerX, cornerZ, x1, z1, h, deckColor, railColor, link.bw);
    floor(cornerX, cornerZ, link.bw + 2, link.bw + 2, h, deckColor);
    const stairSteps = Math.max(5, Math.round(h / 0.85));
    stairs(x0, z0, x1 >= x0 ? "west" : "east", h, stairSteps, deckColor);
    stairs(x1, z1, z1 >= z0 ? "north" : "south", h, stairSteps, deckColor);
  }

  // Random floating pontoon boardwalks & stepping docks scattered around channels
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
      floor(px, pz, 8, 6, top, "#8d6e4e");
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
    chests,
    tops,
    pads,
    vehicleSpots,
    islands,
    sectors,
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

export const navalFleet: { vessels: NavalVessel[]; submarines: NavalSubmarine[]; missiles: NavalMissile[] } = {
  vessels: [],
  submarines: [],
  missiles: [],
};

export function resetNavalFleet() {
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
  navalFleet.missiles.splice(0, navalFleet.missiles.length);
  updateNavalFleet(0, -1);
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

export function updateNavalFleet(time: number, pilotedSubmarineId: number) {
  for (const vessel of navalFleet.vessels) {
    vessel.prevX = vessel.x;
    vessel.prevY = vessel.y;
    vessel.prevZ = vessel.z;
    vessel.prevYaw = vessel.yaw;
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

export function makeNavalMissile(sub: NavalSubmarine, id: number): NavalMissile {
  const vx = -Math.sin(sub.yaw) * NAVAL_MISSILE_SPEED;
  const vz = -Math.cos(sub.yaw) * NAVAL_MISSILE_SPEED;
  return { id, x: sub.x + vx * 0.035, y: sub.y + 2.2, z: sub.z + vz * 0.035, vx, vy: 0, vz, yaw: sub.yaw, life: 3.2 };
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
