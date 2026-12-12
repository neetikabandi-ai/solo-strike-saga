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
export type NavalIsland = { name: string; x: number; z: number; w: number; d: number; top: number; color: string };

function buildArchipelago() {
  const boxes: NavalBox[] = [];
  const chests: NavalChest[] = [];
  const groupFor = (x: number, z: number) => Math.floor(x / 180) * 10000 + Math.floor(z / 180);
  const add = (box: Omit<NavalBox, "g">) => boxes.push({ ...box, g: groupFor(box.x, box.z) });
  const floor = (x: number, z: number, w: number, d: number, top: number, color = "#777d7d") => {
    add({ x, z, w, d, h: 0.5, y0: top - 0.5, kind: "floor", color });
  };
  const platform = (x: number, z: number, w: number, d: number, top: number, color: string) => {
    add({ x, z, w, d, h: 6, y0: top - 6, kind: "rock", color });
    floor(x, z, w, d, top, "#8a8b80");
  };
  const stairs = (x: number, z: number, direction: "north" | "south" | "east" | "west", top: number, count: number) => {
    const dx = direction === "east" ? 1 : direction === "west" ? -1 : 0;
    const dz = direction === "south" ? 1 : direction === "north" ? -1 : 0;
    for (let i = 0; i < count; i++) {
      const stepTop = top - ((i + 1) * top) / count;
      add({
        x: x + dx * (i + 0.5) * 1.2,
        z: z + dz * (i + 0.5) * 1.2,
        w: dx === 0 ? 3.2 : 1.2,
        d: dz === 0 ? 3.2 : 1.2,
        h: 0.65,
        y0: stepTop - 0.65,
        kind: "step",
        color: "#777b7b",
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

  const islands: NavalIsland[] = [
    { name: "North Breakwater", x: -145, z: -405, w: 116, d: 88, top: 3, color: "#546f6e" },
    { name: "East Offshore Rig", x: 470, z: -365, w: 112, d: 92, top: 3, color: "#656c68" },
    { name: "West Crane Port", x: -610, z: -95, w: 126, d: 104, top: 3, color: "#69716f" },
    { name: "East Salvage Yard", x: 585, z: 150, w: 120, d: 96, top: 3, color: "#6e746d" },
    { name: "South Cargo Cay", x: -165, z: 470, w: 138, d: 102, top: 3, color: "#6d756e" },
    { name: "Southwest Fuel Pier", x: -555, z: 505, w: 104, d: 92, top: 3, color: "#586967" },
    { name: "Outer North Atoll", x: 340, z: -650, w: 104, d: 88, top: 3, color: "#65736e" },
    { name: "South Radar Island", x: 515, z: 595, w: 116, d: 100, top: 3, color: "#65716d" },
  ];

  for (const island of islands) {
    platform(island.x, island.z, island.w, island.d, island.top, island.color);
    // Low seawalls define the island edges without closing off the deck.
    for (const side of [-1, 1]) {
      add({ x: island.x + side * (island.w / 2 - 0.6), z: island.z, w: 1.2, d: island.d, h: 1.5, y0: island.top, kind: "wall", color: "#59615f" });
      add({ x: island.x, z: island.z + side * (island.d / 2 - 0.6), w: island.w, d: 1.2, h: 1.5, y0: island.top, kind: "wall", color: "#59615f" });
    }
    chests.push(
      { x: island.x - 18, z: island.z - 10, y: island.top, rot: 0.2 },
      { x: island.x + 19, z: island.z + 12, y: island.top, rot: 1.2 },
      { x: island.x + 2, z: island.z - 28, y: island.top, rot: 0.6 },
    );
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

  // An offshore platform, flight deck stairs, and multi-level container routes.
  const rigX = 470;
  const rigZ = -365;
  platform(rigX, rigZ, 70, 56, 20, "#475351");
  for (const [x, z] of [[rigX - 25, rigZ - 15], [rigX + 25, rigZ - 15], [rigX - 25, rigZ + 15], [rigX + 25, rigZ + 15]] as const) {
    add({ x, z, w: 2.4, d: 2.4, h: 20, y0: 0, kind: "tower", color: "#424b49" });
  }
  floor(rigX, rigZ, 78, 64, 20, "#6a7471");
  stairs(rigX - 42, rigZ + 24, "east", 20, 17);
  chests.push({ x: rigX - 18, z: rigZ + 8, y: 20, rot: 0.7 }, { x: rigX + 20, z: rigZ - 10, y: 20, rot: 1.4 });

  // Container parkour: stacked cargo, narrow catwalks, and stair ramps on each island.
  const cargo = [
    { x: -610, z: -95 }, { x: 585, z: 150 }, { x: -165, z: 470 }, { x: -555, z: 505 },
    { x: -145, z: -405 }, { x: 340, z: -650 }, { x: 515, z: 595 },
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
    chests.push({ x: x - 20, z: z - 10, y: base + 5.72, rot: 0.4 }, { x: x + 24, z: z - 12, y: base + 2.92, rot: 1.4 });
  });

  // Open catwalks connect cargo yards to nearby island roofs, leaving gaps for jumps.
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
  for (const [x, z, y] of [[-142, -245, 8], [-142, 245, 8], [175, 0, 8], [-390, -95, 7], [425, 150, 7]] as const) {
    chests.push({ x, z, y, rot: 0.8 });
  }

  // A low parkour chain crosses the shallows around the carrier.
  for (let i = 0; i < 7; i++) {
    const x = 25 + i * 27;
    const z = i % 2 === 0 ? -90 : -125;
    const top = 3 + (i % 3) * 2;
    floor(x, z, 10, 8, top, "#79817e");
    if (i % 2 === 1) container(x, z, top, "#6c7776", 8, 4);
    if (i % 2 === 0) chests.push({ x, z, y: top, rot: i * 0.2 });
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
  ];
  const lamps = islands.map(({ x, z }) => ({ x, z }));
  const neon = [] as { x: number; y: number; z: number; w: number; h: number; d: number; color: string }[];

  return { size: 1800, pois, boxes, chests, tops, pads, vehicleSpots, islands, lamps, neon, trees: [] as { x: number; z: number; s: number }[] };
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
    { id: 1, kind: "corvette", name: "Corvette One", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: 680, z: -130, rx: 100, rz: 90, rate: 0.11, phase: 2.1 }, deckW: 10, deckL: 42, deckY: 5 },
    { id: 2, kind: "corvette", name: "Corvette Two", x: 0, y: 0, z: 0, yaw: 0, prevX: 0, prevY: 0, prevZ: 0, prevYaw: 0, speed: 0, route: { x: -700, z: 70, rx: 90, rz: 105, rate: 0.1, phase: 4.2 }, deckW: 10, deckL: 42, deckY: 5 },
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