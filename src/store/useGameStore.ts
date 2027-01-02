import { create } from "zustand";
import type { Difficulty } from "../lib/botActions";
import type { MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { OMEGA_WEAPON_KINDS, WEAPONS, type SpecialWeaponKind, type Weapon, type WeaponKind } from "../lib/weapons";

export type Phase = "menu" | "bus" | "dive" | "playing" | "spectating" | "dead" | "won";
export type VehicleMode = "all" | "only" | "normal" | "off";
export type SquadSize = 1 | 2 | 4;
export type BattleMode = "royale" | "team" | "rush" | "tutorial" | "heist_tutorial" | "juggernaut" | "gungame" | "heist" | "amongus";

export type AmongUsMapId = "skeld" | "mini_backrooms";
export type AmongUsRole =
  | "crewmate"
  | "engineer"
  | "scientist"
  | "noisemaker"
  | "tracker"
  | "detective"
  | "guardian_angel"
  | "impostor"
  | "shapeshifter"
  | "phantom"
  | "viper"
  | "jester";
export type AmongUsRolePref = "random" | "crewmate" | "impostor" | AmongUsRole;
export type AmongUsSabotageKind = "lights" | "reactor" | "o2" | "comms";
export type AmongUsCustomizableRole =
  | "engineer"
  | "scientist"
  | "noisemaker"
  | "tracker"
  | "detective"
  | "guardian_angel"
  | "shapeshifter"
  | "phantom"
  | "viper"
  | "jester";
export type AmongUsRoleCounts = Record<AmongUsCustomizableRole, number>;

export const DEFAULT_AMONGUS_ROLE_COUNTS: AmongUsRoleCounts = {
  engineer: 1,
  scientist: 1,
  noisemaker: 1,
  tracker: 1,
  detective: 1,
  guardian_angel: 1,
  shapeshifter: 1,
  phantom: 1,
  viper: 1,
  jester: 1,
};

export type AmongUsRoleInfo = {
  id: AmongUsRole;
  name: string;
  team: "crewmate" | "impostor" | "neutral";
  color: string;
  abilityName: string;
  desc: string;
};

export const AMONGUS_ROLE_INFO: Record<AmongUsRole, AmongUsRoleInfo> = {
  crewmate: { id: "crewmate", name: "Crewmate", team: "crewmate", color: "#38bdf8", abilityName: "None", desc: "Complete all tasks, use Admin & Cams, report bodies, and vote out Impostors." },
  engineer: { id: "engineer", name: "Engineer", team: "crewmate", color: "#22d3ee", abilityName: "Vent [V]", desc: "Can enter and travel through ship vents like an Impostor (with vent timer)." },
  scientist: { id: "scientist", name: "Scientist", team: "crewmate", color: "#34d399", abilityName: "Vitals [T]", desc: "Open portable Vitals anywhere to track who is ALIVE or DEAD in real time." },
  noisemaker: { id: "noisemaker", name: "Noisemaker", team: "crewmate", color: "#fde047", abilityName: "Death Siren", desc: "Passive: When eliminated, emits a loud 3D Distress Alarm Beacon guiding everyone to your body." },
  tracker: { id: "tracker", name: "Tracker", team: "crewmate", color: "#a3e635", abilityName: "Track [T]", desc: "Tag a close player to monitor their live position & room on your radar for 25s." },
  detective: { id: "detective", name: "Detective", team: "crewmate", color: "#60a5fa", abilityName: "Forensics [T]", desc: "Inspect dead bodies or rooms to reveal Time Since Death, Visitors, & glowing Killer Footprints." },
  guardian_angel: { id: "guardian_angel", name: "Guardian Angel", team: "crewmate", color: "#bae6fd", abilityName: "Protect [T]", desc: "Ghost role: shield a living Crewmate for 6s to block an Impostor strike!" },
  impostor: { id: "impostor", name: "Impostor", team: "impostor", color: "#ef4444", abilityName: "Sabotage [B]", desc: "Eliminate Crewmates silently [Q], vent [V], sabotage systems [B], and fake tasks." },
  shapeshifter: { id: "shapeshifter", name: "Shapeshifter", team: "impostor", color: "#f43f5e", abilityName: "Morph [T]", desc: "Disguise yourself into any living player's exact suit color & nameplate to frame them!" },
  phantom: { id: "phantom", name: "Phantom", team: "impostor", color: "#c084fc", abilityName: "Vanish [T]", desc: "Turn invisible with +25% sprint speed for 12s to escape murder scenes unseen." },
  viper: { id: "viper", name: "Viper", team: "impostor", color: "#84cc16", abilityName: "Acid Kill", desc: "Passive: Victims dissolve in Acid over 15s (Fresh -> Skeleton -> Gone Forever)!" },
  jester: { id: "jester", name: "Jester", team: "neutral", color: "#ec4899", abilityName: "Chaos Bait", desc: "Neutral: Act suspicious and trick the lobby into voting YOU out to steal an instant Solo Win!" },
};

export type AmongUsTaskHud = {
  id: number;
  kind: "wires" | "reactor_seq" | "upload" | "medbay" | "asteroids" | "shields" | "filter";
  label: string;
  room: string;
  x: number;
  z: number;
  done: boolean;
  visual?: boolean;
};

export type AmongUsBodyHud = {
  id: number;
  colorName: string;
  colorHex: string;
  room: string;
  x: number;
  z: number;
  stage: "fresh" | "dissolving" | "skeleton";
  dissolveLeft: number;
  noisemakerLeft: number;
};

export type AmongUsChatMsg = { id: number; sender: string; colorHex: string; text: string };

export type AmongUsMeetingHud = {
  reason: "body" | "emergency";
  callerName: string;
  callerColorHex: string;
  bodyColorName?: string;
  bodyColorHex?: string;
  bodyRoom?: string;
  timer: number;
  discussionLeft: number;
  phase: "voting" | "results";
  chat: AmongUsChatMsg[];
  participants: {
    id: number;
    name: string;
    colorName: string;
    colorHex: string;
    alive: boolean;
    hasVoted: boolean;
    votedFor: number | null;
  }[];
  playerVoted: number | null;
  ejectText: string | null;
};

export type AmongUsPopup =
  | null
  | { type: "task"; taskId: number; kind: AmongUsTaskHud["kind"]; label: string; room: string }
  | { type: "sabotage" }
  | { type: "morph" }
  | { type: "vitals" }
  | { type: "admin" }
  | { type: "cameras"; camIdx: number }
  | { type: "map" }
  | { type: "forensics"; report: { victimName: string; colorHex: string; room: string; ageSec: number; killerHint: string; visitors: string[] } };

export type AmongUsHudState = {
  arena: AmongUsMapId;
  role: AmongUsRole;
  team: "crewmate" | "impostor" | "neutral";
  playerColorName: string;
  playerColorHex: string;
  alive: boolean;
  roleBannerLeft: number;
  impostorPartners: { id: number; name: string; colorHex: string; roleName: string; isSelf: boolean }[];
  impostorLeaderboard: { id: number; rank: number; name: string; colorHex: string; roleName: string; kills: number; alive: boolean; isSelf: boolean }[];
  totalImpostorCount: number;
  playerNormX: number;
  playerNormZ: number;
  currentRoom: string;
  killCd: number;
  killGraceLeft: number;
  abilityCd: number;
  abilityActiveLeft: number;
  ventInside: boolean;
  ventCd: number;
  ventStayLeft: number;
  sabotageCd: number;
  doorCd: number;
  meetingsLeft: number;
  meetingCd: number;
  noReporting: boolean;
  noTasks: boolean;
  disguisedAs: { name: string; colorName: string; colorHex: string } | null;
  trackedTarget: { name: string; colorHex: string; room: string; dist: number; angle: number; left: number } | null;
  tasks: AmongUsTaskHud[];
  globalTasksDone: number;
  globalTasksTotal: number;
  sabotage: null | { kind: AmongUsSabotageKind; timer: number; maxTimer: number; fixA: boolean; fixB: boolean; label: string };
  lightsOut: boolean;
  commsJammed: boolean;
  bodies: AmongUsBodyHud[];
  meeting: AmongUsMeetingHud | null;
  popup: AmongUsPopup;
  nearbyPrompt: string | null;
  canKillId: number | null;
  canReportBodyId: number | null;
  canVentId: number | null;
  canTaskId: number | null;
  canFixSabotageSlot: "a" | "b" | null;
  canEmergency: boolean;
  canAdmin: boolean;
  canCameras: boolean;
  canTrackId: number | null;
  canInspectBodyId: number | null;
  canProtectId: number | null;
  vitals: { id: number; name: string; colorName: string; colorHex: string; alive: boolean; recentlyDead: boolean }[];
  adminRooms: { name: string; count: number; hasDead: boolean }[];
  cameras: { name: string; x: number; z: number; occupants: { name: string; colorHex: string }[] }[];
  crewAliveCount: number;
  impostorAliveCount: number;
  winnerBanner: null | { winner: "crewmate" | "impostor" | "jester"; title: string; subtitle: string };
};
export const CROWN_TARGET_SCORE = 450;
export const GUN_GAME_LADDER: WeaponKind[] = [
  "handcannon",
  "shotgun",
  "smg",
  "ar",
  "burst",
  "dmr",
  "sniper",
  "railgun",
  "rpg",
  "swarm",
  "katana",
];

export const TUTORIAL_STEPS = [
  { key: "bus_drop", title: "Skydive In", text: "Welcome Cadet! Press [SPACE] (or tap UP) to jump from the Battle Bus and land safely." },
  { key: "move", title: "Move & Sprint", text: "Use [W A S D] (or Left Joystick) to run around, and hold [SHIFT] to sprint." },
  { key: "jetpack", title: "180 km/h Jetpack", text: "Tap [J] (or press [SPACE] mid-air / tap JET) to ignite your 180 km/h Jetpack!" },
  { key: "shoot", title: "Aim & Fire", text: "Right-click (or tap AIM) to zoom, then Left-click (or FIRE) to shoot your Assault Rifle!" },
  { key: "reload", title: "Reload Weapon", text: "Press [R] (or tap RLD) to reload your magazine cleanly." },
  { key: "dynamite", title: "Infinite Dynamite", text: "Press [0] (or tap the Dynamite slot) and click to drop Dynamite — shoot it to blast walls!" },
  { key: "build", title: "Tactical Building", text: "Snap up instant cover! Press [Z] for a Wall, [X] for a Sky-Ramp, or [K] for a Bunker Pod (or tap 🧱)." },
  { key: "loot", title: "Open Loot", text: "Walk to the glowing Chest or Supply Drop nearby and press [F] (or tap LOOT) for upgrades & Materials!" },
  { key: "shop", title: "Tactical Shop", text: "Press [B] (or tap SHOP) and spend your Credits on any perk like Shield Dome, Turret, or Overdrive!" },
  { key: "vehicle", title: "Board a Vehicle", text: "Walk up to any nearby Car, Tank, Mech, or Iron Man suit and press [E] (or tap RIDE) to pilot it!" },
  { key: "eliminate", title: "Combat Exam", text: "Final Test! Eliminate any [TRAINER] Bot target to graduate from Training Mode!" },
] as const;

export const HEIST_TUTORIAL_STEPS = [
  { key: "drop_deck", title: "Board the Dreadnought", text: "Press [SPACE] (or tap UP) to jump from the Battle Bus and land safely on the Giant Sky-Dreadnought deck!" },
  { key: "turrets", title: "Destroy AA Turret", text: "The Vault is Energy-Shielded! Shoot any glowing crimson AA Turret on deck until it explodes to overload the Shield." },
  { key: "armor", title: "Clear Deck Defender", text: "Flank past the pulsing Laser Grids, build cover [Z/X], and eliminate any Patrol Guard or Mech on deck!" },
  { key: "drill", title: "Breach Omega Vault", text: "Approach the pink Omega Vault at the aft bridge and hold/press [F] (or shoot its Core) until the Breach finishes!" },
  { key: "extract", title: "Survive Extraction", text: "Stay inside the tight Dreadnought Deck Zone while raiders & Galactus attack until Extraction reaches 0s!" },
] as const;
export type TribeOrder = "follow" | "hold" | "rush" | "vehicles";
export type TeamColor = "red" | "blue" | "green" | "yellow";
export type SuitStyle = "classic" | "obsidian" | "emerald" | "gold";
export const SUIT_STYLES: Record<SuitStyle, { name: string; primary: string; trim: string; glow: string }> = {
  classic: { name: "Classic Crimson", primary: "#b91c1c", trim: "#facc15", glow: "#38bdf8" },
  obsidian: { name: "Stealth Obsidian", primary: "#0f172a", trim: "#22d3ee", glow: "#67e8f9" },
  emerald: { name: "Vibranium Jade", primary: "#065f46", trim: "#34d399", glow: "#bef264" },
  gold: { name: "Midas Prime", primary: "#b45309", trim: "#fde047", glow: "#fef08a" },
};
export type BossRelicKind = "vampire" | "thruster" | "aegis" | "fury";
export const BOSS_RELIC_INFO: Record<BossRelicKind, { icon: string; name: string; desc: string }> = {
  vampire: { icon: "🩸", name: "Vampire Core", desc: "+12 HP & +8 Shield on every kill" },
  thruster: { icon: "⚡", name: "Overclock Thrusters", desc: "+28% move & jetpack speed" },
  aegis: { icon: "🛡", name: "Aegis Barrier", desc: "Auto-regen +3 Shield/sec" },
  fury: { icon: "🔥", name: "Omega Fury", desc: "+20% all weapon & mech damage" },
};
export type CareerStats = {
  matches: number;
  wins: number;
  totalKills: number;
  totalBossKills: number;
  totalGalactusKills: number;
  bestKills: number;
};
const CAREER_KEY = "zr_career_stats_v1";
function loadCareer(): CareerStats {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CAREER_KEY) : null;
    if (raw) {
      const p = JSON.parse(raw) as Partial<CareerStats>;
      return {
        matches: p.matches ?? 0,
        wins: p.wins ?? 0,
        totalKills: p.totalKills ?? 0,
        totalBossKills: p.totalBossKills ?? 0,
        totalGalactusKills: p.totalGalactusKills ?? 0,
        bestKills: p.bestKills ?? 0,
      };
    }
  } catch {
    // ignore storage failures
  }
  return { matches: 0, wins: 0, totalKills: 0, totalBossKills: 0, totalGalactusKills: 0, bestKills: 0 };
}
function saveCareer(c: CareerStats) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(CAREER_KEY, JSON.stringify(c));
  } catch {
    // ignore storage failures
  }
}
export const DOMINATION_TARGET = 500;
export type CaptureHudZone = {
  id: number;
  name: string;
  x: number;
  z: number;
  owner: TeamColor | null;
  capturingTeam: TeamColor | null;
  progress: number;
};
export const TEAMS: readonly TeamColor[] = ["red", "blue", "green", "yellow"];
export const TEAM_COLORS: Record<TeamColor, { name: string; hex: string; light: string }> = {
  red: { name: "Red Team", hex: "#ef4444", light: "#fca5a5" },
  blue: { name: "Blue Team", hex: "#3b82f6", light: "#93c5fd" },
  green: { name: "Green Team", hex: "#22c55e", light: "#86efac" },
  yellow: { name: "Yellow Team", hex: "#eab308", light: "#fde047" },
};
export type FeedEntry = { id: number; text: string };
export type AllyHudStatus = { id: number; name: string; health: number; maxHealth: number; alive: boolean; revivesLeft: number };
export type AllyTpRequest = { allyId?: number; botId?: number; allyName: string; health: number; maxHealth: number; expiresAt: number };
export type TopKillerEntry = {
  id: string;
  name: string;
  kills: number;
  isPlayer?: boolean;
  isBoss?: boolean;
  isLeader?: boolean;
  team?: TeamColor | null;
};

export const JETPACK_MAX_FUEL = 300;
export const TOTAL_BOTS = 119;
export const BACKROOMS_BOTS = 500;
export const MEGA_BOTS = 450;
export function getTotalBots(mapId: MapId): number {
  return mapId === "backrooms" ? BACKROOMS_BOTS : mapId === "mega" ? MEGA_BOTS : TOTAL_BOTS;
}
export function getEffectiveBotCount(
  mapId: MapId,
  battleMode: BattleMode = "royale",
  customBotCount: number | null = null,
): number {
  if (battleMode === "tutorial") return 8;
  if (battleMode === "heist_tutorial") return 6;
  if (battleMode === "amongus") return 9;
  if (customBotCount !== null) return customBotCount;
  if (battleMode === "gungame") return Math.min(180, Math.max(96, getTotalBots(mapId)));
  if (battleMode === "juggernaut") return Math.min(48, getTotalBots(mapId));
  if (battleMode === "heist") return 22;
  if (battleMode === "rush") return 12;
  return getTotalBots(mapId);
}
export function getBossCount(mapId: MapId): number {
  return mapId === "mega" ? 5 : 4;
}
export const START_ZONE = 820;
export function getStartZone(mapId: MapId): number {
  return mapId === "mega" ? 2600 : START_ZONE;
}
/** Storm damage per second, by storm stage. */
export const STORM_DPS = [1, 2, 4, 6, 8, 10, 12];

let squadReviveHook: (() => string | null) | null = null;
export function registerSquadReviveHook(fn: (() => string | null) | null) {
  squadReviveHook = fn;
}
let spectateCheckHook: (() => boolean) | null = null;
export function registerSpectateCheckHook(fn: (() => boolean) | null) {
  spectateCheckHook = fn;
}
let matchClockHook: (() => number) | null = null;
export function registerMatchClockHook(fn: (() => number) | null) {
  matchClockHook = fn;
}

export type DamagePopup = {
  id: number;
  text: string;
  color: string;
  crit?: boolean;
  sx: number;
  sy: number;
  at: number;
};

type Data = {
  health: number;
  shield: number;
  slots: (Weapon | null)[];
  slot: number;
  dynamiteSelected: boolean;
  jetpackFuel: number;
  jetpackActive: boolean;
  sniperScoped: boolean;
  sniperZoomIdx: number;
  sniperRange: number | null;
  inIronMan: boolean;
  ironManInvisible: boolean;
  ironManMach40: boolean;
  ironManPoison: boolean;
  ironManShield: boolean;
  ironManWeapons: boolean;
  ammo: Record<WeaponKind, number>;
  potions: { shield: number; med: number };
  reloading: boolean;
  using: string | null;
  kills: number;
  bossKills: number;
  leaderKills: number;
  streak: number;
  streakText: string;
  streakAt: number;
  shotsFired: number;
  shotsHit: number;
  damageDealt: number;
  vehiclesDestroyed: number;
  dynamiteDetonated: number;
  maxSpeedKmh: number;
  vehicleHp: number;
  vehicleMaxHp: number;
  vehicleName: string | null;
  alive: number;
  zoneRadius: number;
  zoneNext: number;
  zoneX: number;
  zoneZ: number;
  nextX: number;
  nextZ: number;
  stormStage: number;
  stormLabel: string;
  inZone: boolean;
  feed: FeedEntry[];
  hitMarker: number;
  prompt: string | null;
  allyStatus: AllyHudStatus[];
  tpRequest: AllyTpRequest | null;
  squadJumpFlash: { name: string; at: number } | null;
  supplyDropsActive: number;
  vehicleSpawnVersion: number;
  teamCounts: Record<TeamColor, number>;
  teamScores: Record<TeamColor, number>;
  captureZones: CaptureHudZone[];
  tribeOrder: TribeOrder;
  credits: number;
  overdriveLeft: number;
  wingmanLeft: number;
  overchargeLeft: number;
  grappleReadyIn: number;
  gunshipLeft: number;
  titanMechHud: null | { hp: number; maxHp: number; x: number; z: number };
  teamZonesOwned: number;
  topKillers: TopKillerEntry[];
  relics: BossRelicKind[];
  deployablesCount: number;
  spectateIdx: number;
  spectateLabel: string;
  biomeLabel: string;
  inLava: boolean;
  lowGravity: boolean;
  rushWave: number;
  rushMaxWaves: number;
  rushBanner: string;
  skyCarrierVaultOpened: boolean;
  gunGameTier: number;
  heistStage: "breach" | "extract";
  heistExtractLeft: number;
  heistExtractTotal: number;
  heistVaultHp: number;
  heistVaultMaxHp: number;
  heistVaultShielded: boolean;
  heistTurretsAlive: number;
  heistTurretsDestroyed: number;
  heistTurretsNeeded: number;
  heistDrillPct: number;
  heistRadarActive: boolean;
  heistTargetTurret: { id: number; hp: number; maxHp: number; at: number } | null;
  vehShieldLeft: number;
  vehShieldCd: number;
  vehTurboLeft: number;
  vehTurboCd: number;
  vehPerksUnlocked: boolean;
  materials: number;
  buildsPlaced: number;
  weaponDamage: Partial<Record<WeaponKind, number>>;
  galactusKilledThisRun: boolean;
  stormEvent: null | { id: string; title: string; desc: string; endsAt: number; color: string };
  gravityPulseActive: boolean;
  matchDurationSec: number;
  endCinematicAt: number;
  tutorialStep: number;
  tutorialStepJustCleared: boolean;
  damagePopups: DamagePopup[];
  crownState: null | {
    holderKind: "none" | "player" | "bot";
    holderName: string;
    holderId: number;
    x: number;
    y: number;
    z: number;
    playerScore: number;
    botTopScore: number;
    targetScore: number;
  };
  crownHolderPower: boolean;
  amongUsState: AmongUsHudState | null;
};

type GameState = Data & {
  phase: Phase;
  paused: boolean;
  runSeed: number;
  mapId: MapId;
  amongUsMap: AmongUsMapId;
  amongUsRolePref: AmongUsRolePref;
  amongUsImpostors: number;
  amongUsPlayers: number;
  amongUsJesterEnabled: boolean;
  amongUsVisualTasks: boolean;
  amongUsConfirmEjects: boolean;
  amongUsEfficiencyMode: boolean;
  amongUsHighEfficiencyMode: boolean;
  amongUsNoReporting: boolean;
  amongUsNoTasks: boolean;
  amongUsKillCd: number;
  amongUsSpeed: number;
  amongUsRoleCounts: AmongUsRoleCounts;
  setAmongUsMap: (m: AmongUsMapId) => void;
  setAmongUsRolePref: (r: AmongUsRolePref) => void;
  setAmongUsImpostors: (n: number) => void;
  setAmongUsPlayers: (n: number) => void;
  setAmongUsJesterEnabled: (v: boolean) => void;
  setAmongUsVisualTasks: (v: boolean) => void;
  setAmongUsConfirmEjects: (v: boolean) => void;
  setAmongUsEfficiencyMode: (v: boolean) => void;
  setAmongUsHighEfficiencyMode: (v: boolean) => void;
  setAmongUsNoReporting: (v: boolean) => void;
  setAmongUsNoTasks: (v: boolean) => void;
  setAmongUsKillCd: (sec: number) => void;
  setAmongUsSpeed: (mul: number) => void;
  setAmongUsRoleCount: (role: AmongUsCustomizableRole, count: number) => void;
  resetAmongUsRoleCounts: () => void;
  vehicleMode: VehicleMode;
  vehiclesEnabled: boolean;
  opVehiclesEnabled: boolean;
  onlyVehiclesMode: boolean;
  difficulty: Difficulty;
  squadSize: SquadSize;
  battleMode: BattleMode;
  playerTeam: TeamColor;
  suitStyle: SuitStyle;
  customLoadout: (WeaponKind | null)[];
  touchControls: "auto" | "on";
  career: CareerStats;
  careerRecorded: boolean;
  customBotCount: number | null;
  stormSpeedMul: number;
  startingCredits: number;
  infiniteAmmoMutator: boolean;
  zeroReloadMutator: boolean;
  lowGravityMutator: boolean;
  instantGalactus: boolean;
  dynamicWeather: boolean;
  vfxQuality: "high" | "perf";
  volume: number;
  muted: boolean;
  toggleMute: () => void;
  setVolume: (v: number) => void;
  setDifficulty: (d: Difficulty) => void;
  setMap: (id: MapId) => void;
  setVehicleMode: (mode: VehicleMode) => void;
  setVehiclesEnabled: (enabled: boolean) => void;
  setSquadSize: (size: SquadSize) => void;
  setBattleMode: (mode: BattleMode) => void;
  setPlayerTeam: (team: TeamColor) => void;
  setSuitStyle: (style: SuitStyle) => void;
  setCustomLoadoutSlot: (idx: number, kind: WeaponKind | null) => void;
  setTouchControls: (mode: "auto" | "on") => void;
  recordCareerEnd: (won: boolean, galactusKill?: boolean) => void;
  cycleSpectate: (dir: 1 | -1) => void;
  exitSpectate: () => void;
  setCustomBotCount: (n: number | null) => void;
  setStormSpeedMul: (m: number) => void;
  setStartingCredits: (c: number) => void;
  setInfiniteAmmoMutator: (v: boolean) => void;
  setZeroReloadMutator: (v: boolean) => void;
  setLowGravityMutator: (v: boolean) => void;
  setInstantGalactus: (v: boolean) => void;
  setDynamicWeather: (v: boolean) => void;
  setVfxQuality: (v: "high" | "perf") => void;
  pushDamagePopup: (text: string, sx: number, sy: number, color: string, crit?: boolean) => void;
  setTribeOrder: (order: TribeOrder) => void;
  spendCredits: (amount: number) => boolean;
  addCredits: (amount: number) => void;
  addMaterials: (amount: number) => void;
  spendMaterials: (amount: number) => boolean;
  setStormEvent: (ev: Data["stormEvent"], gravityPulseActive?: boolean) => void;
  completeTutorialAction: (key: string) => void;
  advanceTutorialStep: () => void;
  skipTutorialStep: () => void;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  grantSpecialWeapon: (kind: SpecialWeaponKind, sourceLabel: string) => void;
  start: () => void;
  reset: () => void;
  damage: (n: number) => void;
  stormDamage: (n: number) => void;
  addKill: (name: string, opts?: { isBoss?: boolean; isLeader?: boolean; omegaWeapon?: SpecialWeaponKind; noGunGameUpgrade?: boolean }) => void;
  recordShot: (hit: boolean, dmg?: number, weaponKind?: WeaponKind) => void;
  recordDamageDealt: (dmg: number) => void;
  recordVehicleDestroyed: (name: string) => void;
  recordDynamiteDetonation: (count?: number) => void;
  updateMaxSpeed: (kmh: number) => void;
  pushFeed: (text: string) => void;
  markHit: () => void;
};

let feedId = 0;
let lastKillAt = 0;

const DEFAULT_CUSTOM_LOADOUT: (WeaponKind | null)[] = ["ar", "swarm", null, null, null, null, null];

function buildInitialSlots(
  loadout: (WeaponKind | null)[],
  vehicleMode: VehicleMode = "all",
  battleMode: BattleMode = "royale",
): (Weapon | null)[] {
  if (battleMode === "gungame") {
    const startKind = GUN_GAME_LADDER[0]!;
    return [
      { kind: startKind, rarity: 2, mag: WEAPONS[startKind].mag },
      null,
      null,
      null,
      null,
      null,
      null,
    ];
  }
  const isBalancedNormal = vehicleMode === "normal" && battleMode !== "rush";
  const isDefaultLoadout =
    loadout[0] === "ar" && loadout[1] === "swarm" && loadout.slice(2).every((x) => x === null);
  const effectiveLoadout = isBalancedNormal && isDefaultLoadout ? ["ar", null, null, null, null, null, null] : loadout;
  return Array.from({ length: 7 }, (_, i) => {
    const k = effectiveLoadout[i] ?? null;
    if (!k) return null;
    const isOmega = OMEGA_WEAPON_KINDS.includes(k as SpecialWeaponKind);
    return { kind: k, rarity: isOmega ? 5 : isBalancedNormal ? 1 : 2, mag: WEAPONS[k].mag };
  });
}

function initial(
  mapId: MapId = "city",
  startingCredits = 100,
  botOverride: number | null = null,
  battleMode: BattleMode = "royale",
  loadout: (WeaponKind | null)[] = DEFAULT_CUSTOM_LOADOUT,
  vehicleMode: VehicleMode = "all",
): Data {
  const isTutorial = battleMode === "tutorial";
  const isJuggernaut = battleMode === "juggernaut";
  const isBalancedNormal = vehicleMode === "normal" && battleMode !== "rush" && !isTutorial;
  const totalBots = getEffectiveBotCount(mapId, battleMode, botOverride);
  return {
    health: 100,
    shield: 0,
    slots: buildInitialSlots(loadout, vehicleMode, battleMode),
    slot: 0,
    dynamiteSelected: false,
    jetpackFuel: isBalancedNormal ? 100 : JETPACK_MAX_FUEL,
    jetpackActive: false,
    sniperScoped: false,
    sniperZoomIdx: 1,
    sniperRange: null,
    inIronMan: false,
    ironManInvisible: false,
    ironManMach40: false,
    ironManPoison: false,
    ironManShield: false,
    ironManWeapons: false,
    ammo: {
      ar: 150,
      smg: 60,
      shotgun: 12,
      sniper: 6,
      burst: 72,
      handcannon: 21,
      dmr: 30,
      rpg: 6,
      railgun: 9,
      grapple: 20,
      katana: 999,
      swarm: 18,
      blackhole: 4,
      omegaLaser: 8,
    },
    potions: isBalancedNormal ? { shield: 1, med: 0 } : { shield: 2, med: 1 },
    reloading: false,
    using: null,
    kills: 0,
    bossKills: 0,
    leaderKills: 0,
    streak: 0,
    streakText: "",
    streakAt: 0,
    shotsFired: 0,
    shotsHit: 0,
    damageDealt: 0,
    vehiclesDestroyed: 0,
    dynamiteDetonated: 0,
    maxSpeedKmh: 0,
    vehicleHp: 0,
    vehicleMaxHp: 0,
    vehicleName: null,
    alive: totalBots + 1,
    zoneRadius: getStartZone(mapId),
    zoneNext: getStartZone(mapId),
    zoneX: 0,
    zoneZ: 0,
    nextX: 0,
    nextZ: 0,
    stormStage: 0,
    stormLabel: "",
    inZone: true,
    feed: [],
    hitMarker: 0,
    prompt: null,
    allyStatus: [],
    tpRequest: null,
    squadJumpFlash: null,
    supplyDropsActive: 0,
    vehicleSpawnVersion: 0,
    teamCounts: { red: 0, blue: 0, green: 0, yellow: 0 },
    teamScores: { red: 0, blue: 0, green: 0, yellow: 0 },
    captureZones: [],
    tribeOrder: "follow",
    credits: isTutorial ? Math.max(startingCredits, 300) : startingCredits,
    overdriveLeft: 0,
    wingmanLeft: 0,
    overchargeLeft: 0,
    grappleReadyIn: 0,
    gunshipLeft: 0,
    titanMechHud: null,
    teamZonesOwned: 0,
    topKillers: [],
    relics: [],
    deployablesCount: 0,
    spectateIdx: 0,
    spectateLabel: "",
    biomeLabel: "",
    inLava: false,
    lowGravity: false,
    rushWave: battleMode === "rush" ? 1 : 0,
    rushMaxWaves: 5,
    rushBanner: battleMode === "rush" ? "WAVE 1 / 5 · BOSS VANGUARD" : "",
    skyCarrierVaultOpened: false,
    gunGameTier: 0,
    heistStage: "breach",
    heistExtractLeft: battleMode === "heist_tutorial" ? 18 : 65,
    heistExtractTotal: battleMode === "heist_tutorial" ? 18 : 65,
    heistVaultHp: battleMode === "heist" ? 3000 : battleMode === "heist_tutorial" ? 800 : 550,
    heistVaultMaxHp: battleMode === "heist" ? 3000 : battleMode === "heist_tutorial" ? 800 : 550,
    heistVaultShielded: battleMode === "heist" || battleMode === "heist_tutorial",
    heistTurretsAlive: battleMode === "heist" ? 6 : battleMode === "heist_tutorial" ? 2 : 0,
    heistTurretsDestroyed: 0,
    heistTurretsNeeded: battleMode === "heist_tutorial" ? 1 : 3,
    heistDrillPct: 0,
    heistRadarActive: false,
    heistTargetTurret: null,
    vehShieldLeft: 0,
    vehShieldCd: 0,
    vehTurboLeft: 0,
    vehTurboCd: 0,
    vehPerksUnlocked: !isBalancedNormal,
    materials: isTutorial ? 150 : isBalancedNormal ? 60 : 120,
    buildsPlaced: 0,
    weaponDamage: {},
    galactusKilledThisRun: false,
    stormEvent: null,
    gravityPulseActive: false,
    matchDurationSec: 0,
    endCinematicAt: 0,
    tutorialStep: 0,
    tutorialStepJustCleared: false,
    damagePopups: [],
    crownState: isJuggernaut
      ? {
          holderKind: "none",
          holderName: "Unclaimed",
          holderId: -1,
          x: 0,
          y: 0,
          z: 0,
          playerScore: 0,
          botTopScore: 0,
          targetScore: CROWN_TARGET_SCORE,
        }
      : null,
    crownHolderPower: false,
    amongUsState: null,
  };
}

function equipSpecialIntoSlots(
  slots: (Weapon | null)[],
  activeSlot: number,
  special: Weapon,
): { slots: (Weapon | null)[]; nextSlot: number; equipped: boolean } {
  const next = [...slots];
  const existingIdx = next.findIndex((w) => w?.kind === special.kind);
  if (existingIdx >= 0) {
    const cur = next[existingIdx]!;
    next[existingIdx] = {
      ...cur,
      rarity: Math.max(cur.rarity, special.rarity),
      mag: WEAPONS[special.kind].mag,
    };
    return { slots: next, nextSlot: existingIdx, equipped: true };
  }
  const emptyIdx = next.indexOf(null);
  if (emptyIdx >= 0) {
    next[emptyIdx] = special;
    return { slots: next, nextSlot: emptyIdx, equipped: true };
  }
  // Never overwrite or downgrade an Omega weapon or any slot of equal/higher rarity.
  let bestReplaceIdx = -1;
  let bestScore = Infinity;
  for (let i = 0; i < next.length; i++) {
    const w = next[i];
    if (!w) continue;
    const isOmega = w.rarity >= 5 || OMEGA_WEAPON_KINDS.includes(w.kind as SpecialWeaponKind);
    if (isOmega || w.rarity >= special.rarity) continue;
    const isSpecial = w.kind === "rpg" || w.kind === "railgun" || w.kind === "grapple";
    const score = (isSpecial ? 100 : 0) + w.rarity * 10 + (i === activeSlot ? 5 : 0);
    if (score < bestScore) {
      bestScore = score;
      bestReplaceIdx = i;
    }
  }
  if (bestReplaceIdx >= 0) {
    next[bestReplaceIdx] = special;
    return { slots: next, nextSlot: bestReplaceIdx, equipped: true };
  }
  return { slots: next, nextSlot: activeSlot, equipped: false };
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: "menu",
  paused: false,
  runSeed: 0,
  mapId: "city",
  amongUsMap: "skeld",
  amongUsRolePref: "random",
  amongUsImpostors: 2,
  amongUsPlayers: 10,
  amongUsJesterEnabled: true,
  amongUsVisualTasks: true,
  amongUsConfirmEjects: true,
  amongUsEfficiencyMode: true,
  amongUsHighEfficiencyMode: false,
  amongUsNoReporting: false,
  amongUsNoTasks: false,
  amongUsKillCd: 18,
  amongUsSpeed: 1,
  amongUsRoleCounts: { ...DEFAULT_AMONGUS_ROLE_COUNTS },
  setAmongUsMap: (amongUsMap) =>
    set((st) => ({
      amongUsMap,
      ...(st.battleMode === "amongus" ? { mapId: amongUsMap === "mini_backrooms" ? "backrooms" : "sky" } : {}),
    })),
  setAmongUsRolePref: (amongUsRolePref) => set({ amongUsRolePref }),
  setAmongUsImpostors: (n) => set({ amongUsImpostors: Math.max(1, Math.min(4999, Math.round(n))) }),
  setAmongUsPlayers: (n) => {
    const clamped = Math.max(8, Math.min(10000, Math.round(n)));
    set((st) => ({
      amongUsPlayers: clamped,
      ...(st.phase === "menu" && st.battleMode === "amongus" ? { alive: clamped } : {}),
    }));
  },
  setAmongUsJesterEnabled: (amongUsJesterEnabled) =>
    set((st) => ({
      amongUsJesterEnabled,
      amongUsRoleCounts: {
        ...st.amongUsRoleCounts,
        jester: amongUsJesterEnabled ? Math.max(1, st.amongUsRoleCounts.jester) : 0,
      },
    })),
  setAmongUsVisualTasks: (amongUsVisualTasks) => set({ amongUsVisualTasks }),
  setAmongUsConfirmEjects: (amongUsConfirmEjects) => set({ amongUsConfirmEjects }),
  setAmongUsEfficiencyMode: (amongUsEfficiencyMode) => set({ amongUsEfficiencyMode }),
  setAmongUsHighEfficiencyMode: (amongUsHighEfficiencyMode) => set({ amongUsHighEfficiencyMode }),
  setAmongUsNoReporting: (amongUsNoReporting) => set({ amongUsNoReporting }),
  setAmongUsNoTasks: (amongUsNoTasks) => set({ amongUsNoTasks }),
  setAmongUsKillCd: (amongUsKillCd) => set({ amongUsKillCd }),
  setAmongUsSpeed: (amongUsSpeed) => set({ amongUsSpeed }),
  setAmongUsRoleCount: (role, count) =>
    set((st) => {
      const nextCount = Math.max(0, Math.min(10000, Math.round(count)));
      return {
        amongUsRoleCounts: { ...st.amongUsRoleCounts, [role]: nextCount },
        ...(role === "jester" ? { amongUsJesterEnabled: nextCount > 0 } : {}),
      };
    }),
  resetAmongUsRoleCounts: () =>
    set({
      amongUsRoleCounts: { ...DEFAULT_AMONGUS_ROLE_COUNTS },
      amongUsJesterEnabled: true,
    }),
  vehicleMode: "all",
  vehiclesEnabled: true,
  opVehiclesEnabled: true,
  onlyVehiclesMode: false,
  difficulty: "normal",
  squadSize: 1,
  battleMode: "royale",
  playerTeam: "blue",
  suitStyle: "classic",
  customLoadout: [...DEFAULT_CUSTOM_LOADOUT],
  touchControls: "auto",
  career: loadCareer(),
  careerRecorded: false,
  customBotCount: null,
  stormSpeedMul: 1,
  startingCredits: 100,
  infiniteAmmoMutator: false,
  zeroReloadMutator: false,
  lowGravityMutator: false,
  instantGalactus: false,
  dynamicWeather: true,
  vfxQuality: "high",
  volume: sound.getVolume(),
  muted: false,
  toggleMute: () => set({ muted: sound.toggleMute() }),
  setVolume: (v) => {
    sound.setVolume(v);
    set({ volume: sound.getVolume() });
  },
  setDifficulty: (difficulty) => set({ difficulty }),
  setMap: (mapId) =>
    set((st) =>
      st.phase === "menu"
        ? { mapId, alive: getEffectiveBotCount(mapId, st.battleMode, st.customBotCount) + 1, zoneRadius: getStartZone(mapId), zoneNext: getStartZone(mapId) }
        : { mapId },
    ),
  setVehicleMode: (vehicleMode) =>
    set((st) => {
      const isBalancedNormal = vehicleMode === "normal" && st.battleMode !== "rush";
      return {
        vehicleMode,
        vehiclesEnabled: vehicleMode !== "off",
        opVehiclesEnabled: vehicleMode === "all" || vehicleMode === "only",
        onlyVehiclesMode: vehicleMode === "only",
        vehPerksUnlocked: !isBalancedNormal,
        ...(st.phase === "menu"
          ? {
              slots: buildInitialSlots(st.customLoadout, vehicleMode, st.battleMode),
              jetpackFuel: isBalancedNormal ? 100 : JETPACK_MAX_FUEL,
              potions: isBalancedNormal ? { shield: 1, med: 0 } : { shield: 2, med: 1 },
            }
          : {}),
      };
    }),
  setVehiclesEnabled: (vehiclesEnabled) =>
    set({
      vehicleMode: vehiclesEnabled ? "all" : "off",
      vehiclesEnabled,
      opVehiclesEnabled: vehiclesEnabled,
      onlyVehiclesMode: false,
      vehPerksUnlocked: true,
    }),
  setSquadSize: (squadSize) => set((s) => ({ squadSize: s.battleMode === "team" ? 1 : squadSize })),
  setBattleMode: (battleMode) =>
    set((st) => {
      const isBalancedNormal = st.vehicleMode === "normal" && battleMode !== "rush";
      const nextMapId =
        battleMode === "amongus"
          ? (st.amongUsMap === "mini_backrooms" ? "backrooms" : "sky")
          : st.mapId;
      return {
        battleMode,
        mapId: nextMapId,
        vehPerksUnlocked: !isBalancedNormal,
        ...(battleMode === "team" || battleMode === "amongus" ? { squadSize: 1 as SquadSize } : {}),
        ...(st.phase === "menu"
          ? {
              alive: battleMode === "amongus" ? st.amongUsPlayers : getEffectiveBotCount(nextMapId, battleMode, st.customBotCount) + 1,
              slots: buildInitialSlots(st.customLoadout, st.vehicleMode, battleMode),
              jetpackFuel: isBalancedNormal ? 100 : JETPACK_MAX_FUEL,
              potions: isBalancedNormal ? { shield: 1, med: 0 } : { shield: 2, med: 1 },
              gunGameTier: 0,
              heistStage: "breach",
              heistExtractLeft: battleMode === "heist_tutorial" ? 18 : 65,
              heistExtractTotal: battleMode === "heist_tutorial" ? 18 : 65,
              heistVaultHp: battleMode === "heist" ? 3000 : battleMode === "heist_tutorial" ? 800 : 550,
              heistVaultMaxHp: battleMode === "heist" ? 3000 : battleMode === "heist_tutorial" ? 800 : 550,
              heistVaultShielded: battleMode === "heist" || battleMode === "heist_tutorial",
              heistTurretsAlive: battleMode === "heist" ? 6 : battleMode === "heist_tutorial" ? 2 : 0,
              heistTurretsDestroyed: 0,
              heistTurretsNeeded: battleMode === "heist_tutorial" ? 1 : 3,
              heistDrillPct: 0,
              heistRadarActive: false,
              heistTargetTurret: null,
            }
          : {}),
      };
    }),
  setPlayerTeam: (playerTeam) => set({ playerTeam }),
  setSuitStyle: (suitStyle) => set({ suitStyle }),
  setCustomLoadoutSlot: (idx, kind) =>
    set((st) => {
      if (idx < 0 || idx >= 7) return st;
      const next = [...st.customLoadout];
      next[idx] = kind;
      return st.phase === "menu" ? { customLoadout: next, slots: buildInitialSlots(next, st.vehicleMode, st.battleMode) } : { customLoadout: next };
    }),
  setTouchControls: (touchControls) => set({ touchControls }),
  recordCareerEnd: (won, galactusKill = false) => {
    const s = get();
    if (galactusKill) {
      const next: CareerStats = { ...s.career, totalGalactusKills: s.career.totalGalactusKills + 1 };
      saveCareer(next);
      set({ career: next, galactusKilledThisRun: true });
      return;
    }
    if (s.careerRecorded) return;
    const durSec = Math.max(1, Math.round(matchClockHook?.() ?? 0));
    const next: CareerStats = {
      matches: s.career.matches + 1,
      wins: s.career.wins + (won ? 1 : 0),
      totalKills: s.career.totalKills + s.kills,
      totalBossKills: s.career.totalBossKills + s.bossKills,
      totalGalactusKills: s.career.totalGalactusKills,
      bestKills: Math.max(s.career.bestKills, s.kills),
    };
    saveCareer(next);
    set({ career: next, careerRecorded: true, matchDurationSec: durSec, endCinematicAt: Date.now() });
  },
  cycleSpectate: (dir) => set((s) => ({ spectateIdx: Math.max(0, s.spectateIdx + dir) })),
  exitSpectate: () => {
    const s = get();
    s.recordCareerEnd(false);
    set({ phase: "dead", paused: false });
  },
  setCustomBotCount: (customBotCount) =>
    set((st) =>
      st.phase === "menu"
        ? { customBotCount, alive: getEffectiveBotCount(st.mapId, st.battleMode, customBotCount) + 1 }
        : { customBotCount },
    ),
  setStormSpeedMul: (stormSpeedMul) => set({ stormSpeedMul }),
  setStartingCredits: (startingCredits) =>
    set((st) => (st.phase === "menu" ? { startingCredits, credits: startingCredits } : { startingCredits })),
  setInfiniteAmmoMutator: (infiniteAmmoMutator) => set({ infiniteAmmoMutator }),
  setZeroReloadMutator: (zeroReloadMutator) => set({ zeroReloadMutator }),
  setLowGravityMutator: (lowGravityMutator) => set({ lowGravityMutator }),
  setInstantGalactus: (instantGalactus) => set({ instantGalactus }),
  setDynamicWeather: (dynamicWeather) => set({ dynamicWeather }),
  setVfxQuality: (vfxQuality) => set({ vfxQuality }),
  pushDamagePopup: (text, sx, sy, color, crit = false) =>
    set((s) => {
      const now = Date.now();
      const fresh = s.damagePopups.filter((p) => now - p.at < 750).slice(-9);
      return {
        damagePopups: [...fresh, { id: now + Math.random(), text, color, crit, sx, sy, at: now }],
      };
    }),
  setTribeOrder: (tribeOrder) => {
    sound.uiClick();
    const label =
      tribeOrder === "follow" ? "FOLLOW & ESCORT ME" :
      tribeOrder === "hold" ? "HOLD THIS POSITION" :
      tribeOrder === "rush" ? "RUSH ZONES & ENEMIES" :
      "HUNT VEHICLES";
    set({ tribeOrder });
    get().pushFeed(`🧭 Tribe Order: ${label}`);
  },
  spendCredits: (amount) => {
    const s = get();
    if (s.credits < amount) return false;
    set({ credits: s.credits - amount });
    return true;
  },
  addCredits: (amount) => set((s) => ({ credits: s.credits + Math.max(0, Math.round(amount)) })),
  addMaterials: (amount) => set((s) => ({ materials: Math.min(999, s.materials + Math.max(0, Math.round(amount))) })),
  spendMaterials: (amount) => {
    const s = get();
    if (s.materials < amount) return false;
    set({ materials: s.materials - amount });
    return true;
  },
  setStormEvent: (stormEvent, gravityPulseActive) =>
    set((s) => ({ stormEvent, gravityPulseActive: gravityPulseActive ?? s.gravityPulseActive })),
  completeTutorialAction: (key) => {
    const s = get();
    if ((s.battleMode !== "tutorial" && s.battleMode !== "heist_tutorial") || s.tutorialStepJustCleared) return;
    const list = s.battleMode === "heist_tutorial" ? HEIST_TUTORIAL_STEPS : TUTORIAL_STEPS;
    const step = list[s.tutorialStep];
    if (!step || step.key !== key) return;
    sound.streakChime(2);
    set({ tutorialStepJustCleared: true });
  },
  advanceTutorialStep: () => {
    const s = get();
    if (s.battleMode !== "tutorial" && s.battleMode !== "heist_tutorial") return;
    const list = s.battleMode === "heist_tutorial" ? HEIST_TUTORIAL_STEPS : TUTORIAL_STEPS;
    const nextIdx = s.tutorialStep + 1;
    if (nextIdx >= list.length) {
      sound.matchResult(true);
      s.recordCareerEnd(true);
      set({ tutorialStep: nextIdx, tutorialStepJustCleared: false, phase: "won", alive: 1 });
      return;
    }
    set({ tutorialStep: nextIdx, tutorialStepJustCleared: false });
  },
  skipTutorialStep: () => {
    const s = get();
    if (s.battleMode !== "tutorial" && s.battleMode !== "heist_tutorial") return;
    sound.uiClick();
    s.advanceTutorialStep();
  },
  setPaused: (paused) => set({ paused }),
  togglePaused: () =>
    set((st) => (st.phase === "playing" || st.phase === "dive" || st.phase === "bus" ? { paused: !st.paused } : st)),
  grantSpecialWeapon: (kind, sourceLabel) => {
    const s = get();
    if (s.battleMode === "gungame") {
      set({ shield: Math.min(100, s.shield + 30), credits: s.credits + 100 });
      s.pushFeed(`🔫 Gun Game (${sourceLabel}): +100 Credits & +30 Shield (Kills upgrade gun)`);
      return;
    }
    const isOmega = OMEGA_WEAPON_KINDS.includes(kind);
    const specWeapon: Weapon = { kind, rarity: isOmega ? 5 : 4, mag: WEAPONS[kind].mag };
    const { slots, nextSlot, equipped } = equipSpecialIntoSlots(s.slots, s.slot, specWeapon);
    const ammo = {
      ...s.ammo,
      rpg: s.ammo.rpg + (kind === "rpg" ? 5 : 2),
      railgun: s.ammo.railgun + (kind === "railgun" ? 6 : 3),
      grapple: s.ammo.grapple + (kind === "grapple" ? 10 : 4),
      swarm: s.ammo.swarm + (kind === "swarm" ? 12 : 4),
      blackhole: s.ammo.blackhole + (kind === "blackhole" ? 6 : 0),
      omegaLaser: s.ammo.omegaLaser + (kind === "omegaLaser" ? 12 : 0),
    };
    set({ slots, slot: nextSlot, dynamiteSelected: equipped ? false : s.dynamiteSelected, ammo });
    get().pushFeed(
      equipped
        ? `${sourceLabel}: ${isOmega ? "OMEGA" : "Mythic"} ${WEAPONS[kind].name} equipped!`
        : `${sourceLabel}: Loadout kept — bonus ${WEAPONS[kind].name} ammo granted!`,
    );
  },
  ...initial("city"),
  start: () => {
    lastKillAt = 0;
    const st = get();
    const isAmong = st.battleMode === "amongus";
    const startMap = isAmong ? (st.amongUsMap === "mini_backrooms" ? "backrooms" : "sky") : st.mapId;
    set({
      ...initial(startMap, st.startingCredits, st.customBotCount, st.battleMode, st.customLoadout, st.vehicleMode),
      mapId: startMap,
      phase: isAmong ? "playing" : "bus",
      paused: false,
      careerRecorded: false,
      runSeed: Date.now(),
    });
  },
  reset: () => {
    lastKillAt = 0;
    const st = get();
    set({
      ...initial(st.mapId, st.startingCredits, st.customBotCount, st.battleMode, st.customLoadout, st.vehicleMode),
      phase: "menu",
      paused: false,
      careerRecorded: false,
    });
  },
  damage: (n) => {
    const s = get();
    if (s.phase !== "playing" || s.paused) return;
    if (s.inIronMan && s.ironManShield) {
      sound.hurt(true);
      if (s.shield < 100) set({ shield: 100 });
      return;
    }
    const absorbed = Math.min(s.shield, n);
    const rawHealth = Math.max(0, s.health - (n - absorbed));
    const health = s.battleMode === "tutorial" || s.battleMode === "heist_tutorial" ? Math.max(25, rawHealth) : rawHealth;
    sound.hurt(absorbed > 0);
    if (health <= 0) {
      const savior = squadReviveHook?.() ?? null;
      if (savior) {
        sound.consumableDone("med");
        set({ health: 65, shield: Math.max(s.shield - absorbed, 35) });
        const roleLabel = s.battleMode === "team" ? "Tribe" : "Squadmate";
        get().pushFeed(`✚ ${roleLabel} ${savior} revived you (+65 HP & +35 Shield)!`);
        return;
      }
      if (spectateCheckHook?.()) {
        sound.matchResult(false);
        set({ shield: s.shield - absorbed, health: 0, phase: "spectating", spectateIdx: 0, paused: false });
        get().pushFeed("🎥 Eliminated — Spectating your surviving teammates!");
        return;
      }
      sound.matchResult(false);
      set({ shield: s.shield - absorbed, health: 0, phase: "dead", paused: false });
      get().recordCareerEnd(false);
      return;
    }
    set({ shield: s.shield - absorbed, health });
  },
  stormDamage: (n) => {
    const s = get();
    if (s.phase !== "playing" || s.paused) return;
    if (s.inIronMan && s.ironManShield) return;
    const health = Math.max(0, s.health - n);
    sound.stormTick();
    if (health <= 0) {
      if (spectateCheckHook?.()) {
        sound.matchResult(false);
        set({ health: 0, phase: "spectating", spectateIdx: 0, paused: false });
        get().pushFeed("🎥 Eliminated — Spectating your surviving teammates!");
        return;
      }
      sound.matchResult(false);
      set({ health: 0, phase: "dead", paused: false });
      get().recordCareerEnd(false);
      return;
    }
    set({ health });
  },
  addKill: (name, opts) => {
    const s = get();
    const isBoss = !!opts?.isBoss;
    const isLeader = !!opts?.isLeader;
    const now = Date.now();
    const streak = now - lastKillAt <= 8000 ? s.streak + 1 : 1;
    lastKillAt = now;
    const streakLabel =
      streak === 2 ? "DOUBLE KILL!" :
      streak === 3 ? "TRIPLE KILL!" :
      streak === 4 ? "MEGA KILL!" :
      streak === 5 ? "RAMPAGE!" :
      streak >= 6 ? `UNSTOPPABLE! (${streak}x)` :
      isBoss ? "BOSS ELIMINATED!" :
      isLeader ? "ENEMY LEADER SLAIN!" : "";

    if (isBoss || isLeader) sound.bossAlert();
    else if (streak >= 2) sound.streakChime(streak);
    else sound.killChime();

    let nextSlots = [...s.slots];
    let nextSlot = s.slot;
    let nextAmmo = { ...s.ammo };
    let nextPotions = { ...s.potions };
    let nextFuel = s.jetpackFuel;
    let bossRewardLabel = "";

    let bossEquipped = false;
    const isGunGame = s.battleMode === "gungame";
    const canUpgradeGunGame = isGunGame && !opts?.noGunGameUpgrade;
    let gunGameNextTier = s.gunGameTier;
    let gunGameWon = false;
    let gunGamePromotedName = "";
    if (canUpgradeGunGame) {
      gunGameNextTier = s.gunGameTier + 1;
      if (gunGameNextTier >= GUN_GAME_LADDER.length) {
        gunGameWon = true;
        gunGameNextTier = GUN_GAME_LADDER.length - 1;
      } else {
        const nextKind = GUN_GAME_LADDER[gunGameNextTier]!;
        const nextRarity = (gunGameNextTier >= 9 ? 5 : gunGameNextTier >= 6 ? 4 : gunGameNextTier >= 3 ? 3 : 2) as 1 | 2 | 3 | 4 | 5;
        nextSlots = [
          { kind: nextKind, rarity: nextRarity, mag: WEAPONS[nextKind].mag },
          null,
          null,
          null,
          null,
          null,
          null,
        ];
        nextSlot = 0;
        nextAmmo = {
          ...nextAmmo,
          [nextKind]: Math.max(nextAmmo[nextKind], WEAPONS[nextKind].mag * 5),
        };
        nextFuel = Math.min(JETPACK_MAX_FUEL, nextFuel + 120);
        gunGamePromotedName = WEAPONS[nextKind].name;
      }
    } else if (!isGunGame && (isBoss || isLeader)) {
      const ownedKinds = nextSlots.filter((w): w is Weapon => !!w).map((w) => w.kind);
      const unownedOmega = OMEGA_WEAPON_KINDS.filter((k) => !ownedKinds.includes(k));
      const omegaPool = unownedOmega.length ? unownedOmega : OMEGA_WEAPON_KINDS;
      const pickedKind: SpecialWeaponKind =
        opts?.omegaWeapon && OMEGA_WEAPON_KINDS.includes(opts.omegaWeapon)
          ? opts.omegaWeapon
          : omegaPool[Math.floor(Math.random() * omegaPool.length)]!;
      const special: Weapon = { kind: pickedKind, rarity: 5, mag: WEAPONS[pickedKind].mag };
      const equippedRes = equipSpecialIntoSlots(nextSlots, nextSlot, special);
      nextSlots = equippedRes.slots;
      nextSlot = equippedRes.nextSlot;
      bossEquipped = equippedRes.equipped;
      bossRewardLabel = WEAPONS[special.kind].name;
      nextAmmo = {
        ...nextAmmo,
        ar: nextAmmo.ar + 60,
        smg: nextAmmo.smg + 45,
        shotgun: nextAmmo.shotgun + 12,
        sniper: nextAmmo.sniper + 6,
        rpg: nextAmmo.rpg + 4,
        railgun: nextAmmo.railgun + 6,
        grapple: nextAmmo.grapple + 10,
        swarm: nextAmmo.swarm + (pickedKind === "swarm" ? 12 : 6),
        blackhole: nextAmmo.blackhole + (pickedKind === "blackhole" ? 6 : 2),
        omegaLaser: nextAmmo.omegaLaser + (pickedKind === "omegaLaser" ? 10 : 4),
      };
      nextPotions = { shield: nextPotions.shield + 1, med: nextPotions.med + 1 };
      nextFuel = Math.min(JETPACK_MAX_FUEL, nextFuel + (isBoss ? 120 : 90));
    }

    const earnedCredits = isBoss ? 200 : isLeader ? 150 : 50 + Math.min(4, streak - 1) * 20;
    let nextRelics = s.relics;
    let newRelicKind: BossRelicKind | null = null;
    if (isBoss) {
      const order: BossRelicKind[] = ["vampire", "thruster", "aegis", "fury"];
      const pick = order.find((r) => !s.relics.includes(r)) ?? null;
      if (pick) {
        newRelicKind = pick;
        nextRelics = [...s.relics, pick];
      }
    }
    const hasVamp = nextRelics.includes("vampire");
    const nextHp = canUpgradeGunGame ? Math.min(100, s.health + 25) : hasVamp ? Math.min(100, s.health + 12) : s.health;
    const nextSh = canUpgradeGunGame ? Math.min(100, s.shield + 25) : hasVamp ? Math.min(100, s.shield + 8) : isLeader ? Math.min(100, s.shield + 30) : s.shield;
    set({
      kills: s.kills + 1,
      bossKills: s.bossKills + (isBoss ? 1 : 0),
      leaderKills: s.leaderKills + (isLeader ? 1 : 0),
      credits: s.credits + earnedCredits,
      materials: Math.min(999, s.materials + (isBoss || isLeader ? 50 : 30)),
      relics: nextRelics,
      health: nextHp,
      shield: nextSh,
      streak,
      streakText: gunGameWon ? "🏆 FINAL KATANA KILL!" : streakLabel,
      streakAt: streakLabel || gunGameWon ? now : s.streakAt,
      slots: nextSlots,
      slot: nextSlot,
      gunGameTier: gunGameNextTier,
      dynamiteSelected: (canUpgradeGunGame || ((isBoss || isLeader) && bossEquipped)) ? false : s.dynamiteSelected,
      ammo: nextAmmo,
      potions: nextPotions,
      jetpackFuel: nextFuel,
    });
    if (newRelicKind) {
      const info = BOSS_RELIC_INFO[newRelicKind];
      get().pushFeed(`✨ BOSS RELIC UNLOCKED: ${info.icon} ${info.name} (${info.desc})!`);
    }
    if (gunGameWon) {
      sound.matchResult(true);
      get().pushFeed("🔫 🏆 TIER 11 OMEGA KATANA ELIMINATION — GUN GAME VICTORY!");
      get().recordCareerEnd(true);
      set({ phase: "won", alive: 1 });
      return;
    }
    if (canUpgradeGunGame && gunGamePromotedName) {
      get().pushFeed(`🔫 TIER ${gunGameNextTier + 1}/${GUN_GAME_LADDER.length}: ${gunGamePromotedName}! (+25 HP/Sh, +Ammo)`);
    } else if (isGunGame && opts?.noGunGameUpgrade) {
      get().pushFeed(`🔫 Assist/Deployable KO: ${name} (Direct eliminations upgrade weapon)`);
    } else if (isBoss) {
      get().pushFeed(
        bossEquipped
          ? `BOSS ELIMINATED: ${name} (+${earnedCredits} Cr, OMEGA ${bossRewardLabel}!)`
          : `BOSS ELIMINATED: ${name} (+${earnedCredits} Cr & Omega Ammo — Max Loadout kept!)`,
      );
    } else if (isLeader) {
      get().pushFeed(
        bossEquipped
          ? `👑 ENEMY LEADER SLAIN: ${name} (+${earnedCredits} Cr, OMEGA ${bossRewardLabel}!)`
          : `👑 ENEMY LEADER SLAIN: ${name} (+${earnedCredits} Cr & Omega Ammo!)`,
      );
    }
    else if (streak >= 2) get().pushFeed(`You eliminated ${name} (${streakLabel} · +${earnedCredits} Cr)`);
    else get().pushFeed(`You eliminated ${name} (+${earnedCredits} Cr)`);
    if (s.battleMode === "tutorial") get().completeTutorialAction("eliminate");
    if (s.battleMode === "heist_tutorial") get().completeTutorialAction("armor");
  },
  recordShot: (hit, dmg = 0, weaponKind) =>
    set((s) => ({
      shotsFired: s.shotsFired + 1,
      shotsHit: s.shotsHit + (hit ? 1 : 0),
      damageDealt: s.damageDealt + Math.round(dmg),
      ...(weaponKind && dmg > 0
        ? { weaponDamage: { ...s.weaponDamage, [weaponKind]: (s.weaponDamage[weaponKind] ?? 0) + Math.round(dmg) } }
        : {}),
    })),
  recordDamageDealt: (dmg) =>
    set((s) => ({ damageDealt: s.damageDealt + Math.max(0, Math.round(dmg)) })),
  recordVehicleDestroyed: (name) =>
    set((s) => ({
      vehiclesDestroyed: s.vehiclesDestroyed + 1,
      credits: s.credits + 60,
      feed: [...s.feed, { id: ++feedId, text: `Destroyed ${name} (+60 Cr)` }].slice(-5),
    })),
  recordDynamiteDetonation: (count = 1) =>
    set((s) => ({ dynamiteDetonated: s.dynamiteDetonated + count, credits: s.credits + count * 15 })),
  updateMaxSpeed: (kmh) => {
    if (kmh > get().maxSpeedKmh) set({ maxSpeedKmh: Math.round(kmh) });
  },
  pushFeed: (text) => set((s) => ({ feed: [...s.feed, { id: ++feedId, text }].slice(-5) })),
  markHit: () => set({ hitMarker: Date.now() }),
}));
