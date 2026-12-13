import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { addTracer, detonateDynamite, hitDynamiteAlongRay, hurtBot, runtime, type Bot, type Dynamite } from "../lib/runtime";
import { clampMap, collides, currentMap, findFree, groundAt, mapHalf, moveWithCollision, rayBlocked } from "../lib/world";
import { applyBotConsumable, BOT_AIRCRAFT_BOARD_RANGE, BOT_CAR_BOARD_RANGE, BOT_HYDROFOIL_BOARD_RANGE, BOT_TANK_BOARD_RANGE, canBotBoardVehicle, chooseBotConsumable } from "../lib/botActions";
import { sound } from "../lib/sound";
import { navalFleet, updateHydrofoilSpeed } from "../lib/naval";
import { useGameStore } from "../store/useGameStore";
import { Soldier, type SoldierClip } from "./Soldier";

const SIGHT = 55;
const FIRE_RANGE = 48;
const BOT_SPEED = 4.2;

function releaseBotVehicle(bot: Bot) {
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
  } else {
    const vehicle = runtime.vehicles[bot.vehicle.id];
    if (vehicle?.botDriver === bot.id) vehicle.botDriver = null;
  }
  bot.vehicle = null;
  bot.vehicleTime = 0;
}

function turnToward(current: number, target: number, maxTurn: number, dt: number) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + THREE.MathUtils.clamp(diff, -maxTurn * dt, maxTurn * dt);
}

const DIR = new THREE.Vector3();
const EYE = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const RAY = new THREE.Vector3();
const HIT = new THREE.Vector3();

export function Bots() {
  const runSeed = useGameStore((s) => s.runSeed);
  const [, force] = useState(0);

  // Re-mount every bot when a new match starts.
  useEffect(() => {
    force((n) => n + 1);
  }, [runSeed]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;

    if (runtime.grace > 0) runtime.grace -= dt;

    const player = runtime.player;
    let aliveBots = 0;

    for (const bot of runtime.bots) {
      if (!bot.alive) {
        releaseBotVehicle(bot);
        bot.dying += dt;
        continue;
      }
      aliveBots++;
      if (!bot.landed && runtime.clock >= bot.landAt) bot.landed = true;

      EYE.set(bot.pos.x, bot.pos.y + 1.5, bot.pos.z);

      // --- choose an enemy: the player, or another bot ---------------
      const toPlayer = Math.hypot(player.x - bot.pos.x, player.z - bot.pos.z);
      TARGET.set(player.x, player.y + 1.4, player.z);
      RAY.copy(TARGET).sub(EYE);
      const dist = RAY.length();
      RAY.normalize();
      const playerCloaked = runtime.ironManMounted && runtime.ironMan.invisible;
      const playerVisible =
        !playerCloaked &&
        runtime.grace <= 0 &&
        dist < SIGHT &&
        !rayBlocked(EYE, RAY, dist - 0.6);

      // find / keep a bot target
      let foe = runtime.bots.find((b) => b.id === bot.target && b.alive);
      if (!foe) {
        bot.target = -1;
        let best = Infinity;
        for (const other of runtime.bots) {
          if (other === bot || !other.alive) continue;
          const d = Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z);
          if (d < SIGHT && d < best) {
            TARGET.set(other.pos.x, other.pos.y + 1.4, other.pos.z);
            RAY.copy(TARGET).sub(EYE).normalize();
            if (!rayBlocked(EYE, RAY, d - 0.6)) {
              best = d;
              bot.target = other.id;
            }
          }
        }
        foe = runtime.bots.find((b) => b.id === bot.target && b.alive);
      }

      // prefer whichever enemy is closer; player only after grace
      let foeDist = Infinity;
      let foeX = 0;
      let foeZ = 0;
      if (foe) {
        foeDist = Math.hypot(foe.pos.x - bot.pos.x, foe.pos.z - bot.pos.z);
        TARGET.set(foe.pos.x, foe.pos.y + 1.4, foe.pos.z);
        RAY.copy(TARGET).sub(EYE);
        RAY.normalize();
        if (foeDist >= SIGHT || rayBlocked(EYE, RAY, foeDist - 0.6)) {
          foe = undefined;
          bot.target = -1;
        } else {
          foeX = foe.pos.x;
          foeZ = foe.pos.z;
        }
      }

      const fightPlayer = playerVisible && (!foe || dist <= foeDist);
      const engaged = fightPlayer || !!foe;
      if (engaged) bot.aware = true;

      const enemyX = fightPlayer ? player.x : foeX;
      const enemyZ = fightPlayer ? player.z : foeZ;
      const enemyDist = fightPlayer ? dist : foeDist;

      // --- pick a destination -------------------------------------
      bot.repath -= dt;
      const zoneDx = bot.pos.x - store.zoneX;
      const zoneDz = bot.pos.z - store.zoneZ;
      const zoneDist = Math.hypot(zoneDx, zoneDz);
      const outside = zoneDist > store.zoneRadius;
      // rotate early: keep a safety margin from the storm wall
      const mustRotate = zoneDist > store.zoneRadius * 0.75 - 15;
      const lowHp = bot.health < 60 && bot.shield <= 0;
      if (outside) bot.repath = Math.min(bot.repath, 0.3);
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
          bot.health = healed.health;
          bot.shield = healed.shield;
          bot.medkits = healed.medkits;
          bot.shieldPotions = healed.shieldPotions;
          bot.healCooldown = consumable === "med" ? 4 : 2;
        }
      }

      if (bot.repath <= 0) {
        bot.repath = 1.4 + Math.random() * 1.6;
        if (outside) {
          // run straight for the safe zone, no detours
          bot.dest.set(store.zoneX, 0, store.zoneZ);
          bot.repath = 0.5;
        } else if (engaged && lowHp) {
          // retreat away from the enemy, toward the zone center
          const ax = bot.pos.x - enemyX + (store.zoneX - bot.pos.x) * 0.02;
          const az = bot.pos.z - enemyZ + (store.zoneZ - bot.pos.z) * 0.02;
          const n = Math.hypot(ax, az) || 1;
          bot.dest.set(bot.pos.x + (ax / n) * 25, 0, bot.pos.z + (az / n) * 25);
        } else if (mustRotate) {
          const ang = Math.random() * Math.PI * 2;
          const r = store.zoneRadius * 0.4 * Math.random();
          bot.dest.set(store.zoneX + Math.cos(ang) * r, 0, store.zoneZ + Math.sin(ang) * r);
        } else if (engaged) {
          // close in, but keep a fighting distance and strafe
          const side = Math.random() > 0.5 ? 1 : -1;
          const ang = Math.atan2(bot.pos.z - enemyZ, bot.pos.x - enemyX) + side * 0.6;
          const keep = 14 + Math.random() * 6;
          bot.dest.set(enemyX + Math.cos(ang) * keep, 0, enemyZ + Math.sin(ang) * keep);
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
          if (bot.landed && Math.random() < 0.65) {
            let bestDist = 150;
            for (const v of runtime.vehicles) {
              if (v.botDriver !== null || runtime.driving === v.id || Math.abs(v.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(v.x - bot.pos.x, v.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = v.x; seekZ = v.z; }
            }
            for (const hf of navalFleet.hydrofoils) {
              if (hf.pilotBotId !== null || runtime.hydrofoil === hf.id || Math.abs(hf.y - bot.pos.y) > 6) continue;
              const d = Math.hypot(hf.x - bot.pos.x, hf.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = hf.x; seekZ = hf.z; }
            }
            for (const tk of runtime.tanks) {
              if (tk.driverBotId !== null || runtime.tank === tk.id || Math.abs(tk.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(tk.x - bot.pos.x, tk.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = tk.x; seekZ = tk.z; }
            }
            for (const ac of runtime.aircraft) {
              if (ac.pilotBotId !== null || runtime.piloting === ac.id || Math.abs(ac.y - bot.pos.y) > 5) continue;
              const d = Math.hypot(ac.x - bot.pos.x, ac.z - bot.pos.z);
              if (d < bestDist) { bestDist = d; seekX = ac.x; seekZ = ac.z; }
            }
          }
          if (!Number.isNaN(seekX)) {
            bot.dest.set(seekX, 0, seekZ);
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
        if (!aircraft || aircraft.pilotBotId !== bot.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          const returning = bot.vehicleTime <= 0;
          const targetX = returning ? aircraft.home.x : bot.dest.x;
          const targetZ = returning ? aircraft.home.z : bot.dest.z;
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
          aircraft.yaw = turnToward(aircraft.yaw, targetYaw, aircraft.kind === "jet" ? 0.45 : 0.85, dt);
          const cruiseSpeed = aircraft.kind === "jet" ? 78 : 25;
          const speedTarget = returning ? Math.min(cruiseSpeed, Math.max(12, distance * 0.65)) : cruiseSpeed;
          aircraft.speed += (speedTarget - aircraft.speed) * (1 - Math.exp(-1.8 * dt));
          aircraft.x = clampMap(aircraft.x - Math.sin(aircraft.yaw) * aircraft.speed * dt);
          aircraft.z = clampMap(aircraft.z - Math.cos(aircraft.yaw) * aircraft.speed * dt);
          const altitudeDelta = targetAltitude - aircraft.y;
          const climbRate = aircraft.kind === "jet" ? 11 : 8;
          aircraft.y += THREE.MathUtils.clamp(altitudeDelta, -climbRate * dt, climbRate * dt);
          aircraft.pitch = THREE.MathUtils.clamp(altitudeDelta * 0.025, -0.45, 0.45);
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
        if (!hf || hf.pilotBotId !== bot.id || runtime.hydrofoil === hf.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          const returning = bot.vehicleTime <= 0;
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

          const wantsShift =
            !returning &&
            (blockedAhead || outside || distance > 28 || Math.floor(runtime.clock * 0.35 + bot.id) % 3 !== 0);
          const throttle = returning ? (distance < 40 || hf.speed > 90 ? -1 : 1) : 1;
          hf.speed = updateHydrofoilSpeed(hf.speed, throttle, wantsShift, dt);

          const prevYaw = hf.yaw;
          hf.yaw = turnToward(hf.yaw, targetYaw, wantsShift || hf.airborne ? 1.05 : 1.45, dt);
          const yawVel = (hf.yaw - prevYaw) / Math.max(dt, 0.001);

          const takingOff = wantsShift && hf.speed > 95;
          const inAir = agl > 1.85 || takingOff;
          hf.airborne = inAir;

          if (inAir) {
            const homeGround = groundAt(hf.homeX, hf.homeZ, 25) + 0.85;
            const targetAlt = returning ? homeGround : wantsShift ? 55 + (bot.id % 5) * 14 : 28;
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
      } else if (bot.vehicle?.kind === "tank") {
        const tk = runtime.tanks[bot.vehicle.id];
        if (!tk || tk.driverBotId !== bot.id || runtime.tank === tk.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          tk.fireCd = Math.max(0, tk.fireCd - dt);
          const dx = bot.dest.x - tk.x;
          const dz = bot.dest.z - tk.z;
          const targetYaw = Math.atan2(-dx, -dz);
          tk.yaw = turnToward(tk.yaw, targetYaw, 1.1, dt);
          tk.speed += (16 - tk.speed) * (1 - Math.exp(-1.8 * dt));
          const nx = clampMap(tk.x - Math.sin(tk.yaw) * tk.speed * dt);
          const nz = clampMap(tk.z - Math.cos(tk.yaw) * tk.speed * dt);
          const nextGround = currentMap === "naval" ? groundAt(nx, nz, tk.y + 4) : 0;
          const waterBlocked = currentMap === "naval" && nextGround < 0.65;
          if (!waterBlocked && !collides(nx, nz, 2.3, tk.y)) {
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
          if (bot.vehicleTime <= 0) {
            const spot = findFree(tk.x + Math.cos(tk.yaw) * 3.5, tk.z - Math.sin(tk.yaw) * 3.5, 0.8, tk.y);
            releaseBotVehicle(bot);
            tk.speed = 0;
            bot.pos.set(spot.x, tk.y, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.vehicle?.kind === "car") {
        const vehicle = runtime.vehicles[bot.vehicle.id];
        if (!vehicle || vehicle.botDriver !== bot.id) {
          bot.vehicle = null;
          bot.vehicleTime = 0;
        } else {
          bot.vehicleTime -= dt;
          const dx = bot.dest.x - vehicle.x;
          const dz = bot.dest.z - vehicle.z;
          const targetYaw = Math.atan2(-dx, -dz);
          vehicle.yaw = turnToward(vehicle.yaw, targetYaw, 1.6, dt);
          vehicle.speed += (22 - vehicle.speed) * (1 - Math.exp(-1.6 * dt));
          const nx = clampMap(vehicle.x - Math.sin(vehicle.yaw) * vehicle.speed * dt);
          const nz = clampMap(vehicle.z - Math.cos(vehicle.yaw) * vehicle.speed * dt);
          const nextGround = currentMap === "naval" ? groundAt(nx, nz, vehicle.y + 4) : 0;
          const waterBlocked = currentMap === "naval" && nextGround < 0.7;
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
          if (bot.vehicleTime <= 0) {
            const spot = findFree(vehicle.x + Math.cos(vehicle.yaw) * 3, vehicle.z - Math.sin(vehicle.yaw) * 3, 0.8, vehicle.y);
            releaseBotVehicle(bot);
            vehicle.speed = 0;
            bot.pos.set(spot.x, vehicle.y, spot.z);
            bot.repath = 0;
          }
        }
      } else if (bot.moving) {
        DIR.normalize();
        const sp = outside ? BOT_SPEED * 1.7 : mustRotate || lowHp ? BOT_SPEED * 1.4 : BOT_SPEED;
        const bx = bot.pos.x, bz = bot.pos.z;
        moveWithCollision(bot.pos, DIR.x * sp * dt, DIR.z * sp * dt, 0.55, bot.pos.y);
        // stuck on a wall? slide sideways
        if (Math.hypot(bot.pos.x - bx, bot.pos.z - bz) < sp * dt * 0.2) {
          const side = bot.id % 2 ? 1 : -1;
          moveWithCollision(bot.pos, -DIR.z * side * sp * dt, DIR.x * side * sp * dt, 0.55, bot.pos.y);
        }
        if (currentMap === "naval") {
          bot.pos.y = groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 1.2);
        }
      }

      if (!bot.vehicle && !engaged && !outside && bot.landed) {
        let boardedAircraft = -1;
        let boardedCar = -1;
        let boardedHydrofoil = -1;
        let boardedTank = -1;
        let nearestDistance = Infinity;
        for (const aircraft of runtime.aircraft) {
          if (aircraft.pilotBotId !== null || runtime.piloting === aircraft.id || Math.abs(aircraft.y - bot.pos.y) > 6) continue;
          const d = Math.hypot(aircraft.x - bot.pos.x, aircraft.z - bot.pos.z);
          const range = aircraft.kind === "jet" ? BOT_CAR_BOARD_RANGE : BOT_AIRCRAFT_BOARD_RANGE;
          if (canBotBoardVehicle(d, false, range) && d < nearestDistance) {
            nearestDistance = d;
            boardedAircraft = aircraft.id;
            boardedCar = -1;
            boardedHydrofoil = -1;
          }
        }
        for (const vehicle of runtime.vehicles) {
          if (vehicle.botDriver !== null || runtime.driving === vehicle.id || Math.abs(vehicle.y - bot.pos.y) > 5) continue;
          const d = Math.hypot(vehicle.x - bot.pos.x, vehicle.z - bot.pos.z);
          if (canBotBoardVehicle(d, false, BOT_CAR_BOARD_RANGE) && d < nearestDistance) {
            nearestDistance = d;
            boardedCar = vehicle.id;
            boardedAircraft = -1;
            boardedHydrofoil = -1;
          }
        }
        for (const tank of runtime.tanks) {
          if (tank.driverBotId !== null || runtime.tank === tank.id || Math.abs(tank.y - bot.pos.y) > 5) continue;
          const d = Math.hypot(tank.x - bot.pos.x, tank.z - bot.pos.z);
          if (canBotBoardVehicle(d, false, BOT_TANK_BOARD_RANGE) && d < nearestDistance) {
            nearestDistance = d;
            boardedTank = tank.id;
            boardedHydrofoil = -1;
            boardedAircraft = -1;
            boardedCar = -1;
          }
        }
        for (const hydrofoil of navalFleet.hydrofoils) {
          if (hydrofoil.pilotBotId !== null || runtime.hydrofoil === hydrofoil.id) continue;
          const d = Math.hypot(hydrofoil.x - bot.pos.x, hydrofoil.z - bot.pos.z);
          if (canBotBoardVehicle(d, false, BOT_HYDROFOIL_BOARD_RANGE) && d < nearestDistance) {
            nearestDistance = d;
            boardedHydrofoil = hydrofoil.id;
            boardedTank = -1;
            boardedAircraft = -1;
            boardedCar = -1;
          }
        }
        if (boardedTank >= 0) {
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
      if (bot.landed && !bot.vehicle && bot.fireCd <= 0) {
        let baitDyn: Dynamite | null = null;
        if (runtime.dynamites.length > 0 && Math.random() < 0.45) {
          for (const d of runtime.dynamites) {
            if (d.exploded) continue;
            const dBot = Math.hypot(d.x - bot.pos.x, d.z - bot.pos.z);
            if (dBot > FIRE_RANGE || dBot < 4) continue;
            TARGET.set(d.x, d.y + 0.35, d.z);
            RAY.copy(TARGET).sub(EYE);
            const len = RAY.length();
            RAY.normalize();
            if (rayBlocked(EYE, RAY, Math.max(0, len - 0.6))) continue;
            const playerNear = !playerCloaked && runtime.grace <= 0 && Math.hypot(player.x - d.x, player.z - d.z) < 28;
            const botNear = runtime.bots.some(
              (o) => o !== bot && o.alive && Math.hypot(o.pos.x - d.x, o.pos.z - d.z) < 28,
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
        } else if (engaged && enemyDist < FIRE_RANGE) {
          bot.fireCd = bot.burst > 0 ? 0.13 : 1.1 + Math.random() * 1.2;
          if (bot.burst > 0) bot.burst--;
          else bot.burst = 2 + Math.floor(Math.random() * 3);

          TARGET.set(
            enemyX + (Math.random() - 0.5) * (1.6 + enemyDist * 0.045),
            (fightPlayer ? player.y : (foe?.pos.y ?? 0)) + 1.2 + (Math.random() - 0.5) * 1.2,
            enemyZ + (Math.random() - 0.5) * (1.6 + enemyDist * 0.045)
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
            const accuracy = Math.max(0.1, 0.5 - enemyDist * 0.008);
            if (Math.random() < accuracy) {
              if (fightPlayer) {
                store.damage(runtime.tank >= 0 ? 1.5 : 4 + Math.random() * 6);
              } else if (foe) {
                foe.aware = true;
                if (foe.target < 0) foe.target = bot.id;
                if (hurtBot(foe, 9 + Math.random() * 8)) {
                  store.pushFeed(`${bot.name} eliminated ${foe.name}`);
                  if (bot.target === foe.id) bot.target = -1;
                }
              }
            }
          }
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

    const alive = aliveBots + (store.phase === "playing" ? 1 : 0);
    if (alive !== store.alive) useGameStore.setState({ alive });
    if (aliveBots === 0 && store.phase === "playing") {
      sound.matchResult(true);
      useGameStore.setState({ phase: "won", alive: 1 });
    }
  });

  return (
    <group>
      {runtime.bots.map((bot) => (
        <BotView key={`${runSeed}-${bot.id}`} bot={bot} />
      ))}
    </group>
  );
}

function BotView({ bot }: { bot: Bot }) {
  const group = useRef<THREE.Group>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");

  useFrame(() => {
    if (!group.current) return;
    group.current.position.set(bot.pos.x, bot.pos.y, bot.pos.z);
    group.current.rotation.y = bot.yaw;
    group.current.visible = !bot.vehicle && (bot.alive || bot.dying < 6);
    const next: SoldierClip = !bot.alive
      ? "die"
      : bot.moving
        ? bot.aware
          ? "sprint"
          : "walk"
        : "idle";
    setClip((c) => (c === next ? c : next));
  });

  return (
    <group ref={group}>
      <Soldier url="/models/enemy.glb" tint="#b08a6a" clip={clip} />
    </group>
  );
}