import * as THREE from "three";
import { navalFleet, resetNavalFleet } from "./naval";
import { CHEST_SPOTS, currentMap, clampMap, findFree, groundAt, LOOP, POIS, setWorldMap, TRAIN_Y, VEHICLE_SPOTS } from "./world";
import { assignStartingHelicopters, assignStartingJets, assignStartingTanks, makeAircraft, makeIronManSuit, makeTanks, makeTransit, type Aircraft, type Blast, type Bomb, type IronManSuit, type Tank, type TankShell, type Transit } from "./fleet";
import { assignStartingCarDrivers, assignStartingHydrofoilPilots, BOT_MAX_HEALTH, BOT_MAX_SHIELD } from "./botActions";
import { sound } from "./sound";
import { TOTAL_BOTS, useGameStore } from "../store/useGameStore";

export { TRAIN_Y };

export type Bot = {
  id: number;
  name: string;
  pos: THREE.Vector3;
  yaw: number;
  health: number;
  shield: number;
  alive: boolean;
  dying: number;
  fireCd: number;
  burst: number;
  repath: number;
  scan: number;
  dest: THREE.Vector3;
  moving: boolean;
  aware: boolean;
  target: number;
  landed: boolean;
  landAt: number;
  vehicle: null | { kind: "car" | "aircraft" | "hydrofoil" | "tank"; id: number };
  vehicleTime: number;
  healCooldown: number;
  medkits: number;
  shieldPotions: number;
};

export type Tracer = { id: number; from: THREE.Vector3; to: THREE.Vector3; life: number; hostile: boolean };
export type Vehicle = { id: number; x: number; y: number; z: number; yaw: number; speed: number; botDriver: number | null };
export type Chest = { id: number; x: number; z: number; y: number; rot: number; opened: boolean };
export type Dynamite = { id: number; x: number; y: number; z: number; rot: number; exploded: boolean };

export const DYNAMITE_BLAST_RADIUS = 52;
export const DYNAMITE_VISUAL_RADIUS = 62;

const A = ["Jonesy", "Peely", "Fishstick", "Midas", "Raven", "Drift", "Ramirez", "Banshee", "Lynx", "Meowscles", "Brutus", "Skye", "Ruckus", "Aura", "Crystal", "Calamity"];
const B = ["TTV", "YT", "Pro", "OG", "", "", "xX", "Sweaty", "Default", "Cranky"];

export const BUS_ALT = 190;
const BUS_SPEED = 55;

export const runtime = {
  bots: [] as Bot[],
  player: new THREE.Vector3(),
  playerYaw: 0,
  altitude: 0,
  gliding: false,
  tracers: [] as Tracer[],
  muzzle: 0,
  grace: 0,
  clock: 0,
  chests: [] as Chest[],
  chestVersion: 0,
  view: { bob: 0, ads: false },
  vehicles: [] as Vehicle[],
  driving: -1,
  ridingTrain: -1,
  teleport: null as null | { x: number; z: number; train?: boolean; ride?: "bus" | "taxi"; aircraft?: number; vessel?: number; sub?: number; hydrofoil?: number; tank?: number; ironMan?: boolean },
  sub: -1,
  vessel: -1,
  mooredShip: -1,
  hydrofoil: -1,
  tanks: [] as Tank[],
  tank: -1,
  ironMan: makeIronManSuit("city") as IronManSuit,
  ironManMounted: false,
  shells: [] as TankShell[],
  shellBlasts: [] as { x: number; y: number; z: number; life: number }[],
  dynamites: [] as Dynamite[],
  dynamiteBlasts: [] as { x: number; y: number; z: number; life: number }[],
  dynamiteVersion: 0,
  missileCd: 0,
  aircraft: makeAircraft() as Aircraft[],
  piloting: -1,
  transit: makeTransit() as Transit[],
  riding: -1,
  bombs: [] as Bomb[],
  blasts: [] as Blast[],
  nukeCd: 0,
  tpOpen: false,
  bus: { sx: 0, sz: 0, ex: 0, ez: 0, dur: 30, yaw: 0 },
};

let tracerId = 0;

export function busPos(t: number, out: THREE.Vector3) {
  const b = runtime.bus;
  const k = THREE.MathUtils.clamp(t, 0, 1.2);
  return out.set(b.sx + (b.ex - b.sx) * k, BUS_ALT, b.sz + (b.ez - b.sz) * k);
}

const TMP = new THREE.Vector3();

export function initRun() {
  const vehiclesEnabled = useGameStore.getState().vehiclesEnabled;
  setWorldMap(useGameStore.getState().mapId);
  const a = Math.random() * Math.PI * 2;
  const off = (Math.random() - 0.5) * 500;
  const px = -Math.sin(a) * off;
  const pz = Math.cos(a) * off;
  const R = 760;
  const b = runtime.bus;
  b.sx = px - Math.cos(a) * R;
  b.sz = pz - Math.sin(a) * R;
  b.ex = px + Math.cos(a) * R;
  b.ez = pz + Math.sin(a) * R;
  b.dur = (R * 2) / BUS_SPEED;
  b.yaw = Math.atan2(b.ex - b.sx, b.ez - b.sz);

  runtime.clock = 0;
  runtime.grace = 0;
  runtime.tracers = [];
  runtime.player.set(b.sx, 0, b.sz);
  runtime.altitude = BUS_ALT;
  runtime.chests = CHEST_SPOTS.map((c, i) => ({ id: i, x: c.x, z: c.z, y: c.y, rot: c.rot, opened: false }));
  runtime.chestVersion++;
  runtime.vehicles = vehiclesEnabled
    ? VEHICLE_SPOTS.map((v, i) => ({
        id: i,
        x: v.x,
        y: currentMap === "naval" ? groundAt(v.x, v.z, 25) : 0,
        z: v.z,
        yaw: v.yaw,
        speed: 0,
        botDriver: null,
      }))
    : [];
  runtime.driving = -1;
  runtime.ridingTrain = -1;
  runtime.aircraft = vehiclesEnabled ? makeAircraft(currentMap) : [];
  runtime.piloting = -1;
  runtime.riding = -1;
  runtime.sub = -1;
  runtime.vessel = -1;
  runtime.mooredShip = -1;
  runtime.hydrofoil = -1;
  runtime.tank = -1;
  runtime.ironManMounted = false;
  runtime.ironMan = makeIronManSuit(currentMap);
  if (vehiclesEnabled) {
    const imBase = currentMap === "naval" ? groundAt(runtime.ironMan.x, runtime.ironMan.z, 25) : 0;
    const imSpot = findFree(runtime.ironMan.x, runtime.ironMan.z, 2.2, imBase);
    runtime.ironMan.x = imSpot.x;
    runtime.ironMan.z = imSpot.z;
    runtime.ironMan.y = currentMap === "naval" ? groundAt(imSpot.x, imSpot.z, 25) : 0;
  }
  runtime.shells = [];
  runtime.shellBlasts = [];
  const dynSeeds: [number, number][] =
    currentMap === "naval"
      ? [
          [-145, -18], [-115, 16], [-185, -12], [-145, -405], [-610, -95],
          [585, 150], [-165, 470], [-555, 505], [340, -650], [515, 595],
          [190, 260], [-390, -260], [110, -340], [-100, -690], [260, 480],
          [-540, -480], [-730, -680], [740, -720], [-740, 680], [750, 730],
          [470, -365], [-340, 0], [180, -300], [-690, 200], [680, 120],
          [-260, -180], [280, -140], [100, 390],
        ]
      : [
          [0, 18], [0, -18], [-32, 0], [32, 0], [-470, 25], [-470, -25],
          [600, -480], [545, -430], [645, -430], [600, 510], [-300, -300],
          [260, -200], [-220, 320], [220, 260], [-600, -560], [-600, 560],
          [0, -600], [0, 620], [144, 144], [-144, 144], [144, -144], [-144, -144],
          [384, -96], [-384, 96], [288, 384], [-288, -384], [490, -500], [-432, 60],
        ];
  runtime.dynamites = dynSeeds.map(([dx, dz], id) => {
    const base = currentMap === "naval" ? groundAt(dx, dz, 25) : 0;
    const spot = findFree(dx, dz, 0.8, base);
    const y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : groundAt(spot.x, spot.z, 6);
    return { id, x: spot.x, y, z: spot.z, rot: (id * 1.1) % (Math.PI * 2), exploded: false };
  });
  runtime.dynamiteBlasts = [];
  runtime.dynamiteVersion++;
  runtime.missileCd = 0;
  runtime.transit = vehiclesEnabled && currentMap !== "naval" ? makeTransit() : [];
  runtime.tanks = vehiclesEnabled ? makeTanks(currentMap) : [];
  for (const tk of runtime.tanks) {
    const baseH = currentMap === "naval" ? groundAt(tk.x, tk.z, 25) : 0;
    const spot = findFree(tk.x, tk.z, 3.2, baseH);
    tk.x = spot.x;
    tk.z = spot.z;
    tk.y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : 0;
  }
  resetNavalFleet(currentMap, vehiclesEnabled);
  for (const hf of navalFleet.hydrofoils) {
    if (currentMap === "city") {
      const spot = findFree(hf.homeX, hf.homeZ, 3, 0);
      hf.homeX = spot.x;
      hf.homeZ = spot.z;
      hf.x = spot.x;
      hf.z = spot.z;
    }
    hf.y = (currentMap === "naval" ? groundAt(hf.x, hf.z, 25) : 0) + 0.85;
  }
  runtime.bombs = [];
  runtime.blasts = [];

  const startingHelicopters = vehiclesEnabled ? assignStartingHelicopters(runtime.aircraft) : [];
  const jetStartBot = startingHelicopters.length;
  const startingJets = vehiclesEnabled ? assignStartingJets(runtime.aircraft, jetStartBot) : [];
  const foilStartBot = jetStartBot + startingJets.length;
  const startingHydrofoils = vehiclesEnabled
    ? assignStartingHydrofoilPilots(navalFleet.hydrofoils, foilStartBot, currentMap === "naval" ? 4 : 1)
    : [];
  const carStartBot = foilStartBot + startingHydrofoils.length;
  const startingCarDrivers = vehiclesEnabled ? assignStartingCarDrivers(runtime.vehicles, carStartBot) : [];
  const tankStartBot = carStartBot + startingCarDrivers.length;
  const startingTanks = vehiclesEnabled ? assignStartingTanks(runtime.tanks, tankStartBot) : [];
  runtime.bots = Array.from({ length: TOTAL_BOTS }, (_, i) => {
    const jump = b.dur * (0.08 + Math.random() * 0.85);
    busPos(jump / b.dur, TMP);
    let tx = TMP.x + (Math.random() - 0.5) * 240;
    let tz = TMP.z + (Math.random() - 0.5) * 240;
    let best = POIS[0]!;
    let bd = Infinity;
    for (const p of POIS) {
      const d = Math.hypot(p.x - TMP.x, p.z - TMP.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (bd < 320 && Math.random() < 0.7) {
      tx = best.x + (Math.random() - 0.5) * 90;
      tz = best.z + (Math.random() - 0.5) * 90;
    }
    const cx = clampMap(tx);
    const cz = clampMap(tz);
    const floorHint = currentMap === "naval" ? groundAt(cx, cz, 40) : 0;
    const spot = findFree(cx, cz, 0.8, floorHint);
    const startingAircraftId =
      startingHelicopters.find((assignment) => assignment.botId === i)?.aircraftId ??
      startingJets.find((assignment) => assignment.botId === i)?.aircraftId;
    const startingAircraft = startingAircraftId === undefined
      ? undefined
      : runtime.aircraft.find((aircraft) => aircraft.id === startingAircraftId);
    const startingCarId = startingCarDrivers.find((assignment) => assignment.botId === i)?.vehicleId;
    const startingCar = startingCarId === undefined
      ? undefined
      : runtime.vehicles.find((vehicle) => vehicle.id === startingCarId);
    const startingHydrofoilId = startingHydrofoils.find((assignment) => assignment.botId === i)?.hydrofoilId;
    const startingHydrofoil = startingHydrofoilId === undefined
      ? undefined
      : navalFleet.hydrofoils.find((hydrofoil) => hydrofoil.id === startingHydrofoilId);
    const startingTankId = startingTanks.find((assignment) => assignment.botId === i)?.tankId;
    const startingTank = startingTankId === undefined
      ? undefined
      : runtime.tanks.find((tank) => tank.id === startingTankId);
    const spawnX = startingAircraft?.x ?? startingCar?.x ?? startingHydrofoil?.x ?? startingTank?.x ?? spot.x;
    const spawnY = startingAircraft?.y ?? startingCar?.y ?? startingHydrofoil?.y ?? startingTank?.y ?? (currentMap === "naval" ? groundAt(spot.x, spot.z, 40) : 0);
    const spawnZ = startingAircraft?.z ?? startingCar?.z ?? startingHydrofoil?.z ?? startingTank?.z ?? spot.z;
    const name = `${B[Math.floor(Math.random() * B.length)]}${A[i % A.length]}${Math.floor(Math.random() * 99)}`;
    return {
      id: i,
      name,
      pos: new THREE.Vector3(spawnX, spawnY, spawnZ),
      yaw: Math.random() * Math.PI * 2,
      health: BOT_MAX_HEALTH,
      shield: BOT_MAX_SHIELD,
      alive: true,
      dying: 0,
      fireCd: 1 + Math.random() * 2,
      burst: 0,
      repath: 0,
      scan: Math.random(),
      dest: new THREE.Vector3(spawnX, spawnY, spawnZ),
      moving: false,
      aware: false,
      target: -1,
      landed: !!startingAircraft || !!startingCar || !!startingHydrofoil || !!startingTank,
      landAt: startingAircraft || startingCar || startingHydrofoil || startingTank ? 0 : jump + 14 + Math.random() * 6,
      vehicle: startingAircraft
        ? { kind: "aircraft", id: startingAircraft.id }
        : startingCar
          ? { kind: "car", id: startingCar.id }
          : startingHydrofoil
            ? { kind: "hydrofoil", id: startingHydrofoil.id }
            : startingTank
              ? { kind: "tank", id: startingTank.id }
              : null,
      vehicleTime: startingAircraft || startingCar || startingHydrofoil || startingTank ? 18 + Math.random() * 22 : 0,
      healCooldown: Math.random() * 3,
      medkits: 1,
      shieldPotions: 2,
    };
  });
}

export function hurtBot(bot: Bot, n: number): boolean {
  if (!bot.alive) return false;
  const abs = Math.min(bot.shield, n);
  bot.shield -= abs;
  bot.health -= n - abs;
  if (bot.health <= 0) {
    bot.alive = false;
    bot.dying = 0;
    return true;
  }
  return false;
}

let nextDynId = 1000;

export function placeDynamite(x: number, y: number, z: number, rot = 0): Dynamite {
  const dyn: Dynamite = { id: ++nextDynId, x, y, z, rot, exploded: false };
  runtime.dynamites.push(dyn);
  runtime.dynamiteVersion++;
  return dyn;
}

export function hitDynamiteAlongRay(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  radius = 0.9,
): { dynamite: Dynamite; dist: number } | null {
  let best: Dynamite | null = null;
  let bestT = maxDist;
  for (const d of runtime.dynamites) {
    if (d.exploded) continue;
    const ox = origin.x - d.x;
    const oy = origin.y - (d.y + 0.35);
    const oz = origin.z - d.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) continue;
    const t = -b - Math.sqrt(disc);
    if (t >= 0 && t < bestT) {
      bestT = t;
      best = d;
    }
  }
  return best ? { dynamite: best, dist: bestT } : null;
}

export function detonateDynamite(
  start: Dynamite,
  shooterBotId: number | null,
  playerPos: THREE.Vector3,
  playerHeight: number,
  inVehicle: boolean,
  playing: boolean,
): boolean {
  if (start.exploded) return false;
  const queue: Dynamite[] = [start];
  start.exploded = true;
  let killedAny = false;
  const store = useGameStore.getState();

  while (queue.length > 0) {
    const d = queue.shift()!;
    runtime.dynamiteBlasts.push({ x: d.x, y: d.y, z: d.z, life: 1.05 });
    sound.explosion("dynamite", Math.hypot(d.x - playerPos.x, d.z - playerPos.z));

    for (const other of runtime.dynamites) {
      if (other.exploded) continue;
      if (Math.hypot(other.x - d.x, other.y - d.y, other.z - d.z) <= 36) {
        other.exploded = true;
        queue.push(other);
      }
    }

    for (const b of runtime.bots) {
      if (!b.alive) continue;
      const dist = Math.hypot(b.pos.x - d.x, b.pos.y + 1 - d.y, b.pos.z - d.z);
      if (dist <= DYNAMITE_BLAST_RADIUS && hurtBot(b, 9999)) {
        killedAny = true;
        if (shooterBotId === null) {
          store.addKill(b.name);
        } else {
          const killer = runtime.bots[shooterBotId];
          store.pushFeed(`${killer?.name ?? "Bot"} detonated ${b.name}`);
        }
      }
    }

    if (playing) {
      const dp = Math.hypot(playerPos.x - d.x, playerHeight + 1 - d.y, playerPos.z - d.z);
      if (dp <= DYNAMITE_BLAST_RADIUS) {
        const raw = Math.round(135 * (1 - dp / (DYNAMITE_BLAST_RADIUS + 4)));
        const dmg = runtime.tank >= 0 ? Math.round(raw * 0.45) : inVehicle ? Math.round(raw * 0.7) : raw;
        if (dmg > 0) store.damage(dmg);
      }
    }
  }

  runtime.dynamites = runtime.dynamites.filter((x) => !x.exploded);
  runtime.dynamiteVersion++;
  return killedAny;
}

export function detonateAllDynamite(
  shooterBotId: number | null,
  playerPos: THREE.Vector3,
  playerHeight: number,
  inVehicle: boolean,
  playing: boolean,
): number {
  const all = runtime.dynamites.filter((d) => !d.exploded);
  if (!all.length) return 0;
  let total = 0;
  const store = useGameStore.getState();

  for (const d of all) {
    if (d.exploded) continue;
    d.exploded = true;
    total++;
    if (runtime.dynamiteBlasts.length < 48) {
      runtime.dynamiteBlasts.push({ x: d.x, y: d.y, z: d.z, life: 1.05 });
    }
    for (const b of runtime.bots) {
      if (!b.alive) continue;
      const dist = Math.hypot(b.pos.x - d.x, b.pos.y + 1 - d.y, b.pos.z - d.z);
      if (dist <= DYNAMITE_BLAST_RADIUS && hurtBot(b, 9999)) {
        if (shooterBotId === null) store.addKill(b.name);
        else store.pushFeed(`${runtime.bots[shooterBotId]?.name ?? "Bot"} detonated ${b.name}`);
      }
    }
    if (playing && !(runtime.ironManMounted && runtime.ironMan.unlimitedShield)) {
      const dp = Math.hypot(playerPos.x - d.x, playerHeight + 1 - d.y, playerPos.z - d.z);
      if (dp <= DYNAMITE_BLAST_RADIUS) {
        const raw = Math.round(135 * (1 - dp / (DYNAMITE_BLAST_RADIUS + 4)));
        const dmg = runtime.tank >= 0 ? Math.round(raw * 0.45) : inVehicle ? Math.round(raw * 0.7) : raw;
        if (dmg > 0) store.damage(dmg);
      }
    }
  }
  sound.explosion("dynamite", 0);
  runtime.dynamites = [];
  runtime.dynamiteVersion++;
  return total;
}

export function addTracer(from: THREE.Vector3, to: THREE.Vector3, hostile: boolean) {
  runtime.tracers.push({ id: ++tracerId, from: from.clone(), to: to.clone(), life: hostile ? 0.12 : 0.07, hostile });
  if (runtime.tracers.length > 50) runtime.tracers.shift();
}

export const TRAIN_SPEED = 22;
export const TRAIN_CARS = 4;
export const CAR_LEN = 14;
export const CAR_GAP = 2;
export const CAR_W = 3.4;
export const CAR_H = 3.2;
export const TRAIN_ROOF = TRAIN_Y + CAR_H;
const PERIM = LOOP * 8;

export function loopAt(s: number, out: { x: number; z: number; yaw: number }) {
  const L = LOOP;
  let d = ((s % PERIM) + PERIM) % PERIM;
  const seg = Math.floor(d / (2 * L));
  d -= seg * 2 * L;
  if (seg === 0) { out.x = -L + d; out.z = -L; out.yaw = Math.PI / 2; }
  else if (seg === 1) { out.x = L; out.z = -L + d; out.yaw = 0; }
  else if (seg === 2) { out.x = L - d; out.z = L; out.yaw = -Math.PI / 2; }
  else { out.x = -L; out.z = L - d; out.yaw = Math.PI; }
  return out;
}

export const trainCars = Array.from({ length: TRAIN_CARS }, () => ({ x: 0, z: 0, yaw: 0 }));

export function updateTrain(t: number) {
  const head = t * TRAIN_SPEED;
  for (let i = 0; i < TRAIN_CARS; i++) loopAt(head - i * (CAR_LEN + CAR_GAP) - CAR_LEN / 2, trainCars[i]!);
}

export function carUnder(x: number, z: number): number {
  for (let i = 0; i < TRAIN_CARS; i++) {
    const c = trainCars[i]!;
    const dx = x - c.x, dz = z - c.z;
    const along = Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw));
    const side = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw));
    // A little wider/longer than the visible roof so boarding remains reliable
    // while the train advances between physics frames and rounds a corner.
    if (along < CAR_LEN / 2 + 0.75 && side < CAR_W / 2 + 0.55) return i;
  }
  return -1;
}
