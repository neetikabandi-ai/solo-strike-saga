import * as THREE from "three";
import { navalFleet, resetNavalFleet } from "./naval";
import { amongUsRuntime, initAmongUsMatch } from "./amongus";
import { BACKROOMS_LAYER_H, BACKROOMS_TOP_Y, updateBackroomsFlow } from "./backrooms";
import { SKY_DECK_Y, SKY_DYNAMITE_SEEDS, SKY_FUEL_SEEDS, SKY_HANGAR_Y } from "./sky";
import { addDynamicBox, breakWorldAt, CHEST_SPOTS, currentMap, clampMap, findFree, groundAt, LOOP, mapHalf, POIS, raySphere, removeDynamicBox, setWorldMap, TRAIN_Y, VEHICLE_SPOTS, type Box } from "./world";
import { makeAircraft, makeBusterMechs, makeIronManSuits, makeTanks, makeTransit, type Aircraft, type Blast, type Bomb, type BusterMech, type IronManSuit, type Tank, type TankShell, type Transit } from "./fleet";
import { BOT_BOSS_MAX_HEALTH, BOT_BOSS_MAX_SHIELD, BOT_MAX_HEALTH, BOT_MAX_SHIELD, DIFFICULTY_TUNING } from "./botActions";
import { sound } from "./sound";
import { CROWN_TARGET_SCORE, getBossCount, getEffectiveBotCount, getTotalBots, JETPACK_MAX_FUEL, registerMatchClockHook, registerSpectateCheckHook, registerSquadReviveHook, TEAMS, useGameStore, type TeamColor } from "../store/useGameStore";
import { isInMegaLava } from "./mega";
import { OMEGA_WEAPON_KINDS, RARITY, SPECIAL_WEAPON_KINDS, WEAPONS, type SpecialWeaponKind } from "./weapons";

export { JETPACK_MAX_FUEL, TRAIN_Y };

export const ALLY_DRIVER_BASE = -100;
export function allyDriverTag(allyId: number): number {
  return ALLY_DRIVER_BASE - allyId;
}
export function allyIdFromTag(tag: number | null | undefined): number | null {
  return tag !== undefined && tag !== null && tag <= ALLY_DRIVER_BASE ? ALLY_DRIVER_BASE - tag : null;
}
export function clearDriverOccupant(tag: number | null) {
  if (tag === null) return;
  const allyId = allyIdFromTag(tag);
  if (allyId !== null) {
    const ally = runtime.allies[allyId];
    if (ally) { ally.vehicle = null; ally.vehicleTime = 0; }
  } else if (tag >= 0) {
    const bot = runtime.bots[tag];
    if (bot) { bot.vehicle = null; bot.vehicleTime = 0; }
  }
}
export function attackerTeamForTag(tag: number | null | undefined): TeamColor | null {
  const s = useGameStore.getState();
  if (s.battleMode !== "team") return null;
  if (tag === null || tag === undefined || allyIdFromTag(tag) !== null) return s.playerTeam;
  return runtime.bots[tag]?.team ?? null;
}
export function isHostileToBot(targetBot: Bot, attackerTeam: TeamColor | null | undefined): boolean {
  if (useGameStore.getState().battleMode !== "team") return true;
  if (!attackerTeam || !targetBot.team) return true;
  return targetBot.team !== attackerTeam;
}

export type Bot = {
  id: number;
  name: string;
  isBoss: boolean;
  isLeader?: boolean;
  team: TeamColor | null;
  pos: THREE.Vector3;
  yaw: number;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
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
  inBus: boolean;
  jumpAt: number;
  dropX: number;
  dropY: number;
  dropZ: number;
  landed: boolean;
  landAt: number;
  vehicle: null | { kind: "car" | "aircraft" | "hydrofoil" | "tank" | "ironman" | "submarine" | "ship" | "mech"; id: number };
  vehicleTime: number;
  healCooldown: number;
  medkits: number;
  shieldPotions: number;
  revivesLeft?: number;
  lastHurtAt?: number;
  tpRequestCd?: number;
  leaderCredits?: number;
  leaderShopCd?: number;
  leaderDynamiteCd?: number;
  leaderTpCd?: number;
  leaderRecallCd?: number;
  leaderOverdriveUntil?: number;
  leaderPowerMul?: number;
  omegaWeapon?: SpecialWeaponKind;
  kills: number;
};

export type GalactusEyeLaser = {
  id: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  life: number;
};

export type DeployableTurret = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  life: number;
  team: TeamColor | null;
  upgraded?: boolean;
};

export type PlayerBuild = {
  id: number;
  kind: "wall" | "ramp" | "pod";
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  boxes: Box[];
};

export type ShieldDome = {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  team: TeamColor | null;
  ownerHostile: boolean;
};

export type DeployableBunker = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  boxes: Box[];
};

export type PortablePad = {
  id: number;
  x: number;
  y: number;
  z: number;
};

export type Tracer = {
  id: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  life: number;
  hostile: boolean;
  color?: "rail" | "ally" | "grapple" | "omega";
};
export type GravityVortex = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  armed: boolean;
  life: number;
  travel: number;
  pullTick: number;
  ownerPlayer: boolean;
};
export type OmegaChest = { id: number; x: number; y: number; z: number; opened: boolean };
export type Rocket = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  shooterBotId: number | null;
  shooterAllyId?: number | null;
  shooterMechId?: number | null;
  homing?: { kind: "bot" | "titan" | "tank" | "aircraft" | "mech" | "turret" | "vault"; id: number };
};
export type CosmicMeteor = {
  id: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  life: number;
};
export type StarCore = {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
};
export type SlashArc = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  life: number;
};

export type Shockwave = {
  id: number;
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
};
export type SupplyDrop = {
  id: number;
  x: number;
  y: number;
  landY: number;
  z: number;
  landed: boolean;
  opened: boolean;
  reward: SpecialWeaponKind;
};
export type CaptureZone = {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  owner: TeamColor | null;
  capturingTeam: TeamColor | null;
  progress: number;
};
export type AllyBot = {
  id: number;
  name: string;
  pos: THREE.Vector3;
  yaw: number;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  dying: number;
  fireCd: number;
  burst: number;
  repath: number;
  scan: number;
  dest: THREE.Vector3;
  moving: boolean;
  targetBotId: number;
  revivesLeft: number;
  medkits: number;
  healCooldown: number;
  lastHurtAt?: number;
  tpRequestCd?: number;
  inBus: boolean;
  landed: boolean;
  jumpAt: number;
  dropX: number;
  dropZ: number;
  vehicle: null | { kind: "car" | "tank" | "hydrofoil" | "aircraft" | "ironman" | "mech"; id: number };
  vehicleTime: number;
  kills: number;
};
export type Vehicle = { id: number; x: number; y: number; z: number; yaw: number; speed: number; hp: number; maxHp: number; destroyed: boolean; botDriver: number | null };
export type Chest = { id: number; x: number; z: number; y: number; rot: number; opened: boolean };
export type Dynamite = { id: number; x: number; y: number; z: number; rot: number; exploded: boolean };
export type RubblePiece = {
  x: number;
  y0: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  color: string;
  box: Box;
};
export type CraterCrack = { x: number; y: number; z: number; radius: number; rot: number };
export type FlyingDebris = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  size: number;
  color: string;
  life: number;
};

export const DYNAMITE_BLAST_RADIUS = 16;
export const DYNAMITE_VISUAL_RADIUS = 20;
export const JETPACK_SPEED = 180 / 3.6; // 180 km/h (50 m/s)

export type FuelStation = { id: number; name: string; x: number; y: number; z: number };

const A = ["Jonesy", "Peely", "Fishstick", "Midas", "Raven", "Drift", "Ramirez", "Banshee", "Lynx", "Meowscles", "Brutus", "Skye", "Ruckus", "Aura", "Crystal", "Calamity"];
const B = ["TTV", "YT", "Pro", "OG", "", "", "xX", "Sweaty", "Default", "Cranky"];

export const BUS_ALT = 190;
const BUS_SPEED = 55;

export const runtime = {
  bots: [] as Bot[],
  allies: [] as AllyBot[],
  alliesDropped: false,
  player: new THREE.Vector3(),
  playerYaw: 0,
  altitude: 0,
  gliding: false,
  tracers: [] as Tracer[],
  rockets: [] as Rocket[],
  supplyDrops: [] as SupplyDrop[],
  supplyDropVersion: 0,
  captureZones: [] as CaptureZone[],
  teamScores: { red: 0, blue: 0, green: 0, yellow: 0 } as Record<TeamColor, number>,
  scoreTickAccum: 0,
  captureHudAccum: 0,
  holdAnchor: null as null | { x: number; z: number },
  overdriveUntil: -1,
  weaponOverchargeUntil: -1,
  wingmanUntil: -1,
  wingmanCd: 0,
  gunshipUntil: -1,
  gunshipCd: 0,
  grappleCd: 0,
  empStuns: new Map<string, number>(),
  empPulses: [] as { x: number; y: number; z: number; life: number; maxRadius: number }[],
  vortexes: [] as GravityVortex[],
  omegaChests: [] as OmegaChest[],
  omegaChestVersion: 0,
  titanMech: {
    active: false,
    defeated: false,
    spawnedAt: 0,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 5000,
    maxHp: 5000,
    fireCd: 2.5,
    stompCd: 5,
    eyeLaserCd: 5.5,
  },
  eyeLasers: [] as GalactusEyeLaser[],
  turrets: [] as DeployableTurret[],
  bunkers: [] as DeployableBunker[],
  portablePads: [] as PortablePad[],
  builds: [] as PlayerBuild[],
  shieldDomes: [] as ShieldDome[],
  gravityPulseUntil: -1,
  deployVersion: 0,
  meteors: [] as CosmicMeteor[],
  starCores: [] as StarCore[],
  slashArcs: [] as SlashArc[],
  shockwaves: [] as Shockwave[],
  shake: 0,
  meteorCd: 18,
  starVersion: 0,
  omegaCrown: {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    holderKind: "none" as "none" | "player" | "bot",
    holderBotId: -1,
    playerScore: 0,
    botScore: 0,
    bestBotName: "",
    botPickCd: 0,
    lastPlayerKills: 0,
    hudAccum: 0,
  },
  zoneCreditAccum: 0,
  zoneDropAccum: 0,
  shopOpen: false,
  cmdOpen: false,
  grapplePull: null as null | {
    x: number;
    y: number;
    z: number;
    t: number;
    vehicleTarget?: { kind: "car" | "tank" | "hydrofoil" | "aircraft"; id: number };
  },
  muzzle: 0,
  grace: 0,
  clock: 0,
  chests: [] as Chest[],
  chestVersion: 0,
  view: { bob: 0, ads: false },
  vehicles: [] as Vehicle[],
  vehiclesDirty: false,
  driving: -1,
  ridingTrain: -1,
  teleport: null as null | { x: number; z: number; train?: boolean; ride?: "bus" | "taxi"; aircraft?: number; vessel?: number; sub?: number; hydrofoil?: number; tank?: number; mech?: number; ironMan?: number; fuelStation?: number; supplyDrop?: number; boss?: boolean; alliesToMe?: boolean; skyCarrier?: boolean },
  fuelStations: [] as FuelStation[],
  jetpackFuel: JETPACK_MAX_FUEL,
  jetpackActive: false,
  vehShieldUntil: -1,
  vehShieldCdUntil: -1,
  vehTurboUntil: -1,
  vehTurboCdUntil: -1,
  skyCarrier: {
    active: false,
    x: 0,
    y: 66,
    z: -240,
    yaw: 0,
    prevX: 0,
    prevZ: -240,
    prevYaw: 0,
    deckW: 40,
    deckL: 108,
    deckY: 4.5,
    scale: 1,
    vaultHp: 550,
    vaultMaxHp: 550,
    vaultShielded: false,
    vaultOpened: false,
    drillProgress: 0,
    fireCd: 0,
    radarCd: 6,
    radarUntil: -1,
    extractLeft: 65,
    extractTotal: 65,
    reinforceWave: 0,
    selfDestructCd: 4,
    heistHudAccum: 0,
    aaTurrets: [] as { id: number; lx: number; lz: number; hp: number; maxHp: number; destroyed: boolean }[],
    laserGates: [] as { z: number; xSpan: number; period: number; onTime: number; phase: number }[],
  },
  carrierCoverBoxes: [] as Box[],
  sub: -1,
  vessel: -1,
  mooredShip: -1,
  hydrofoil: -1,
  tanks: [] as Tank[],
  tank: -1,
  mechs: makeBusterMechs("city") as BusterMech[],
  mech: -1,
  ironMen: makeIronManSuits("city") as IronManSuit[],
  ironManIdx: -1,
  ironMan: makeIronManSuits("city")[0]! as IronManSuit,
  ironManMounted: false,
  shells: [] as TankShell[],
  shellBlasts: [] as { x: number; y: number; z: number; life: number }[],
  dynamites: [] as Dynamite[],
  dynamiteBlasts: [] as { x: number; y: number; z: number; life: number }[],
  dynamiteVersion: 0,
  worldVersion: 0,
  rubble: [] as RubblePiece[],
  cracks: [] as CraterCrack[],
  debrisFx: [] as FlyingDebris[],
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

export function groundOrDeckAt(x: number, z: number, hintY = 999): number {
  const base = groundAt(x, z, hintY);
  const sc = runtime.skyCarrier;
  if (sc.active && hintY >= sc.y + sc.deckY - 6) {
    const cosY = Math.cos(sc.yaw);
    const sinY = Math.sin(sc.yaw);
    const dx = x - sc.x;
    const dz = z - sc.z;
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    if (Math.abs(lx) <= sc.deckW * 0.5 - 1.2 && Math.abs(lz) <= sc.deckL * 0.5 - 1.2) {
      return Math.max(base, sc.y + sc.deckY);
    }
  }
  return base;
}

export function initRun() {
  registerMatchClockHook(() => runtime.clock);
  const state = useGameStore.getState();
  const vehicleMode = state.vehicleMode;
  const onlyVehiclesMode = vehicleMode === "only";
  const vehiclesEnabled = vehicleMode !== "off";
  const opVehiclesEnabled = vehicleMode === "all" || onlyVehiclesMode;
  amongUsRuntime.active = false;
  setWorldMap(state.mapId, true);
  if (state.battleMode === "amongus") {
    runtime.bots = [];
    runtime.allies = [];
    runtime.vehicles = [];
    runtime.tanks = [];
    runtime.mechs = [];
    runtime.aircraft = [];
    runtime.ironMen = [];
    runtime.chests = [];
    runtime.supplyDrops = [];
    runtime.omegaChests = [];
    runtime.rubble = [];
    runtime.cracks = [];
    runtime.debrisFx = [];
    runtime.rockets = [];
    runtime.captureZones = [];
    runtime.turrets = [];
    runtime.bunkers = [];
    runtime.portablePads = [];
    runtime.builds = [];
    runtime.shieldDomes = [];
    runtime.skyCarrier.active = false;
    runtime.titanMech.active = false;
    runtime.driving = -1;
    runtime.tank = -1;
    runtime.mech = -1;
    runtime.piloting = -1;
    runtime.hydrofoil = -1;
    runtime.sub = -1;
    runtime.vessel = -1;
    runtime.mooredShip = -1;
    runtime.riding = -1;
    runtime.ridingTrain = -1;
    runtime.ironManMounted = false;
    runtime.clock = 0;
    runtime.grace = 0;
    initAmongUsMatch(runtime.player);
    runtime.worldVersion++;
    return;
  }
  runtime.rubble = [];
  runtime.cracks = [];
  runtime.debrisFx = [];
  runtime.rockets = [];
  runtime.alliesDropped = false;
  runtime.supplyDrops = [];
  runtime.supplyDropVersion++;
  runtime.vehiclesDirty = false;
  runtime.captureZones = [];
  runtime.teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
  runtime.scoreTickAccum = 0;
  runtime.captureHudAccum = 0;
  runtime.holdAnchor = null;
  runtime.overdriveUntil = -1;
  runtime.weaponOverchargeUntil = -1;
  runtime.wingmanUntil = -1;
  runtime.wingmanCd = 0;
  runtime.grappleCd = 0;
  runtime.empStuns.clear();
  runtime.empPulses = [];
  runtime.vortexes = [];
  runtime.omegaChests = [];
  runtime.omegaChestVersion++;
  runtime.titanMech = {
    active: false,
    defeated: false,
    spawnedAt: 0,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 5000,
    maxHp: 5000,
    fireCd: 2.5,
    stompCd: 5,
    eyeLaserCd: 5.5,
  };
  runtime.eyeLasers = [];
  runtime.turrets = [];
  runtime.bunkers = [];
  runtime.portablePads = [];
  runtime.builds = [];
  runtime.shieldDomes = [];
  runtime.gravityPulseUntil = -1;
  runtime.deployVersion++;
  runtime.meteors = [];
  runtime.starCores = [];
  runtime.slashArcs = [];
  runtime.shockwaves = [];
  runtime.shake = 0;
  runtime.meteorCd = 18;
  runtime.starVersion++;
  runtime.omegaCrown = {
    active: state.battleMode === "juggernaut",
    x: 0,
    y: 0,
    z: 0,
    holderKind: "none",
    holderBotId: -1,
    playerScore: 0,
    botScore: 0,
    bestBotName: "",
    botPickCd: 0,
    lastPlayerKills: 0,
    hudAccum: 0,
  };
  runtime.gunshipUntil = -1;
  runtime.gunshipCd = 0;
  runtime.zoneCreditAccum = 0;
  runtime.zoneDropAccum = 0;
  runtime.shopOpen = false;
  runtime.cmdOpen = false;
  runtime.grapplePull = null;
  const initState = useGameStore.getState();
  runtime.jetpackFuel = initState.vehicleMode === "normal" && initState.battleMode !== "rush" ? 100 : JETPACK_MAX_FUEL;
  runtime.jetpackActive = false;
  runtime.vehShieldUntil = -1;
  runtime.vehShieldCdUntil = -1;
  runtime.vehTurboUntil = -1;
  runtime.vehTurboCdUntil = -1;
  for (const cb of runtime.carrierCoverBoxes) removeDynamicBox(cb);
  runtime.carrierCoverBoxes = [];
  const isHeistMain = state.battleMode === "heist";
  const isHeistTut = state.battleMode === "heist_tutorial";
  const isHeistMode = isHeistMain || isHeistTut;
  runtime.skyCarrier.active = isHeistMode || currentMap !== "backrooms";
  runtime.skyCarrier.scale = isHeistMode ? 2.2 : 1;
  runtime.skyCarrier.deckW = isHeistMode ? 88 : 40;
  runtime.skyCarrier.deckL = isHeistMode ? 236 : 108;
  runtime.skyCarrier.deckY = isHeistMode ? 9.7 : 4.5;
  runtime.skyCarrier.y = isHeistMode ? 52 : currentMap === "sky" ? 66 : currentMap === "mega" ? 72 : 58;
  runtime.skyCarrier.vaultHp = isHeistMain ? 3000 : isHeistTut ? 800 : 550;
  runtime.skyCarrier.vaultMaxHp = runtime.skyCarrier.vaultHp;
  runtime.skyCarrier.vaultShielded = isHeistMode;
  runtime.skyCarrier.vaultOpened = false;
  runtime.skyCarrier.drillProgress = 0;
  runtime.skyCarrier.fireCd = isHeistMain ? 10.0 : isHeistTut ? 12.0 : 1.5;
  runtime.skyCarrier.radarCd = 5;
  runtime.skyCarrier.radarUntil = -1;
  runtime.skyCarrier.extractLeft = isHeistTut ? 18 : 65;
  runtime.skyCarrier.extractTotal = isHeistTut ? 18 : 65;
  runtime.skyCarrier.reinforceWave = 0;
  runtime.skyCarrier.selfDestructCd = 3.5;
  runtime.skyCarrier.heistHudAccum = 0;
  runtime.skyCarrier.aaTurrets = isHeistTut
    ? [
        { id: 0, lx: -26, lz: -54, hp: 100, maxHp: 100, destroyed: false },
        { id: 1, lx: 26, lz: -54, hp: 100, maxHp: 100, destroyed: false },
      ]
    : isHeistMain
      ? [
          { id: 0, lx: -26, lz: -84, hp: 180, maxHp: 180, destroyed: false },
          { id: 1, lx: 26, lz: -84, hp: 180, maxHp: 180, destroyed: false },
          { id: 2, lx: -32, lz: 0, hp: 180, maxHp: 180, destroyed: false },
          { id: 3, lx: 32, lz: 0, hp: 180, maxHp: 180, destroyed: false },
          { id: 4, lx: -24, lz: 82, hp: 180, maxHp: 180, destroyed: false },
          { id: 5, lx: 24, lz: 82, hp: 180, maxHp: 180, destroyed: false },
        ]
      : [{ id: 0, lx: 0, lz: 0, hp: 999, maxHp: 999, destroyed: false }];
  runtime.skyCarrier.laserGates = isHeistMode
    ? [
        { z: -40, xSpan: 18, period: 4.8, onTime: 2.8, phase: 0 },
        { z: -2, xSpan: 18, period: 4.8, onTime: 2.8, phase: 1.6 },
        { z: 32, xSpan: 18, period: 4.8, onTime: 2.8, phase: 3.2 },
      ]
    : [];
  updateSkyCarrier(0, true);
  if (isHeistMode) {
    const deckY0 = runtime.skyCarrier.y + runtime.skyCarrier.deckY;
    const addDeckBox = (x: number, z: number, w: number, d: number, h: number, color: string) => {
      const box: Box = { x, z, w, d, h, y0: deckY0, kind: "wall", color, g: 0, mat: "metal" };
      addDynamicBox(box);
      runtime.carrierCoverBoxes.push(box);
    };
    // Bow Bastion blast walls (center breach alley open)
    addDeckBox(-22, -62, 22, 4.2, 4.8, "#1e293b");
    addDeckBox(22, -62, 22, 4.2, 4.8, "#1e293b");
    // Mid-Deck Bunker Barricades
    addDeckBox(-18, -14, 16, 3.6, 3.6, "#334155");
    addDeckBox(18, -14, 16, 3.6, 3.6, "#334155");
    addDeckBox(0, 14, 24, 3.6, 3.6, "#334155");
    // Twin Citadel Armored Towers & Aft Vault Perimeter Bastions
    addDeckBox(-24, 42, 12, 14, 11, "#1e1b4b");
    addDeckBox(24, 42, 12, 14, 11, "#1e1b4b");
    addDeckBox(-16, 52, 12, 3.5, 4.5, "#0f172a");
    addDeckBox(16, 52, 12, 3.5, 4.5, "#0f172a");
    for (const tur of runtime.skyCarrier.aaTurrets) {
      addDeckBox(tur.lx, tur.lz, 3.6, 3.6, 1.8, "#4c0519");
    }
    runtime.portablePads.push(
      { id: 9001, x: 0, y: deckY0, z: -26 },
      { id: 9002, x: 0, y: deckY0, z: 96 },
    );
  }
  runtime.worldVersion++;

  const fuelSeeds: { name: string; x: number; z: number; baseY: number }[] =
    currentMap === "naval"
      ? [
          { name: "Carrier Deck Fuel", x: -120, z: 12, baseY: 16.8 },
          { name: "North Breakwater Fuel", x: -145, z: -405, baseY: 25 },
          { name: "East Rig Fuel", x: 585, z: 150, baseY: 25 },
          { name: "Salvage Yard Fuel", x: 470, z: -330, baseY: 25 },
          { name: "South Cargo Fuel", x: -165, z: 470, baseY: 25 },
          { name: "Radar Island Fuel", x: 515, z: 595, baseY: 25 },
          { name: "Crane Port Fuel", x: -610, z: -95, baseY: 25 },
          { name: "Southwest Fuel Pier", x: -555, z: 505, baseY: 25 },
        ]
      : currentMap === "backrooms"
        ? [
            { name: "Pitfalls Atrium Fuel (L0)", x: 144, z: 0, baseY: 0 },
            { name: "Transit NW Fuel (L0)", x: -336, z: -336, baseY: 0 },
            { name: "Transit SE Fuel (L0)", x: 336, z: 336, baseY: 0 },
            { name: "Poolrooms Fuel (L0)", x: 0, z: 336, baseY: 0 },
            { name: "Breach Top Fuel", x: 560, z: -420, baseY: BACKROOMS_TOP_Y },
            { name: "Pitfalls Roof Fuel", x: 0, z: 72, baseY: BACKROOMS_TOP_Y },
            { name: "West Roof Fuel", x: -384, z: -144, baseY: BACKROOMS_TOP_Y },
            { name: "South Roof Fuel", x: 144, z: 384, baseY: BACKROOMS_TOP_Y },
          ]
        : currentMap === "mega"
          ? [
              { name: "Volcano Citadel Fuel", x: 0, z: 36, baseY: 8 },
              { name: "Volcano North Rim Fuel", x: 0, z: -495, baseY: 0 },
              { name: "Moon Base Fuel", x: -1450, z: -1380, baseY: 0 },
              { name: "Lunar Starport Fuel", x: -1780, z: -1150, baseY: 0 },
              { name: "Alpine Lake Fuel", x: 1320, z: -1240, baseY: 0 },
              { name: "Glacier Ridge Fuel", x: 1080, z: -1620, baseY: 0 },
              { name: "Desert Airfield Fuel", x: -1350, z: 1740, baseY: 0 },
              { name: "Mega Dam Top Fuel", x: -1450, z: 1180, baseY: 20 },
              { name: "Cyber-Venice Fuel", x: 1450, z: 1450, baseY: 2.8 },
              { name: "East Highway Fuel", x: 1450, z: 0, baseY: 0 },
            ]
          : currentMap === "sky"
            ? SKY_FUEL_SEEDS
          : [
            { name: "Central Plaza Fuel", x: 0, z: 32, baseY: 0 },
            { name: "Station Fuel Depot", x: -470, z: 35, baseY: 0 },
            { name: "Skyport Refuel Pad", x: 540, z: -470, baseY: 0 },
            { name: "Arcade Fuel Stop", x: 550, z: 480, baseY: 0 },
            { name: "North Highway Fuel", x: 0, z: -456, baseY: 0 },
            { name: "East Avenue Fuel", x: 456, z: 0, baseY: 0 },
            { name: "Southwest Fuel", x: -300, z: 300, baseY: 0 },
            { name: "Southeast Fuel", x: 240, z: 240, baseY: 0 },
          ];
  runtime.fuelStations = fuelSeeds.map((fs, id) => {
    const base = currentMap === "mega" ? Math.max(fs.baseY, groundAt(fs.x, fs.z, 60)) : fs.baseY;
    const spot = findFree(fs.x, fs.z, 3.2, base);
    const y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : groundAt(spot.x, spot.z, base + 8);
    return { id, name: fs.name, x: spot.x, y, z: spot.z };
  });
  const isTutorial = state.battleMode === "tutorial";
  if (isTutorial) {
    const b = runtime.bus;
    b.sx = -110;
    b.sz = 0;
    b.ex = 110;
    b.ez = 0;
    b.dur = 10;
    b.yaw = Math.atan2(220, 0);
  } else if (isHeistMode) {
    const b = runtime.bus;
    b.sx = 0;
    b.sz = -148;
    b.ex = 0;
    b.ez = 148;
    b.dur = 10;
    b.yaw = 0;
  } else {
    const a = Math.random() * Math.PI * 2;
    const off = (Math.random() - 0.5) * (currentMap === "mega" ? 1600 : 500);
    const px = -Math.sin(a) * off;
    const pz = Math.cos(a) * off;
    const R = currentMap === "mega" ? mapHalf() + 10 : 760;
    const busSpd = currentMap === "mega" ? 135 : BUS_SPEED;
    const b = runtime.bus;
    b.sx = px - Math.cos(a) * R;
    b.sz = pz - Math.sin(a) * R;
    b.ex = px + Math.cos(a) * R;
    b.ez = pz + Math.sin(a) * R;
    b.dur = (R * 2) / busSpd;
    b.yaw = Math.atan2(b.ex - b.sx, b.ez - b.sz);
  }
  const b = runtime.bus;

  runtime.clock = 0;
  runtime.grace = 0;
  runtime.tracers = [];
  runtime.player.set(b.sx, 0, b.sz);
  runtime.altitude = BUS_ALT;
  runtime.chests = CHEST_SPOTS.map((c, i) => ({ id: i, x: c.x, z: c.z, y: c.y, rot: c.rot, opened: false }));
  if (isHeistMode) {
    const deckY0 = runtime.skyCarrier.y + runtime.skyCarrier.deckY;
    runtime.chests.push(
      { id: runtime.chests.length, x: -16, z: -32, y: deckY0, rot: 0, opened: false },
      { id: runtime.chests.length + 1, x: 16, z: 28, y: deckY0, rot: Math.PI, opened: false },
    );
    runtime.fuelStations.push({ id: runtime.fuelStations.length, name: "Dreadnought Deck Fuel", x: 0, y: deckY0, z: -30 });
  }
  runtime.chestVersion++;
  runtime.vehicles = vehiclesEnabled
    ? VEHICLE_SPOTS.map((v, i) => ({
        id: i,
        x: v.x,
        y: currentMap === "naval" ? groundAt(v.x, v.z, 25) : currentMap === "mega" ? groundAt(v.x, v.z, 60) : currentMap === "sky" ? Math.max(SKY_DECK_Y, groundAt(v.x, v.z, SKY_DECK_Y + 20)) : 0,
        z: v.z,
        yaw: v.yaw,
        speed: 0,
        hp: 220,
        maxHp: 220,
        destroyed: false,
        botDriver: null,
      }))
    : [];
  if (onlyVehiclesMode) {
    const targetCars = currentMap === "mega" ? 115 : 92;
    const carRMax = currentMap === "mega" ? 1750 : currentMap === "naval" ? 560 : 640;
    for (let k = runtime.vehicles.length; k < targetCars; k++) {
      let cx = 0;
      let cz = 0;
      if ((currentMap === "naval" || currentMap === "sky") && POIS.length > 0) {
        const hub = POIS[k % POIS.length]!;
        const ang = k * 2.3999632;
        cx = clampMap(hub.x + Math.cos(ang) * (12 + (k % 5) * 14));
        cz = clampMap(hub.z + Math.sin(ang) * (12 + (k % 5) * 14));
      } else {
        const ang = k * 2.3999632;
        const rad = 75 + Math.sqrt((k + 0.5) / targetCars) * (carRMax - 75);
        cx = clampMap(Math.cos(ang) * rad);
        cz = clampMap(Math.sin(ang) * rad);
      }
      const baseH = currentMap === "backrooms" ? ((k % 3 === 0) ? BACKROOMS_TOP_Y : 0) : currentMap === "mega" ? 45 : currentMap === "sky" ? SKY_DECK_Y + 18 : 25;
      const spot = findFree(cx, cz, 2.5, baseH);
      const gy = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : currentMap === "backrooms" ? groundAt(spot.x, spot.z, baseH + 3) : currentMap === "sky" ? groundAt(spot.x, spot.z, baseH + 4) : 0;
      if (currentMap === "mega" && isInMegaLava(spot.x, gy, spot.z)) continue;
      if (currentMap === "naval" && gy < 0.7) continue;
      if (currentMap === "sky" && gy < 6) continue;
      runtime.vehicles.push({
        id: runtime.vehicles.length,
        x: spot.x,
        y: gy,
        z: spot.z,
        yaw: (k * 1.37) % (Math.PI * 2),
        speed: 0,
        hp: 240,
        maxHp: 240,
        destroyed: false,
        botDriver: null,
      });
    }
  }
  runtime.driving = -1;
  runtime.ridingTrain = -1;
  runtime.aircraft = opVehiclesEnabled ? makeAircraft(currentMap, onlyVehiclesMode) : [];
  if (currentMap === "mega" || onlyVehiclesMode) {
    for (const ac of runtime.aircraft) {
      if (ac.kind === "jet" || onlyVehiclesMode) {
        const hint = currentMap === "backrooms" ? BACKROOMS_TOP_Y + 4 : 60;
        const gy = groundAt(ac.x, ac.z, hint) + (ac.kind === "jet" ? 0.6 : 1);
        if (ac.home.y < gy) {
          ac.y = gy;
          ac.home.y = gy;
        }
      }
    }
  }
  runtime.piloting = -1;
  runtime.riding = -1;
  runtime.sub = -1;
  runtime.vessel = -1;
  runtime.mooredShip = -1;
  runtime.hydrofoil = -1;
  runtime.tank = -1;
  runtime.mech = -1;
  runtime.ironManMounted = false;
  runtime.ironManIdx = -1;
  runtime.ironMen = opVehiclesEnabled ? makeIronManSuits(currentMap, onlyVehiclesMode) : [];
  for (const im of runtime.ironMen) {
    const imBase = currentMap === "naval" ? groundAt(im.x, im.z, 25) : im.y;
    const imSpot = findFree(im.x, im.z, 2.2, imBase);
    im.x = imSpot.x;
    im.z = imSpot.z;
    const groundY = currentMap === "naval" ? groundAt(imSpot.x, imSpot.z, 25) : groundAt(imSpot.x, imSpot.z, imBase + 2);
    im.y = currentMap === "sky" ? Math.max(SKY_DECK_Y, groundY) : groundY;
  }
  runtime.ironMan = runtime.ironMen[0] ?? makeIronManSuits(currentMap, onlyVehiclesMode)[0]!;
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
      : currentMap === "backrooms"
        ? [
            [0, 20], [0, -20], [-24, 0], [24, 0], [144, 144], [-144, 144],
            [144, -144], [-144, -144], [336, 144], [-336, 144], [336, -144], [-336, -144],
            [528, -336], [590, -456], [-456, 0], [0, -456], [0, 420], [456, 0],
            [-480, -480], [480, 480], [-480, 480], [-240, -240], [240, -240], [-240, 240],
            [336, 528], [-336, -528], [528, 144], [-528, -144],
          ]
        : currentMap === "mega"
          ? [
              [-140, 0], [140, 0], [0, -140], [0, 140], [0, -480], [0, 480],
              [-1450, -1450], [-1680, -1450], [-1220, -1450], [-1780, -1150],
              [1320, -1240], [1640, -1640], [1080, -1720], [1820, -1220],
              [-1450, 1180], [-1350, 1740], [-1860, 1520], [-1060, 1560],
              [1450, 1450], [1200, 1180], [1720, 1180], [1200, 1740],
              [-950, 0], [950, 0], [0, -950], [0, 950], [-1450, 0], [1450, 0],
            ]
          : currentMap === "sky"
            ? SKY_DYNAMITE_SEEDS
          : [
            [0, 18], [0, -18], [-32, 0], [32, 0], [-470, 25], [-470, -25],
            [600, -480], [545, -430], [645, -430], [600, 510], [-300, -300],
            [260, -200], [-220, 320], [220, 260], [-600, -560], [-600, 560],
            [0, -600], [0, 620], [144, 144], [-144, 144], [144, -144], [-144, -144],
            [384, -96], [-384, 96], [288, 384], [-288, -384], [490, -500], [-432, 60],
          ];
  runtime.dynamites = dynSeeds.map(([dx, dz], id) => {
    const layerY =
      currentMap === "backrooms"
        ? id % 3 === 0
          ? BACKROOMS_TOP_Y
          : ((id * 2) % 6) * BACKROOMS_LAYER_H
        : currentMap === "sky"
          ? SKY_DECK_Y
          : 0;
    const base = currentMap === "naval" ? groundAt(dx, dz, 25) : currentMap === "mega" ? groundAt(dx, dz, 60) : layerY;
    const spot = findFree(dx, dz, 0.8, base);
    const y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : groundAt(spot.x, spot.z, base + 4);
    return { id, x: spot.x, y, z: spot.z, rot: (id * 1.1) % (Math.PI * 2), exploded: false };
  });
  runtime.dynamiteBlasts = [];
  runtime.dynamiteVersion++;
  runtime.missileCd = 0;
  runtime.transit = vehiclesEnabled && currentMap !== "naval" ? makeTransit(currentMap) : [];
  runtime.tanks = opVehiclesEnabled ? makeTanks(currentMap, onlyVehiclesMode) : [];
  for (const tk of runtime.tanks) {
    if (onlyVehiclesMode && (currentMap === "naval" || currentMap === "sky") && tk.id >= 3 && POIS.length > 0) {
      const hub = POIS[tk.id % POIS.length]!;
      tk.x = clampMap(hub.x + Math.cos(tk.id) * 18);
      tk.z = clampMap(hub.z + Math.sin(tk.id) * 18);
    }
    const baseH = currentMap === "naval" ? groundAt(tk.x, tk.z, 25) : currentMap === "mega" ? groundAt(tk.x, tk.z, 60) : currentMap === "sky" ? SKY_DECK_Y + 18 : 0;
    const spot = findFree(tk.x, tk.z, 3.2, baseH);
    tk.x = spot.x;
    tk.z = spot.z;
    tk.y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : currentMap === "sky" ? Math.max(SKY_DECK_Y, groundAt(spot.x, spot.z, 60)) : 0;
  }
  runtime.mechs = opVehiclesEnabled ? makeBusterMechs(currentMap, onlyVehiclesMode) : [];
  for (const bm of runtime.mechs) {
    if (onlyVehiclesMode && currentMap === "sky" && POIS.length > 0) {
      const hub = POIS[bm.id % POIS.length]!;
      bm.x = clampMap(hub.x + Math.cos(bm.id * 1.4) * 20);
      bm.z = clampMap(hub.z + Math.sin(bm.id * 1.4) * 20);
    }
    const baseH = currentMap === "naval" ? groundAt(bm.x, bm.z, 25) : currentMap === "backrooms" ? BACKROOMS_TOP_Y : currentMap === "mega" ? groundAt(bm.x, bm.z, 60) : currentMap === "sky" ? SKY_DECK_Y + 18 : 0;
    const spot = findFree(bm.x, bm.z, 2.8, baseH);
    bm.x = spot.x;
    bm.z = spot.z;
    bm.y = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "backrooms" ? groundAt(spot.x, spot.z, BACKROOMS_TOP_Y + 2) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : currentMap === "sky" ? Math.max(SKY_DECK_Y, groundAt(spot.x, spot.z, 60)) : 0;
  }
  let deckTankStartIdx = -1;
  let deckTankCount = 0;
  let deckMechStartIdx = -1;
  let deckMechCount = 0;
  if (isHeistMode) {
    const deckY0 = runtime.skyCarrier.y + runtime.skyCarrier.deckY;
    if (isHeistMain) {
      deckTankStartIdx = runtime.tanks.length;
      deckTankCount = 2;
      runtime.tanks.push(
        {
          id: runtime.tanks.length,
          name: "Dreadnought Patrol Tank 1",
          x: -16,
          y: deckY0,
          z: -74,
          yaw: 0,
          turretYaw: 0,
          speed: 0,
          hp: 950,
          maxHp: 950,
          destroyed: false,
          fireCd: 0,
          driverBotId: null,
        },
        {
          id: runtime.tanks.length + 1,
          name: "Dreadnought Patrol Tank 2",
          x: 16,
          y: deckY0,
          z: -74,
          yaw: 0,
          turretYaw: 0,
          speed: 0,
          hp: 950,
          maxHp: 950,
          destroyed: false,
          fireCd: 0,
          driverBotId: null,
        },
      );
      deckMechStartIdx = runtime.mechs.length;
      deckMechCount = 2;
      runtime.mechs.push(
        {
          id: runtime.mechs.length,
          name: "Citadel Buster Mk-1",
          x: -20,
          y: deckY0,
          z: 30,
          yaw: Math.PI,
          speed: 0,
          hp: 1100,
          maxHp: 1100,
          destroyed: false,
          fireCd: 0,
          rocketCd: 1.5,
          stompCd: 0,
          pilotBotId: null,
        },
        {
          id: runtime.mechs.length + 1,
          name: "Citadel Buster Mk-2",
          x: 20,
          y: deckY0,
          z: 30,
          yaw: Math.PI,
          speed: 0,
          hp: 1100,
          maxHp: 1100,
          destroyed: false,
          fireCd: 0,
          rocketCd: 1.5,
          stompCd: 0,
          pilotBotId: null,
        },
      );
    } else if (isHeistTut) {
      deckMechStartIdx = runtime.mechs.length;
      deckMechCount = 1;
      runtime.mechs.push({
        id: runtime.mechs.length,
        name: "Training Buster Mech",
        x: 14,
        y: deckY0,
        z: -24,
        yaw: Math.PI,
        speed: 0,
        hp: 420,
        maxHp: 420,
        destroyed: false,
        fireCd: 1,
        rocketCd: 4,
        stompCd: 0,
        pilotBotId: null,
      });
    }
  }
  resetNavalFleet(currentMap, vehicleMode);
  for (const hf of navalFleet.hydrofoils) {
    if (currentMap !== "naval") {
      if (onlyVehiclesMode && currentMap === "sky" && hf.id >= 6 && POIS.length > 0) {
        const hub = POIS[hf.id % POIS.length]!;
        hf.homeX = clampMap(hub.x + Math.cos(hf.id) * 22);
        hf.homeZ = clampMap(hub.z + Math.sin(hf.id) * 22);
      }
      const hfBase = currentMap === "backrooms" ? BACKROOMS_TOP_Y : currentMap === "mega" ? 40 : currentMap === "sky" ? SKY_DECK_Y + 18 : 0;
      const spot = findFree(hf.homeX, hf.homeZ, 3, hfBase);
      hf.homeX = spot.x;
      hf.homeZ = spot.z;
      hf.x = spot.x;
      hf.z = spot.z;
      hf.y = (currentMap === "sky" ? Math.max(SKY_DECK_Y, groundAt(hf.x, hf.z, 60)) : groundAt(hf.x, hf.z, hfBase + 4)) + 0.85;
    } else {
      hf.y = groundAt(hf.x, hf.z, 25) + 0.85;
    }
  }
  runtime.bombs = [];
  runtime.blasts = [];

  if (currentMap === "backrooms") updateBackroomsFlow(0, 0);

  const diff = useGameStore.getState().difficulty;
  const tune = DIFFICULTY_TUNING[diff];
  const isTeamBattle = state.battleMode === "team";
  const isBossRush = state.battleMode === "rush";
  const isTutorialBotMode = state.battleMode === "tutorial";
  const isJuggernautMode = state.battleMode === "juggernaut";
  const isGunGameMode = state.battleMode === "gungame";
  const totalBots = getEffectiveBotCount(currentMap, state.battleMode, state.customBotCount);
  const bossCount = isTutorialBotMode || isGunGameMode ? 0 : isJuggernautMode ? Math.min(4, Math.max(0, totalBots)) : isHeistTut ? 1 : isHeistMain ? 4 : isBossRush ? 2 : Math.min(getBossCount(currentMap), Math.max(0, totalBots - (isTeamBattle ? 4 : 0)));
  const halfSpread = mapHalf() * 0.88;
  const busDx = b.ex - b.sx;
  const busDz = b.ez - b.sz;
  const busLen2 = Math.max(1, busDx * busDx + busDz * busDz);
  const initTeamCounts: Record<TeamColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  const assignedLeaders = new Set<TeamColor>();

  if (isJuggernautMode) {
    const crHint = currentMap === "sky" ? SKY_DECK_Y + 4 : currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : 24;
    const crSpot = findFree(0, 0, 1.5, crHint);
    const crY = Math.max(currentMap === "sky" ? SKY_DECK_Y : 0, groundAt(crSpot.x, crSpot.z, crHint + 6));
    runtime.omegaCrown.x = crSpot.x;
    runtime.omegaCrown.y = crY;
    runtime.omegaCrown.z = crSpot.z;
    useGameStore.setState({
      crownState: {
        holderKind: "none",
        holderName: "Unclaimed",
        holderId: -1,
        x: crSpot.x,
        y: crY,
        z: crSpot.z,
        playerScore: 0,
        botTopScore: 0,
        targetScore: CROWN_TARGET_SCORE,
      },
      crownHolderPower: false,
    });
  }

  runtime.bots = Array.from({ length: totalBots }, (_, i) => {
    const isBoss = i >= totalBots - bossCount;
    const teamIdx = i % 4;
    const team: TeamColor | null = isTeamBattle ? TEAMS[teamIdx]! : null;
    if (team) initTeamCounts[team]++;
    const isLeader = isHeistMode
      ? (!isBoss && i >= totalBots - bossCount - 2)
      : (isTeamBattle && !isBoss && !!team && team !== state.playerTeam && !assignedLeaders.has(team));
    if (isLeader && team) assignedLeaders.add(team);
    let tx: number;
    let tz: number;
    if (isHeistMode) {
      if (isBoss) {
        const bIdx = i - (totalBots - bossCount);
        const bxList = [-18, 18, -10, 10];
        const bzList = [56, 56, 76, 76];
        tx = bxList[bIdx % 4]!;
        tz = bzList[bIdx % 4]!;
      } else if (isLeader) {
        tx = i % 2 === 0 ? -18 : 18;
        tz = -4;
      } else {
        tx = ((i % 4) - 1.5) * 16;
        tz = -88 + Math.floor(i / 4) * 34;
      }
    } else if (isGunGameMode) {
      const ang = i * 2.3999632;
      const rad = 28 + Math.sqrt((i + 0.5) / Math.max(1, totalBots)) * Math.min(260, halfSpread * 0.6);
      tx = Math.cos(ang) * rad;
      tz = Math.sin(ang) * rad;
    } else if (isJuggernautMode) {
      const ang = (i / Math.max(1, totalBots)) * Math.PI * 2 + (i % 3) * 0.25;
      const rad = i < 16 || isBoss ? 14 + (i % 6) * 6 : 60 + ((i - 16) / Math.max(1, totalBots - 16)) * Math.min(160, halfSpread * 0.45);
      tx = runtime.omegaCrown.x + Math.cos(ang) * rad;
      tz = runtime.omegaCrown.z + Math.sin(ang) * rad;
    } else if (isTutorialBotMode) {
      const ang = (i / Math.max(1, totalBots)) * Math.PI * 2;
      const rad = 38 + (i % 3) * 20;
      tx = Math.cos(ang) * rad;
      tz = Math.sin(ang) * rad;
    } else if (isBoss) {
      const poiIdx = currentMap === "mega" ? ([0, 3, 6, 9, 12][i - (totalBots - bossCount)] ?? 0) : ((i - (totalBots - bossCount)) * 3) % POIS.length;
      const hub = POIS[poiIdx] ?? POIS[0]!;
      tx = hub.x + (Math.random() - 0.5) * 90;
      tz = hub.z + (Math.random() - 0.5) * 90;
    } else if (isTeamBattle) {
      // Spread teams across balanced cardinal team sectors + sunflower variation
      const baseAng = teamIdx * (Math.PI / 2) + (Math.random() - 0.5) * 1.15;
      const frac = ((Math.floor(i / 4) + 0.5) / Math.max(1, Math.ceil(totalBots / 4)));
      const rad = (0.18 + Math.sqrt(frac) * 0.8) * halfSpread;
      tx = Math.cos(baseAng) * rad;
      tz = Math.sin(baseAng) * rad;
    } else if (i % 3 === 0 && POIS.length > 0) {
      const hub = POIS[i % POIS.length]!;
      tx = hub.x + (Math.random() - 0.5) * (currentMap === "mega" ? 180 : 120);
      tz = hub.z + (Math.random() - 0.5) * (currentMap === "mega" ? 180 : 120);
    } else {
      // Golden-angle sunflower distribution spreads all bots evenly across the whole arena
      const frac = (i + 0.5) / Math.max(1, totalBots);
      const rad = Math.sqrt(frac) * halfSpread;
      const ang = i * 2.3999632 + Math.random() * 0.35;
      tx = Math.cos(ang) * rad;
      tz = Math.sin(ang) * rad;
    }
    if (!isHeistMode && currentMap === "mega" && Math.hypot(tx, tz) < 385) {
      const outAng = i * 2.3999632;
      tx = Math.cos(outAng) * 430;
      tz = Math.sin(outAng) * 430;
    }
    let cx = clampMap(tx);
    let cz = clampMap(tz);
    if (!isHeistMode && currentMap === "sky" && groundAt(cx, cz, 60) < 6 && POIS.length > 0) {
      const hub = POIS[i % POIS.length]!;
      const ang = i * 2.3999632;
      cx = clampMap(hub.x + Math.cos(ang) * (10 + (i % 4) * 12));
      cz = clampMap(hub.z + Math.sin(ang) * (10 + (i % 4) * 12));
    }
    const brLayer = i % 3 === 0 ? BACKROOMS_TOP_Y : (i % 6) * BACKROOMS_LAYER_H;
    const floorHint = currentMap === "naval" ? groundAt(cx, cz, 40) : currentMap === "backrooms" ? brLayer : currentMap === "mega" ? 18 : currentMap === "sky" ? (i % 4 === 0 ? SKY_HANGAR_Y + 2 : SKY_DECK_Y + 2) : 0;
    const spot = isHeistMode ? { x: cx, z: cz } : findFree(cx, cz, 0.8, floorHint);
    const dropY = isHeistMode
      ? (runtime.skyCarrier.y + runtime.skyCarrier.deckY)
      : currentMap === "naval"
      ? groundAt(spot.x, spot.z, 40)
      : currentMap === "backrooms"
        ? groundAt(spot.x, spot.z, floorHint + 1.5)
        : currentMap === "mega"
          ? groundAt(spot.x, spot.z, 45)
          : currentMap === "sky"
            ? Math.max(SKY_DECK_Y, groundAt(spot.x, spot.z, floorHint + 4))
            : 0;
    const projT = THREE.MathUtils.clamp(((spot.x - b.sx) * busDx + (spot.z - b.sz) * busDz) / busLen2, 0.04, 0.9);
    const jumpT = isTutorialBotMode ? 0.12 : THREE.MathUtils.clamp(projT + (Math.random() - 0.5) * 0.16, 0.03, 0.92);
    const jumpAt = isTutorialBotMode ? 0.4 + i * 0.15 : isJuggernautMode ? 0.05 + (i % 8) * 0.15 : jumpT * b.dur;
    const rawName = `${B[Math.floor(Math.random() * B.length)]}${A[i % A.length]}${Math.floor(Math.random() * 99)}`;
    const maxHealth = isTutorialBotMode ? 120 : Math.round((isBoss ? BOT_BOSS_MAX_HEALTH : isLeader ? 650 : BOT_MAX_HEALTH) * tune.hpMul);
    const maxShield = isTutorialBotMode ? 0 : Math.round((isBoss ? BOT_BOSS_MAX_SHIELD : isLeader ? 300 : BOT_MAX_SHIELD) * tune.hpMul);
    return {
      id: i,
      name: isTutorialBotMode
        ? `[TRAINER] Target-${i + 1}`
        : isHeistMode && isBoss
          ? `[VAULT GUARD] ${rawName}`
          : isHeistMode && isLeader
            ? `[DREADNOUGHT CMDR] ${rawName}`
            : isHeistMode
              ? `[DREADNOUGHT] ${rawName}`
              : isBoss
                ? `[BOSS] ${rawName}`
                : isLeader
                  ? `[${(team ?? "red").toUpperCase()} LEADER] ${rawName}`
                  : team
                    ? `[${team.toUpperCase()}] ${rawName}`
                    : rawName,
      isBoss,
      isLeader,
      team,
      pos: isHeistMode
        ? new THREE.Vector3(spot.x, dropY, spot.z)
        : isJuggernautMode && (i < 12 || isBoss)
          ? new THREE.Vector3(spot.x, dropY + 28 + (i % 5) * 6, spot.z)
          : new THREE.Vector3(b.sx, BUS_ALT - 2, b.sz),
      yaw: Math.random() * Math.PI * 2,
      health: maxHealth,
      maxHealth,
      shield: maxShield,
      maxShield,
      alive: true,
      dying: 0,
      fireCd: 1 + Math.random() * 2,
      burst: 0,
      repath: 0,
      scan: Math.random(),
      dest: isJuggernautMode ? new THREE.Vector3(runtime.omegaCrown.x, dropY, runtime.omegaCrown.z) : new THREE.Vector3(spot.x, dropY, spot.z),
      moving: false,
      aware: false,
      target: -1,
      inBus: isHeistMode ? false : (isJuggernautMode && (i < 12 || isBoss) ? false : true),
      jumpAt,
      dropX: spot.x,
      dropY,
      dropZ: spot.z,
      landed: isHeistMode,
      landAt: isHeistMode ? 0 : jumpAt + 6,
      vehicle: null,
      vehicleTime: 0,
      healCooldown: Math.random() * 3,
      medkits: isBoss ? 3 : isLeader ? 2 : 1,
      shieldPotions: isBoss || isLeader ? 3 : 2,
      revivesLeft: isTeamBattle && team === state.playerTeam ? 1 : 0,
      lastHurtAt: -99,
      tpRequestCd: 0,
      leaderCredits: isLeader ? (isHeistMode ? 350 : 150) : 0,
      leaderShopCd: isLeader ? (isHeistMode ? 2 + Math.random() * 2 : 6 + Math.random() * 4) : 99,
      leaderDynamiteCd: isLeader ? 3 : 99,
      leaderTpCd: isLeader ? 12 + Math.random() * 5 : 99,
      leaderRecallCd: isLeader ? 18 + Math.random() * 6 : 99,
      leaderOverdriveUntil: -1,
      leaderPowerMul: isLeader ? 1.15 : 1,
      omegaWeapon: isBoss || isLeader ? OMEGA_WEAPON_KINDS[i % OMEGA_WEAPON_KINDS.length] : undefined,
      kills: 0,
    };
  });

  if (isHeistMode) {
    let assignIdx = 0;
    for (let k = 0; k < deckTankCount; k++) {
      const tk = runtime.tanks[deckTankStartIdx + k];
      const bot = runtime.bots[assignIdx];
      if (tk && bot && !bot.isBoss && !bot.isLeader) {
        tk.driverBotId = bot.id;
        bot.vehicle = { kind: "tank", id: tk.id };
        bot.vehicleTime = 9999;
        bot.pos.set(tk.x, tk.y, tk.z);
        bot.dest.set(tk.x, tk.y, tk.z + 25);
        assignIdx++;
      }
    }
    for (let k = 0; k < deckMechCount; k++) {
      const bm = runtime.mechs[deckMechStartIdx + k];
      const bot = runtime.bots[assignIdx];
      if (bm && bot && !bot.isBoss && !bot.isLeader) {
        bm.pilotBotId = bot.id;
        bot.vehicle = { kind: "mech", id: bm.id };
        bot.vehicleTime = 9999;
        bot.pos.set(bm.x, bm.y, bm.z);
        bot.dest.set(bm.x, bm.y, bm.z - 20);
        assignIdx++;
      }
    }
  }

  const ALLY_NAMES = [
    "Valkyrie", "Nomad", "Echo", "Vanguard", "Specter",
    "Nova", "Falcon", "Phoenix", "Apex", "Raven",
    "Strike-1", "Strike-2", "Titan", "Ghost", "Orion",
  ];
  const allyCount = isTeamBattle
    ? 0
    : state.squadSize === 4
      ? (isHeistMain ? 15 : isHeistTut ? 5 : 3)
      : Math.max(0, state.squadSize - 1);
  runtime.allies = Array.from({ length: allyCount }, (_, i) => {
    if (isHeistMode) {
      const deckY0 = runtime.skyCarrier.y + runtime.skyCarrier.deckY;
      const laneX = ((i % 5) - 2) * 8.5 + (Math.random() - 0.5) * 2.5;
      const rowZ = -94 + Math.floor(i / 5) * 9 + (Math.random() - 0.5) * 2.5;
      const cosC = Math.cos(runtime.skyCarrier.yaw);
      const sinC = Math.sin(runtime.skyCarrier.yaw);
      const ax = runtime.skyCarrier.x + laneX * cosC + rowZ * sinC;
      const az = runtime.skyCarrier.z - laneX * sinC + rowZ * cosC;
      return {
        id: i,
        name: ALLY_NAMES[i] ?? `Strike-${i + 1}`,
        pos: new THREE.Vector3(ax, deckY0 + 26 + (i % 5) * 3.5, az),
        yaw: Math.random() * Math.PI * 2,
        health: 320,
        maxHealth: 320,
        shield: 150,
        maxShield: 150,
        alive: true,
        dying: 0,
        fireCd: 0.25,
        burst: 0,
        repath: 0,
        scan: 0,
        dest: new THREE.Vector3(ax, deckY0, az),
        moving: false,
        targetBotId: -1,
        revivesLeft: 2,
        medkits: 3,
        healCooldown: 0,
        lastHurtAt: -99,
        tpRequestCd: 0,
        inBus: false,
        landed: false,
        jumpAt: 0,
        dropX: ax,
        dropZ: az,
        vehicle: null,
        vehicleTime: 0,
        kills: 0,
      };
    }
    // Stagger random Battle Bus deboard times so each squadmate jumps visibly at different times
    const slotFrac = (i + 0.25 + Math.random() * 0.5) / Math.max(1, allyCount);
    const jumpT = THREE.MathUtils.clamp(0.08 + slotFrac * 0.68, 0.06, 0.85);
    const jumpAt = jumpT * b.dur;
    busPos(jumpT, TMP);
    const spreadAng = (i / Math.max(1, allyCount)) * Math.PI * 2 + 0.4 + Math.random() * 0.5;
    const spreadDist = (currentMap === "mega" ? 280 : 150) + Math.random() * (currentMap === "mega" ? 240 : 140);
    let ax = clampMap(TMP.x + Math.cos(spreadAng) * spreadDist);
    let az = clampMap(TMP.z + Math.sin(spreadAng) * spreadDist);
    if (currentMap === "mega" && Math.hypot(ax, az) < 385) {
      ax = clampMap(Math.cos(spreadAng) * 430);
      az = clampMap(Math.sin(spreadAng) * 430);
    }
    if (currentMap === "sky" && groundAt(ax, az, 60) < 6 && POIS.length > 0) {
      const hub = POIS[i % POIS.length]!;
      ax = clampMap(hub.x + Math.cos(spreadAng) * 18);
      az = clampMap(hub.z + Math.sin(spreadAng) * 18);
    }
    const freeDrop = findFree(ax, az, 0.8, currentMap === "sky" ? SKY_DECK_Y + 4 : 35);
    return {
      id: i,
      name: ALLY_NAMES[i] ?? `Ally ${i + 1}`,
      pos: new THREE.Vector3(b.sx, BUS_ALT - 2, b.sz),
      yaw: Math.random() * Math.PI * 2,
      health: 220,
      maxHealth: 220,
      shield: 100,
      maxShield: 100,
      alive: true,
      dying: 0,
      fireCd: 0.5,
      burst: 0,
      repath: 0,
      scan: 0,
      dest: new THREE.Vector3(freeDrop.x, 0, freeDrop.z),
      moving: false,
      targetBotId: -1,
      revivesLeft: 1,
      medkits: 2,
      healCooldown: 0,
      lastHurtAt: -99,
      tpRequestCd: 0,
      inBus: true,
      landed: false,
      jumpAt,
      dropX: freeDrop.x,
      dropZ: freeDrop.z,
      vehicle: null,
      vehicleTime: 0,
      kills: 0,
    };
  });

  if (onlyVehiclesMode) {
    type RideHandle =
      | { kind: "tank"; id: number }
      | { kind: "aircraft"; id: number }
      | { kind: "hydrofoil"; id: number }
      | { kind: "ironman"; id: number }
      | { kind: "car"; id: number }
      | { kind: "submarine"; id: number }
      | { kind: "ship"; id: number };
    const pool: RideHandle[] = [];
    for (const tk of runtime.tanks) if (tk.id > 0 && !tk.destroyed) pool.push({ kind: "tank", id: tk.id });
    for (const ac of runtime.aircraft) if (ac.id > 0 && !ac.destroyed) pool.push({ kind: "aircraft", id: ac.id });
    for (const hf of navalFleet.hydrofoils) if (hf.id > 0 && !hf.destroyed) pool.push({ kind: "hydrofoil", id: hf.id });
    for (const im of runtime.ironMen) if (!im.soloOnly && !im.mounted) pool.push({ kind: "ironman", id: im.id });
    for (const car of runtime.vehicles) if (car.id > 0 && !car.destroyed) pool.push({ kind: "car", id: car.id });
    if (currentMap === "naval") {
      for (const sb of navalFleet.submarines) pool.push({ kind: "submarine", id: sb.id });
      for (const vs of navalFleet.vessels) pool.push({ kind: "ship", id: vs.id });
    }
    // Shuffle deterministically so every bot receives a random mix of vehicle types
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i]!; pool[i] = pool[j]!; pool[j] = tmp;
    }
    for (const ally of runtime.allies) {
      const h = pool.pop();
      const myTag = allyDriverTag(ally.id);
      ally.inBus = false;
      ally.landed = true;
      ally.vehicleTime = 9999;
      if (h) {
        if (h.kind === "tank") {
          const tk = runtime.tanks[h.id]!; tk.driverBotId = myTag; ally.vehicle = { kind: "tank", id: h.id }; ally.pos.set(tk.x, tk.y, tk.z);
        } else if (h.kind === "aircraft") {
          const ac = runtime.aircraft[h.id]!; ac.pilotBotId = myTag; ac.y = Math.max(ac.y, ac.kind === "jet" ? 36 : 22); ac.speed = ac.kind === "jet" ? 42 : 0; ally.vehicle = { kind: "aircraft", id: h.id }; ally.pos.set(ac.x, ac.y, ac.z);
        } else if (h.kind === "hydrofoil") {
          const hf = navalFleet.hydrofoils[h.id]!; hf.pilotBotId = myTag; hf.speed = 28; ally.vehicle = { kind: "hydrofoil", id: h.id }; ally.pos.set(hf.x, hf.y, hf.z);
        } else if (h.kind === "ironman") {
          const im = runtime.ironMen[h.id]!; im.pilotBotId = myTag; im.y = Math.max(im.y, 16); im.speed = 24; ally.vehicle = { kind: "ironman", id: h.id }; ally.pos.set(im.x, im.y, im.z);
        } else if (h.kind === "car") {
          const car = runtime.vehicles[h.id]!; car.botDriver = myTag; ally.vehicle = { kind: "car", id: h.id }; ally.pos.set(car.x, car.y, car.z);
        }
      } else {
        const car = spawnOrRecycleCar(ally.dropX, groundAt(ally.dropX, ally.dropZ, 40), ally.dropZ, ally.yaw, false);
        car.botDriver = myTag;
        ally.vehicle = { kind: "car", id: car.id };
        ally.pos.set(car.x, car.y, car.z);
      }
    }
    let botCursor = 0;
    for (const h of pool) {
      if (botCursor >= runtime.bots.length) break;
      const bot = runtime.bots[botCursor++]!;
      bot.inBus = false;
      bot.landed = true;
      bot.vehicleTime = 9999;
      bot.vehicle = { kind: h.kind, id: h.id };
      if (h.kind === "tank") {
        const tk = runtime.tanks[h.id]!; tk.driverBotId = bot.id; bot.pos.set(tk.x, tk.y, tk.z);
      } else if (h.kind === "aircraft") {
        const ac = runtime.aircraft[h.id]!; ac.pilotBotId = bot.id; ac.y = Math.max(ac.y, ac.kind === "jet" ? 36 : 22); ac.speed = ac.kind === "jet" ? 42 : 0; bot.pos.set(ac.x, ac.y, ac.z);
      } else if (h.kind === "hydrofoil") {
        const hf = navalFleet.hydrofoils[h.id]!; hf.pilotBotId = bot.id; hf.speed = 28; bot.pos.set(hf.x, hf.y, hf.z);
      } else if (h.kind === "ironman") {
        const im = runtime.ironMen[h.id]!; im.pilotBotId = bot.id; im.y = Math.max(im.y, 16); im.speed = 24; bot.pos.set(im.x, im.y, im.z);
      } else if (h.kind === "submarine") {
        const sb = navalFleet.submarines[h.id]!; sb.pilotBotId = bot.id; bot.pos.set(sb.x, sb.y, sb.z);
      } else if (h.kind === "ship") {
        const vs = navalFleet.vessels[h.id]!; vs.pilotBotId = bot.id; bot.pos.set(vs.x, vs.y + vs.deckY, vs.z);
      } else {
        const car = runtime.vehicles[h.id]!; car.botDriver = bot.id; bot.pos.set(car.x, car.y, car.z);
      }
    }
    for (let i = botCursor; i < runtime.bots.length; i++) {
      const bot = runtime.bots[i]!;
      summonRandomVehicleForBot(bot, bot.dropX, bot.dropY, bot.dropZ, false);
    }
  }

  if (isJuggernautMode) {
    const crHint = currentMap === "sky" ? SKY_DECK_Y + 4 : currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : 24;
    const crSpot = findFree(0, 0, 1.5, crHint);
    const crY = Math.max(currentMap === "sky" ? SKY_DECK_Y : 0, groundAt(crSpot.x, crSpot.z, crHint + 6));
    runtime.omegaCrown.x = crSpot.x;
    runtime.omegaCrown.y = crY;
    runtime.omegaCrown.z = crSpot.z;
    useGameStore.setState({
      crownState: {
        holderKind: "none",
        holderName: "Unclaimed",
        holderId: -1,
        x: crSpot.x,
        y: crY,
        z: crSpot.z,
        playerScore: 0,
        botTopScore: 0,
        targetScore: CROWN_TARGET_SCORE,
      },
      crownHolderPower: false,
    });
  }

  if (isTutorialBotMode) {
    const chSpot = findFree(8, 12, 0.9, currentMap === "sky" ? SKY_DECK_Y + 4 : 20);
    const chY = Math.max(0, groundAt(chSpot.x, chSpot.z, currentMap === "sky" ? SKY_DECK_Y + 4 : 20));
    runtime.chests.unshift({ id: 9901, x: chSpot.x, y: chY, z: chSpot.z, rot: 0, opened: false });
    runtime.chestVersion++;

    const sdSpot = findFree(-10, 12, 1.2, currentMap === "sky" ? SKY_DECK_Y + 4 : 20);
    const sdY = Math.max(0, groundAt(sdSpot.x, sdSpot.z, currentMap === "sky" ? SKY_DECK_Y + 4 : 20));
    runtime.supplyDrops.push({ id: 1, x: sdSpot.x, y: sdY, landY: sdY, z: sdSpot.z, landed: true, opened: false, reward: "swarm" });
    runtime.supplyDropVersion++;

    if (vehiclesEnabled && runtime.vehicles.length > 0 && !runtime.vehicles.some((v) => Math.hypot(v.x, v.z) < 28)) {
      const carSpot = findFree(14, -10, 2.2, currentMap === "sky" ? SKY_DECK_Y + 4 : 20);
      const v0 = runtime.vehicles[0]!;
      v0.x = carSpot.x;
      v0.z = carSpot.z;
      v0.y = Math.max(0, groundAt(carSpot.x, carSpot.z, 25));
    }
  }

  registerSpectateCheckHook(() => {
    if (runtime.allies.some((a) => a.alive)) return true;
    const st = useGameStore.getState();
    return st.battleMode === "team" && runtime.bots.some((b) => b.alive && b.team === st.playerTeam);
  });
  registerSquadReviveHook(() => {
    for (const ally of runtime.allies) {
      if (!ally.alive || ally.revivesLeft <= 0) continue;
      if (Math.hypot(ally.pos.x - runtime.player.x, ally.pos.z - runtime.player.z) <= 45) {
        ally.revivesLeft--;
        return ally.name;
      }
    }
    const st = useGameStore.getState();
    if (st.battleMode === "team") {
      for (const bot of runtime.bots) {
        if (!bot.alive || bot.team !== st.playerTeam || (bot.revivesLeft ?? 0) <= 0) continue;
        if (Math.hypot(bot.pos.x - runtime.player.x, bot.pos.z - runtime.player.z) <= 45) {
          bot.revivesLeft = (bot.revivesLeft ?? 1) - 1;
          return bot.name;
        }
      }
    }
    return null;
  });

  if (isTeamBattle) {
    const capNames = ["ALPHA", "BRAVO", "CHARLIE", "DELTA"];
    const capDist = currentMap === "mega" ? 390 : currentMap === "backrooms" ? 115 : currentMap === "naval" ? 245 : currentMap === "sky" ? 360 : 195;
    const capR = currentMap === "mega" ? 32 : 22;
    const capHint = currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : currentMap === "naval" ? 24 : currentMap === "sky" ? SKY_HANGAR_Y + 4 : 38;
    runtime.captureZones = capNames.map((name, idx) => {
      const ang = idx * (Math.PI / 2) + (currentMap === "sky" ? 0 : 0.45);
      const sx = clampMap(Math.cos(ang) * capDist);
      const sz = clampMap(Math.sin(ang) * capDist);
      const free = findFree(sx, sz, 2.2, capHint);
      const gy = Math.max(currentMap === "sky" ? SKY_DECK_Y : 0, groundAt(free.x, free.z, capHint + 4));
      return {
        id: idx,
        name,
        x: free.x,
        y: gy,
        z: free.z,
        radius: capR,
        owner: null,
        capturingTeam: null,
        progress: 0,
      };
    });
  }

  useGameStore.setState({
    allyStatus: runtime.allies.map((a) => ({
      id: a.id,
      name: a.name,
      health: a.health,
      maxHealth: a.maxHealth,
      alive: a.alive,
      revivesLeft: a.revivesLeft,
    })),
    teamCounts: initTeamCounts,
    teamScores: { red: 0, blue: 0, green: 0, yellow: 0 },
    captureZones: runtime.captureZones.map((cz) => ({
      id: cz.id,
      name: cz.name,
      x: cz.x,
      z: cz.z,
      owner: cz.owner,
      capturingTeam: cz.capturingTeam,
      progress: cz.progress,
    })),
    supplyDropsActive: 0,
  });
}

let nextSupplyDropId = 1;

export function spawnSupplyDrop(zoneX: number, zoneZ: number, zoneRadius: number): SupplyDrop {
  const ang = Math.random() * Math.PI * 2;
  const dist = Math.random() * Math.max(12, zoneRadius * 0.72);
  let rx = clampMap(zoneX + Math.cos(ang) * dist);
  let rz = clampMap(zoneZ + Math.sin(ang) * dist);
  const baseHint = currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : currentMap === "naval" ? 25 : currentMap === "sky" ? SKY_HANGAR_Y + 4 : 40;
  let free = findFree(rx, rz, 2.4, baseHint);
  let landY = Math.max(0, groundAt(free.x, free.z, currentMap === "backrooms" ? BACKROOMS_TOP_Y + 4 : 60));
  if (currentMap === "sky" && landY < 6 && POIS.length > 0) {
    const hub = POIS[nextSupplyDropId % POIS.length]!;
    rx = clampMap(hub.x + Math.cos(ang) * 14);
    rz = clampMap(hub.z + Math.sin(ang) * 14);
    free = findFree(rx, rz, 2.4, baseHint);
    landY = Math.max(SKY_DECK_Y, groundAt(free.x, free.z, 60));
  }
  const reward = SPECIAL_WEAPON_KINDS[nextSupplyDropId % SPECIAL_WEAPON_KINDS.length]!;
  const drop: SupplyDrop = {
    id: nextSupplyDropId++,
    x: free.x,
    y: landY + 135,
    landY,
    z: free.z,
    landed: false,
    opened: false,
    reward,
  };
  runtime.supplyDrops.push(drop);
  runtime.supplyDropVersion++;
  sound.supplyDropSignal?.();
  useGameStore.setState({ supplyDropsActive: runtime.supplyDrops.filter((d) => !d.opened).length });
  useGameStore.getState().pushFeed("📦 Supply Drop incoming! Follow the sky beam or minimap crate!");
  return drop;
}

export function stunEmp(kind: "car" | "tank" | "hydrofoil" | "aircraft" | "ironman" | "bot", id: number, duration = 10) {
  runtime.empStuns.set(`${kind}:${id}`, runtime.clock + duration);
}

export function isEmpStunned(kind: "car" | "tank" | "hydrofoil" | "aircraft" | "ironman" | "bot", id: number): boolean {
  const until = runtime.empStuns.get(`${kind}:${id}`);
  return until !== undefined && until > runtime.clock;
}

export const SHOP_CATALOG = [
  { id: "refill", name: "Armor & Med Resupply", cost: 75, desc: "Full 100 HP & 100 Shield + 1 Potion & 1 Medkit", icon: "🛡" },
  { id: "upgradeWeapon", name: "Weapon Upgrade Forge", cost: 110, desc: "Upgrade gun rarity (up to OMEGA!) + ammo, or 30s +35% Overcharge", icon: "🔫" },
  { id: "omegaForge", name: "Instant Omega Forge", cost: 220, desc: "Forges held weapon STRAIGHT to OMEGA Tier 5 + full ammo!", icon: "🌟" },
  { id: "vehOverhaul", name: "Vehicle Overhaul & Perks", cost: 110, desc: "Unlocks & activates E-Shield (G) + Nitro Ram (H) & 100% Repair!", icon: "🚘" },
  { id: "overdrive", name: "Jetpack Overdrive (25s)", cost: 120, desc: "Max fuel + 25s infinite turbo flight (240 km/h)", icon: "🚀" },
  { id: "tribeMed", name: "Tribe Medic Wave", cost: 150, desc: "Heal +100 HP / +60 Shield & refresh revives for your Tribe", icon: "➕" },
  { id: "supply", name: "Mythic Supply Drop", cost: 175, desc: "Calls an instant Mythic Weapon Supply Drop beside you", icon: "📦" },
  { id: "emp", name: "Orbital EMP Blast", cost: 200, desc: "260m shockwave stalls enemy vehicles & strips Iron Man shields (10s)", icon: "⚡" },
  { id: "wingman", name: "Wingman Laser Drone (35s)", cost: 225, desc: "Autonomous shoulder drone auto-fires lasers at enemies for 35s", icon: "🤖" },
  { id: "airstrike", name: "Tactical Airstrike", cost: 250, desc: "7-bomb explosive barrage ahead of you / nearest cluster", icon: "☄️" },
  { id: "turret", name: "Deploy Laser Turret (65s)", cost: 140, desc: "Auto-aiming defense turret blasts enemies & Galactus (135m)", icon: "🗼" },
  { id: "upgradeTurret", name: "Twin-Omega Turret", cost: 150, desc: "Deploys or upgrades a Turret into dual Omega Laser Beams!", icon: "🔮" },
  { id: "dome", name: "Team Shield Dome (16s)", cost: 130, desc: "8.5m Energy Dome blocks outside gunfire & Omega beams!", icon: "🌐" },
  { id: "bunker", name: "Deploy Steel Bunker", cost: 90, desc: "Fortified 3-wall steel bunker with real bullet & collision cover", icon: "🏰" },
  { id: "launchpad", name: "Portable Launch Pad", cost: 80, desc: "Drop an instant skydive bounce pad anywhere for fast rotation", icon: "🔼" },
  { id: "reinforce", name: "Call Squad Reinforcement", cost: 240, desc: "Parachutes a brand-new AI Squadmate right onto your position", icon: "🪂" },
  { id: "reboot", name: "Squad Reboot Beacon", cost: 150, desc: "Reviving Beacon: revives all downed/eliminated Squadmates on deck/ground at full HP & Shield!", icon: "🧬" },
  { id: "gunship", name: "Air-Support Gunship (30s)", cost: 260, desc: "Heavy orbiting gunship rains explosive cannons on enemies & Galactus", icon: "🛸" },
] as const;

export type ShopPerkId = (typeof SHOP_CATALOG)[number]["id"];

export function syncDeployablesHud() {
  useGameStore.setState({
    deployablesCount:
      runtime.turrets.length +
      runtime.bunkers.length +
      runtime.portablePads.length +
      runtime.builds.length +
      runtime.shieldDomes.length,
  });
}

export function deployLaserTurret(px: number, py: number, pz: number, yaw: number) {
  const st = useGameStore.getState();
  const tx = clampMap(px - Math.sin(yaw) * 3.8);
  const tz = clampMap(pz - Math.cos(yaw) * 3.8);
  const spot = findFree(tx, tz, 1.2, py + 2);
  const ty = Math.max(0, groundOrDeckAt(spot.x, spot.z, py + 4));
  runtime.turrets.push({
    id: Date.now() + Math.random(),
    x: spot.x,
    y: ty,
    z: spot.z,
    yaw,
    hp: 380,
    maxHp: 380,
    fireCd: 0.4,
    life: 65,
    team: st.battleMode === "team" ? st.playerTeam : null,
  });
  if (runtime.turrets.length > 8) runtime.turrets.shift();
  runtime.deployVersion++;
  syncDeployablesHud();
  st.pushFeed("🗼 Auto-Defense Laser Turret deployed ahead of you (65s)!");
}

export function deployOrUpgradeOmegaTurret(px: number, py: number, pz: number, yaw: number) {
  const st = useGameStore.getState();
  let bestTu: DeployableTurret | null = null;
  let bestD = 22;
  for (const tu of runtime.turrets) {
    if (tu.upgraded) continue;
    const d = Math.hypot(tu.x - px, tu.z - pz);
    if (d < bestD) { bestD = d; bestTu = tu; }
  }
  if (bestTu) {
    bestTu.upgraded = true;
    bestTu.hp = 520;
    bestTu.maxHp = 520;
    bestTu.life = Math.max(bestTu.life, 75);
    runtime.deployVersion++;
    syncDeployablesHud();
    st.pushFeed("🔮 Upgraded Laser Turret to TWIN-OMEGA TURRET!");
    return;
  }
  const tx = clampMap(px - Math.sin(yaw) * 3.8);
  const tz = clampMap(pz - Math.cos(yaw) * 3.8);
  const spot = findFree(tx, tz, 1.2, py + 2);
  const ty = Math.max(0, groundOrDeckAt(spot.x, spot.z, py + 4));
  runtime.turrets.push({
    id: Date.now() + Math.random(),
    x: spot.x,
    y: ty,
    z: spot.z,
    yaw,
    hp: 520,
    maxHp: 520,
    fireCd: 0.25,
    life: 75,
    team: st.battleMode === "team" ? st.playerTeam : null,
    upgraded: true,
  });
  if (runtime.turrets.length > 8) runtime.turrets.shift();
  runtime.deployVersion++;
  syncDeployablesHud();
  st.pushFeed("🔮 Deployed TWIN-OMEGA Defense Turret (75s)!");
}

export function deployShieldDome(
  px: number,
  py: number,
  pz: number,
  team: TeamColor | null,
  ownerHostile = false,
  life = 16,
) {
  const st = useGameStore.getState();
  const dy = groundAt(px, pz, py + 3);
  const radius = ownerHostile ? 7.5 : 8.5;
  const maxHp = ownerHostile ? 480 : 750;
  runtime.shieldDomes.push({
    id: Date.now() + Math.random(),
    x: px,
    y: dy,
    z: pz,
    radius,
    hp: maxHp,
    maxHp,
    life,
    maxLife: life,
    team,
    ownerHostile,
  });
  if (runtime.shieldDomes.length > 6) runtime.shieldDomes.shift();
  runtime.deployVersion++;
  syncDeployablesHud();
  if (!ownerHostile) {
    sound.consumableDone("shield");
    st.pushFeed("🌐 TEAM SHIELD DOME deployed — outside shots & Omega beams blocked!");
  }
}

export function isBlockedByShieldDome(
  attackerX: number,
  attackerZ: number,
  targetX: number,
  targetZ: number,
  targetIsHostileBot: boolean,
  dmg: number,
): boolean {
  const playerTeam = useGameStore.getState().playerTeam;
  for (let i = runtime.shieldDomes.length - 1; i >= 0; i--) {
    const dm = runtime.shieldDomes[i]!;
    if (dm.hp <= 0 || dm.life <= 0) continue;
    const protectsTarget = targetIsHostileBot ? dm.ownerHostile : !dm.ownerHostile || (dm.team !== null && dm.team === playerTeam);
    if (!protectsTarget) continue;
    const targetInside = Math.hypot(targetX - dm.x, targetZ - dm.z) <= dm.radius;
    const attackerOutside = Math.hypot(attackerX - dm.x, attackerZ - dm.z) > dm.radius;
    if (targetInside && attackerOutside) {
      dm.hp = Math.max(0, dm.hp - dmg);
      if (dm.hp <= 0) {
        runtime.shieldDomes.splice(i, 1);
        runtime.deployVersion++;
        syncDeployablesHud();
        sound.explosion("dynamite", Math.hypot(dm.x - runtime.player.x, dm.z - runtime.player.z));
        useGameStore.getState().pushFeed(dm.ownerHostile ? "💥 Enemy Shield Dome shattered!" : "💥 Friendly Shield Dome shattered!");
      }
      return true;
    }
  }
  return false;
}

export const BUILD_COSTS = { wall: 15, ramp: 20, pod: 35 } as const;

export function placePlayerBuild(kind: "wall" | "ramp" | "pod"): boolean {
  const st = useGameStore.getState();
  const cost = BUILD_COSTS[kind];
  if (!st.spendMaterials(cost)) {
    sound.emptyClick();
    st.pushFeed(`🧱 Need ${cost} Materials for ${kind.toUpperCase()}! Loot chests, break rubble or score kills.`);
    return false;
  }
  const px = runtime.player.x;
  const py = runtime.altitude;
  const pz = runtime.player.z;
  const yaw = runtime.playerYaw;
  const quad = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
  const fx = -Math.sin(quad);
  const fz = -Math.cos(quad);
  const rx = Math.cos(quad);
  const rz = -Math.sin(quad);
  const horizFront = Math.abs(fz) > 0.5;
  const boxes: Box[] = [];
  let bx = clampMap(px + fx * 3.1);
  let bz = clampMap(pz + fz * 3.1);
  const baseY = groundAt(bx, bz, py + 2.5);

  if (kind === "wall") {
    boxes.push({
      x: bx,
      z: bz,
      w: horizFront ? 4.6 : 0.65,
      d: horizFront ? 0.65 : 4.6,
      h: 3.4,
      y0: baseY,
      kind: "bldg",
      color: "#1e293b",
      g: 0,
      visual: false,
    });
  } else if (kind === "ramp") {
    const startX = clampMap(px + fx * 1.9);
    const startZ = clampMap(pz + fz * 1.9);
    bx = clampMap(startX + fx * 2.0);
    bz = clampMap(startZ + fz * 2.0);
    const rampBaseY = groundAt(startX, startZ, py + 1.5);
    const steps = 5;
    const stepLen = 0.95;
    const stepRise = 0.6;
    for (let s = 0; s < steps; s++) {
      const sx = clampMap(startX + fx * (s + 0.5) * stepLen);
      const sz = clampMap(startZ + fz * (s + 0.5) * stepLen);
      boxes.push({
        x: sx,
        z: sz,
        w: horizFront ? 3.8 : stepLen,
        d: horizFront ? stepLen : 3.8,
        h: (s + 1) * stepRise,
        y0: rampBaseY,
        kind: "bldg",
        color: "#0f172a",
        g: 0,
        visual: false,
      });
    }
    const maxHp = 260;
    for (const box of boxes) addDynamicBox(box);
    runtime.builds.push({ id: Date.now() + Math.random(), kind, x: bx, y: rampBaseY, z: bz, yaw: quad, hp: maxHp, maxHp, boxes });
  } else {
    bx = clampMap(px + fx * 1.2);
    bz = clampMap(pz + fz * 1.2);
    const podY = groundAt(bx, bz, py + 2.5);
    boxes.push(
      { x: bx + fx * 2.3, z: bz + fz * 2.3, w: horizFront ? 5.2 : 0.7, d: horizFront ? 0.7 : 5.2, h: 3.1, y0: podY, kind: "bldg", color: "#1e293b", g: 0, visual: false },
      { x: bx - rx * 2.4, z: bz - rz * 2.4, w: horizFront ? 0.7 : 4.6, d: horizFront ? 4.6 : 0.7, h: 3.1, y0: podY, kind: "bldg", color: "#1e293b", g: 0, visual: false },
      { x: bx + rx * 2.4, z: bz + rz * 2.4, w: horizFront ? 0.7 : 4.6, d: horizFront ? 4.6 : 0.7, h: 3.1, y0: podY, kind: "bldg", color: "#1e293b", g: 0, visual: false },
      { x: bx, z: bz, w: 5.2, d: 4.8, h: 0.45, y0: podY + 3.1, kind: "floor", color: "#334155", g: 0, visual: false },
    );
    const maxHp = 420;
    for (const box of boxes) addDynamicBox(box);
    runtime.builds.push({ id: Date.now() + Math.random(), kind, x: bx, y: podY, z: bz, yaw: quad, hp: maxHp, maxHp, boxes });
  }

  if (kind === "wall") {
    const maxHp = 300;
    for (const box of boxes) addDynamicBox(box);
    runtime.builds.push({ id: Date.now() + Math.random(), kind, x: bx, y: baseY, z: bz, yaw: quad, hp: maxHp, maxHp, boxes });
  }

  while (runtime.builds.length > 28) {
    const old = runtime.builds.shift();
    if (old) for (const ob of old.boxes) removeDynamicBox(ob);
  }
  sound.dynamitePlace();
  runtime.deployVersion++;
  useGameStore.setState((cur) => ({ buildsPlaced: cur.buildsPlaced + 1 }));
  syncDeployablesHud();
  st.completeTutorialAction("build");
  return true;
}

export function damageBuildsInRadius(x: number, y: number, z: number, radius: number, dmg: number) {
  let changed = false;
  for (let i = runtime.builds.length - 1; i >= 0; i--) {
    const b = runtime.builds[i]!;
    if (Math.hypot(b.x - x, b.y + 1.4 - y, b.z - z) <= radius + 2.8) {
      b.hp -= dmg;
      if (b.hp <= 0) {
        for (const ob of b.boxes) removeDynamicBox(ob);
        runtime.builds.splice(i, 1);
        changed = true;
      }
    }
  }
  if (changed) {
    runtime.deployVersion++;
    syncDeployablesHud();
  }
}

export function hitPlayerBuildAlongRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, dmg: number): number | null {
  let bestT: number | null = null;
  let bestIdx = -1;
  const center = new THREE.Vector3();
  for (let i = 0; i < runtime.builds.length; i++) {
    const b = runtime.builds[i]!;
    const r = b.kind === "pod" ? 3.2 : 2.5;
    center.set(b.x, b.y + 1.6, b.z);
    const t = raySphere(origin, dir, center, r);
    if (t !== null && t <= maxDist && (bestT === null || t < bestT)) {
      bestT = t;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0) {
    const hitB = runtime.builds[bestIdx]!;
    hitB.hp -= dmg;
    if (hitB.hp <= 0) {
      for (const ob of hitB.boxes) removeDynamicBox(ob);
      runtime.builds.splice(bestIdx, 1);
      runtime.deployVersion++;
      syncDeployablesHud();
    }
  }
  return bestT;
}

const COSMIC_EVENTS = ["meteor", "gravity", "emp", "loot"] as const;
let cosmicEventCounter = 0;

export function triggerCosmicStormEvent() {
  const st = useGameStore.getState();
  const kind = COSMIC_EVENTS[cosmicEventCounter++ % COSMIC_EVENTS.length]!;
  if (kind === "meteor") {
    for (let i = 0; i < 3; i++) spawnCosmicMeteor(st.zoneX, st.zoneZ, st.zoneRadius);
    st.setStormEvent({ id: "meteor", title: "☄️ METEOR STORM!", desc: "3 Cosmic Meteors incoming — dodge rings & grab Star-Cores!", endsAt: runtime.clock + 12, color: "#fb923c" });
    st.pushFeed("☄️ STORM EVENT: METEOR STORM — 3 Star-Core Meteors inbound!");
  } else if (kind === "gravity") {
    runtime.gravityPulseUntil = runtime.clock + 18;
    sound.ironManPower(true);
    st.setStormEvent({ id: "gravity", title: "🌙 GRAVITY INVERSION PULSE (0.42g)", desc: "Low-gravity leaps & floating combat for 18s!", endsAt: runtime.clock + 18, color: "#a78bfa" }, true);
    st.pushFeed("🌙 STORM EVENT: GRAVITY INVERSION PULSE active for 18s!");
  } else if (kind === "emp") {
    const pulseR = Math.min(260, st.zoneRadius);
    runtime.empPulses.push({ x: st.zoneX, y: Math.max(4, runtime.altitude), z: st.zoneZ, life: 1.1, maxRadius: pulseR });
    let stalled = 0;
    for (const c of runtime.vehicles) {
      if (!c.destroyed && runtime.driving !== c.id && c.botDriver !== null && c.botDriver >= 0) {
        c.speed = 0;
        runtime.empStuns.set(`car:${c.id}`, runtime.clock + 7);
        stalled++;
      }
    }
    for (const tk of runtime.tanks) {
      if (!tk.destroyed && runtime.tank !== tk.id && tk.driverBotId !== null && tk.driverBotId >= 0) {
        tk.speed = 0;
        runtime.empStuns.set(`tank:${tk.id}`, runtime.clock + 7);
        stalled++;
      }
    }
    for (const ac of runtime.aircraft) {
      if (!ac.destroyed && runtime.piloting !== ac.id && ac.pilotBotId !== null && ac.pilotBotId >= 0) {
        ac.speed = 0;
        runtime.empStuns.set(`aircraft:${ac.id}`, runtime.clock + 7);
        stalled++;
      }
    }
    for (const b of runtime.bots) {
      if (b.alive && isHostileToBot(b, st.playerTeam)) b.shield = Math.max(0, b.shield - 45);
    }
    sound.explosion("dynamite", 0);
    st.setStormEvent({ id: "emp", title: "⚡ COSMIC EMP BLACKOUT!", desc: `Stalled ${stalled} enemy vehicles & stripped hostile shields!`, endsAt: runtime.clock + 9, color: "#22d3ee" });
    st.pushFeed(`⚡ STORM EVENT: COSMIC EMP BLACKOUT stalled ${stalled} enemy rides!`);
  } else {
    for (let i = 0; i < 2; i++) spawnSupplyDrop(st.zoneX, st.zoneZ, st.zoneRadius);
    for (let i = 0; i < 2; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * Math.max(20, st.zoneRadius * 0.55);
      const ox = clampMap(st.zoneX + Math.cos(ang) * dist);
      const oz = clampMap(st.zoneZ + Math.sin(ang) * dist);
      const oy = Math.max(0, groundAt(ox, oz, 65));
      runtime.omegaChests.push({ id: Date.now() + Math.random() + i, x: ox, y: oy, z: oz, opened: false });
    }
    runtime.omegaChestVersion++;
    sound.supplyDropSignal();
    st.setStormEvent({ id: "loot", title: "💎 OMEGA LOOT RAIN!", desc: "2 Supply Drops & 2 Omega Chests dropped inside Safe Zone!", endsAt: runtime.clock + 12, color: "#ec4899" });
    st.pushFeed("💎 STORM EVENT: OMEGA LOOT RAIN — Supply Drops & Omega Chests spawned!");
  }
}

export function deploySteelBunker(px: number, py: number, pz: number, yaw: number) {
  const st = useGameStore.getState();
  const quad = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
  const fx = -Math.sin(quad);
  const fz = -Math.cos(quad);
  const rx = Math.cos(quad);
  const rz = -Math.sin(quad);
  const cx = clampMap(px + fx * 3.6);
  const cz = clampMap(pz + fz * 3.6);
  const baseY = Math.max(0, groundAt(cx, cz, py + 3));
  const horizFront = Math.abs(fz) > 0.5;
  const frontBox: Box = {
    x: cx + fx * 2.1,
    z: cz + fz * 2.1,
    w: horizFront ? 5.6 : 0.85,
    d: horizFront ? 0.85 : 5.6,
    h: 2.2,
    y0: baseY,
  };
  const leftBox: Box = {
    x: cx - rx * 2.4,
    z: cz - rz * 2.4,
    w: horizFront ? 0.85 : 4.2,
    d: horizFront ? 4.2 : 0.85,
    h: 2.5,
    y0: baseY,
  };
  const rightBox: Box = {
    x: cx + rx * 2.4,
    z: cz + rz * 2.4,
    w: horizFront ? 0.85 : 4.2,
    d: horizFront ? 4.2 : 0.85,
    h: 2.5,
    y0: baseY,
  };
  const boxes = [frontBox, leftBox, rightBox];
  for (const bx of boxes) addDynamicBox(bx);
  runtime.bunkers.push({ id: Date.now() + Math.random(), x: cx, y: baseY, z: cz, yaw: quad, boxes });
  if (runtime.bunkers.length > 6) {
    const old = runtime.bunkers.shift()!;
    for (const ob of old.boxes) removeDynamicBox(ob);
  }
  runtime.deployVersion++;
  syncDeployablesHud();
  st.pushFeed("🏰 Armored Steel Bunker constructed ahead of you!");
}

export function deployPortablePad(px: number, py: number, pz: number, yaw: number) {
  const st = useGameStore.getState();
  const tx = clampMap(px - Math.sin(yaw) * 3.2);
  const tz = clampMap(pz - Math.cos(yaw) * 3.2);
  const ty = Math.max(0, groundAt(tx, tz, py + 3));
  runtime.portablePads.push({ id: Date.now() + Math.random(), x: tx, y: ty, z: tz });
  if (runtime.portablePads.length > 8) runtime.portablePads.shift();
  runtime.deployVersion++;
  syncDeployablesHud();
  st.pushFeed("🔼 Portable Launch Pad placed — step on it to redeploy!");
}

export function spawnCosmicMeteor(zoneX: number, zoneZ: number, zoneRadius: number) {
  const ang = Math.random() * Math.PI * 2;
  const dist = Math.random() * Math.max(16, zoneRadius * 0.72);
  const tx = clampMap(zoneX + Math.cos(ang) * dist);
  const tz = clampMap(zoneZ + Math.sin(ang) * dist);
  const ty = Math.max(0, groundAt(tx, tz, 65));
  runtime.meteors.push({
    id: Date.now() + Math.random(),
    x: tx + (Math.random() - 0.5) * 45,
    y: ty + 145,
    z: tz + (Math.random() - 0.5) * 45,
    tx,
    ty,
    tz,
    life: 2.3,
  });
  if (runtime.meteors.length > 4) runtime.meteors.shift();
  useGameStore.getState().pushFeed("☄️ COSMIC METEOR INBOUND — Beware the target ring & loot the Star-Core!");
}

export function spawnReinforcementAlly(px: number, py: number, pz: number) {
  const CALLSIGNS = ["Vanguard", "Specter", "Nova", "Titan-2", "Falcon", "Phoenix"];
  const id = runtime.allies.length;
  const ang = Math.random() * Math.PI * 2;
  let ax = clampMap(px + Math.cos(ang) * 7);
  let az = clampMap(pz + Math.sin(ang) * 7);
  const sc = runtime.skyCarrier;
  if (sc.active && py >= sc.y + sc.deckY - 6) {
    const cosY = Math.cos(sc.yaw);
    const sinY = Math.sin(sc.yaw);
    const dx = ax - sc.x;
    const dz = az - sc.z;
    const lx = THREE.MathUtils.clamp(dx * cosY - dz * sinY, -(sc.deckW * 0.5 - 3), sc.deckW * 0.5 - 3);
    const lz = THREE.MathUtils.clamp(dx * sinY + dz * cosY, -(sc.deckL * 0.5 - 3), sc.deckL * 0.5 - 3);
    ax = sc.x + lx * cosY + lz * sinY;
    az = sc.z - lx * sinY + lz * cosY;
  }
  const gy = Math.max(0, groundOrDeckAt(ax, az, py + 8));
  const name = CALLSIGNS[id % CALLSIGNS.length]!;
  const newAlly: AllyBot = {
    id,
    name,
    pos: new THREE.Vector3(ax, gy + 18, az),
    yaw: Math.random() * Math.PI * 2,
    health: 240,
    maxHealth: 240,
    shield: 120,
    maxShield: 120,
    alive: true,
    dying: 0,
    fireCd: 0.4,
    burst: 0,
    repath: 0,
    scan: 0,
    dest: new THREE.Vector3(ax, gy, az),
    moving: false,
    targetBotId: -1,
    revivesLeft: 1,
    medkits: 2,
    healCooldown: 0,
    lastHurtAt: -99,
    tpRequestCd: 0,
    inBus: false,
    landed: true,
    jumpAt: 0,
    dropX: ax,
    dropZ: az,
    vehicle: null,
    vehicleTime: 0,
    kills: 0,
  };
  runtime.allies.push(newAlly);
  useGameStore.setState({
    allyStatus: runtime.allies.map((a) => ({
      id: a.id, name: a.name, health: a.health, maxHealth: a.maxHealth, alive: a.alive, revivesLeft: a.revivesLeft,
    })),
  });
  useGameStore.getState().pushFeed(`🪂 Squad Reinforcement ${name} deployed onto your position!`);
}

export function rebootFallenAllies(px: number, py: number, pz: number) {
  let revived = 0;
  const sc = runtime.skyCarrier;
  const onDeck = sc.active && py >= sc.y + sc.deckY - 6;
  const cosY = Math.cos(sc.yaw);
  const sinY = Math.sin(sc.yaw);
  runtime.allies.forEach((a, idx) => {
    const ang = (idx / Math.max(1, runtime.allies.length)) * Math.PI * 2;
    let ax = clampMap(px + Math.cos(ang) * 5);
    let az = clampMap(pz + Math.sin(ang) * 5);
    if (onDeck) {
      const dx = ax - sc.x;
      const dz = az - sc.z;
      const lx = THREE.MathUtils.clamp(dx * cosY - dz * sinY, -(sc.deckW * 0.5 - 3), sc.deckW * 0.5 - 3);
      const lz = THREE.MathUtils.clamp(dx * sinY + dz * cosY, -(sc.deckL * 0.5 - 3), sc.deckL * 0.5 - 3);
      ax = sc.x + lx * cosY + lz * sinY;
      az = sc.z - lx * sinY + lz * cosY;
    }
    const gy = Math.max(0, groundOrDeckAt(ax, az, py + 8));
    if (!a.alive) {
      a.alive = true;
      a.dying = 0;
      a.health = a.maxHealth;
      a.shield = a.maxShield;
      a.revivesLeft = Math.max(1, a.revivesLeft);
      a.inBus = false;
      a.landed = true;
      a.pos.set(ax, gy, az);
      a.dest.set(ax, gy, az);
      revived++;
    } else {
      a.health = a.maxHealth;
      a.shield = a.maxShield;
      a.revivesLeft = Math.max(a.revivesLeft, 1);
    }
  });
  useGameStore.setState({
    allyStatus: runtime.allies.map((a) => ({
      id: a.id, name: a.name, health: a.health, maxHealth: a.maxHealth, alive: a.alive, revivesLeft: a.revivesLeft,
    })),
  });
  useGameStore.getState().pushFeed(revived > 0 ? `🧬 Reboot Beacon revived ${revived} Squadmates at 100%!` : "🧬 Reboot Beacon overcharged your Squad's shields & revives!");
}

function spawnAirstrikeBombs(
  aimX: number,
  aimZ: number,
  baseY: number,
  vx: number,
  vz: number,
  count: number,
  blastRadius: number,
  shooterBotId?: number,
) {
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const rad = i === 0 ? 0 : 9 + (i % 3) * 7;
    runtime.bombs.push({
      id: Date.now() + Math.random() + i * 0.01,
      x: clampMap(aimX + Math.cos(ang) * rad),
      y: baseY + i * 11,
      z: clampMap(aimZ + Math.sin(ang) * rad),
      vx,
      vy: -24,
      vz,
      mega: false,
      blastRadius,
      ...(shooterBotId !== undefined ? { shooterBotId } : {}),
    });
  }
  sound.missileLaunch();
}

export function triggerPlayerAirstrike(px: number, py: number, pz: number, yaw: number) {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  let aimX = clampMap(px + fwdX * 50);
  let aimZ = clampMap(pz + fwdZ * 50);
  const teamMode = useGameStore.getState().battleMode === "team";
  const playerTeam = useGameStore.getState().playerTeam;
  let bestScore = Infinity;
  for (const b of runtime.bots) {
    if (!b.alive || !b.landed || (teamMode && b.team === playerTeam)) continue;
    const dx = b.pos.x - px;
    const dz = b.pos.z - pz;
    const d = Math.hypot(dx, dz);
    if (d < 12 || d > 170) continue;
    const dot = (dx / d) * fwdX + (dz / d) * fwdZ;
    if (dot < 0.35) continue;
    const sc = d * (1.3 - dot);
    if (sc < bestScore) { bestScore = sc; aimX = b.pos.x; aimZ = b.pos.z; }
  }
  const baseY = Math.max(groundAt(aimX, aimZ, py + 25), py) + 95;
  spawnAirstrikeBombs(aimX, aimZ, baseY, fwdX * 14, fwdZ * 14, 7, 34);
}

export function triggerLeaderAirstrike(leader: Bot, targetX: number, targetZ: number) {
  const baseY = Math.max(groundAt(targetX, targetZ, leader.pos.y + 25), leader.pos.y) + 90;
  spawnAirstrikeBombs(targetX, targetZ, baseY, 0, 0, 5, 28, leader.id);
}

export function buyShopReward(perkId: ShopPerkId): boolean {
  const item = SHOP_CATALOG.find((x) => x.id === perkId);
  if (!item) return false;
  const st = useGameStore.getState();
  if (!st.spendCredits(item.cost)) {
    sound.uiClick();
    st.pushFeed(`Need ${item.cost} Cr for ${item.name} (you have ${st.credits} Cr).`);
    return false;
  }
  sound.consumableDone("shield");
  if (perkId === "refill") {
    useGameStore.setState((s) => ({
      health: 100,
      shield: 100,
      potions: { shield: s.potions.shield + 1, med: s.potions.med + 1 },
    }));
    st.pushFeed("🛡 Armor & Med Resupply activated!");
  } else if (perkId === "overdrive") {
    const initState = useGameStore.getState();
  runtime.jetpackFuel = initState.vehicleMode === "normal" && initState.battleMode !== "rush" ? 100 : JETPACK_MAX_FUEL;
    runtime.overdriveUntil = runtime.clock + 25;
    useGameStore.setState({ jetpackFuel: JETPACK_MAX_FUEL, overdriveLeft: 25 });
    st.pushFeed("🚀 Jetpack Overdrive active for 25s (240 km/h, unlimited fuel)!");
  } else if (perkId === "tribeMed") {
    let healedCount = 0;
    for (const a of runtime.allies) {
      if (!a.alive) continue;
      a.health = Math.min(a.maxHealth, a.health + 100);
      a.shield = Math.min(a.maxShield, a.shield + 60);
      a.revivesLeft = Math.max(a.revivesLeft, 1);
      healedCount++;
    }
    if (st.battleMode === "team") {
      for (const b of runtime.bots) {
        if (!b.alive || b.team !== st.playerTeam) continue;
        b.health = Math.min(b.maxHealth, b.health + 100);
        b.shield = Math.min(b.maxShield, b.shield + 60);
        b.revivesLeft = Math.max(b.revivesLeft ?? 0, 1);
        healedCount++;
      }
    }
    st.pushFeed(`➕ Tribe Medic Wave healed ${healedCount} teammates & refreshed revives!`);
  } else if (perkId === "supply") {
    spawnSupplyDrop(runtime.player.x, runtime.player.z, 24);
  } else if (perkId === "upgradeWeapon") {
    const slots = [...st.slots];
    let targetIdx = st.slot;
    let target = slots[targetIdx];
    if (!target || target.rarity >= 5) {
      const alt = slots.findIndex((w) => w && w.rarity < 5);
      if (alt >= 0) {
        targetIdx = alt;
        target = slots[alt];
      }
    }
    if (target && target.rarity < 5) {
      const upgraded = { ...target, rarity: target.rarity + 1, mag: WEAPONS[target.kind].mag };
      slots[targetIdx] = upgraded;
      const nextAmmo = { ...st.ammo, [upgraded.kind]: st.ammo[upgraded.kind] + WEAPONS[upgraded.kind].mag * 3 };
      useGameStore.setState({ slots, slot: targetIdx, dynamiteSelected: false, ammo: nextAmmo });
      st.pushFeed(`🔫 Forged ${RARITY[upgraded.rarity]!.name} ${WEAPONS[upgraded.kind].name} + Ammo!`);
    } else {
      runtime.weaponOverchargeUntil = runtime.clock + 30;
      const nextAmmo = { ...st.ammo };
      for (const sItem of slots) {
        if (sItem) nextAmmo[sItem.kind] += WEAPONS[sItem.kind].mag * 2;
      }
      useGameStore.setState({ ammo: nextAmmo, overchargeLeft: 30 });
      st.pushFeed("🔫 Weapon Overcharge (+35% Damage & Ammo) active for 30s!");
    }
  } else if (perkId === "omegaForge") {
    const slots = [...st.slots];
    let targetIdx = st.slot;
    let target = slots[targetIdx];
    if (!target || target.rarity >= 5) {
      const alt = slots.findIndex((w) => w && w.rarity < 5);
      if (alt >= 0) {
        targetIdx = alt;
        target = slots[alt];
      }
    }
    if (target && target.rarity < 5) {
      const forged = { ...target, rarity: 5, mag: WEAPONS[target.kind].mag };
      slots[targetIdx] = forged;
      const nextAmmo = { ...st.ammo, [forged.kind]: st.ammo[forged.kind] + WEAPONS[forged.kind].mag * 4 };
      useGameStore.setState({ slots, slot: targetIdx, dynamiteSelected: false, ammo: nextAmmo });
      st.pushFeed(`🌟 OMEGA FORGED: ${WEAPONS[forged.kind].name} upgraded straight to OMEGA Tier!`);
    } else {
      runtime.weaponOverchargeUntil = runtime.clock + 35;
      const nextAmmo = { ...st.ammo };
      for (const sItem of slots) {
        if (sItem) nextAmmo[sItem.kind] += WEAPONS[sItem.kind].mag * 3;
      }
      useGameStore.setState({ ammo: nextAmmo, overchargeLeft: 35 });
      st.pushFeed("🌟 All weapons already OMEGA! Activated 35s +35% Overcharge & Ammo!");
    }
  } else if (perkId === "vehOverhaul") {
    repairPlayerVehicle(1);
    runtime.vehShieldUntil = runtime.clock + 8;
    runtime.vehShieldCdUntil = runtime.clock;
    runtime.vehTurboUntil = runtime.clock + 7;
    runtime.vehTurboCdUntil = runtime.clock;
    useGameStore.setState({ vehPerksUnlocked: true, shield: 100, vehShieldLeft: 8, vehShieldCd: 0, vehTurboLeft: 7, vehTurboCd: 0 });
    st.pushFeed("🚘 Vehicle Overhaul: Perks (G/H) Unlocked, 100% Repaired & Overclocked!");
  } else if (perkId === "emp") {
    const px = runtime.player.x;
    const py = runtime.altitude;
    const pz = runtime.player.z;
    const EMP_R = 260;
    runtime.empPulses.push({ x: px, y: py + 0.6, z: pz, life: 1.1, maxRadius: EMP_R });
    let disabledCount = 0;
    for (const tk of runtime.tanks) {
      if (tk.destroyed || tk.driverBotId === null && runtime.tank === tk.id) continue;
      if (tk.driverBotId !== null && allyIdFromTag(tk.driverBotId) !== null) continue;
      if (tk.driverBotId !== null && !isHostileToBot(runtime.bots[tk.driverBotId]!, st.playerTeam)) continue;
      if (Math.hypot(tk.x - px, tk.z - pz) <= EMP_R) {
        tk.speed = 0; tk.fireCd = 10; stunEmp("tank", tk.id, 10); disabledCount++;
      }
    }
    for (const ac of runtime.aircraft) {
      if (ac.destroyed || runtime.piloting === ac.id) continue;
      if (ac.pilotBotId !== null && allyIdFromTag(ac.pilotBotId) !== null) continue;
      if (ac.pilotBotId !== null && ac.pilotBotId >= 0 && !isHostileToBot(runtime.bots[ac.pilotBotId]!, st.playerTeam)) continue;
      if (Math.hypot(ac.x - px, ac.z - pz) <= EMP_R) {
        ac.speed = 0; ac.gunCd = 10; ac.nukeCd = 12; stunEmp("aircraft", ac.id, 10); disabledCount++;
      }
    }
    for (const hf of navalFleet.hydrofoils) {
      if (hf.destroyed || runtime.hydrofoil === hf.id) continue;
      if (hf.pilotBotId !== null && allyIdFromTag(hf.pilotBotId) !== null) continue;
      if (hf.pilotBotId !== null && hf.pilotBotId >= 0 && !isHostileToBot(runtime.bots[hf.pilotBotId]!, st.playerTeam)) continue;
      if (Math.hypot(hf.x - px, hf.z - pz) <= EMP_R) {
        hf.speed = 0; stunEmp("hydrofoil", hf.id, 10); disabledCount++;
      }
    }
    for (const c of runtime.vehicles) {
      if (c.destroyed || runtime.driving === c.id) continue;
      if (c.botDriver !== null && allyIdFromTag(c.botDriver) !== null) continue;
      if (c.botDriver !== null && c.botDriver >= 0 && !isHostileToBot(runtime.bots[c.botDriver]!, st.playerTeam)) continue;
      if (Math.hypot(c.x - px, c.z - pz) <= EMP_R) {
        c.speed = 0; stunEmp("car", c.id, 10); disabledCount++;
      }
    }
    for (const im of runtime.ironMen) {
      if (im.mounted) continue;
      if (im.pilotBotId !== null && allyIdFromTag(im.pilotBotId) !== null) continue;
      if (im.pilotBotId !== null && im.pilotBotId >= 0 && !isHostileToBot(runtime.bots[im.pilotBotId]!, st.playerTeam)) continue;
      if (Math.hypot(im.x - px, im.z - pz) <= EMP_R) {
        im.unlimitedShield = false; im.invisible = false; im.poisonAura = false; im.speed = 0;
        im.headMissileCd = 10; im.omniMissileCd = 10; im.carpetDynCd = 12;
        stunEmp("ironman", im.id, 10); disabledCount++;
      }
    }
    let stunnedBots = 0;
    for (const b of runtime.bots) {
      if (!b.alive || !isHostileToBot(b, st.playerTeam)) continue;
      if (Math.hypot(b.pos.x - px, b.pos.z - pz) <= EMP_R) {
        stunEmp("bot", b.id, 8);
        b.shield = Math.max(0, b.shield - 75);
        stunnedBots++;
        if (hurtBot(b, 40)) st.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader, omegaWeapon: b.omegaWeapon, noGunGameUpgrade: true });
      }
    }
    if (runtime.titanMech.active && !runtime.titanMech.defeated && Math.hypot(runtime.titanMech.x - px, runtime.titanMech.z - pz) <= EMP_R) {
      runtime.titanMech.fireCd = Math.max(runtime.titanMech.fireCd, 7);
      hurtTitanMech(260, true);
      disabledCount++;
    }
    sound.explosion("dynamite", 0);
    st.pushFeed(`⚡ ORBITAL EMP! Stalled ${disabledCount} enemy vehicles & shocked ${stunnedBots} hostiles!`);
  } else if (perkId === "wingman") {
    runtime.wingmanUntil = runtime.clock + 35;
    runtime.wingmanCd = 0;
    useGameStore.setState({ wingmanLeft: 35 });
    st.pushFeed("🤖 Wingman Laser Drone deployed for 35s!");
  } else if (perkId === "airstrike") {
    triggerPlayerAirstrike(runtime.player.x, runtime.altitude, runtime.player.z, runtime.playerYaw);
    st.pushFeed("☄️ Tactical Airstrike inbound on target area!");
  } else if (perkId === "turret") {
    deployLaserTurret(runtime.player.x, runtime.altitude, runtime.player.z, runtime.playerYaw);
  } else if (perkId === "upgradeTurret") {
    deployOrUpgradeOmegaTurret(runtime.player.x, runtime.altitude, runtime.player.z, runtime.playerYaw);
  } else if (perkId === "dome") {
    deployShieldDome(runtime.player.x, runtime.altitude, runtime.player.z, st.battleMode === "team" ? st.playerTeam : null, false, 16);
  } else if (perkId === "bunker") {
    deploySteelBunker(runtime.player.x, runtime.altitude, runtime.player.z, runtime.playerYaw);
  } else if (perkId === "launchpad") {
    deployPortablePad(runtime.player.x, runtime.altitude, runtime.player.z, runtime.playerYaw);
  } else if (perkId === "reinforce") {
    spawnReinforcementAlly(runtime.player.x, runtime.altitude, runtime.player.z);
  } else if (perkId === "reboot") {
    rebootFallenAllies(runtime.player.x, runtime.altitude, runtime.player.z);
  } else if (perkId === "gunship") {
    runtime.gunshipUntil = runtime.clock + 30;
    runtime.gunshipCd = 0;
    useGameStore.setState({ gunshipLeft: 30 });
    st.pushFeed("🛸 Air-Support Gunship circling overhead for 30s!");
  }
  st.completeTutorialAction("shop");
  return true;
}

export function tickCaptureZones(dt: number, matchActive: boolean) {
  const store = useGameStore.getState();
  if (store.battleMode !== "team" || runtime.captureZones.length === 0) return;
  const teamPresence: Record<TeamColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };

  for (const cz of runtime.captureZones) {
    teamPresence.red = 0; teamPresence.blue = 0; teamPresence.green = 0; teamPresence.yellow = 0;
    const playerInZone = matchActive && Math.hypot(runtime.player.x - cz.x, runtime.player.z - cz.z) <= cz.radius;
    if (playerInZone) {
      teamPresence[store.playerTeam] += 2;
      if (cz.owner === store.playerTeam) {
        const nextHp = Math.min(100, store.health + 4 * dt);
        const nextSh = Math.min(100, store.shield + 3.5 * dt);
        runtime.jetpackFuel = Math.min(JETPACK_MAX_FUEL, runtime.jetpackFuel + 14 * dt);
        if (Math.abs(nextHp - store.health) >= 0.35 || Math.abs(nextSh - store.shield) >= 0.35) {
          useGameStore.setState({ health: nextHp, shield: nextSh, jetpackFuel: runtime.jetpackFuel });
        }
      }
    }
    for (const a of runtime.allies) {
      if (a.alive && a.landed && Math.hypot(a.pos.x - cz.x, a.pos.z - cz.z) <= cz.radius) {
        teamPresence[store.playerTeam]++;
      }
    }
    for (const b of runtime.bots) {
      if (!b.alive || !b.landed || !b.team) continue;
      const dx = b.pos.x - cz.x;
      const dz = b.pos.z - cz.z;
      if (dx * dx + dz * dz <= cz.radius * cz.radius) {
        teamPresence[b.team]++;
        if (cz.owner === b.team) {
          b.health = Math.min(b.maxHealth, b.health + 2.5 * dt);
        }
      }
    }

    let topTeam: TeamColor | null = null;
    let topCount = 0;
    let runnerUp = 0;
    for (const t of TEAMS) {
      const c = teamPresence[t];
      if (c > topCount) {
        runnerUp = topCount;
        topCount = c;
        topTeam = t;
      } else if (c > runnerUp) {
        runnerUp = c;
      }
    }

    if (topTeam && topCount > runnerUp) {
      const advantage = Math.min(4, topCount - runnerUp);
      if (cz.owner && cz.owner !== topTeam) {
        cz.capturingTeam = topTeam;
        cz.progress -= (18 + advantage * 5) * dt;
        if (cz.progress <= 0) {
          cz.owner = null;
          cz.progress = 0;
        }
      } else if (cz.owner === topTeam && cz.progress < 100) {
        cz.capturingTeam = topTeam;
        cz.progress = Math.min(100, cz.progress + 18 * dt);
      } else if (!cz.owner) {
        cz.capturingTeam = topTeam;
        cz.progress = Math.min(100, cz.progress + (15 + advantage * 5) * dt);
        if (cz.progress >= 100) {
          cz.owner = topTeam;
          cz.capturingTeam = null;
          const label = topTeam.toUpperCase();
          store.pushFeed(`⚑ ${label} TEAM captured Zone ${cz.name}!`);
          if (topTeam === store.playerTeam) {
            sound.streakChime(2);
            const playerInside = Math.hypot(runtime.player.x - cz.x, runtime.player.z - cz.z) <= cz.radius * 1.6;
            const bonus = playerInside ? 120 : 45;
            store.addCredits(bonus);
            store.pushFeed(`💰 Zone ${cz.name} secured (+${bonus} Cr)!`);
          } else {
            const leader = runtime.bots.find((b) => b.alive && b.isLeader && b.team === topTeam);
            if (leader) leader.leaderCredits = (leader.leaderCredits ?? 0) + 85;
          }
        }
      }
    } else {
      cz.capturingTeam = null;
    }
  }

  const ownedCount = runtime.captureZones.filter((cz) => cz.owner === store.playerTeam).length;
  if (matchActive && ownedCount >= 2) {
    runtime.zoneCreditAccum += dt;
    if (runtime.zoneCreditAccum >= 10) {
      runtime.zoneCreditAccum = 0;
      const bonus = ownedCount * 20;
      store.addCredits(bonus);
      store.pushFeed(`⚑ ${ownedCount} Control Zones Held: +${bonus} Cr & +20% Team DMG!`);
    }
  } else {
    runtime.zoneCreditAccum = 0;
  }
  if (matchActive && ownedCount >= 3) {
    runtime.zoneDropAccum += dt;
    if (runtime.zoneDropAccum >= 28) {
      runtime.zoneDropAccum = 0;
      if (runtime.supplyDrops.filter((d) => !d.opened).length < 5) {
        spawnSupplyDrop(runtime.player.x, runtime.player.z, 90);
        store.pushFeed(`📦 ${ownedCount}-Zone Domination Bonus: Mythic Supply Drop inbound near you!`);
      }
    }
  } else {
    runtime.zoneDropAccum = 0;
  }

  runtime.captureHudAccum += dt;
  if (runtime.captureHudAccum >= 0.25) {
    runtime.captureHudAccum = 0;
    useGameStore.setState({
      teamZonesOwned: ownedCount,
      captureZones: runtime.captureZones.map((cz) => ({
        id: cz.id,
        name: cz.name,
        x: cz.x,
        z: cz.z,
        owner: cz.owner,
        capturingTeam: cz.capturingTeam,
        progress: Math.round(cz.progress),
      })),
    });
  }
}

export function releaseBotVehicle(bot: Bot) {
  if (!bot.vehicle) return;
  if (bot.vehicle.kind === "aircraft") {
    const aircraft = runtime.aircraft[bot.vehicle.id];
    if (aircraft?.pilotBotId === bot.id) aircraft.pilotBotId = null;
  } else if (bot.vehicle.kind === "hydrofoil") {
    const hydrofoil = navalFleet.hydrofoils[bot.vehicle.id];
    if (hydrofoil?.pilotBotId === bot.id) hydrofoil.pilotBotId = null;
  } else if (bot.vehicle.kind === "tank") {
    const tank = runtime.tanks[bot.vehicle.id];
    if (tank?.driverBotId === bot.id) tank.driverBotId = null;
  } else if (bot.vehicle.kind === "mech") {
    const bm = runtime.mechs[bot.vehicle.id];
    if (bm?.pilotBotId === bot.id) bm.pilotBotId = null;
  } else if (bot.vehicle.kind === "ironman") {
    const suit = runtime.ironMen[bot.vehicle.id];
    if (suit?.pilotBotId === bot.id) {
      suit.pilotBotId = null;
      suit.speed = 0;
      suit.invisible = false;
      suit.poisonAura = false;
      suit.unlimitedShield = false;
      suit.mach40 = false;
    }
  } else if (bot.vehicle.kind === "submarine") {
    const sub = navalFleet.submarines[bot.vehicle.id];
    if (sub?.pilotBotId === bot.id) sub.pilotBotId = null;
  } else if (bot.vehicle.kind === "ship") {
    const ship = navalFleet.vessels[bot.vehicle.id];
    if (ship?.pilotBotId === bot.id) ship.pilotBotId = null;
  } else {
    const vehicle = runtime.vehicles[bot.vehicle.id];
    if (vehicle?.botDriver === bot.id) vehicle.botDriver = null;
  }
  bot.vehicle = null;
  bot.vehicleTime = 0;
}

export function spawnOrRecycleCar(x: number, y: number, z: number, yaw = 0, markDirty = true): Vehicle {
  const spot = findFree(clampMap(x), clampMap(z), 2.3, y);
  let gy = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : groundAt(spot.x, spot.z, y + 4);
  if (currentMap === "naval" && gy < 0.7) gy = Math.max(0.85, y);
  if (currentMap === "sky" && gy < 6) gy = Math.max(SKY_DECK_Y, y);
  const reused = runtime.vehicles.find((v) => v.destroyed);
  if (reused) {
    reused.destroyed = false;
    reused.hp = reused.maxHp;
    reused.x = spot.x; reused.y = gy; reused.z = spot.z;
    reused.yaw = yaw; reused.speed = 0; reused.botDriver = null;
    return reused;
  }
  if (runtime.vehicles.length >= 160) {
    let farCar: Vehicle | null = null;
    let farDist = -1;
    for (const v of runtime.vehicles) {
      if (v.botDriver !== null || runtime.driving === v.id) continue;
      const d = (v.x - runtime.player.x) ** 2 + (v.z - runtime.player.z) ** 2;
      if (d > farDist) { farDist = d; farCar = v; }
    }
    if (farCar) {
      farCar.destroyed = false;
      farCar.hp = farCar.maxHp;
      farCar.x = spot.x; farCar.y = gy; farCar.z = spot.z;
      farCar.yaw = yaw; farCar.speed = 0; farCar.botDriver = null;
      return farCar;
    }
  }
  const car: Vehicle = {
    id: runtime.vehicles.length,
    x: spot.x, y: gy, z: spot.z, yaw, speed: 0,
    hp: 240, maxHp: 240, destroyed: false, botDriver: null,
  };
  runtime.vehicles.push(car);
  if (markDirty) runtime.vehiclesDirty = true;
  return car;
}

export function summonRandomVehicleForBot(bot: Bot, atX = bot.pos.x, atY = bot.pos.y, atZ = bot.pos.z, markDirty = true) {
  bot.inBus = false;
  bot.landed = true;
  bot.vehicleTime = 9999;

  // Check if an intact unoccupied ride is right next to the bot first
  for (const tk of runtime.tanks) {
    if (!tk.destroyed && tk.driverBotId === null && runtime.tank !== tk.id && Math.hypot(tk.x - atX, tk.z - atZ) <= 14) {
      tk.driverBotId = bot.id; bot.vehicle = { kind: "tank", id: tk.id }; bot.pos.set(tk.x, tk.y, tk.z); return;
    }
  }
  for (const car of runtime.vehicles) {
    if (!car.destroyed && car.botDriver === null && runtime.driving !== car.id && Math.hypot(car.x - atX, car.z - atZ) <= 14) {
      car.botDriver = bot.id; bot.vehicle = { kind: "car", id: car.id }; bot.pos.set(car.x, car.y, car.z); return;
    }
  }

  const spot = findFree(clampMap(atX), clampMap(atZ), 2.5, atY);
  let gy = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : groundAt(spot.x, spot.z, atY + 4);
  if (currentMap === "sky" && gy < 6) gy = Math.max(SKY_DECK_Y, atY);
  const inWater = currentMap === "naval" && gy < 0.7;
  const roll = Math.random();

  if (roll < 0.17 || inWater) {
    // Hydrofoil (works on water, land & air!)
    const reused = navalFleet.hydrofoils.find((h) => h.destroyed);
    if (reused) {
      reused.destroyed = false; reused.hp = reused.maxHp; reused.pilotBotId = bot.id;
      reused.x = spot.x; reused.z = spot.z; reused.y = gy + 0.85; reused.yaw = bot.yaw; reused.speed = 26;
      bot.vehicle = { kind: "hydrofoil", id: reused.id }; bot.pos.set(reused.x, reused.y, reused.z);
      return;
    }
    const id = navalFleet.hydrofoils.length;
    navalFleet.hydrofoils.push({
      id, name: `Hydrofoil ${id + 1}`, pilotBotId: bot.id, hp: 380, maxHp: 380, destroyed: false,
      homeX: spot.x, homeZ: spot.z, homeYaw: bot.yaw, x: spot.x, y: gy + 0.85, z: spot.z,
      yaw: bot.yaw, pitch: 0, roll: 0, speed: 26, airborne: false,
    });
    if (markDirty) runtime.vehiclesDirty = true;
    bot.vehicle = { kind: "hydrofoil", id }; bot.pos.set(spot.x, gy + 0.85, spot.z);
    return;
  }

  if (roll < 0.36) {
    // Armored Tank
    const reused = runtime.tanks.find((t) => t.destroyed);
    if (reused) {
      reused.destroyed = false; reused.hp = reused.maxHp; reused.driverBotId = bot.id;
      reused.x = spot.x; reused.y = gy; reused.z = spot.z; reused.yaw = bot.yaw; reused.turretYaw = bot.yaw; reused.speed = 0;
      bot.vehicle = { kind: "tank", id: reused.id }; bot.pos.set(reused.x, reused.y, reused.z);
      return;
    }
    const id = runtime.tanks.length;
    runtime.tanks.push({
      id, name: `Tank ${id + 1}`, hp: 850, maxHp: 850, destroyed: false,
      x: spot.x, y: gy, z: spot.z, yaw: bot.yaw, turretYaw: bot.yaw, speed: 0, fireCd: 0, driverBotId: bot.id,
    });
    if (markDirty) runtime.vehiclesDirty = true;
    bot.vehicle = { kind: "tank", id }; bot.pos.set(spot.x, gy, spot.z);
    return;
  }

  if (roll < 0.45 && runtime.mechs.length < 24) {
    const freeMech = runtime.mechs.find((m) => !m.destroyed && m.pilotBotId === null && runtime.mech !== m.id);
    if (freeMech) {
      freeMech.pilotBotId = bot.id;
      freeMech.x = spot.x; freeMech.y = gy; freeMech.z = spot.z; freeMech.yaw = bot.yaw; freeMech.speed = 0;
      bot.vehicle = { kind: "mech", id: freeMech.id }; bot.pos.set(freeMech.x, freeMech.y, freeMech.z);
      return;
    }
  }

  if (roll < 0.56) {
    // Jet or Helicopter
    const kind: "jet" | "heli" = Math.random() < 0.38 ? "jet" : "heli";
    const airY = Math.max(gy + (kind === "jet" ? 36 : 22), 24);
    const reused = runtime.aircraft.find((a) => a.destroyed && a.kind === kind);
    if (reused) {
      reused.destroyed = false; reused.hp = reused.maxHp; reused.pilotBotId = bot.id;
      reused.x = spot.x; reused.y = airY; reused.z = spot.z; reused.yaw = bot.yaw; reused.speed = kind === "jet" ? 42 : 0;
      bot.vehicle = { kind: "aircraft", id: reused.id }; bot.pos.set(reused.x, reused.y, reused.z);
      return;
    }
    const id = runtime.aircraft.length;
    runtime.aircraft.push({
      id, kind, pilotBotId: bot.id, hp: kind === "jet" ? 500 : 420, maxHp: kind === "jet" ? 500 : 420,
      destroyed: false, nukeCd: 5, gunCd: 0, x: spot.x, y: airY, z: spot.z, yaw: bot.yaw, pitch: 0,
      speed: kind === "jet" ? 42 : 0, home: { x: spot.x, y: gy + 0.5, z: spot.z, yaw: bot.yaw },
    });
    if (markDirty) runtime.vehiclesDirty = true;
    bot.vehicle = { kind: "aircraft", id }; bot.pos.set(spot.x, airY, spot.z);
    return;
  }

  if (roll < 0.64 && runtime.ironMen.length < 36) {
    const id = runtime.ironMen.length;
    const imY = gy + 14;
    runtime.ironMen.push({
      id, name: `Iron Man ${id + 1}`, soloOnly: false, locked: false, pilotBotId: bot.id,
      x: spot.x, y: imY, z: spot.z, yaw: bot.yaw, pitch: 0, speed: 24, mounted: false,
      mach40: false, invisible: false, poisonAura: false, unlimitedShield: false,
      megaNukeCd: 0, carpetDynCd: 0, headMissileCd: 0, omniMissileCd: 0, poisonTick: 0,
    });
    if (markDirty) runtime.vehiclesDirty = true;
    bot.vehicle = { kind: "ironman", id }; bot.pos.set(spot.x, imY, spot.z);
    return;
  }

  // Combat Car fallback
  const car = spawnOrRecycleCar(spot.x, gy, spot.z, bot.yaw, markDirty);
  car.botDriver = bot.id;
  bot.vehicle = { kind: "car", id: car.id };
  bot.pos.set(car.x, car.y, car.z);
}

export function moveVehicleWithBotTo(bot: Bot, destX: number, destY: number, destZ: number): number {
  const onlyVehicles = useGameStore.getState().onlyVehiclesMode;
  if (!bot.vehicle) {
    if (onlyVehicles) summonRandomVehicleForBot(bot, destX, destY, destZ, true);
    else bot.pos.set(destX, destY, destZ);
    return bot.pos.y;
  }
  const kind = bot.vehicle.kind;
  const id = bot.vehicle.id;
  // Boats (ships & submarines) spawn a car and teleport the bot into that car
  if (kind === "ship" || kind === "submarine") {
    releaseBotVehicle(bot);
    const car = spawnOrRecycleCar(destX, destY, destZ, bot.yaw, true);
    car.botDriver = bot.id;
    bot.vehicle = { kind: "car", id: car.id };
    bot.vehicleTime = onlyVehicles ? 9999 : 28;
    bot.pos.set(car.x, car.y, car.z);
    return car.y;
  }
  if (kind === "car") {
    const c = runtime.vehicles[id];
    if (c && !c.destroyed) { c.x = destX; c.y = destY; c.z = destZ; c.speed = 0; bot.pos.set(c.x, c.y, c.z); return c.y; }
  } else if (kind === "tank") {
    const tk = runtime.tanks[id];
    if (tk && !tk.destroyed) { tk.x = destX; tk.y = destY; tk.z = destZ; tk.speed = 0; bot.pos.set(tk.x, tk.y, tk.z); return tk.y; }
  } else if (kind === "mech") {
    const bm = runtime.mechs[id];
    if (bm && !bm.destroyed) { bm.x = destX; bm.y = destY; bm.z = destZ; bm.speed = 0; bot.pos.set(bm.x, bm.y, bm.z); return bm.y; }
  } else if (kind === "hydrofoil") {
    const hf = navalFleet.hydrofoils[id];
    if (hf && !hf.destroyed) { hf.x = destX; hf.y = destY + 0.85; hf.z = destZ; hf.speed = 0; hf.airborne = false; hf.pitch = 0; hf.roll = 0; bot.pos.set(hf.x, hf.y, hf.z); return hf.y; }
  } else if (kind === "aircraft") {
    const ac = runtime.aircraft[id];
    if (ac && !ac.destroyed) {
      const airY = Math.max(destY + (ac.kind === "jet" ? 36 : 20), 22);
      ac.x = destX; ac.y = airY; ac.z = destZ; ac.speed = ac.kind === "jet" ? 42 : 0;
      bot.pos.set(ac.x, airY, ac.z);
      return airY;
    }
  } else if (kind === "ironman") {
    const im = runtime.ironMen[id];
    if (im) {
      const imY = destY + 8;
      im.x = destX; im.y = imY; im.z = destZ; im.speed = 0;
      bot.pos.set(im.x, imY, im.z);
      return imY;
    }
  }
  releaseBotVehicle(bot);
  if (onlyVehicles) summonRandomVehicleForBot(bot, destX, destY, destZ, true);
  else bot.pos.set(destX, destY, destZ);
  return bot.pos.y;
}

export function teleportTeamBotNear(bot: Bot, px: number, py: number, pz: number, indexOffset = 0, count = 1) {
  if (!bot.alive) return;
  bot.inBus = false;
  bot.landed = true;
  const ring = Math.floor(indexOffset / 10);
  const slot = indexOffset % 10;
  const ringCount = Math.min(10, Math.max(1, count - ring * 10));
  const radius = 5.5 + ring * 3.4;
  const ang = (slot / ringCount) * Math.PI * 2 + ring * 0.45 + 0.8;
  const bx = clampMap(px + Math.cos(ang) * radius);
  const bz = clampMap(pz + Math.sin(ang) * radius);
  const baseHint = Math.max(groundAt(px, pz, py + 3), py);
  const free = findFree(bx, bz, 2.0, baseHint);
  let gy = groundAt(free.x, free.z, baseHint + 3);
  if ((currentMap === "mega" && isInMegaLava(free.x, gy, free.z)) || (currentMap === "sky" && gy < 6)) {
    free.x = px;
    free.z = pz;
    gy = Math.max(groundAt(px, pz, py + 3), py);
  }
  moveVehicleWithBotTo(bot, free.x, gy, free.z);
  bot.dest.set(free.x, gy, free.z);
  bot.target = -1;
}

export function releaseAllyVehicle(ally: AllyBot) {
  if (!ally.vehicle) return;
  const tag = allyDriverTag(ally.id);
  if (ally.vehicle.kind === "car") {
    const v = runtime.vehicles[ally.vehicle.id];
    if (v && v.botDriver === tag) v.botDriver = null;
  } else if (ally.vehicle.kind === "tank") {
    const tk = runtime.tanks[ally.vehicle.id];
    if (tk && tk.driverBotId === tag) tk.driverBotId = null;
  } else if (ally.vehicle.kind === "mech") {
    const bm = runtime.mechs[ally.vehicle.id];
    if (bm && bm.pilotBotId === tag) bm.pilotBotId = null;
  } else if (ally.vehicle.kind === "hydrofoil") {
    const hf = navalFleet.hydrofoils[ally.vehicle.id];
    if (hf && hf.pilotBotId === tag) hf.pilotBotId = null;
  } else if (ally.vehicle.kind === "aircraft") {
    const ac = runtime.aircraft[ally.vehicle.id];
    if (ac && ac.pilotBotId === tag) ac.pilotBotId = null;
  } else if (ally.vehicle.kind === "ironman") {
    const im = runtime.ironMen[ally.vehicle.id];
    if (im && im.pilotBotId === tag) {
      im.pilotBotId = null;
      im.speed = 0;
      im.poisonAura = false;
    }
  }
  ally.vehicle = null;
  ally.vehicleTime = 0;
}

export function teleportAllyNear(ally: AllyBot, px: number, py: number, pz: number, indexOffset = ally.id, count = Math.max(1, runtime.allies.length)) {
  if (!ally.alive) return;
  ally.inBus = false;
  ally.landed = true;
  const ang = (indexOffset / Math.max(1, count)) * Math.PI * 2 + 0.8;
  const ax = clampMap(px + Math.cos(ang) * 5.2);
  const az = clampMap(pz + Math.sin(ang) * 5.2);
  const baseHint = Math.max(groundOrDeckAt(px, pz, py + 4), py);
  const free = findFree(ax, az, 1.8, baseHint);
  const scTp = runtime.skyCarrier;
  if (scTp.active && baseHint >= scTp.y + scTp.deckY - 6) {
    const cosY = Math.cos(scTp.yaw);
    const sinY = Math.sin(scTp.yaw);
    const dx = free.x - scTp.x;
    const dz = free.z - scTp.z;
    const lx = THREE.MathUtils.clamp(dx * cosY - dz * sinY, -(scTp.deckW * 0.5 - 3), scTp.deckW * 0.5 - 3);
    const lz = THREE.MathUtils.clamp(dx * sinY + dz * cosY, -(scTp.deckL * 0.5 - 3), scTp.deckL * 0.5 - 3);
    free.x = scTp.x + lx * cosY + lz * sinY;
    free.z = scTp.z - lx * sinY + lz * cosY;
  }
  let gy = groundOrDeckAt(free.x, free.z, baseHint + 4);
  if ((currentMap === "mega" && isInMegaLava(free.x, gy, free.z)) || (currentMap === "sky" && gy < 6)) {
    free.x = px;
    free.z = pz;
    gy = Math.max(groundOrDeckAt(px, pz, py + 4), py);
  }
  const onlyVehicles = useGameStore.getState().onlyVehiclesMode;
  if (ally.vehicle) {
    const k = ally.vehicle.kind;
    const vid = ally.vehicle.id;
    if (k === "car") {
      const c = runtime.vehicles[vid];
      if (c && !c.destroyed) { c.x = free.x; c.y = gy; c.z = free.z; c.speed = 0; ally.pos.set(c.x, c.y, c.z); ally.dest.set(c.x, c.y, c.z); ally.targetBotId = -1; return; }
    } else if (k === "tank") {
      const tk = runtime.tanks[vid];
      if (tk && !tk.destroyed) { tk.x = free.x; tk.y = gy; tk.z = free.z; tk.speed = 0; ally.pos.set(tk.x, tk.y, tk.z); ally.dest.set(tk.x, tk.y, tk.z); ally.targetBotId = -1; return; }
    } else if (k === "hydrofoil") {
      const hf = navalFleet.hydrofoils[vid];
      if (hf && !hf.destroyed) { hf.x = free.x; hf.y = gy + 0.85; hf.z = free.z; hf.speed = 0; hf.airborne = false; ally.pos.set(hf.x, hf.y, hf.z); ally.dest.set(hf.x, hf.y, hf.z); ally.targetBotId = -1; return; }
    } else if (k === "aircraft") {
      const ac = runtime.aircraft[vid];
      if (ac && !ac.destroyed) { const airY = Math.max(gy + (ac.kind === "jet" ? 36 : 20), 22); ac.x = free.x; ac.y = airY; ac.z = free.z; ally.pos.set(ac.x, airY, ac.z); ally.dest.set(ac.x, gy, ac.z); ally.targetBotId = -1; return; }
    } else if (k === "ironman") {
      const im = runtime.ironMen[vid];
      if (im) { im.x = free.x; im.y = gy + 8; im.z = free.z; ally.pos.set(im.x, im.y, im.z); ally.dest.set(im.x, gy, im.z); ally.targetBotId = -1; return; }
    }
    releaseAllyVehicle(ally);
  }
  if (onlyVehicles) {
    const car = spawnOrRecycleCar(free.x, gy, free.z, ally.yaw, true);
    car.botDriver = allyDriverTag(ally.id);
    ally.vehicle = { kind: "car", id: car.id };
    ally.vehicleTime = 9999;
    ally.pos.set(car.x, car.y, car.z);
  } else {
    ally.pos.set(free.x, gy, free.z);
  }
  ally.dest.set(free.x, gy, free.z);
  ally.targetBotId = -1;
}

export function syncAlliesToPlayer(px: number, py: number, pz: number): number {
  let summoned = 0;
  for (let i = 0; i < runtime.allies.length; i++) {
    const a = runtime.allies[i]!;
    if (!a.alive) continue;
    teleportAllyNear(a, px, py, pz, i, runtime.allies.length);
    summoned++;
  }
  const store = useGameStore.getState();
  if (store.battleMode === "team") {
    const tribeBots = runtime.bots.filter((b) => b.alive && b.team === store.playerTeam);
    for (let i = 0; i < tribeBots.length; i++) {
      teleportTeamBotNear(tribeBots[i]!, px, py, pz, i, tribeBots.length);
      summoned++;
    }
  }
  useGameStore.setState({
    allyStatus: runtime.allies.map((a) => ({
      id: a.id,
      name: a.name,
      health: a.health,
      maxHealth: a.maxHealth,
      alive: a.alive,
      revivesLeft: a.revivesLeft,
    })),
  });
  return summoned;
}

export function detonateRocket(
  x: number,
  y: number,
  z: number,
  shooterBotId: number | null,
  shooterAllyId: number | null,
  playerPos: THREE.Vector3,
  playerHeight: number,
  inVehicle: boolean,
  playing: boolean,
  shooterMechId: number | null = null,
) {
  const ROCKET_RADIUS = 18;
  const store = useGameStore.getState();
  const byPlayerOrAlly = shooterBotId === null;
  runtime.dynamiteBlasts.push({ x, y, z, life: 1.05 });
  sound.explosion("dynamite", Math.hypot(x - playerPos.x, z - playerPos.z));
  applyMapExplosion(x, y, z, 11, "dynamite");

  const atkTeam = attackerTeamForTag(shooterBotId ?? shooterAllyId);
  for (const b of runtime.bots) {
    if (!b.alive || !isHostileToBot(b, atkTeam)) continue;
    const dist = Math.hypot(b.pos.x - x, b.pos.y + 1 - y, b.pos.z - z);
    if (dist <= ROCKET_RADIUS) {
      const dmg = Math.round(230 * (1 - (dist / (ROCKET_RADIUS + 4)) * 0.6));
      if (byPlayerOrAlly) {
        store.recordDamageDealt(dmg);
        sound.hitmarker(false);
        store.markHit();
      }
      if (hurtBot(b, dmg)) {
        if (shooterBotId === null && shooterAllyId === null) {
          store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader, omegaWeapon: b.omegaWeapon });
        } else if (shooterAllyId !== null) {
          const ally = runtime.allies[shooterAllyId];
          if (ally) ally.kills++;
          store.pushFeed(`✚ ${ally?.name ?? "Ally"} rocketed ${b.name}`);
          useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
        } else {
          const kBot = runtime.bots[shooterBotId!];
          if (kBot) {
            kBot.kills++;
            if (kBot.isLeader) kBot.leaderCredits = (kBot.leaderCredits ?? 0) + 50;
          }
          store.pushFeed(`${kBot?.name ?? "Bot"} rocketed ${b.name}`);
        }
      }
    }
  }
  for (const c of runtime.vehicles) {
    if (!c.destroyed && Math.hypot(c.x - x, c.y - y, c.z - z) <= ROCKET_RADIUS) damageVehicle("car", c.id, 260, byPlayerOrAlly);
  }
  for (const tk of runtime.tanks) {
    if (tk.destroyed) continue;
    if ((shooterBotId === null && runtime.tank === tk.id) || (shooterBotId !== null && tk.driverBotId === shooterBotId)) continue;
    if (Math.hypot(tk.x - x, tk.y - y, tk.z - z) <= ROCKET_RADIUS) damageVehicle("tank", tk.id, 260, byPlayerOrAlly);
  }
  for (const bm of runtime.mechs) {
    if (bm.destroyed) continue;
    if (bm.id === shooterMechId || (shooterBotId === null && runtime.mech === bm.id) || (shooterBotId !== null && bm.pilotBotId === shooterBotId)) continue;
    if (Math.hypot(bm.x - x, bm.y - y, bm.z - z) <= ROCKET_RADIUS) damageVehicle("mech", bm.id, 260, byPlayerOrAlly);
  }
  if (byPlayerOrAlly && runtime.skyCarrier.active) {
    const sc = runtime.skyCarrier;
    for (const tur of sc.aaTurrets) {
      if (!tur.destroyed && Math.hypot(sc.x + tur.lx - x, sc.y + sc.deckY + 2.8 - y, sc.z + tur.lz - z) <= ROCKET_RADIUS + 4) {
        damageCarrierTurret(tur.id, 240);
      }
    }
    if (!sc.vaultOpened) {
      const scScale = sc.scale || 1;
      const vx = sc.x + Math.sin(sc.yaw) * 30 * scScale;
      const vz = sc.z + Math.cos(sc.yaw) * 30 * scScale;
      if (Math.hypot(vx - x, sc.y + 6.2 * scScale - y, vz - z) <= ROCKET_RADIUS + 5 * scScale) {
        damageSkyCarrierVault(240);
      }
    }
  }
  for (const hf of navalFleet.hydrofoils) {
    if (!hf.destroyed && Math.hypot(hf.x - x, hf.y - y, hf.z - z) <= ROCKET_RADIUS) damageVehicle("hydrofoil", hf.id, 260, byPlayerOrAlly);
  }
  for (const ac of runtime.aircraft) {
    if (!ac.destroyed && Math.hypot(ac.x - x, ac.y - y, ac.z - z) <= ROCKET_RADIUS) damageVehicle("aircraft", ac.id, 260, byPlayerOrAlly);
  }
  if (runtime.titanMech.active && !runtime.titanMech.defeated && shooterBotId !== -1) {
    if (distToGalactus(x, y, z) <= ROCKET_RADIUS + 4) {
      hurtTitanMech(320, byPlayerOrAlly);
    }
  }
  for (const d of runtime.dynamites) {
    if (!d.exploded && Math.hypot(d.x - x, d.y - y, d.z - z) <= 13) {
      detonateDynamite(d, shooterBotId, playerPos, playerHeight, inVehicle, playing);
      break;
    }
  }
  if (shooterBotId !== null && allyIdFromTag(shooterBotId) === null && shooterAllyId === null) {
    damageAlliesInRadius(x, y, z, ROCKET_RADIUS, 120, runtime.bots[shooterBotId]?.name);
  }
  if (playing && shooterAllyId === null && !(shooterBotId === null && runtime.mech >= 0)) {
    const dp = Math.hypot(playerPos.x - x, playerHeight + 1 - y, playerPos.z - z);
    if (dp <= ROCKET_RADIUS) {
      const raw = Math.round(95 * (1 - dp / (ROCKET_RADIUS + 4)));
      const dmg = runtime.tank >= 0 ? Math.round(raw * 0.45) : inVehicle ? Math.round(raw * 0.7) : raw;
      if (dmg > 0) store.damage(dmg);
    }
  }
}

export function hurtBot(bot: Bot, n: number): boolean {
  if (!bot.alive) return false;
  bot.lastHurtAt = runtime.clock;
  const abs = Math.min(bot.shield, n);
  bot.shield -= abs;
  bot.health -= n - abs;
  if (bot.health <= 0) {
    bot.alive = false;
    bot.dying = 0;
    const store = useGameStore.getState();
    if (store.tpRequest?.botId === bot.id) {
      useGameStore.setState({ tpRequest: null });
    }
    if (runtime.omegaCrown.active && runtime.omegaCrown.holderKind === "bot" && runtime.omegaCrown.holderBotId === bot.id) {
      const cy = Math.max(0, groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 4));
      runtime.omegaCrown.holderKind = "none";
      runtime.omegaCrown.holderBotId = -1;
      runtime.omegaCrown.x = bot.pos.x;
      runtime.omegaCrown.y = cy;
      runtime.omegaCrown.z = bot.pos.z;
      runtime.omegaCrown.botPickCd = 1.8;
      addShockwave(bot.pos.x, cy + 0.3, bot.pos.z, 18, "#facc15", 0.7);
      sound.bossAlert();
      store.pushFeed(`👑 ${bot.name} FELL! The Omega Crown is dropped & up for grabs!`);
    }
    return true;
  }
  return false;
}

export function tickOmegaCrown(dt: number, matchActive: boolean) {
  const store = useGameStore.getState();
  const cr = runtime.omegaCrown;
  if (!cr.active || store.battleMode !== "juggernaut" || !matchActive) return;

  cr.botPickCd = Math.max(0, cr.botPickCd - dt);
  if (store.kills > cr.lastPlayerKills) {
    const dk = store.kills - cr.lastPlayerKills;
    cr.lastPlayerKills = store.kills;
    if (cr.holderKind === "player") {
      cr.playerScore = Math.min(CROWN_TARGET_SCORE, cr.playerScore + dk * 15);
      useGameStore.setState({
        health: Math.min(100, store.health + dk * 20),
        shield: Math.min(100, store.shield + dk * 20),
      });
    }
  }

  if (cr.holderKind === "none") {
    const pDist = Math.hypot(runtime.player.x - cr.x, runtime.player.z - cr.z);
    if (pDist < 4.5 && Math.abs(runtime.altitude - cr.y) < 6) {
      cr.holderKind = "player";
      cr.holderBotId = -1;
      store.grantSpecialWeapon("blackhole", "Omega Crown");
      store.grantSpecialWeapon("omegaLaser", "Omega Crown");
      store.grantSpecialWeapon("katana", "Omega Crown");
      store.grantSpecialWeapon("swarm", "Omega Crown");
      useGameStore.setState({ health: 100, shield: 100, crownHolderPower: true });
      addShockwave(cr.x, cr.y + 0.3, cr.z, 16, "#facc15", 0.65);
      addCameraShake(0.25);
      sound.bossAlert();
      store.pushFeed(`👑 YOU CLAIMED THE OMEGA CROWN! Reach ${CROWN_TARGET_SCORE} pts while everyone hunts you!`);
    } else if (cr.botPickCd <= 0) {
      for (const b of runtime.bots) {
        if (!b.alive || !b.landed) continue;
        if (Math.hypot(b.pos.x - cr.x, b.pos.z - cr.z) < 4.8 && Math.abs(b.pos.y - cr.y) < 6) {
          cr.holderKind = "bot";
          cr.holderBotId = b.id;
          b.isBoss = true;
          b.maxHealth = Math.max(b.maxHealth, 1200);
          b.health = b.maxHealth;
          b.maxShield = Math.max(b.maxShield, 500);
          b.shield = b.maxShield;
          if (!b.omegaWeapon) b.omegaWeapon = OMEGA_WEAPON_KINDS[b.id % OMEGA_WEAPON_KINDS.length];
          addShockwave(b.pos.x, b.pos.y + 0.3, b.pos.z, 16, "#facc15", 0.65);
          sound.bossAlert();
          store.pushFeed(`👑 ${b.name} claimed the OMEGA CROWN! Hunt them down!`);
          break;
        }
      }
    }
  } else if (cr.holderKind === "player") {
    cr.x = runtime.player.x;
    cr.y = runtime.altitude;
    cr.z = runtime.player.z;
    cr.playerScore = Math.min(CROWN_TARGET_SCORE, cr.playerScore + 3 * dt);
    if (cr.playerScore >= CROWN_TARGET_SCORE) {
      sound.matchResult(true);
      store.recordCareerEnd(true);
      useGameStore.setState({ phase: "won", alive: 1 });
      return;
    }
  } else if (cr.holderKind === "bot") {
    const hb = runtime.bots[cr.holderBotId];
    if (!hb || !hb.alive) {
      cr.holderKind = "none";
      cr.holderBotId = -1;
      cr.botPickCd = 1.8;
    } else {
      cr.x = hb.pos.x;
      cr.y = hb.pos.y;
      cr.z = hb.pos.z;
      cr.bestBotName = hb.name;
      cr.botScore = Math.min(CROWN_TARGET_SCORE, cr.botScore + 4.5 * dt);
      if (cr.botScore >= CROWN_TARGET_SCORE) {
        sound.matchResult(false);
        store.recordCareerEnd(false);
        store.pushFeed(`👑 ${hb.name} reached ${CROWN_TARGET_SCORE} Crown Points!`);
        useGameStore.setState({ phase: "dead" });
        return;
      }
    }
  }

  cr.hudAccum += dt;
  if (cr.hudAccum >= 0.2) {
    cr.hudAccum = 0;
    const holderName =
      cr.holderKind === "player"
        ? "YOU"
        : cr.holderKind === "bot"
          ? (runtime.bots[cr.holderBotId]?.name ?? cr.bestBotName ?? "Bot Juggernaut")
          : "Unclaimed";
    useGameStore.setState({
      crownHolderPower: cr.holderKind === "player",
      crownState: {
        holderKind: cr.holderKind,
        holderName,
        holderId: cr.holderBotId,
        x: cr.x,
        y: cr.y,
        z: cr.z,
        playerScore: Math.floor(cr.playerScore),
        botTopScore: Math.floor(cr.botScore),
        targetScore: CROWN_TARGET_SCORE,
      },
    });
  }
}

export function hurtAlly(ally: AllyBot, n: number, killerLabel?: string): boolean {
  if (!ally.alive || n <= 0) return false;
  ally.lastHurtAt = runtime.clock;
  const abs = Math.min(ally.shield, n);
  ally.shield -= abs;
  ally.health -= n - abs;
  if (ally.health <= 0) {
    ally.health = 0;
    ally.alive = false;
    ally.dying = 0;
    const store = useGameStore.getState();
    store.pushFeed(`✖ Squadmate ${ally.name} was eliminated${killerLabel ? ` by ${killerLabel}` : ""}`);
    useGameStore.setState({
      tpRequest: store.tpRequest?.allyId === ally.id ? null : store.tpRequest,
      allyStatus: runtime.allies.map((a) => ({
        id: a.id,
        name: a.name,
        health: a.health,
        maxHealth: a.maxHealth,
        alive: a.alive,
        revivesLeft: a.revivesLeft,
      })),
    });
    return true;
  }
  return false;
}

export function damageAlliesInRadius(
  x: number,
  y: number,
  z: number,
  radius: number,
  maxDmg: number,
  killerLabel?: string,
  falloff = true,
) {
  for (const ally of runtime.allies) {
    if (!ally.alive) continue;
    const dist = Math.hypot(ally.pos.x - x, ally.pos.y + 1 - y, ally.pos.z - z);
    if (dist <= radius) {
      const dmg = falloff ? Math.round(maxDmg * (1 - (dist / (radius + 4)) * 0.55)) : maxDmg;
      hurtAlly(ally, dmg, killerLabel);
    }
  }
}

export function mountPlayerInBestVehicle(
  px: number,
  py: number,
  pz: number,
  pickRandom = false,
): { x: number; y: number; z: number; yaw: number } {
  const candidates: { kind: "tank" | "mech" | "hydrofoil" | "aircraft" | "ironman" | "car"; id: number; d: number }[] = [];
  for (const bm of runtime.mechs) {
    if (bm.destroyed || bm.pilotBotId !== null) continue;
    candidates.push({ kind: "mech", id: bm.id, d: Math.hypot(bm.x - px, bm.z - pz) });
  }
  for (const tk of runtime.tanks) {
    if (tk.destroyed || tk.driverBotId !== null) continue;
    candidates.push({ kind: "tank", id: tk.id, d: Math.hypot(tk.x - px, tk.z - pz) });
  }
  for (const hf of navalFleet.hydrofoils) {
    if (hf.destroyed || hf.pilotBotId !== null) continue;
    candidates.push({ kind: "hydrofoil", id: hf.id, d: Math.hypot(hf.x - px, hf.z - pz) });
  }
  for (const ac of runtime.aircraft) {
    if (ac.destroyed || ac.pilotBotId !== null) continue;
    candidates.push({ kind: "aircraft", id: ac.id, d: Math.hypot(ac.x - px, ac.z - pz) });
  }
  for (const im of runtime.ironMen) {
    if (im.locked || im.mounted || im.pilotBotId !== null) continue;
    candidates.push({ kind: "ironman", id: im.id, d: Math.hypot(im.x - px, im.z - pz) });
  }
  for (const car of runtime.vehicles) {
    if (car.destroyed || car.botDriver !== null) continue;
    candidates.push({ kind: "car", id: car.id, d: Math.hypot(car.x - px, car.z - pz) });
  }

  let chosen = pickRandom && candidates.length > 0
    ? candidates[Math.floor(Math.random() * Math.min(candidates.length, 16))]!
    : candidates.sort((a, b) => a.d - b.d).find((c) => c.d <= 280);

  if (!chosen) {
    const safeHint = Math.max(py, currentMap === "naval" ? 25 : currentMap === "mega" ? 45 : currentMap === "sky" ? SKY_DECK_Y + 4 : 0);
    const spot = findFree(clampMap(px + 2), clampMap(pz + 2), 2.5, safeHint);
    let gy = currentMap === "naval" ? Math.max(0.8, groundAt(spot.x, spot.z, 25)) : currentMap === "mega" ? groundAt(spot.x, spot.z, 60) : groundAt(spot.x, spot.z, safeHint + 4);
    if (currentMap === "sky" && gy < 6) gy = SKY_DECK_Y;
    const destroyedSlot = runtime.vehicles.find((v) => v.destroyed);
    if (destroyedSlot) {
      destroyedSlot.destroyed = false;
      destroyedSlot.hp = destroyedSlot.maxHp;
      destroyedSlot.x = spot.x; destroyedSlot.y = gy; destroyedSlot.z = spot.z;
      destroyedSlot.speed = 0; destroyedSlot.botDriver = null;
      chosen = { kind: "car", id: destroyedSlot.id, d: 0 };
    } else {
      const nc: Vehicle = {
        id: runtime.vehicles.length,
        x: spot.x, y: gy, z: spot.z, yaw: 0, speed: 0,
        hp: 260, maxHp: 260, destroyed: false, botDriver: null,
      };
      runtime.vehicles.push(nc);
      chosen = { kind: "car", id: nc.id, d: 0 };
    }
  }

  runtime.driving = -1; runtime.tank = -1; runtime.mech = -1; runtime.piloting = -1; runtime.hydrofoil = -1;
  runtime.sub = -1; runtime.vessel = -1; runtime.mooredShip = -1; runtime.riding = -1; runtime.ridingTrain = -1;
  runtime.ironManMounted = false;

  if (chosen.kind === "mech") {
    const bm = runtime.mechs[chosen.id]!;
    runtime.mech = bm.id;
    sound.vehicleMount("ironman");
    runtime.player.set(bm.x, bm.y, bm.z);
    useGameStore.setState({ vehicleHp: bm.hp, vehicleMaxHp: bm.maxHp, vehicleName: bm.name, inIronMan: false, dynamiteSelected: false });
    return { x: bm.x, y: bm.y, z: bm.z, yaw: bm.yaw };
  }
  if (chosen.kind === "tank") {
    const tk = runtime.tanks[chosen.id]!;
    runtime.tank = tk.id;
    sound.vehicleMount("tank");
    runtime.player.set(tk.x, tk.y, tk.z);
    useGameStore.setState({ vehicleHp: tk.hp, vehicleMaxHp: tk.maxHp, vehicleName: tk.name, inIronMan: false, dynamiteSelected: false });
    return { x: tk.x, y: tk.y, z: tk.z, yaw: tk.turretYaw };
  }
  if (chosen.kind === "hydrofoil") {
    const hf = navalFleet.hydrofoils[chosen.id]!;
    runtime.hydrofoil = hf.id;
    sound.vehicleMount("jet");
    runtime.player.set(hf.x, hf.y, hf.z);
    useGameStore.setState({ vehicleHp: hf.hp, vehicleMaxHp: hf.maxHp, vehicleName: hf.name, inIronMan: false, dynamiteSelected: false });
    return { x: hf.x, y: hf.y, z: hf.z, yaw: hf.yaw };
  }
  if (chosen.kind === "aircraft") {
    const ac = runtime.aircraft[chosen.id]!;
    runtime.piloting = ac.id;
    ac.y = Math.max(ac.y, ac.kind === "jet" ? 42 : 24);
    ac.speed = ac.kind === "jet" ? 55 : 0;
    sound.vehicleMount(ac.kind === "jet" ? "jet" : "heli");
    runtime.player.set(ac.x, ac.y, ac.z);
    useGameStore.setState({
      vehicleHp: ac.hp, vehicleMaxHp: ac.maxHp,
      vehicleName: ac.kind === "jet" ? `Fighter Jet ${ac.id + 1}` : `Helicopter ${ac.id + 1}`,
      inIronMan: false, dynamiteSelected: false,
    });
    return { x: ac.x, y: ac.y, z: ac.z, yaw: ac.yaw };
  }
  if (chosen.kind === "ironman") {
    const im = runtime.ironMen[chosen.id]!;
    im.mounted = true;
    runtime.ironManIdx = im.id;
    runtime.ironMan = im;
    runtime.ironManMounted = true;
    sound.vehicleMount("ironman");
    runtime.player.set(im.x, im.y, im.z);
    useGameStore.setState({
      inIronMan: true, ironManInvisible: im.invisible, ironManMach40: im.mach40,
      ironManPoison: im.poisonAura, ironManShield: im.unlimitedShield, dynamiteSelected: false,
      vehicleHp: 0, vehicleMaxHp: 0, vehicleName: null,
    });
    return { x: im.x, y: im.y, z: im.z, yaw: im.yaw };
  }
  const car = runtime.vehicles[chosen.id]!;
  runtime.driving = car.id;
  sound.vehicleMount("car");
  runtime.player.set(car.x, car.y, car.z);
  useGameStore.setState({ vehicleHp: car.hp, vehicleMaxHp: car.maxHp, vehicleName: `Car ${car.id + 1}`, inIronMan: false, dynamiteSelected: false });
  return { x: car.x, y: car.y, z: car.z, yaw: car.yaw };
}

export function damageVehicle(
  kind: "car" | "aircraft" | "hydrofoil" | "tank" | "mech",
  id: number,
  amount: number,
  byPlayer: boolean,
): boolean {
  const store = useGameStore.getState();
  const isPlayerRide =
    (kind === "car" && runtime.driving === id) ||
    (kind === "aircraft" && runtime.piloting === id) ||
    (kind === "hydrofoil" && runtime.hydrofoil === id) ||
    (kind === "tank" && runtime.tank === id) ||
    (kind === "mech" && runtime.mech === id);
  if (isPlayerRide && runtime.clock < runtime.vehShieldUntil) {
    sound.hurt(true);
    return false;
  }
  let vx = 0, vy = 0, vz = 0;
  let destroyed = false;
  let hp = 0;
  let maxHp = 1;
  let label = "Vehicle";
  let pilotBotId: number | null = null;
  let playerInside = false;

  if (kind === "car") {
    const v = runtime.vehicles[id];
    if (!v || v.destroyed || (byPlayer && allyIdFromTag(v.botDriver) !== null)) return false;
    v.hp = Math.max(0, v.hp - amount);
    hp = v.hp; maxHp = v.maxHp; label = `Car ${id + 1}`;
    vx = v.x; vy = v.y; vz = v.z;
    playerInside = runtime.driving === id;
    if (v.hp <= 0) {
      v.destroyed = true; v.speed = 0; destroyed = true;
      pilotBotId = v.botDriver; v.botDriver = null;
      if (playerInside) runtime.driving = -1;
    }
  } else if (kind === "aircraft") {
    const a = runtime.aircraft[id];
    if (!a || a.destroyed || (byPlayer && allyIdFromTag(a.pilotBotId) !== null)) return false;
    a.hp = Math.max(0, a.hp - amount);
    hp = a.hp; maxHp = a.maxHp; label = a.kind === "jet" ? `Fighter Jet ${id + 1}` : `Helicopter ${id + 1}`;
    vx = a.x; vy = a.y; vz = a.z;
    playerInside = runtime.piloting === id;
    if (a.hp <= 0) {
      a.destroyed = true; a.speed = 0; destroyed = true;
      pilotBotId = a.pilotBotId; a.pilotBotId = null;
      if (playerInside) runtime.piloting = -1;
    }
  } else if (kind === "hydrofoil") {
    const hf = navalFleet.hydrofoils[id];
    if (!hf || hf.destroyed || (byPlayer && allyIdFromTag(hf.pilotBotId) !== null)) return false;
    hf.hp = Math.max(0, hf.hp - amount);
    hp = hf.hp; maxHp = hf.maxHp; label = hf.name;
    vx = hf.x; vy = hf.y; vz = hf.z;
    playerInside = runtime.hydrofoil === id;
    if (hf.hp <= 0) {
      hf.destroyed = true; hf.speed = 0; destroyed = true;
      pilotBotId = hf.pilotBotId; hf.pilotBotId = null;
      if (playerInside) runtime.hydrofoil = -1;
    }
  } else if (kind === "mech") {
    const bm = runtime.mechs[id];
    if (!bm || bm.destroyed || (byPlayer && allyIdFromTag(bm.pilotBotId) !== null)) return false;
    bm.hp = Math.max(0, bm.hp - amount);
    hp = bm.hp; maxHp = bm.maxHp; label = bm.name;
    vx = bm.x; vy = bm.y; vz = bm.z;
    playerInside = runtime.mech === id;
    if (bm.hp <= 0) {
      bm.destroyed = true; bm.speed = 0; destroyed = true;
      pilotBotId = bm.pilotBotId; bm.pilotBotId = null;
      if (playerInside) runtime.mech = -1;
    }
  } else {
    const tk = runtime.tanks[id];
    if (!tk || tk.destroyed || (byPlayer && allyIdFromTag(tk.driverBotId) !== null)) return false;
    tk.hp = Math.max(0, tk.hp - amount);
    hp = tk.hp; maxHp = tk.maxHp; label = tk.name;
    vx = tk.x; vy = tk.y; vz = tk.z;
    playerInside = runtime.tank === id;
    if (tk.hp <= 0) {
      tk.destroyed = true; tk.speed = 0; destroyed = true;
      pilotBotId = tk.driverBotId; tk.driverBotId = null;
      if (playerInside) runtime.tank = -1;
    }
  }

  if (byPlayer) {
    store.recordDamageDealt(amount);
    sound.hitmarker(false);
    store.markHit();
  }
  if (playerInside) {
    useGameStore.setState({ vehicleHp: hp, vehicleMaxHp: maxHp, vehicleName: destroyed ? null : label });
  }
  if (!destroyed) return false;

  runtime.dynamiteBlasts.push({ x: vx, y: vy + 1, z: vz, life: 1.05 });
  sound.vehicleExplode(Math.hypot(vx - runtime.player.x, vz - runtime.player.z));

  if (playerInside) {
    if (store.onlyVehiclesMode) {
      useGameStore.setState({ prompt: null, vehicleHp: 0, vehicleMaxHp: 0, vehicleName: null });
      store.damage(40);
      if (useGameStore.getState().phase === "playing") {
        mountPlayerInBestVehicle(vx, vy, vz, false);
        store.pushFeed(`💥 ${label} destroyed! Auto-deployed into emergency vehicle!`);
      }
    } else {
      const baseY = currentMap === "naval" ? groundAt(vx + 3, vz, vy + 5) : 0;
      const spot = findFree(vx + 3, vz, 0.8, baseY);
      runtime.player.set(spot.x, 0, spot.z);
      useGameStore.setState({ prompt: null, vehicleHp: 0, vehicleMaxHp: 0, vehicleName: null });
      store.damage(65);
    }
  }
  if (pilotBotId !== null) {
    const allyId = allyIdFromTag(pilotBotId);
    if (allyId !== null) {
      const ally = runtime.allies[allyId];
      if (ally && ally.alive) {
        ally.vehicle = null;
        ally.vehicleTime = 0;
        if (!byPlayer) hurtAlly(ally, 160, `${label} explosion`);
      }
    } else if (pilotBotId >= 0) {
      const bot = runtime.bots[pilotBotId];
      if (bot && bot.alive) {
        bot.vehicle = null;
        bot.vehicleTime = 0;
        if (hurtBot(bot, 320)) {
          if (byPlayer) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader, omegaWeapon: bot.omegaWeapon });
          else store.pushFeed(`${bot.name} blew up in ${label}`);
        }
      }
    }
  }
  if (byPlayer) store.recordVehicleDestroyed(label);
  else store.pushFeed(`${label} exploded!`);
  return true;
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

const MAX_RUBBLE = 650;
const MAX_CRACKS = 220;
const MAX_DEBRIS_FX = 180;

export function applyMapExplosion(
  x: number,
  y: number,
  z: number,
  radius: number,
  power: "dynamite" | "nuke" | "mega",
  bumpVersion = true,
) {
  const { broken, craterY } = breakWorldAt(x, y, z, radius);
  const defaultColor = currentMap === "backrooms" ? "#c2b36e" : currentMap === "naval" ? "#7a7f85" : currentMap === "sky" ? "#64748b" : "#4b5563";
  addShockwave(x, Math.max(craterY + 0.3, y), z, power === "mega" ? 36 : power === "nuke" ? 24 : 11, power === "mega" ? "#ec4899" : power === "nuke" ? "#f97316" : "#fb923c", power === "mega" ? 0.8 : 0.55);
  const distToPl = Math.hypot(x - runtime.player.x, z - runtime.player.z);
  if (distToPl < (power === "mega" ? 220 : power === "nuke" ? 130 : 48)) {
    addCameraShake(power === "mega" ? 0.72 : power === "nuke" ? 0.45 : Math.max(0.08, (1 - distToPl / 48) * 0.28));
  }

  runtime.cracks.push({
    x: clampMap(x),
    y: craterY,
    z: clampMap(z),
    radius: power === "mega" ? 26 : power === "nuke" ? 16 : 7.5,
    rot: Math.random() * Math.PI * 2,
  });
  while (runtime.cracks.length > MAX_CRACKS) runtime.cracks.shift();

  const rubbleCount =
    broken.length > 0
      ? Math.min(power === "dynamite" ? 8 : 14, 3 + Math.ceil(broken.length * 0.65))
      : power === "dynamite"
        ? 4
        : 7;

  for (let i = 0; i < rubbleCount; i++) {
    const sample = broken[i % Math.max(1, broken.length)];
    const spread = power === "mega" ? 36 : power === "nuke" ? 22 : 9.5;
    const ang = (i / rubbleCount) * Math.PI * 2 + Math.random() * 0.8;
    const dist = 1.6 + Math.random() * spread;
    const rx = clampMap((sample && i < broken.length ? (sample.x + x) * 0.5 : x) + Math.cos(ang) * dist);
    const rz = clampMap((sample && i < broken.length ? (sample.z + z) * 0.5 : z) + Math.sin(ang) * dist);
    const ry0 = groundAt(rx, rz, craterY + 3.5);
    const w = 1.15 + Math.random() * 1.45;
    const d = 1.15 + Math.random() * 1.45;
    const h = i % 2 === 0 ? 0.45 + Math.random() * 0.24 : 0.88 + Math.random() * 0.52;
    const color = sample?.color ?? defaultColor;
    const box: Box = { x: rx, z: rz, w, d, h, y0: ry0, kind: "rock", color, g: 0, visual: false };
    addDynamicBox(box);
    runtime.rubble.push({
      x: rx,
      y0: ry0,
      z: rz,
      w,
      h,
      d,
      rotY: Math.random() * Math.PI * 2,
      tiltX: (Math.random() - 0.5) * 0.35,
      tiltZ: (Math.random() - 0.5) * 0.35,
      color,
      box,
    });
    while (runtime.rubble.length > MAX_RUBBLE) {
      const oldest = runtime.rubble.shift();
      if (oldest) removeDynamicBox(oldest.box);
    }
  }

  const fxCount = power === "mega" ? 24 : power === "nuke" ? 18 : 10;
  for (let i = 0; i < fxCount; i++) {
    if (runtime.debrisFx.length >= MAX_DEBRIS_FX) runtime.debrisFx.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = 6 + Math.random() * (power === "dynamite" ? 14 : 24);
    runtime.debrisFx.push({
      x: x + (Math.random() - 0.5) * 2,
      y: Math.max(craterY + 0.6, y + 0.5),
      z: z + (Math.random() - 0.5) * 2,
      vx: Math.cos(ang) * spd,
      vy: 7 + Math.random() * (power === "dynamite" ? 11 : 18),
      vz: Math.sin(ang) * spd,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      size: 0.4 + Math.random() * 0.65,
      color: broken[i % Math.max(1, broken.length)]?.color ?? defaultColor,
      life: 1.5 + Math.random() * 0.8,
    });
  }

  damageBuildsInRadius(x, y, z, radius, power === "mega" ? 900 : power === "nuke" ? 420 : 190);
  if (broken.length > 0 && useGameStore.getState().phase === "playing") {
    useGameStore.getState().addMaterials(Math.min(28, 8 + broken.length * 2));
  }
  if (bumpVersion) runtime.worldVersion++;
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
    applyMapExplosion(d.x, d.y, d.z, DYNAMITE_BLAST_RADIUS, "dynamite", false);

    for (const other of runtime.dynamites) {
      if (other.exploded) continue;
      if (Math.hypot(other.x - d.x, other.y - d.y, other.z - d.z) <= 14) {
        other.exploded = true;
        queue.push(other);
      }
    }

    const dynAtkTeam = attackerTeamForTag(shooterBotId);
    for (const b of runtime.bots) {
      if (!b.alive || !isHostileToBot(b, dynAtkTeam)) continue;
      const dist = Math.hypot(b.pos.x - d.x, b.pos.y + 1 - d.y, b.pos.z - d.z);
      if (dist <= DYNAMITE_BLAST_RADIUS && hurtBot(b, 9999)) {
        killedAny = true;
        if (shooterBotId === null) {
          store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader, omegaWeapon: b.omegaWeapon });
        } else {
          const killer = runtime.bots[shooterBotId];
          if (killer) {
            killer.kills++;
            if (killer.isLeader) killer.leaderCredits = (killer.leaderCredits ?? 0) + 50;
          }
          store.pushFeed(`${killer?.name ?? "Bot"} detonated ${b.name}`);
        }
      }
    }
    const byPlayer = shooterBotId === null;
    for (const c of runtime.vehicles) {
      if (!c.destroyed && Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("car", c.id, 350, byPlayer);
    }
    for (const tk of runtime.tanks) {
      if (!tk.destroyed && Math.hypot(tk.x - d.x, tk.y - d.y, tk.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("tank", tk.id, 350, byPlayer);
    }
    if (byPlayer && runtime.skyCarrier.active) {
      const sc = runtime.skyCarrier;
      for (const tur of sc.aaTurrets) {
        if (!tur.destroyed && Math.hypot(sc.x + tur.lx - d.x, sc.y + sc.deckY + 2.8 - d.y, sc.z + tur.lz - d.z) <= DYNAMITE_BLAST_RADIUS + 3) {
          damageCarrierTurret(tur.id, 260);
        }
      }
      if (!sc.vaultOpened) {
        const scScale = sc.scale || 1;
        const vx = sc.x + Math.sin(sc.yaw) * 30 * scScale;
        const vz = sc.z + Math.cos(sc.yaw) * 30 * scScale;
        if (Math.hypot(vx - d.x, sc.y + 6.2 * scScale - d.y, vz - d.z) <= DYNAMITE_BLAST_RADIUS + 5 * scScale) {
          damageSkyCarrierVault(260);
        }
      }
    }
    for (const bm of runtime.mechs) {
      if (!bm.destroyed && Math.hypot(bm.x - d.x, bm.y - d.y, bm.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("mech", bm.id, 350, byPlayer);
    }
    if (runtime.titanMech.active && !runtime.titanMech.defeated) {
      if (distToGalactus(d.x, d.y, d.z) <= DYNAMITE_BLAST_RADIUS + 6) {
        hurtTitanMech(320, byPlayer);
      }
    }
    for (const hf of navalFleet.hydrofoils) {
      if (!hf.destroyed && Math.hypot(hf.x - d.x, hf.y - d.y, hf.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("hydrofoil", hf.id, 350, byPlayer);
    }
    for (const ac of runtime.aircraft) {
      if (!ac.destroyed && Math.hypot(ac.x - d.x, ac.y - d.y, ac.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("aircraft", ac.id, 350, byPlayer);
    }
    if (runtime.titanMech.active && !runtime.titanMech.defeated) {
      if (distToGalactus(d.x, d.y, d.z) <= DYNAMITE_BLAST_RADIUS + 6) {
        hurtTitanMech(380, byPlayer);
      }
    }
    if (shooterBotId !== null && allyIdFromTag(shooterBotId) === null) {
      damageAlliesInRadius(d.x, d.y, d.z, DYNAMITE_BLAST_RADIUS, 165, runtime.bots[shooterBotId]?.name);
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

  if (shooterBotId === null) useGameStore.getState().recordDynamiteDetonation(1);
  runtime.dynamites = runtime.dynamites.filter((x) => !x.exploded);
  runtime.dynamiteVersion++;
  runtime.worldVersion++;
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
    if (total <= 36) {
      applyMapExplosion(d.x, d.y, d.z, DYNAMITE_BLAST_RADIUS, "dynamite", false);
    }
    const dynAtkTeam = attackerTeamForTag(shooterBotId);
    for (const b of runtime.bots) {
      if (!b.alive || !isHostileToBot(b, dynAtkTeam)) continue;
      const dist = Math.hypot(b.pos.x - d.x, b.pos.y + 1 - d.y, b.pos.z - d.z);
      if (dist <= DYNAMITE_BLAST_RADIUS && hurtBot(b, 9999)) {
        if (shooterBotId === null) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader, omegaWeapon: b.omegaWeapon });
        else {
          const killer = runtime.bots[shooterBotId];
          if (killer?.isLeader) killer.leaderCredits = (killer.leaderCredits ?? 0) + 50;
          store.pushFeed(`${killer?.name ?? "Bot"} detonated ${b.name}`);
        }
      }
    }
    const byPlayer = shooterBotId === null;
    for (const c of runtime.vehicles) {
      if (!c.destroyed && Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("car", c.id, 350, byPlayer);
    }
    for (const tk of runtime.tanks) {
      if (!tk.destroyed && Math.hypot(tk.x - d.x, tk.y - d.y, tk.z - d.z) <= DYNAMITE_BLAST_RADIUS) damageVehicle("tank", tk.id, 350, byPlayer);
    }
    if (byPlayer && runtime.skyCarrier.active) {
      const sc = runtime.skyCarrier;
      for (const tur of sc.aaTurrets) {
        if (!tur.destroyed && Math.hypot(sc.x + tur.lx - d.x, sc.y + sc.deckY + 2.8 - d.y, sc.z + tur.lz - d.z) <= DYNAMITE_BLAST_RADIUS + 3) {
          damageCarrierTurret(tur.id, 260);
        }
      }
      if (!sc.vaultOpened) {
        const scScale = sc.scale || 1;
        const vx = sc.x + Math.sin(sc.yaw) * 30 * scScale;
        const vz = sc.z + Math.cos(sc.yaw) * 30 * scScale;
        if (Math.hypot(vx - d.x, sc.y + 6.2 * scScale - d.y, vz - d.z) <= DYNAMITE_BLAST_RADIUS + 5 * scScale) {
          damageSkyCarrierVault(260);
        }
      }
    }
    if (runtime.titanMech.active && !runtime.titanMech.defeated) {
      if (distToGalactus(d.x, d.y, d.z) <= DYNAMITE_BLAST_RADIUS + 6) {
        hurtTitanMech(320, byPlayer);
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
  if (shooterBotId === null && total > 0) store.recordDynamiteDetonation(total);
  sound.explosion("dynamite", 0);
  runtime.dynamites = [];
  runtime.dynamiteVersion++;
  runtime.worldVersion++;
  return total;
}

const GAL_SPHERE = new THREE.Vector3();

/** Raycast against Galactus's full ~84m body (legs, chest, horned crown). */
export function hitGalactusRay(orig: THREE.Vector3, dir: THREE.Vector3): number | null {
  const tm = runtime.titanMech;
  if (!tm.active || tm.defeated) return null;
  let best: number | null = null;
  const checks: [number, number][] = [
    [18, 15],
    [43, 18],
    [68, 16],
  ];
  for (const [oy, rad] of checks) {
    GAL_SPHERE.set(tm.x, tm.y + oy, tm.z);
    const t = raySphere(orig, dir, GAL_SPHERE, rad);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}

/** 3D distance from a point to Galactus's ~84m vertical body column. */
export function distToGalactus(x: number, y: number, z: number): number {
  const tm = runtime.titanMech;
  const cy = THREE.MathUtils.clamp(y, tm.y, tm.y + 82);
  return Math.max(0, Math.hypot(x - tm.x, y - cy, z - tm.z) - 12);
}

export function spawnTitanMech(zoneX: number, zoneZ: number) {
  const tm = runtime.titanMech;
  if (tm.active || tm.defeated) return;
  let sx = clampMap(zoneX + (Math.random() - 0.5) * 90);
  let sz = clampMap(zoneZ + (Math.random() - 0.5) * 90);
  if (useGameStore.getState().battleMode !== "heist" && (currentMap === "naval" || currentMap === "sky") && POIS.length > 0) {
    let bestPoi = POIS[0]!;
    let bestD = Infinity;
    for (const p of POIS) {
      const d = Math.hypot(p.x - zoneX, p.z - zoneZ);
      if (d < bestD) { bestD = d; bestPoi = p; }
    }
    sx = bestPoi.x;
    sz = bestPoi.z;
  }
  const baseH = currentMap === "backrooms" ? BACKROOMS_TOP_Y : currentMap === "naval" ? 28 : currentMap === "sky" ? SKY_HANGAR_Y + 4 : 40;
  const free = findFree(sx, sz, 6, baseH);
  let gy = groundAt(free.x, free.z, baseH + 5);
  if (currentMap === "sky" && gy < 6) gy = SKY_DECK_Y;
  if (currentMap === "mega" && isInMegaLava(free.x, gy, free.z)) {
    free.x = 0; free.z = -36; gy = groundAt(0, -36, 40);
  }
  tm.x = free.x;
  tm.y = gy;
  tm.z = free.z;
  tm.yaw = 0;
  tm.hp = 5000;
  tm.maxHp = 5000;
  tm.fireCd = 2.5;
  tm.stompCd = 5;
  tm.eyeLaserCd = 5.5;
  tm.spawnedAt = runtime.clock;
  tm.active = true;
  sound.bossAlert();
  useGameStore.setState({ titanMechHud: { hp: tm.hp, maxHp: tm.maxHp, x: Math.round(tm.x), z: Math.round(tm.z) } });
  useGameStore.getState().pushFeed("🌌 WORLD EVENT: COLOSSAL GALACTUS ARRIVED! Defeat him for OMEGA Weapons!");
}

export function hurtTitanMech(dmg: number, byPlayer = true): boolean {
  const tm = runtime.titanMech;
  if (!tm.active || tm.defeated) return false;
  tm.hp = Math.max(0, tm.hp - dmg);
  if (byPlayer) useGameStore.getState().recordDamageDealt(dmg);
  if (tm.hp <= 0) {
    tm.active = false;
    tm.defeated = true;
    applyMapExplosion(tm.x, tm.y + 4, tm.z, 36, "nuke");
    sound.explosion("nuke", 0);
    let chestX = tm.x;
    let chestZ = tm.z;
    let chestY = groundAt(chestX, chestZ, Math.max(tm.y + 10, 60));
    if (currentMap === "sky" && chestY < 6) {
      let bestPoi = POIS[0] ?? { x: 0, z: 0 };
      let bestD = Infinity;
      for (const p of POIS) {
        const d = Math.hypot(p.x - tm.x, p.z - tm.z);
        if (d < bestD) { bestD = d; bestPoi = p; }
      }
      const safe = findFree(bestPoi.x, bestPoi.z, 2.2, SKY_DECK_Y + 6);
      chestX = safe.x;
      chestZ = safe.z;
      chestY = Math.max(SKY_DECK_Y, groundAt(chestX, chestZ, SKY_HANGAR_Y + 6));
      if (groundAt(chestX, chestZ, chestY + 2) < 6) {
        addDynamicBox({
          x: chestX,
          z: chestZ,
          w: 10,
          d: 10,
          h: 1.2,
          y0: SKY_DECK_Y - 1.2,
          kind: "floor",
          color: "#fbbf24",
          g: 0,
          mat: "metal",
        });
        chestY = SKY_DECK_Y;
      }
    }
    runtime.omegaChests.push({
      id: Date.now() + Math.random(),
      x: chestX,
      y: chestY,
      z: chestZ,
      opened: false,
    });
    runtime.omegaChestVersion++;
    const st = useGameStore.getState();
    if (byPlayer) {
      st.addCredits(500);
      st.recordCareerEnd(false, true);
      useGameStore.setState((prev) => ({ bossKills: prev.bossKills + 1 }));
    }
    useGameStore.setState({ titanMechHud: null });
    sound.bossAlert();
    st.pushFeed("🏆 GALACTUS VANQUISHED! OMEGA CHEST DROPPED (+500 Cr)!");
    return true;
  }
  useGameStore.setState({ titanMechHud: { hp: Math.round(tm.hp), maxHp: tm.maxHp, x: Math.round(tm.x), z: Math.round(tm.z) } });
  return false;
}

export function addShockwave(x: number, y: number, z: number, maxRadius: number, color: string, life = 0.55) {
  runtime.shockwaves.push({ id: Date.now() + Math.random(), x, y, z, maxRadius, life, maxLife: life, color });
  if (runtime.shockwaves.length > 10) runtime.shockwaves.shift();
}

export function addCameraShake(amount: number) {
  runtime.shake = Math.min(0.8, Math.max(runtime.shake, amount));
}

export function addTracer(
  from: THREE.Vector3,
  to: THREE.Vector3,
  hostile: boolean,
  color?: "rail" | "ally" | "grapple" | "omega",
) {
  runtime.tracers.push({ id: ++tracerId, from: from.clone(), to: to.clone(), life: color === "omega" ? 0.34 : color === "rail" ? 0.24 : hostile ? 0.12 : 0.07, hostile, color });
  if (runtime.tracers.length > 64) runtime.tracers.shift();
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

export function updateSkyCarrier(clock: number, init = false) {
  const sc = runtime.skyCarrier;
  if (!sc.active) return;
  sc.prevX = sc.x;
  sc.prevZ = sc.z;
  sc.prevYaw = sc.yaw;
  if (useGameStore.getState().battleMode === "heist" || useGameStore.getState().battleMode === "heist_tutorial") {
    sc.x = 0;
    sc.z = 0;
    sc.yaw = 0;
    sc.prevX = 0;
    sc.prevZ = 0;
    sc.prevYaw = 0;
    return;
  }
  const rx = currentMap === "mega" ? 560 : 280;
  const rz = currentMap === "mega" ? 420 : 210;
  const ang = clock * 0.048;
  const nx = Math.cos(ang) * rx;
  const nz = Math.sin(ang) * rz;
  const vx = -Math.sin(ang) * rx;
  const vz = Math.cos(ang) * rz;
  const nyaw = Math.atan2(-vx, -vz);
  sc.x = nx;
  sc.z = nz;
  sc.yaw = nyaw;
  if (init) {
    sc.prevX = nx;
    sc.prevZ = nz;
    sc.prevYaw = nyaw;
  }
}

export function repairPlayerVehicle(pct = 1): boolean {
  const st = useGameStore.getState();
  const applyHeal = (obj: { hp: number; maxHp: number; name?: string }, fallbackLabel: string) => {
    obj.hp = Math.min(obj.maxHp, Math.round(obj.hp + obj.maxHp * pct));
    useGameStore.setState({ vehicleHp: obj.hp, vehicleMaxHp: obj.maxHp, vehicleName: obj.name ?? fallbackLabel });
  };
  if (runtime.mech >= 0 && runtime.mechs[runtime.mech] && !runtime.mechs[runtime.mech]!.destroyed) {
    applyHeal(runtime.mechs[runtime.mech]!, "Hulkbuster Mech");
    return true;
  }
  if (runtime.tank >= 0 && runtime.tanks[runtime.tank] && !runtime.tanks[runtime.tank]!.destroyed) {
    applyHeal(runtime.tanks[runtime.tank]!, "Tank");
    return true;
  }
  if (runtime.driving >= 0 && runtime.vehicles[runtime.driving] && !runtime.vehicles[runtime.driving]!.destroyed) {
    const v = runtime.vehicles[runtime.driving]!;
    applyHeal(v, `Car ${v.id + 1}`);
    return true;
  }
  if (runtime.piloting >= 0 && runtime.aircraft[runtime.piloting] && !runtime.aircraft[runtime.piloting]!.destroyed) {
    const a = runtime.aircraft[runtime.piloting]!;
    applyHeal(a, a.kind === "jet" ? `Fighter Jet ${a.id + 1}` : `Helicopter ${a.id + 1}`);
    return true;
  }
  if (runtime.hydrofoil >= 0 && navalFleet.hydrofoils[runtime.hydrofoil] && !navalFleet.hydrofoils[runtime.hydrofoil]!.destroyed) {
    applyHeal(navalFleet.hydrofoils[runtime.hydrofoil]!, "Hydrofoil");
    return true;
  }
  return st.inIronMan;
}

function spawnHeistReinforcements(wave: number) {
  const st = useGameStore.getState();
  const isTut = st.battleMode === "heist_tutorial";
  const tune = DIFFICULTY_TUNING[st.difficulty];
  const sc = runtime.skyCarrier;
  const deckY0 = sc.y + sc.deckY;
  const B_NAMES = ["Kestrel", "Nova", "Blitz", "Viper", "Pulse", "Drift", "Cipher", "Phantom", "Echo", "Sable"];
  const count = isTut ? 4 : wave === 2 ? 7 : 10;
  const baseId = runtime.bots.length;
  for (let i = 0; i < count; i++) {
    const isBoss = isTut ? false : i < 2;
    const ang = (i / count) * Math.PI * 2 + wave * 0.8;
    const tx = THREE.MathUtils.clamp(Math.cos(ang) * 28, -36, 36);
    const tz = THREE.MathUtils.clamp(Math.sin(ang) * 65, -92, 92);
    const maxHealth = Math.round((isTut ? 180 : isBoss ? BOT_BOSS_MAX_HEALTH : BOT_MAX_HEALTH + 55) * tune.hpMul);
    const maxShield = Math.round((isTut ? 0 : isBoss ? BOT_BOSS_MAX_SHIELD : BOT_MAX_SHIELD) * tune.hpMul);
    const rawName = `${B_NAMES[i % B_NAMES.length]}X${wave}-${i + 1}`;
    const b: Bot = {
      id: baseId + i,
      name: isBoss ? `[RAIDER BOSS W${wave}] ${rawName}` : `[RAIDER W${wave}] ${rawName}`,
      isBoss,
      isLeader: false,
      team: null,
      pos: new THREE.Vector3(tx, deckY0 + 36 + (i % 4) * 5, tz),
      yaw: ang + Math.PI,
      health: maxHealth,
      maxHealth,
      shield: maxShield,
      maxShield,
      alive: true,
      dying: 0,
      fireCd: (isTut ? 1.5 : 0.65) + Math.random() * 0.7,
      burst: 2,
      repath: 0,
      scan: 0,
      dest: new THREE.Vector3(runtime.player.x, deckY0, runtime.player.z),
      moving: true,
      aware: true,
      target: -1,
      inBus: false,
      jumpAt: 0,
      dropX: tx,
      dropY: deckY0,
      dropZ: tz,
      landed: false,
      landAt: runtime.clock + 2.0,
      vehicle: null,
      vehicleTime: 0,
      healCooldown: 2,
      medkits: isBoss ? 3 : 1,
      shieldPotions: isBoss ? 2 : 1,
      lastHurtAt: -99,
      tpRequestCd: 99,
      omegaWeapon: isBoss ? OMEGA_WEAPON_KINDS[(i + wave) % OMEGA_WEAPON_KINDS.length] : undefined,
      kills: 0,
    };
    runtime.bots.push(b);

    // Wave 1 drops 2 Enemy Hulkbuster Mechs onto the deck; Wave 2 deploys 3 Iron Man Sky-Wing Raiders!
    if (!isTut && wave === 1 && i >= 2 && i < 4) {
      const bmId = runtime.mechs.length;
      runtime.mechs.push({
        id: bmId,
        name: `Raider Buster W1-${i - 1}`,
        hp: 1050,
        maxHp: 1050,
        destroyed: false,
        x: tx,
        y: deckY0,
        z: tz,
        yaw: ang + Math.PI,
        speed: 0,
        fireCd: 1.0,
        rocketCd: 2.5,
        stompCd: 0,
        pilotBotId: b.id,
      });
      b.landed = true;
      b.pos.set(tx, deckY0, tz);
      b.vehicle = { kind: "mech", id: bmId };
      b.vehicleTime = 9999;
    } else if (!isTut && wave === 2 && i >= 2 && i < 5) {
      const imId = runtime.ironMen.length;
      runtime.ironMen.push({
        id: imId,
        name: `Raider Iron Man ${i - 1}`,
        soloOnly: false,
        locked: false,
        pilotBotId: b.id,
        x: tx,
        y: deckY0 + 38,
        z: tz,
        yaw: ang + Math.PI,
        pitch: 0,
        speed: 30,
        mounted: false,
        mach40: false,
        invisible: false,
        poisonAura: false,
        unlimitedShield: false,
        megaNukeCd: 99,
        carpetDynCd: 99,
        headMissileCd: 2.5,
        omniMissileCd: 4.5,
        poisonTick: 0,
      });
      b.landed = true;
      b.pos.set(tx, deckY0 + 38, tz);
      b.vehicle = { kind: "ironman", id: imId };
      b.vehicleTime = 9999;
    }
  }
}

export function isHeistLaserGateActive(gate: { period: number; onTime: number; phase: number }, clock: number): boolean {
  return ((clock + gate.phase) % gate.period) < gate.onTime;
}

let lastVaultShieldMsgAt = -10;
export function damageCarrierTurret(turretId: number, dmg: number, fromPlayer = true): boolean {
  const sc = runtime.skyCarrier;
  if (!sc.active || dmg <= 0) return false;
  const tur = sc.aaTurrets[turretId];
  if (!tur || tur.destroyed) return false;
  tur.hp = Math.max(0, tur.hp - dmg);
  const st = useGameStore.getState();
  if (fromPlayer) {
    sound.hitmarker(false);
    st.markHit();
  }
  st.recordDamageDealt(dmg);
  useGameStore.setState({
    heistTargetTurret: tur.hp > 0 ? { id: tur.id, hp: Math.ceil(tur.hp), maxHp: tur.maxHp, at: Date.now() } : null,
  });
  if (tur.hp <= 0) {
    tur.destroyed = true;
    const tx = sc.x + tur.lx;
    const tz = sc.z + tur.lz;
    const ty = sc.y + sc.deckY + 2;
    sound.explosion("dynamite", Math.hypot(tx - runtime.player.x, tz - runtime.player.z));
    runtime.blasts.push({ x: tx, y: ty, z: tz, life: 0.9, radius: 14 });
    const destroyedCount = sc.aaTurrets.filter((t) => t.destroyed).length;
    const aliveCount = sc.aaTurrets.length - destroyedCount;
    const needed = st.heistTurretsNeeded;
    const wasShielded = sc.vaultShielded;
    sc.vaultShielded = destroyedCount < needed;
    useGameStore.setState({
      heistTurretsAlive: aliveCount,
      heistTurretsDestroyed: destroyedCount,
      heistVaultShielded: sc.vaultShielded,
    });
    st.completeTutorialAction("turrets");
    if (wasShielded && !sc.vaultShielded) {
      sound.supplyDropSignal();
      st.pushFeed("🔓 VAULT ENERGY SHIELD DOWN! Shoot Vault Core or hold [F] up close to Drill!");
    } else {
      st.pushFeed(`💥 AA TURRET #${tur.id + 1} DESTROYED! (${destroyedCount}/${needed} needed for Vault Shield)`);
    }
  }
  return true;
}

export function tickVaultDrill(dt: number, drilling: boolean) {
  const sc = runtime.skyCarrier;
  const st = useGameStore.getState();
  if ((st.battleMode !== "heist" && st.battleMode !== "heist_tutorial") || !sc.active || sc.vaultOpened) return;
  if (sc.vaultShielded) {
    if (drilling && runtime.clock - lastVaultShieldMsgAt > 2.2) {
      lastVaultShieldMsgAt = runtime.clock;
      sound.emptyClick();
      st.pushFeed(`🛡 Vault Shield ACTIVE! Destroy ${Math.max(1, st.heistTurretsNeeded - st.heistTurretsDestroyed)} more AA Turret(s) first!`);
    }
    return;
  }
  if (drilling) {
    const drillSecs = st.battleMode === "heist_tutorial" ? 3.5 : 6.0;
    const prev = sc.drillProgress;
    sc.drillProgress = Math.min(100, sc.drillProgress + (dt / drillSecs) * 100);
    if (prev === 0 && sc.drillProgress > 0) {
      sound.bossAlert();
      st.pushFeed("🚨 BREACH DRILL STARTED! Hold near Vault — Patrols converging!");
      const deckY0 = sc.y + sc.deckY;
      for (const b of runtime.bots) {
        if (b.alive) {
          b.aware = true;
          b.dest.set(sc.x, deckY0, sc.z + 30 * (sc.scale || 1));
        }
      }
    }
    const pct = Math.round(sc.drillProgress);
    if (pct !== st.heistDrillPct) useGameStore.setState({ heistDrillPct: pct });
    if (sc.drillProgress >= 100) openSkyCarrierVault();
  } else if (sc.drillProgress > 0) {
    sc.drillProgress = Math.max(0, sc.drillProgress - dt * 12);
    const pct = Math.round(sc.drillProgress);
    if (pct !== st.heistDrillPct) useGameStore.setState({ heistDrillPct: pct });
  }
}

export function damageSkyCarrierVault(dmg: number, fromPlayer = true): boolean {
  const sc = runtime.skyCarrier;
  if (!sc.active || sc.vaultOpened || dmg <= 0) return false;
  const st = useGameStore.getState();
  if (sc.vaultShielded) {
    if (fromPlayer && runtime.clock - lastVaultShieldMsgAt > 2.2) {
      lastVaultShieldMsgAt = runtime.clock;
      sound.emptyClick();
      st.pushFeed(`🛡 Vault Energy Shield deflected shot! Destroy ${Math.max(1, st.heistTurretsNeeded - st.heistTurretsDestroyed)} more AA Turrets!`);
    }
    return false;
  }
  sc.vaultHp = Math.max(0, sc.vaultHp - dmg);
  if (fromPlayer) {
    sound.hitmarker(false);
    st.markHit();
  }
  st.recordDamageDealt(dmg);
  useGameStore.setState({ heistVaultHp: Math.ceil(sc.vaultHp) });
  if (sc.vaultHp <= 0) {
    openSkyCarrierVault();
  }
  return true;
}

export function tickHeistMode(dt: number, matchActive: boolean) {
  const st = useGameStore.getState();
  const isHeistMain = st.battleMode === "heist";
  const isHeistTut = st.battleMode === "heist_tutorial";
  if (!matchActive || (!isHeistMain && !isHeistTut)) return;
  const sc = runtime.skyCarrier;
  if (!sc.active) return;

  // Anti-Cloak Dreadnought Radar Sweep in full Heist mode (forces Iron Man cloaks offline briefly)
  if (isHeistMain) {
    sc.radarCd -= dt;
    if (sc.radarCd <= 0) {
      sc.radarCd = 9;
      sc.radarUntil = runtime.clock + 4;
      if (st.inIronMan && st.ironManInvisible) {
        st.pushFeed("📡 DREADNOUGHT RADAR LOCK — Iron Man Cloak Bypassed for 4s!");
      }
    }
    const radarNow = runtime.clock < sc.radarUntil;
    if (radarNow !== st.heistRadarActive) useGameStore.setState({ heistRadarActive: radarNow });
  }
  if (st.heistTargetTurret && Date.now() - st.heistTargetTurret.at >= 4200) {
    useGameStore.setState({ heistTargetTurret: null });
  }

  if (st.heistStage !== "extract") return;
  sc.extractLeft = Math.max(0, sc.extractLeft - dt);
  if (isHeistMain) {
    if (sc.extractLeft <= 42 && sc.reinforceWave < 2) {
      sc.reinforceWave = 2;
      spawnHeistReinforcements(2);
      sound.bossAlert();
      st.pushFeed("🚨 WAVE 2 (42s): IRON MAN SKY-WING & GOLD BOSSES DIVING!");
    }
    if (sc.extractLeft <= 20 && sc.reinforceWave < 3) {
      sc.reinforceWave = 3;
      spawnHeistReinforcements(3);
      sound.bossAlert();
      st.pushFeed("☢️ WAVE 3 (20s): DREADNOUGHT SELF-DESTRUCT MELTDOWN — METEOR STRIKES INBOUND!");
    }
    if (sc.reinforceWave >= 3) {
      sc.selfDestructCd -= dt;
      if (sc.selfDestructCd <= 0) {
        sc.selfDestructCd = 4.0;
        const deckY0 = sc.y + sc.deckY;
        const mx = (Math.random() - 0.5) * 58;
        const mz = (Math.random() - 0.5) * 155;
        sound.explosion("dynamite", Math.hypot(mx - runtime.player.x, mz - runtime.player.z));
        runtime.blasts.push({ x: mx, y: deckY0 + 0.8, z: mz, life: 1.0, radius: 15 });
        runtime.shockwaves.push({ id: Date.now() + Math.random(), x: mx, y: deckY0 + 0.25, z: mz, radius: 18, life: 0.5, maxLife: 0.5, color: "#f43f5e" });
        if (Math.hypot(runtime.player.x - mx, runtime.player.z - mz) < 13 && Math.abs(runtime.altitude - deckY0) < 8) {
          st.damage(18);
        }
      }
    }
  }
  sc.heistHudAccum += dt;
  if (sc.heistHudAccum >= 0.25 || sc.extractLeft <= 0) {
    sc.heistHudAccum = 0;
    useGameStore.setState({ heistExtractLeft: Math.ceil(sc.extractLeft) });
  }
  if (sc.extractLeft <= 0) {
    sound.matchResult(true);
    st.addCredits(1000);
    st.completeTutorialAction("extract");
    st.pushFeed(
      isHeistTut
        ? "🎓 HEIST TRAINING COMPLETE! You mastered Turrets, Laser Traps, Vault Drilling & Extraction!"
        : "🛸 🏆 SKY-DREADNOUGHT HEIST COMPLETE! Extracted the Omega Vault (+1,000 Cr)!",
    );
    st.recordCareerEnd(true);
    useGameStore.setState({ phase: "won", alive: 1, heistExtractLeft: 0 });
  }
}

export function respawnGunGameWave() {
  const st = useGameStore.getState();
  if (st.battleMode !== "gungame") return;
  const tune = DIFFICULTY_TUNING[st.difficulty];
  const B_NAMES = ["Kestrel", "Nova", "Blitz", "Viper", "Pulse", "Drift", "Cipher", "Phantom", "Echo", "Sable", "Raven", "Solar"];
  const baseId = runtime.bots.length;
  const count = Math.min(48, Math.max(24, Math.round(getEffectiveBotCount(currentMap, "gungame", st.customBotCount) * 0.25)));
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const rad = 45 + (i % 4) * 24;
    const rx = clampMap(runtime.player.x + Math.cos(ang) * rad);
    const rz = clampMap(runtime.player.z + Math.sin(ang) * rad);
    const hint = currentMap === "sky" ? SKY_DECK_Y + 4 : currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : 40;
    const spot = findFree(rx, rz, 0.9, hint);
    const dropY = currentMap === "sky" ? Math.max(SKY_DECK_Y, groundAt(spot.x, spot.z, hint + 4)) : Math.max(0, groundAt(spot.x, spot.z, hint + 4));
    const maxHealth = Math.round(BOT_MAX_HEALTH * tune.hpMul);
    const maxShield = Math.round(BOT_MAX_SHIELD * tune.hpMul);
    const rawName = `${B_NAMES[i % B_NAMES.length]}GG-${baseId + i}`;
    runtime.bots.push({
      id: baseId + i,
      name: rawName,
      isBoss: false,
      isLeader: false,
      team: null,
      pos: new THREE.Vector3(spot.x, dropY + 38 + (i % 4) * 6, spot.z),
      yaw: ang + Math.PI,
      health: maxHealth,
      maxHealth,
      shield: maxShield,
      maxShield,
      alive: true,
      dying: 0,
      fireCd: 0.9 + Math.random(),
      burst: 1,
      repath: 0,
      scan: 0,
      dest: new THREE.Vector3(runtime.player.x, groundAt(runtime.player.x, runtime.player.z, 60), runtime.player.z),
      moving: true,
      aware: true,
      target: -1,
      inBus: false,
      jumpAt: 0,
      dropX: spot.x,
      dropY,
      dropZ: spot.z,
      landed: false,
      landAt: runtime.clock + 2.2,
      vehicle: null,
      vehicleTime: 0,
      healCooldown: 2,
      medkits: 1,
      shieldPotions: 1,
      lastHurtAt: -99,
      tpRequestCd: 99,
      kills: 0,
    });
  }
  st.pushFeed("🔫 Fresh Gun Game contenders dropping in!");
}

export function openSkyCarrierVault() {
  const sc = runtime.skyCarrier;
  if (!sc.active || sc.vaultOpened) return;
  const st = useGameStore.getState();
  if (sc.vaultShielded) {
    sound.emptyClick();
    st.pushFeed(`🛡 Vault Shield ACTIVE! Destroy ${Math.max(1, st.heistTurretsNeeded - st.heistTurretsDestroyed)} more AA Turrets first!`);
    return;
  }
  sc.vaultOpened = true;
  sc.vaultHp = 0;
  sc.drillProgress = 100;
  sound.chestOpen();
  sound.supplyDropSignal();
  if (st.battleMode === "heist") {
    sc.extractLeft = 65;
    sc.extractTotal = 65;
    sc.reinforceWave = 1;
    sc.selfDestructCd = 4;
    sc.heistHudAccum = 0;
    st.addCredits(150);
    st.addMaterials(30);
    spawnTitanMech(0, 95);
    spawnHeistReinforcements(1);
    sound.bossAlert();
    useGameStore.setState({
      skyCarrierVaultOpened: true,
      heistStage: "extract",
      heistExtractLeft: 65,
      heistExtractTotal: 65,
      heistVaultHp: 0,
      heistDrillPct: 100,
    });
    st.pushFeed("🚨 VAULT BREACHED! NO FREE HEAL — SURVIVE THE 95m DECK FOR 65s (GALACTUS + HULKBUSTERS INBOUND)!");
  } else if (st.battleMode === "heist_tutorial") {
    sc.extractLeft = 18;
    sc.extractTotal = 18;
    sc.reinforceWave = 1;
    sc.heistHudAccum = 0;
    spawnTitanMech(0, 95);
    spawnHeistReinforcements(1);
    sound.bossAlert();
    useGameStore.setState({
      skyCarrierVaultOpened: true,
      heistStage: "extract",
      heistExtractLeft: 18,
      heistExtractTotal: 18,
      heistVaultHp: 0,
      heistDrillPct: 100,
      potions: { shield: st.potions.shield + 1, med: st.potions.med + 1 },
    });
    st.completeTutorialAction("drill");
    st.pushFeed("🚨 TUTORIAL VAULT BREACHED! Hold inside the 120m Deck Zone for 18s to Extract!");
  } else {
    st.grantSpecialWeapon("blackhole", "Sky-Dreadnought Vault");
    st.grantSpecialWeapon("omegaLaser", "Sky-Dreadnought Vault");
    st.addCredits(350);
    repairPlayerVehicle(1);
    const initState = useGameStore.getState();
    runtime.jetpackFuel = initState.vehicleMode === "normal" && initState.battleMode !== "rush" ? 100 : JETPACK_MAX_FUEL;
    useGameStore.setState({
      skyCarrierVaultOpened: true,
      heistVaultHp: 0,
      health: 100,
      shield: 100,
      jetpackFuel: JETPACK_MAX_FUEL,
    });
    st.pushFeed("🛸 SKY-DREADNOUGHT VAULT BREACHED (+350 Cr, Omega Weapons & Full Repair)!");
  }
}

export function activateVehicleShield(): boolean {
  const st = useGameStore.getState();
  const inRide = runtime.driving >= 0 || runtime.tank >= 0 || runtime.mech >= 0 || runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.ironManMounted;
  if (!st.vehPerksUnlocked || !inRide || runtime.clock < runtime.vehShieldCdUntil) return false;
  runtime.vehShieldUntil = runtime.clock + 7;
  runtime.vehShieldCdUntil = runtime.clock + 16;
  repairPlayerVehicle(0.35);
  sound.consumableDone("shield");
  useGameStore.setState({
    shield: Math.min(100, st.shield + 35),
    vehShieldLeft: 7,
    vehShieldCd: 16,
  });
  st.pushFeed("🛡 VEHICLE E-SHIELD + REPAIR (+35% Armor & 7s Barrier)!");
  return true;
}

export function activateVehicleTurbo(): boolean {
  const st = useGameStore.getState();
  const inRide = runtime.driving >= 0 || runtime.tank >= 0 || runtime.mech >= 0 || runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.ironManMounted;
  if (!st.vehPerksUnlocked || !inRide || runtime.clock < runtime.vehTurboCdUntil) return false;
  runtime.vehTurboUntil = runtime.clock + 6;
  runtime.vehTurboCdUntil = runtime.clock + 12;
  sound.launchPad();
  useGameStore.setState({ vehTurboLeft: 6, vehTurboCd: 12 });
  st.pushFeed("⚡ NITRO RAM + FLARES ACTIVE (6s High-Speed Smash & Missile Intercept)!");
  return true;
}

export function spawnBossRushWave(wave: number) {
  const st = useGameStore.getState();
  const tune = DIFFICULTY_TUNING[st.difficulty];
  const waveNames = [
    "",
    "BOSS VANGUARD",
    "HULKBUSTER ARMOR DIVISION",
    "IRON MAN SKY WING",
    "GALACTUS TITAN STRIKE",
    "FINAL OMEGA ARMADA",
  ];
  const count = 10 + wave * 2;
  const px = runtime.player.x;
  const pz = runtime.player.z;
  const B_NAMES = ["Kestrel", "Nova", "Blitz", "Viper", "Pulse", "Drift", "Cipher", "Phantom", "Echo", "Sable", "Raven", "Solar"];
  const bossSlots = Math.min(count, 2 + Math.floor(wave * 0.8));

  const newBots: Bot[] = Array.from({ length: count }, (_, i) => {
    const isBoss = i < bossSlots;
    const ang = (i / count) * Math.PI * 2 + wave * 0.7;
    const rad = 65 + (i % 5) * 18;
    const rx = clampMap(px + Math.cos(ang) * rad);
    const rz = clampMap(pz + Math.sin(ang) * rad);
    const hint = currentMap === "sky" ? SKY_DECK_Y + 4 : currentMap === "backrooms" ? BACKROOMS_TOP_Y + 2 : 40;
    const spot = findFree(rx, rz, 0.9, hint);
    const dropY = currentMap === "sky"
      ? Math.max(SKY_DECK_Y, groundAt(spot.x, spot.z, hint + 4))
      : Math.max(0, groundAt(spot.x, spot.z, hint + 4));
    const maxHealth = Math.round((isBoss ? BOT_BOSS_MAX_HEALTH + wave * 60 : BOT_MAX_HEALTH + wave * 25) * tune.hpMul);
    const maxShield = Math.round((isBoss ? BOT_BOSS_MAX_SHIELD + wave * 25 : BOT_MAX_SHIELD + wave * 15) * tune.hpMul);
    const rawName = `${B_NAMES[i % B_NAMES.length]}W${wave}-${i + 1}`;
    const b: Bot = {
      id: i,
      name: isBoss ? `[BOSS W${wave}] ${rawName}` : `[W${wave}] ${rawName}`,
      isBoss,
      team: null,
      pos: new THREE.Vector3(spot.x, dropY + 48 + (i % 4) * 6, spot.z),
      yaw: ang + Math.PI,
      health: maxHealth,
      maxHealth,
      shield: maxShield,
      maxShield,
      alive: true,
      dying: 0,
      fireCd: 0.6 + Math.random() * 0.8,
      burst: 2,
      repath: 0,
      scan: 0,
      dest: new THREE.Vector3(px, groundAt(px, pz, 60), pz),
      moving: true,
      aware: true,
      target: -1,
      inBus: false,
      jumpAt: 0,
      dropX: spot.x,
      dropY,
      dropZ: spot.z,
      landed: false,
      landAt: runtime.clock + 2.5,
      vehicle: null,
      vehicleTime: 0,
      healCooldown: 1,
      medkits: isBoss ? 3 : 1,
      shieldPotions: isBoss ? 3 : 1,
      lastHurtAt: -99,
      tpRequestCd: 99,
      omegaWeapon: isBoss ? OMEGA_WEAPON_KINDS[(i + wave) % OMEGA_WEAPON_KINDS.length] : undefined,
      kills: 0,
    };
    return b;
  });

  runtime.bots = newBots;
  // Mount wave hardware (Mechs / Tanks / Iron Men / Jets) per Boss Rush wave!
  if (st.opVehiclesEnabled) {
    for (let i = 0; i < newBots.length; i++) {
      const bot = newBots[i]!;
      if ((wave >= 2 && i < 3) || st.onlyVehiclesMode) {
        summonRandomVehicleForBot(bot, bot.dropX, bot.dropY, bot.dropZ, true);
      } else if (wave >= 3 && i < 6 && i < runtime.ironMen.length) {
        const im = runtime.ironMen.find((s) => !s.mounted && !s.soloOnly && s.pilotBotId === null);
        if (im) {
          im.pilotBotId = bot.id;
          im.y = bot.dropY + 18;
          im.speed = 30;
          bot.landed = true;
          bot.vehicle = { kind: "ironman", id: im.id };
          bot.vehicleTime = 9999;
        }
      }
    }
  }
  if (wave >= 4) {
    runtime.titanMech.defeated = false;
    runtime.titanMech.active = false;
    spawnTitanMech(px, pz);
    if (wave >= 5) {
      runtime.titanMech.hp = 7500;
      runtime.titanMech.maxHp = 7500;
      useGameStore.setState({ titanMechHud: { hp: 7500, maxHp: 7500, x: Math.round(runtime.titanMech.x), z: Math.round(runtime.titanMech.z) } });
    }
  }

  // Intermission wave clear rewards
  const banner = `WAVE ${wave} / 5 · ${waveNames[wave] ?? "HORDE"}`;
  st.addCredits(250);
  const initState = useGameStore.getState();
  runtime.jetpackFuel = initState.vehicleMode === "normal" && initState.battleMode !== "rush" ? 100 : JETPACK_MAX_FUEL;
  repairPlayerVehicle(0.6);
  for (const a of runtime.allies) {
    if (!a.alive) {
      a.alive = true;
      a.health = a.maxHealth;
      a.shield = a.maxShield;
      teleportAllyNear(a, px, runtime.altitude, pz);
    } else {
      a.health = Math.min(a.maxHealth, a.health + 100);
      a.shield = Math.min(a.maxShield, a.shield + 60);
    }
  }
  spawnSupplyDrop(px, pz, 28);
  sound.bossAlert();
  useGameStore.setState({
    rushWave: wave,
    rushBanner: banner,
    alive: newBots.length + 1,
    health: Math.min(100, st.health + 55),
    shield: Math.min(100, st.shield + 55),
    jetpackFuel: JETPACK_MAX_FUEL,
  });
  st.pushFeed(`💀 ${banner} INBOUND! (+250 Cr, Supply Drop & +55 Heal!)`);
}
