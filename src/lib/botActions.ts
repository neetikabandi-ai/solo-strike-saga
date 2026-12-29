export type BotConsumables = {
  health: number;
  shield: number;
  medkits: number;
  shieldPotions: number;
};

export type BotConsumable = "med" | "shield";
export type Difficulty = "chill" | "normal" | "chaos";

export const DIFFICULTY_TUNING: Record<
  Difficulty,
  { label: string; hpMul: number; accMul: number; stormMul: number; fireRateMul: number }
> = {
  chill: { label: "Chill", hpMul: 0.65, accMul: 0.65, stormMul: 0.7, fireRateMul: 1.25 },
  normal: { label: "Normal", hpMul: 1.15, accMul: 1.12, stormMul: 1, fireRateMul: 0.92 },
  chaos: { label: "Chaos", hpMul: 1.5, accMul: 1.4, stormMul: 1.3, fireRateMul: 0.72 },
};

export const BOT_MAX_HEALTH = 250;
export const BOT_MAX_SHIELD = 100;
export const BOT_BOSS_COUNT = 4;
export const BOT_BOSS_MAX_HEALTH = 650;
export const BOT_BOSS_MAX_SHIELD = 250;
export const BOT_STARTING_CAR_COUNT = 28;
export const BOT_CAR_BOARD_RANGE = 38;
export const BOT_AIRCRAFT_BOARD_RANGE = 85;
export const BOT_HYDROFOIL_BOARD_RANGE = 65;
export const BOT_TANK_BOARD_RANGE = 42;
export const BOT_IRONMAN_BOARD_RANGE = 130;
export const BOT_SUB_BOARD_RANGE = 58;
export const BOT_SHIP_BOARD_RANGE = 68;

export function assignStartingCarDrivers<T extends { id: number; botDriver: number | null }>(
  vehicles: T[],
  firstBotId: number,
  count = BOT_STARTING_CAR_COUNT,
) {
  return vehicles.slice(0, Math.max(0, count)).map((vehicle, index) => {
    const botId = firstBotId + index;
    vehicle.botDriver = botId;
    return { botId, vehicleId: vehicle.id };
  });
}

export function assignStartingHydrofoilPilots<T extends { id: number; pilotBotId: number | null }>(
  hydrofoils: T[],
  firstBotId: number,
  count = 2,
) {
  return hydrofoils.slice(0, Math.max(0, count)).map((hydrofoil, index) => {
    const botId = firstBotId + index;
    hydrofoil.pilotBotId = botId;
    return { botId, hydrofoilId: hydrofoil.id };
  });
}

export function assignStartingSubmarines<T extends { id: number; pilotBotId: number | null }>(
  submarines: T[],
  firstBotId: number,
  count = 2,
) {
  return submarines.slice(0, Math.max(0, count)).map((sub, index) => {
    const botId = firstBotId + index;
    sub.pilotBotId = botId;
    return { botId, subId: sub.id };
  });
}

export function assignStartingShips<T extends { id: number; pilotBotId: number | null }>(
  vessels: T[],
  firstBotId: number,
  count = 3,
) {
  return vessels
    .slice(Math.max(0, vessels.length - count))
    .map((vessel, index) => {
      const botId = firstBotId + index;
      vessel.pilotBotId = botId;
      return { botId, vesselId: vessel.id };
    });
}

export function canBotBoardVehicle(distance: number, occupied: boolean, range: number): boolean {
  return !occupied && distance <= range;
}

export function chooseBotConsumable(needs: BotConsumables, engaged: boolean): BotConsumable | null {
  if (engaged) return null;
  if (needs.health <= 70 && needs.medkits > 0) return "med";
  if (needs.shield <= 35 && needs.shieldPotions > 0) return "shield";
  return null;
}

export function applyBotConsumable(needs: BotConsumables, consumable: BotConsumable): BotConsumables {
  if (consumable === "med") {
    return { ...needs, health: BOT_MAX_HEALTH, medkits: needs.medkits - 1 };
  }
  return {
    ...needs,
    shield: Math.min(BOT_MAX_SHIELD, needs.shield + 50),
    shieldPotions: needs.shieldPotions - 1,
  };
}
