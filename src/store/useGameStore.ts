import { create } from "zustand";
import type { Difficulty } from "../lib/botActions";
import type { MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { rollSpecialWeapon, WEAPONS, type SpecialWeaponKind, type Weapon, type WeaponKind } from "../lib/weapons";

export type Phase = "menu" | "bus" | "dive" | "playing" | "dead" | "won";
export type VehicleMode = "all" | "only" | "normal" | "off";
export type SquadSize = 1 | 2 | 4;
export type BattleMode = "royale" | "team";
export type TribeOrder = "follow" | "hold" | "rush" | "vehicles";
export type TeamColor = "red" | "blue" | "green" | "yellow";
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
  titanMechHud: null | { hp: number; maxHp: number; x: number; z: number };
  teamZonesOwned: number;
  topKillers: TopKillerEntry[];
  biomeLabel: string;
  inLava: boolean;
  lowGravity: boolean;
};

type GameState = Data & {
  phase: Phase;
  paused: boolean;
  runSeed: number;
  mapId: MapId;
  vehicleMode: VehicleMode;
  vehiclesEnabled: boolean;
  opVehiclesEnabled: boolean;
  onlyVehiclesMode: boolean;
  difficulty: Difficulty;
  squadSize: SquadSize;
  battleMode: BattleMode;
  playerTeam: TeamColor;
  customBotCount: number | null;
  stormSpeedMul: number;
  startingCredits: number;
  infiniteAmmoMutator: boolean;
  lowGravityMutator: boolean;
  instantGalactus: boolean;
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
  setCustomBotCount: (n: number | null) => void;
  setStormSpeedMul: (m: number) => void;
  setStartingCredits: (c: number) => void;
  setInfiniteAmmoMutator: (v: boolean) => void;
  setLowGravityMutator: (v: boolean) => void;
  setInstantGalactus: (v: boolean) => void;
  setTribeOrder: (order: TribeOrder) => void;
  spendCredits: (amount: number) => boolean;
  addCredits: (amount: number) => void;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  grantSpecialWeapon: (kind: SpecialWeaponKind, sourceLabel: string) => void;
  start: () => void;
  reset: () => void;
  damage: (n: number) => void;
  stormDamage: (n: number) => void;
  addKill: (name: string, opts?: { isBoss?: boolean; isLeader?: boolean }) => void;
  recordShot: (hit: boolean, dmg?: number) => void;
  recordDamageDealt: (dmg: number) => void;
  recordVehicleDestroyed: (name: string) => void;
  recordDynamiteDetonation: (count?: number) => void;
  updateMaxSpeed: (kmh: number) => void;
  pushFeed: (text: string) => void;
  markHit: () => void;
};

let feedId = 0;
let lastKillAt = 0;

function initial(mapId: MapId = "city", startingCredits = 100, botOverride: number | null = null): Data {
  const totalBots = botOverride ?? getTotalBots(mapId);
  return {
    health: 100,
    shield: 0,
    slots: [{ kind: "ar", rarity: 2, mag: 30 }, null, null],
    slot: 0,
    dynamiteSelected: false,
    jetpackFuel: JETPACK_MAX_FUEL,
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
      blackhole: 4,
      omegaLaser: 8,
    },
    potions: { shield: 2, med: 1 },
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
    credits: startingCredits,
    overdriveLeft: 0,
    wingmanLeft: 0,
    overchargeLeft: 0,
    grappleReadyIn: 0,
    titanMechHud: null,
    teamZonesOwned: 0,
    topKillers: [],
    biomeLabel: "",
    inLava: false,
    lowGravity: false,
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
    const isOmega = w.rarity >= 5 || w.kind === "blackhole" || w.kind === "omegaLaser";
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
  vehicleMode: "all",
  vehiclesEnabled: true,
  opVehiclesEnabled: true,
  onlyVehiclesMode: false,
  difficulty: "normal",
  squadSize: 1,
  battleMode: "royale",
  playerTeam: "blue",
  customBotCount: null,
  stormSpeedMul: 1,
  startingCredits: 100,
  infiniteAmmoMutator: false,
  lowGravityMutator: false,
  instantGalactus: false,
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
        ? { mapId, alive: (st.customBotCount ?? getTotalBots(mapId)) + 1, zoneRadius: getStartZone(mapId), zoneNext: getStartZone(mapId) }
        : { mapId },
    ),
  setVehicleMode: (vehicleMode) =>
    set({
      vehicleMode,
      vehiclesEnabled: vehicleMode !== "off",
      opVehiclesEnabled: vehicleMode === "all" || vehicleMode === "only",
      onlyVehiclesMode: vehicleMode === "only",
    }),
  setVehiclesEnabled: (vehiclesEnabled) =>
    set({
      vehicleMode: vehiclesEnabled ? "all" : "off",
      vehiclesEnabled,
      opVehiclesEnabled: vehiclesEnabled,
      onlyVehiclesMode: false,
    }),
  setSquadSize: (squadSize) => set((s) => ({ squadSize: s.battleMode === "team" ? 1 : squadSize })),
  setBattleMode: (battleMode) => set({ battleMode, ...(battleMode === "team" ? { squadSize: 1 as SquadSize } : {}) }),
  setPlayerTeam: (playerTeam) => set({ playerTeam }),
  setCustomBotCount: (customBotCount) =>
    set((st) =>
      st.phase === "menu"
        ? { customBotCount, alive: (customBotCount ?? getTotalBots(st.mapId)) + 1 }
        : { customBotCount },
    ),
  setStormSpeedMul: (stormSpeedMul) => set({ stormSpeedMul }),
  setStartingCredits: (startingCredits) =>
    set((st) => (st.phase === "menu" ? { startingCredits, credits: startingCredits } : { startingCredits })),
  setInfiniteAmmoMutator: (infiniteAmmoMutator) => set({ infiniteAmmoMutator }),
  setLowGravityMutator: (lowGravityMutator) => set({ lowGravityMutator }),
  setInstantGalactus: (instantGalactus) => set({ instantGalactus }),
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
  setPaused: (paused) => set({ paused }),
  togglePaused: () =>
    set((st) => (st.phase === "playing" || st.phase === "dive" || st.phase === "bus" ? { paused: !st.paused } : st)),
  grantSpecialWeapon: (kind, sourceLabel) => {
    const s = get();
    const isOmega = kind === "blackhole" || kind === "omegaLaser";
    const specWeapon: Weapon = { kind, rarity: isOmega ? 5 : 4, mag: WEAPONS[kind].mag };
    const { slots, nextSlot, equipped } = equipSpecialIntoSlots(s.slots, s.slot, specWeapon);
    const ammo = {
      ...s.ammo,
      rpg: s.ammo.rpg + (kind === "rpg" ? 5 : 2),
      railgun: s.ammo.railgun + (kind === "railgun" ? 6 : 3),
      grapple: s.ammo.grapple + (kind === "grapple" ? 10 : 4),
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
    set({ ...initial(st.mapId, st.startingCredits, st.customBotCount), phase: "bus", paused: false, runSeed: Date.now() });
  },
  reset: () => {
    lastKillAt = 0;
    const st = get();
    set({ ...initial(st.mapId, st.startingCredits, st.customBotCount), phase: "menu", paused: false });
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
    const health = Math.max(0, s.health - (n - absorbed));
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
      sound.matchResult(false);
    }
    set({ shield: s.shield - absorbed, health, ...(health <= 0 ? { phase: "dead" as const, paused: false } : {}) });
  },
  stormDamage: (n) => {
    const s = get();
    if (s.phase !== "playing" || s.paused) return;
    if (s.inIronMan && s.ironManShield) return;
    const health = Math.max(0, s.health - n);
    sound.stormTick();
    if (health <= 0) sound.matchResult(false);
    set({ health, ...(health <= 0 ? { phase: "dead" as const, paused: false } : {}) });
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
    if (isBoss) {
      const ownedKinds = nextSlots.filter((w): w is Weapon => !!w).map((w) => w.kind);
      const special = rollSpecialWeapon(ownedKinds);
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
      };
      nextPotions = { shield: nextPotions.shield + 1, med: nextPotions.med + 1 };
      nextFuel = Math.min(JETPACK_MAX_FUEL, nextFuel + 120);
    } else if (isLeader) {
      nextPotions = { shield: nextPotions.shield + 1, med: nextPotions.med + 1 };
      nextFuel = Math.min(JETPACK_MAX_FUEL, nextFuel + 90);
    }

    const earnedCredits = isBoss ? 200 : isLeader ? 150 : 50 + Math.min(4, streak - 1) * 20;
    set({
      kills: s.kills + 1,
      bossKills: s.bossKills + (isBoss ? 1 : 0),
      leaderKills: s.leaderKills + (isLeader ? 1 : 0),
      credits: s.credits + earnedCredits,
      streak,
      streakText: streakLabel,
      streakAt: streakLabel ? now : s.streakAt,
      slots: nextSlots,
      slot: nextSlot,
      dynamiteSelected: isBoss && bossEquipped ? false : s.dynamiteSelected,
      ammo: nextAmmo,
      potions: nextPotions,
      shield: isLeader ? Math.min(100, s.shield + 30) : s.shield,
      jetpackFuel: nextFuel,
    });
    if (isBoss) {
      get().pushFeed(
        bossEquipped
          ? `BOSS ELIMINATED: ${name} (+${earnedCredits} Cr, Mythic ${bossRewardLabel}!)`
          : `BOSS ELIMINATED: ${name} (+${earnedCredits} Cr & Bonus Supplies — Omega/Max Loadout kept!)`,
      );
    }
    else if (isLeader) get().pushFeed(`👑 ENEMY LEADER SLAIN: ${name} (+${earnedCredits} Cr & Supplies!)`);
    else if (streak >= 2) get().pushFeed(`You eliminated ${name} (${streakLabel} · +${earnedCredits} Cr)`);
    else get().pushFeed(`You eliminated ${name} (+${earnedCredits} Cr)`);
  },
  recordShot: (hit, dmg = 0) =>
    set((s) => ({
      shotsFired: s.shotsFired + 1,
      shotsHit: s.shotsHit + (hit ? 1 : 0),
      damageDealt: s.damageDealt + Math.round(dmg),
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
