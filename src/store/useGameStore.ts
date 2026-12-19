import { create } from "zustand";
import type { Difficulty } from "../lib/botActions";
import type { MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { WEAPONS, type Weapon, type WeaponKind } from "../lib/weapons";

export type Phase = "menu" | "bus" | "dive" | "playing" | "dead" | "won";
export type VehicleMode = "all" | "normal" | "off";
export type FeedEntry = { id: number; text: string };

export const TOTAL_BOTS = 119;
export const BACKROOMS_BOTS = 500;
export function getTotalBots(mapId: MapId): number {
  return mapId === "backrooms" ? BACKROOMS_BOTS : TOTAL_BOTS;
}
export const START_ZONE = 820;
/** Storm damage per second, by storm stage. */
export const STORM_DPS = [1, 2, 4, 6, 8, 10, 12];

type Data = {
  health: number;
  shield: number;
  slots: (Weapon | null)[];
  slot: number;
  dynamiteSelected: boolean;
  jetpackFuel: number;
  jetpackActive: boolean;
  inIronMan: boolean;
  ironManInvisible: boolean;
  ironManMach40: boolean;
  ironManPoison: boolean;
  ironManShield: boolean;
  ammo: Record<WeaponKind, number>;
  potions: { shield: number; med: number };
  reloading: boolean;
  using: string | null;
  kills: number;
  bossKills: number;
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
};

type GameState = Data & {
  phase: Phase;
  runSeed: number;
  mapId: MapId;
  vehicleMode: VehicleMode;
  vehiclesEnabled: boolean;
  opVehiclesEnabled: boolean;
  difficulty: Difficulty;
  volume: number;
  muted: boolean;
  toggleMute: () => void;
  setVolume: (v: number) => void;
  setDifficulty: (d: Difficulty) => void;
  setMap: (id: MapId) => void;
  setVehicleMode: (mode: VehicleMode) => void;
  setVehiclesEnabled: (enabled: boolean) => void;
  start: () => void;
  reset: () => void;
  damage: (n: number) => void;
  stormDamage: (n: number) => void;
  addKill: (name: string, opts?: { isBoss?: boolean }) => void;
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

function initial(mapId: MapId = "city"): Data {
  return {
    health: 100,
    shield: 0,
    slots: [{ kind: "ar", rarity: 2, mag: 30 }, null, null],
    slot: 0,
    dynamiteSelected: false,
    jetpackFuel: 100,
    jetpackActive: false,
    inIronMan: false,
    ironManInvisible: false,
    ironManMach40: false,
    ironManPoison: false,
    ironManShield: false,
    ammo: { ar: 150, smg: 60, shotgun: 12, sniper: 6, burst: 72, handcannon: 21, dmr: 30 },
    potions: { shield: 2, med: 1 },
    reloading: false,
    using: null,
    kills: 0,
    bossKills: 0,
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
    alive: getTotalBots(mapId) + 1,
    zoneRadius: START_ZONE,
    zoneNext: START_ZONE,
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
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: "menu",
  runSeed: 0,
  mapId: "city",
  vehicleMode: "all",
  vehiclesEnabled: true,
  opVehiclesEnabled: true,
  difficulty: "normal",
  volume: sound.getVolume(),
  muted: false,
  toggleMute: () => set({ muted: sound.toggleMute() }),
  setVolume: (v) => {
    sound.setVolume(v);
    set({ volume: sound.getVolume() });
  },
  setDifficulty: (difficulty) => set({ difficulty }),
  setMap: (mapId) =>
    set((st) => (st.phase === "menu" ? { mapId, alive: getTotalBots(mapId) + 1 } : { mapId })),
  setVehicleMode: (vehicleMode) =>
    set({
      vehicleMode,
      vehiclesEnabled: vehicleMode !== "off",
      opVehiclesEnabled: vehicleMode === "all",
    }),
  setVehiclesEnabled: (vehiclesEnabled) =>
    set({
      vehicleMode: vehiclesEnabled ? "all" : "off",
      vehiclesEnabled,
      opVehiclesEnabled: vehiclesEnabled,
    }),
  ...initial("city"),
  start: () => {
    lastKillAt = 0;
    set({ ...initial(get().mapId), phase: "bus", runSeed: Date.now() });
  },
  reset: () => {
    lastKillAt = 0;
    set({ ...initial(get().mapId), phase: "menu" });
  },
  damage: (n) => {
    const s = get();
    if (s.phase !== "playing") return;
    if (s.inIronMan && s.ironManShield) {
      sound.hurt(true);
      if (s.shield < 100) set({ shield: 100 });
      return;
    }
    const absorbed = Math.min(s.shield, n);
    const health = Math.max(0, s.health - (n - absorbed));
    sound.hurt(absorbed > 0);
    if (health <= 0) sound.matchResult(false);
    set({ shield: s.shield - absorbed, health, ...(health <= 0 ? { phase: "dead" as const } : {}) });
  },
  stormDamage: (n) => {
    const s = get();
    if (s.phase !== "playing") return;
    if (s.inIronMan && s.ironManShield) return;
    const health = Math.max(0, s.health - n);
    sound.stormTick();
    if (health <= 0) sound.matchResult(false);
    set({ health, ...(health <= 0 ? { phase: "dead" as const } : {}) });
  },
  addKill: (name, opts) => {
    const s = get();
    const isBoss = !!opts?.isBoss;
    const now = Date.now();
    const streak = now - lastKillAt <= 8000 ? s.streak + 1 : 1;
    lastKillAt = now;
    const streakLabel =
      streak === 2 ? "DOUBLE KILL!" :
      streak === 3 ? "TRIPLE KILL!" :
      streak === 4 ? "MEGA KILL!" :
      streak === 5 ? "RAMPAGE!" :
      streak >= 6 ? `UNSTOPPABLE! (${streak}x)` :
      isBoss ? "BOSS ELIMINATED!" : "";

    if (isBoss) sound.bossAlert();
    else if (streak >= 2) sound.streakChime(streak);
    else sound.killChime();

    let nextSlots = s.slots;
    let nextAmmo = s.ammo;
    let nextPotions = s.potions;
    if (isBoss) {
      nextSlots = [...s.slots];
      const cur = nextSlots[s.slot] ?? nextSlots.find((x) => x !== null) ?? null;
      const targetIdx = nextSlots[s.slot] ? s.slot : Math.max(0, nextSlots.findIndex((x) => x !== null));
      if (cur) {
        nextSlots[targetIdx] = { ...cur, rarity: Math.min(4, cur.rarity + 1), mag: WEAPONS[cur.kind].mag };
      } else {
        nextSlots[0] = { kind: "ar", rarity: 4, mag: WEAPONS.ar.mag };
      }
      nextAmmo = {
        ...s.ammo,
        ar: s.ammo.ar + 60,
        smg: s.ammo.smg + 45,
        shotgun: s.ammo.shotgun + 12,
        sniper: s.ammo.sniper + 6,
      };
      nextPotions = { shield: s.potions.shield + 1, med: s.potions.med + 1 };
    }

    set({
      kills: s.kills + 1,
      bossKills: s.bossKills + (isBoss ? 1 : 0),
      streak,
      streakText: streakLabel,
      streakAt: streakLabel ? now : s.streakAt,
      slots: nextSlots,
      ammo: nextAmmo,
      potions: nextPotions,
    });
    if (isBoss) get().pushFeed(`BOSS ELIMINATED: ${name} (+Mythic Upgrade & Supplies!)`);
    else if (streak >= 2) get().pushFeed(`You eliminated ${name} (${streakLabel})`);
    else get().pushFeed(`You eliminated ${name}`);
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
      feed: [...s.feed, { id: ++feedId, text: `Destroyed ${name}` }].slice(-5),
    })),
  recordDynamiteDetonation: (count = 1) =>
    set((s) => ({ dynamiteDetonated: s.dynamiteDetonated + count })),
  updateMaxSpeed: (kmh) => {
    if (kmh > get().maxSpeedKmh) set({ maxSpeedKmh: Math.round(kmh) });
  },
  pushFeed: (text) => set((s) => ({ feed: [...s.feed, { id: ++feedId, text }].slice(-5) })),
  markHit: () => set({ hitMarker: Date.now() }),
}));
