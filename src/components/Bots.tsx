import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { getBackroomsExploreTarget, getBackroomsFlowTarget, updateBackroomsFlow } from "../lib/backrooms";
import { addTracer, allyDriverTag, allyIdFromTag, BUS_ALT, busPos, damageCarrierTurret, damageSkyCarrierVault, damageVehicle, deployShieldDome, detonateDynamite, groundOrDeckAt, hitDynamiteAlongRay, hurtAlly, hurtBot, hurtTitanMech, isBlockedByShieldDome, isEmpStunned, isHostileToBot, moveVehicleWithBotTo, placeDynamite, releaseAllyVehicle, releaseBotVehicle, respawnGunGameWave, runtime, spawnBossRushWave, spawnOrRecycleCar, spawnSupplyDrop, summonRandomVehicleForBot, syncDeployablesHud, teleportAllyNear, teleportTeamBotNear, tickCaptureZones, tickHeistMode, tickOmegaCrown, triggerLeaderAirstrike, type AllyBot, type Bot, type Dynamite } from "../lib/runtime";
import { tickAmongUs } from "../lib/amongus";
import { clampMap, collides, currentMap, findFree, groundAt, mapHalf, moveWithCollision, POIS, rayBlocked } from "../lib/world";
import { applyBotConsumable, BOT_AIRCRAFT_BOARD_RANGE, BOT_CAR_BOARD_RANGE, BOT_HYDROFOIL_BOARD_RANGE, BOT_IRONMAN_BOARD_RANGE, BOT_SHIP_BOARD_RANGE, BOT_SUB_BOARD_RANGE, BOT_TANK_BOARD_RANGE, canBotBoardVehicle, chooseBotConsumable, DIFFICULTY_TUNING } from "../lib/botActions";
import { IRON_MAN_NORMAL_SPEED, updateJetSpeed } from "../lib/fleet";
import { isInMegaLava } from "../lib/mega";
import { SKY_DECK_Y } from "../lib/sky";
import { sound } from "../lib/sound";
import { makeHydrofoilShot, makeNavalMissile, makeVesselShot, navalFleet, updateHydrofoilSpeed, updateShipSpeed, updateSubmarineSpeed } from "../lib/naval";
import { STORM_DPS, TEAM_COLORS, useGameStore, type TeamColor, type TopKillerEntry } from "../store/useGameStore";
import { OMEGA_WEAPON_KINDS } from "../lib/weapons";
import { Soldier, type SoldierClip } from "./Soldier";

const SIGHT = 55;
const TEAM_SIGHT = 88;
const FIRE_RANGE = 48;
const TEAM_FIRE_RANGE = 64;
const BOT_SPEED = 4.2;

let lastTeamTpReqAt = -99;

function turnToward(current: number, target: number, maxTurn: number, dt: number) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + THREE.MathUtils.clamp(diff, -maxTurn * dt, maxTurn * dt);
}

const LEADER_ORIGIN = new THREE.Vector3();
const LEADER_DEST = new THREE.Vector3();

function runEnemyLeaderAbilities(
  bot: Bot,
  dt: number,
  matchActive: boolean,
  engaged: boolean,
  enemyX: number,
  enemyZ: number,
  enemyDist: number,
  outside: boolean,
  toPlayer: number,
  player: THREE.Vector3,
  store: ReturnType<typeof useGameStore.getState>,
) {
  if (!bot.isLeader || !bot.alive || !bot.landed) return;
  bot.leaderCredits = (bot.leaderCredits ?? 0) + 3 * dt;
  bot.leaderShopCd = Math.max(0, (bot.leaderShopCd ?? 0) - dt);
  bot.leaderDynamiteCd = Math.max(0, (bot.leaderDynamiteCd ?? 0) - dt);
  bot.leaderTpCd = Math.max(0, (bot.leaderTpCd ?? 0) - dt);
  bot.leaderRecallCd = Math.max(0, (bot.leaderRecallCd ?? 0) - dt);

  // 1. Access & open nearby chests just like players
  if (!bot.vehicle) {
    for (const ch of runtime.chests) {
      if (ch.opened || Math.abs(ch.y - bot.pos.y) > 4.2) continue;
      if (Math.hypot(ch.x - bot.pos.x, ch.z - bot.pos.z) <= 3.6) {
        ch.opened = true;
        runtime.chestVersion++;
        bot.health = Math.min(bot.maxHealth, bot.health + 50);
        bot.shield = Math.min(bot.maxShield, bot.shield + 60);
        bot.medkits = Math.min(4, bot.medkits + 1);
        bot.shieldPotions = Math.min(4, bot.shieldPotions + 1);
        bot.leaderPowerMul = Math.min(1.65, (bot.leaderPowerMul ?? 1.15) + 0.12);
        bot.leaderCredits = (bot.leaderCredits ?? 0) + 65;
        if (toPlayer < 75) sound.chestOpen();
        break;
      }
    }
  }

  if (!matchActive) return;

  // 2. Unlimited Dynamite placement & detonation
  if (!bot.vehicle && engaged && enemyDist < 34 && enemyDist > 7 && bot.leaderDynamiteCd <= 0) {
    const dx = clampMap(bot.pos.x + (enemyX - bot.pos.x) * 0.45);
    const dz = clampMap(bot.pos.z + (enemyZ - bot.pos.z) * 0.45);
    const dy = groundAt(dx, dz, bot.pos.y + 3);
    placeDynamite(dx, dy, dz, bot.yaw);
    bot.leaderDynamiteCd = 6.5 + Math.random() * 3;
  }
  if (!bot.vehicle && engaged) {
    for (const d of runtime.dynamites) {
      if (d.exploded) continue;
      if (Math.hypot(d.x - enemyX, d.z - enemyZ) <= 13 && Math.hypot(d.x - bot.pos.x, d.z - bot.pos.z) > 12) {
        detonateDynamite(d, bot.id, player, runtime.altitude, runtime.driving >= 0 || runtime.tank >= 0, true);
        break;
      }
    }
  }

  // 3. Tactical Credit Shop (B Menu rewards)
  if (bot.leaderShopCd <= 0) {
    bot.leaderShopCd = 9 + Math.random() * 4;
    const cr = bot.leaderCredits ?? 0;
    if ((bot.health < bot.maxHealth * 0.52 || bot.shield < 55) && cr >= 75) {
      bot.leaderCredits = cr - 75;
      bot.health = bot.maxHealth;
      bot.shield = bot.maxShield;
      bot.medkits = Math.min(4, bot.medkits + 1);
      bot.shieldPotions = Math.min(4, bot.shieldPotions + 1);
      store.pushFeed(`🛡 ${bot.name} bought Armor & Med Resupply!`);
    } else if (
      engaged &&
      cr >= 130 &&
      (bot.health < bot.maxHealth * 0.75 || bot.shield < 95) &&
      !runtime.shieldDomes.some((dm) => dm.ownerHostile && dm.team === bot.team && Math.hypot(dm.x - bot.pos.x, dm.z - bot.pos.z) < 16)
    ) {
      bot.leaderCredits = cr - 130;
      deployShieldDome(bot.pos.x, bot.pos.y, bot.pos.z, bot.team, true, 12);
      store.pushFeed(`🌐 ${bot.name} deployed a Tactical Shield Dome!`);
    } else if (engaged && enemyDist < 135 && cr >= 250) {
      bot.leaderCredits = cr - 250;
      triggerLeaderAirstrike(bot, enemyX, enemyZ);
      store.pushFeed(`☄️ ${bot.name} called a Tactical Airstrike!`);
    } else if (cr >= 150) {
      let hurtMates = 0;
      for (const m of runtime.bots) {
        if (m.alive && m.team === bot.team && m.health < m.maxHealth * 0.85 && Math.hypot(m.pos.x - bot.pos.x, m.pos.z - bot.pos.z) <= 95) {
          hurtMates++;
        }
      }
      if (hurtMates >= 2) {
        bot.leaderCredits = cr - 150;
        for (const m of runtime.bots) {
          if (m.alive && m.team === bot.team && Math.hypot(m.pos.x - bot.pos.x, m.pos.z - bot.pos.z) <= 95) {
            m.health = Math.min(m.maxHealth, m.health + 90);
            m.shield = Math.min(m.maxShield, m.shield + 50);
          }
        }
        store.pushFeed(`➕ ${bot.name} triggered a Tribe Medic Wave!`);
      } else if (cr >= 120 && (bot.leaderOverdriveUntil ?? -1) < runtime.clock) {
        bot.leaderCredits = cr - 120;
        bot.leaderOverdriveUntil = runtime.clock + 20;
        store.pushFeed(`⚡ ${bot.name} activated Overdrive!`);
      }
    } else if (cr >= 220 && Math.random() < 0.45) {
      bot.leaderCredits = cr - 220;
      bot.leaderPowerMul = Math.min(1.85, (bot.leaderPowerMul ?? 1.15) + 0.18);
      if (!bot.omegaWeapon) {
        bot.omegaWeapon = OMEGA_WEAPON_KINDS[bot.id % OMEGA_WEAPON_KINDS.length];
      }
      bot.health = Math.min(bot.maxHealth, bot.health + 80);
      bot.shield = bot.maxShield;
      store.pushFeed(`🌟 ${bot.name} forged an OMEGA Weapon!`);
    } else if (cr >= 175 && !engaged && Math.random() < 0.4) {
      bot.leaderCredits = cr - 175;
      bot.leaderPowerMul = Math.min(1.65, (bot.leaderPowerMul ?? 1.15) + 0.14);
      spawnSupplyDrop(bot.pos.x, bot.pos.z, 22);
    }
  }

  // 4. Leader Teleport (M Menu self-TP) + TP other mobs of their team
  const critEscape = outside || (bot.health < bot.maxHealth * 0.28 && engaged);
  const targetZone = runtime.captureZones.find((cz) => cz.owner !== bot.team);
  const wantFlagJump = !outside && !engaged && !!targetZone && Math.hypot(targetZone.x - bot.pos.x, targetZone.z - bot.pos.z) > 210;
  if (bot.leaderTpCd <= 0 && (critEscape || wantFlagJump)) {
    bot.leaderTpCd = 22;
    LEADER_ORIGIN.set(bot.pos.x, bot.pos.y + 1.4, bot.pos.z);
    const tx = wantFlagJump && targetZone ? targetZone.x + (Math.random() - 0.5) * 14 : store.zoneX + (Math.random() - 0.5) * Math.min(80, store.zoneRadius * 0.4);
    const tz = wantFlagJump && targetZone ? targetZone.z + (Math.random() - 0.5) * 14 : store.zoneZ + (Math.random() - 0.5) * Math.min(80, store.zoneRadius * 0.4);
    const spot = findFree(clampMap(tx), clampMap(tz), 0.9, Math.max(25, bot.pos.y + 6));
    let gy = groundAt(spot.x, spot.z, Math.max(30, bot.pos.y + 8));
    if ((currentMap === "mega" && isInMegaLava(spot.x, gy, spot.z)) || (currentMap === "sky" && gy < 6)) {
      spot.x = currentMap === "sky" ? 0 : store.zoneX;
      spot.z = currentMap === "sky" ? 0 : store.zoneZ;
      gy = groundAt(spot.x, spot.z, 40);
    }
    moveVehicleWithBotTo(bot, spot.x, gy, spot.z);
    bot.dest.set(spot.x, gy, spot.z);
    bot.target = -1;
    LEADER_DEST.set(spot.x, gy + 1.4, spot.z);
    addTracer(LEADER_ORIGIN, LEADER_DEST, true, "rail");
    store.pushFeed(`🌀 ${bot.name} teleported across the map!`);
  }

  const nearContestedFlag = runtime.captureZones.some((cz) => cz.owner !== bot.team && Math.hypot(cz.x - bot.pos.x, cz.z - bot.pos.z) < 42);
  if (bot.leaderRecallCd <= 0 && !outside && !bot.vehicle && (engaged || nearContestedFlag)) {
    const squadPull: Bot[] = [];
    for (const mate of runtime.bots) {
      if (!mate.alive || !mate.landed || mate.isLeader || mate.isBoss || mate.vehicle || mate.team !== bot.team) continue;
      if (Math.hypot(mate.pos.x - bot.pos.x, mate.pos.z - bot.pos.z) > 65) {
        squadPull.push(mate);
        if (squadPull.length >= 8) break;
      }
    }
    if (squadPull.length > 0) {
      bot.leaderRecallCd = 24;
      for (let i = 0; i < squadPull.length; i++) {
        teleportTeamBotNear(squadPull[i]!, bot.pos.x, bot.pos.y, bot.pos.z, i, squadPull.length);
      }
      store.pushFeed(`🌀 ${bot.name} teleported ${squadPull.length} ${bot.team?.toUpperCase()} reinforcements!`);
    }
  }
}

const DIR = new THREE.Vector3();
const EYE = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const RAY = new THREE.Vector3();
const HIT = new THREE.Vector3();

const BOT_POOL_SIZE = 68;
const MAX_PROXIES = 520;
const FRIENDLY_MARKERS_MAX = 160;
const pooledBotIds = new Int32Array(BOT_POOL_SIZE).fill(-1);
const isPooledMask = new Uint8Array(MAX_PROXIES);
const poolCandidates: { id: number; d2: number }[] = [];
const PM = new THREE.Matrix4();
const PQ = new THREE.Quaternion();
const PP = new THREE.Vector3();
const PS = new THREE.Vector3();
const PC = new THREE.Color();

export function Bots() {
  const runSeed = useGameStore((s) => s.runSeed);
  const [, force] = useState(0);
  const lbAccum = useRef(0);
  const bossPowerCds = useRef<Map<number, number>>(new Map());
  const carrierPlayerCd = useRef(10.0);

  // Re-mount every bot when a new match starts.
  useEffect(() => {
    pooledBotIds.fill(-1);
    isPooledMask.fill(0);
    bossPowerCds.current.clear();
    const bm = useGameStore.getState().battleMode;
    carrierPlayerCd.current = bm === "heist_tutorial" ? 12.0 : bm === "heist" ? 10.0 : 1.6;
    force((n) => n + 1);
  }, [runSeed]);

  useFrame(({ camera }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    if (store.paused || (store.phase !== "playing" && store.phase !== "bus" && store.phase !== "dive" && store.phase !== "spectating")) return;
    if (store.battleMode === "amongus") {
      tickAmongUs(dt, runtime.player);
      return;
    }
    const matchActive = store.phase === "playing" || store.phase === "spectating";
    const busFrac = Math.min(1.15, runtime.clock / Math.max(1, runtime.bus.dur));
    busPos(busFrac, TARGET);
    const busNowX = TARGET.x;
    const busNowZ = TARGET.z;

    if (matchActive && runtime.grace > 0) runtime.grace -= dt;
    if (matchActive && currentMap === "backrooms") updateBackroomsFlow(store.zoneX, store.zoneZ);
    tickCaptureZones(dt, matchActive);
    tickOmegaCrown(dt, matchActive);
    tickHeistMode(dt, matchActive);

    const player = runtime.player;
    const tune = DIFFICULTY_TUNING[store.difficulty];
    const teamMode = store.battleMode === "team";
    const juggernautMode = store.battleMode === "juggernaut";
    const crown = runtime.omegaCrown;
    const playerTeam = store.playerTeam;
    const tribeOrder = store.tribeOrder;
    const onlyVehicles = store.onlyVehiclesMode;
    const effSight = teamMode ? TEAM_SIGHT : juggernautMode && crown.holderKind === "player" ? 145 : SIGHT;
    const effFireRange = teamMode ? TEAM_FIRE_RANGE : juggernautMode && crown.holderKind === "player" ? 68 : FIRE_RANGE;
    const teamAlive: Record<TeamColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
    let aliveBots = 0;

    for (const bot of runtime.bots) {
      if (!bot.alive) {
        releaseBotVehicle(bot);
        bot.dying += dt;
        continue;
      }
      aliveBots++;
      if (bot.team) teamAlive[bot.team]++;
      if (onlyVehicles) {
        if (bot.inBus || !bot.landed) {
          bot.inBus = false;
          bot.landed = true;
        }
        if (!bot.vehicle) {
          summonRandomVehicleForBot(bot);
        }
      } else {
        if (bot.inBus) {
          if (runtime.clock < bot.jumpAt) {
            bot.pos.set(busNowX, BUS_ALT - 2, busNowZ);
            continue;
          }
          bot.inBus = false;
          busPos(bot.jumpAt / Math.max(1, runtime.bus.dur), TARGET);
          bot.pos.set(TARGET.x, BUS_ALT - 2, TARGET.z);
        }
        if (!bot.landed) {
          const dxDrop = bot.dropX - bot.pos.x;
          const dzDrop = bot.dropZ - bot.pos.z;
          const dDrop = Math.hypot(dxDrop, dzDrop);
          if (dDrop > 1.5) {
            const glideSpd = currentMap === "mega" ? 48 : 28;
            const stepH = Math.min(dDrop, glideSpd * dt);
            bot.pos.x += (dxDrop / dDrop) * stepH;
            bot.pos.z += (dzDrop / dDrop) * stepH;
            bot.yaw = Math.atan2(dxDrop, dzDrop);
          }
          bot.pos.y -= (dDrop < 12 ? 42 : 34) * dt;
          const floorNow = Math.max(bot.dropY, groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 3));
          if (bot.pos.y <= floorNow + 0.25) {
            bot.pos.y = floorNow;
            bot.landed = true;
          }
          continue;
        }
      }
      if (!matchActive) continue;

      EYE.set(bot.pos.x, bot.pos.y + 1.5, bot.pos.z);

      // --- choose an enemy: the player, or another bot ---------------
      const toPlayer = Math.hypot(player.x - bot.pos.x, player.z - bot.pos.z);
      TARGET.set(player.x, player.y + 1.4, player.z);
      RAY.copy(TARGET).sub(EYE);
      const dist = RAY.length();
      RAY.normalize();
      const radarExposed = store.battleMode === "heist" && runtime.clock < runtime.skyCarrier.radarUntil;
      const playerCloaked = runtime.ironManMounted && runtime.ironMan.invisible && !radarExposed;
      const friendlyToPlayer = teamMode && bot.team === playerTeam;
      if (friendlyToPlayer) {
        bot.tpRequestCd = Math.max(0, (bot.tpRequestCd ?? 0) - dt);
        if (runtime.clock - (bot.lastHurtAt ?? -99) > 5 && bot.shield < bot.maxShield) {
          bot.shield = Math.min(bot.maxShield, bot.shield + 3.5 * dt);
        }
        if (
          matchActive &&
          !bot.vehicle &&
          bot.health <= Math.round(bot.maxHealth * 0.36) &&
          bot.shield <= 15 &&
          (bot.tpRequestCd ?? 0) <= 0 &&
          runtime.clock - lastTeamTpReqAt > 14 &&
          !useGameStore.getState().tpRequest
        ) {
          bot.tpRequestCd = 30;
          lastTeamTpReqAt = runtime.clock;
          sound.bossAlert();
          useGameStore.setState({
            tpRequest: {
              botId: bot.id,
              allyName: `${bot.name} (Tribe)`,
              health: Math.round(bot.health),
              maxHealth: bot.maxHealth,
              expiresAt: Date.now() + 12000,
            },
          });
        }
      }
      const playerVisible =
        !friendlyToPlayer &&
        !playerCloaked &&
        runtime.grace <= 0 &&
        dist < effSight &&
        !rayBlocked(EYE, RAY, dist - 0.6);

      // find / keep a bot target (O(1) lookup + throttled bounding scan for 500-bot perf)
      const hunterVsPlayer = juggernautMode && (crown.holderKind === "player" || crown.holderKind === "none");
      const hunterVsCrownBot = juggernautMode && crown.holderKind === "bot" && crown.holderBotId !== bot.id;
      let foe = hunterVsPlayer
        ? undefined
        : hunterVsCrownBot
          ? runtime.bots[crown.holderBotId]
          : bot.target >= 0
            ? runtime.bots[bot.target]
            : undefined;
      if (foe && (!foe.alive || !foe.landed || (teamMode && foe.team === bot.team))) foe = undefined;
      bot.scan -= dt;
      if (!hunterVsPlayer && !hunterVsCrownBot && !foe && bot.scan <= 0) {
        const farPerf = toPlayer > 280 && !bot.isBoss && !bot.isLeader;
        bot.scan = farPerf ? 0.55 + Math.random() * 0.45 : teamMode ? 0.2 + Math.random() * 0.2 : 0.28 + Math.random() * 0.35;
        bot.target = -1;
        let best1Id = -1;
        let best1Score = Infinity;
        let best2Id = -1;
        let best2Score = Infinity;
        for (const other of runtime.bots) {
          if (other === bot || !other.alive || !other.landed) continue;
          if (teamMode && other.team === bot.team) continue;
          const dx = other.pos.x - bot.pos.x;
          if (dx > effSight || dx < -effSight) continue;
          const dz = other.pos.z - bot.pos.z;
          if (dz > effSight || dz < -effSight) continue;
          const dy = other.pos.y - bot.pos.y;
          if (dy > 34 || dy < -34) continue;
          if (other.vehicle?.kind === "ironman" && runtime.ironMen[other.vehicle.id]?.invisible) continue;
          const d2 = dx * dx + dz * dz;
          const dPlayer2 = friendlyToPlayer
            ? (other.pos.x - player.x) ** 2 + (other.pos.z - player.z) ** 2
            : 999999;
          const score = teamMode
            ? d2 - (other.isBoss ? 1200 : 0) - (other.aware ? 400 : 0) - (dPlayer2 < 2025 ? 2400 : 0)
            : d2;
          if (score < best1Score) {
            best2Score = best1Score;
            best2Id = best1Id;
            best1Score = score;
            best1Id = other.id;
          } else if (score < best2Score) {
            best2Score = score;
            best2Id = other.id;
          }
        }
        for (const cid of [best1Id, best2Id]) {
          if (cid < 0) continue;
          const other = runtime.bots[cid]!;
          const d = Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z);
          TARGET.set(other.pos.x, other.pos.y + 1.4, other.pos.z);
          RAY.copy(TARGET).sub(EYE).normalize();
          if (!rayBlocked(EYE, RAY, d - 0.6)) {
            bot.target = other.id;
            foe = other;
            break;
          }
        }
      }

      // prefer whichever enemy is closer; player or ally only after grace (never target teammates!)
      let fightAlly: AllyBot | undefined;
      let allyDist = Infinity;
      if (!friendlyToPlayer && runtime.grace <= 0 && runtime.allies.length > 0) {
        for (const a of runtime.allies) {
          if (!a.alive || !a.landed) continue;
          const ad = Math.hypot(a.pos.x - bot.pos.x, a.pos.y + 1.4 - (bot.pos.y + 1.5), a.pos.z - bot.pos.z);
          if (ad >= effSight || ad >= allyDist) continue;
          TARGET.set(a.pos.x, a.pos.y + 1.4, a.pos.z);
          RAY.copy(TARGET).sub(EYE).normalize();
          if (!rayBlocked(EYE, RAY, ad - 0.6)) {
            allyDist = ad;
            fightAlly = a;
          }
        }
      }

      let foeDist = Infinity;
      let foeX = 0;
      let foeZ = 0;
      if (foe) {
        foeDist = Math.hypot(foe.pos.x - bot.pos.x, foe.pos.z - bot.pos.z);
        TARGET.set(foe.pos.x, foe.pos.y + 1.4, foe.pos.z);
        RAY.copy(TARGET).sub(EYE);
        RAY.normalize();
        const foeCloaked = foe.vehicle?.kind === "ironman" && !!runtime.ironMen[foe.vehicle.id]?.invisible;
        if (foeCloaked || foeDist >= effSight || rayBlocked(EYE, RAY, foeDist - 0.6)) {
          foe = undefined;
          bot.target = -1;
        } else {
          foeX = foe.pos.x;
          foeZ = foe.pos.z;
        }
      }

      const fightPlayer = playerVisible && (!foe || dist <= foeDist) && (!fightAlly || dist <= allyDist);
      const targetingAlly = !fightPlayer && !!fightAlly && (!foe || allyDist <= foeDist);
      const engaged = fightPlayer || targetingAlly || !!foe;
      if (engaged) bot.aware = true;

      const enemyX = fightPlayer ? player.x : targetingAlly ? fightAlly!.pos.x : foeX;
      const enemyZ = fightPlayer ? player.z : targetingAlly ? fightAlly!.pos.z : foeZ;
      const enemyDist = fightPlayer ? dist : targetingAlly ? allyDist : foeDist;

      // --- pick a destination -------------------------------------
      bot.repath -= dt;
      if (juggernautMode) bot.repath = Math.min(bot.repath, 0.85);
      const zoneDx = bot.pos.x - store.zoneX;
      const zoneDz = bot.pos.z - store.zoneZ;
      const zoneDist = Math.hypot(zoneDx, zoneDz);
      const outside = zoneDist > store.zoneRadius;
      // rotate early: keep a safety margin from the storm wall
      const mustRotate = zoneDist > store.zoneRadius * 0.75 - 15;
      const lowHp = bot.health < (teamMode ? 85 : 60) && (teamMode ? bot.medkits > 0 || bot.shield <= 0 : bot.shield <= 0);
      if (outside) bot.repath = Math.min(bot.repath, 0.3);
      runEnemyLeaderAbilities(bot, dt, matchActive, engaged, enemyX, enemyZ, enemyDist, outside, toPlayer, player, store);
      bot.healCooldown = Math.max(0, bot.healCooldown - dt);
      if (bot.healCooldown <= 0) {
        const consumable = chooseBotConsumable({
          health: bot.health,
          shield: bot.shield,
          medkits: bot.medkits,
          shieldPotions: bot.shieldPotions,
        }, engaged);
        if (consumable) {
          const healed = applyBotConsumable({
            health: bot.health,
            shield: bot.shield,
            medkits: bot.medkits,
            shieldPotions: bot.shieldPotions,
          }, consumable);
          bot.health = consumable === "med" ? bot.maxHealth : healed.health;
          bot.shield = consumable === "shield" ? Math.min(bot.maxShield, bot.shield + 75) : healed.shield;
          bot.medkits = healed.medkits;
          bot.shieldPotions = healed.shieldPotions;
          bot.healCooldown = consumable === "med" ? 4 : 2;
        }
      }

      if (bot.repath <= 0) {
        bot.repath = 1.4 + Math.random() * 1.6;
        const groundMazeBot =
          currentMap === "backrooms" && (!bot.vehicle || bot.vehicle.kind === "car" || bot.vehicle.kind === "tank");
        if (outside) {
          if (groundMazeBot) {
            const wp = getBackroomsFlowTarget(bot.pos.x, bot.pos.y, bot.pos.z, store.zoneX, store.zoneZ, !!bot.vehicle);
            bot.dest.set(wp.x, 0, wp.z);
          } else {
            // run straight for the safe zone, no detours
            bot.dest.set(store.zoneX, 0, store.zoneZ);
          }
          bot.repath = 0.45;
        } else if (juggernautMode && crown.active) {
          bot.repath = 0.45;
          if (crown.holderKind === "none") {
            bot.dest.set(clampMap(crown.x + ((bot.id % 5) - 2) * 0.6), 0, clampMap(crown.z + (((bot.id * 3) % 5) - 2) * 0.6));
          } else if (crown.holderKind === "player") {
            const huntAng = (bot.id % 12) * (Math.PI / 6);
            const keep = bot.vehicle ? 12 : 8;
            bot.dest.set(clampMap(player.x + Math.cos(huntAng) * keep), 0, clampMap(player.z + Math.sin(huntAng) * keep));
          } else if (crown.holderKind === "bot" && crown.holderBotId !== bot.id) {
            const huntAng = (bot.id % 12) * (Math.PI / 6);
            const keep = bot.vehicle ? 12 : 8;
            bot.dest.set(clampMap(crown.x + Math.cos(huntAng) * keep), 0, clampMap(crown.z + Math.sin(huntAng) * keep));
          } else if (mustRotate) {
            bot.dest.set(store.zoneX, 0, store.zoneZ);
          } else if (engaged) {
            const ang = Math.atan2(bot.pos.z - enemyZ, bot.pos.x - enemyX) + 0.6;
            bot.dest.set(clampMap(enemyX + Math.cos(ang) * 14), 0, clampMap(enemyZ + Math.sin(ang) * 14));
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = 12 + Math.random() * 24;
            bot.dest.set(clampMap(store.zoneX + Math.cos(ang) * r), 0, clampMap(store.zoneZ + Math.sin(ang) * r));
          }
        } else if (engaged && lowHp) {
          if (groundMazeBot) {
            const wp = getBackroomsFlowTarget(bot.pos.x, bot.pos.y, bot.pos.z, store.zoneX, store.zoneZ, !!bot.vehicle);
            bot.dest.set(wp.x, 0, wp.z);
          } else {
            // retreat away from the enemy, toward the zone center
            const ax = bot.pos.x - enemyX + (store.zoneX - bot.pos.x) * 0.02;
            const az = bot.pos.z - enemyZ + (store.zoneZ - bot.pos.z) * 0.02;
            const n = Math.hypot(ax, az) || 1;
            bot.dest.set(bot.pos.x + (ax / n) * 25, 0, bot.pos.z + (az / n) * 25);
          }
        } else if (mustRotate) {
          if (groundMazeBot) {
            const wp = getBackroomsFlowTarget(bot.pos.x, bot.pos.y, bot.pos.z, store.zoneX, store.zoneZ, !!bot.vehicle);
            bot.dest.set(wp.x, 0, wp.z);
            bot.repath = 0.7;
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = store.zoneRadius * 0.4 * Math.random();
            bot.dest.set(store.zoneX + Math.cos(ang) * r, 0, store.zoneZ + Math.sin(ang) * r);
          }
        } else if (engaged) {
          // close in, but keep a fighting distance and actively circle-strafe in Team Battle
          const side = teamMode ? ((bot.id + Math.floor(runtime.clock * 0.45)) % 2 === 0 ? 1 : -1) : (Math.random() > 0.5 ? 1 : -1);
          const ang = Math.atan2(bot.pos.z - enemyZ, bot.pos.x - enemyX) + side * (teamMode ? 0.68 : 0.6);
          const keep = 14 + (teamMode ? 5 : Math.random() * 6);
          bot.dest.set(clampMap(enemyX + Math.cos(ang) * keep), 0, clampMap(enemyZ + Math.sin(ang) * keep));
          if (teamMode) bot.repath = 0.55;
        } else if (bot.vehicle?.kind === "hydrofoil") {
          const ang = Math.random() * Math.PI * 2;
          const r = mapHalf() * (0.25 + Math.random() * 0.65);
          bot.dest.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
          bot.repath = 2.2 + Math.random() * 2.2;
        } else if (bot.vehicle) {
          const ang = Math.random() * Math.PI * 2;
          const r = 55 + Math.random() * 140;
          bot.dest.set(
            THREE.MathUtils.clamp(bot.pos.x + Math.cos(ang) * r, -mapHalf() + 12, mapHalf() - 12),
            0,
            THREE.MathUtils.clamp(bot.pos.z + Math.sin(ang) * r, -mapHalf() + 12, mapHalf() - 12)
          );
          bot.repath = 2.0 + Math.random() * 2.0;
        } else {
          let seekX = NaN;
          let seekZ = NaN;
          if (bot.landed) {
            let bestImSeek = 450;
            if (Math.random() < 0.92) {
              for (const im of runtime.ironMen) {
                if (im.soloOnly || im.mounted || im.pilotBotId !== null || Math.abs(im.y - bot.pos.y) > 25) continue;
                const d = Math.hypot(im.x - bot.pos.x, im.z - bot.pos.z);
                if (d < bestImSeek) { bestImSeek = d; seekX = im.x; seekZ = im.z; }
              }
            }
            if (Number.isNaN(seekX) && bot.isLeader && Math.random() < 0.72) {
              let bestChestDist = 175;
              for (const ch of runtime.chests) {
                if (ch.opened || Math.abs(ch.y - bot.pos.y) > 12) continue;
                const d = Math.hypot(ch.x - bot.pos.x, ch.z - bot.pos.z);
                if (d < bestChestDist) { bestChestDist = d; seekX = ch.x; seekZ = ch.z; }
              }
            }
          }
          if (Number.isNaN(seekX) && bot.landed && Math.random() < (onlyVehicles ? 1 : friendlyToPlayer && tribeOrder === "vehicles" ? 1 : teamMode ? 0.88 : 0.65)) {
            let bestDist = onlyVehicles ? 1800 : friendlyToPlayer && tribeOrder === "vehicles" ? 640 : currentMap === "mega" ? (teamMode ? 460 : 320) : (teamMode ? 260 : 150);
            for (const v of runtime.vehicles) {
              if (v.destroyed || v.botDriver !== null || runtime.driving === v.id || Math.abs(v.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(v.x - bot.pos.x, v.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = v.x; seekZ = v.z; }
            }
            for (const hf of navalFleet.hydrofoils) {
              if (hf.destroyed || hf.pilotBotId !== null || runtime.hydrofoil === hf.id || Math.abs(hf.y - bot.pos.y) > 6) continue;
              const d = Math.hypot(hf.x - bot.pos.x, hf.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = hf.x; seekZ = hf.z; }
            }
            for (const tk of runtime.tanks) {
              if (tk.destroyed || tk.driverBotId !== null || runtime.tank === tk.id || Math.abs(tk.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(tk.x - bot.pos.x, tk.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = tk.x; seekZ = tk.z; }
            }
            for (const ac of runtime.aircraft) {
              if (ac.destroyed || ac.pilotBotId !== null || runtime.piloting === ac.id || Math.abs(ac.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(ac.x - bot.pos.x, ac.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = ac.x; seekZ = ac.z; }
            }
            if (currentMap === "naval") {
              for (const sb of navalFleet.submarines) {
                if (sb.pilotBotId !== null || runtime.sub === sb.id) continue;
                const d = Math.hypot(sb.x - bot.pos.x, sb.z - bot.pos.z);
                if (d < bestDist) { bestDist = d; seekX = sb.x; seekZ = sb.z; }
              }
              for (const vs of navalFleet.vessels) {
                if (vs.pilotBotId !== null || runtime.vessel === vs.id) continue;
                const d = Math.hypot(vs.x - bot.pos.x, vs.z - bot.pos.z);
                if (d < bestDist) { bestDist = d; seekX = vs.x; seekZ = vs.z; }
              }
            }
          }
          if (!Number.isNaN(seekX)) {
            bot.dest.set(seekX, 0, seekZ);
          } else if (currentMap === "backrooms") {
            const ex = getBackroomsExploreTarget(bot.pos.x, bot.pos.y, bot.pos.z, bot.id, runtime.clock);
            bot.dest.set(ex.x, 0, ex.z);
          } else if (teamMode) {
            if (friendlyToPlayer && store.health < 55 && (bot.revivesLeft ?? 0) > 0 && toPlayer < 95) {
              // Tribe guardian instinct: rush close to revive an injured player
              const ang = (bot.id % 12) * (Math.PI / 6);
              bot.dest.set(clampMap(player.x + Math.cos(ang) * 9), 0, clampMap(player.z + Math.sin(ang) * 9));
            } else if (friendlyToPlayer && tribeOrder === "hold") {
              const ha = runtime.holdAnchor ?? player;
              const holdAng = (bot.id % 14) * ((Math.PI * 2) / 14);
              const holdR = 9 + (bot.id % 4) * 5;
              bot.dest.set(clampMap(ha.x + Math.cos(holdAng) * holdR), 0, clampMap(ha.z + Math.sin(holdAng) * holdR));
            } else if (friendlyToPlayer && tribeOrder === "follow" && (bot.id % 2 === 0 || toPlayer < 85)) {
              const wingAng = (bot.id % 16) * (Math.PI / 8) + runtime.clock * 0.08;
              const wingR = 12 + (bot.id % 4) * 5.5;
              bot.dest.set(clampMap(player.x + Math.cos(wingAng) * wingR), 0, clampMap(player.z + Math.sin(wingAng) * wingR));
            } else if (runtime.captureZones.length > 0 && ((friendlyToPlayer && tribeOrder === "rush") || (!friendlyToPlayer && bot.id % 2 === 0))) {
              // Contest / capture domination zones not currently owned by our team
              let bestCap = null as (typeof runtime.captureZones)[number] | null;
              let bestCapD = Infinity;
              for (const cz of runtime.captureZones) {
                if (cz.owner === bot.team) continue;
                const dCap = Math.hypot(cz.x - bot.pos.x, cz.z - bot.pos.z);
                if (dCap < bestCapD) { bestCapD = dCap; bestCap = cz; }
              }
              if (bestCap) {
                const capAng = (bot.id % 10) * ((Math.PI * 2) / 10);
                const capSpread = Math.min(bestCap.radius * 0.65, 14);
                bot.dest.set(clampMap(bestCap.x + Math.cos(capAng) * capSpread), 0, clampMap(bestCap.z + Math.sin(capAng) * capSpread));
              } else {
                const teamSector = (bot.team ? ["red", "blue", "green", "yellow"].indexOf(bot.team) : 0) * (Math.PI / 2);
                const pushAng = teamSector + Math.sin(runtime.clock * 0.2 + bot.id) * 0.85;
                const pushR = Math.min(store.zoneRadius * 0.45, 300);
                bot.dest.set(clampMap(store.zoneX + Math.cos(pushAng) * pushR), 0, clampMap(store.zoneZ + Math.sin(pushAng) * pushR));
              }
            } else if (friendlyToPlayer && (bot.id % 5 === 0 || toPlayer < 55)) {
              const wingAng = (bot.id % 16) * (Math.PI / 8) + runtime.clock * 0.08;
              const wingR = 16 + (bot.id % 4) * 7;
              bot.dest.set(clampMap(player.x + Math.cos(wingAng) * wingR), 0, clampMap(player.z + Math.sin(wingAng) * wingR));
            } else {
              // In Team Battle, smartly advance toward contested mid-zone fronts rather than camping corners
              const teamSector = (bot.team ? ["red", "blue", "green", "yellow"].indexOf(bot.team) : 0) * (Math.PI / 2);
              const pushAng = teamSector + Math.sin(runtime.clock * 0.2 + bot.id) * 0.85;
              const pushR = Math.min(store.zoneRadius * 0.45, 300);
              bot.dest.set(clampMap(store.zoneX + Math.cos(pushAng) * pushR), 0, clampMap(store.zoneZ + Math.sin(pushAng) * pushR));
            }
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = 12 + Math.random() * 25;
            bot.dest.set(
              THREE.MathUtils.clamp(bot.pos.x + Math.cos(ang) * r, -mapHalf() + 5, mapHalf() - 5),
              0,
              THREE.MathUtils.clamp(bot.pos.z + Math.sin(ang) * r, -mapHalf() + 5, mapHalf() - 5)
            );
          }
        }
      }

      DIR.set(bot.dest.x - bot.pos.x, 0, bot.dest.z - bot.pos.z);
      const destDist = DIR.length();
      bot.moving = !!bot.vehicle || destDist > 1.2;
      if (bot.vehicle?.kind === "aircraft") {
        const aircraft = runtime.aircraft[bot.vehicle.id];
        if (!aircraft || aircraft.destroyed || aircraft.pilotBotId !== bot.id || runtime.piloting === aircraft.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          aircraft.nukeCd = Math.max(0, aircraft.nukeCd - dt);
          aircraft.gunCd = Math.max(0, aircraft.gunCd - dt);
          const returning = !onlyVehicles && bot.vehicleTime <= 0;
          const targetX = returning ? aircraft.home.x : engaged ? enemyX : bot.dest.x;
          const targetZ = returning ? aircraft.home.z : engaged ? enemyZ : bot.dest.z;
          const targetAltitude = returning
            ? aircraft.kind === "jet"
              ? aircraft.home.y
              : groundAt(aircraft.home.x, aircraft.home.z, aircraft.home.y + 2, 1)
            : aircraft.kind === "jet"
              ? 65
              : THREE.MathUtils.clamp(aircraft.home.y, 45, 85);
          const dx = targetX - aircraft.x;
          const dz = targetZ - aircraft.z;
          const distance = Math.hypot(dx, dz);
          const targetYaw = Math.atan2(-dx, -dz);
          aircraft.yaw = turnToward(aircraft.yaw, targetYaw, aircraft.kind === "jet" ? 0.55 : 0.95, dt);
          const empAir = isEmpStunned("aircraft", aircraft.id);
          const cruiseSpeed = empAir ? 0 : aircraft.kind === "jet" ? 78 : 26;
          const speedTarget = empAir ? 0 : returning ? Math.min(cruiseSpeed, Math.max(12, distance * 0.65)) : cruiseSpeed;
          aircraft.speed += (speedTarget - aircraft.speed) * (1 - Math.exp(-1.8 * dt));
          aircraft.x = clampMap(aircraft.x - Math.sin(aircraft.yaw) * aircraft.speed * dt);
          aircraft.z = clampMap(aircraft.z - Math.cos(aircraft.yaw) * aircraft.speed * dt);
          const altitudeDelta = targetAltitude - aircraft.y;
          const climbRate = aircraft.kind === "jet" ? 11 : 8;
          aircraft.y += THREE.MathUtils.clamp(altitudeDelta, -climbRate * dt, climbRate * dt);
          aircraft.pitch = THREE.MathUtils.clamp(altitudeDelta * 0.025, -0.45, 0.45);

          // Bots drop tactical nukes from jets & helicopters
          if (!returning && engaged && enemyDist < 180 && aircraft.y > 16 && aircraft.nukeCd <= 0) {
            aircraft.nukeCd = 8 + Math.random() * 6;
            if (toPlayer < 240) sound.missileLaunch();
            runtime.bombs.push({
              x: aircraft.x,
              y: aircraft.y - 1.5,
              z: aircraft.z,
              vx: -Math.sin(aircraft.yaw) * Math.min(aircraft.speed, 45),
              vy: -10,
              vz: -Math.cos(aircraft.yaw) * Math.min(aircraft.speed, 45),
              blastRadius: 110,
              shooterBotId: bot.id,
            });
          }

          // Aircraft nose-gun bursts
          if (!returning && engaged && enemyDist < 135 && aircraft.gunCd <= 0) {
            aircraft.gunCd = 0.28 * tune.fireRateMul;
            const aimY = (fightPlayer ? player.y : (foe?.pos.y ?? 0)) + 1.0;
            TARGET.set(enemyX + (Math.random() - 0.5) * 4, aimY, enemyZ + (Math.random() - 0.5) * 4);
            EYE.set(aircraft.x, aircraft.y + 0.5, aircraft.z);
            addTracer(EYE, TARGET, true);
            sound.distantShot(toPlayer);
            if (Math.random() < 0.25 * tune.accMul) {
              if (fightPlayer) store.damage(6);
              else if (foe && hurtBot(foe, 18)) {
                bot.kills++;
                store.pushFeed(`${bot.name} (${aircraft.kind === "jet" ? "Jet" : "Heli"}) eliminated ${foe.name}`);
                if (bot.target === foe.id) bot.target = -1;
              }
            }
          }

          bot.pos.set(aircraft.x, aircraft.y, aircraft.z);
          bot.yaw = aircraft.yaw;
          if (returning && distance < 22 && Math.abs(aircraft.y - targetAltitude) < 4) {
            const spot = findFree(aircraft.x, aircraft.z, 0.8);
            releaseBotVehicle(bot);
            bot.pos.set(spot.x, targetAltitude, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "hydrofoil") {
        const hf = navalFleet.hydrofoils[bot.vehicle.id];
        if (!hf || hf.destroyed || hf.pilotBotId !== bot.id || runtime.hydrofoil === hf.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          const returning = !onlyVehicles && bot.vehicleTime <= 0;
          const targetX = returning ? hf.homeX : bot.dest.x;
          const targetZ = returning ? hf.homeZ : bot.dest.z;
          const dx = targetX - hf.x;
          const dz = targetZ - hf.z;
          const distance = Math.hypot(dx, dz);
          const targetYaw = Math.atan2(-dx, -dz);

          const curGround = groundAt(hf.x, hf.z, hf.y + 1.5, 1.2);
          const agl = hf.y - curGround;

          const probeX = clampMap(hf.x - Math.sin(hf.yaw) * 18);
          const probeZ = clampMap(hf.z - Math.cos(hf.yaw) * 18);
          const probeGround = groundAt(probeX, probeZ, Math.max(curGround + 2.5, hf.y + 1.5), 1.2);
          const blockedAhead = collides(probeX, probeZ, 2.2, Math.max(0.45, probeGround + 0.55));

          const empHf = isEmpStunned("hydrofoil", hf.id);
          const wantsShift =
            !empHf &&
            !returning &&
            (blockedAhead || outside || distance > 28 || Math.floor(runtime.clock * 0.35 + bot.id) % 3 !== 0);
          const throttle = empHf ? -1 : returning ? (distance < 40 || hf.speed > 90 ? -1 : 1) : 1;
          hf.speed = empHf ? hf.speed * Math.exp(-5 * dt) : updateHydrofoilSpeed(hf.speed, throttle, wantsShift, dt);

          const prevYaw = hf.yaw;
          hf.yaw = turnToward(hf.yaw, targetYaw, wantsShift || hf.airborne ? 1.05 : 1.45, dt);
          const yawVel = (hf.yaw - prevYaw) / Math.max(dt, 0.001);

          const takingOff = wantsShift && hf.speed > 95;
          const inAir = agl > 1.85 || takingOff;
          hf.airborne = inAir;

          if (inAir) {
            const homeGround = groundAt(hf.homeX, hf.homeZ, 60) + 0.85;
            const targetAlt = returning
              ? homeGround
              : currentMap === "backrooms"
                ? 72 + (bot.id % 5) * 10
                : wantsShift
                  ? 55 + (bot.id % 5) * 14
                  : 28;
            const altErr = targetAlt - hf.y;
            const targetPitch = returning
              ? THREE.MathUtils.clamp(altErr * 0.015, -0.55, 0.25)
              : THREE.MathUtils.clamp(altErr * 0.02, -0.45, 0.55);
            hf.pitch += (targetPitch - hf.pitch) * (1 - Math.exp(-6 * dt));
            hf.roll += (THREE.MathUtils.clamp(-yawVel * 0.35, -0.65, 0.65) - hf.roll) * (1 - Math.exp(-7 * dt));

            const cpH = Math.cos(hf.pitch);
            let nx = hf.x - Math.sin(hf.yaw) * cpH * hf.speed * dt;
            let nz = hf.z - Math.cos(hf.yaw) * cpH * hf.speed * dt;
            const climb = wantsShift
              ? (agl < 14 ? Math.max(18, Math.sin(hf.pitch) * 120) : Math.sin(hf.pitch) * Math.min(Math.abs(hf.speed), 240))
              : THREE.MathUtils.clamp(altErr * 1.4, -22, 24);
            let ny = hf.y + climb * dt;

            const edge = Math.max(mapHalf() + 80, 1080);
            if (ny > 14 && !returning) {
              if (nx > edge) nx -= edge * 2;
              else if (nx < -edge) nx += edge * 2;
              if (nz > edge) nz -= edge * 2;
              else if (nz < -edge) nz += edge * 2;
            } else {
              nx = clampMap(nx);
              nz = clampMap(nz);
            }

            const floorY = groundAt(clampMap(nx), clampMap(nz), ny + 1, 1.5) + 0.85;
            if (ny <= floorY) {
              ny = floorY;
              if (!wantsShift) {
                hf.pitch = 0;
                hf.airborne = false;
              }
            }
            hf.x = nx;
            hf.y = Math.min(ny, 650);
            hf.z = nz;
          } else {
            hf.roll += (THREE.MathUtils.clamp(-yawVel * 0.2, -0.35, 0.35) - hf.roll) * (1 - Math.exp(-7 * dt));
            let nx = clampMap(hf.x - Math.sin(hf.yaw) * hf.speed * dt);
            let nz = clampMap(hf.z - Math.cos(hf.yaw) * hf.speed * dt);
            let nextGround = groundAt(nx, nz, Math.max(curGround + 2.2, hf.y + 1.2), 1.2);
            if (collides(nx, nz, 2.0, Math.max(0.45, nextGround + 0.55))) {
              nx = hf.x;
              nz = hf.z;
              nextGround = curGround;
              hf.yaw += (bot.id % 2 === 0 ? 1 : -1) * 0.9;
              hf.speed *= 0.4;
            }
            const slopePitch = THREE.MathUtils.clamp((nextGround - curGround) * 0.25, -0.3, 0.3);
            hf.pitch += (slopePitch - hf.pitch) * (1 - Math.exp(-10 * dt));
            hf.x = nx;
            hf.z = nz;
            hf.y += (nextGround + 0.85 - hf.y) * (1 - Math.exp(-14 * dt));
          }

          bot.fireCd -= dt;
          if (!returning && engaged && enemyDist < 145 && bot.fireCd <= 0) {
            bot.fireCd = (2.1 + Math.random() * 1.4) * tune.fireRateMul;
            if (toPlayer < 220) sound.missileLaunch();
            navalFleet.missiles.push(makeHydrofoilShot(hf, Date.now() + Math.random(), bot.id));
          }

          bot.pos.set(hf.x, hf.y, hf.z);
          bot.yaw = hf.yaw;

          const returnDist = Math.hypot(hf.homeX - hf.x, hf.homeZ - hf.z);
          const returnAgl = hf.y - groundAt(clampMap(hf.x), clampMap(hf.z), hf.y + 1.5, 1.2);
          if (returning && ((returnDist < 34 && returnAgl < 4) || bot.vehicleTime < -8)) {
            const cx = clampMap(hf.x);
            const cz = clampMap(hf.z);
            const landedY = groundAt(cx, cz, 40);
            const spot = findFree(cx, cz, 0.8, landedY);
            hf.x = cx;
            hf.z = cz;
            hf.y = landedY + 0.85;
            hf.pitch = 0;
            hf.roll = 0;
            hf.speed = 0;
            hf.airborne = false;
            releaseBotVehicle(bot);
            bot.pos.set(spot.x, landedY, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "ironman") {
        const im = runtime.ironMen[bot.vehicle.id];
        if (!im || im.mounted || im.pilotBotId !== bot.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          im.carpetDynCd = Math.max(0, im.carpetDynCd - dt);
          im.headMissileCd = Math.max(0, im.headMissileCd - dt);
          im.omniMissileCd = Math.max(0, im.omniMissileCd - dt);

          const empIm = isEmpStunned("ironman", im.id);
          // Bot Iron Man uses ALL powers except Slot 1 Mega Nuke!
          im.unlimitedShield = !empIm && (im.locked || engaged || bot.shield < bot.maxShield * 0.65);
          if (im.unlimitedShield) bot.shield = Math.min(bot.maxShield, bot.shield + 45 * dt);

          im.poisonAura = !empIm && engaged && enemyDist < 42;
          if (im.poisonAura) {
            im.poisonTick += dt;
            if (im.poisonTick >= 0.25) {
              const tickDmg = 28 * im.poisonTick;
              im.poisonTick = 0;
              if (!friendlyToPlayer && !playerCloaked && runtime.grace <= 0 && Math.hypot(player.x - im.x, player.y - im.y, player.z - im.z) <= 22) {
                store.damage(Math.round(tickDmg * 0.45));
              }
              for (const o of runtime.bots) {
                if (o === bot || !o.alive || (teamMode && o.team === bot.team)) continue;
                if (Math.hypot(o.pos.x - im.x, o.pos.y - im.y, o.pos.z - im.z) <= 22 && hurtBot(o, tickDmg)) {
                  bot.kills++;
                  store.pushFeed(`${bot.name} (Iron Man Poison) eliminated ${o.name}`);
                }
              }
              if (!friendlyToPlayer) {
                for (const ally of runtime.allies) {
                  if (!ally.alive) continue;
                  if (Math.hypot(ally.pos.x - im.x, ally.pos.y - im.y, ally.pos.z - im.z) <= 22) {
                    hurtAlly(ally, tickDmg, `${bot.name} (Poison Aura)`);
                  }
                }
              }
            }
          }

          // Ability 3: tactical cloak during approach, uncloak briefly when firing
          im.invisible = engaged && enemyDist > 26 && im.headMissileCd > 0.6 && Math.floor(runtime.clock * 0.4 + bot.id) % 4 === 0;

          // Ability 6: Mach 40 burst or 120 km/h normal flight
          const targetX = engaged ? enemyX : bot.dest.x;
          const targetZ = engaged ? enemyZ : bot.dest.z;
          const baseAlt = engaged ? (fightPlayer ? player.y : (foe?.pos.y ?? 0)) + 16 : groundAt(targetX, targetZ, 60) + 28;
          const targetY = currentMap === "backrooms" ? Math.max(baseAlt, 52) : baseAlt;
          const dx = targetX - im.x;
          const dz = targetZ - im.z;
          const dy = targetY - im.y;
          const horizDist = Math.hypot(dx, dz);
          im.mach40 = outside || (!engaged && horizDist > 120) || (engaged && horizDist > 130);
          const maxBotSpeed = im.mach40 ? 420 : IRON_MAN_NORMAL_SPEED;
          im.speed += (maxBotSpeed - im.speed) * (1 - Math.exp(-3.5 * dt));

          const targetYaw = Math.atan2(-dx, -dz);
          im.yaw = turnToward(im.yaw, targetYaw, 2.2, dt);
          im.pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(4, horizDist)), -0.75, 0.75);

          const cpI = Math.cos(im.pitch);
          let nx = clampMap(im.x - Math.sin(im.yaw) * cpI * im.speed * dt);
          let nz = clampMap(im.z - Math.cos(im.yaw) * cpI * im.speed * dt);
          let ny = im.y + Math.sin(im.pitch) * im.speed * dt;
          const floorY = groundAt(nx, nz, ny + 2, 0.6) + 0.5;
          if (ny < floorY) ny = floorY;
          im.x = nx;
          im.y = Math.min(ny, 240);
          im.z = nz;
          bot.pos.set(im.x, im.y, im.z);
          bot.yaw = im.yaw;

          // Ability 2 (Dynamite drop) + Ability 9 (Detonate nearby dynamite)
          if (engaged && enemyDist < 65 && im.carpetDynCd <= 0) {
            im.carpetDynCd = 11 + Math.random() * 5;
            for (const [ox, oz] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]] as const) {
              const px = clampMap(enemyX + ox);
              const pz = clampMap(enemyZ + oz);
              const py = groundAt(px, pz, 50);
              placeDynamite(px, py, pz, ox + oz);
            }
          }
          if (engaged && runtime.dynamites.length > 0 && Math.random() < 0.08) {
            const nearEnemyDyn = runtime.dynamites.find(
              (d) => !d.exploded && Math.hypot(d.x - enemyX, d.z - enemyZ) < 28 && Math.hypot(d.x - im.x, d.z - im.z) < 95,
            );
            if (nearEnemyDyn) {
              detonateDynamite(nearEnemyDyn, bot.id, player, runtime.altitude, runtime.driving >= 0 || runtime.tank >= 0, true);
            }
          }

          // Ability 4 (Head Missile)
          if (engaged && enemyDist < 175 && im.headMissileCd <= 0) {
            im.headMissileCd = (1.8 + Math.random() * 1.1) * tune.fireRateMul;
            const aimY = (fightPlayer ? player.y : (foe?.pos.y ?? 0)) + 1.1;
            const vx = enemyX - im.x;
            const vy = aimY - (im.y + 1.8);
            const vz = enemyZ - im.z;
            const len = Math.hypot(vx, vy, vz) || 1;
            const msSpd = Math.max(460, Math.abs(im.speed) + 320);
            if (toPlayer < 220) sound.missileLaunch();
            navalFleet.missiles.push({
              id: Date.now() + Math.random(),
              x: im.x + (vx / len) * 2.2,
              y: im.y + 1.8 + (vy / len) * 2.2,
              z: im.z + (vz / len) * 2.2,
              vx: (vx / len) * msSpd,
              vy: (vy / len) * msSpd,
              vz: (vz / len) * msSpd,
              yaw: im.yaw,
              life: 2.5,
              shooterBotId: bot.id,
            });
          }

          // Ability 5 (360-degree Omni Missile Salvo)
          if (engaged && enemyDist < 80 && im.omniMissileCd <= 0) {
            im.omniMissileCd = (7.5 + Math.random() * 4.5) * tune.fireRateMul;
            if (toPlayer < 240) sound.missileLaunch();
            const count = 8;
            const msSpd = 380;
            for (let kDir = 0; kDir < count; kDir++) {
              const ang = (kDir / count) * Math.PI * 2;
              const mdx = -Math.sin(ang);
              const mdz = -Math.cos(ang);
              navalFleet.missiles.push({
                id: Date.now() + Math.random() + kDir * 0.01,
                x: im.x + mdx * 2.4,
                y: im.y + 1.4,
                z: im.z + mdz * 2.4,
                vx: mdx * msSpd,
                vy: -0.1 * msSpd,
                vz: mdz * msSpd,
                yaw: ang,
                life: 2.2,
                shooterBotId: bot.id,
              });
            }
          }

          if (!onlyVehicles && !im.locked && bot.vehicleTime <= 0 && !engaged) {
            const cx = clampMap(im.x);
            const cz = clampMap(im.z);
            const gy = groundAt(cx, cz, im.y + 1);
            releaseBotVehicle(bot);
            im.x = cx; im.z = cz; im.y = gy;
            const spot = findFree(cx + 2.2, cz, 0.8, gy);
            bot.pos.set(spot.x, gy, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "submarine") {
        const sb = navalFleet.submarines[bot.vehicle.id];
        if (!sb || sb.pilotBotId !== bot.id || runtime.sub === sb.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          sb.fireCd = Math.max(0, sb.fireCd - dt);
          const dx = (engaged ? enemyX : bot.dest.x) - sb.x;
          const dz = (engaged ? enemyZ : bot.dest.z) - sb.z;
          const targetYaw = Math.atan2(-dx, -dz);
          sb.yaw = turnToward(sb.yaw, targetYaw, 1.15, dt);
          const boost = outside || (engaged && enemyDist > 110) || bot.id % 2 === 0;
          sb.speed = updateSubmarineSpeed(sb.speed, 1, boost, dt);
          const nx = clampMap(sb.x - Math.sin(sb.yaw) * sb.speed * dt);
          const nz = clampMap(sb.z - Math.cos(sb.yaw) * sb.speed * dt);
          if (!collides(nx, nz, 3, 0) && groundAt(nx, nz, 2, 3) <= 1.5) {
            sb.x = nx; sb.z = nz;
          } else {
            sb.yaw += (bot.id % 2 === 0 ? 1 : -1) * 1.1;
            sb.speed *= 0.35;
          }
          sb.y = 0.8;
          if (engaged && enemyDist < 190 && sb.fireCd <= 0) {
            sb.fireCd = (2.2 + Math.random() * 1.5) * tune.fireRateMul;
            if (toPlayer < 240) sound.missileLaunch();
            navalFleet.missiles.push(makeNavalMissile(sb, Date.now() + Math.random(), bot.id));
          }
          bot.pos.set(sb.x, sb.y, sb.z);
          bot.yaw = sb.yaw;
          if (!onlyVehicles && bot.vehicleTime <= 0 && !engaged) {
            const spot = findFree(sb.x + 6, sb.z, 0.8);
            releaseBotVehicle(bot);
            sb.speed = 0;
            bot.pos.set(spot.x, groundAt(spot.x, spot.z, 5), spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "ship") {
        const vs = navalFleet.vessels[bot.vehicle.id];
        if (!vs || vs.pilotBotId !== bot.id || runtime.vessel === vs.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          vs.fireCd = Math.max(0, vs.fireCd - dt);
          const dx = (engaged ? enemyX : bot.dest.x) - vs.x;
          const dz = (engaged ? enemyZ : bot.dest.z) - vs.z;
          const targetYaw = Math.atan2(-dx, -dz);
          vs.yaw = turnToward(vs.yaw, targetYaw, vs.kind === "liner" ? 0.55 : 0.85, dt);
          vs.speed = updateShipSpeed(vs.speed, 1, engaged, dt, vs.kind === "liner");
          const nx = clampMap(vs.x - Math.sin(vs.yaw) * vs.speed * dt);
          const nz = clampMap(vs.z - Math.cos(vs.yaw) * vs.speed * dt);
          if (!collides(nx, nz, 5, 2) && groundAt(nx, nz, 2, 4) <= 1.1) {
            vs.x = nx; vs.z = nz;
          } else {
            vs.yaw += (bot.id % 2 === 0 ? 1 : -1) * 0.9;
            vs.speed *= 0.35;
          }
          vs.y = 0;
          if (store.opVehiclesEnabled && engaged && enemyDist < 175 && vs.fireCd <= 0) {
            vs.fireCd = (2.0 + Math.random() * 1.4) * tune.fireRateMul;
            if (toPlayer < 220) sound.missileLaunch();
            navalFleet.missiles.push(makeVesselShot(vs, Date.now() + Math.random(), bot.id));
          }
          bot.pos.set(vs.x, vs.y + vs.deckY, vs.z);
          bot.yaw = vs.yaw;
          if (!onlyVehicles && bot.vehicleTime <= 0 && !engaged) {
            const spot = findFree(vs.x + 8, vs.z, 0.8);
            releaseBotVehicle(bot);
            vs.speed = 0;
            bot.pos.set(spot.x, groundAt(spot.x, spot.z, 6), spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "mech") {
        const bm = runtime.mechs[bot.vehicle.id];
        if (!bm || bm.destroyed || bm.pilotBotId !== bot.id || runtime.mech === bm.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          bm.fireCd = Math.max(0, bm.fireCd - dt);
          bm.rocketCd = Math.max(0, bm.rocketCd - dt);
          const dx = engaged ? enemyX - bm.x : bot.dest.x - bm.x;
          const dz = engaged ? enemyZ - bm.z : bot.dest.z - bm.z;
          const targetYaw = Math.atan2(-dx, -dz);
          bm.yaw = turnToward(bm.yaw, targetYaw, 2.2, dt);
          bm.speed += (22 - bm.speed) * (1 - Math.exp(-3 * dt));
          const nx = clampMap(bm.x - Math.sin(bm.yaw) * bm.speed * dt);
          const nz = clampMap(bm.z - Math.cos(bm.yaw) * bm.speed * dt);
          const scCarrier = runtime.skyCarrier;
          const onHeistDeck = (store.battleMode === "heist" || store.battleMode === "heist_tutorial") && scCarrier.active && bm.y >= scCarrier.y + scCarrier.deckY - 2.5;
          const deckBoundOk = !onHeistDeck || (Math.abs(nx - scCarrier.x) <= scCarrier.deckW * 0.43 && Math.abs(nz - scCarrier.z) <= scCarrier.deckL * 0.43);
          const ng = onHeistDeck ? Math.max(scCarrier.y + scCarrier.deckY, groundAt(nx, nz, bm.y + 4)) : groundAt(nx, nz, bm.y + 4);
          if (deckBoundOk && !collides(nx, nz, 1.5, bm.y + 1) && !(currentMap === "sky" && !onHeistDeck && ng < 6)) {
            bm.x = nx; bm.z = nz; bm.y = ng;
          } else {
            bm.yaw += (bot.id % 2 === 0 ? 1 : -1) * 0.9;
            bm.speed *= 0.4;
          }
          if (engaged && enemyDist < 125 && bm.fireCd <= 0) {
            bm.fireCd = 0.22 * tune.fireRateMul;
            EYE.set(bm.x, bm.y + 2.6, bm.z);
            TARGET.set(enemyX + (Math.random() - 0.5) * 1.4, (fightPlayer ? player.y : (foe?.pos.y ?? 0)) + 1.2, enemyZ + (Math.random() - 0.5) * 1.4);
            addTracer(EYE, TARGET, true, "rail");
            sound.distantShot(toPlayer);
            if (Math.random() < 0.45 * tune.accMul) {
              if (fightPlayer) store.damage(10);
              else if (targetingAlly && fightAlly) hurtAlly(fightAlly, 16, bot.name);
              else if (foe && hurtBot(foe, 28)) { bot.kills++; store.pushFeed(`${bot.name} (Hulkbuster) eliminated ${foe.name}`); }
            }
          } else if (engaged && enemyDist < 140 && bm.rocketCd <= 0) {
            bm.rocketCd = 3.6;
            sound.missileLaunch();
            const rdx = enemyX - bm.x, rdz = enemyZ - bm.z;
            const d = Math.max(1, Math.hypot(rdx, rdz));
            runtime.rockets.push({
              id: Date.now() + Math.random(), x: bm.x + (rdx / d) * 3.2, y: bm.y + 3.6, z: bm.z + (rdz / d) * 3.2,
              vx: (rdx / d) * 78, vy: 3.5, vz: (rdz / d) * 78, life: 3.0, shooterBotId: bot.id, shooterAllyId: null, shooterMechId: bm.id,
            });
          } else if (runtime.titanMech.active && !runtime.titanMech.defeated && (bot.isLeader || bot.isBoss || friendlyToPlayer) && bm.fireCd <= 0 && Math.hypot(runtime.titanMech.x - bm.x, runtime.titanMech.z - bm.z) < 180) {
            bm.fireCd = 0.26;
            EYE.set(bm.x, bm.y + 2.6, bm.z);
            TARGET.set(runtime.titanMech.x, runtime.titanMech.y + 42, runtime.titanMech.z);
            addTracer(EYE, TARGET, !friendlyToPlayer, friendlyToPlayer ? "ally" : "rail");
            hurtTitanMech(24, friendlyToPlayer);
          }
          bot.pos.set(bm.x, bm.y, bm.z);
          bot.yaw = bm.yaw;
          if (!onlyVehicles && bot.vehicleTime <= 0) {
            const spot = findFree(bm.x + 3.5, bm.z, 0.8, bm.y);
            releaseBotVehicle(bot);
            bm.speed = 0;
            bot.pos.set(spot.x, bm.y, spot.z);
          }
        }
      } else if (bot.vehicle?.kind === "tank") {
        const tk = runtime.tanks[bot.vehicle.id];
        if (!tk || tk.destroyed || tk.driverBotId !== bot.id || runtime.tank === tk.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          tk.fireCd = Math.max(0, tk.fireCd - dt);
          const dx = bot.dest.x - tk.x;
          const dz = bot.dest.z - tk.z;
          const targetYaw = Math.atan2(-dx, -dz);
          const empTk = isEmpStunned("tank", tk.id);
          tk.yaw = empTk ? tk.yaw : turnToward(tk.yaw, targetYaw, 1.1, dt);
          tk.speed += ((empTk ? 0 : 16) - tk.speed) * (1 - Math.exp(-(empTk ? 5 : 1.8) * dt));
          const nx = clampMap(tk.x - Math.sin(tk.yaw) * tk.speed * dt);
          const nz = clampMap(tk.z - Math.cos(tk.yaw) * tk.speed * dt);
          const scCarrier = runtime.skyCarrier;
          const onHeistDeck = (store.battleMode === "heist" || store.battleMode === "heist_tutorial") && scCarrier.active && tk.y >= scCarrier.y + scCarrier.deckY - 2.5;
          const deckBoundOk = !onHeistDeck || (Math.abs(nx - scCarrier.x) <= scCarrier.deckW * 0.43 && Math.abs(nz - scCarrier.z) <= scCarrier.deckL * 0.43);
          const nextGround = onHeistDeck
            ? Math.max(scCarrier.y + scCarrier.deckY, groundAt(nx, nz, tk.y + 4))
            : (currentMap === "naval" || currentMap === "mega" || currentMap === "sky") ? groundAt(nx, nz, tk.y + 4) : 0;
          const waterBlocked = !onHeistDeck && ((currentMap === "naval" && nextGround < 0.65) || (currentMap === "sky" && nextGround < 6));
          if (deckBoundOk && !waterBlocked && !collides(nx, nz, 2.3, tk.y)) {
            tk.x = nx;
            tk.z = nz;
            tk.y = nextGround;
          } else {
            tk.yaw += (bot.id % 2 === 0 ? 1 : -1) * 0.95;
            tk.speed *= 0.45;
          }

          const aimDx = engaged ? enemyX - tk.x : dx;
          const aimDz = engaged ? enemyZ - tk.z : dz;
          const aimYaw = Math.atan2(-aimDx, -aimDz);
          tk.turretYaw = turnToward(tk.turretYaw, aimYaw, 2.4, dt);

          if (engaged && enemyDist < 85 && tk.fireCd <= 0) {
            tk.fireCd = 2.6 + Math.random() * 1.4;
            sound.tankFire(toPlayer);
            const shellSpeed = 165;
            runtime.shells.push({
              id: Date.now() + Math.random(),
              x: tk.x - Math.sin(tk.turretYaw) * 4.8,
              y: tk.y + 2.15,
              z: tk.z - Math.cos(tk.turretYaw) * 4.8,
              vx: -Math.sin(tk.turretYaw) * shellSpeed,
              vy: 2.5,
              vz: -Math.cos(tk.turretYaw) * shellSpeed,
              life: 2.6,
              shooterBotId: bot.id,
            });
          }

          bot.pos.set(tk.x, tk.y, tk.z);
          bot.yaw = tk.yaw;
          if (!onlyVehicles && bot.vehicleTime <= 0) {
            const spot = findFree(tk.x + Math.cos(tk.yaw) * 3.5, tk.z - Math.sin(tk.yaw) * 3.5, 0.8, tk.y);
            releaseBotVehicle(bot);
            tk.speed = 0;
            bot.pos.set(spot.x, tk.y, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "car") {
        const vehicle = runtime.vehicles[bot.vehicle.id];
        if (!vehicle || vehicle.destroyed || vehicle.botDriver !== bot.id || runtime.driving === vehicle.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          const dx = bot.dest.x - vehicle.x;
          const dz = bot.dest.z - vehicle.z;
          const targetYaw = Math.atan2(-dx, -dz);
          const empCar = isEmpStunned("car", vehicle.id);
          vehicle.yaw = empCar ? vehicle.yaw : turnToward(vehicle.yaw, targetYaw, 1.6, dt);
          vehicle.speed += ((empCar ? 0 : 22) - vehicle.speed) * (1 - Math.exp(-(empCar ? 5 : 1.6) * dt));
          const nx = clampMap(vehicle.x - Math.sin(vehicle.yaw) * vehicle.speed * dt);
          const nz = clampMap(vehicle.z - Math.cos(vehicle.yaw) * vehicle.speed * dt);
          const nextGround = (currentMap === "naval" || currentMap === "mega" || currentMap === "sky") ? groundAt(nx, nz, vehicle.y + 4) : 0;
          const waterBlocked = (currentMap === "naval" && nextGround < 0.7) || (currentMap === "sky" && nextGround < 6);
          if (!waterBlocked && !collides(nx, nz, 1.5, vehicle.y)) {
            vehicle.x = nx;
            vehicle.z = nz;
            vehicle.y = nextGround;
          } else {
            vehicle.yaw += (bot.id % 2 === 0 ? 1 : -1) * 0.9;
            vehicle.speed *= 0.5;
          }
          bot.pos.set(vehicle.x, vehicle.y, vehicle.z);
          bot.yaw = vehicle.yaw;
          if (!onlyVehicles && bot.vehicleTime <= 0) {
            const spot = findFree(vehicle.x + Math.cos(vehicle.yaw) * 3, vehicle.z - Math.sin(vehicle.yaw) * 3, 0.8, vehicle.y);
            releaseBotVehicle(bot);
            vehicle.speed = 0;
            bot.pos.set(spot.x, vehicle.y, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.moving) {
        DIR.normalize();
        const megaBoost = currentMap === "mega" ? 1.45 : 1;
        const leaderBoost = bot.isLeader && (bot.leaderOverdriveUntil ?? -1) > runtime.clock ? 1.62 : bot.isLeader ? 1.2 : 1;
        const juggHuntBoost = juggernautMode && (crown.holderKind === "player" || crown.holderKind === "none") ? 1.48 : 1;
        const sp = (outside ? BOT_SPEED * (teamMode ? 1.85 : 1.7) : mustRotate || lowHp ? BOT_SPEED * (teamMode ? 1.55 : 1.4) : BOT_SPEED * (teamMode ? 1.28 : 1)) * megaBoost * leaderBoost * juggHuntBoost;
        const bx = bot.pos.x, bz = bot.pos.z;
        const tryX = bot.pos.x + DIR.x * sp * dt;
        const tryZ = bot.pos.z + DIR.z * sp * dt;
        if (!(teamMode && currentMap === "mega" && isInMegaLava(tryX, bot.pos.y, tryZ))) {
          moveWithCollision(bot.pos, DIR.x * sp * dt, DIR.z * sp * dt, 0.55, bot.pos.y);
        }
        // stuck on a wall or interior pillar? steer diagonally then sideways
        if (Math.hypot(bot.pos.x - bx, bot.pos.z - bz) < sp * dt * 0.25) {
          const side = ((bot.id + Math.floor(runtime.clock * 0.3)) % 2) ? 1 : -1;
          const rx = (DIR.x * 0.707 - DIR.z * side * 0.707) * sp * dt;
          const rz = (DIR.z * 0.707 + DIR.x * side * 0.707) * sp * dt;
          moveWithCollision(bot.pos, rx, rz, 0.55, bot.pos.y);
          if (Math.hypot(bot.pos.x - bx, bot.pos.z - bz) < sp * dt * 0.2) {
            moveWithCollision(bot.pos, -DIR.z * side * sp * dt, DIR.x * side * sp * dt, 0.55, bot.pos.y);
          }
        }
        if (currentMap === "naval") {
          bot.pos.y = groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 1.2);
        } else {
          const nextFloor = groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 1.0);
          if (currentMap === "sky" && nextFloor < 6 && bot.pos.y >= 12) {
            bot.pos.x = bx;
            bot.pos.z = bz;
          } else if (nextFloor >= bot.pos.y - 1.4) bot.pos.y = nextFloor;
          else bot.pos.y = Math.max(nextFloor, bot.pos.y - 18 * dt);
          if (currentMap === "sky" && bot.pos.y < 3.5) {
            const rescue = POIS[bot.id % POIS.length] ?? { x: 0, z: 0 };
            bot.pos.set(rescue.x, SKY_DECK_Y + 0.5, rescue.z);
          }
        }
      } else if (!bot.vehicle && currentMap !== "naval" && bot.pos.y > 0.05) {
        const nextFloor = groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 0.6);
        if (nextFloor < bot.pos.y - 0.1) {
          bot.pos.y = Math.max(nextFloor, bot.pos.y - 18 * dt);
        }
        if (currentMap === "sky" && bot.pos.y < 3.5) {
          const rescue = POIS[bot.id % POIS.length] ?? { x: 0, z: 0 };
          bot.pos.set(rescue.x, SKY_DECK_Y + 0.5, rescue.z);
        }
      }

      if (!bot.vehicle && bot.landed && (onlyVehicles || ((!juggernautMode || crown.holderKind !== "none") && !engaged && !outside)) && (toPlayer < 95 || (bot.id + Math.floor(runtime.clock * 8)) % 4 === 0)) {
        let boardedAircraft = -1;
        let boardedCar = -1;
        let boardedHydrofoil = -1;
        let boardedTank = -1;
        let boardedMech = -1;
        let boardedIronMan = -1;
        let boardedSub = -1;
        let boardedShip = -1;
        let nearestDistance = Infinity;
        const yTol = onlyVehicles ? 24 : 6;
        const airRange = onlyVehicles ? 16 : BOT_AIRCRAFT_BOARD_RANGE;
        const groundRange = onlyVehicles ? 16 : BOT_CAR_BOARD_RANGE;
        for (const aircraft of runtime.aircraft) {
          if (aircraft.destroyed || aircraft.pilotBotId !== null || runtime.piloting === aircraft.id || Math.abs(aircraft.y - bot.pos.y) > yTol) continue;
          const d = Math.hypot(aircraft.x - bot.pos.x, aircraft.z - bot.pos.z);
          const range = aircraft.kind === "jet" ? groundRange : airRange;
          if ((onlyVehicles ? d <= range : canBotBoardVehicle(d, false, range)) && d < nearestDistance) {
            nearestDistance = d;
            boardedAircraft = aircraft.id;
            boardedCar = -1; boardedHydrofoil = -1; boardedTank = -1; boardedIronMan = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        for (const vehicle of runtime.vehicles) {
          if (vehicle.destroyed || vehicle.botDriver !== null || runtime.driving === vehicle.id || Math.abs(vehicle.y - bot.pos.y) > yTol) continue;
          const d = Math.hypot(vehicle.x - bot.pos.x, vehicle.z - bot.pos.z);
          if ((onlyVehicles ? d <= groundRange : canBotBoardVehicle(d, false, BOT_CAR_BOARD_RANGE)) && d < nearestDistance) {
            nearestDistance = d;
            boardedCar = vehicle.id;
            boardedAircraft = -1; boardedHydrofoil = -1; boardedTank = -1; boardedIronMan = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        for (const tank of runtime.tanks) {
          if (tank.destroyed || tank.driverBotId !== null || runtime.tank === tank.id || Math.abs(tank.y - bot.pos.y) > yTol) continue;
          const d = Math.hypot(tank.x - bot.pos.x, tank.z - bot.pos.z);
          if ((onlyVehicles ? d <= (onlyVehicles ? 16 : BOT_TANK_BOARD_RANGE) : canBotBoardVehicle(d, false, BOT_TANK_BOARD_RANGE)) && d < nearestDistance) {
            nearestDistance = d;
            boardedTank = tank.id;
            boardedMech = -1; boardedHydrofoil = -1; boardedAircraft = -1; boardedCar = -1; boardedIronMan = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        for (const bm of runtime.mechs) {
          if (bm.destroyed || bm.pilotBotId !== null || runtime.mech === bm.id || Math.abs(bm.y - bot.pos.y) > yTol) continue;
          const d = Math.hypot(bm.x - bot.pos.x, bm.z - bot.pos.z);
          if ((onlyVehicles ? d <= 18 : canBotBoardVehicle(d, false, BOT_TANK_BOARD_RANGE * 1.25)) && d < nearestDistance) {
            nearestDistance = d;
            boardedMech = bm.id;
            boardedTank = -1; boardedHydrofoil = -1; boardedAircraft = -1; boardedCar = -1; boardedIronMan = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        for (const hydrofoil of navalFleet.hydrofoils) {
          if (hydrofoil.destroyed || hydrofoil.pilotBotId !== null || runtime.hydrofoil === hydrofoil.id) continue;
          const d = Math.hypot(hydrofoil.x - bot.pos.x, hydrofoil.z - bot.pos.z);
          if ((onlyVehicles ? d <= 16 : canBotBoardVehicle(d, false, BOT_HYDROFOIL_BOARD_RANGE)) && d < nearestDistance) {
            nearestDistance = d;
            boardedHydrofoil = hydrofoil.id;
            boardedTank = -1; boardedAircraft = -1; boardedCar = -1; boardedIronMan = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        let bestImBoardDist = Infinity;
        for (const im of runtime.ironMen) {
          if (im.soloOnly || im.mounted || im.pilotBotId !== null || Math.abs(im.y - bot.pos.y) > 22) continue;
          const d = Math.hypot(im.x - bot.pos.x, im.z - bot.pos.z);
          if ((onlyVehicles ? d <= 16 : canBotBoardVehicle(d, false, BOT_IRONMAN_BOARD_RANGE)) && d < bestImBoardDist) {
            bestImBoardDist = d;
            boardedIronMan = im.id;
            boardedTank = -1; boardedHydrofoil = -1; boardedAircraft = -1; boardedCar = -1; boardedSub = -1; boardedShip = -1;
          }
        }
        if (currentMap === "naval") {
          for (const sb of navalFleet.submarines) {
            if (sb.pilotBotId !== null || runtime.sub === sb.id) continue;
            const d = Math.hypot(sb.x - bot.pos.x, sb.z - bot.pos.z);
            if ((onlyVehicles ? d <= 22 : canBotBoardVehicle(d, false, BOT_SUB_BOARD_RANGE)) && d < nearestDistance) {
              nearestDistance = d;
              boardedSub = sb.id;
              boardedTank = -1; boardedHydrofoil = -1; boardedAircraft = -1; boardedCar = -1; boardedIronMan = -1; boardedShip = -1;
            }
          }
          for (const vs of navalFleet.vessels) {
            if (vs.pilotBotId !== null || runtime.vessel === vs.id) continue;
            const d = Math.hypot(vs.x - bot.pos.x, vs.z - bot.pos.z);
            if ((onlyVehicles ? d <= 24 : canBotBoardVehicle(d, false, BOT_SHIP_BOARD_RANGE)) && d < nearestDistance) {
              nearestDistance = d;
              boardedShip = vs.id;
              boardedTank = -1; boardedHydrofoil = -1; boardedAircraft = -1; boardedCar = -1; boardedIronMan = -1; boardedSub = -1;
            }
          }
        }
        if (onlyVehicles && boardedIronMan < 0 && boardedTank < 0 && boardedHydrofoil < 0 && boardedSub < 0 && boardedShip < 0 && boardedAircraft < 0 && boardedCar < 0 && toPlayer > 55) {
          const recycled = runtime.vehicles.find((rv) => rv.destroyed);
          if (recycled && bot.repath <= 0.25) {
            const spot = findFree(bot.pos.x, bot.pos.z, 2.2, bot.pos.y);
            const gy = currentMap === "naval" ? groundAt(spot.x, spot.z, 25) : groundAt(spot.x, spot.z, bot.pos.y + 3);
            if (!(currentMap === "naval" && gy < 0.7)) {
              recycled.destroyed = false; recycled.hp = recycled.maxHp;
              recycled.x = spot.x; recycled.y = gy; recycled.z = spot.z; recycled.speed = 0;
              boardedCar = recycled.id;
            }
          }
        }
        if (boardedIronMan >= 0) {
          const im = runtime.ironMen[boardedIronMan];
          if (im) {
            bot.vehicle = { kind: "ironman", id: im.id };
            bot.vehicleTime = 45 + Math.random() * 25;
            im.pilotBotId = bot.id;
            im.y = Math.max(im.y, 12);
            im.speed = 24;
            bot.pos.set(im.x, im.y, im.z);
            bot.yaw = im.yaw;
          }
        } else if (boardedMech >= 0) {
          const bm = runtime.mechs[boardedMech];
          if (bm) {
            bot.vehicle = { kind: "mech", id: bm.id };
            bot.vehicleTime = 30 + Math.random() * 20;
            bm.pilotBotId = bot.id;
            bot.pos.set(bm.x, bm.y, bm.z);
            bot.yaw = bm.yaw;
          }
        } else if (boardedTank >= 0) {
          const tank = runtime.tanks[boardedTank];
          if (tank) {
            bot.vehicle = { kind: "tank", id: tank.id };
            bot.vehicleTime = 20 + Math.random() * 20;
            tank.driverBotId = bot.id;
            bot.pos.set(tank.x, tank.y, tank.z);
            bot.yaw = tank.yaw;
          }
        } else if (boardedHydrofoil >= 0) {
          const hydrofoil = navalFleet.hydrofoils[boardedHydrofoil];
          if (hydrofoil) {
            bot.vehicle = { kind: "hydrofoil", id: hydrofoil.id };
            bot.vehicleTime = 18 + Math.random() * 20;
            hydrofoil.pilotBotId = bot.id;
            hydrofoil.speed = Math.max(hydrofoil.speed, 25);
            bot.pos.set(hydrofoil.x, hydrofoil.y, hydrofoil.z);
            bot.yaw = hydrofoil.yaw;
          }
        } else if (boardedSub >= 0) {
          const sb = navalFleet.submarines[boardedSub];
          if (sb) {
            bot.vehicle = { kind: "submarine", id: sb.id };
            bot.vehicleTime = 24 + Math.random() * 20;
            sb.pilotBotId = bot.id;
            bot.pos.set(sb.x, sb.y, sb.z);
            bot.yaw = sb.yaw;
          }
        } else if (boardedShip >= 0) {
          const vs = navalFleet.vessels[boardedShip];
          if (vs) {
            bot.vehicle = { kind: "ship", id: vs.id };
            bot.vehicleTime = 24 + Math.random() * 20;
            vs.pilotBotId = bot.id;
            bot.pos.set(vs.x, vs.y + vs.deckY, vs.z);
            bot.yaw = vs.yaw;
          }
        } else if (boardedAircraft >= 0) {
          const aircraft = runtime.aircraft[boardedAircraft];
          if (aircraft) {
            bot.vehicle = { kind: "aircraft", id: aircraft.id };
            bot.vehicleTime = 12 + Math.random() * 16;
            aircraft.pilotBotId = bot.id;
            aircraft.speed = Math.max(aircraft.speed, aircraft.kind === "jet" ? 18 : 0);
            bot.pos.set(aircraft.x, aircraft.y, aircraft.z);
            bot.yaw = aircraft.yaw;
          }
        } else if (boardedCar >= 0) {
          const vehicle = runtime.vehicles[boardedCar];
          if (vehicle) {
            bot.vehicle = { kind: "car", id: vehicle.id };
            bot.vehicleTime = 18 + Math.random() * 22;
            vehicle.botDriver = bot.id;
            bot.pos.set(vehicle.x, vehicle.y, vehicle.z);
            bot.yaw = vehicle.yaw;
          }
        }
      }

      // face the enemy when engaged, otherwise face travel direction
      const faceX = engaged ? enemyX - bot.pos.x : bot.dest.x - bot.pos.x;
      const faceZ = engaged ? enemyZ - bot.pos.z : bot.dest.z - bot.pos.z;
      const wantYaw = Math.atan2(faceX, faceZ);
      let diff = wantYaw - bot.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.yaw += diff * (1 - Math.exp(-8 * dt));

      // --- shooting (enemies or nearby dynamite traps) --------------
      bot.fireCd -= dt;
      if (bot.landed && !bot.vehicle && bot.fireCd <= 0 && !isEmpStunned("bot", bot.id)) {
        let baitDyn: Dynamite | null = null;
        if (runtime.dynamites.length > 0 && Math.random() < (runtime.bots.length > 150 ? 0.12 : 0.45)) {
          for (const d of runtime.dynamites) {
            if (d.exploded) continue;
            const dBot = Math.hypot(d.x - bot.pos.x, d.z - bot.pos.z);
            if (dBot > FIRE_RANGE || dBot < 4) continue;
            TARGET.set(d.x, d.y + 0.35, d.z);
            RAY.copy(TARGET).sub(EYE);
            const len = RAY.length();
            RAY.normalize();
            if (rayBlocked(EYE, RAY, Math.max(0, len - 0.6))) continue;
            const playerNear = !playerCloaked && runtime.grace <= 0 && Math.hypot(player.x - d.x, player.z - d.z) < 15;
            const botNear = runtime.bots.some(
              (o) => o !== bot && o.alive && Math.hypot(o.pos.x - d.x, o.pos.z - d.z) < 15,
            );
            if (playerNear || botNear) {
              baitDyn = d;
              break;
            }
          }
        }

        if (baitDyn) {
          bot.fireCd = 1.4 + Math.random();
          TARGET.set(baitDyn.x, baitDyn.y + 0.35, baitDyn.z);
          addTracer(EYE, TARGET, true);
          sound.distantShot(toPlayer);
          if (Math.random() < 0.72) {
            detonateDynamite(baitDyn, bot.id, player, runtime.altitude, runtime.driving >= 0 || runtime.tank >= 0, true);
          }
        } else if (engaged && enemyDist < effFireRange) {
          if (bot.isBoss || bot.isLeader) {
            const pCd = (bossPowerCds.current.get(bot.id) ?? 4.2) - dt;
            if (pCd <= 0) {
              bossPowerCds.current.set(bot.id, (bot.isBoss ? 6.2 : 6.8) * tune.fireRateMul);
              const omKind = bot.omegaWeapon ?? OMEGA_WEAPON_KINDS[bot.id % OMEGA_WEAPON_KINDS.length]!;
              const targetY = (fightPlayer ? player.y : targetingAlly ? fightAlly!.pos.y : (foe?.pos.y ?? 0)) + 1.25;
              TARGET.set(enemyX, targetY, enemyZ);
              if (omKind === "omegaLaser") {
                addTracer(EYE, TARGET, true, "omega");
                sound.gunshot("omegaLaser", 0.8);
                if (fightPlayer) {
                  if (!isBlockedByShieldDome(bot.pos.x, bot.pos.z, player.x, player.z, false, 28)) store.damage(28);
                }
                else if (targetingAlly && fightAlly) hurtAlly(fightAlly, 42, bot.name);
                else if (foe && hurtBot(foe, 68)) {
                  bot.kills++;
                  if (bot.isLeader) bot.leaderCredits = (bot.leaderCredits ?? 0) + 50;
                  store.pushFeed(`${bot.name} (Omega Piercer) eliminated ${foe.name}`);
                }
              } else if (omKind === "blackhole") {
                addTracer(EYE, TARGET, true, "omega");
                runtime.blasts.push({ x: enemyX, y: targetY, z: enemyZ, life: 0.9, radius: 19 });
                sound.gunshot("blackhole", 0.85);
                if (!playerCloaked && Math.hypot(player.x - enemyX, player.z - enemyZ) < 16) {
                  if (!isBlockedByShieldDome(bot.pos.x, bot.pos.z, player.x, player.z, false, 26)) store.damage(26);
                }
                for (const ally of runtime.allies) {
                  if (ally.alive && Math.hypot(ally.pos.x - enemyX, ally.pos.z - enemyZ) < 16) hurtAlly(ally, 36, bot.name);
                }
                for (const o of runtime.bots) {
                  if (o !== bot && o.alive && (!teamMode || o.team !== bot.team) && Math.hypot(o.pos.x - enemyX, o.pos.z - enemyZ) < 16) {
                    if (hurtBot(o, 65)) {
                      bot.kills++;
                      if (bot.isLeader) bot.leaderCredits = (bot.leaderCredits ?? 0) + 50;
                    }
                  }
                }
              } else if (omKind === "katana") {
                if (enemyDist < 28) {
                  const dx = enemyX - bot.pos.x;
                  const dz = enemyZ - bot.pos.z;
                  const d = Math.max(1, Math.hypot(dx, dz));
                  const step = Math.min(12, Math.max(0, d - 2.2));
                  moveWithCollision(bot.pos, (dx / d) * step, (dz / d) * step, 0.45, bot.pos.y);
                  bot.pos.y = groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 3);
                  runtime.slashArcs.push({ id: Date.now() + Math.random(), x: bot.pos.x, y: bot.pos.y, z: bot.pos.z, yaw: bot.yaw, life: 0.28 });
                }
                addTracer(EYE, TARGET, true, "omega");
                sound.gunshot("katana", 0.85);
                const kDmgP = enemyDist < 28 ? 28 : 20;
                const kDmgB = enemyDist < 28 ? 72 : 48;
                if (fightPlayer) {
                  if (!isBlockedByShieldDome(bot.pos.x, bot.pos.z, player.x, player.z, false, kDmgP)) store.damage(kDmgP);
                }
                else if (targetingAlly && fightAlly) hurtAlly(fightAlly, enemyDist < 28 ? 44 : 30, bot.name);
                else if (foe && hurtBot(foe, kDmgB)) {
                  bot.kills++;
                  if (bot.isLeader) bot.leaderCredits = (bot.leaderCredits ?? 0) + 50;
                  store.pushFeed(`${bot.name} (Omega Katana) sliced ${foe.name}`);
                }
              } else {
                const dx = enemyX - bot.pos.x;
                const dz = enemyZ - bot.pos.z;
                const baseYaw = Math.atan2(dx, dz);
                sound.gunshot("swarm", 0.85);
                addTracer(EYE, TARGET, true, "omega");
                for (const off of [-0.14, 0, 0.14]) {
                  const ang = baseYaw + off;
                  runtime.rockets.push({
                    id: Date.now() + Math.random() + off,
                    x: EYE.x,
                    y: EYE.y + 0.4,
                    z: EYE.z,
                    vx: Math.sin(ang) * 64,
                    vy: 4.5,
                    vz: Math.cos(ang) * 64,
                    life: 3.0,
                    shooterBotId: bot.id,
                    shooterAllyId: null,
                  });
                }
              }
            } else {
              bossPowerCds.current.set(bot.id, pCd);
            }
          }
          bot.fireCd = (bot.burst > 0 ? (teamMode ? 0.1 : 0.13) : (teamMode ? 0.65 + Math.random() * 0.45 : 1.1 + Math.random() * 1.2)) * tune.fireRateMul;
          if (bot.burst > 0) bot.burst--;
          else bot.burst = teamMode ? 3 : 2 + Math.floor(Math.random() * 3);

          const jitter = teamMode ? (0.65 + enemyDist * 0.025) : (1.6 + enemyDist * 0.045);
          TARGET.set(
            enemyX + (Math.random() - 0.5) * jitter,
            (fightPlayer ? player.y : targetingAlly ? fightAlly!.pos.y : (foe?.pos.y ?? 0)) + 1.2 + (Math.random() - 0.5) * 0.8,
            enemyZ + (Math.random() - 0.5) * jitter
          );
          RAY.copy(TARGET).sub(EYE).normalize();
          const dynOnRay = hitDynamiteAlongRay(EYE, RAY, enemyDist + 4, 1.0);
          if (dynOnRay && !rayBlocked(EYE, RAY, Math.max(0, dynOnRay.dist - 0.5))) {
            HIT.copy(EYE).addScaledVector(RAY, dynOnRay.dist);
            addTracer(EYE, HIT, true);
            sound.distantShot(toPlayer);
            detonateDynamite(dynOnRay.dynamite, bot.id, player, runtime.altitude, runtime.driving >= 0 || runtime.tank >= 0, true);
          } else {
            addTracer(EYE, TARGET, true);
            sound.distantShot(toPlayer);
            const accuracy = Math.max(teamMode ? 0.2 : 0.1, ((teamMode ? 0.68 : 0.5) - enemyDist * (teamMode ? 0.0065 : 0.008)) * tune.accMul * (bot.isBoss ? 1.25 : bot.isLeader ? 1.22 : 1));
            const dmgScale = bot.isBoss ? 1.35 : bot.isLeader ? (bot.leaderPowerMul ?? 1.2) : 1;
            if (Math.random() < accuracy) {
              if (fightPlayer) {
                const hitDmg = (runtime.tank >= 0 ? 1.5 : 4 + Math.random() * 6) * dmgScale;
                if (!isBlockedByShieldDome(bot.pos.x, bot.pos.z, player.x, player.z, false, hitDmg)) store.damage(hitDmg);
              } else if (targetingAlly && fightAlly) {
                hurtAlly(fightAlly, (7 + Math.random() * 5) * dmgScale, bot.name);
              } else if (foe) {
                foe.aware = true;
                if (foe.target < 0) foe.target = bot.id;
                if (hurtBot(foe, (9 + Math.random() * 8) * dmgScale)) {
                  bot.kills++;
                  if (bot.isLeader) bot.leaderCredits = (bot.leaderCredits ?? 0) + 50;
                  if (juggernautMode && crown.holderKind === "bot" && crown.holderBotId === bot.id) {
                    crown.botScore = Math.min(450, crown.botScore + 25);
                  }
                  store.pushFeed(`${bot.name} eliminated ${foe.name}`);
                  if (bot.target === foe.id) bot.target = -1;
                }
              }
            }
          }
        } else if (
          runtime.titanMech.active &&
          !runtime.titanMech.defeated &&
          (friendlyToPlayer || bot.isLeader || bot.isBoss) &&
          bot.fireCd <= 0 &&
          Math.hypot(runtime.titanMech.x - bot.pos.x, runtime.titanMech.z - bot.pos.z) < 220
        ) {
          // Friendly Tribes, Leaders & Bosses focus-fire Cosmic Galactus!
          const tm = runtime.titanMech;
          bot.fireCd = 0.72 + Math.random() * 0.45;
          bot.yaw = turnToward(bot.yaw, Math.atan2(tm.x - bot.pos.x, tm.z - bot.pos.z), 12, dt);
          TARGET.set(tm.x + (Math.random() - 0.5) * 6, tm.y + 42 + (Math.random() - 0.5) * 14, tm.z + (Math.random() - 0.5) * 6);
          addTracer(EYE, TARGET, !friendlyToPlayer, friendlyToPlayer ? "ally" : bot.omegaWeapon ? "omega" : "rail");
          sound.distantShot(toPlayer);
          hurtTitanMech(bot.omegaWeapon ? 32 : 18, friendlyToPlayer);
        }
      }

      // bots caught outside the zone bleed out too
      if (zoneDist > store.zoneRadius) {
        bot.health -= 6 * dt;
        if (bot.health <= 0) {
          bot.alive = false;
          bot.dying = 0;
          store.pushFeed(`${bot.name} died outside the zone`);
        }
      }
    }

    // ---- AI Squadmates update ------------------------------------
    if (runtime.allies.length > 0) {
      const scAllies = runtime.skyCarrier;
      const isHeistAllies = store.battleMode === "heist" || store.battleMode === "heist_tutorial";
      const allyCosY = Math.cos(scAllies.yaw);
      const allySinY = Math.sin(scAllies.yaw);
      const heistDeckY = scAllies.y + scAllies.deckY;
      const heistVaultX = scAllies.x + 30 * (scAllies.scale || 1) * allySinY;
      const heistVaultZ = scAllies.z + 30 * (scAllies.scale || 1) * allyCosY;
      const playerOnDeck = scAllies.active && player.y >= heistDeckY - 5;
      let statusChanged = store.allyStatus.length !== runtime.allies.length;
      const activeReq = useGameStore.getState().tpRequest;
      if (activeReq) {
        const reqAlly = runtime.allies[activeReq.allyId];
        if (!reqAlly || !reqAlly.alive || reqAlly.health > 180 || Date.now() >= activeReq.expiresAt) {
          useGameStore.setState({ tpRequest: null });
        } else if (Math.abs(Math.round(reqAlly.health) - activeReq.health) >= 5) {
          useGameStore.setState({ tpRequest: { ...activeReq, health: Math.round(reqAlly.health) } });
        }
      }

      for (const ally of runtime.allies) {
        if (!ally.alive) {
          releaseAllyVehicle(ally);
          ally.dying += dt;
          continue;
        }
        if (ally.inBus) {
          if (runtime.clock < ally.jumpAt) {
            ally.pos.set(busNowX, BUS_ALT - 2, busNowZ);
            continue;
          }
          ally.inBus = false;
          busPos(ally.jumpAt / Math.max(1, runtime.bus.dur), TARGET);
          ally.pos.set(TARGET.x, BUS_ALT - 2, TARGET.z);
          sound.busDrop();
          store.pushFeed(`🚌 Squadmate ${ally.name} deboarded the Battle Bus!`);
          useGameStore.setState({ squadJumpFlash: { name: ally.name, at: Date.now() } });
          statusChanged = true;
        }
        if (!ally.landed) {
          const dxDrop = ally.dropX - ally.pos.x;
          const dzDrop = ally.dropZ - ally.pos.z;
          const dDrop = Math.hypot(dxDrop, dzDrop);
          if (dDrop > 1.5) {
            const glideSpd = isHeistAllies ? 62 : currentMap === "mega" ? 44 : 26;
            const stepH = Math.min(dDrop, glideSpd * dt);
            ally.pos.x += (dxDrop / dDrop) * stepH;
            ally.pos.z += (dzDrop / dDrop) * stepH;
            ally.yaw = Math.atan2(dxDrop, dzDrop);
          }
          ally.pos.y -= (isHeistAllies ? 42 : 28) * dt;
          const gDrop = groundOrDeckAt(ally.pos.x, ally.pos.z, ally.pos.y + 8);
          if (ally.pos.y <= gDrop + 0.25) {
            ally.pos.y = gDrop;
            ally.landed = true;
            statusChanged = true;
          }
          continue;
        }
        if (!matchActive) continue;

        if (onlyVehicles && !ally.vehicle) {
          const car = spawnOrRecycleCar(ally.pos.x, ally.pos.y, ally.pos.z, ally.yaw, true);
          car.botDriver = allyDriverTag(ally.id);
          ally.vehicle = { kind: "car", id: car.id };
          ally.vehicleTime = 9999;
          ally.pos.set(car.x, car.y, car.z);
        }

        ally.healCooldown = Math.max(0, ally.healCooldown - dt);
        ally.tpRequestCd = Math.max(0, (ally.tpRequestCd ?? 0) - dt);
        ally.fireCd -= dt;
        ally.scan -= dt;
        ally.repath -= dt;

        // Passive out-of-combat shield regen so allies aren't overly fragile
        if (runtime.clock - (ally.lastHurtAt ?? -99) > 5 && ally.shield < ally.maxShield) {
          ally.shield = Math.min(ally.maxShield, ally.shield + 5 * dt);
        }

        const distToPlayer = Math.hypot(player.x - ally.pos.x, player.z - ally.pos.z);
        const allyZoneDist = Math.hypot(ally.pos.x - store.zoneX, ally.pos.z - store.zoneZ);
        const allyMustRotate = allyZoneDist > store.zoneRadius * 0.72;

        // Allies take real storm and lava damage instead of being immune
        if (allyZoneDist > store.zoneRadius) {
          const stormDps = (STORM_DPS[store.stormStage] ?? 12) * tune.stormMul;
          if (hurtAlly(ally, stormDps * dt, "the Storm")) continue;
        }
        if (currentMap === "mega" && isInMegaLava(ally.pos.x, ally.pos.y, ally.pos.z)) {
          if (hurtAlly(ally, 22 * dt, "Molten Lava")) continue;
        }
        if (currentMap === "sky" && ally.pos.y < 3.5 && !ally.vehicle) {
          const rescue = findFree(0, 0, 1.5, SKY_DECK_Y + 4);
          ally.pos.set(rescue.x, SKY_DECK_Y + 0.5, rescue.z);
        }
        if (isHeistAllies && scAllies.active && !ally.vehicle && !scAllies.vaultOpened && playerOnDeck && ally.pos.y < heistDeckY - 6) {
          teleportAllyNear(ally, player.x, player.y, player.z, ally.id, runtime.allies.length);
        }

        // Send low-health TP request alert ([Y] Accept / [X] Decline)
        if (ally.health <= 105 && ally.shield <= 25 && (ally.tpRequestCd ?? 0) <= 0 && !useGameStore.getState().tpRequest) {
          ally.tpRequestCd = 20;
          sound.bossAlert();
          useGameStore.setState({
            tpRequest: {
              allyId: ally.id,
              allyName: ally.name,
              health: Math.round(ally.health),
              maxHealth: ally.maxHealth,
              expiresAt: Date.now() + 12000,
            },
          });
        }

        // Smart threat prioritization: focus enemies threatening player, Gold Bosses, then closest visible foe
        EYE.set(ally.pos.x, ally.pos.y + 1.5, ally.pos.z);
        let targetBot = ally.targetBotId >= 0 ? runtime.bots[ally.targetBotId] : undefined;
        if (targetBot && (!targetBot.alive || !targetBot.landed)) targetBot = undefined;
        if (!targetBot && ally.scan <= 0) {
          ally.scan = isHeistAllies ? 0.14 : 0.2;
          ally.targetBotId = -1;
          const scanR = ally.vehicle ? 175 : isHeistAllies ? 135 : 105;
          let bestScore = Infinity;
          let bestId = -1;
          for (const b of runtime.bots) {
            if (!b.alive || !b.landed) continue;
            const dx = b.pos.x - ally.pos.x;
            const dz = b.pos.z - ally.pos.z;
            const dy = b.pos.y - ally.pos.y;
            if (Math.abs(dx) > scanR || Math.abs(dz) > scanR || Math.abs(dy) > 48) continue;
            const d = Math.hypot(dx, dz);
            if (d > scanR) continue;
            const dPlayer = Math.hypot(b.pos.x - player.x, b.pos.z - player.z);
            const score = d - (dPlayer < 38 ? 55 : 0) - (b.isBoss ? 22 : 0) - (b.aware ? 12 : 0);
            if (score < bestScore) {
              bestScore = score;
              bestId = b.id;
            }
          }
          if (bestId >= 0) {
            const b = runtime.bots[bestId]!;
            const d = Math.hypot(b.pos.x - ally.pos.x, b.pos.z - ally.pos.z);
            TARGET.set(b.pos.x, b.pos.y + 1.4, b.pos.z);
            RAY.copy(TARGET).sub(EYE).normalize();
            if (ally.vehicle || !rayBlocked(EYE, RAY, Math.max(0, d - 0.6))) {
              ally.targetBotId = bestId;
              targetBot = b;
            }
          }
        }

        let targetDist = Infinity;
        if (targetBot) {
          targetDist = Math.hypot(targetBot.pos.x - ally.pos.x, targetBot.pos.z - ally.pos.z);
          TARGET.set(targetBot.pos.x, targetBot.pos.y + 1.4, targetBot.pos.z);
          RAY.copy(TARGET).sub(EYE).normalize();
          if (targetDist > (ally.vehicle ? 200 : isHeistAllies ? 135 : 108) || (!ally.vehicle && rayBlocked(EYE, RAY, Math.max(0, targetDist - 0.6)))) {
            targetBot = undefined;
            ally.targetBotId = -1;
          }
        }

        // In Heist, smart allies also lock onto alive AA turrets & the unshielded Omega Vault
        let heistTurret: { id: number; wx: number; wz: number; dist: number; pDist: number } | null = null;
        let heistVaultDist = Infinity;
        let heistVaultReady = false;
        if (isHeistAllies && scAllies.active) {
          let bestTurScore = Infinity;
          for (const tur of scAllies.aaTurrets) {
            if (tur.destroyed) continue;
            const wx = scAllies.x + tur.lx * allyCosY + tur.lz * allySinY;
            const wz = scAllies.z - tur.lx * allySinY + tur.lz * allyCosY;
            const d = Math.hypot(wx - ally.pos.x, wz - ally.pos.z);
            const pD = Math.hypot(wx - player.x, wz - player.z);
            if (d > 145) continue;
            TARGET.set(wx, heistDeckY + 3.6, wz);
            RAY.copy(TARGET).sub(EYE).normalize();
            if (!rayBlocked(EYE, RAY, Math.max(0, d - 3.2))) {
              const scScore = d + pD * 0.45;
              if (scScore < bestTurScore) {
                bestTurScore = scScore;
                heistTurret = { id: tur.id, wx, wz, dist: d, pDist: pD };
              }
            }
          }
          if (!scAllies.vaultOpened && !scAllies.vaultShielded) {
            const vd = Math.hypot(heistVaultX - ally.pos.x, heistVaultZ - ally.pos.z);
            if (vd < 135) {
              TARGET.set(heistVaultX, heistDeckY + 2.8, heistVaultZ);
              RAY.copy(TARGET).sub(EYE).normalize();
              if (!rayBlocked(EYE, RAY, Math.max(0, vd - 4.0))) {
                heistVaultDist = vd;
                heistVaultReady = true;
              }
            }
          }
        }

        if ((ally.health < 70 || (!targetBot && ally.health < 110)) && ally.medkits > 0 && ally.healCooldown <= 0) {
          ally.health = Math.min(ally.maxHealth, ally.health + 115);
          ally.medkits--;
          ally.healCooldown = 8;
        }

        // Squadmates pilot/drive vehicles aggressively when inside one
        const myTag = allyDriverTag(ally.id);
        if (ally.vehicle) {
          ally.vehicleTime -= dt;
          const destX = allyMustRotate
            ? store.zoneX
            : targetBot
              ? targetBot.pos.x
              : store.zoneX + Math.cos((ally.id / Math.max(1, runtime.allies.length)) * Math.PI * 2) * Math.min(120, store.zoneRadius * 0.4);
          const destZ = allyMustRotate
            ? store.zoneZ
            : targetBot
              ? targetBot.pos.z
              : store.zoneZ + Math.sin((ally.id / Math.max(1, runtime.allies.length)) * Math.PI * 2) * Math.min(120, store.zoneRadius * 0.4);

          if (ally.vehicle.kind === "car") {
            const v = runtime.vehicles[ally.vehicle.id];
            if (!v || v.destroyed || v.botDriver !== myTag || runtime.driving === v.id) {
              ally.vehicle = null;
            } else {
              const targetYaw = Math.atan2(-(destX - v.x), -(destZ - v.z));
              v.yaw = turnToward(v.yaw, targetYaw, 2.2, dt);
              v.speed += (36 - v.speed) * (1 - Math.exp(-3.2 * dt));
              const nx = clampMap(v.x - Math.sin(v.yaw) * v.speed * dt);
              const nz = clampMap(v.z - Math.cos(v.yaw) * v.speed * dt);
              const ng = groundAt(nx, nz, v.y + 1.5, 1.5);
              if (!(currentMap === "naval" && ng < 0.7) && !(currentMap === "sky" && ng < 6) && !(currentMap === "mega" && isInMegaLava(nx, ng, nz)) && !collides(nx, nz, 1.5, v.y)) {
                v.x = nx; v.z = nz; v.y = ng;
              } else {
                v.yaw += (ally.id % 2 === 0 ? 1 : -1) * 1.25;
                v.speed *= 0.45;
              }
              if (targetBot && targetDist < 5.5 && v.speed > 12 && hurtBot(targetBot, 85)) {
                ally.kills++;
                store.pushFeed(`✚ ${ally.name} ran over ${targetBot.name}!`);
                useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
                ally.targetBotId = -1;
              }
              ally.pos.set(v.x, v.y, v.z);
              ally.yaw = v.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) {
                v.botDriver = null; v.speed = 0; ally.vehicle = null;
              }
            }
          } else if (ally.vehicle.kind === "mech") {
            const bm = runtime.mechs[ally.vehicle.id];
            if (!bm || bm.destroyed || bm.pilotBotId !== myTag || runtime.mech === bm.id) {
              ally.vehicle = null;
            } else {
              bm.fireCd = Math.max(0, bm.fireCd - dt);
              bm.rocketCd = Math.max(0, bm.rocketCd - dt);
              const targetYaw = Math.atan2(-(destX - bm.x), -(destZ - bm.z));
              bm.yaw = turnToward(bm.yaw, targetYaw, 2.4, dt);
              bm.speed += (26 - bm.speed) * (1 - Math.exp(-3.2 * dt));
              const nx = clampMap(bm.x - Math.sin(bm.yaw) * bm.speed * dt);
              const nz = clampMap(bm.z - Math.cos(bm.yaw) * bm.speed * dt);
              const ng = groundAt(nx, nz, bm.y + 4);
              if (!collides(nx, nz, 1.5, bm.y + 1) && !(currentMap === "sky" && ng < 6)) {
                bm.x = nx; bm.z = nz; bm.y = ng;
              } else {
                bm.yaw += (ally.id % 2 === 0 ? 1 : -1) * 0.9;
                bm.speed *= 0.4;
              }
              if (targetBot && targetDist < 145 && bm.fireCd <= 0) {
                bm.fireCd = 0.16;
                EYE.set(bm.x, bm.y + 2.6, bm.z);
                TARGET.set(targetBot.pos.x, targetBot.pos.y + 1.1, targetBot.pos.z);
                addTracer(EYE, TARGET, false, "ally");
                if (hurtBot(targetBot, 42)) {
                  ally.kills++;
                  store.pushFeed(`✚ ${ally.name} (Hulkbuster) eliminated ${targetBot.name}`);
                  useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
                  ally.targetBotId = -1;
                }
              } else if (runtime.titanMech.active && !runtime.titanMech.defeated && bm.fireCd <= 0 && Math.hypot(runtime.titanMech.x - bm.x, runtime.titanMech.z - bm.z) < 200) {
                bm.fireCd = 0.18;
                EYE.set(bm.x, bm.y + 2.6, bm.z);
                TARGET.set(runtime.titanMech.x, runtime.titanMech.y + 42, runtime.titanMech.z);
                addTracer(EYE, TARGET, false, "ally");
                hurtTitanMech(48, true);
              }
              ally.pos.set(bm.x, bm.y, bm.z);
              ally.yaw = bm.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) { bm.pilotBotId = null; bm.speed = 0; ally.vehicle = null; }
            }
          } else if (ally.vehicle.kind === "tank") {
            const tk = runtime.tanks[ally.vehicle.id];
            if (!tk || tk.destroyed || tk.driverBotId !== myTag || runtime.tank === tk.id) {
              ally.vehicle = null;
            } else {
              tk.fireCd = Math.max(0, tk.fireCd - dt);
              const targetYaw = Math.atan2(-(destX - tk.x), -(destZ - tk.z));
              tk.yaw = turnToward(tk.yaw, targetYaw, 1.35, dt);
              tk.turretYaw = turnToward(tk.turretYaw, targetYaw, 2.6, dt);
              tk.speed += (20 - tk.speed) * (1 - Math.exp(-2.5 * dt));
              const nx = clampMap(tk.x - Math.sin(tk.yaw) * tk.speed * dt);
              const nz = clampMap(tk.z - Math.cos(tk.yaw) * tk.speed * dt);
              const ng = groundAt(nx, nz, tk.y + 1.5, 2.2);
              if (!(currentMap === "naval" && ng < 0.7) && !(currentMap === "sky" && ng < 6) && !collides(nx, nz, 2.2, tk.y)) {
                tk.x = nx; tk.z = nz; tk.y = ng;
              } else {
                tk.yaw += (ally.id % 2 === 0 ? 1 : -1) * 0.9;
                tk.speed *= 0.4;
              }
              if (targetBot && targetDist < 170 && tk.fireCd <= 0) {
                tk.fireCd = 2.6;
                sound.tankFire(distToPlayer);
                const sx = tk.x - Math.sin(tk.turretYaw) * 4.5;
                const sz = tk.z - Math.cos(tk.turretYaw) * 4.5;
                const dy = (targetBot.pos.y + 1) - (tk.y + 2);
                const len = Math.max(1, Math.hypot(targetBot.pos.x - sx, dy, targetBot.pos.z - sz));
                runtime.shells.push({
                  id: Date.now() + Math.random(),
                  x: sx, y: tk.y + 2, z: sz,
                  vx: ((targetBot.pos.x - sx) / len) * 145,
                  vy: (dy / len) * 145,
                  vz: ((targetBot.pos.z - sz) / len) * 145,
                  life: 2.5,
                  shooterBotId: myTag,
                });
              }
              ally.pos.set(tk.x, tk.y, tk.z);
              ally.yaw = tk.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) { tk.driverBotId = null; tk.speed = 0; ally.vehicle = null; }
            }
          } else if (ally.vehicle.kind === "hydrofoil") {
            const hf = navalFleet.hydrofoils[ally.vehicle.id];
            if (!hf || hf.destroyed || hf.pilotBotId !== myTag || runtime.hydrofoil === hf.id) {
              ally.vehicle = null;
            } else {
              const targetYaw = Math.atan2(-(destX - hf.x), -(destZ - hf.z));
              hf.yaw = turnToward(hf.yaw, targetYaw, 2.0, dt);
              hf.speed = Math.min(80, Math.max(24, hf.speed + 26 * dt));
              hf.x = clampMap(hf.x - Math.sin(hf.yaw) * hf.speed * dt);
              hf.z = clampMap(hf.z - Math.cos(hf.yaw) * hf.speed * dt);
              hf.y = Math.max(groundAt(hf.x, hf.z, 60) + 0.85, hf.y);
              if (targetBot && targetDist < 185 && ally.fireCd <= 0) {
                ally.fireCd = 2.0;
                sound.missileLaunch();
                navalFleet.missiles.push(makeHydrofoilShot(hf, Date.now() + Math.random(), myTag));
              }
              ally.pos.set(hf.x, hf.y, hf.z);
              ally.yaw = hf.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) { hf.pilotBotId = null; hf.speed = 0; ally.vehicle = null; }
            }
          } else if (ally.vehicle.kind === "aircraft") {
            const ac = runtime.aircraft[ally.vehicle.id];
            if (!ac || ac.destroyed || ac.pilotBotId !== myTag || runtime.piloting === ac.id) {
              ally.vehicle = null;
            } else {
              const jet = ac.kind === "jet";
              ac.gunCd = Math.max(0, ac.gunCd - dt);
              const targetYaw = Math.atan2(-(destX - ac.x), -(destZ - ac.z));
              ac.yaw = turnToward(ac.yaw, targetYaw, jet ? 1.5 : 2.1, dt);
              ac.speed = jet ? updateJetSpeed(ac.speed, 1, false, dt) : 42;
              ac.x = clampMap(ac.x - Math.sin(ac.yaw) * ac.speed * dt);
              ac.z = clampMap(ac.z - Math.cos(ac.yaw) * ac.speed * dt);
              const desiredAlt = groundAt(ac.x, ac.z, 140) + (jet ? 44 : 30);
              ac.y += (desiredAlt - ac.y) * (1 - Math.exp(-3 * dt));
              if (targetBot && targetDist < 165 && ac.gunCd <= 0) {
                ac.gunCd = 0.25;
                EYE.set(ac.x, ac.y, ac.z);
                TARGET.set(targetBot.pos.x, targetBot.pos.y + 1.2, targetBot.pos.z);
                addTracer(EYE, TARGET, false, "ally");
                if (hurtBot(targetBot, 28)) {
                  ally.kills++;
                  store.pushFeed(`✚ ${ally.name} (${jet ? "Jet" : "Heli"}) eliminated ${targetBot.name}`);
                  useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
                  ally.targetBotId = -1;
                }
              }
              ally.pos.set(ac.x, ac.y, ac.z);
              ally.yaw = ac.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) {
                ac.pilotBotId = null; ac.speed = 0; ally.vehicle = null;
                ally.pos.y = groundAt(ally.pos.x, ally.pos.z, 80);
              }
            }
          } else if (ally.vehicle.kind === "ironman") {
            const im = runtime.ironMen[ally.vehicle.id];
            if (!im || im.mounted || im.pilotBotId !== myTag) {
              ally.vehicle = null;
            } else {
              im.headMissileCd = Math.max(0, im.headMissileCd - dt);
              const targetYaw = Math.atan2(-(destX - im.x), -(destZ - im.z));
              im.yaw = turnToward(im.yaw, targetYaw, 2.8, dt);
              im.speed = IRON_MAN_NORMAL_SPEED;
              im.x = clampMap(im.x - Math.sin(im.yaw) * im.speed * dt);
              im.z = clampMap(im.z - Math.cos(im.yaw) * im.speed * dt);
              im.y += ((groundAt(im.x, im.z, 120) + 18) - im.y) * (1 - Math.exp(-4 * dt));
              if (targetBot && targetDist < 185 && im.headMissileCd <= 0) {
                im.headMissileCd = 1.6;
                sound.missileLaunch();
                const vx = targetBot.pos.x - im.x;
                const vy = targetBot.pos.y + 1.2 - (im.y + 1.8);
                const vz = targetBot.pos.z - im.z;
                const len = Math.max(1, Math.hypot(vx, vy, vz));
                navalFleet.missiles.push({
                  id: Date.now() + Math.random(),
                  x: im.x + (vx / len) * 2.2, y: im.y + 1.8, z: im.z + (vz / len) * 2.2,
                  vx: (vx / len) * 460, vy: (vy / len) * 460, vz: (vz / len) * 460,
                  yaw: im.yaw, life: 2.4, shooterBotId: myTag,
                });
              }
              ally.pos.set(im.x, im.y, im.z);
              ally.yaw = im.yaw;
              if (!onlyVehicles && ally.vehicleTime <= 0) {
                im.pilotBotId = null; im.speed = 0; ally.vehicle = null;
                ally.pos.y = groundAt(ally.pos.x, ally.pos.z, 80);
              }
            }
          }
          const prevHud = store.allyStatus[ally.id];
          if (!prevHud || Math.round(prevHud.health) !== Math.round(ally.health) || prevHud.alive !== ally.alive || prevHud.revivesLeft !== ally.revivesLeft) {
            statusChanged = true;
          }
          continue;
        }

        // Squad uses vehicles MUCH MORE OFTEN than regular bots (wider search + 95% preference), except on Sky-Dreadnought Heist where allies stay tight on deck
        if (!isHeistAllies && store.vehiclesEnabled && ally.repath <= 0) {
          let boarded = false;
          for (const im of runtime.ironMen) {
            if (im.soloOnly || im.locked || im.mounted || im.pilotBotId !== null) continue;
            if (Math.hypot(im.x - ally.pos.x, im.z - ally.pos.z) <= BOT_IRONMAN_BOARD_RANGE * 1.8) {
              im.pilotBotId = myTag; ally.vehicle = { kind: "ironman", id: im.id }; ally.vehicleTime = 48; boarded = true; break;
            }
          }
          if (!boarded) {
            for (const bm of runtime.mechs) {
              if (bm.destroyed || bm.pilotBotId !== null || runtime.mech === bm.id) continue;
              if (Math.hypot(bm.x - ally.pos.x, bm.z - ally.pos.z) <= BOT_TANK_BOARD_RANGE * 2) {
                bm.pilotBotId = myTag; ally.vehicle = { kind: "mech", id: bm.id }; ally.vehicleTime = 45; boarded = true; break;
              }
            }
          }
          if (!boarded) {
            for (const tk of runtime.tanks) {
              if (tk.destroyed || tk.driverBotId !== null) continue;
              if (Math.hypot(tk.x - ally.pos.x, tk.z - ally.pos.z) <= BOT_TANK_BOARD_RANGE * 1.8) {
                tk.driverBotId = myTag; ally.vehicle = { kind: "tank", id: tk.id }; ally.vehicleTime = 38; boarded = true; break;
              }
            }
          }
          if (!boarded) {
            for (const ac of runtime.aircraft) {
              if (ac.destroyed || ac.pilotBotId !== null || Math.abs(ac.y - ally.pos.y) > 8) continue;
              if (Math.hypot(ac.x - ally.pos.x, ac.z - ally.pos.z) <= BOT_AIRCRAFT_BOARD_RANGE * 1.8) {
                ac.pilotBotId = myTag; ally.vehicle = { kind: "aircraft", id: ac.id }; ally.vehicleTime = 36; boarded = true; break;
              }
            }
          }
          if (!boarded) {
            for (const hf of navalFleet.hydrofoils) {
              if (hf.destroyed || hf.pilotBotId !== null) continue;
              if (Math.hypot(hf.x - ally.pos.x, hf.z - ally.pos.z) <= BOT_HYDROFOIL_BOARD_RANGE * 1.8) {
                hf.pilotBotId = myTag; ally.vehicle = { kind: "hydrofoil", id: hf.id }; ally.vehicleTime = 36; boarded = true; break;
              }
            }
          }
          if (!boarded) {
            for (const v of runtime.vehicles) {
              if (v.destroyed || v.botDriver !== null) continue;
              if (Math.hypot(v.x - ally.pos.x, v.z - ally.pos.z) <= BOT_CAR_BOARD_RANGE * 1.8) {
                v.botDriver = myTag; ally.vehicle = { kind: "car", id: v.id }; ally.vehicleTime = 34; boarded = true; break;
              }
            }
          }
        }

        if (ally.repath <= 0) {
          ally.repath = isHeistAllies ? 0.3 : 0.45;
          // Early storm rotation, guardian instinct when player is low HP, otherwise tactical flanking & vehicle hunt
          const spreadAng = (ally.id / Math.max(1, runtime.allies.length)) * Math.PI * 2 + 0.55;
          const baseAnchor = tribeOrder === "hold" && runtime.holdAnchor ? runtime.holdAnchor : player;
          const anchorX = Math.hypot(baseAnchor.x - store.zoneX, baseAnchor.z - store.zoneZ) <= store.zoneRadius ? baseAnchor.x : store.zoneX;
          const anchorZ = Math.hypot(baseAnchor.x - store.zoneX, baseAnchor.z - store.zoneZ) <= store.zoneRadius ? baseAnchor.z : store.zoneZ;
          const spreadR = isHeistAllies
            ? 5.5 + (ally.id % 5) * 2.5
            : tribeOrder === "hold"
              ? 12 + (ally.id % 3) * 6
              : tribeOrder === "follow"
                ? 14 + (ally.id % 3) * 7
                : 26 + (ally.id % 3) * 14;
          const formX = clampMap(anchorX + Math.cos(spreadAng) * spreadR);
          const formZ = clampMap(anchorZ + Math.sin(spreadAng) * spreadR);

          let vehX = NaN;
          let vehZ = NaN;
          if (!isHeistAllies && !allyMustRotate && store.vehiclesEnabled && ally.health >= 85 && Math.random() < (tribeOrder === "vehicles" ? 1 : 0.95)) {
            let bestVehD = tribeOrder === "vehicles" ? 720 : currentMap === "mega" ? 540 : 360;
            for (const im of runtime.ironMen) {
              if (im.soloOnly || im.locked || im.mounted || im.pilotBotId !== null) continue;
              const d = Math.hypot(im.x - ally.pos.x, im.z - ally.pos.z);
              if (d < bestVehD) { bestVehD = d; vehX = im.x; vehZ = im.z; }
            }
            for (const tk of runtime.tanks) {
              if (tk.destroyed || tk.driverBotId !== null) continue;
              const d = Math.hypot(tk.x - ally.pos.x, tk.z - ally.pos.z);
              if (d < bestVehD) { bestVehD = d; vehX = tk.x; vehZ = tk.z; }
            }
            for (const ac of runtime.aircraft) {
              if (ac.destroyed || ac.pilotBotId !== null || Math.abs(ac.y - ally.pos.y) > 8) continue;
              const d = Math.hypot(ac.x - ally.pos.x, ac.z - ally.pos.z);
              if (d < bestVehD) { bestVehD = d; vehX = ac.x; vehZ = ac.z; }
            }
            for (const hf of navalFleet.hydrofoils) {
              if (hf.destroyed || hf.pilotBotId !== null) continue;
              const d = Math.hypot(hf.x - ally.pos.x, hf.z - ally.pos.z);
              if (d < bestVehD) { bestVehD = d; vehX = hf.x; vehZ = hf.z; }
            }
            for (const v of runtime.vehicles) {
              if (v.destroyed || v.botDriver !== null) continue;
              const d = Math.hypot(v.x - ally.pos.x, v.z - ally.pos.z);
              if (d < bestVehD) { bestVehD = d; vehX = v.x; vehZ = v.z; }
            }
          }

          if (isHeistAllies && playerOnDeck && distToPlayer > 28) {
            // In Heist Squad mode, all 15 Strike Allies swarm right beside you!
            ally.dest.set(formX, 0, formZ);
          } else if (allyMustRotate) {
            ally.dest.set(clampMap(store.zoneX + Math.cos(spreadAng) * Math.min(80, store.zoneRadius * 0.4)), 0, clampMap(store.zoneZ + Math.sin(spreadAng) * Math.min(80, store.zoneRadius * 0.4)));
          } else if (store.health < 55 && ally.revivesLeft > 0 && distToPlayer > 28) {
            // Guardian instinct: rush close enough to revive an injured player
            ally.dest.set(clampMap(player.x + Math.cos(spreadAng) * 8), 0, clampMap(player.z + Math.sin(spreadAng) * 8));
          } else if (!Number.isNaN(vehX)) {
            ally.dest.set(vehX, 0, vehZ);
          } else if (targetBot && ally.health < 90) {
            const awayAng = Math.atan2(ally.pos.z - targetBot.pos.z, ally.pos.x - targetBot.pos.x);
            ally.dest.set(clampMap(ally.pos.x + Math.cos(awayAng) * 22), 0, clampMap(ally.pos.z + Math.sin(awayAng) * 22));
          } else if (targetBot) {
            // Smart tactical circle-strafe & range control around active threat
            const strafeSign = (ally.id + Math.floor(runtime.clock * 0.4)) % 2 === 0 ? 1 : -1;
            const idealR = targetDist < 12 ? 18 : 16;
            const ang = Math.atan2(ally.pos.z - targetBot.pos.z, ally.pos.x - targetBot.pos.x) + strafeSign * 0.65;
            ally.dest.set(clampMap(targetBot.pos.x + Math.cos(ang) * idealR), 0, clampMap(targetBot.pos.z + Math.sin(ang) * idealR));
          } else if (isHeistAllies && heistTurret && heistTurret.pDist < 72 && heistTurret.dist > 26) {
            const ang = Math.atan2(player.z - heistTurret.wz, player.x - heistTurret.wx) + ((ally.id % 5) - 2) * 0.28;
            ally.dest.set(clampMap(heistTurret.wx + Math.cos(ang) * 20), 0, clampMap(heistTurret.wz + Math.sin(ang) * 20));
          } else if (isHeistAllies && heistVaultReady && Math.hypot(heistVaultX - player.x, heistVaultZ - player.z) < 75 && heistVaultDist > 22) {
            const ang = Math.atan2(player.z - heistVaultZ, player.x - heistVaultX) + ((ally.id % 7) - 3) * 0.24;
            ally.dest.set(clampMap(heistVaultX + Math.cos(ang) * 16), 0, clampMap(heistVaultZ + Math.sin(ang) * 16));
          } else if (tribeOrder === "rush" && teamMode && runtime.captureZones.length > 0) {
            let rushZone = runtime.captureZones.find((cz) => cz.owner !== playerTeam) ?? runtime.captureZones[0]!;
            ally.dest.set(clampMap(rushZone.x + Math.cos(spreadAng) * 10), 0, clampMap(rushZone.z + Math.sin(spreadAng) * 10));
          } else if (currentMap === "backrooms" && distToPlayer > 24) {
            const wp = getBackroomsFlowTarget(ally.pos.x, ally.pos.y, ally.pos.z, player.x, player.z, false);
            ally.dest.set(wp.x, 0, wp.z);
          } else {
            ally.dest.set(formX, 0, formZ);
          }
          if (isHeistAllies && scAllies.active && (!scAllies.vaultOpened || playerOnDeck)) {
            const halfW = scAllies.deckW * 0.5 - 3.5;
            const halfL = scAllies.deckL * 0.5 - 3.5;
            const relX = ally.dest.x - scAllies.x;
            const relZ = ally.dest.z - scAllies.z;
            const ldx = THREE.MathUtils.clamp(relX * allyCosY - relZ * allySinY, -halfW, halfW);
            const ldz = THREE.MathUtils.clamp(relX * allySinY + relZ * allyCosY, -halfL, halfL);
            ally.dest.x = scAllies.x + ldx * allyCosY + ldz * allySinY;
            ally.dest.z = scAllies.z - ldx * allySinY + ldz * allyCosY;
          }
        }

        const heistCloseEnemy = isHeistAllies && targetBot && targetDist < 30 ? targetBot : undefined;
        const heistShootTurret = isHeistAllies && !heistCloseEnemy && heistTurret && (heistTurret.dist < 120 || !targetBot) ? heistTurret : null;
        const heistShootVault = isHeistAllies && !heistCloseEnemy && !heistShootTurret && heistVaultReady && (heistVaultDist < 120 || !targetBot) ? true : false;
        const hasHeistFireTarget = !!(targetBot || heistShootTurret || heistShootVault);

        DIR.set(ally.dest.x - ally.pos.x, 0, ally.dest.z - ally.pos.z);
        const moveDist = DIR.length();
        ally.moving = moveDist > 1.2 || hasHeistFireTarget;
        const faceX = heistCloseEnemy
          ? heistCloseEnemy.pos.x - ally.pos.x
          : heistShootTurret
            ? heistShootTurret.wx - ally.pos.x
            : heistShootVault
              ? heistVaultX - ally.pos.x
              : targetBot
                ? targetBot.pos.x - ally.pos.x
                : ally.dest.x - ally.pos.x;
        const faceZ = heistCloseEnemy
          ? heistCloseEnemy.pos.z - ally.pos.z
          : heistShootTurret
            ? heistShootTurret.wz - ally.pos.z
            : heistShootVault
              ? heistVaultZ - ally.pos.z
              : targetBot
                ? targetBot.pos.z - ally.pos.z
                : ally.dest.z - ally.pos.z;
        if (Math.hypot(faceX, faceZ) > 0.2) {
          ally.yaw = turnToward(ally.yaw, Math.atan2(faceX, faceZ), 12, dt);
        }

        if (ally.moving && moveDist > 0.4) {
          DIR.normalize();
          const sp = isHeistAllies
            ? (distToPlayer > 28 ? 14.5 : distToPlayer > 14 ? 10.6 : 8.2)
            : (allyMustRotate || distToPlayer > 36 ? 12.2 : distToPlayer > 16 ? 8.6 : 6.4);
          const bx = ally.pos.x;
          const bz = ally.pos.z;
          const tryX = ally.pos.x + DIR.x * sp * dt;
          const tryZ = ally.pos.z + DIR.z * sp * dt;
          if (!(currentMap === "mega" && isInMegaLava(tryX, ally.pos.y, tryZ))) {
            moveWithCollision(ally.pos, DIR.x * sp * dt, DIR.z * sp * dt, 0.5, ally.pos.y);
          }
          if (Math.hypot(ally.pos.x - bx, ally.pos.z - bz) < sp * dt * 0.2) {
            const side = ((ally.id + Math.floor(runtime.clock * 0.5)) % 2 === 0) ? 1 : -1;
            moveWithCollision(ally.pos, -DIR.z * side * sp * dt, DIR.x * side * sp * dt, 0.5, ally.pos.y);
            if (Math.hypot(ally.pos.x - bx, ally.pos.z - bz) < sp * dt * 0.15) {
              moveWithCollision(ally.pos, -DIR.x * sp * dt * 0.7, -DIR.z * sp * dt * 0.7, 0.5, ally.pos.y);
            }
          }
          if (isHeistAllies && scAllies.active && (!scAllies.vaultOpened || playerOnDeck)) {
            const halfW = scAllies.deckW * 0.5 - 2.6;
            const halfL = scAllies.deckL * 0.5 - 2.6;
            const relX = ally.pos.x - scAllies.x;
            const relZ = ally.pos.z - scAllies.z;
            const lx = THREE.MathUtils.clamp(relX * allyCosY - relZ * allySinY, -halfW, halfW);
            const lz = THREE.MathUtils.clamp(relX * allySinY + relZ * allyCosY, -halfL, halfL);
            ally.pos.x = scAllies.x + lx * allyCosY + lz * allySinY;
            ally.pos.z = scAllies.z - lx * allySinY + lz * allyCosY;
          }
          const nextFloor = groundOrDeckAt(ally.pos.x, ally.pos.z, ally.pos.y + 1.8);
          if (nextFloor >= ally.pos.y - 1.5) ally.pos.y = nextFloor;
          else ally.pos.y = Math.max(nextFloor, ally.pos.y - 18 * dt);
        }

        if (heistShootTurret && ally.fireCd <= 0) {
          ally.fireCd = ally.burst > 0 ? 0.1 : 0.36 + Math.random() * 0.2;
          ally.burst = ally.burst > 0 ? ally.burst - 1 : 4;
          TARGET.set(
            heistShootTurret.wx + (Math.random() - 0.5) * 0.5,
            heistDeckY + 3.6 + (Math.random() - 0.5) * 0.4,
            heistShootTurret.wz + (Math.random() - 0.5) * 0.5,
          );
          addTracer(EYE, TARGET, false, "ally");
          sound.distantShot(distToPlayer);
          damageCarrierTurret(heistShootTurret.id, 18, false);
        } else if (heistShootVault && ally.fireCd <= 0) {
          ally.fireCd = ally.burst > 0 ? 0.09 : 0.34 + Math.random() * 0.18;
          ally.burst = ally.burst > 0 ? ally.burst - 1 : 5;
          TARGET.set(
            heistVaultX + (Math.random() - 0.5) * 1.4,
            heistDeckY + 2.8 + (Math.random() - 0.5) * 0.8,
            heistVaultZ + (Math.random() - 0.5) * 1.4,
          );
          addTracer(EYE, TARGET, false, "ally");
          sound.distantShot(distToPlayer);
          damageSkyCarrierVault(24, false);
        } else if (targetBot && ally.fireCd <= 0) {
          ally.fireCd = ally.burst > 0 ? (isHeistAllies ? 0.09 : 0.11) : (isHeistAllies ? 0.36 : 0.55) + Math.random() * 0.24;
          if (ally.burst > 0) ally.burst--;
          else ally.burst = isHeistAllies ? 5 : 4;
          TARGET.set(
            targetBot.pos.x + (Math.random() - 0.5) * (isHeistAllies ? 0.45 : 0.65),
            targetBot.pos.y + 1.25 + (Math.random() - 0.5) * 0.35,
            targetBot.pos.z + (Math.random() - 0.5) * (isHeistAllies ? 0.45 : 0.65),
          );
          addTracer(EYE, TARGET, false, "ally");
          sound.distantShot(distToPlayer);
          const dmg = isHeistAllies ? (targetDist < 32 ? 42 : 30) : (targetDist < 26 ? 36 : 24);
          store.recordDamageDealt(dmg);
          if (hurtBot(targetBot, dmg)) {
            ally.kills++;
            store.pushFeed(`✚ Squadmate ${ally.name} eliminated ${targetBot.name}`);
            useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
            ally.targetBotId = -1;
          }
        } else if (
          runtime.titanMech.active &&
          !runtime.titanMech.defeated &&
          ally.fireCd <= 0 &&
          Math.hypot(runtime.titanMech.x - ally.pos.x, runtime.titanMech.z - ally.pos.z) < 240
        ) {
          const tm = runtime.titanMech;
          ally.fireCd = ally.burst > 0 ? 0.14 : 0.65;
          ally.burst = ally.burst > 0 ? ally.burst - 1 : 3;
          ally.yaw = turnToward(ally.yaw, Math.atan2(tm.x - ally.pos.x, tm.z - ally.pos.z), 12, dt);
          TARGET.set(tm.x + (Math.random() - 0.5) * 5, tm.y + 42 + (Math.random() - 0.5) * 12, tm.z + (Math.random() - 0.5) * 5);
          addTracer(EYE, TARGET, false, "ally");
          sound.distantShot(distToPlayer);
          hurtTitanMech(26, true);
        }

        const prevHud = store.allyStatus[ally.id];
        if (!prevHud || Math.round(prevHud.health) !== Math.round(ally.health) || prevHud.alive !== ally.alive || prevHud.revivesLeft !== ally.revivesLeft) {
          statusChanged = true;
        }
      }
      if (statusChanged) {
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
      }
    }

    const alive = aliveBots + (store.phase === "playing" ? 1 : 0);
    if (alive !== store.alive) useGameStore.setState({ alive });
    if (teamMode) {
      const tc = store.teamCounts;
      if (tc.red !== teamAlive.red || tc.blue !== teamAlive.blue || tc.green !== teamAlive.green || tc.yellow !== teamAlive.yellow) {
        useGameStore.setState({ teamCounts: teamAlive });
      }
    }
    // ---- Tick Shield Domes ---------------------------------------
    if (runtime.shieldDomes.length > 0) {
      let domesChanged = false;
      for (let di = runtime.shieldDomes.length - 1; di >= 0; di--) {
        const dm = runtime.shieldDomes[di]!;
        dm.life -= dt;
        if (dm.life <= 0 || dm.hp <= 0) {
          runtime.shieldDomes.splice(di, 1);
          domesChanged = true;
        }
      }
      if (domesChanged) {
        runtime.deployVersion++;
        syncDeployablesHud();
      }
    }
    // ---- Auto Defense Laser Turrets AI ---------------------------
    if (runtime.turrets.length > 0) {
      let expiredTurrets = false;
      for (let ti = runtime.turrets.length - 1; ti >= 0; ti--) {
        const tu = runtime.turrets[ti]!;
        tu.life -= dt;
        tu.fireCd -= dt;
        if (tu.life <= 0 || tu.hp <= 0) {
          runtime.turrets.splice(ti, 1);
          expiredTurrets = true;
          continue;
        }
        if (tu.fireCd <= 0) {
          let bestB: Bot | null = null;
          let bestD = tu.upgraded ? 165 : 135;
          EYE.set(tu.x, tu.y + 1.5, tu.z);
          for (const b of runtime.bots) {
            if (!b.alive || !b.landed || !isHostileToBot(b, tu.team)) continue;
            const d = Math.hypot(b.pos.x - tu.x, b.pos.y + 1 - EYE.y, b.pos.z - tu.z);
            if (d < bestD) { bestD = d; bestB = b; }
          }
          if (bestB) {
            tu.fireCd = tu.upgraded ? 0.24 : 0.42;
            tu.yaw = turnToward(tu.yaw, Math.atan2(-(bestB.pos.x - tu.x), -(bestB.pos.z - tu.z)), 20, dt);
            TARGET.set(bestB.pos.x, bestB.pos.y + 1.1, bestB.pos.z);
            addTracer(EYE, TARGET, false, tu.upgraded ? "omega" : "rail");
            sound.distantShot(Math.hypot(tu.x - player.x, tu.z - player.z));
            if (hurtBot(bestB, tu.upgraded ? 74 : 38)) store.addKill(bestB.name, { isBoss: bestB.isBoss, isLeader: bestB.isLeader, omegaWeapon: bestB.omegaWeapon, noGunGameUpgrade: true });
          } else if (runtime.titanMech.active && !runtime.titanMech.defeated) {
            const tm = runtime.titanMech;
            if (Math.hypot(tm.x - tu.x, tm.z - tu.z) < 180) {
              tu.fireCd = tu.upgraded ? 0.26 : 0.45;
              tu.yaw = turnToward(tu.yaw, Math.atan2(-(tm.x - tu.x), -(tm.z - tu.z)), 20, dt);
              TARGET.set(tm.x, tm.y + 42, tm.z);
              addTracer(EYE, TARGET, false, tu.upgraded ? "omega" : "rail");
              hurtTitanMech(tu.upgraded ? 105 : 45, true);
            }
          }
        }
      }
      if (expiredTurrets) {
        syncDeployablesHud();
      }
    }

    const enemyAliveCount = teamMode ? (aliveBots - teamAlive[playerTeam]) : aliveBots;
    lbAccum.current += dt;
    if (lbAccum.current >= 0.7 || (enemyAliveCount === 0 && store.phase === "playing")) {
      lbAccum.current = 0;
      const entries: TopKillerEntry[] = [
        { id: "player", name: "YOU", kills: store.kills, isPlayer: true, team: teamMode ? playerTeam : null },
      ];
      for (const a of runtime.allies) {
        if (a.kills > 0) entries.push({ id: `ally-${a.id}`, name: `${a.name} (Ally)`, kills: a.kills, team: teamMode ? playerTeam : null });
      }
      for (const b of runtime.bots) {
        if (b.kills > 0) entries.push({ id: `bot-${b.id}`, name: b.name, kills: b.kills, isBoss: b.isBoss, isLeader: b.isLeader, team: b.team });
      }
      entries.sort((a, b) => b.kills - a.kills || Number(!!b.isPlayer) - Number(!!a.isPlayer));
      useGameStore.setState({ topKillers: entries.slice(0, 5) });
    }
    // Automated Sky-Dreadnought AA laser defense turrets (destructible; Anti-Air Lockdown stays active in Heist!)
    const sc = runtime.skyCarrier;
    if (sc.active && store.phase === "playing") {
      carrierPlayerCd.current = Math.max(0, carrierPlayerCd.current - dt);
      const isHeistAa = store.battleMode === "heist";
      const isHeistTutAa = store.battleMode === "heist_tutorial";
      const isAnyHeistAa = isHeistAa || isHeistTutAa;
      const aliveTurrets = sc.aaTurrets.filter((t) => !t.destroyed);
      if (aliveTurrets.length > 0 && (isAnyHeistAa || !sc.vaultOpened) && store.battleMode !== "tutorial" && carrierPlayerCd.current <= 0) {
        const radarExposed = isHeistAa && runtime.clock < sc.radarUntil;
        const playerCloaked = store.inIronMan && store.ironManInvisible && !radarExposed;
        const pDist = Math.hypot(player.x - sc.x, player.z - sc.z);
        const airborneTarget = runtime.piloting >= 0 || store.inIronMan || runtime.jetpackActive || player.y > sc.y + sc.deckY + 7;
        const aaRange = isHeistAa ? (airborneTarget ? 260 : 210) : isHeistTutAa ? 175 : 165;
        if (!playerCloaked && pDist < aaRange) {
          carrierPlayerCd.current = isHeistTutAa ? 12.0 : isHeistAa ? 10.0 : 1.6;
          let turX = sc.x;
          let turZ = sc.z;
          const cosY = Math.cos(sc.yaw);
          const sinY = Math.sin(sc.yaw);
          let bestTd = Infinity;
          for (const tur of aliveTurrets) {
            const wx = sc.x + tur.lx * cosY + tur.lz * sinY;
            const wz = sc.z - tur.lx * sinY + tur.lz * cosY;
            const td = Math.hypot(wx - player.x, wz - player.z);
            if (td < bestTd) {
              bestTd = td;
              turX = wx;
              turZ = wz;
            }
          }
          EYE.set(turX, sc.y + sc.deckY + 4.5, turZ);
          TARGET.set(player.x, player.y + 1.1, player.z);
          addTracer(EYE, TARGET, false, "omega");
          const aaMult = isHeistAa && airborneTarget ? 2 : 1;
          const aaVehDmg = isHeistTutAa ? 8 : 18 * aaMult;
          const aaPlayerDmg = isHeistTutAa ? 6 : 14 * aaMult;
          if (isHeistAa && airborneTarget && runtime.jetpackFuel > 0) {
            runtime.jetpackFuel = Math.max(0, runtime.jetpackFuel - 40);
          }
          if (runtime.mech >= 0) damageVehicle("mech", runtime.mech, aaVehDmg, false);
          else if (runtime.tank >= 0) damageVehicle("tank", runtime.tank, aaVehDmg, false);
          else if (runtime.driving >= 0) damageVehicle("car", runtime.driving, aaVehDmg, false);
          else if (runtime.piloting >= 0) damageVehicle("aircraft", runtime.piloting, aaVehDmg, false);
          else if (runtime.hydrofoil >= 0) damageVehicle("hydrofoil", runtime.hydrofoil, aaVehDmg, false);
          else store.damage(aaPlayerDmg);
        }
      }
      sc.fireCd -= dt;
      if (sc.fireCd <= 0 && aliveTurrets.length > 0) {
        sc.fireCd = isAnyHeistAa ? 10.0 : 0.85;
        let aaBot: Bot | null = null;
        let bestAa = 195;
        if (!(isAnyHeistAa && !sc.vaultOpened)) {
          for (const b of runtime.bots) {
            if (!b.alive || (teamMode && b.team === playerTeam)) continue;
            const d = Math.hypot(b.pos.x - sc.x, b.pos.z - sc.z);
            if (d < bestAa) { bestAa = d; aaBot = b; }
          }
        }
        if (aaBot) {
          EYE.set(sc.x, sc.y + sc.deckY + 6, sc.z);
          TARGET.set(aaBot.pos.x, aaBot.pos.y + 1.2, aaBot.pos.z);
          addTracer(EYE, TARGET, false, "omega");
          if (hurtBot(aaBot, 95)) store.pushFeed(`🛸 Sky-Dreadnought AA eliminated ${aaBot.name}`);
        } else if (runtime.titanMech.active && !runtime.titanMech.defeated && Math.hypot(runtime.titanMech.x - sc.x, runtime.titanMech.z - sc.z) < 230) {
          EYE.set(sc.x, sc.y + sc.deckY + 6, sc.z);
          TARGET.set(runtime.titanMech.x, runtime.titanMech.y + 42, runtime.titanMech.z);
          addTracer(EYE, TARGET, false, "omega");
          hurtTitanMech(120, true);
        }
      }
    }

    if (enemyAliveCount === 0 && (store.phase === "playing" || store.phase === "spectating")) {
      if (store.battleMode === "tutorial") {
        if (store.tutorialStep >= 10) {
          store.completeTutorialAction("eliminate");
        } else {
          for (let i = 0; i < runtime.bots.length; i++) {
            const tb = runtime.bots[i]!;
            const ang = (i / Math.max(1, runtime.bots.length)) * Math.PI * 2;
            const sx = clampMap(player.x + Math.cos(ang) * 48);
            const sz = clampMap(player.z + Math.sin(ang) * 48);
            const sy = groundAt(sx, sz, 45);
            tb.alive = true;
            tb.dying = 0;
            tb.health = tb.maxHealth;
            tb.shield = 0;
            tb.inBus = false;
            tb.landed = true;
            tb.pos.set(sx, sy, sz);
            tb.dest.set(sx, sy, sz);
          }
          store.pushFeed("🎓 Training Target Bots reset for remaining Tutorial steps!");
        }
      } else if (store.battleMode === "rush" && store.rushWave < store.rushMaxWaves) {
        spawnBossRushWave(store.rushWave + 1);
      } else if (store.battleMode === "gungame" && store.gunGameTier < 10) {
        respawnGunGameWave();
      } else if (store.battleMode === "heist" || store.battleMode === "heist_tutorial") {
        // Heist Victory only happens via tickHeistMode after breaching Vault & surviving extraction!
        if (store.heistStage === "breach" && !runtime.skyCarrier.vaultOpened && !store.feed.some((f) => f.text.includes("Breach the Omega Vault"))) {
          store.pushFeed(
            store.heistVaultShielded
              ? `🛸 Defenders cleared — Destroy ${Math.max(1, store.heistTurretsNeeded - store.heistTurretsDestroyed)} more AA Turrets, then Shoot or Press [F] to Breach the Omega Vault!`
              : "🛸 Defenders cleared — Hold [F] or Shoot to Breach the Omega Vault!",
          );
        }
      } else {
        sound.matchResult(true);
        store.recordCareerEnd(true);
        useGameStore.setState({ phase: "won", alive: teamMode ? teamAlive[playerTeam] + 1 : 1 });
      }
    } else if (store.phase === "spectating") {
      const anyMate = runtime.allies.some((a) => a.alive) || (teamMode && teamAlive[playerTeam] > 0);
      if (!anyMate) store.exitSpectate();
    }

    if (runtime.bots.length > 150) {
      poolCandidates.length = 0;
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      for (const b of runtime.bots) {
        if (b.isBoss || b.isLeader || b.vehicle || b.inBus || (!b.alive && b.dying >= 6)) continue;
        const dx = b.pos.x - cx;
        const dy = b.pos.y - cy;
        const dz = b.pos.z - cz;
        poolCandidates.push({ id: b.id, d2: dx * dx + dy * dy + dz * dz });
      }
      poolCandidates.sort((a, b) => a.d2 - b.d2);
      isPooledMask.fill(0);
      const count = Math.min(BOT_POOL_SIZE, poolCandidates.length);
      for (let i = 0; i < BOT_POOL_SIZE; i++) {
        const id = i < count ? poolCandidates[i]!.id : -1;
        pooledBotIds[i] = id;
        if (id >= 0 && id < MAX_PROXIES) isPooledMask[id] = 1;
      }
    }
    if (runtime.vehiclesDirty) {
      runtime.vehiclesDirty = false;
      useGameStore.setState((st) => ({ vehicleSpawnVersion: st.vehicleSpawnVersion + 1 }));
    }
  });

  const usePooled = runtime.bots.length > 150;
  return (
    <group>
      {runtime.allies.map((ally) => (
        <AllyView key={`${runSeed}-ally-${ally.id}`} ally={ally} />
      ))}
      <FriendlyVehicleHighlights key={`${runSeed}-friendly-hl`} />
      <LeaderBeacons key={`${runSeed}-leader-beacons`} />
      {usePooled ? (
        <>
          {runtime.bots.filter((b) => b.isBoss || b.isLeader).map((bot) => (
            <BotView key={`${runSeed}-boss-${bot.id}`} bot={bot} />
          ))}
          {Array.from({ length: BOT_POOL_SIZE }, (_, slotIdx) => (
            <PooledBotSlot key={`${runSeed}-pool-${slotIdx}`} slotIdx={slotIdx} />
          ))}
          <DistantBotProxies />
        </>
      ) : (
        runtime.bots.map((bot) => (
          <BotView key={`${runSeed}-${bot.id}`} bot={bot} />
        ))
      )}
    </group>
  );
}

function FriendlyVehicleHighlights() {
  const diamondRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const beamRef = useRef<THREE.InstancedMesh>(null);
  const matDiamond = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), []);
  const matRing = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, toneMapped: false }), []);
  const matBeam = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []);
  useEffect(() => () => { matDiamond.dispose(); matRing.dispose(); matBeam.dispose(); }, [matDiamond, matRing, matBeam]);

  useFrame(({ clock }) => {
    if (!diamondRef.current || !ringRef.current || !beamRef.current) return;
    const store = useGameStore.getState();
    const isTeam = store.battleMode === "team";
    const playerTeam = store.playerTeam;
    const teamHex = TEAM_COLORS[playerTeam].hex;
    const t = clock.elapsedTime;
    const usePooled = runtime.bots.length > 150;
    let count = 0;

    const pushMarker = (x: number, y: number, z: number, kind: string | null, isSquad: boolean, idxSeed: number) => {
      if (count >= FRIENDLY_MARKERS_MAX) return;
      const lift = kind === "aircraft" || kind === "ship" ? 4.8 : kind === "tank" ? 4.0 : kind ? 3.3 : 2.9;
      const bob = Math.sin(t * 4 + idxSeed) * 0.22;
      const colHex = isSquad ? "#38bdf8" : teamHex;

      // Floating diamond marker
      PQ.setFromAxisAngle(TARGET.set(0, 1, 0), t * 2.2 + idxSeed);
      PP.set(x, y + lift + bob, z);
      PS.set(isSquad ? 0.7 : 0.56, isSquad ? 1.05 : 0.82, isSquad ? 0.7 : 0.56);
      PM.compose(PP, PQ, PS);
      diamondRef.current!.setMatrixAt(count, PM);
      diamondRef.current!.setColorAt(count, PC.set(colHex));

      // Glowing horizontal halo ring above the vehicle
      PQ.setFromEuler(new THREE.Euler(Math.PI / 2, 0, t * 1.4 + idxSeed));
      PP.set(x, y + lift - 0.55 + bob * 0.5, z);
      PS.set(isSquad ? 1.4 : 1.25, isSquad ? 1.4 : 1.25, 1);
      PM.compose(PP, PQ, PS);
      ringRef.current!.setMatrixAt(count, PM);
      ringRef.current!.setColorAt(count, PC.set(isSquad ? "#7dd3fc" : "#38bdf8"));

      // Vertical sky-pin beam so teammates stand out across air, sea & buildings
      const beamH = isSquad ? 34 : 18;
      PQ.identity();
      PP.set(x, y + lift + beamH * 0.5, z);
      PS.set(isSquad ? 0.24 : 0.16, beamH, isSquad ? 0.24 : 0.16);
      PM.compose(PP, PQ, PS);
      beamRef.current!.setMatrixAt(count, PM);
      beamRef.current!.setColorAt(count, PC.set(colHex));

      count++;
    };

    for (const ally of runtime.allies) {
      if (!ally.alive || ally.inBus) continue;
      if (!ally.vehicle && !store.onlyVehiclesMode) continue;
      pushMarker(ally.pos.x, ally.pos.y, ally.pos.z, ally.vehicle?.kind ?? null, true, ally.id * 1.7);
    }

    if (isTeam) {
      for (const b of runtime.bots) {
        if (!b.alive || b.inBus || b.team !== playerTeam) continue;
        if (!b.vehicle && !usePooled && !store.onlyVehiclesMode) continue;
        pushMarker(b.pos.x, b.pos.y, b.pos.z, b.vehicle?.kind ?? null, false, b.id * 0.67);
      }
    }

    diamondRef.current.count = ringRef.current.count = beamRef.current.count = count;
    diamondRef.current.instanceMatrix.needsUpdate = true;
    ringRef.current.instanceMatrix.needsUpdate = true;
    beamRef.current.instanceMatrix.needsUpdate = true;
    if (diamondRef.current.instanceColor) diamondRef.current.instanceColor.needsUpdate = true;
    if (ringRef.current.instanceColor) ringRef.current.instanceColor.needsUpdate = true;
    if (beamRef.current.instanceColor) beamRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={diamondRef} args={[undefined, undefined, FRIENDLY_MARKERS_MAX]} material={matDiamond} frustumCulled={false}>
        <octahedronGeometry args={[0.7, 0]} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[undefined, undefined, FRIENDLY_MARKERS_MAX]} material={matRing} frustumCulled={false}>
        <torusGeometry args={[1.35, 0.09, 6, 18]} />
      </instancedMesh>
      <instancedMesh ref={beamRef} args={[undefined, undefined, FRIENDLY_MARKERS_MAX]} material={matBeam} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 8, 1, true]} />
      </instancedMesh>
    </group>
  );
}

function LeaderBeacons() {
  const slotRefs = useRef<(THREE.Group | null)[]>([]);
  const outerMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const gemRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    let slot = 0;
    for (const b of runtime.bots) {
      if (!b.isLeader || !b.alive || b.inBus || slot >= 3) continue;
      const g = slotRefs.current[slot];
      if (g) {
        g.visible = true;
        g.position.set(b.pos.x, b.pos.y, b.pos.z);
      }
      const col = b.team ? TEAM_COLORS[b.team].hex : "#facc15";
      const om = outerMats.current[slot];
      if (om) {
        om.color.set(col);
        om.opacity = 0.2 + Math.sin(clock.elapsedTime * 3.5 + slot) * 0.06;
      }
      const gem = gemRefs.current[slot];
      if (gem) {
        gem.rotation.y = clock.elapsedTime * 2 + slot;
        gem.position.y = 3.7 + Math.sin(clock.elapsedTime * 3 + slot) * 0.28;
      }
      slot++;
    }
    for (let i = slot; i < 3; i++) {
      const g = slotRefs.current[i];
      if (g) g.visible = false;
    }
  });

  return (
    <group>
      {[0, 1, 2].map((i) => (
        <group key={`lbc-${i}`} ref={(el) => { slotRefs.current[i] = el; }} visible={false}>
          <mesh ref={(el) => { gemRefs.current[i] = el; }} position={[0, 3.7, 0]}>
            <octahedronGeometry args={[0.42, 0]} />
            <meshBasicMaterial color="#facc15" toneMapped={false} />
          </mesh>
          <mesh position={[0, 67, 0]}>
            <cylinderGeometry args={[0.45, 1.05, 130, 10, 1, true]} />
            <meshBasicMaterial
              ref={(el) => { outerMats.current[i] = el; }}
              color="#facc15"
              transparent
              opacity={0.22}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 67, 0]}>
            <cylinderGeometry args={[0.14, 0.28, 128, 8, 1, true]} />
            <meshBasicMaterial
              color="#fef08a"
              transparent
              opacity={0.36}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PooledBotSlot({ slotIdx }: { slotIdx: number }) {
  const group = useRef<THREE.Group>(null);
  const badgeRef = useRef<THREE.Mesh>(null);
  const tribeRingRef = useRef<THREE.Mesh>(null);
  const chuteRef = useRef<THREE.Mesh>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");
  const [tint, setTint] = useState("#b08a6a");

  useFrame(() => {
    if (!group.current) return;
    const botId = pooledBotIds[slotIdx]!;
    const bot = botId >= 0 ? runtime.bots[botId] : undefined;
    if (!bot || bot.vehicle || bot.inBus || (!bot.alive && bot.dying >= 6)) {
      group.current.visible = false;
      return;
    }
    const store = useGameStore.getState();
    const isTribe = store.battleMode === "team" && bot.team === store.playerTeam;
    group.current.visible = true;
    group.current.position.set(bot.pos.x, bot.pos.y, bot.pos.z);
    group.current.rotation.y = bot.yaw;
    group.current.scale.setScalar(1);
    const nextTint = bot.team ? TEAM_COLORS[bot.team].hex : "#b08a6a";
    setTint((prev) => (prev === nextTint ? prev : nextTint));
    if (badgeRef.current) {
      badgeRef.current.visible = !!bot.team && bot.alive;
      if (bot.team) (badgeRef.current.material as THREE.MeshBasicMaterial).color.set(TEAM_COLORS[bot.team].hex);
    }
    if (tribeRingRef.current) {
      tribeRingRef.current.visible = isTribe && bot.alive;
    }
    if (chuteRef.current) {
      chuteRef.current.visible = !bot.inBus && !bot.landed && bot.alive;
      if (bot.team) (chuteRef.current.material as THREE.MeshStandardMaterial).color.set(TEAM_COLORS[bot.team].hex);
    }
    const next: SoldierClip = !bot.alive
      ? "die"
      : !bot.landed
        ? "idle"
        : bot.moving
          ? bot.aware
            ? "sprint"
            : "walk"
          : "idle";
    setClip((c) => (c === next ? c : next));
  });

  return (
    <group ref={group} visible={false}>
      <Soldier url="/models/enemy.glb" tint={tint} clip={clip} phaseOffset={(slotIdx % 11) * 0.43} />
      <mesh ref={badgeRef} position={[0, 2.35, 0]} visible={false}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh ref={tribeRingRef} position={[0, 2.58, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.2, 0.035, 6, 14]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
      <mesh ref={chuteRef} position={[0, 3.35, 0]} visible={false}>
        <boxGeometry args={[2.6, 0.18, 1.3]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
    </group>
  );
}

function DistantBotProxies() {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const matBody = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88 }), []);
  const matHead = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d6b89c", roughness: 0.85 }), []);
  useEffect(() => () => { matBody.dispose(); matHead.dispose(); }, [matBody, matHead]);
  useLayoutEffect(() => {
    if (!bodyRef.current) return;
    for (let i = 0; i < MAX_PROXIES; i++) bodyRef.current.setColorAt(i, PC.set("#8c6d53"));
    if (bodyRef.current.instanceColor) bodyRef.current.instanceColor.needsUpdate = true;
  }, []);

  useFrame(() => {
    if (!bodyRef.current || !headRef.current) return;
    let count = 0;
    for (const bot of runtime.bots) {
      if (bot.isBoss || bot.isLeader || bot.vehicle || bot.inBus || !bot.alive) continue;
      if (bot.id < MAX_PROXIES && isPooledMask[bot.id]) continue;
      if (count >= MAX_PROXIES) break;
      const bob = bot.landed && bot.moving ? Math.abs(Math.sin(runtime.clock * 9 + bot.id * 0.7)) * 0.14 : 0;
      const sway = bot.landed && bot.moving ? Math.sin(runtime.clock * 9 + bot.id * 0.7) * 0.08 : 0;
      PQ.setFromAxisAngle(TARGET.set(0, 1, 0), bot.yaw + sway);
      PP.set(bot.pos.x, bot.pos.y + 0.85 + bob, bot.pos.z);
      PS.set(0.65, 1.35, 0.45);
      PM.compose(PP, PQ, PS);
      bodyRef.current.setMatrixAt(count, PM);
      bodyRef.current.setColorAt(count, PC.set(bot.team ? TEAM_COLORS[bot.team].hex : "#8c6d53"));
      PP.set(bot.pos.x, bot.pos.y + 1.72 + bob, bot.pos.z);
      PS.set(0.38, 0.38, 0.38);
      PM.compose(PP, PQ, PS);
      headRef.current.setMatrixAt(count, PM);
      count++;
    }
    bodyRef.current.count = headRef.current.count = count;
    bodyRef.current.instanceMatrix.needsUpdate = true;
    if (bodyRef.current.instanceColor) bodyRef.current.instanceColor.needsUpdate = true;
    headRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, MAX_PROXIES]} material={matBody} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[undefined, undefined, MAX_PROXIES]} material={matHead} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
    </group>
  );
}

function AllyView({ ally }: { ally: AllyBot }) {
  const group = useRef<THREE.Group>(null);
  const chuteRef = useRef<THREE.Mesh>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");
  const battleMode = useGameStore((s) => s.battleMode);
  const playerTeam = useGameStore((s) => s.playerTeam);
  const allyHex = battleMode === "team" ? TEAM_COLORS[playerTeam].hex : "#38bdf8";

  useFrame(() => {
    if (!group.current) return;
    group.current.position.set(ally.pos.x, ally.pos.y, ally.pos.z);
    group.current.rotation.y = ally.yaw;
    group.current.visible = !ally.inBus && !ally.vehicle && (ally.alive || ally.dying < 6);
    if (chuteRef.current) chuteRef.current.visible = !ally.inBus && !ally.landed && ally.alive;
    const next: SoldierClip = !ally.alive
      ? "die"
      : ally.moving
        ? "sprint"
        : "idle";
    setClip((c) => (c === next ? c : next));
  });

  return (
    <group ref={group}>
      <Soldier url="/models/soldier.glb" tint={allyHex} clip={clip} />
      <mesh position={[0, 2.35, 0]}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshBasicMaterial color={allyHex} toneMapped={false} />
      </mesh>
      <mesh ref={chuteRef} position={[0, 3.35, 0]} visible={false}>
        <boxGeometry args={[2.8, 0.2, 1.4]} />
        <meshStandardMaterial color={allyHex} emissive={allyHex} emissiveIntensity={0.45} />
      </mesh>
    </group>
  );
}

function BotView({ bot }: { bot: Bot }) {
  const group = useRef<THREE.Group>(null);
  const chuteRef = useRef<THREE.Mesh>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");
  const battleMode = useGameStore((s) => s.battleMode);
  const playerTeam = useGameStore((s) => s.playerTeam);
  const isTribe = battleMode === "team" && bot.team === playerTeam;
  const isCrownBot = battleMode === "juggernaut" && runtime.omegaCrown.holderKind === "bot" && runtime.omegaCrown.holderBotId === bot.id;
  const botTint = isCrownBot ? "#facc15" : bot.team ? TEAM_COLORS[bot.team].hex : bot.isBoss ? "#f59e0b" : "#b08a6a";

  useFrame(() => {
    if (!group.current) return;
    group.current.position.set(bot.pos.x, bot.pos.y, bot.pos.z);
    group.current.rotation.y = bot.yaw;
    group.current.scale.setScalar(isCrownBot ? 1.48 : bot.isBoss ? 1.32 : bot.isLeader ? 1.24 : 1);
    group.current.visible = !bot.inBus && !bot.vehicle && (bot.alive || bot.dying < 6);
    if (chuteRef.current) chuteRef.current.visible = !bot.inBus && !bot.landed && bot.alive;
    const next: SoldierClip = !bot.alive
      ? "die"
      : !bot.landed
        ? "idle"
        : bot.moving
          ? bot.aware
            ? "sprint"
            : "walk"
          : "idle";
    setClip((c) => (c === next ? c : next));
  });

  return (
    <group ref={group}>
      <Soldier url="/models/enemy.glb" tint={botTint} clip={clip} phaseOffset={(bot.id % 17) * 0.37} />
      {bot.team && (
        <mesh position={[0, 2.35, 0]}>
          <octahedronGeometry args={[0.18, 0]} />
          <meshBasicMaterial color={botTint} toneMapped={false} />
        </mesh>
      )}
      {isTribe && (
        <mesh position={[0, 2.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.2, 0.035, 6, 14]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      )}
      {bot.isLeader && (
        <mesh position={[0, 2.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.25, 0.045, 6, 16]} />
          <meshBasicMaterial color="#facc15" toneMapped={false} />
        </mesh>
      )}
      {bot.omegaWeapon && (
        <mesh position={[0, 2.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.28, 0.032, 6, 16]} />
          <meshBasicMaterial color="#ec4899" toneMapped={false} />
        </mesh>
      )}
      {(bot.isBoss || bot.isLeader) && (
        <group position={[0, 0.08, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.05, 1.38, 20]} />
            <meshBasicMaterial color={bot.isBoss ? "#f59e0b" : "#ec4899"} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.98, 18]} />
            <meshBasicMaterial color={bot.isBoss ? "#facc15" : "#a855f7"} transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      )}
      <mesh ref={chuteRef} position={[0, 3.35, 0]} visible={false}>
        <boxGeometry args={[2.6, 0.18, 1.3]} />
        <meshStandardMaterial color={bot.team ? botTint : "#475569"} />
      </mesh>
    </group>
  );
}
