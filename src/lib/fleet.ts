import { BACKROOMS_TOP_Y, BACKROOMS_TRANSIT_LANES } from "./backrooms";
import { MEGA_TRANSIT_LANES } from "./mega";
import { SKY_DECK_Y, SKY_IRONMAN_SPOTS, SKY_JET_SPOTS, SKY_MECH_SPOTS, SKY_TANK_SPOTS, SKY_TRANSIT_LANES } from "./sky";
import { CELL_W, mulberry32, TOWER_TOPS } from "./world";
import type { MapId } from "./naval";

/** Player-flyable aircraft. Parked until mounted. */
export type Aircraft = {
  id: number;
  kind: "jet" | "heli";
  pilotBotId: number | null;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  nukeCd: number;
  gunCd: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  home: { x: number; y: number; z: number; yaw: number };
};

/** Bus/taxi driving a fixed rectangular loop along street lines. */
export type Transit = {
  id: number;
  kind: "bus" | "taxi";
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  speed: number;
  offset: number;
  dir: 1 | -1;
  color: string;
  x: number;
  y?: number;
  z: number;
  yaw: number;
};

export type Bomb = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mega?: boolean;
  blastRadius?: number;
  shooterBotId?: number | null;
};
export type Blast = { x: number; y: number; z: number; life: number; radius?: number };

export type IronManSuit = {
  id: number;
  name: string;
  soloOnly: boolean;
  locked: boolean;
  pilotBotId: number | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  mounted: boolean;
  mach40: boolean;
  invisible: boolean;
  poisonAura: boolean;
  unlimitedShield: boolean;
  megaNukeCd: number;
  carpetDynCd: number;
  headMissileCd: number;
  omniMissileCd: number;
  poisonTick: number;
};

export const IRON_MAN_COUNT = 4;
export const IRON_MAN_NORMAL_SPEED = 120 / 3.6; // 120 km/h (33.33 m/s)
export const IRON_MAN_MACH40_SPEED = 343 * 40;  // Mach 40 (13,720 m/s)
export const MEGA_NUKE_RADIUS = 4500;
export const BOT_TACTICAL_NUKE_RADIUS = 45;

export type Tank = {
  id: number;
  name: string;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  turretYaw: number;
  speed: number;
  fireCd: number;
  driverBotId: number | null;
};

export type TankShell = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  shooterBotId: number | null;
};

export type BusterMech = {
  id: number;
  name: string;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  fireCd: number;
  rocketCd: number;
  stompCd: number;
  pilotBotId: number | null;
};

export const TANK_COUNT = 3;
export const STARTING_TANK_BOTS = 1;

export const JET_COUNT = 8;
export const HELI_COUNT = 16;
export const STARTING_HELICOPTER_BOTS = 8;
export const STARTING_JET_BOTS = 3;
export const BUS_COUNT = 28;
export const TAXI_COUNT = 24;
export const SPEED_OF_SOUND = 343;
export const JET_CRUISE_SPEED = 75;
export const JET_AFTERBURNER_SPEED = 420;
export const NUKE_RADIUS = 600;
export const NUKE_COOLDOWN = 0.6;

export function updateJetSpeed(speed: number, throttle: number, afterburner: boolean, dt: number) {
  if (throttle > 0) {
    const max = afterburner ? JET_AFTERBURNER_SPEED : JET_CRUISE_SPEED;
    const acceleration = afterburner ? 100 : 25;
    return Math.min(max, speed + acceleration * dt);
  }
  if (throttle < 0) return Math.max(0, speed - 30 * dt);
  return speed * Math.exp(-0.12 * dt);
}

const JET_SPOTS = [
  [520, -500],
  [560, -500],
  [600, -500],
  [640, -500],
  [680, -500],
  [490, -500],
  [715, -500],
  [600, -430],
] as const;

const NAVAL_JET_SPOTS = [
  [-210, -15],
  [-180, -15],
  [-150, -15],
  [-120, -15],
  [-90, -15],
  [-195, 16],
  [-145, 16],
  [-95, 16],
] as const;

const BACKROOMS_JET_SPOTS = [
  [515, -456],
  [545, -456],
  [575, -456],
  [605, -456],
  [635, -456],
  [665, -456],
  [545, -420],
  [625, -585],
] as const;

const MEGA_JET_SPOTS = [
  [-1840, -1150],
  [-1780, -1150],
  [-1720, -1150],
  [-1660, -1150],
  [-1420, 1740],
  [-1360, 1740],
  [-1300, 1740],
  [-1240, 1740],
] as const;

export function makeAircraft(mapId: MapId = "city", onlyVehicles = false): Aircraft[] {
  const list: Aircraft[] = [];
  const jets =
    mapId === "naval"
      ? NAVAL_JET_SPOTS
      : mapId === "backrooms"
        ? BACKROOMS_JET_SPOTS
        : mapId === "mega"
          ? MEGA_JET_SPOTS
          : mapId === "sky"
            ? SKY_JET_SPOTS
            : JET_SPOTS;
  const jetY =
    mapId === "naval"
      ? 16.8
      : mapId === "backrooms"
        ? BACKROOMS_TOP_Y + 0.6
        : mapId === "mega"
          ? 0.6
          : mapId === "sky"
            ? SKY_DECK_Y + 0.6
            : 0.4;
  const jetYaw = mapId === "city" ? Math.PI / 2 : -Math.PI / 2;
  jets.forEach(([x, z], i) => {
    const home = { x, y: jetY, z, yaw: jetYaw };
    list.push({ id: i, kind: "jet", pilotBotId: null, hp: 500, maxHp: 500, destroyed: false, nukeCd: 4 + (i % 4), gunCd: 0, ...home, pitch: 0, speed: 0, home });
  });
  if (onlyVehicles) {
    const rMax = mapId === "mega" ? 1700 : 620;
    for (let j = 0; j < 10; j++) {
      const ang = j * 2.3999632;
      const rad = 180 + Math.sqrt((j + 0.5) / 10) * (rMax - 180);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const home = { x, y: jetY, z, yaw: ang + Math.PI / 2 };
      list.push({ id: list.length, kind: "jet", pilotBotId: null, hp: 500, maxHp: 500, destroyed: false, nukeCd: 4 + (j % 4), gunCd: 0, ...home, pitch: 0, speed: 0, home });
    }
  }
  TOWER_TOPS.slice(0, HELI_COUNT).forEach((t) => {
    const home = { x: t.x, y: t.y, z: t.z, yaw: 0 };
    list.push({ id: list.length, kind: "heli", pilotBotId: null, hp: 420, maxHp: 420, destroyed: false, nukeCd: 5 + (list.length % 5), gunCd: 0, ...home, pitch: 0, speed: 0, home });
  });
  if (onlyVehicles) {
    const rMax = mapId === "mega" ? 1650 : 600;
    const baseY = mapId === "backrooms" ? BACKROOMS_TOP_Y + 0.6 : mapId === "naval" ? 26 : mapId === "sky" ? SKY_DECK_Y + 0.6 : 0.4;
    for (let h = 0; h < 14; h++) {
      const ang = h * 2.3999632 + 1.1;
      const rad = 140 + Math.sqrt((h + 0.5) / 14) * (rMax - 140);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const home = { x, y: baseY, z, yaw: ang };
      list.push({ id: list.length, kind: "heli", pilotBotId: null, hp: 420, maxHp: 420, destroyed: false, nukeCd: 5 + (h % 5), gunCd: 0, ...home, pitch: 0, speed: 0, home });
    }
  }
  return list;
}

export function assignStartingHelicopters(aircraft: Aircraft[], botCount = STARTING_HELICOPTER_BOTS) {
  return aircraft
    .filter((a) => a.kind === "heli")
    .slice(0, Math.max(0, botCount))
    .map((a, botId) => {
      a.pilotBotId = botId;
      return { botId, aircraftId: a.id };
    });
}

export function assignStartingJets(aircraft: Aircraft[], firstBotId: number, botCount = STARTING_JET_BOTS) {
  return aircraft
    .filter((a) => a.kind === "jet" && a.pilotBotId === null)
    .slice(0, Math.max(0, botCount))
    .map((a, idx) => {
      const botId = firstBotId + idx;
      a.pilotBotId = botId;
      a.speed = 42;
      a.y = Math.max(a.y, a.home.y + 18);
      return { botId, aircraftId: a.id };
    });
}

const CITY_TANK_SPOTS: [number, number, number][] = [
  [0, -144, 0],
  [580, -370, Math.PI / 2],
  [-425, -45, -Math.PI / 2],
];

const NAVAL_TANK_SPOTS: [number, number, number][] = [
  [-145, -405, 0],
  [-610, -95, Math.PI / 2],
  [585, 150, -Math.PI / 2],
];

const BACKROOMS_TANK_SPOTS: [number, number, number][] = [
  [0, -144, 0],
  [565, -470, Math.PI / 2],
  [-336, 144, -Math.PI / 2],
];

const MEGA_TANK_SPOTS: [number, number, number][] = [
  [-1450, 1420, 0],
  [-480, 0, Math.PI / 2],
  [1450, -980, -Math.PI / 2],
];

export function makeTanks(mapId: MapId = "city", onlyVehicles = false): Tank[] {
  const spots =
    mapId === "naval"
      ? NAVAL_TANK_SPOTS
      : mapId === "backrooms"
        ? BACKROOMS_TANK_SPOTS
        : mapId === "mega"
          ? MEGA_TANK_SPOTS
          : mapId === "sky"
            ? SKY_TANK_SPOTS
            : CITY_TANK_SPOTS;
  const base = spots.slice(0, TANK_COUNT).map(([x, z, yaw], id) => ({
    id,
    name: `Tank ${id + 1}`,
    hp: 850,
    maxHp: 850,
    destroyed: false,
    x,
    y: mapId === "sky" ? SKY_DECK_Y : 0,
    z,
    yaw,
    turretYaw: yaw,
    speed: 0,
    fireCd: 0,
    driverBotId: null,
  }));
  if (onlyVehicles) {
    const rMax = mapId === "mega" ? 1650 : 620;
    for (let k = 0; k < 15; k++) {
      const ang = k * 2.3999632 + 0.5;
      const rad = 110 + Math.sqrt((k + 0.5) / 15) * (rMax - 110);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      base.push({
        id: base.length,
        name: `Tank ${base.length + 1}`,
        hp: 850,
        maxHp: 850,
        destroyed: false,
        x,
        y: mapId === "sky" ? SKY_DECK_Y : 0,
        z,
        yaw: ang,
        turretYaw: ang,
        speed: 0,
        fireCd: 0,
        driverBotId: null,
      });
    }
  }
  return base;
}

export function assignStartingTanks(tanks: Tank[], firstBotId: number, botCount = STARTING_TANK_BOTS) {
  return tanks.slice(0, Math.max(0, botCount)).map((tank, idx) => {
    const botId = firstBotId + idx;
    tank.driverBotId = botId;
    return { botId, tankId: tank.id };
  });
}

const BUS_COLORS = ["#d9a227", "#c4472f", "#2f6fb0", "#3d8b55"];
const half = CELL_W / 2;

/** Street lines sit at 24 + 48k in Neon City, or along clear corridor avenues in Backrooms. */
export function makeTransit(mapId: MapId = "city"): Transit[] {
  const rnd = mulberry32(4242);
  const list: Transit[] = [];
  const lanes = BACKROOMS_TRANSIT_LANES;
  for (let i = 0; i < BUS_COUNT + TAXI_COUNT; i++) {
    const bus = i < BUS_COUNT;
    let cx: number;
    let cz: number;
    let hx: number;
    let hz: number;
    if (mapId === "backrooms" || mapId === "mega" || mapId === "sky") {
      const mLanes = mapId === "mega" ? MEGA_TRANSIT_LANES : mapId === "sky" ? SKY_TRANSIT_LANES : lanes;
      const ix0 = Math.floor(rnd() * (mLanes.length - 1));
      const ix1 = ix0 + 1 + Math.floor(rnd() * (mLanes.length - 1 - ix0));
      const iz0 = Math.floor(rnd() * (mLanes.length - 1));
      const iz1 = iz0 + 1 + Math.floor(rnd() * (mLanes.length - 1 - iz0));
      const x0 = mLanes[ix0]!;
      const x1 = mLanes[ix1]!;
      const z0 = mLanes[iz0]!;
      const z1 = mLanes[iz1]!;
      cx = (x0 + x1) / 2;
      cz = (z0 + z1) / 2;
      hx = (x1 - x0) / 2;
      hz = (z1 - z0) / 2;
    } else {
      const rcX = Math.round((rnd() - 0.5) * 22) * CELL_W;
      const rcZ = Math.round((rnd() - 0.5) * 22) * CELL_W;
      hx = (1 + Math.floor(rnd() * 5)) * CELL_W + half;
      hz = (1 + Math.floor(rnd() * 5)) * CELL_W + half;
      cx = Math.max(-700 + hx, Math.min(700 - hx, rcX));
      cz = Math.max(-700 + hz, Math.min(700 - hz, rcZ));
    }
    list.push({
      id: i,
      kind: bus ? "bus" : "taxi",
      cx,
      cz,
      hx,
      hz,
      speed: bus ? 11 + rnd() * 3 : 17 + rnd() * 5,
      offset: rnd() * 4000,
      dir: rnd() < 0.5 ? 1 : -1,
      color: bus ? BUS_COLORS[i % BUS_COLORS.length]! : "#f2c230",
      x: 0,
      y: mapId === "sky" ? SKY_DECK_Y : 0,
      z: 0,
      yaw: 0,
    });
  }
  return list;
}

/** Position on a rectangular loop at arc length s. */
export function rectAt(t: Transit, s: number) {
  const { hx, hz } = t;
  const per = 4 * (hx + hz);
  let d = ((s % per) + per) % per;
  let x: number, z: number, yaw: number;
  if (d < 2 * hx) { x = -hx + d; z = -hz; yaw = -Math.PI / 2; }
  else if ((d -= 2 * hx) < 2 * hz) { x = hx; z = -hz + d; yaw = Math.PI; }
  else if ((d -= 2 * hz) < 2 * hx) { x = hx - d; z = hz; yaw = Math.PI / 2; }
  else { d -= 2 * hx; x = -hx; z = hz - d; yaw = 0; }
  if (t.dir < 0) yaw += Math.PI;
  t.x = t.cx + x;
  t.z = t.cz + z;
  t.yaw = yaw;
}

export function updateTransit(list: Transit[], clock: number) {
  for (const t of list) rectAt(t, t.dir * (clock * t.speed + t.offset));
}

const CITY_IRONMAN_SPOTS: [number, number, number][] = [
  [0, 0, 32],
  [550, 0, -455],
  [-430, 0, 35],
  [145, 0, 385],
];

const NAVAL_IRONMAN_SPOTS: [number, number, number][] = [
  [-130, 16.8, 10],
  [470, 3, -330],
  [-575, 3, 475],
  [560, 3, 130],
];

const BACKROOMS_IRONMAN_SPOTS: [number, number, number][] = [
  [0, BACKROOMS_TOP_Y, 72],
  [510, BACKROOMS_TOP_Y, -420],
  [-432, BACKROOMS_TOP_Y, 0],
  [0, BACKROOMS_TOP_Y, 396],
];

const MEGA_IRONMAN_SPOTS: [number, number, number][] = [
  [0, 8, -38],
  [-1450, 18, -1450],
  [-1450, 20, 1180],
  [1450, 2.8, 1450],
];

export function makeIronManSuits(mapId: MapId = "city", onlyVehicles = false): IronManSuit[] {
  const spots =
    mapId === "naval"
      ? NAVAL_IRONMAN_SPOTS
      : mapId === "backrooms"
        ? BACKROOMS_IRONMAN_SPOTS
        : mapId === "mega"
          ? MEGA_IRONMAN_SPOTS
          : mapId === "sky"
            ? SKY_IRONMAN_SPOTS
            : CITY_IRONMAN_SPOTS;
  const suits = spots.slice(0, IRON_MAN_COUNT).map(([x, y, z], id) => ({
    id,
    name: id === 0 ? "Iron Man 1 (Solo)" : id === 3 ? "Iron Man 4 (Locked Bot)" : `Iron Man ${id + 1}`,
    soloOnly: id === 0 && !onlyVehicles,
    locked: id === 3 && !onlyVehicles,
    pilotBotId: null,
    x,
    y,
    z,
    yaw: 0,
    pitch: 0,
    speed: 0,
    mounted: false,
    mach40: false,
    invisible: false,
    poisonAura: false,
    unlimitedShield: false,
    megaNukeCd: 0,
    carpetDynCd: 0,
    headMissileCd: 0,
    omniMissileCd: 0,
    poisonTick: 0,
  }));
  if (onlyVehicles) {
    const rMax = mapId === "mega" ? 1600 : 610;
    const defY = mapId === "backrooms" ? BACKROOMS_TOP_Y : mapId === "sky" ? SKY_DECK_Y : 4;
    for (let k = 0; k < 12; k++) {
      const ang = k * 2.3999632 + 2.1;
      const rad = 120 + Math.sqrt((k + 0.5) / 12) * (rMax - 120);
      suits.push({
        id: suits.length,
        name: `Iron Man ${suits.length + 1}`,
        soloOnly: false,
        locked: false,
        pilotBotId: null,
        x: Math.cos(ang) * rad,
        y: defY,
        z: Math.sin(ang) * rad,
        yaw: ang,
        pitch: 0,
        speed: 0,
        mounted: false,
        mach40: false,
        invisible: false,
        poisonAura: false,
        unlimitedShield: false,
        megaNukeCd: 0,
        carpetDynCd: 0,
        headMissileCd: 0,
        omniMissileCd: 0,
        poisonTick: 0,
      });
    }
  }
  return suits;
}

export function assignStartingIronManBots(suits: IronManSuit[], firstBotId: number, count = 2) {
  return suits
    .filter((s) => !s.soloOnly && s.pilotBotId === null)
    .sort((a, b) => Number(b.locked) - Number(a.locked))
    .slice(0, Math.max(0, count))
    .map((suit, idx) => {
      const botId = firstBotId + idx;
      suit.pilotBotId = botId;
      suit.y = Math.max(suit.y + 18, 18);
      suit.speed = 28;
      return { botId, suitId: suit.id };
    });
}

const CITY_MECH_SPOTS: [number, number, number][] = [
  [-52, 58, 0],
  [485, -395, Math.PI * 0.75],
  [-415, 395, -Math.PI * 0.4],
];
const NAVAL_MECH_SPOTS: [number, number, number][] = [
  [-130, -370, 0],
  [540, 125, Math.PI],
  [-535, 470, Math.PI / 2],
];
const BACKROOMS_MECH_SPOTS: [number, number, number][] = [
  [0, 60, 0],
  [500, -390, Math.PI],
  [-380, -140, Math.PI / 2],
];
const MEGA_MECH_SPOTS: [number, number, number][] = [
  [65, 65, 0],
  [-1420, -1410, Math.PI / 2],
  [1410, 1410, -Math.PI / 2],
];

export function makeBusterMechs(mapId: MapId = "city", onlyVehicles = false): BusterMech[] {
  const spots =
    mapId === "naval"
      ? NAVAL_MECH_SPOTS
      : mapId === "backrooms"
        ? BACKROOMS_MECH_SPOTS
        : mapId === "mega"
          ? MEGA_MECH_SPOTS
          : mapId === "sky"
            ? SKY_MECH_SPOTS
            : CITY_MECH_SPOTS;
  const baseY = mapId === "backrooms" ? BACKROOMS_TOP_Y : mapId === "sky" ? SKY_DECK_Y : 0;
  const mechs: BusterMech[] = spots.map(([x, z, yaw], id) => ({
    id,
    name: `Hulkbuster Mk-${id + 1}`,
    hp: 1400,
    maxHp: 1400,
    destroyed: false,
    x,
    y: baseY,
    z,
    yaw,
    speed: 0,
    fireCd: 0,
    rocketCd: 0,
    stompCd: 0,
    pilotBotId: null,
  }));
  if (onlyVehicles) {
    const rMax = mapId === "mega" ? 1550 : 590;
    for (let k = 0; k < 6; k++) {
      const ang = k * 2.3999632 + 1.25;
      const rad = 110 + Math.sqrt((k + 0.5) / 6) * (rMax - 110);
      mechs.push({
        id: mechs.length,
        name: `Hulkbuster Mk-${mechs.length + 1}`,
        hp: 1400,
        maxHp: 1400,
        destroyed: false,
        x: Math.cos(ang) * rad,
        y: baseY,
        z: Math.sin(ang) * rad,
        yaw: ang,
        speed: 0,
        fireCd: 0,
        rocketCd: 0,
        stompCd: 0,
        pilotBotId: null,
      });
    }
  }
  return mechs;
}
