import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { keys, look, mouse, pressed, wheelZoom } from "../lib/input";
import { activateVehicleShield, activateVehicleTurbo, addCameraShake, addShockwave, addTracer, allyIdFromTag, applyMapExplosion, attackerTeamForTag, BUS_ALT, busPos, carUnder, clearDriverOccupant, damageAlliesInRadius, damageCarrierTurret, damageSkyCarrierVault, damageVehicle, detonateAllDynamite, detonateDynamite, detonateRocket, distToGalactus, hitDynamiteAlongRay, hitGalactusRay, hitPlayerBuildAlongRay, hurtAlly, hurtBot, hurtTitanMech, isBlockedByShieldDome, isHeistLaserGateActive, isHostileToBot, JETPACK_MAX_FUEL, JETPACK_SPEED, mountPlayerInBestVehicle, openSkyCarrierVault, placeDynamite, placePlayerBuild, runtime, spawnCosmicMeteor, spawnTitanMech, syncAlliesToPlayer, teleportAllyNear, teleportTeamBotNear, tickVaultDrill, trainCars, TRAIN_ROOF, TRAIN_Y, updateSkyCarrier, updateTrain, type Chest, type SupplyDrop } from "../lib/runtime";
import { clampMap, collides, findFree, groundAt, PADS, moveWithCollision, rayBlocked, raySphere } from "../lib/world";
import { DIFFICULTY_TUNING } from "../lib/botActions";
import { sound, type ContinuousAudioState } from "../lib/sound";
import { amongUsRuntime, triggerPlayerAmongUsAction } from "../lib/amongus";
import { chestLoot, RARITY, WEAPONS } from "../lib/weapons";
import { IRON_MAN_MACH40_SPEED, IRON_MAN_NORMAL_SPEED, MEGA_NUKE_RADIUS, NUKE_COOLDOWN, NUKE_RADIUS, SPEED_OF_SOUND, updateJetSpeed, updateTransit } from "../lib/fleet";
import { ARCHIPELAGO_WORLD, HYDROFOIL_MACH30_SPEED, makeHydrofoilShot, makeNavalMissile, makeVesselShot, navalFleet, SPEED_OF_SOUND_NAVAL, updateHydrofoilSpeed, updateNavalFleet, updateShipSpeed, updateSubmarineSpeed, NAVAL_SUBSONIC_SPEED } from "../lib/naval";
import { isInMegaLava, megaBiomeAt } from "../lib/mega";
import { isInSkyLowGravity, SKY_DECK_Y } from "../lib/sky";
import { currentMap } from "../lib/world";
import { STORM_DPS, useGameStore } from "../store/useGameStore";

const WALK = 6;
const SPRINT = 9.5;
const CROUCH = 3;
const ADS = 3.8;
const GRAVITY = 22;

const FORWARD = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const MOVE = new THREE.Vector3();
const AIM = new THREE.Vector3();
const EYE = new THREE.Vector3();
const HIT = new THREE.Vector3();
const MUZ = new THREE.Vector3();
const HEAD = new THREE.Vector3();
const BODY = new THREE.Vector3();
const BUS = new THREE.Vector3();
const DIR = new THREE.Vector3();

const SNIPER_FOVS = [26, 16, 8] as const;

export function Player() {
  const vy = useRef(0);
  const height = useRef(0);
  const fireCd = useRef(0);
  const reloadT = useRef(0);
  const useT = useRef(0);
  const useKind = useRef<"shield" | "med">("shield");
  const zoneTick = useRef(0);
  const lavaTick = useRef(0);
  const laserTick = useRef(0);
  const drillLatched = useRef(false);
  const recoil = useRef(0);
  const bobT = useRef(0);
  const burstLeft = useRef(0);
  const vehFireCd = useRef(0);
  const stepIdx = useRef(0);
  const wasAir = useRef(false);
  const lastVy = useRef(0);
  const wasGliding = useRef(false);
  const tutMoveDist = useRef(0);

  useFrame(({ camera, clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const phase = store.phase;
    const cam = camera as THREE.PerspectiveCamera;
    const pos = runtime.player;
    const set = useGameStore.setState;
    if (store.paused) {
      sound.updateContinuous({ active: false, mode: "menu", speed: 0, afterburner: false, airborne: false, naval: currentMap === "naval" });
      if (store.sniperScoped) set({ sniperScoped: false, sniperRange: null });
      pressed.clear();
      mouse.clicked = false;
      wheelZoom.delta = 0;
      return;
    }
    if (store.jetpackFuel > runtime.jetpackFuel + 1) {
      runtime.jetpackFuel = Math.min(JETPACK_MAX_FUEL, store.jetpackFuel);
    }
    const setFov = (f: number) => {
      cam.fov += (f - cam.fov) * (1 - Math.exp(-14 * dt));
      cam.updateProjectionMatrix();
    };
    const exitIronManState = () => {
      if (runtime.ironManMounted) {
        const imActive = runtime.ironMen[runtime.ironManIdx] ?? runtime.ironMan;
        imActive.mounted = false;
        imActive.speed = 0;
        imActive.invisible = false;
        imActive.poisonAura = false;
        imActive.unlimitedShield = false;
        runtime.ironManMounted = false;
        runtime.ironManIdx = -1;
        runtime.ironMan = runtime.ironMen[0] ?? imActive;
        set({ inIronMan: false, ironManInvisible: false, ironManMach40: false, ironManPoison: false, ironManShield: false, ironManWeapons: false });
      }
    };
    const inAnyVehicle =
      runtime.driving >= 0 ||
      runtime.tank >= 0 ||
      runtime.piloting >= 0 ||
      runtime.hydrofoil >= 0 ||
      runtime.sub >= 0 ||
      runtime.vessel >= 0 ||
      runtime.mooredShip >= 0 ||
      runtime.riding >= 0 ||
      runtime.ridingTrain >= 0 ||
      runtime.ironManMounted;
    if (inAnyVehicle && runtime.jetpackActive) {
      runtime.jetpackActive = false;
      set({ jetpackActive: false });
    }
    let nearFuelName: string | null = null;
    if (phase === "playing" && store.battleMode !== "amongus") {
      const refuelRange =
        runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.ironManMounted ? 14 : 7.5;
      for (const fs of runtime.fuelStations) {
        if (Math.abs(fs.y - height.current) <= 7.5 && Math.hypot(fs.x - pos.x, fs.z - pos.z) <= refuelRange) {
          nearFuelName = fs.name;
          if (runtime.jetpackFuel < JETPACK_MAX_FUEL) {
            runtime.jetpackFuel = Math.min(JETPACK_MAX_FUEL, runtime.jetpackFuel + 95 * dt);
          }
          if (runtime.driving >= 0 && runtime.vehicles[runtime.driving]) {
            const v = runtime.vehicles[runtime.driving]!;
            if (!v.destroyed && v.hp < v.maxHp) {
              v.hp = Math.min(v.maxHp, v.hp + 38 * dt);
              syncVehicleHud("Sports Car", v.hp, v.maxHp);
            }
          } else if (runtime.mech >= 0 && runtime.mechs[runtime.mech]) {
            const bm = runtime.mechs[runtime.mech]!;
            if (!bm.destroyed && bm.hp < bm.maxHp) {
              bm.hp = Math.min(bm.maxHp, bm.hp + 55 * dt);
              syncVehicleHud(bm.name, bm.hp, bm.maxHp);
            }
          } else if (runtime.tank >= 0 && runtime.tanks[runtime.tank]) {
            const tk = runtime.tanks[runtime.tank]!;
            if (!tk.destroyed && tk.hp < tk.maxHp) {
              tk.hp = Math.min(tk.maxHp, tk.hp + 45 * dt);
              syncVehicleHud(tk.name, tk.hp, tk.maxHp);
            }
          } else if (runtime.hydrofoil >= 0 && navalFleet.hydrofoils[runtime.hydrofoil]) {
            const hf = navalFleet.hydrofoils[runtime.hydrofoil]!;
            if (!hf.destroyed && hf.hp < hf.maxHp) {
              hf.hp = Math.min(hf.maxHp, hf.hp + 45 * dt);
              syncVehicleHud(hf.name, hf.hp, hf.maxHp);
            }
          } else if (runtime.piloting >= 0 && runtime.aircraft[runtime.piloting]) {
            const ac = runtime.aircraft[runtime.piloting]!;
            if (!ac.destroyed && ac.hp < ac.maxHp) {
              ac.hp = Math.min(ac.maxHp, ac.hp + 45 * dt);
              syncVehicleHud(ac.kind === "jet" ? "Fighter Jet" : "Helicopter", ac.hp, ac.maxHp);
            }
          }
          break;
        }
      }
      const roundedFuel = Math.round(runtime.jetpackFuel);
      if (roundedFuel !== Math.round(store.jetpackFuel) || runtime.jetpackActive !== store.jetpackActive) {
        set({ jetpackFuel: runtime.jetpackFuel, jetpackActive: runtime.jetpackActive });
      }
    }
    const clearVehicleHud = () => {
      const cur = useGameStore.getState();
      if (cur.vehicleName !== null || cur.vehicleHp > 0 || cur.vehicleMaxHp > 0) {
        set({ vehicleName: null, vehicleHp: 0, vehicleMaxHp: 0 });
      }
    };
    const syncVehicleHud = (name: string, hp: number, maxHp: number) => {
      const cur = useGameStore.getState();
      if (cur.vehicleName !== name || cur.vehicleHp !== hp || cur.vehicleMaxHp !== maxHp) {
        set({ vehicleName: name, vehicleHp: hp, vehicleMaxHp: maxHp });
      }
    };
    const tryOnlyVehicleHopOrStay = (
      curKind: "car" | "tank" | "mech" | "aircraft" | "hydrofoil" | "ironman" | "sub" | "vessel" | "moored" | "transit" | "train",
      curId: number,
      cx: number,
      cy: number,
      cz: number,
    ): boolean => {
      if (!store.onlyVehiclesMode) return false;
      let bestKind: "car" | "tank" | "mech" | "aircraft" | "hydrofoil" | "ironman" | "sub" | "vessel" | null = null;
      let bestId = -1;
      let bestDist = 22;
      for (const bm of runtime.mechs) {
        if (bm.destroyed || bm.pilotBotId !== null || (curKind === "mech" && curId === bm.id)) continue;
        if (Math.abs(bm.y - cy) > 18) continue;
        const d = Math.hypot(bm.x - cx, bm.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "mech"; bestId = bm.id; }
      }
      for (const im of runtime.ironMen) {
        if (im.locked || im.mounted || im.pilotBotId !== null || (curKind === "ironman" && curId === im.id)) continue;
        if (Math.abs(im.y - cy) > 18) continue;
        const d = Math.hypot(im.x - cx, im.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "ironman"; bestId = im.id; }
      }
      for (const tk of runtime.tanks) {
        if (tk.destroyed || tk.driverBotId !== null || (curKind === "tank" && curId === tk.id)) continue;
        if (Math.abs(tk.y - cy) > 18) continue;
        const d = Math.hypot(tk.x - cx, tk.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "tank"; bestId = tk.id; }
      }
      for (const ac of runtime.aircraft) {
        if (ac.destroyed || ac.pilotBotId !== null || (curKind === "aircraft" && curId === ac.id)) continue;
        if (Math.abs(ac.y - cy) > 18) continue;
        const d = Math.hypot(ac.x - cx, ac.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "aircraft"; bestId = ac.id; }
      }
      for (const hf of navalFleet.hydrofoils) {
        if (hf.destroyed || hf.pilotBotId !== null || (curKind === "hydrofoil" && curId === hf.id)) continue;
        if (Math.abs(hf.y - cy) > 18) continue;
        const d = Math.hypot(hf.x - cx, hf.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "hydrofoil"; bestId = hf.id; }
      }
      for (const car of runtime.vehicles) {
        if (car.destroyed || car.botDriver !== null || (curKind === "car" && curId === car.id)) continue;
        if (Math.abs(car.y - cy) > 18) continue;
        const d = Math.hypot(car.x - cx, car.z - cz);
        if (d < bestDist) { bestDist = d; bestKind = "car"; bestId = car.id; }
      }
      if (currentMap === "naval") {
        for (const sb of navalFleet.submarines) {
          if (sb.pilotBotId !== null || (curKind === "sub" && curId === sb.id)) continue;
          const d = Math.hypot(sb.x - cx, sb.z - cz);
          if (d < bestDist) { bestDist = d; bestKind = "sub"; bestId = sb.id; }
        }
        for (const vs of navalFleet.vessels) {
          if (vs.pilotBotId !== null || (curKind === "vessel" && curId === vs.id)) continue;
          const d = Math.hypot(vs.x - cx, vs.z - cz);
          if (d < bestDist) { bestDist = d; bestKind = "vessel"; bestId = vs.id; }
        }
      }
      if (!bestKind || bestId < 0) {
        store.pushFeed("🚫 No on-foot in Only Vehicles! Drive near another ride & press E (or press M) to swap!");
        return true;
      }
      runtime.driving = -1; runtime.tank = -1; runtime.mech = -1; runtime.piloting = -1; runtime.hydrofoil = -1;
      runtime.sub = -1; runtime.vessel = -1; runtime.mooredShip = -1; runtime.riding = -1; runtime.ridingTrain = -1;
      exitIronManState();
      clearVehicleHud();
      if (bestKind === "mech") {
        const bm = runtime.mechs[bestId]!;
        runtime.mech = bestId; sound.vehicleMount("ironman");
        pos.set(bm.x, bm.y, bm.z); height.current = bm.y; look.yaw = bm.yaw;
        store.pushFeed(`Swapped to ${bm.name}!`);
      } else if (bestKind === "ironman") {
        const im = runtime.ironMen[bestId]!;
        im.mounted = true; runtime.ironManIdx = bestId; runtime.ironMan = im; runtime.ironManMounted = true;
        sound.vehicleMount("ironman");
        pos.set(im.x, im.y, im.z); height.current = im.y; look.yaw = im.yaw;
        set({ inIronMan: true, ironManInvisible: im.invisible, ironManMach40: im.mach40, ironManPoison: im.poisonAura, ironManShield: im.unlimitedShield, dynamiteSelected: false });
        store.pushFeed(`Swapped to ${im.name}!`);
      } else if (bestKind === "tank") {
        const tk = runtime.tanks[bestId]!;
        runtime.tank = bestId; sound.vehicleMount("tank");
        pos.set(tk.x, tk.y, tk.z); height.current = tk.y; look.yaw = tk.turretYaw;
        store.pushFeed(`Swapped to ${tk.name}!`);
      } else if (bestKind === "aircraft") {
        const ac = runtime.aircraft[bestId]!;
        runtime.piloting = bestId; sound.vehicleMount(ac.kind === "jet" ? "jet" : "heli");
        pos.set(ac.x, ac.y, ac.z); height.current = ac.y; look.yaw = ac.yaw;
        store.pushFeed(`Swapped to ${ac.kind === "jet" ? "Fighter Jet" : "Helicopter"} ${bestId + 1}!`);
      } else if (bestKind === "hydrofoil") {
        const hf = navalFleet.hydrofoils[bestId]!;
        runtime.hydrofoil = bestId; sound.vehicleMount("jet");
        pos.set(hf.x, hf.y, hf.z); height.current = hf.y; look.yaw = hf.yaw;
        store.pushFeed(`Swapped to ${hf.name}!`);
      } else if (bestKind === "sub") {
        const sb = navalFleet.submarines[bestId]!;
        runtime.sub = bestId; sound.vehicleMount("sub");
        pos.set(sb.x, sb.y, sb.z); height.current = sb.y; look.yaw = sb.yaw;
        store.pushFeed(`Swapped to ${sb.name}!`);
      } else if (bestKind === "vessel") {
        const vs = navalFleet.vessels[bestId]!;
        runtime.vessel = bestId; sound.vehicleMount("ship");
        pos.set(vs.x, vs.y + vs.deckY, vs.z); height.current = vs.y + vs.deckY; look.yaw = vs.yaw;
        store.pushFeed(`Swapped to ${vs.name}!`);
      } else {
        const car = runtime.vehicles[bestId]!;
        runtime.driving = bestId; sound.vehicleMount("car");
        pos.set(car.x, car.y, car.z); height.current = car.y; look.yaw = car.yaw;
        store.pushFeed(`Swapped to Car ${bestId + 1}!`);
      }
      return true;
    };

    const cancelActions = () => {
      reloadT.current = 0;
      useT.current = 0;
      set({ reloading: false, using: null });
    };

    const collectStarCoresNear = (px: number, py: number, pz: number, range = 3.6) => {
      for (const sc of runtime.starCores) {
        if (sc.collected) continue;
        if (Math.hypot(sc.x - px, sc.z - pz) < range && Math.abs(sc.y - py) < 5.5) {
          sc.collected = true;
          runtime.starVersion++;
          sound.chestOpen();
          sound.supplyDropSignal();
          const cur = useGameStore.getState();
          cur.addCredits(100);
          set({
            shield: Math.min(100, cur.shield + 50),
            ammo: {
              ...cur.ammo,
              swarm: cur.ammo.swarm + 12,
              railgun: cur.ammo.railgun + 6,
              rpg: cur.ammo.rpg + 4,
            },
          });
          cur.pushFeed("⭐ Collected Star-Core Crater (+100 Cr, +50 Shield & Heavy Ammo)!");
        }
      }
    };

    const findNearbyLoot = (px: number, py: number, pz: number, rangeBoost = 0) => {
      const yTol = 4.5 + rangeBoost;
      const nearOmega = runtime.omegaChests.find(
        (oc) => !oc.opened && Math.abs(oc.y - py) <= yTol && Math.hypot(oc.x - px, oc.z - pz) < 4.5 + rangeBoost,
      ) ?? null;

      let nearDrop: SupplyDrop | null = null;
      let ndDrop = 3.4 + rangeBoost;
      for (const sd of runtime.supplyDrops) {
        if (sd.opened || !sd.landed || Math.abs(sd.y - py) > 3.2 + rangeBoost) continue;
        const d = Math.hypot(sd.x - px, sd.z - pz);
        if (d < ndDrop) {
          ndDrop = d;
          nearDrop = sd;
        }
      }

      let near: Chest | null = null;
      let nd = 2.8 + rangeBoost;
      for (const c of runtime.chests) {
        if (c.opened || Math.abs(c.y - py) > 2 + rangeBoost) continue;
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d < nd) {
          nd = d;
          near = c;
        }
      }
      return { nearOmega, nearDrop, near };
    };

    const openLootTarget = (loot: { nearOmega: (typeof runtime.omegaChests)[number] | null; nearDrop: SupplyDrop | null; near: Chest | null }) => {
      if (loot.nearOmega) {
        sound.chestOpen();
        sound.supplyDropSignal();
        loot.nearOmega.opened = true;
        runtime.omegaChestVersion++;
        cancelActions();
        const cur = useGameStore.getState();
        cur.grantSpecialWeapon("blackhole", "Omega Chest");
        cur.grantSpecialWeapon("omegaLaser", "Omega Chest");
        cur.grantSpecialWeapon("katana", "Omega Chest");
        cur.grantSpecialWeapon("swarm", "Omega Chest");
        cur.addCredits(200);
        cur.addMaterials(90);
        runtime.jetpackFuel = JETPACK_MAX_FUEL;
        set({ health: 100, shield: 100, jetpackFuel: JETPACK_MAX_FUEL });
      } else if (loot.nearDrop) {
        sound.chestOpen();
        sound.supplyDropSignal();
        loot.nearDrop.opened = true;
        runtime.supplyDrops = runtime.supplyDrops.filter((d) => !d.opened);
        runtime.supplyDropVersion++;
        cancelActions();
        const cur = useGameStore.getState();
        cur.grantSpecialWeapon(loot.nearDrop.reward, `Supply Drop #${loot.nearDrop.id}`);
        cur.addMaterials(45);
        const curAfter = useGameStore.getState();
        runtime.jetpackFuel = JETPACK_MAX_FUEL;
        set({
          shield: Math.min(100, curAfter.shield + 50),
          potions: { shield: curAfter.potions.shield + 2, med: curAfter.potions.med + 1 },
          jetpackFuel: JETPACK_MAX_FUEL,
          supplyDropsActive: runtime.supplyDrops.length,
        });
      } else if (loot.near) {
        sound.chestOpen();
        loot.near.opened = true;
        runtime.chestVersion++;
        const cur = useGameStore.getState();
        if (cur.battleMode === "gungame") {
          const curKind = cur.slots[cur.slot]?.kind;
          const ammo = { ...cur.ammo };
          if (curKind) ammo[curKind] = Math.max(ammo[curKind], WEAPONS[curKind].mag * 5);
          const potions = { shield: cur.potions.shield + 1, med: cur.potions.med + 1 };
          set({ ammo, potions, shield: Math.min(100, cur.shield + 25) });
          cur.addMaterials(35);
          cur.pushFeed("🔫 Gun Game Chest: +Ammo, +Shield Potions & +35 Mats (Kills upgrade gun)");
        } else {
          const res = chestLoot(cur.slots, cur.slot);
          if (res.slots[cur.slot] !== cur.slots[cur.slot]) cancelActions();
          const ammo = { ...cur.ammo };
          if (res.ammoKind) ammo[res.ammoKind] += WEAPONS[res.ammoKind].mag * 2;
          const potions = { ...cur.potions };
          const extras: string[] = [];
          const maxed = res.text.startsWith("Loadout maxed");
          if (maxed || Math.random() < 0.6) { potions.shield++; extras.push("Shield Potion"); }
          if (maxed || Math.random() < 0.3) { potions.med++; extras.push("Medkit"); }
          set({ slots: res.slots, ammo, potions });
          cur.addMaterials(25);
          cur.pushFeed(`Chest: ${res.text}${extras.length ? " + " + extras.join(" + ") : ""} (+25 Mats)`);
        }
      }
      cur.completeTutorialAction("loot");
    };

    const carrierDeckFloorAt = (cx: number, cz: number, curY: number): number | null => {
      const scDeck = runtime.skyCarrier;
      if (!scDeck.active) return null;
      const deck = scDeck.y + scDeck.deckY;
      if (curY < deck - 2.6 || curY > deck + 8) return null;
      const c = Math.cos(scDeck.yaw);
      const sn = Math.sin(scDeck.yaw);
      const rx = cx - scDeck.x;
      const rz = cz - scDeck.z;
      const lx = rx * c - rz * sn;
      const lz = rx * sn + rz * c;
      if (Math.abs(lx) <= scDeck.deckW / 2 && Math.abs(lz) <= scDeck.deckL / 2) return deck;
      return null;
    };

    const isNearCarrierVault = (px: number, py: number, pz: number, range = 9) => {
      const sc = runtime.skyCarrier;
      if (!sc.active || sc.vaultOpened) return false;
      const scScale = sc.scale || 1;
      const vx = sc.x + Math.sin(sc.yaw) * 30 * scScale;
      const vz = sc.z + Math.cos(sc.yaw) * 30 * scScale;
      const maxRange = range * Math.min(1.6, scScale);
      return Math.hypot(vx - px, vz - pz) <= maxRange && Math.abs(sc.y + sc.deckY + 2 * scScale - py) <= maxRange;
    };

    const applyVehicleLoot = (basePrompt: string | null, rangeBoost = 4.5) => {
      collectStarCoresNear(pos.x, height.current, pos.z, 3.6 + rangeBoost);
      const loot = findNearbyLoot(pos.x, height.current, pos.z, rangeBoost);
      const nearVault = isNearCarrierVault(pos.x, height.current, pos.z, 7.5 + rangeBoost);
      const isHeistAny = store.battleMode === "heist" || store.battleMode === "heist_tutorial";
      if (pressed.has("KeyF")) {
        if (nearVault) {
          if (isHeistAny && !runtime.skyCarrier.vaultShielded) drillLatched.current = true;
          else openSkyCarrierVault();
        }
        else if (loot.nearOmega || loot.nearDrop || loot.near) openLootTarget(loot);
      }
      const lootHint = nearVault
        ? isHeistAny
          ? runtime.skyCarrier.vaultShielded
            ? " · 🛡 Vault Shielded (Destroy AA Turrets!)"
            : runtime.skyCarrier.drillProgress > 0
              ? ` · 🚨 Drilling Vault (${Math.round(runtime.skyCarrier.drillProgress)}%)`
              : " · Press F to Drill Vault!"
          : " · Press F to breach Sky-Dreadnought Vault!"
        : loot.nearOmega
          ? " · Press F to open OMEGA CHEST!"
          : loot.nearDrop
            ? " · Press F to open Supply Drop!"
            : loot.near
              ? " · Press F to open chest!"
              : "";
      const nextPrompt = basePrompt ? `${basePrompt}${lootHint}` : lootHint ? lootHint.slice(3) : null;
      if (store.prompt !== nextPrompt) set({ prompt: nextPrompt });
    };

    if (phase === "bus" || phase === "dive" || phase === "playing") runtime.clock += dt;
    const prevCars = trainCars.map((c) => ({ ...c }));
    updateTrain(phase === "menu" ? clock.elapsedTime : runtime.clock);
    updateTransit(runtime.transit, phase === "menu" ? clock.elapsedTime : runtime.clock);
    updateSkyCarrier(phase === "menu" ? clock.elapsedTime : runtime.clock);
    if (phase === "playing" && store.battleMode !== "amongus") {
      if (pressed.has("KeyG") && store.vehPerksUnlocked) activateVehicleShield();
      if (pressed.has("KeyH") && store.vehPerksUnlocked) activateVehicleTurbo();
      if (pressed.has("KeyZ")) placePlayerBuild("wall");
      if (pressed.has("KeyX") && !store.tpRequest) placePlayerBuild("ramp");
      if (pressed.has("KeyK")) placePlayerBuild("pod");
      if (store.battleMode === "tutorial") {
        if (store.tutorialStep === 0) store.completeTutorialAction("bus_drop");
        if (store.tutorialStep === 2 && runtime.jetpackActive) store.completeTutorialAction("jetpack");
        if (
          store.tutorialStep === 9 &&
          (runtime.driving >= 0 || runtime.tank >= 0 || runtime.mech >= 0 || runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.ironManMounted || runtime.sub >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 || runtime.riding >= 0 || runtime.ridingTrain >= 0)
        ) {
          store.completeTutorialAction("vehicle");
        }
      }
      if (store.battleMode === "heist" || store.battleMode === "heist_tutorial") {
        const scDeck = runtime.skyCarrier;
        if (store.battleMode === "heist_tutorial" && store.tutorialStep === 0 && scDeck.active && Math.abs(pos.x - scDeck.x) <= scDeck.deckW / 2 && Math.abs(pos.z - scDeck.z) <= scDeck.deckL / 2 && height.current >= scDeck.y + scDeck.deckY - 2) {
          store.completeTutorialAction("drop_deck");
        }
        const nearVaultAny = isNearCarrierVault(pos.x, height.current, pos.z, 10.5);
        if (!nearVaultAny || scDeck.vaultOpened || scDeck.vaultShielded) drillLatched.current = false;
        tickVaultDrill(dt, nearVaultAny && (drillLatched.current || keys.has("KeyF")));
        if (scDeck.active && scDeck.laserGates.length > 0 && Math.abs(height.current - (scDeck.y + scDeck.deckY)) <= 3.5) {
          laserTick.current = Math.max(0, laserTick.current - dt);
          if (laserTick.current <= 0) {
            for (const gate of scDeck.laserGates) {
              if (isHeistLaserGateActive(gate, runtime.clock) && Math.abs(pos.x - scDeck.x) <= gate.xSpan / 2 + 0.4 && Math.abs(pos.z - (scDeck.z + gate.z)) <= 1.2) {
                laserTick.current = 0.48;
                addCameraShake(0.35);
                store.damage(store.battleMode === "heist_tutorial" ? 6 : 14);
                store.pushFeed("⚡ LASER SECURITY GRID! Wait for the pulse gap or flank via side bunkers!");
                break;
              }
            }
          }
        }
      } else {
        drillLatched.current = false;
      }
      const shLeft = Math.max(0, Math.ceil(runtime.vehShieldUntil - runtime.clock));
      const shCd = Math.max(0, Math.ceil(runtime.vehShieldCdUntil - runtime.clock));
      const tbLeft = Math.max(0, Math.ceil(runtime.vehTurboUntil - runtime.clock));
      const tbCd = Math.max(0, Math.ceil(runtime.vehTurboCdUntil - runtime.clock));
      if (store.vehShieldLeft !== shLeft || store.vehShieldCd !== shCd || store.vehTurboLeft !== tbLeft || store.vehTurboCd !== tbCd) {
        set({ vehShieldLeft: shLeft, vehShieldCd: shCd, vehTurboLeft: tbLeft, vehTurboCd: tbCd });
      }
      if (runtime.clock < runtime.vehTurboUntil && (runtime.driving >= 0 || runtime.tank >= 0 || runtime.mech >= 0 || runtime.hydrofoil >= 0)) {
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
          const d = Math.hypot(bot.pos.x - pos.x, bot.pos.z - pos.z);
          if (d < 4.8 && Math.abs(bot.pos.y - height.current) < 4.5) {
            if (hurtBot(bot, 190)) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader });
          }
        }
      }
    }
    if (keys.size > 0 || mouse.clicked || mouse.firing) sound.unlock();

    const naval = currentMap === "naval";
    const mega = currentMap === "mega";
    const sky = currentMap === "sky";
    const audioActive = phase === "bus" || phase === "dive" || phase === "playing";
    let audioMode: ContinuousAudioState["mode"] = "foot";
    let audioSpeed = 0;
    let audioAfterburner = false;
    let audioAirborne = false;
    if (!audioActive) {
      audioMode = "menu";
    } else if (phase === "bus") {
      audioMode = "bus";
      audioSpeed = 55;
    } else if (phase === "dive") {
      audioMode = runtime.gliding ? "glide" : "dive";
      audioSpeed = runtime.gliding ? 18 : 36;
    } else if (runtime.hydrofoil >= 0 && navalFleet.hydrofoils[runtime.hydrofoil]) {
      const hf = navalFleet.hydrofoils[runtime.hydrofoil]!;
      audioMode = "hydrofoil";
      audioSpeed = hf.speed;
      audioAfterburner = keys.has("ShiftLeft") || keys.has("ShiftRight");
      audioAirborne = hf.airborne;
    } else if (runtime.ironManMounted) {
      audioMode = "ironman";
      audioSpeed = runtime.ironMan.speed;
      audioAfterburner = runtime.ironMan.mach40;
      audioAirborne = true;
    } else if (runtime.piloting >= 0 && runtime.aircraft[runtime.piloting]) {
      const ac = runtime.aircraft[runtime.piloting]!;
      audioMode = ac.kind === "jet" ? "jet" : "heli";
      audioSpeed = ac.speed;
      audioAfterburner = keys.has("ShiftLeft") || keys.has("ShiftRight");
      audioAirborne = true;
    } else if (runtime.sub >= 0 && navalFleet.submarines[runtime.sub]) {
      audioMode = "sub";
      audioSpeed = navalFleet.submarines[runtime.sub]!.speed;
    } else if (runtime.vessel >= 0 && navalFleet.vessels[runtime.vessel]) {
      audioMode = "ship";
      audioSpeed = navalFleet.vessels[runtime.vessel]!.speed;
    } else if (runtime.mooredShip >= 0 && ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]) {
      audioMode = "ship";
      audioSpeed = ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]!.speed;
    } else if (runtime.mech >= 0 && runtime.mechs[runtime.mech]) {
      audioMode = "ironman";
      audioSpeed = runtime.mechs[runtime.mech]!.speed;
    } else if (runtime.tank >= 0 && runtime.tanks[runtime.tank]) {
      audioMode = "tank";
      audioSpeed = runtime.tanks[runtime.tank]!.speed;
    } else if (runtime.driving >= 0 && runtime.vehicles[runtime.driving]) {
      audioMode = "car";
      audioSpeed = runtime.vehicles[runtime.driving]!.speed;
    } else if (runtime.riding >= 0) {
      audioMode = "busRide";
      audioSpeed = 14;
    } else if (runtime.ridingTrain >= 0) {
      audioMode = "train";
      audioSpeed = 28;
    } else if (runtime.jetpackActive && runtime.jetpackFuel > 0) {
      audioMode = "jetpack";
      audioSpeed = (keys.has("KeyW") || keys.has("KeyS") || keys.has("KeyA") || keys.has("KeyD")) ? JETPACK_SPEED : 16;
      audioAfterburner = true;
      audioAirborne = true;
    }
    sound.updateContinuous({
      active: audioActive,
      mode: audioMode,
      speed: audioSpeed,
      afterburner: audioAfterburner,
      airborne: audioAirborne,
      naval,
    });

    if (naval) {
      updateNavalFleet(phase === "menu" ? clock.elapsedTime : runtime.clock, runtime.sub, runtime.vessel);
    }
    runtime.missileCd -= dt;
    if (naval || navalFleet.missiles.length > 0) {
      const ms = navalFleet.missiles;
      for (let i = ms.length - 1; i >= 0; i--) {
        const m = ms[i]!;
        MUZ.set(m.x, m.y, m.z);
        m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; m.life -= dt;
        HIT.set(m.x, m.y, m.z);
        addTracer(MUZ, HIT, false);
        const shooterAllyId = allyIdFromTag(m.shooterBotId);
        const isAllyMissile = shooterAllyId !== null;
        const isBotMissile = !isAllyMissile && m.shooterBotId !== undefined && m.shooterBotId !== null;
        let boom = m.life <= 0 || collides(m.x, m.z, 0.3, m.y - 1);
        const shooterTeam = attackerTeamForTag(m.shooterBotId);
        for (const b of runtime.bots) {
          if (!b.alive || b.id === m.shooterBotId || !isHostileToBot(b, shooterTeam)) continue;
          if (Math.hypot(b.pos.x - m.x, b.pos.y + 1 - m.y, b.pos.z - m.z) < 14) {
            boom = true;
            if (!isBotMissile) {
              sound.hitmarker(false);
              store.markHit();
              store.recordDamageDealt(450);
            }
            if (hurtBot(b, isBotMissile ? 240 : isAllyMissile ? 340 : 9999)) {
              if (!isBotMissile && !isAllyMissile) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
              else if (isAllyMissile) {
                const ally = runtime.allies[shooterAllyId!];
                store.pushFeed(`✚ ${ally?.name ?? "Ally"} missile-struck ${b.name}`);
                useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
              } else {
                store.pushFeed(`${runtime.bots[m.shooterBotId!]?.name ?? "Bot"} missile-struck ${b.name}`);
              }
            }
          }
        }
        if (!isAllyMissile && (!shooterTeam || shooterTeam !== store.playerTeam)) {
          for (const ally of runtime.allies) {
            if (!ally.alive) continue;
            if (Math.hypot(ally.pos.x - m.x, ally.pos.y + 1 - m.y, ally.pos.z - m.z) < 14) {
              boom = true;
              hurtAlly(ally, isBotMissile ? 140 : 180, isBotMissile ? runtime.bots[m.shooterBotId!]?.name : "you");
            }
          }
        }
        if (isBotMissile && phase === "playing" && (!shooterTeam || shooterTeam !== store.playerTeam)) {
          const dp = Math.hypot(pos.x - m.x, height.current + 1 - m.y, pos.z - m.z);
          if (dp < 11) {
            boom = true;
            if (runtime.tank >= 0) damageVehicle("tank", runtime.tank, 140, false);
            else if (runtime.hydrofoil >= 0) damageVehicle("hydrofoil", runtime.hydrofoil, 120, false);
            else if (runtime.piloting >= 0) damageVehicle("aircraft", runtime.piloting, 130, false);
            else if (runtime.driving >= 0) damageVehicle("car", runtime.driving, 130, false);
            else store.damage(42);
          }
        }
        for (const v of runtime.vehicles) {
          if (!v.destroyed && Math.hypot(v.x - m.x, v.y + 1 - m.y, v.z - m.z) < 9) {
            boom = true;
            damageVehicle("car", v.id, 300, !isBotMissile);
          }
        }
        for (const tk of runtime.tanks) {
          if (!tk.destroyed && Math.hypot(tk.x - m.x, tk.y + 1.5 - m.y, tk.z - m.z) < 10) {
            boom = true;
            damageVehicle("tank", tk.id, 300, !isBotMissile);
          }
        }
        if (runtime.titanMech.active && !runtime.titanMech.defeated && m.shooterBotId !== -1) {
          if (distToGalactus(m.x, m.y, m.z) < 16) {
            boom = true;
            if (!isBotMissile) {
              sound.hitmarker(true);
              store.markHit();
            }
            hurtTitanMech(isBotMissile ? 140 : 420, !isBotMissile);
          }
        }
        for (const d of runtime.dynamites) {
          if (d.exploded) continue;
          if (Math.hypot(d.x - m.x, d.y + 0.35 - m.y, d.z - m.z) < 12) {
            boom = true;
            detonateDynamite(d, m.shooterBotId ?? null, pos, height.current, true, phase === "playing");
            break;
          }
        }
        if (boom) {
          if (m.life > 0) sound.explosion("missile", Math.hypot(m.x - pos.x, m.z - pos.z));
          ms.splice(i, 1);
        }
      }
    }

    // ---- tank cannon shells in flight ----------------------------
    for (let i = runtime.shells.length - 1; i >= 0; i--) {
      const s = runtime.shells[i]!;
      MUZ.set(s.x, s.y, s.z);
      s.vy -= 4.5 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.life -= dt;
      HIT.set(s.x, s.y, s.z);
      addTracer(MUZ, HIT, s.shooterBotId !== null);
      const deckSg = carrierDeckFloorAt(s.x, s.z, s.y + 1.5);
      const sg = Math.max(groundAt(s.x, s.z, s.y + 1), deckSg ?? -999);
      let detonate = s.life <= 0 || s.y <= sg || collides(s.x, s.z, 0.35, s.y - 0.5);
      if (!detonate && runtime.skyCarrier.active && (s.shooterBotId === null || allyIdFromTag(s.shooterBotId) !== null)) {
        const scS = runtime.skyCarrier;
        for (const tur of scS.aaTurrets) {
          if (!tur.destroyed && Math.hypot(scS.x + tur.lx - s.x, scS.y + scS.deckY + 3.5 - s.y, scS.z + tur.lz - s.z) < 4.5) {
            detonate = true;
            break;
          }
        }
        if (!detonate && !scS.vaultOpened) {
          const scScale = scS.scale || 1;
          const vx = scS.x + Math.sin(scS.yaw) * 30 * scScale;
          const vz = scS.z + Math.cos(scS.yaw) * 30 * scScale;
          if (Math.hypot(vx - s.x, scS.y + 6.2 * scScale - s.y, vz - s.z) < 5.5 * scScale) detonate = true;
        }
      }
      if (!detonate && s.shooterBotId !== null && runtime.tank < 0) {
        if (Math.hypot(pos.x - s.x, height.current + 1 - s.y, pos.z - s.z) < 2.8) detonate = true;
      }
      if (!detonate) {
        const shellTeam = attackerTeamForTag(s.shooterBotId);
        for (const b of runtime.bots) {
          if (!b.alive || b.id === s.shooterBotId || !isHostileToBot(b, shellTeam)) continue;
          if (Math.hypot(b.pos.x - s.x, b.pos.y + 1 - s.y, b.pos.z - s.z) < 3.2) {
            detonate = true;
            break;
          }
        }
      }
      if (!detonate && runtime.titanMech.active && !runtime.titanMech.defeated) {
        if (distToGalactus(s.x, s.y, s.z) < 6) detonate = true;
      }
      if (!detonate) {
        for (const d of runtime.dynamites) {
          if (d.exploded) continue;
          if (Math.hypot(d.x - s.x, d.y + 0.35 - s.y, d.z - s.z) < 4.5) {
            detonate = true;
            break;
          }
        }
      }
      if (detonate) {
        runtime.shellBlasts.push({ x: s.x, y: Math.max(sg, s.y), z: s.z, life: 0.55 });
        sound.explosion("missile", Math.hypot(s.x - pos.x, s.z - pos.z));
        for (const d of runtime.dynamites) {
          if (d.exploded) continue;
          if (Math.hypot(d.x - s.x, d.y - s.y, d.z - s.z) <= 10) {
            detonateDynamite(d, s.shooterBotId, pos, height.current, runtime.tank >= 0, phase === "playing");
            break;
          }
        }
        const shooterAllyId = allyIdFromTag(s.shooterBotId);
        const isAllyShell = shooterAllyId !== null;
        const isPlayerShell = s.shooterBotId === null;
        let hitEnemy = false;
        const shellTeam = attackerTeamForTag(s.shooterBotId);
        for (const b of runtime.bots) {
          if (!b.alive || b.id === s.shooterBotId || !isHostileToBot(b, shellTeam)) continue;
          if (Math.hypot(b.pos.x - s.x, b.pos.y + 1 - s.y, b.pos.z - s.z) < 7) {
            hitEnemy = true;
            if (isPlayerShell || isAllyShell) store.recordDamageDealt(160);
            if (hurtBot(b, 160)) {
              if (isPlayerShell) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
              else if (isAllyShell) {
                const ally = runtime.allies[shooterAllyId!];
                store.pushFeed(`✚ ${ally?.name ?? "Ally"} blasted ${b.name}`);
                useGameStore.setState({ kills: useGameStore.getState().kills + 1 });
              } else {
                const shooter = runtime.bots[s.shooterBotId!];
                store.pushFeed(`${shooter?.name ?? "Tank"} blasted ${b.name}`);
              }
            }
          }
        }
        for (const c of runtime.vehicles) {
          if (!c.destroyed && Math.hypot(c.x - s.x, c.y + 1 - s.y, c.z - s.z) < 7.5) {
            damageVehicle("car", c.id, 240, isPlayerShell || isAllyShell);
          }
        }
        for (const tk of runtime.tanks) {
          if (!tk.destroyed && !(isPlayerShell && runtime.tank === tk.id) && Math.hypot(tk.x - s.x, tk.y + 1.5 - s.y, tk.z - s.z) < 8) {
            if (tk.driverBotId !== s.shooterBotId) damageVehicle("tank", tk.id, 260, isPlayerShell || isAllyShell);
          }
        }
        for (const hf of navalFleet.hydrofoils) {
          if (!hf.destroyed && Math.hypot(hf.x - s.x, hf.y + 1 - s.y, hf.z - s.z) < 8) {
            damageVehicle("hydrofoil", hf.id, 260, isPlayerShell || isAllyShell);
          }
        }
        for (const ac of runtime.aircraft) {
          if (!ac.destroyed && Math.hypot(ac.x - s.x, ac.y + 1 - s.y, ac.z - s.z) < 8) {
            damageVehicle("aircraft", ac.id, 260, isPlayerShell || isAllyShell);
          }
        }
        if ((isPlayerShell || isAllyShell) && runtime.skyCarrier.active) {
          const scS = runtime.skyCarrier;
          for (const tur of scS.aaTurrets) {
            if (!tur.destroyed && Math.hypot(scS.x + tur.lx - s.x, scS.y + scS.deckY + 3.5 - s.y, scS.z + tur.lz - s.z) < 10) {
              damageCarrierTurret(tur.id, 320);
              hitEnemy = true;
            }
          }
          if (!scS.vaultOpened) {
            const scScale = scS.scale || 1;
            const vx = scS.x + Math.sin(scS.yaw) * 30 * scScale;
            const vz = scS.z + Math.cos(scS.yaw) * 30 * scScale;
            if (Math.hypot(vx - s.x, scS.y + 6.2 * scScale - s.y, vz - s.z) < 12 * scScale) {
              damageSkyCarrierVault(320);
              hitEnemy = true;
            }
          }
        }
        if (runtime.titanMech.active && !runtime.titanMech.defeated) {
          if (distToGalactus(s.x, s.y, s.z) < 14) {
            hitEnemy = true;
            hurtTitanMech(isPlayerShell ? 320 : 120, isPlayerShell || isAllyShell);
          }
        }
        if (!isAllyShell && (!shellTeam || shellTeam !== store.playerTeam)) {
          damageAlliesInRadius(s.x, s.y, s.z, 7, 135, isPlayerShell ? "you" : runtime.bots[s.shooterBotId!]?.name);
        }
        if (isPlayerShell && hitEnemy) {
          sound.hitmarker(false);
          store.markHit();
        }
        if (!isPlayerShell && !isAllyShell && phase === "playing" && (!shellTeam || shellTeam !== store.playerTeam)) {
          const dp = Math.hypot(pos.x - s.x, height.current + 1 - s.y, pos.z - s.z);
          if (dp < 6.5 && runtime.tank < 0) store.damage(Math.round(45 * (1 - dp / 7)));
        }
        runtime.shells.splice(i, 1);
      }
    }
    for (let i = runtime.shellBlasts.length - 1; i >= 0; i--) {
      runtime.shellBlasts[i]!.life -= dt;
      if (runtime.shellBlasts[i]!.life <= 0) runtime.shellBlasts.splice(i, 1);
    }
    for (let i = runtime.dynamiteBlasts.length - 1; i >= 0; i--) {
      runtime.dynamiteBlasts[i]!.life -= dt;
      if (runtime.dynamiteBlasts[i]!.life <= 0) runtime.dynamiteBlasts.splice(i, 1);
    }
    for (let i = runtime.debrisFx.length - 1; i >= 0; i--) {
      const df = runtime.debrisFx[i]!;
      df.vy -= GRAVITY * dt;
      df.x += df.vx * dt;
      df.y += df.vy * dt;
      df.z += df.vz * dt;
      df.rx += dt * 7;
      df.ry += dt * 5;
      const fg = groundAt(df.x, df.z, df.y + 0.5);
      if (df.y <= fg) {
        df.y = fg;
        df.vy = Math.abs(df.vy) * 0.35;
        df.vx *= 0.6;
        df.vz *= 0.6;
      }
      df.life -= dt;
      if (df.life <= 0) runtime.debrisFx.splice(i, 1);
    }

    // ---- teleport menu request -----------------------------------
    if (runtime.teleport && (phase === "playing" || phase === "dive" || phase === "bus")) {
      const t = runtime.teleport;
      runtime.teleport = null;
      if (t.alliesToMe) {
        syncAlliesToPlayer(pos.x, height.current, pos.z);
        set({ tpRequest: null });
        pressed.clear();
        mouse.clicked = false;
        return;
      }
      const dismountAllVehicles = () => {
        runtime.driving = -1;
        runtime.piloting = -1;
        runtime.riding = -1;
        runtime.ridingTrain = -1;
        runtime.sub = -1;
        runtime.vessel = -1;
        runtime.mooredShip = -1;
        runtime.hydrofoil = -1;
        runtime.tank = -1;
        exitIronManState();
        clearVehicleHud();
      };

      const teleportActiveVehicleTo = (destX: number, destY: number, destZ: number, refuel = false) => {
        runtime.ridingTrain = -1;
        runtime.riding = -1;
        if (runtime.ironManMounted) {
          const im = runtime.ironMan;
          im.x = destX;
          im.z = destZ;
          im.y = Math.max(destY, im.flying ? destY + 6 : destY);
          im.speed = 0;
          pos.set(im.x, im.y, im.z);
          height.current = im.y;
          return;
        }
        if (runtime.piloting >= 0 && runtime.aircraft[runtime.piloting]) {
          const ac = runtime.aircraft[runtime.piloting]!;
          const skyY = Math.max(destY + (ac.kind === "jet" ? 42 : 20), 22);
          ac.x = destX;
          ac.z = destZ;
          ac.y = skyY;
          ac.speed = ac.kind === "jet" ? 55 : 0;
          if (refuel) ac.hp = ac.maxHp;
          pos.set(ac.x, ac.y, ac.z);
          height.current = ac.y;
          return;
        }
        if (runtime.mech >= 0 && runtime.mechs[runtime.mech]) {
          const bm = runtime.mechs[runtime.mech]!;
          const spot = findFree(destX, destZ, 2.8, destY);
          const gy = Math.max(groundAt(spot.x, spot.z, destY + 6), 0);
          bm.x = spot.x;
          bm.z = spot.z;
          bm.y = gy;
          bm.speed = 0;
          if (refuel) bm.hp = bm.maxHp;
          pos.set(bm.x, bm.y, bm.z);
          height.current = bm.y;
          return;
        }
        if (runtime.tank >= 0 && runtime.tanks[runtime.tank]) {
          const tk = runtime.tanks[runtime.tank]!;
          const spot = findFree(destX, destZ, 2.8, destY);
          const gy = Math.max(groundAt(spot.x, spot.z, destY + 6), 0);
          tk.x = spot.x;
          tk.z = spot.z;
          tk.y = gy;
          tk.speed = 0;
          if (refuel) tk.hp = tk.maxHp;
          pos.set(tk.x, tk.y, tk.z);
          height.current = tk.y;
          return;
        }
        if (runtime.hydrofoil >= 0 && navalFleet.hydrofoils[runtime.hydrofoil]) {
          const hf = navalFleet.hydrofoils[runtime.hydrofoil]!;
          const spot = findFree(destX, destZ, 2.5, destY);
          const gy = Math.max(groundAt(spot.x, spot.z, destY + 6), 0);
          hf.x = spot.x;
          hf.z = spot.z;
          hf.y = gy + 0.85;
          hf.speed = 0;
          if (refuel) hf.hp = hf.maxHp;
          pos.set(hf.x, hf.y, hf.z);
          height.current = hf.y;
          return;
        }
        if (runtime.driving >= 0 && runtime.vehicles[runtime.driving]) {
          const v = runtime.vehicles[runtime.driving]!;
          const spot = findFree(destX, destZ, 2.4, destY);
          const gy = Math.max(groundAt(spot.x, spot.z, destY + 6), 0);
          v.x = spot.x;
          v.z = spot.z;
          v.y = gy;
          v.speed = 0;
          if (refuel) v.hp = v.maxHp;
          pos.set(v.x, v.y, v.z);
          height.current = v.y;
          return;
        }
        if (runtime.sub >= 0 && navalFleet.submarines[runtime.sub]) {
          if (groundAt(destX, destZ, 3, 2.5) <= 1.5) {
            const sb = navalFleet.submarines[runtime.sub]!;
            sb.x = destX; sb.z = destZ; sb.y = 0.8; sb.speed = 0;
            pos.set(sb.x, sb.y, sb.z);
            height.current = sb.y;
            return;
          }
          dismountAllVehicles();
          store.pushFeed("Disembarked submarine (destination is on dry land).");
        } else if (runtime.vessel >= 0 && navalFleet.vessels[runtime.vessel]) {
          if (groundAt(destX, destZ, 4, 4) <= 1.5) {
            const vs = navalFleet.vessels[runtime.vessel]!;
            vs.x = destX; vs.z = destZ; vs.speed = 0;
            pos.set(vs.x, vs.y + vs.deckY, vs.z);
            height.current = vs.y + vs.deckY;
            return;
          }
          dismountAllVehicles();
          store.pushFeed("Disembarked ship (destination is on dry land).");
        } else if (runtime.mooredShip >= 0 && ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]) {
          if (groundAt(destX, destZ, 4, 4) <= 1.5) {
            const ms = ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]!;
            ms.x = destX; ms.z = destZ; ms.speed = 0;
            pos.set(ms.x, ms.deckY, ms.z);
            height.current = ms.deckY;
            return;
          }
          dismountAllVehicles();
          store.pushFeed("Disembarked harbor ship (destination is on dry land).");
        }
        pos.set(destX, destY, destZ);
        height.current = destY;
      };

      const switchingVehicle = !!(
        t.ride ||
        t.train ||
        t.aircraft !== undefined ||
        t.sub !== undefined ||
        t.ironMan !== undefined ||
        t.tank !== undefined ||
        t.hydrofoil !== undefined ||
        t.vessel !== undefined
      );
      if (switchingVehicle) dismountAllVehicles();

      if (t.ride) {
        let best = -1, bd = Infinity;
        for (const v of runtime.transit) {
          if (v.kind !== t.ride) continue;
          const d = Math.hypot(v.x - pos.x, v.z - pos.z);
          if (d < bd) { bd = d; best = v.id; }
        }
        runtime.ridingTrain = -1;
        runtime.riding = best;
        const v = runtime.transit[best]!;
        const ty = v.y ?? 0;
        pos.set(v.x, ty, v.z);
        height.current = ty;
        look.yaw = v.yaw;
      } else if (t.aircraft !== undefined) {
        const aircraft = runtime.aircraft[t.aircraft];
        if (aircraft) {
          runtime.ridingTrain = -1;
          pos.set(aircraft.x, aircraft.y, aircraft.z);
          height.current = aircraft.y;
          look.yaw = aircraft.yaw;
        }
      } else if (t.sub !== undefined && navalFleet.submarines[t.sub]) {
        const sb = navalFleet.submarines[t.sub]!;
        clearDriverOccupant(sb.pilotBotId);
        sb.pilotBotId = null;
        runtime.ridingTrain = -1;
        runtime.sub = t.sub;
        look.yaw = sb.yaw;
        pos.set(sb.x, sb.y, sb.z);
        height.current = sb.y;
      } else if (t.ironMan !== undefined && runtime.ironMen[t.ironMan]) {
        const im = runtime.ironMen[t.ironMan]!;
        if (im.locked) {
          store.pushFeed(`${im.name} is permanently locked to its bot pilot!`);
        } else {
          clearDriverOccupant(im.pilotBotId);
          im.pilotBotId = null;
          sound.vehicleMount("ironman");
          runtime.ridingTrain = -1;
          im.mounted = true;
          runtime.ironManIdx = t.ironMan;
          runtime.ironMan = im;
          runtime.ironManMounted = true;
          look.yaw = im.yaw;
          pos.set(im.x, im.y, im.z);
          height.current = im.y;
          set({
            inIronMan: true,
            ironManInvisible: im.invisible,
            ironManMach40: im.mach40,
            ironManPoison: im.poisonAura,
            ironManShield: im.unlimitedShield,
            dynamiteSelected: false,
          });
        }
      } else if (t.mech !== undefined && runtime.mechs[t.mech]) {
        const bm = runtime.mechs[t.mech]!;
        if (!bm.destroyed) {
          clearDriverOccupant(bm.pilotBotId);
          bm.pilotBotId = null;
          runtime.ridingTrain = -1;
          sound.vehicleMount("ironman");
          runtime.mech = t.mech;
          look.yaw = bm.yaw;
          pos.set(bm.x, bm.y, bm.z);
          height.current = bm.y;
        }
      } else if (t.tank !== undefined && runtime.tanks[t.tank]) {
        const tk = runtime.tanks[t.tank]!;
        clearDriverOccupant(tk.driverBotId);
        tk.driverBotId = null;
        runtime.ridingTrain = -1;
        sound.vehicleMount("tank");
        runtime.tank = t.tank;
        look.yaw = tk.turretYaw;
        pos.set(tk.x, tk.y, tk.z);
        height.current = tk.y;
      } else if (t.hydrofoil !== undefined && navalFleet.hydrofoils[t.hydrofoil]) {
        const hf = navalFleet.hydrofoils[t.hydrofoil]!;
        clearDriverOccupant(hf.pilotBotId);
        hf.pilotBotId = null;
        runtime.ridingTrain = -1;
        runtime.hydrofoil = t.hydrofoil;
        look.yaw = hf.yaw;
        pos.set(hf.x, hf.y, hf.z);
        height.current = hf.y;
      } else if (t.vessel !== undefined && navalFleet.vessels[t.vessel]) {
        const v = navalFleet.vessels[t.vessel]!;
        clearDriverOccupant(v.pilotBotId);
        v.pilotBotId = null;
        runtime.ridingTrain = -1;
        height.current = v.y + v.deckY;
        pos.set(v.x, height.current, v.z);
        look.yaw = v.yaw;
      } else if (t.boss) {
        let bestBoss: (typeof runtime.bots)[number] | null = null;
        let bestDist = Infinity;
        for (const b of runtime.bots) {
          if (!b.alive || !b.isBoss) continue;
          const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
          if (d < bestDist) {
            bestDist = d;
            bestBoss = b;
          }
        }
        if (bestBoss) {
          const aimX = clampMap(bestBoss.pos.x + 12);
          const aimZ = clampMap(bestBoss.pos.z);
          const baseY = Math.max(groundAt(aimX, aimZ, 400), 0);
          const spot = findFree(aimX, aimZ, 0.8, baseY);
          const gy = Math.max(groundAt(spot.x, spot.z, 400), 0);
          teleportActiveVehicleTo(spot.x, gy, spot.z);
          look.yaw = Math.atan2(-(bestBoss.pos.x - pos.x), -(bestBoss.pos.z - pos.z));
          store.pushFeed(`Teleported near ${bestBoss.name}`);
        } else {
          store.pushFeed("No bosses remaining!");
        }
      } else if (t.fuelStation !== undefined && runtime.fuelStations[t.fuelStation]) {
        const fs = runtime.fuelStations[t.fuelStation]!;
        runtime.jetpackActive = false;
        runtime.jetpackFuel = JETPACK_MAX_FUEL;
        teleportActiveVehicleTo(fs.x, fs.y, fs.z, true);
        set({ jetpackFuel: JETPACK_MAX_FUEL, jetpackActive: false });
        store.pushFeed(`Teleported to ${fs.name} (Fuel & Vehicle 100%)`);
      } else if (t.supplyDrop !== undefined && runtime.supplyDrops[t.supplyDrop]) {
        const sd = runtime.supplyDrops[t.supplyDrop]!;
        const spot = findFree(sd.x + 3, sd.z, 0.8, sd.landY);
        const gy = Math.max(groundAt(spot.x, spot.z, sd.landY + 4), 0);
        teleportActiveVehicleTo(spot.x, gy, spot.z);
        store.pushFeed(`Teleported to Supply Drop #${sd.id}`);
      } else if (t.skyCarrier && runtime.skyCarrier.active) {
        const sc = runtime.skyCarrier;
        const landingZ = store.battleMode === "heist" ? sc.z - 84 : sc.z;
        teleportActiveVehicleTo(sc.x, sc.y + sc.deckY + (runtime.piloting >= 0 ? 22 : 0.4), landingZ, true);
        store.pushFeed("🛸 Teleported to Sky-Dreadnought Flight Deck!");
      } else if (t.train) {
        const lead = trainCars[0]!;
        pos.set(lead.x, TRAIN_ROOF, lead.z);
        height.current = TRAIN_ROOF;
        look.yaw = lead.yaw;
      } else {
        const nearOc = runtime.omegaChests.find((oc) => !oc.opened && Math.hypot(oc.x - t.x, oc.z - t.z) < 8);
        const destX = nearOc ? clampMap(nearOc.x + 2.5) : t.x;
        const destZ = nearOc ? clampMap(nearOc.z) : t.z;
        const gRaw = Math.max(groundAt(destX, destZ, 400), nearOc?.y ?? 0);
        const gy = sky && gRaw < 6 ? SKY_DECK_Y : gRaw;
        teleportActiveVehicleTo(destX, gy, destZ);
      }

      vy.current = 0;
      reloadT.current = 0;
      useT.current = 0;
      runtime.gliding = false;
      runtime.grapplePull = null;
      runtime.grace = Math.max(runtime.grace, 2);
      set({ phase: "playing", prompt: null, reloading: false, using: null });
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- riding inside the train passenger cabin -----------------
    if (runtime.ridingTrain >= 0) {
      const carIdx = runtime.ridingTrain;
      const pc = prevCars[carIdx]!, nc = trainCars[carIdx]!;

      let dyaw = nc.yaw - pc.yaw;
      if (dyaw > Math.PI) dyaw -= Math.PI * 2;
      if (dyaw < -Math.PI) dyaw += Math.PI * 2;
      look.yaw += dyaw;

      pos.set(nc.x, TRAIN_Y + 0.5, nc.z);
      height.current = TRAIN_Y + 0.5;
      vy.current = 0;
      runtime.view.ads = false;

      const cp = Math.cos(look.pitch);
      AIM.set(-Math.sin(look.yaw) * cp, Math.sin(look.pitch), -Math.cos(look.yaw) * cp).normalize();
      
      EYE.set(pos.x, pos.y + 1.2, pos.z);
      cam.position.copy(EYE);
      cam.lookAt(EYE.x + AIM.x, EYE.y + AIM.y, EYE.z + AIM.z);
      setFov(85);

      const promptText = "Press E to exit train";
      applyVehicleLoot(promptText, 4.5);

      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("train", carIdx, nc.x, TRAIN_Y + 0.5, nc.z)) {
        runtime.ridingTrain = -1;
        height.current = TRAIN_ROOF;
        pos.y = TRAIN_ROOF;
        set({ prompt: null });
      }

      pressed.clear();
      mouse.clicked = false;
      return;
    }

    const cp = Math.cos(look.pitch);
    AIM.set(-Math.sin(look.yaw) * cp, Math.sin(look.pitch), -Math.cos(look.yaw) * cp).normalize();
    FORWARD.set(-Math.sin(look.yaw), 0, -Math.cos(look.yaw));
    RIGHT.set(Math.cos(look.yaw), 0, -Math.sin(look.yaw));
    runtime.playerYaw = look.yaw;

    const k = keys;
    const fwd = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0);
    const strafe = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);

    // ---- menu: slow flyover ---------------------------------------
    if (phase === "menu") {
      const t = clock.elapsedTime * 0.05;
      cam.position.set(Math.cos(t) * 420, 200, Math.sin(t) * 420);
      cam.lookAt(0, 0, 0);
      setFov(70);
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- riding the battle bus -----------------------------------
    if (phase === "bus") {
      tutMoveDist.current = 0;
      if (store.onlyVehiclesMode) {
        const startMount = mountPlayerInBestVehicle(0, 0, 0, true);
        pos.set(startMount.x, startMount.y, startMount.z);
        height.current = startMount.y;
        look.yaw = startMount.yaw;
        runtime.grace = 4;
        runtime.gliding = false;
        runtime.alliesDropped = true;
        set({ phase: "playing", prompt: null });
        store.pushFeed("🚗 ONLY VEHICLES MODE · Mounted directly — no being on foot!");
        pressed.clear();
        mouse.clicked = false;
        return;
      }
      const t = runtime.clock / runtime.bus.dur;
      busPos(t, BUS);
      pos.set(BUS.x, 0, BUS.z);
      height.current = BUS_ALT - 3;
      runtime.altitude = height.current;
      cam.position.copy(BUS).addScaledVector(AIM, -26);
      cam.position.y += 6;
      cam.lookAt(BUS.x + AIM.x * 10, BUS.y + 2 + AIM.y * 10, BUS.z + AIM.z * 10);
      setFov(75);
      if (pressed.has("Space") || t >= 1) {
        sound.busDrop();
        set({ phase: "dive" });
        look.pitch = -0.9;
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- skydive + glider ----------------------------------------
    if (phase === "dive") {
      if (store.onlyVehiclesMode) {
        const diveMount = mountPlayerInBestVehicle(pos.x, height.current, pos.z, false);
        pos.set(diveMount.x, diveMount.y, diveMount.z);
        height.current = diveMount.y;
        look.yaw = diveMount.yaw;
        runtime.gliding = false;
        set({ phase: "playing", prompt: null });
        pressed.clear();
        mouse.clicked = false;
        return;
      }
      const glide = height.current < 75;
      if (glide && !wasGliding.current) sound.gliderDeploy();
      wasGliding.current = glide;
      runtime.gliding = glide;
      const diving = !glide && look.pitch < -0.6 && fwd > 0;
      const fall = glide ? 10 : diving ? 42 : 26;
      const hs = (glide ? 17 : diving ? 14 : 22) * (mega ? 2.3 : 1);
      MOVE.set(0, 0, 0).addScaledVector(FORWARD, fwd).addScaledVector(RIGHT, strafe);
      if (MOVE.lengthSq() > 0) {
        MOVE.normalize().multiplyScalar(hs * dt);
        pos.x = clampMap(pos.x + MOVE.x);
        pos.z = clampMap(pos.z + MOVE.z);
      }
      height.current -= fall * dt;
      let floorY = groundAt(pos.x, pos.z, height.current + 200);
      if (runtime.skyCarrier.active) {
        const sc = runtime.skyCarrier;
        const dx = pos.x - sc.x;
        const dz = pos.z - sc.z;
        const c = Math.cos(sc.yaw), sn = Math.sin(sc.yaw);
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (Math.abs(lx) <= sc.deckW / 2 && Math.abs(lz) <= sc.deckL / 2) {
          floorY = Math.max(floorY, sc.y + sc.deckY);
        }
      }
      const nearOcDive = runtime.omegaChests.some((oc) => !oc.opened && Math.hypot(oc.x - pos.x, oc.z - pos.z) < 7);
      if (sky && floorY < 6 && !nearOcDive && height.current <= 2.2) {
        sound.launchPad();
        height.current = 86;
        vy.current = 0;
        wasGliding.current = false;
        runtime.gliding = false;
        store.pushFeed("☁ Thermal Cloud Updraft! Redeploying above Orbital Citadel!");
      }
      runtime.altitude = Math.max(0, height.current);
      if (height.current <= floorY && !(sky && floorY < 6 && !nearOcDive)) {
        height.current = floorY;
        vy.current = 0;
        if (floorY <= 0) {
          const spot = findFree(pos.x, pos.z, 0.7);
          pos.set(spot.x, 0, spot.z);
        } else pos.y = floorY;
        sound.land(14);
        wasGliding.current = false;
        runtime.grace = 4;
        runtime.gliding = false;
        look.pitch = -0.05;
        runtime.alliesDropped = true;
        set({ phase: "playing" });
        store.completeTutorialAction("bus_drop");
        if (store.battleMode === "heist_tutorial") {
          const scDrop = runtime.skyCarrier;
          if (scDrop.active && Math.abs(pos.x - scDrop.x) <= scDrop.deckW / 2 && Math.abs(pos.z - scDrop.z) <= scDrop.deckL / 2 && height.current >= scDrop.y + scDrop.deckY - 2) {
            store.completeTutorialAction("drop_deck");
          }
        }
      }
      EYE.set(pos.x, height.current + 1.6, pos.z);
      if (glide) {
        cam.position.copy(EYE).addScaledVector(AIM, -9);
        cam.position.y += 3;
        cam.lookAt(EYE.x + AIM.x * 6, EYE.y + AIM.y * 6, EYE.z + AIM.z * 6);
      } else {
        cam.position.copy(EYE);
        cam.lookAt(EYE.x + AIM.x, EYE.y + AIM.y, EYE.z + AIM.z);
      }
      setFov(glide ? 80 : 90);
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    if (phase === "spectating") {
      const candidates: { name: string; x: number; y: number; z: number }[] = [];
      for (const a of runtime.allies) {
        if (a.alive) candidates.push({ name: `✚ ${a.name}`, x: a.pos.x, y: a.pos.y, z: a.pos.z });
      }
      if (store.battleMode === "team") {
        for (const b of runtime.bots) {
          if (b.alive && b.team === store.playerTeam) {
            candidates.push({ name: b.name, x: b.pos.x, y: b.pos.y, z: b.pos.z });
          }
        }
      }
      if (candidates.length > 0) {
        if (pressed.has("ArrowRight") || pressed.has("KeyD")) store.cycleSpectate(1);
        else if (pressed.has("ArrowLeft") || pressed.has("KeyA")) {
          useGameStore.setState({ spectateIdx: (store.spectateIdx - 1 + candidates.length) % candidates.length });
        }
        const curIdx = useGameStore.getState().spectateIdx % candidates.length;
        const tgt = candidates[curIdx]!;
        if (store.spectateLabel !== tgt.name) set({ spectateLabel: tgt.name });
        cam.position.set(tgt.x + Math.sin(look.yaw) * 8.5, tgt.y + 4.4, tgt.z + Math.cos(look.yaw) * 8.5);
        cam.lookAt(tgt.x, tgt.y + 1.5, tgt.z);
        pos.set(tgt.x, tgt.y, tgt.z);
      }
      setFov(75);
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    if (phase !== "playing") {
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    if (store.battleMode === "amongus") {
      const pActor = amongUsRuntime.actors[0];
      if (!amongUsRuntime.meeting && !amongUsRuntime.popup && pActor) {
        if (pActor.ventId === null) {
          MOVE.set(0, 0, 0).addScaledVector(FORWARD, fwd).addScaledVector(RIGHT, strafe);
          const sprinting = k.has("ShiftLeft") || k.has("ShiftRight");
          const phantomBoost = pActor.role === "phantom" && amongUsRuntime.clock < pActor.invisibleUntil ? 1.25 : 1;
          const spd = (!pActor.alive ? 9.5 : sprinting ? 8.2 : 5.8) * phantomBoost;
          if (MOVE.lengthSq() > 0) {
            MOVE.normalize().multiplyScalar(spd * dt);
            if (!pActor.alive) {
              // Ghosts glide freely through walls
              pos.x += MOVE.x;
              pos.z += MOVE.z;
            } else {
              moveWithCollision(pos, MOVE.x, MOVE.z, 0.42, 0);
            }
          }
          pActor.moving = MOVE.lengthSq() > 0.0001;
          pActor.yaw = look.yaw;
        } else {
          pActor.moving = false;
          const curVent = amongUsRuntime.vents[pActor.ventId];
          if (curVent) {
            if (pressed.has("Digit1") && curVent.links[0] !== undefined) triggerPlayerAmongUsAction("vent", curVent.links[0]);
            else if (pressed.has("Digit2") && curVent.links[1] !== undefined) triggerPlayerAmongUsAction("vent", curVent.links[1]);
            else if (pressed.has("Digit3") && curVent.links[2] !== undefined) triggerPlayerAmongUsAction("vent", curVent.links[2]);
          }
        }
        if (pressed.has("KeyF")) triggerPlayerAmongUsAction("task");
        if (pressed.has("KeyR")) triggerPlayerAmongUsAction("report");
        if (pressed.has("KeyV")) triggerPlayerAmongUsAction("vent");
        if (pressed.has("KeyT")) triggerPlayerAmongUsAction("ability");
        if (pressed.has("KeyQ") || (mouse.clicked && pActor.team === "impostor")) triggerPlayerAmongUsAction("kill");
      }
      const eyeY = pActor?.ventId !== null ? 0.95 : pActor && !pActor.alive ? 2.15 : 1.65;
      EYE.set(pos.x, eyeY, pos.z);
      cam.position.copy(EYE);
      cam.lookAt(EYE.x + AIM.x, EYE.y + AIM.y, EYE.z + AIM.z);
      setFov(72);
      runtime.altitude = eyeY;
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- accept [Y] / decline [X] low-health tribe TP requests ---
    const tpReq = store.tpRequest;
    if (tpReq) {
      if (Date.now() > tpReq.expiresAt) {
        set({ tpRequest: null });
      } else if (pressed.has("KeyY")) {
        const ally = tpReq.allyId !== undefined ? runtime.allies[tpReq.allyId] : undefined;
        const tribeBot = tpReq.botId !== undefined ? runtime.bots[tpReq.botId] : undefined;
        if (ally && ally.alive) {
          teleportAllyNear(ally, pos.x, height.current, pos.z);
          ally.health = Math.min(ally.maxHealth, ally.health + 20);
          sound.consumableDone("med");
          store.pushFeed(`✚ Teleported ${ally.name} to safety (+20 HP)!`);
        } else if (tribeBot && tribeBot.alive) {
          teleportTeamBotNear(tribeBot, pos.x, height.current, pos.z, 0, 1);
          tribeBot.health = Math.min(tribeBot.maxHealth, tribeBot.health + 25);
          sound.consumableDone("med");
          store.pushFeed(`✚ Teleported tribe member ${tribeBot.name} to safety (+25 HP)!`);
        }
        set({ tpRequest: null });
      } else if (pressed.has("KeyX")) {
        store.pushFeed(`✖ Declined TP request from ${tpReq.allyName}.`);
        set({ tpRequest: null });
      }
    }

    runtime.grappleCd = Math.max(0, runtime.grappleCd - dt);
    const odActiveNow = runtime.overdriveUntil > runtime.clock;
    const odLeftNow = odActiveNow ? Math.ceil(runtime.overdriveUntil - runtime.clock) : 0;
    const wmActiveNow = runtime.wingmanUntil > runtime.clock;
    const wmLeftNow = wmActiveNow ? Math.ceil(runtime.wingmanUntil - runtime.clock) : 0;
    const ocActiveNow = runtime.weaponOverchargeUntil > runtime.clock;
    const ocLeftNow = ocActiveNow ? Math.ceil(runtime.weaponOverchargeUntil - runtime.clock) : 0;
    const gsActiveNow = runtime.gunshipUntil > runtime.clock;
    const gsLeftNow = gsActiveNow ? Math.ceil(runtime.gunshipUntil - runtime.clock) : 0;
    const grpWaitNow = Math.ceil(runtime.grappleCd);
    if (odActiveNow) runtime.jetpackFuel = JETPACK_MAX_FUEL;
    if (
      odLeftNow !== store.overdriveLeft ||
      wmLeftNow !== store.wingmanLeft ||
      ocLeftNow !== store.overchargeLeft ||
      gsLeftNow !== store.gunshipLeft ||
      grpWaitNow !== store.grappleReadyIn
    ) {
      set({
        overdriveLeft: odLeftNow,
        wingmanLeft: wmLeftNow,
        overchargeLeft: ocLeftNow,
        gunshipLeft: gsLeftNow,
        grappleReadyIn: grpWaitNow,
        ...(odActiveNow ? { jetpackFuel: JETPACK_MAX_FUEL } : {}),
      });
      if (odLeftNow === 0 && store.overdriveLeft > 0) store.pushFeed("Jetpack Overdrive finished.");
      if (wmLeftNow === 0 && store.wingmanLeft > 0) store.pushFeed("🤖 Wingman Laser Drone expired.");
      if (ocLeftNow === 0 && store.overchargeLeft > 0) store.pushFeed("🔫 Weapon Overcharge expired.");
      if (gsLeftNow === 0 && store.gunshipLeft > 0) store.pushFeed("🛸 Air-Support Gunship departed.");
    }

    // ---- Orbiting Air-Support Gunship Combat ---------------------
    if (store.phase === "playing" && gsActiveNow) {
      runtime.gunshipCd = Math.max(0, runtime.gunshipCd - dt);
      if (runtime.gunshipCd <= 0) {
        const gt = clock.elapsedTime * 0.85;
        MUZ.set(pos.x + Math.cos(gt) * 24, Math.max(height.current + 24, 34), pos.z + Math.sin(gt) * 24);
        let targetB: (typeof runtime.bots)[number] | null = null;
        let bestGD = 165;
        for (const b of runtime.bots) {
          if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
          const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
          if (d < bestGD) { bestGD = d; targetB = b; }
        }
        if (targetB) {
          runtime.gunshipCd = 0.36;
          BODY.set(targetB.pos.x, targetB.pos.y + 1.1, targetB.pos.z);
          addTracer(MUZ, BODY, false, "omega");
          sound.gunshot("handcannon", 0.55);
          if (hurtBot(targetB, 55)) store.addKill(targetB.name, { isBoss: targetB.isBoss, isLeader: targetB.isLeader, noGunGameUpgrade: true });
        } else if (runtime.titanMech.active && !runtime.titanMech.defeated && Math.hypot(runtime.titanMech.x - pos.x, runtime.titanMech.z - pos.z) < 220) {
          runtime.gunshipCd = 0.36;
          BODY.set(runtime.titanMech.x, runtime.titanMech.y + 44, runtime.titanMech.z);
          addTracer(MUZ, BODY, false, "omega");
          sound.gunshot("handcannon", 0.55);
          hurtTitanMech(90, true);
        } else {
          runtime.gunshipCd = 0.25;
        }
      }
    }

    // ---- Cosmic Meteor Showers & Star-Core Craters ---------------
    if (store.phase === "playing") {
      runtime.meteorCd -= dt;
      if (runtime.meteorCd <= 0) {
        runtime.meteorCd = 22;
        spawnCosmicMeteor(store.zoneX, store.zoneZ, store.zoneRadius);
      }
      for (let mi = runtime.meteors.length - 1; mi >= 0; mi--) {
        const m = runtime.meteors[mi]!;
        const rem = Math.max(0.05, m.life);
        m.x += ((m.tx - m.x) / rem) * dt;
        m.y += ((m.ty - m.y) / rem) * dt;
        m.z += ((m.tz - m.z) / rem) * dt;
        m.life -= dt;
        if (m.life <= 0) {
          runtime.meteors.splice(mi, 1);
          sound.explosion("dynamite", Math.hypot(m.tx - pos.x, m.tz - pos.z));
          runtime.blasts.push({ x: m.tx, y: m.ty + 0.5, z: m.tz, life: 1.0, radius: 14 });
          applyMapExplosion(m.tx, m.ty, m.tz, 12, "dynamite");
          for (const b of runtime.bots) {
            if (b.alive && Math.hypot(b.pos.x - m.tx, b.pos.z - m.tz) < 15) hurtBot(b, 240);
          }
          if (Math.hypot(pos.x - m.tx, pos.z - m.tz) < 12 && !(runtime.ironManMounted && runtime.ironMan.unlimitedShield)) {
            store.damage(35);
          }
          runtime.starCores.push({ id: Date.now() + Math.random(), x: m.tx, y: m.ty, z: m.tz, collected: false });
          if (runtime.starCores.length > 6) runtime.starCores.shift();
          runtime.starVersion++;
        }
      }
    }

    // ---- Wingman Laser Drone autonomous combat -----------------
    if (store.phase === "playing" && wmActiveNow) {
      runtime.wingmanCd = Math.max(0, runtime.wingmanCd - dt);
      if (runtime.wingmanCd <= 0) {
        MUZ.set(pos.x, height.current + 2.35, pos.z);
        let bestBot: (typeof runtime.bots)[number] | null = null;
        let bestBotDist = 125;
        for (const b of runtime.bots) {
          if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
          const d = Math.hypot(b.pos.x - pos.x, b.pos.y + 1.1 - MUZ.y, b.pos.z - pos.z);
          if (d >= bestBotDist) continue;
          BODY.set(b.pos.x, b.pos.y + 1.1, b.pos.z);
          DIR.copy(BODY).sub(MUZ).normalize();
          if (!rayBlocked(MUZ, DIR, Math.max(0, d - 0.8))) {
            bestBotDist = d;
            bestBot = b;
          }
        }
        if (bestBot) {
          runtime.wingmanCd = 0.42;
          BODY.set(bestBot.pos.x, bestBot.pos.y + 1.1, bestBot.pos.z);
          addTracer(MUZ, BODY, false, "rail");
          sound.gunshot("smg");
          bestBot.aware = true;
          if (hurtBot(bestBot, 38)) {
            store.addKill(bestBot.name, { isBoss: bestBot.isBoss, isLeader: bestBot.isLeader, noGunGameUpgrade: true });
          }
        } else {
          let bestVeh: { kind: "car" | "tank" | "hydrofoil" | "aircraft"; id: number; x: number; y: number; z: number } | null = null;
          let bestVDist = 125;
          for (const tk of runtime.tanks) {
            if (tk.destroyed || tk.driverBotId === null || runtime.tank === tk.id || allyIdFromTag(tk.driverBotId) !== null) continue;
            if (tk.driverBotId >= 0 && runtime.bots[tk.driverBotId] && !isHostileToBot(runtime.bots[tk.driverBotId]!, store.playerTeam)) continue;
            const d = Math.hypot(tk.x - pos.x, tk.y + 1.5 - MUZ.y, tk.z - pos.z);
            if (d < bestVDist) { bestVDist = d; bestVeh = { kind: "tank", id: tk.id, x: tk.x, y: tk.y + 1.5, z: tk.z }; }
          }
          for (const ac of runtime.aircraft) {
            if (ac.destroyed || ac.pilotBotId === null || runtime.piloting === ac.id || allyIdFromTag(ac.pilotBotId) !== null) continue;
            if (ac.pilotBotId >= 0 && runtime.bots[ac.pilotBotId] && !isHostileToBot(runtime.bots[ac.pilotBotId]!, store.playerTeam)) continue;
            const d = Math.hypot(ac.x - pos.x, ac.y + 1.5 - MUZ.y, ac.z - pos.z);
            if (d < bestVDist) { bestVDist = d; bestVeh = { kind: "aircraft", id: ac.id, x: ac.x, y: ac.y + 1.5, z: ac.z }; }
          }
          if (bestVeh) {
            runtime.wingmanCd = 0.48;
            BODY.set(bestVeh.x, bestVeh.y, bestVeh.z);
            addTracer(MUZ, BODY, false, "rail");
            sound.gunshot("smg");
            damageVehicle(bestVeh.kind, bestVeh.id, 60, true);
          } else if (
            runtime.titanMech.active &&
            !runtime.titanMech.defeated &&
            Math.hypot(runtime.titanMech.x - pos.x, runtime.titanMech.z - pos.z) < 220
          ) {
            runtime.wingmanCd = 0.42;
            BODY.set(runtime.titanMech.x, runtime.titanMech.y + 43, runtime.titanMech.z);
            addTracer(MUZ, BODY, false, "rail");
            sound.gunshot("smg");
            hurtTitanMech(65, true);
          } else {
            runtime.wingmanCd = 0.25;
          }
        }
      }
    }

    // ---- Titan Mech World Event & Black-Hole Vortexes ------------
    if (store.phase === "playing") {
      const tm = runtime.titanMech;
      if (!tm.active && !tm.defeated && runtime.clock >= (store.instantGalactus ? 1.5 : 20)) {
        spawnTitanMech(store.zoneX, store.zoneZ);
      } else if (tm.active && !tm.defeated) {
        tm.fireCd -= dt;
        tm.stompCd -= dt;
        tm.eyeLaserCd -= dt;
        let tgtX = pos.x;
        let tgtY = height.current + 1.4;
        let tgtZ = pos.z;
        let tgtDist = Math.hypot(pos.x - tm.x, pos.z - tm.z);
        for (const b of runtime.bots) {
          if (!b.alive || !b.landed) continue;
          const d = Math.hypot(b.pos.x - tm.x, b.pos.z - tm.z);
          if (d < tgtDist && d < 200) {
            tgtDist = d; tgtX = b.pos.x; tgtY = b.pos.y + 1.2; tgtZ = b.pos.z;
          }
        }
        const mdx = tgtX - tm.x;
        const mdz = tgtZ - tm.z;
        const wantYaw = Math.atan2(-mdx, -mdz);
        let ydiff = wantYaw - tm.yaw;
        while (ydiff > Math.PI) ydiff -= Math.PI * 2;
        while (ydiff < -Math.PI) ydiff += Math.PI * 2;
        tm.yaw += THREE.MathUtils.clamp(ydiff, -1.3 * dt, 1.3 * dt);
        if (tgtDist > 26 && tgtDist < 420) {
          const mx = clampMap(tm.x - Math.sin(tm.yaw) * 8.5 * dt);
          const mz = clampMap(tm.z - Math.cos(tm.yaw) * 8.5 * dt);
          const nextTmY = groundAt(mx, mz, tm.y + 8);
          if (!collides(mx, mz, 7.5, tm.y + 2) && !(sky && nextTmY < 6)) {
            tm.x = mx;
            tm.z = mz;
            tm.y = nextTmY;
          }
        }
        if (sky && tm.y < 6) {
          tm.x = 0;
          tm.z = 0;
          tm.y = SKY_DECK_Y;
        }
        if (tm.stompCd <= 0 && tgtDist < 42) {
          tm.stompCd = 6.5;
          sound.explosion("dynamite", Math.hypot(tm.x - pos.x, tm.z - pos.z));
          runtime.blasts.push({ x: tm.x, y: tm.y + 1.5, z: tm.z, life: 1.0, radius: 42 });
          if (Math.hypot(pos.x - tm.x, pos.z - tm.z) < 42 && !runtime.ironManMounted) {
            store.damage(32);
          }
          for (const b of runtime.bots) {
            if (b.alive && Math.hypot(b.pos.x - tm.x, b.pos.z - tm.z) < 42) hurtBot(b, 85);
          }
        }
        if (tm.fireCd <= 0 && tgtDist < 280) {
          tm.fireCd = 3.2;
          sound.missileLaunch();
          for (const sx of [-15, 15]) {
            const ox = tm.x + Math.cos(tm.yaw) * sx;
            const oz = tm.z - Math.sin(tm.yaw) * sx;
            const oy = tm.y + 52;
            const rDx = tgtX - ox;
            const rDy = tgtY - oy;
            const rDz = tgtZ - oz;
            const rLen = Math.max(1, Math.hypot(rDx, rDy, rDz));
            runtime.rockets.push({
              id: Date.now() + Math.random() + sx,
              x: ox, y: oy, z: oz,
              vx: (rDx / rLen) * 68,
              vy: (rDy / rLen) * 68 + 2.2,
              vz: (rDz / rLen) * 68,
              life: 4.5,
              shooterBotId: -1,
            });
          }
        }
        if (tm.eyeLaserCd <= 0 && tgtDist < 260) {
          tm.eyeLaserCd = 5.2;
          sound.gunshot("omegaLaser");
          const sweepX = tgtX + (Math.random() - 0.5) * 8;
          const sweepZ = tgtZ + (Math.random() - 0.5) * 8;
          const sweepY = groundAt(sweepX, sweepZ, tgtY + 4);
          for (const ex of [-2.1, 2.1]) {
            runtime.eyeLasers.push({
              id: Date.now() + Math.random() + ex,
              fromX: tm.x + Math.cos(tm.yaw) * ex,
              fromY: tm.y + 61.2,
              fromZ: tm.z - Math.sin(tm.yaw) * ex,
              toX: sweepX,
              toY: sweepY,
              toZ: sweepZ,
              life: 0.65,
            });
          }
          if (runtime.eyeLasers.length > 8) runtime.eyeLasers.splice(0, runtime.eyeLasers.length - 8);
          runtime.dynamiteBlasts.push({ x: sweepX, y: sweepY + 0.5, z: sweepZ, life: 0.75 });
          if (Math.hypot(pos.x - sweepX, pos.z - sweepZ) < 11 && !(runtime.ironManMounted && runtime.ironMan.unlimitedShield)) {
            store.damage(runtime.mech >= 0 ? 10 : 24);
          }
          for (const b of runtime.bots) {
            if (b.alive && Math.hypot(b.pos.x - sweepX, b.pos.z - sweepZ) < 12) hurtBot(b, 65);
          }
        }
        const curHud = useGameStore.getState().titanMechHud;
        if (!curHud || Math.abs(curHud.x - Math.round(tm.x)) >= 12 || Math.abs(curHud.z - Math.round(tm.z)) >= 12) {
          set({ titanMechHud: { hp: Math.round(tm.hp), maxHp: tm.maxHp, x: Math.round(tm.x), z: Math.round(tm.z) } });
        }
      }
    }

    for (let i = runtime.vortexes.length - 1; i >= 0; i--) {
      const v = runtime.vortexes[i]!;
      if (!v.armed) {
        const stepDist = Math.hypot(v.vx, v.vy, v.vz) * dt;
        v.x += v.vx * dt;
        v.y += v.vy * dt;
        v.z += v.vz * dt;
        v.travel -= stepDist;
        const vg = groundAt(v.x, v.z, v.y + 2);
        const hitMech =
          runtime.titanMech.active &&
          !runtime.titanMech.defeated &&
          distToGalactus(v.x, v.y, v.z) < 6;
        let hitBot = false;
        if (!hitMech) {
          for (const b of runtime.bots) {
            if (b.alive && Math.hypot(b.pos.x - v.x, b.pos.y + 1 - v.y, b.pos.z - v.z) < 3) { hitBot = true; break; }
          }
        }
        if (v.travel <= 0 || v.y <= vg + 0.8 || collides(v.x, v.z, 0.5, v.y) || hitMech || hitBot) {
          v.armed = true;
          v.y = Math.max(vg + 2.4, v.y);
          sound.explosion("dynamite", Math.hypot(v.x - pos.x, v.z - pos.z));
        }
      } else {
        v.life -= dt;
        v.pullTick -= dt;
        const VORTEX_R = 36;
        for (const b of runtime.bots) {
          if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
          const dx = v.x - b.pos.x;
          const dz = v.z - b.pos.z;
          const d = Math.hypot(dx, dz);
          if (d < VORTEX_R && d > 1.8) {
            const pull = Math.min(d - 1.5, 22 * dt) / d;
            b.pos.x += dx * pull;
            b.pos.z += dz * pull;
            b.pos.y += (v.y - b.pos.y) * Math.min(1, 2.5 * dt);
          }
        }
        for (const c of runtime.vehicles) {
          if (c.destroyed || runtime.driving === c.id) continue;
          const dx = v.x - c.x;
          const dz = v.z - c.z;
          const d = Math.hypot(dx, dz);
          if (d < VORTEX_R && d > 2.2) {
            const pull = Math.min(d - 1.8, 16 * dt) / d;
            c.x += dx * pull;
            c.z += dz * pull;
          }
        }
        if (v.pullTick <= 0) {
          v.pullTick = 0.45;
          for (const b of runtime.bots) {
            if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
            if (Math.hypot(b.pos.x - v.x, b.pos.z - v.z) < VORTEX_R && hurtBot(b, 26)) {
              store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
            }
          }
          if (
            runtime.titanMech.active &&
            !runtime.titanMech.defeated &&
            distToGalactus(v.x, v.y, v.z) < VORTEX_R
          ) {
            hurtTitanMech(55, v.ownerPlayer);
          }
          if (v.ownerPlayer && runtime.skyCarrier.active) {
            const scV = runtime.skyCarrier;
            for (const tur of scV.aaTurrets) {
              if (!tur.destroyed && Math.hypot(scV.x + tur.lx - v.x, scV.y + scV.deckY + 3.2 - v.y, scV.z + tur.lz - v.z) < VORTEX_R) {
                damageCarrierTurret(tur.id, 55);
              }
            }
            if (!scV.vaultOpened) {
              const scScale = scV.scale || 1;
              const vx = scV.x + Math.sin(scV.yaw) * 30 * scScale;
              const vz = scV.z + Math.cos(scV.yaw) * 30 * scScale;
              if (Math.hypot(vx - v.x, scV.y + 6.2 * scScale - v.y, vz - v.z) < VORTEX_R) {
                damageSkyCarrierVault(55);
              }
            }
          }
        }
        if (v.life <= 0) {
          runtime.vortexes.splice(i, 1);
          sound.explosion("nuke", Math.hypot(v.x - pos.x, v.z - pos.z));
          runtime.blasts.push({ x: v.x, y: v.y, z: v.z, life: 1.2, radius: 40 });
          applyMapExplosion(v.x, v.y, v.z, 26, "nuke");
          if (v.ownerPlayer && runtime.skyCarrier.active) {
            const scV = runtime.skyCarrier;
            for (const tur of scV.aaTurrets) {
              if (!tur.destroyed && Math.hypot(scV.x + tur.lx - v.x, scV.y + scV.deckY + 3.2 - v.y, scV.z + tur.lz - v.z) <= 38) {
                damageCarrierTurret(tur.id, 280);
              }
            }
            if (!scV.vaultOpened) {
              const scScale = scV.scale || 1;
              const vx = scV.x + Math.sin(scV.yaw) * 30 * scScale;
              const vz = scV.z + Math.cos(scV.yaw) * 30 * scScale;
              if (Math.hypot(vx - v.x, scV.y + 6.2 * scScale - v.y, vz - v.z) <= 38) {
                damageSkyCarrierVault(280);
              }
            }
          }
          for (const b of runtime.bots) {
            if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
            if (Math.hypot(b.pos.x - v.x, b.pos.z - v.z) <= 38 && hurtBot(b, 340)) {
              store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
            }
          }
          for (const c of runtime.vehicles) {
            if (!c.destroyed && Math.hypot(c.x - v.x, c.z - v.z) <= 38) damageVehicle("car", c.id, 380, true);
          }
          for (const tk of runtime.tanks) {
            if (!tk.destroyed && Math.hypot(tk.x - v.x, tk.z - v.z) <= 38) damageVehicle("tank", tk.id, 420, true);
          }
          if (
            runtime.titanMech.active &&
            !runtime.titanMech.defeated &&
            distToGalactus(v.x, v.y, v.z) <= 44
          ) {
            hurtTitanMech(580, v.ownerPlayer);
          }
        }
      }
    }

    // ---- nukes in flight -----------------------------------------
    runtime.nukeCd -= dt;
    for (let i = runtime.bombs.length - 1; i >= 0; i--) {
      const b = runtime.bombs[i]!;
      b.vy -= GRAVITY * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const g = groundAt(b.x, b.z, b.y + 1);
      if (b.y <= g || b.y <= 0 || collides(b.x, b.z, 0.45, b.y)) {
        const isPlayerBomb = b.shooterBotId === undefined || b.shooterBotId === null;
        sound.explosion("nuke", b.mega ? 0 : Math.hypot(b.x - pos.x, b.z - pos.z));
        runtime.bombs.splice(i, 1);
        const blastR = b.mega ? 2200 : (b.blastRadius ?? (isPlayerBomb ? NUKE_RADIUS : 110));
        const dmgR = b.mega ? MEGA_NUKE_RADIUS : blastR;
        const impactY = Math.max(g, b.y, 0);
        runtime.blasts.push({ x: b.x, y: impactY, z: b.z, life: 1.4, radius: blastR });
        applyMapExplosion(b.x, impactY, b.z, b.mega ? 115 : isPlayerBomb ? 68 : 34, b.mega ? "mega" : "nuke");
        const bombTeam = attackerTeamForTag(b.shooterBotId);
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || bot.id === b.shooterBotId || !isHostileToBot(bot, bombTeam)) continue;
          if (Math.hypot(bot.pos.x - b.x, bot.pos.z - b.z) < dmgR && hurtBot(bot, isPlayerBomb ? 9999 : 220)) {
            if (isPlayerBomb) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader });
            else store.pushFeed(`${runtime.bots[b.shooterBotId!]?.name ?? "Bomber"} nuked ${bot.name}`);
          }
        }
        for (const c of runtime.vehicles) {
          if (!c.destroyed && Math.hypot(c.x - b.x, c.z - b.z) < dmgR) damageVehicle("car", c.id, 450, isPlayerBomb);
        }
        for (const tk of runtime.tanks) {
          if (!tk.destroyed && Math.hypot(tk.x - b.x, tk.z - b.z) < dmgR) damageVehicle("tank", tk.id, 450, isPlayerBomb);
        }
        for (const hf of navalFleet.hydrofoils) {
          if (!hf.destroyed && Math.hypot(hf.x - b.x, hf.z - b.z) < dmgR) damageVehicle("hydrofoil", hf.id, 450, isPlayerBomb);
        }
        for (const ac of runtime.aircraft) {
          if (!ac.destroyed && !(isPlayerBomb && runtime.piloting === ac.id) && Math.hypot(ac.x - b.x, ac.z - b.z) < dmgR) {
            if (ac.pilotBotId !== b.shooterBotId) damageVehicle("aircraft", ac.id, 450, isPlayerBomb);
          }
        }
        if (runtime.titanMech.active && !runtime.titanMech.defeated && Math.hypot(runtime.titanMech.x - b.x, runtime.titanMech.z - b.z) < dmgR + 14) {
          hurtTitanMech(b.mega ? 1600 : isPlayerBomb ? 680 : 120, isPlayerBomb);
        }
        for (const d of runtime.dynamites) {
          if (!d.exploded && Math.hypot(d.x - b.x, d.z - b.z) < 120) {
            detonateDynamite(d, b.shooterBotId ?? null, pos, height.current, true, phase === "playing");
            break;
          }
        }
        if (!bombTeam || bombTeam !== store.playerTeam) {
          damageAlliesInRadius(b.x, impactY, b.z, dmgR, isPlayerBomb ? 250 : 140, isPlayerBomb ? "you" : runtime.bots[b.shooterBotId!]?.name);
        }
        if (!b.mega && runtime.piloting < 0 && !runtime.ironManMounted && (!bombTeam || bombTeam !== store.playerTeam)) {
          const dp = Math.hypot(pos.x - b.x, height.current - b.y, pos.z - b.z);
          if (dp < dmgR) store.damage(isPlayerBomb ? 80 : Math.round(45 * (1 - dp / dmgR)));
        }
      }
    }
    for (let i = runtime.blasts.length - 1; i >= 0; i--) {
      runtime.blasts[i]!.life -= dt;
      if (runtime.blasts[i]!.life <= 0) runtime.blasts.splice(i, 1);
    }

    // ---- RPG rockets in flight -----------------------------------
    for (let i = runtime.rockets.length - 1; i >= 0; i--) {
      const r = runtime.rockets[i]!;
      MUZ.set(r.x, r.y, r.z);
      if (r.homing) {
        let tx = NaN, ty = 0, tz = 0;
        if (r.homing.kind === "titan" && runtime.titanMech.active && !runtime.titanMech.defeated) {
          tx = runtime.titanMech.x; ty = runtime.titanMech.y + 42; tz = runtime.titanMech.z;
        } else if (r.homing.kind === "bot") {
          const tb = runtime.bots[r.homing.id];
          if (tb && tb.alive) { tx = tb.pos.x; ty = tb.pos.y + 1.1; tz = tb.pos.z; }
        } else if (r.homing.kind === "tank") {
          const tk = runtime.tanks[r.homing.id];
          if (tk && !tk.destroyed) { tx = tk.x; ty = tk.y + 1.4; tz = tk.z; }
        } else if (r.homing.kind === "aircraft") {
          const ac = runtime.aircraft[r.homing.id];
          if (ac && !ac.destroyed) { tx = ac.x; ty = ac.y + 1.2; tz = ac.z; }
        } else if (r.homing.kind === "mech") {
          const bm = runtime.mechs[r.homing.id];
          if (bm && !bm.destroyed) { tx = bm.x; ty = bm.y + 2.2; tz = bm.z; }
        } else if (r.homing.kind === "turret") {
          const scH = runtime.skyCarrier;
          const tur = scH.aaTurrets[r.homing.id];
          if (scH.active && tur && !tur.destroyed) {
            tx = scH.x + tur.lx;
            ty = scH.y + scH.deckY + 3.2;
            tz = scH.z + tur.lz;
          }
        } else if (r.homing.kind === "vault") {
          const scH = runtime.skyCarrier;
          if (scH.active && !scH.vaultOpened) {
            const scScale = scH.scale || 1;
            tx = scH.x + Math.sin(scH.yaw) * 30 * scScale;
            ty = scH.y + 6.2 * scScale;
            tz = scH.z + Math.cos(scH.yaw) * 30 * scScale;
          }
        }
        if (!Number.isNaN(tx)) {
          const dx = tx - r.x, dy = ty - r.y, dz = tz - r.z;
          const d = Math.max(0.1, Math.hypot(dx, dy, dz));
          const spd = 88;
          r.vx += ((dx / d) * spd - r.vx) * Math.min(1, 7.5 * dt);
          r.vy += ((dy / d) * spd - r.vy) * Math.min(1, 7.5 * dt);
          r.vz += ((dz / d) * spd - r.vz) * Math.min(1, 7.5 * dt);
        }
      } else {
        r.vy -= 1.8 * dt;
      }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.life -= dt;
      if (r.shooterBotId !== null && runtime.clock < runtime.vehTurboUntil && Math.hypot(r.x - pos.x, r.y - (height.current + 1.4), r.z - pos.z) < 16) {
        runtime.blasts.push({ x: r.x, y: r.y, z: r.z, life: 0.35, radius: 5 });
        sound.hitmarker(true);
        runtime.rockets.splice(i, 1);
        continue;
      }
      HIT.set(r.x, r.y, r.z);
      addTracer(MUZ, HIT, r.shooterBotId !== null, r.shooterAllyId !== undefined && r.shooterAllyId !== null ? "ally" : undefined);
      const rDeckY = carrierDeckFloorAt(r.x, r.z, r.y + 1);
      const rg = Math.max(groundAt(r.x, r.z, r.y + 1), rDeckY ?? -999);
      let boom = r.life <= 0 || r.y <= rg || collides(r.x, r.z, 0.35, r.y);
      if (!boom && runtime.skyCarrier.active && (r.shooterBotId === null || allyIdFromTag(r.shooterBotId) !== null)) {
        const scR = runtime.skyCarrier;
        for (const tur of scR.aaTurrets) {
          if (!tur.destroyed && Math.hypot(scR.x + tur.lx - r.x, scR.y + scR.deckY + 3.0 - r.y, scR.z + tur.lz - r.z) < 5.0) {
            boom = true;
            break;
          }
        }
        if (!boom && !scR.vaultOpened) {
          const scScale = scR.scale || 1;
          const vx = scR.x + Math.sin(scR.yaw) * 30 * scScale;
          const vz = scR.z + Math.cos(scR.yaw) * 30 * scScale;
          if (Math.hypot(vx - r.x, scR.y + 6.2 * scScale - r.y, vz - r.z) < 5.2 * scScale) boom = true;
        }
      }
      if (!boom) {
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || bot.id === r.shooterBotId) continue;
          if (Math.hypot(bot.pos.x - r.x, bot.pos.y + 1 - r.y, bot.pos.z - r.z) < 2.3) { boom = true; break; }
        }
      }
      if (!boom) {
        for (const c of runtime.vehicles) {
          if (!c.destroyed && Math.hypot(c.x - r.x, c.y + 1 - r.y, c.z - r.z) < 2.6) { boom = true; break; }
        }
      }
      if (!boom) {
        for (const tk of runtime.tanks) {
          if (!tk.destroyed && Math.hypot(tk.x - r.x, tk.y + 1.4 - r.y, tk.z - r.z) < 3.4) { boom = true; break; }
        }
      }
      if (!boom && runtime.titanMech.active && !runtime.titanMech.defeated && r.shooterBotId !== -1) {
        if (distToGalactus(r.x, r.y, r.z) < 6) boom = true;
      }
      if (boom) {
        runtime.rockets.splice(i, 1);
        if (runtime.titanMech.active && !runtime.titanMech.defeated && r.shooterBotId !== -1 && distToGalactus(r.x, r.y, r.z) < 18) {
          hurtTitanMech(320, r.shooterBotId === null);
        }
        if (runtime.skyCarrier.active && (r.shooterBotId === null || allyIdFromTag(r.shooterBotId) !== null)) {
          const scR = runtime.skyCarrier;
          for (const tur of scR.aaTurrets) {
            if (!tur.destroyed && Math.hypot(scR.x + tur.lx - r.x, scR.y + scR.deckY + 3.0 - r.y, scR.z + tur.lz - r.z) < 14) {
              damageCarrierTurret(tur.id, 260);
            }
          }
          if (!scR.vaultOpened) {
            const scScale = scR.scale || 1;
            const vx = scR.x + Math.sin(scR.yaw) * 30 * scScale;
            const vz = scR.z + Math.cos(scR.yaw) * 30 * scScale;
            if (Math.hypot(vx - r.x, scR.y + 6.2 * scScale - r.y, vz - r.z) < 15 * scScale) {
              damageSkyCarrierVault(260);
            }
          }
        }
        detonateRocket(r.x, Math.max(rg, r.y), r.z, r.shooterBotId, r.shooterAllyId ?? null, pos, height.current, inAnyVehicle, true, r.shooterMechId ?? null);
      }
    }

    // ---- piloting a missile submarine -----------------------------
    if (runtime.sub >= 0 && navalFleet.submarines[runtime.sub]) {
      const sb = navalFleet.submarines[runtime.sub]!;
      sb.speed = updateSubmarineSpeed(sb.speed, fwd, k.has("ShiftLeft"), dt);
      sb.yaw -= strafe * (sb.speed > 150 ? 0.45 : 1.1) * dt;
      look.yaw = sb.yaw;
      let nx = clampMap(sb.x - Math.sin(sb.yaw) * sb.speed * dt);
      let nz = clampMap(sb.z - Math.cos(sb.yaw) * sb.speed * dt);
      if (collides(nx, nz, 3, 0) || groundAt(nx, nz, 2, 3) > 1.5) { nx = sb.x; nz = sb.z; sb.speed *= 0.3; }
      sb.x = nx; sb.z = nz; sb.y = 0.8;
      pos.set(sb.x, sb.y, sb.z);
      height.current = sb.y;
      runtime.altitude = 0;
      runtime.view.ads = false;
      cam.position.set(sb.x + Math.sin(sb.yaw) * 26, 9 - AIM.y * 10, sb.z + Math.cos(sb.yaw) * 26);
      cam.lookAt(sb.x - Math.sin(sb.yaw) * 20, 2 + AIM.y * 20, sb.z - Math.cos(sb.yaw) * 20);
      setFov(78 + Math.min(sb.speed, 300) * 0.06);
      const pr = `${sb.name} · ${Math.round(sb.speed)} m/s${sb.speed >= 343 ? " · SUPERSONIC" : ""} · W/S throttle · A/D turn · Shift super-cavitation (${NAVAL_SUBSONIC_SPEED} m/s) · SPACE/click fire missile · E exit`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if ((pressed.has("Space") || mouse.clicked) && (runtime.missileCd <= 0 || store.zeroReloadMutator)) {
        runtime.missileCd = 0.6;
        sound.missileLaunch();
        navalFleet.missiles.push(makeNavalMissile(sb, Date.now() + Math.random()));
      }
      store.updateMaxSpeed(Math.abs(sb.speed) * 3.6);
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("sub", sb.id, sb.x, sb.y, sb.z)) {
        runtime.sub = -1;
        runtime.vessel = -1;
        runtime.mooredShip = -1;
        runtime.hydrofoil = -1;
        runtime.tank = -1;
        exitIronManState();
        clearVehicleHud();
        sb.speed = 0;
        const spot = findFree(sb.x + 6, sb.z, 0.6);
        pos.set(spot.x, 0, spot.z);
        height.current = groundAt(spot.x, spot.z, 4);
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- piloting a surface ship (liner / corvette) --------------
    if (runtime.vessel >= 0 && navalFleet.vessels[runtime.vessel]) {
      const v = navalFleet.vessels[runtime.vessel]!;
      v.speed = updateShipSpeed(v.speed, fwd, k.has("ShiftLeft"), dt, v.kind === "liner");
      v.yaw -= strafe * (v.kind === "liner" ? 0.45 : 0.78) * dt;
      look.yaw = v.yaw;
      let nx = clampMap(v.x - Math.sin(v.yaw) * v.speed * dt);
      let nz = clampMap(v.z - Math.cos(v.yaw) * v.speed * dt);
      if (collides(nx, nz, v.deckW * 0.42, 0.5) || groundAt(nx, nz, 4, v.deckW * 0.35) > 1.5) {
        nx = v.x;
        nz = v.z;
        v.speed *= 0.25;
      }
      v.x = nx;
      v.z = nz;
      pos.set(v.x, v.y + v.deckY, v.z);
      height.current = v.y + v.deckY;
      runtime.altitude = height.current;
      runtime.view.ads = false;
      const back = v.deckL * 0.65 + 16;
      cam.position.set(v.x + Math.sin(v.yaw) * back, v.deckY + 12 - AIM.y * 12, v.z + Math.cos(v.yaw) * back);
      cam.lookAt(v.x - Math.sin(v.yaw) * 20, v.deckY + 2 + AIM.y * 16, v.z - Math.cos(v.yaw) * 20);
      setFov(78 + Math.min(Math.abs(v.speed), 70) * 0.12);
      const pr = `${v.name} · ${Math.round(v.speed)} m/s · W/S throttle · A/D steer · Shift boost${store.opVehiclesEnabled ? " · SPACE/click fire" : ""} · E step on deck`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if (store.opVehiclesEnabled && (pressed.has("Space") || mouse.clicked) && (runtime.missileCd <= 0 || store.zeroReloadMutator)) {
        runtime.missileCd = 0.55;
        sound.gunshot("handcannon", 0.9);
        navalFleet.missiles.push(makeVesselShot({ x: v.x, z: v.z, yaw: v.yaw, deckY: v.deckY }, Date.now() + Math.random()));
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("vessel", v.id, v.x, v.y + v.deckY, v.z)) {
        runtime.vessel = -1;
        v.speed = 0;
        pos.set(v.x, v.y + v.deckY, v.z);
        height.current = v.y + v.deckY;
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- piloting a moored harbor ship ---------------------------
    if (runtime.mooredShip >= 0 && ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]) {
      const ms = ARCHIPELAGO_WORLD.mooredShips[runtime.mooredShip]!;
      const len = Math.max(ms.w, ms.d);
      const beam = Math.min(ms.w, ms.d);
      ms.speed = updateShipSpeed(ms.speed, fwd, k.has("ShiftLeft"), dt, false);
      ms.yaw -= strafe * 0.78 * dt;
      look.yaw = ms.yaw;
      let nx = clampMap(ms.x - Math.sin(ms.yaw) * ms.speed * dt);
      let nz = clampMap(ms.z - Math.cos(ms.yaw) * ms.speed * dt);
      if (collides(nx, nz, beam * 0.4, 0.5) || groundAt(nx, nz, 4, beam * 0.35) > 1.5) {
        nx = ms.x;
        nz = ms.z;
        ms.speed *= 0.25;
      }
      ms.x = nx;
      ms.z = nz;
      pos.set(ms.x, ms.deckY, ms.z);
      height.current = ms.deckY;
      runtime.altitude = ms.deckY;
      runtime.view.ads = false;
      const back = len * 0.65 + 14;
      cam.position.set(ms.x + Math.sin(ms.yaw) * back, ms.deckY + 10 - AIM.y * 10, ms.z + Math.cos(ms.yaw) * back);
      cam.lookAt(ms.x - Math.sin(ms.yaw) * 18, ms.deckY + 2 + AIM.y * 14, ms.z - Math.cos(ms.yaw) * 18);
      setFov(78 + Math.min(Math.abs(ms.speed), 70) * 0.12);
      const pr = `${ms.name} · ${Math.round(ms.speed)} m/s · W/S throttle · A/D steer · Shift boost${store.opVehiclesEnabled ? " · SPACE/click fire" : ""} · E step on deck`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if (store.opVehiclesEnabled && (pressed.has("Space") || mouse.clicked) && (runtime.missileCd <= 0 || store.zeroReloadMutator)) {
        runtime.missileCd = 0.55;
        sound.gunshot("handcannon", 0.9);
        navalFleet.missiles.push(makeVesselShot(ms, Date.now() + Math.random()));
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("moored", ms.id, ms.x, ms.deckY, ms.z)) {
        runtime.mooredShip = -1;
        ms.speed = 0;
        pos.set(ms.x, ms.deckY, ms.z);
        height.current = ms.deckY;
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- piloting a Mach 30 hydrofoil ----------------------------
    if (runtime.hydrofoil >= 0 && navalFleet.hydrofoils[runtime.hydrofoil]) {
      const hf = navalFleet.hydrofoils[runtime.hydrofoil]!;
      const afterburner = k.has("ShiftLeft") || k.has("ShiftRight");
      hf.speed = updateHydrofoilSpeed(hf.speed, fwd, afterburner, dt);
      hf.yaw -= strafe * (afterburner ? 1.05 : 1.35) * dt;
      look.yaw = hf.yaw;

      const curGround = groundAt(hf.x, hf.z, hf.y + 1.5, 1.2);
      const agl = hf.y - curGround;
      const takingOff = afterburner && hf.speed > 95;
      const inAir = agl > 1.85 || takingOff;
      hf.airborne = inAir;

      if (inAir) {
        const targetPitch = takingOff
          ? THREE.MathUtils.clamp(look.pitch + 0.08, -0.85, 0.85)
          : THREE.MathUtils.clamp(look.pitch, -0.85, 0.65);
        hf.pitch += (targetPitch - hf.pitch) * (1 - Math.exp(-8 * dt));
        hf.roll += (-strafe * 0.55 - hf.roll) * (1 - Math.exp(-8 * dt));

        const cpH = Math.cos(hf.pitch);
        let nx = hf.x - Math.sin(hf.yaw) * cpH * hf.speed * dt;
        let nz = hf.z - Math.cos(hf.yaw) * cpH * hf.speed * dt;
        const lift = afterburner ? Math.max(14, Math.sin(hf.pitch) * Math.min(hf.speed, 260)) : Math.sin(hf.pitch) * Math.min(Math.abs(hf.speed), 180) - 9;
        let ny = hf.y + lift * dt;

        // Wrap across the airspace when flying at Mach 30 so edge clamping doesn't stall the craft
        const edge = mega ? 2700 : 1080;
        if (ny > 14) {
          if (nx > edge) nx -= edge * 2;
          else if (nx < -edge) nx += edge * 2;
          if (nz > edge) nz -= edge * 2;
          else if (nz < -edge) nz += edge * 2;
        } else {
          nx = clampMap(nx);
          nz = clampMap(nz);
        }

        const hoverFloor = groundAt(clampMap(nx), clampMap(nz), ny + 1, 1.5) + 0.85;
        if (ny <= hoverFloor) {
          ny = hoverFloor;
          if (!afterburner) {
            hf.pitch = 0;
            hf.airborne = false;
          }
        }
        hf.x = nx;
        hf.y = Math.min(ny, 650);
        hf.z = nz;
      } else {
        hf.roll += (-strafe * 0.25 - hf.roll) * (1 - Math.exp(-8 * dt));
        let nx = clampMap(hf.x - Math.sin(hf.yaw) * hf.speed * dt);
        let nz = clampMap(hf.z - Math.cos(hf.yaw) * hf.speed * dt);
        let nextGround = groundAt(nx, nz, Math.max(curGround + 2.2, hf.y + 1.2), 1.2);
        if (collides(nx, nz, 2.0, Math.max(0.45, nextGround + 0.55))) {
          nx = hf.x;
          nz = hf.z;
          nextGround = curGround;
          hf.speed *= 0.25;
        }
        const slopePitch = THREE.MathUtils.clamp((nextGround - curGround) * 0.25, -0.32, 0.32);
        hf.pitch += (slopePitch - hf.pitch) * (1 - Math.exp(-10 * dt));
        hf.x = nx;
        hf.z = nz;
        hf.y += (nextGround + 0.85 - hf.y) * (1 - Math.exp(-14 * dt));
      }

      pos.set(hf.x, hf.y, hf.z);
      height.current = hf.y;
      runtime.altitude = hf.y;
      runtime.view.ads = false;
      syncVehicleHud(hf.name, hf.hp, hf.maxHp);
      store.updateMaxSpeed(Math.abs(hf.speed) * 3.6);
      const mach = Math.abs(hf.speed) / SPEED_OF_SOUND_NAVAL;
      const distBack = 14 + Math.min(mach, 10) * 0.8;
      cam.position.set(
        hf.x + Math.sin(hf.yaw) * distBack,
        hf.y + 4.5 - AIM.y * 5.5,
        hf.z + Math.cos(hf.yaw) * distBack,
      );
      cam.lookAt(
        hf.x - Math.sin(hf.yaw) * 28,
        hf.y + 1.5 + AIM.y * 20,
        hf.z - Math.cos(hf.yaw) * 28,
      );
      setFov(hf.speed > 180 ? Math.min(118, 86 + mach * 1.1) : 78 + Math.min(Math.abs(hf.speed), 140) * 0.06);
      const modeLabel = hf.airborne ? (mach >= 1 ? `JET FLIGHT · MACH ${mach.toFixed(1)}` : "AIRBORNE") : "HOVER";
      const pr = `${hf.name} (${modeLabel}) · ${Math.round(hf.speed)}/${HYDROFOIL_MACH30_SPEED} m/s · Shift afterburn Mach 30 flight · SPACE/click fire · E exit`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if ((pressed.has("Space") || mouse.clicked) && (runtime.missileCd <= 0 || store.zeroReloadMutator)) {
        runtime.missileCd = 0.35;
        sound.missileLaunch();
        navalFleet.missiles.push(makeHydrofoilShot(hf, Date.now() + Math.random()));
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("hydrofoil", hf.id, hf.x, hf.y, hf.z)) {
        runtime.hydrofoil = -1;
        clearVehicleHud();
        hf.speed = Math.min(hf.speed, 0);
        const gy = groundAt(clampMap(hf.x), clampMap(hf.z), hf.y + 1);
        if (hf.y - gy > 6) {
          pos.set(clampMap(hf.x), hf.y, clampMap(hf.z));
          height.current = hf.y;
          vy.current = 0;
          set({ phase: "dive", prompt: null });
        } else {
          const spot = findFree(clampMap(hf.x + 5), clampMap(hf.z), 0.6, gy);
          hf.y = gy + 0.85;
          hf.pitch = 0;
          hf.roll = 0;
          hf.airborne = false;
          pos.set(spot.x, gy, spot.z);
          height.current = groundAt(spot.x, spot.z, gy + 4);
          set({ prompt: null });
        }
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- piloting Iron Man Suit (1st-person flying + 1-9 powers or Weapons) ---
    let inSuitWeapons = false;
    if (runtime.ironManMounted) {
      const im = runtime.ironMan;
      im.megaNukeCd = Math.max(0, im.megaNukeCd - dt);
      im.carpetDynCd = Math.max(0, im.carpetDynCd - dt);
      im.headMissileCd = Math.max(0, im.headMissileCd - dt);
      im.omniMissileCd = Math.max(0, im.omniMissileCd - dt);

      let ironManWm = store.ironManWeapons;
      if (pressed.has("Tab") || pressed.has("KeyV")) {
        ironManWm = !ironManWm;
        sound.weaponSwitch();
        set({ ironManWeapons: ironManWm });
      }

      // Speed toggle (6: up to 120 km/h normal vs Mach 40!)
      const maxSpeed = im.mach40 ? IRON_MAN_MACH40_SPEED : IRON_MAN_NORMAL_SPEED;
      const upDown = (k.has("Space") ? 1 : 0) - (k.has("ControlLeft") || k.has("KeyC") ? 1 : 0);

      if (im.mach40) {
        const thrust = fwd !== 0 ? fwd : k.has("ShiftLeft") || k.has("ShiftRight") ? 1 : 0;
        if (thrust > 0) im.speed = Math.min(maxSpeed, im.speed + 4200 * dt);
        else if (thrust < 0) im.speed = Math.max(-maxSpeed * 0.2, im.speed - 3600 * dt);
        else im.speed *= Math.exp(-1.5 * dt);

        MOVE.set(0, 0, 0).addScaledVector(AIM, im.speed * dt).addScaledVector(RIGHT, strafe * 45 * dt);
        MOVE.y += upDown * 42 * dt;
      } else {
        const horiz = Math.hypot(fwd, strafe) > 0 || upDown !== 0;
        const targetSpd = horiz ? maxSpeed : 0;
        im.speed += (targetSpd - im.speed) * (1 - Math.exp(-9 * dt));
        MOVE.set(0, 0, 0).addScaledVector(AIM, fwd).addScaledVector(RIGHT, strafe);
        if (MOVE.lengthSq() > 0) MOVE.normalize().multiplyScalar(im.speed * dt);
        MOVE.y += upDown * 24 * dt;
      }

      let nx = im.x + MOVE.x;
      let ny = im.y + MOVE.y;
      let nz = im.z + MOVE.z;

      // Wrap high-altitude airspace at Mach 40 so edge clamping never stalls flight
      const edge = mega ? 2700 : 1080;
      if (ny > 14 && im.mach40) {
        if (nx > edge) nx -= edge * 2;
        else if (nx < -edge) nx += edge * 2;
        if (nz > edge) nz -= edge * 2;
        else if (nz < -edge) nz += edge * 2;
      } else {
        nx = clampMap(nx);
        nz = clampMap(nz);
      }

      const floorY = groundAt(clampMap(nx), clampMap(nz), ny + 1.5, 0.5);
      if (ny < floorY) ny = floorY;
      im.x = nx;
      im.y = Math.min(ny, 850);
      im.z = nz;
      im.yaw = look.yaw;
      im.pitch = look.pitch;

      pos.set(im.x, im.y, im.z);
      height.current = im.y;
      runtime.altitude = im.y;
      runtime.view.ads = false;
      store.updateMaxSpeed(Math.abs(im.speed) * 3.6);

      // First-person camera view
      EYE.set(im.x, im.y + 1.65, im.z);
      cam.position.copy(EYE);
      cam.lookAt(EYE.x + AIM.x, EYE.y + AIM.y, EYE.z + AIM.z);
      const mach = Math.abs(im.speed) / SPEED_OF_SOUND_NAVAL;
      setFov(im.mach40 && mach > 1 ? Math.min(122, 86 + mach * 0.9) : 82 + Math.min(Math.abs(im.speed), 34) * 0.18);

      // Ability 1: Mega Nuke (covers whole map)
      if (!ironManWm && pressed.has("Digit1") && im.megaNukeCd <= 0) {
        im.megaNukeCd = 1.2;
        sound.missileLaunch();
        runtime.bombs.push({
          x: EYE.x + AIM.x * 2.5,
          y: EYE.y + AIM.y * 2.5,
          z: EYE.z + AIM.z * 2.5,
          vx: AIM.x * 95,
          vy: AIM.y * 95 - 12,
          vz: AIM.z * 95,
          mega: true,
        });
        store.pushFeed("IRON MAN: MEGA NUKE LAUNCHED!");
      }

      // Ability 2: Cover 300x300 area under person with Dynamite
      if (!ironManWm && pressed.has("Digit2") && im.carpetDynCd <= 0) {
        im.carpetDynCd = 0.8;
        sound.dynamitePlace();
        const cx = clampMap(im.x);
        const cz = clampMap(im.z);
        for (let dx = -150; dx <= 150; dx += 30) {
          for (let dz = -150; dz <= 150; dz += 30) {
            const px = clampMap(cx + dx);
            const pz = clampMap(cz + dz);
            const py = groundAt(px, pz, Math.max(im.y, 40));
            placeDynamite(px, py, pz, (dx + dz) * 0.1);
          }
        }
        store.pushFeed("IRON MAN: 300x300 Dynamite Carpet Deployed!");
      }

      // Ability 3: Toggle Invisibility
      if (!ironManWm && pressed.has("Digit3")) {
        im.invisible = !im.invisible;
        sound.cloak(im.invisible);
        set({ ironManInvisible: im.invisible });
      }

      // Ability 4 (or Left Click): Launch Missile from Head
      if (!ironManWm && (pressed.has("Digit4") || mouse.clicked) && (im.headMissileCd <= 0 || store.zeroReloadMutator)) {
        im.headMissileCd = 0.35;
        sound.missileLaunch();
        const msSpd = Math.max(520, Math.abs(im.speed) + 460);
        navalFleet.missiles.push({
          id: Date.now() + Math.random(),
          x: EYE.x + AIM.x * 1.4,
          y: EYE.y + 0.3 + AIM.y * 1.4,
          z: EYE.z + AIM.z * 1.4,
          vx: AIM.x * msSpd,
          vy: AIM.y * msSpd,
          vz: AIM.z * msSpd,
          yaw: look.yaw,
          life: 2.8,
        });
      }

      // Ability 5: Launch Missile in Every Direction (16-way 360 salvo)
      if (!ironManWm && pressed.has("Digit5") && im.omniMissileCd <= 0) {
        im.omniMissileCd = 0.8;
        sound.missileLaunch();
        const count = 16;
        const msSpd = 460;
        for (let kDir = 0; kDir < count; kDir++) {
          const ang = (kDir / count) * Math.PI * 2;
          const dx = -Math.sin(ang);
          const dz = -Math.cos(ang);
          const dy = kDir % 2 === 0 ? -0.14 : 0.05;
          navalFleet.missiles.push({
            id: Date.now() + Math.random() + kDir * 0.01,
            x: EYE.x + dx * 2,
            y: EYE.y + 0.2,
            z: EYE.z + dz * 2,
            vx: dx * msSpd,
            vy: dy * msSpd,
            vz: dz * msSpd,
            yaw: ang,
            life: 2.6,
          });
        }
        store.pushFeed("IRON MAN: 360° Missile Barrage Fired!");
      }

      // Ability 6: Toggle Speed (120 km/h <-> Mach 40)
      if (!ironManWm && pressed.has("Digit6")) {
        im.mach40 = !im.mach40;
        if (!im.mach40 && im.speed > IRON_MAN_NORMAL_SPEED) im.speed = IRON_MAN_NORMAL_SPEED;
        sound.ironManPower(im.mach40);
        set({ ironManMach40: im.mach40 });
      }

      // Ability 7: Toggle Poison Aura
      if (!ironManWm && pressed.has("Digit7")) {
        im.poisonAura = !im.poisonAura;
        sound.ironManPower(im.poisonAura);
        set({ ironManPoison: im.poisonAura });
      }

      // Ability 8: Toggle Unlimited Shield
      if (!ironManWm && pressed.has("Digit8")) {
        im.unlimitedShield = !im.unlimitedShield;
        sound.ironManPower(im.unlimitedShield);
        set({
          ironManShield: im.unlimitedShield,
          ...(im.unlimitedShield ? { shield: 100 } : {}),
        });
      }

      // Ability 9: Explode All Dynamite on the entire map
      if (!ironManWm && pressed.has("Digit9")) {
        const blown = detonateAllDynamite(null, pos, height.current, true, true);
        if (blown > 0) {
          sound.hitmarker(true);
          store.markHit();
          store.pushFeed(`IRON MAN: Detonated ALL ${blown} dynamites!`);
        } else {
          sound.emptyClick();
        }
      }

      // Continuous Poison Aura tick (damages nearby bots within 22m)
      if (im.poisonAura) {
        im.poisonTick += dt;
        if (im.poisonTick >= 0.2) {
          const tickDmg = 42 * im.poisonTick;
          im.poisonTick = 0;
          for (const b of runtime.bots) {
            if (!b.alive || !isHostileToBot(b, store.playerTeam)) continue;
            if (Math.hypot(b.pos.x - im.x, b.pos.y - im.y, b.pos.z - im.z) <= 22) {
              store.recordDamageDealt(tickDmg);
              if (hurtBot(b, tickDmg)) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
            }
          }
          for (const ally of runtime.allies) {
            if (!ally.alive) continue;
            if (Math.hypot(ally.pos.x - im.x, ally.pos.y - im.y, ally.pos.z - im.z) <= 22) {
              hurtAlly(ally, tickDmg, "your Poison Aura");
            }
          }
          for (const c of runtime.vehicles) {
            if (!c.destroyed && Math.hypot(c.x - im.x, c.y - im.y, c.z - im.z) <= 22) damageVehicle("car", c.id, tickDmg, true);
          }
          if (runtime.titanMech.active && !runtime.titanMech.defeated && distToGalactus(im.x, im.y, im.z) <= 24) {
            hurtTitanMech(tickDmg * 3, true);
          }
        }
      }
      if (im.unlimitedShield && store.shield < 100) {
        set({ shield: 100 });
      }

      const spdKmh = Math.round(Math.abs(im.speed) * 3.6);
      const speedBadge = im.mach40 ? `MACH ${mach.toFixed(1)} (${spdKmh} km/h)` : `${spdKmh}/120 km/h`;
      const pr = ironManWm
        ? `IRON MAN WEAPONS · ${speedBadge} · Keys 1-3 / 🧨 · Click fire · Tab/V Suit Powers · E exit`
        : `IRON MAN · ${speedBadge} · Keys 1-9 suit powers · Tab/V Weapons · E exit`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);

      // Exit suit cleanly with E
      let exitedSuit = false;
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("ironman", im.id, im.x, im.y, im.z)) {
        exitedSuit = true;
        exitIronManState();
        set({ prompt: null });
        const cx = clampMap(im.x);
        const cz = clampMap(im.z);
        const gy = groundAt(cx, cz, im.y + 1);
        im.x = cx;
        im.z = cz;
        im.y = gy;
        if (height.current - gy > 6) {
          pos.set(cx, height.current, cz);
          vy.current = 0;
          set({ phase: "dive" });
        } else {
          const spot = findFree(cx + 2.2, cz, 0.6, gy);
          pos.set(spot.x, gy, spot.z);
          height.current = gy;
        }
      }

      if (exitedSuit || !ironManWm) {
        pressed.clear();
        mouse.clicked = false;
        return;
      }
      inSuitWeapons = true;
    }

    // ---- flying a jet / helicopter -------------------------------
    if (runtime.piloting >= 0) {
      const a = runtime.aircraft[runtime.piloting]!;
      const jet = a.kind === "jet";
      a.yaw = look.yaw;
      a.pitch = THREE.MathUtils.clamp(look.pitch, -0.9, 0.9);
      if (jet) {
        const afterburner = k.has("ShiftLeft");
        a.speed = updateJetSpeed(a.speed, fwd, afterburner, dt);
        a.yaw -= strafe * 0.9 * dt;
        look.yaw = a.yaw;
        const lift = a.speed > 28 ? 1 : 0;
        a.x += -Math.sin(a.yaw) * Math.cos(a.pitch) * a.speed * dt;
        a.z += -Math.cos(a.yaw) * Math.cos(a.pitch) * a.speed * dt;
        a.y += (lift ? Math.sin(a.pitch) * Math.min(a.speed, 90) : -6) * dt;
      } else {
        const sp = 32;
        MOVE.set(0, 0, 0).addScaledVector(FORWARD, fwd).addScaledVector(RIGHT, strafe);
        if (MOVE.lengthSq() > 0) MOVE.normalize();
        a.speed = MOVE.length() * sp;
        a.x += MOVE.x * sp * dt;
        a.z += MOVE.z * sp * dt;
        a.y += ((k.has("ShiftLeft") ? 1 : 0) - (k.has("ControlLeft") || k.has("KeyC") ? 1 : 0)) * 18 * dt;
      }
      a.x = clampMap(a.x); a.z = clampMap(a.z);
      a.y = Math.min(320, a.y);
      const g = groundAt(a.x, a.z, a.y + 1, 2);
      if (a.y < g) { a.y = g; if (jet) a.speed *= Math.exp(-2 * dt); }
      pos.set(a.x, a.y, a.z);
      height.current = a.y;
      runtime.altitude = a.y;
      runtime.view.ads = false;
      syncVehicleHud(a.kind === "jet" ? `Fighter Jet ${a.id + 1}` : `Helicopter ${a.id + 1}`, a.hp, a.maxHp);
      store.updateMaxSpeed(Math.abs(a.speed) * 3.6);
      const back = jet ? 22 : 16;
      cam.position.set(a.x - AIM.x * back, a.y + (jet ? 6 : 5) - AIM.y * back, a.z - AIM.z * back);
      cam.lookAt(a.x + AIM.x * 10, a.y + 2 + AIM.y * 10, a.z + AIM.z * 10);
      setFov(80 + Math.min(a.speed, 220) * 0.12);
      const pr = jet
        ? `W/S throttle · A/D turn · mouse pitch · Shift afterburner${a.speed >= SPEED_OF_SOUND ? " · SUPERSONIC" : ""} · Click fire guns · SPACE nuke · E eject`
        : "W/S forward · A/D strafe · mouse turn · Shift rise · C descend · Click fire guns · SPACE nuke · E eject";
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      vehFireCd.current -= dt;
      if ((mouse.firing || mouse.clicked) && vehFireCd.current <= 0) {
        vehFireCd.current = 0.13;
        sound.gunshot("ar", 0.85);
        MUZ.set(a.x, a.y + 1.2, a.z).addScaledVector(AIM, 5);
        DIR.copy(AIM).normalize();
        const dh = hitDynamiteAlongRay(MUZ, DIR, 260, 1.8);
        let bestT = 260;
        let bestBot = -1;
        let bestAlly = -1;
        let bestVeh: null | { kind: "car" | "aircraft" | "hydrofoil" | "tank"; id: number } = null;
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
          BODY.set(bot.pos.x, bot.pos.y + 1, bot.pos.z);
          const tb = raySphere(MUZ, DIR, BODY, 1.1);
          if (tb !== null && tb < bestT) { bestT = tb; bestBot = bot.id; bestAlly = -1; }
        }
        for (const ally of runtime.allies) {
          if (!ally.alive) continue;
          BODY.set(ally.pos.x, ally.pos.y + 1, ally.pos.z);
          const ta = raySphere(MUZ, DIR, BODY, 1.1);
          if (ta !== null && ta < bestT) { bestT = ta; bestAlly = ally.id; bestBot = -1; }
        }
        for (const c of runtime.vehicles) {
          if (c.destroyed) continue;
          BODY.set(c.x, c.y + 0.9, c.z);
          const tv = raySphere(MUZ, DIR, BODY, 2.4);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "car", id: c.id }; }
        }
        for (const tk of runtime.tanks) {
          if (tk.destroyed) continue;
          BODY.set(tk.x, tk.y + 1.4, tk.z);
          const tv = raySphere(MUZ, DIR, BODY, 3.4);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "tank", id: tk.id }; }
        }
        for (const hf of navalFleet.hydrofoils) {
          if (hf.destroyed) continue;
          BODY.set(hf.x, hf.y + 0.9, hf.z);
          const tv = raySphere(MUZ, DIR, BODY, 3.4);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "hydrofoil", id: hf.id }; }
        }
        for (const ac of runtime.aircraft) {
          if (ac.destroyed || ac.id === a.id) continue;
          BODY.set(ac.x, ac.y + 1.5, ac.z);
          const tv = raySphere(MUZ, DIR, BODY, 4.2);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "aircraft", id: ac.id }; }
        }
        let hitMechAir = false;
        const tmT = hitGalactusRay(MUZ, DIR);
        if (tmT !== null && tmT < bestT) { bestT = tmT; bestBot = -1; bestAlly = -1; bestVeh = null; hitMechAir = true; }
        const hitT = dh && dh.dist <= bestT ? dh.dist : bestT;
        HIT.copy(MUZ).addScaledVector(DIR, hitT);
        addTracer(MUZ, HIT, false);
        if (dh && dh.dist <= bestT && !rayBlocked(MUZ, DIR, Math.max(0, dh.dist - 0.5))) {
          detonateDynamite(dh.dynamite, null, pos, height.current, true, true);
          sound.hitmarker(true);
          store.markHit();
        } else if (hitMechAir && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          sound.hitmarker(true);
          store.markHit();
          store.recordShot(true, 85);
          hurtTitanMech(85, true);
        } else if (bestVeh && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          damageVehicle(bestVeh.kind, bestVeh.id, 42, true);
          store.recordShot(true, 0);
        } else if (bestAlly >= 0 && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          sound.hitmarker(false);
          store.markHit();
          hurtAlly(runtime.allies[bestAlly]!, 42, "you");
        } else if (bestBot >= 0 && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          const b = runtime.bots[bestBot]!;
          sound.hitmarker(false);
          store.markHit();
          store.recordShot(true, 42);
          if (hurtBot(b, 42)) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
        } else {
          store.recordShot(false, 0);
        }
      }
      if (pressed.has("Space") && runtime.nukeCd <= 0) {
        runtime.nukeCd = NUKE_COOLDOWN;
        sound.missileLaunch();
        const vx = jet ? -Math.sin(a.yaw) * a.speed : MOVE.x * 32;
        const vz = jet ? -Math.cos(a.yaw) * a.speed : MOVE.z * 32;
        runtime.bombs.push({ x: a.x, y: a.y - 1.5, z: a.z, vx: vx * 0.8, vy: -4, vz: vz * 0.8 });
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("aircraft", a.id, a.x, a.y, a.z)) {
        runtime.piloting = -1;
        clearVehicleHud();
        a.speed = 0;
        const gy = groundAt(a.x, a.z, a.y + 0.5);
        set({ prompt: null });
        if (a.y - gy > 6) {
          height.current = a.y - 2;
          set({ phase: "dive" });
        } else {
          const spot = gy <= 0.1 ? findFree(a.x + 4, a.z, 0.6) : { x: a.x + 3, z: a.z };
          pos.set(spot.x, gy, spot.z);
          height.current = gy;
        }
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- riding a bus / taxi -------------------------------------
    if (runtime.riding >= 0) {
      const v = runtime.transit[runtime.riding]!;
      const ty = v.y ?? 0;
      pos.set(v.x, ty, v.z);
      height.current = ty;
      runtime.view.ads = false;
      const back = v.kind === "bus" ? 14 : 9;
      cam.position.set(v.x - AIM.x * back, ty + 5 - AIM.y * back * 0.5, v.z - AIM.z * back);
      cam.lookAt(v.x + AIM.x * 6, ty + 2, v.z + AIM.z * 6);
      setFov(78);
      const pr = `Riding ${v.kind} · Press E to get off`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("transit", v.id, v.x, ty, v.z)) {
        runtime.riding = -1;
        const spot = findFree(v.x + Math.cos(v.yaw) * 3, v.z - Math.sin(v.yaw) * 3, 0.6, ty);
        pos.set(spot.x, ty, spot.z);
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- driving an armored tank ---------------------------------
    if (runtime.tank >= 0 && runtime.tanks[runtime.tank]) {
      const tk = runtime.tanks[runtime.tank]!;
      tk.fireCd = Math.max(0, tk.fireCd - dt);
      const turboMul = runtime.clock < runtime.vehTurboUntil ? 1.55 : 1;
      const max = (k.has("ShiftLeft") || k.has("ShiftRight") ? 24 : 17) * turboMul;
      if (fwd > 0) tk.speed = Math.min(max, tk.speed + 14 * dt);
      else if (fwd < 0) tk.speed = Math.max(-8, tk.speed - 16 * dt);
      else tk.speed *= Math.exp(-2.2 * dt);
      tk.yaw -= strafe * 1.25 * dt;

      let turretDiff = look.yaw - tk.turretYaw;
      while (turretDiff > Math.PI) turretDiff -= Math.PI * 2;
      while (turretDiff < -Math.PI) turretDiff += Math.PI * 2;
      tk.turretYaw += turretDiff * (1 - Math.exp(-8 * dt));

      const nx = clampMap(tk.x - Math.sin(tk.yaw) * tk.speed * dt);
      const nz = clampMap(tk.z - Math.cos(tk.yaw) * tk.speed * dt);
      const tankDeckY = carrierDeckFloorAt(nx, nz, tk.y);
      const nextGround = Math.max((naval || mega || sky) ? groundAt(nx, nz, tk.y + 4) : 0, tankDeckY ?? -999);
      if (collides(nx, nz, 2.3, tk.y) || (tankDeckY === null && ((naval && nextGround < 0.65) || (sky && nextGround < 6)))) tk.speed *= -0.25;
      else {
        tk.x = nx;
        tk.z = nz;
        tk.y = nextGround;
      }
      pos.set(tk.x, tk.y, tk.z);
      height.current = tk.y;
      runtime.altitude = tk.y;
      runtime.view.ads = false;
      syncVehicleHud(tk.name, tk.hp, tk.maxHp);
      store.updateMaxSpeed(Math.abs(tk.speed) * 3.6);

      const camBack = 12;
      cam.position.set(
        tk.x + Math.sin(look.yaw) * camBack,
        tk.y + 5.2 - AIM.y * 5.5,
        tk.z + Math.cos(look.yaw) * camBack,
      );
      cam.lookAt(
        tk.x - Math.sin(look.yaw) * 18,
        tk.y + 2.2 + AIM.y * 14,
        tk.z - Math.cos(look.yaw) * 18,
      );
      setFov(78 + Math.abs(tk.speed) * 0.28);

      const pr = `${tk.name} · W/S drive · A/D turn · Mouse aim turret · SPACE/click fire 120mm cannon · E exit`;
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if ((pressed.has("Space") || mouse.clicked) && (tk.fireCd <= 0 || store.zeroReloadMutator)) {
        tk.fireCd = 1.05;
        sound.tankFire();
        const muzzleSpeed = 190;
        const cpT = Math.cos(THREE.MathUtils.clamp(look.pitch, -0.2, 0.55));
        const spT = Math.sin(THREE.MathUtils.clamp(look.pitch, -0.2, 0.55));
        const vx = -Math.sin(tk.turretYaw) * cpT * muzzleSpeed;
        const vyShell = spT * muzzleSpeed + 3;
        const vz = -Math.cos(tk.turretYaw) * cpT * muzzleSpeed;
        runtime.shells.push({
          id: Date.now() + Math.random(),
          x: tk.x - Math.sin(tk.turretYaw) * 4.8,
          y: tk.y + 2.15,
          z: tk.z - Math.cos(tk.turretYaw) * 4.8,
          vx,
          vy: vyShell,
          vz,
          life: 2.8,
          shooterBotId: null,
        });
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("tank", tk.id, tk.x, tk.y, tk.z)) {
        tk.speed = 0;
        runtime.tank = -1;
        clearVehicleHud();
        exitIronManState();
        const spot = findFree(tk.x + Math.cos(tk.yaw) * 3.4, tk.z - Math.sin(tk.yaw) * 3.4, 0.6, tk.y);
        pos.set(spot.x, tk.y, spot.z);
        height.current = tk.y;
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- Hulkbuster Mech Suit ------------------------------------
    if (runtime.mech >= 0 && runtime.mechs[runtime.mech]) {
      const bm = runtime.mechs[runtime.mech]!;
      bm.fireCd = Math.max(0, bm.fireCd - dt);
      bm.rocketCd = Math.max(0, bm.rocketCd - dt);
      bm.stompCd = Math.max(0, bm.stompCd - dt);
      bm.yaw = look.yaw;
      const turboMul = runtime.clock < runtime.vehTurboUntil ? 1.55 : 1;
      const topSpd = (k.has("ShiftLeft") ? 42 : 24) * turboMul;
      const moveX = -Math.sin(bm.yaw) * fwd + Math.cos(bm.yaw) * strafe;
      const moveZ = -Math.cos(bm.yaw) * fwd - Math.sin(bm.yaw) * strafe;
      const mag = Math.hypot(moveX, moveZ);
      bm.speed = mag > 0 ? topSpd : bm.speed * Math.exp(-8 * dt);
      if (mag > 0) {
        const mx = clampMap(bm.x + (moveX / mag) * topSpd * dt);
        const mz = clampMap(bm.z + (moveZ / mag) * topSpd * dt);
        if (!collides(mx, mz, 1.5, bm.y + 1)) {
          bm.x = mx;
          bm.z = mz;
        }
      }
      const mechDeckY = carrierDeckFloorAt(bm.x, bm.z, bm.y);
      const nextY = Math.max(groundAt(bm.x, bm.z, bm.y + 5), mechDeckY ?? -999);
      bm.y = nextY > bm.y ? Math.min(nextY, bm.y + 18 * dt) : Math.max(nextY, bm.y - 24 * dt);
      if (sky && mechDeckY === null && bm.y < 3.5) {
        const rescue = findFree(0, 0, 2.8, SKY_DECK_Y + 4);
        bm.x = rescue.x; bm.z = rescue.z; bm.y = SKY_DECK_Y + 2;
        sound.launchPad();
        store.pushFeed("☁ Hulkbuster Thrusters triggered Thermal Cloud Updraft!");
      }
      pos.set(bm.x, bm.y, bm.z);
      height.current = bm.y;
      runtime.altitude = bm.y;
      runtime.view.ads = false;
      cam.position.set(bm.x + Math.sin(look.yaw) * 10, bm.y + 5.6 - Math.sin(look.pitch) * 3.5, bm.z + Math.cos(look.yaw) * 10);
      cam.lookAt(bm.x - Math.sin(look.yaw) * 12, bm.y + 3.4 + Math.sin(look.pitch) * 8, bm.z - Math.cos(look.yaw) * 12);
      setFov(82 + (k.has("ShiftLeft") && mag > 0 ? 10 : 0));
      syncVehicleHud(bm.name, bm.hp, bm.maxHp);
      store.updateMaxSpeed(bm.speed * 3.6);
      const pr = "W/S/A/D stride (Shift boost) · Click Twin Gatlings · Space Rocket+Stomp · E exit";
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      if ((mouse.firing || mouse.clicked) && bm.fireCd <= 0) {
        bm.fireCd = 0.095;
        sound.gunshot("smg", 0.9);
        const side = Math.sin(runtime.clock * 30) >= 0 ? -1.55 : 1.55;
        MUZ.set(bm.x + Math.cos(bm.yaw) * side, bm.y + 2.55, bm.z - Math.sin(bm.yaw) * side).addScaledVector(AIM, 1.4);
        DIR.copy(AIM).normalize();
        let bestT = 180;
        let bestBot = -1;
        let hitTitanT: number | null = null;
        let hitTurMech = -1;
        let hitVaultMech = false;
        const tmHit = hitGalactusRay(MUZ, DIR);
        if (tmHit !== null && tmHit < bestT) { bestT = tmHit; hitTitanT = tmHit; }
        const scMech = runtime.skyCarrier;
        if (scMech.active && (store.battleMode === "heist" || store.battleMode === "heist_tutorial")) {
          for (const tur of scMech.aaTurrets) {
            if (tur.destroyed) continue;
            const tx = scMech.x + tur.lx;
            const tz = scMech.z + tur.lz;
            const t1 = raySphere(MUZ, DIR, BODY.set(tx, scMech.y + scMech.deckY + 2.2, tz), 4.2);
            const t2 = raySphere(MUZ, DIR, BODY.set(tx, scMech.y + scMech.deckY + 4.2, tz), 4.2);
            const tTur = t1 !== null && t2 !== null ? Math.min(t1, t2) : (t1 ?? t2);
            if (tTur !== null && tTur < bestT) {
              bestT = tTur;
              hitTurMech = tur.id;
              hitVaultMech = false;
              hitTitanT = null;
            }
          }
        }
        if (scMech.active && !scMech.vaultOpened) {
          const scScale = scMech.scale || 1;
          const vx = scMech.x + Math.sin(scMech.yaw) * 30 * scScale;
          const vyVault = scMech.y + 6.2 * scScale;
          const vz = scMech.z + Math.cos(scMech.yaw) * 30 * scScale;
          const tVault = raySphere(MUZ, DIR, BODY.set(vx, vyVault, vz), 4.8 * scScale);
          if (tVault !== null && tVault < bestT) {
            bestT = tVault;
            hitVaultMech = true;
            hitTurMech = -1;
            hitTitanT = null;
          }
        }
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
          const t = raySphere(MUZ, DIR, BODY.set(bot.pos.x, bot.pos.y + 1.1, bot.pos.z), 1.05);
          if (t !== null && t < bestT) { bestT = t; bestBot = bot.id; hitTurMech = -1; hitVaultMech = false; hitTitanT = null; }
        }
        HIT.copy(MUZ).addScaledVector(DIR, bestT);
        addTracer(MUZ, HIT, false, "rail");
        const furyMul = store.relics.includes("fury") ? 1.2 : 1;
        const zoneMul = (store.battleMode === "team" && store.teamZonesOwned >= 2 ? 1.2 : 1) * furyMul;
        const dyn = hitDynamiteAlongRay(MUZ, DIR, bestT + 2, 1.2);
        if (dyn) {
          detonateDynamite(dyn.dynamite, null, pos, height.current, true, true);
        } else if (hitTurMech >= 0) {
          const tur = scMech.aaTurrets[hitTurMech];
          const dmg = 65 * zoneMul;
          if (tur && damageCarrierTurret(hitTurMech, dmg)) {
            emitDmgPopup(scMech.x + tur.lx, scMech.y + scMech.deckY + 5.5, scMech.z + tur.lz, dmg, "#fb7185", true);
          }
        } else if (hitVaultMech) {
          const scScale = scMech.scale || 1;
          const vx = scMech.x + Math.sin(scMech.yaw) * 30 * scScale;
          const vyVault = scMech.y + 6.2 * scScale;
          const vz = scMech.z + Math.cos(scMech.yaw) * 30 * scScale;
          const dmg = 65 * zoneMul;
          if (damageSkyCarrierVault(dmg)) emitDmgPopup(vx, vyVault + 4, vz, dmg, "#f472b6", true);
        } else if (hitTitanT !== null && bestBot < 0) {
          hurtTitanMech(85 * zoneMul, true);
          sound.hitmarker(true);
          store.markHit();
        } else if (bestBot >= 0) {
          const b = runtime.bots[bestBot]!;
          const d = 48 * zoneMul;
          store.recordShot(true, d);
          sound.hitmarker(false);
          store.markHit();
          if (hurtBot(b, d)) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
        }
      }
      if (pressed.has("Space") && bm.rocketCd <= 0) {
        bm.rocketCd = 1.8;
        sound.missileLaunch();
        sound.explosion("dynamite", 0);
        runtime.blasts.push({ x: bm.x, y: bm.y + 0.5, z: bm.z, life: 0.75, radius: 16 });
        for (const sx of [-1.4, 1.4]) {
          runtime.rockets.push({
            id: Date.now() + Math.random() + sx,
            x: bm.x + Math.cos(bm.yaw) * sx + AIM.x * 3.4,
            y: bm.y + 3.8 + Math.max(0, AIM.y) * 1.6,
            z: bm.z - Math.sin(bm.yaw) * sx + AIM.z * 3.4,
            vx: AIM.x * 105,
            vy: AIM.y * 105 + 4,
            vz: AIM.z * 105,
            life: 3.4,
            shooterBotId: null,
            shooterAllyId: null,
            shooterMechId: bm.id,
          });
        }
        for (const b of runtime.bots) {
          if (!b.alive || !isHostileToBot(b, store.playerTeam)) continue;
          if (Math.hypot(b.pos.x - bm.x, b.pos.z - bm.z) < 16 && hurtBot(b, 140)) {
            store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
          }
        }
        if (runtime.titanMech.active && !runtime.titanMech.defeated && distToGalactus(bm.x, bm.y, bm.z) < 22) {
          hurtTitanMech(220, true);
        }
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("mech", bm.id, bm.x, bm.y, bm.z)) {
        bm.speed = 0;
        runtime.mech = -1;
        clearVehicleHud();
        exitIronManState();
        const spot = findFree(bm.x + Math.cos(bm.yaw) * 3.2, bm.z - Math.sin(bm.yaw) * 3.2, 0.6, bm.y);
        pos.set(spot.x, bm.y, spot.z);
        height.current = bm.y;
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- vehicles ------------------------------------------------
    if (runtime.driving >= 0) {
      const v = runtime.vehicles[runtime.driving]!;
      const turboMul = runtime.clock < runtime.vehTurboUntil ? 1.55 : 1;
      const max = (k.has("ShiftLeft") ? 38 : 26) * turboMul;
      if (fwd > 0) v.speed = Math.min(max, v.speed + 18 * dt);
      else if (fwd < 0) v.speed = Math.max(-9, v.speed - 22 * dt);
      else v.speed *= Math.exp(-1.2 * dt);
      if (k.has("Space")) v.speed *= Math.exp(-4 * dt);
      const steer = Math.min(1, Math.abs(v.speed) / 6) * Math.sign(v.speed);
      v.yaw -= strafe * 1.9 * steer * dt;
      const nx = clampMap(v.x - Math.sin(v.yaw) * v.speed * dt);
      const nz = clampMap(v.z - Math.cos(v.yaw) * v.speed * dt);
      const carDeckY = carrierDeckFloorAt(nx, nz, v.y);
      const nextGround = Math.max((naval || mega || sky) ? groundAt(nx, nz, v.y + 4) : 0, carDeckY ?? -999);
      if (collides(nx, nz, 1.6, v.y) || (carDeckY === null && ((naval && nextGround < 0.7) || (sky && nextGround < 6)))) v.speed *= -0.3;
      else {
        v.x = nx;
        v.z = nz;
        v.y = nextGround;
      }
      pos.set(v.x, v.y, v.z);
      height.current = v.y;
      runtime.altitude = v.y;
      runtime.view.ads = false;
      const cy = v.yaw + (look.yaw - v.yaw) * 0;
      look.yaw += (v.yaw - look.yaw) * (1 - Math.exp(-3 * dt));
      cam.position.set(v.x + Math.sin(look.yaw) * 9, v.y + 4.2, v.z + Math.cos(look.yaw) * 9);
      cam.lookAt(v.x - Math.sin(cy) * 4, v.y + 1.4, v.z - Math.cos(cy) * 4);
      setFov(80 + Math.abs(v.speed) * 0.3);
      syncVehicleHud(`Car ${v.id + 1}`, v.hp, v.maxHp);
      store.updateMaxSpeed(Math.abs(v.speed) * 3.6);
      const pr = "W/S/A/D drive · Left click fire · E exit";
      applyVehicleLoot(pr, runtime.piloting >= 0 || runtime.hydrofoil >= 0 || runtime.vessel >= 0 || runtime.mooredShip >= 0 ? 6.5 : 4.5);
      vehFireCd.current -= dt;
      if ((mouse.firing || mouse.clicked) && vehFireCd.current <= 0) {
        vehFireCd.current = 0.16;
        sound.gunshot("smg", 0.85);
        MUZ.set(v.x, v.y + 1.5, v.z).addScaledVector(AIM, 2.4);
        DIR.copy(AIM).normalize();
        const dh = hitDynamiteAlongRay(MUZ, DIR, 120, 1.4);
        let bestT = 120;
        let bestBot = -1;
        let bestAlly = -1;
        let bestVeh: null | { kind: "car" | "aircraft" | "hydrofoil" | "tank"; id: number } = null;
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
          BODY.set(bot.pos.x, bot.pos.y + 1, bot.pos.z);
          const tb = raySphere(MUZ, DIR, BODY, 0.9);
          if (tb !== null && tb < bestT) { bestT = tb; bestBot = bot.id; bestAlly = -1; }
        }
        for (const ally of runtime.allies) {
          if (!ally.alive) continue;
          BODY.set(ally.pos.x, ally.pos.y + 1, ally.pos.z);
          const ta = raySphere(MUZ, DIR, BODY, 0.9);
          if (ta !== null && ta < bestT) { bestT = ta; bestAlly = ally.id; bestBot = -1; }
        }
        for (const c of runtime.vehicles) {
          if (c.destroyed || c.id === v.id) continue;
          BODY.set(c.x, c.y + 0.9, c.z);
          const tv = raySphere(MUZ, DIR, BODY, 2.4);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "car", id: c.id }; }
        }
        for (const tk of runtime.tanks) {
          if (tk.destroyed) continue;
          BODY.set(tk.x, tk.y + 1.4, tk.z);
          const tv = raySphere(MUZ, DIR, BODY, 3.4);
          if (tv !== null && tv < bestT) { bestT = tv; bestBot = -1; bestAlly = -1; bestVeh = { kind: "tank", id: tk.id }; }
        }
        let hitMechCar = false;
        const tmTC = hitGalactusRay(MUZ, DIR);
        if (tmTC !== null && tmTC < bestT) { bestT = tmTC; bestBot = -1; bestAlly = -1; bestVeh = null; hitMechCar = true; }
        const hitT = dh && dh.dist <= bestT ? dh.dist : bestT;
        HIT.copy(MUZ).addScaledVector(DIR, hitT);
        addTracer(MUZ, HIT, false);
        if (dh && dh.dist <= bestT && !rayBlocked(MUZ, DIR, Math.max(0, dh.dist - 0.5))) {
          detonateDynamite(dh.dynamite, null, pos, height.current, true, true);
          sound.hitmarker(true);
          store.markHit();
        } else if (hitMechCar && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          sound.hitmarker(true);
          store.markHit();
          store.recordShot(true, 48);
          hurtTitanMech(48, true);
        } else if (bestVeh && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          damageVehicle(bestVeh.kind, bestVeh.id, 24, true);
          store.recordShot(true, 0);
        } else if (bestAlly >= 0 && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          sound.hitmarker(false);
          store.markHit();
          hurtAlly(runtime.allies[bestAlly]!, 24, "you");
        } else if (bestBot >= 0 && !rayBlocked(MUZ, DIR, Math.max(0, bestT - 0.5))) {
          const b = runtime.bots[bestBot]!;
          sound.hitmarker(false);
          store.markHit();
          store.recordShot(true, 24);
          if (hurtBot(b, 24)) store.addKill(b.name, { isBoss: b.isBoss, isLeader: b.isLeader });
        } else {
          store.recordShot(false, 0);
        }
      }
      if (pressed.has("KeyE") && !tryOnlyVehicleHopOrStay("car", v.id, v.x, v.y, v.z)) {
        v.speed = 0;
        runtime.driving = -1;
        clearVehicleHud();
        const spot = findFree(v.x + Math.cos(v.yaw) * 2.5, v.z - Math.sin(v.yaw) * 2.5, 0.6, v.y);
        pos.set(spot.x, v.y, spot.z);
        height.current = v.y;
        set({ prompt: null });
      }
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    if (store.onlyVehiclesMode && !inSuitWeapons) {
      const fallbackMount = mountPlayerInBestVehicle(pos.x, height.current, pos.z, false);
      pos.set(fallbackMount.x, fallbackMount.y, fallbackMount.z);
      height.current = fallbackMount.y;
      look.yaw = fallbackMount.yaw;
      pressed.clear();
      mouse.clicked = false;
      return;
    }

    // ---- launch pads (static + portable) & sky thermal updrafts ----
    if (!inSuitWeapons) {
      let bounced = false;
      for (const pad of PADS) {
        if (Math.abs(pad.x - pos.x) < 1.8 && Math.abs(pad.z - pos.z) < 1.8) {
          const padY = groundAt(pad.x, pad.z, height.current + 3);
          if (Math.abs(height.current - padY) < 1.8) {
            bounced = true;
            break;
          }
        }
      }
      if (!bounced) {
        for (const pad of runtime.portablePads) {
          if (Math.abs(pad.x - pos.x) < 2.2 && Math.abs(pad.z - pos.z) < 2.2 && Math.abs(pad.y - height.current) < 2.8) {
            bounced = true;
            break;
          }
        }
      }
      const nearOcFoot = runtime.omegaChests.some((oc) => !oc.opened && Math.hypot(oc.x - pos.x, oc.z - pos.z) < 7);
      if (!bounced && sky && !nearOcFoot && height.current <= 1.5 && groundAt(pos.x, pos.z, 6) < 6) {
        bounced = true;
        store.pushFeed("☁ Thermal Cloud Updraft! Boosting back to the Citadel!");
      }
      if (bounced) {
        sound.launchPad();
        height.current = Math.max(height.current + 72, 82);
        vy.current = 0;
        set({ phase: "dive", prompt: null, reloading: false, using: null });
        reloadT.current = 0;
        useT.current = 0;
        pressed.clear();
        mouse.clicked = false;
        return;
      }
    }

    // ---- on foot & 180 km/h Jetpack ------------------------------
    const crouching = !inSuitWeapons && (k.has("ControlLeft") || k.has("KeyC"));
    const w = store.slots[store.slot] ?? null;
    const spec = w ? WEAPONS[w.kind] : null;
    const aiming = mouse.aiming && !!w && !store.dynamiteSelected;
    let floor = inSuitWeapons ? height.current : groundAt(pos.x, pos.z, height.current);
    if (!inSuitWeapons && currentMap === "city" && height.current >= TRAIN_ROOF - 1.5 && carUnder(pos.x, pos.z) >= 0) floor = Math.max(floor, TRAIN_ROOF);
    const onGroundBefore = !inSuitWeapons && height.current <= floor + 0.05;

    if (!inSuitWeapons) {
      if (pressed.has("KeyJ") && !inAnyVehicle) {
        if (runtime.jetpackActive) {
          runtime.jetpackActive = false;
        } else if (runtime.jetpackFuel > 0) {
          runtime.jetpackActive = true;
          vy.current = Math.max(vy.current, 6.5);
          sound.jump();
        } else {
          store.pushFeed("Jetpack out of fuel! Visit any ⛽ Refuel Station.");
        }
        set({ jetpackActive: runtime.jetpackActive });
      } else if (!onGroundBefore && pressed.has("Space") && !runtime.jetpackActive && runtime.jetpackFuel > 0) {
        runtime.jetpackActive = true;
        vy.current = Math.max(vy.current, 5.5);
        set({ jetpackActive: true });
      }
    }

    const launchGrappleHook = (rangeM: number, freeQuick: boolean): boolean => {
      let bestVehT = rangeM;
      let vehTarget: { kind: "car" | "tank" | "hydrofoil" | "aircraft"; id: number; x: number; y: number; z: number } | null = null;
      for (const ac of runtime.aircraft) {
        if (ac.destroyed) continue;
        BODY.set(ac.x, ac.y + 1.5, ac.z);
        const tv = raySphere(EYE, AIM, BODY, 5.5);
        if (tv !== null && tv >= 3 && tv < bestVehT) { bestVehT = tv; vehTarget = { kind: "aircraft", id: ac.id, x: ac.x, y: ac.y + 1.5, z: ac.z }; }
      }
      for (const tk of runtime.tanks) {
        if (tk.destroyed) continue;
        BODY.set(tk.x, tk.y + 1.4, tk.z);
        const tv = raySphere(EYE, AIM, BODY, 4.2);
        if (tv !== null && tv >= 3 && tv < bestVehT) { bestVehT = tv; vehTarget = { kind: "tank", id: tk.id, x: tk.x, y: tk.y + 1.4, z: tk.z }; }
      }
      for (const hf of navalFleet.hydrofoils) {
        if (hf.destroyed) continue;
        BODY.set(hf.x, hf.y + 0.9, hf.z);
        const tv = raySphere(EYE, AIM, BODY, 4.2);
        if (tv !== null && tv >= 3 && tv < bestVehT) { bestVehT = tv; vehTarget = { kind: "hydrofoil", id: hf.id, x: hf.x, y: hf.y + 0.9, z: hf.z }; }
      }
      for (const c of runtime.vehicles) {
        if (c.destroyed) continue;
        BODY.set(c.x, c.y + 0.9, c.z);
        const tv = raySphere(EYE, AIM, BODY, 3.2);
        if (tv !== null && tv >= 3 && tv < bestVehT) { bestVehT = tv; vehTarget = { kind: "car", id: c.id, x: c.x, y: c.y + 0.9, z: c.z }; }
      }

      if (vehTarget && !rayBlocked(EYE, AIM, Math.max(0, bestVehT - 1))) {
        HIT.set(vehTarget.x, vehTarget.y, vehTarget.z);
        addTracer(MUZ, HIT, false, "grapple");
        runtime.grapplePull = {
          x: vehTarget.x,
          y: vehTarget.y,
          z: vehTarget.z,
          t: 2.5,
          vehicleTarget: { kind: vehTarget.kind, id: vehTarget.id },
        };
        runtime.jetpackActive = false;
        set({ jetpackActive: false });
        if (freeQuick) sound.gunshot("grapple");
        return true;
      }

      let hookT: number | null = null;
      let hx = 0;
      let hy = 0;
      let hz = 0;
      for (let d = 3; d <= rangeM; d += 1.5) {
        const px = EYE.x + AIM.x * d;
        const py = EYE.y + AIM.y * d;
        const pz = EYE.z + AIM.z * d;
        const gy = groundAt(px, pz, py + 1.5, 0.35);
        if (py <= gy || collides(px, pz, 0.35, py)) {
          hookT = d;
          hx = clampMap(px);
          hy = Math.max(gy, py);
          hz = clampMap(pz);
          break;
        }
      }
      HIT.copy(EYE).addScaledVector(AIM, hookT ?? rangeM);
      addTracer(MUZ, HIT, false, "grapple");
      if (hookT !== null) {
        runtime.grapplePull = { x: hx, y: hy + 0.8, z: hz, t: 1.8 };
        runtime.jetpackActive = false;
        set({ jetpackActive: false });
        if (freeQuick) sound.gunshot("grapple");
        return true;
      }
      store.pushFeed(`Grapple missed — aim within ${rangeM}m of a surface or vehicle!`);
      return false;
    };

    if (!inSuitWeapons && pressed.has("KeyQ") && !runtime.grapplePull && runtime.grappleCd <= 0 && useT.current <= 0) {
      MUZ.copy(EYE).addScaledVector(RIGHT, 0.22).addScaledVector(AIM, 0.6);
      MUZ.y -= 0.18;
      if (launchGrappleHook(130, true)) {
        runtime.grappleCd = 9;
      }
    }

    if (store.relics.includes("aegis") && store.inZone && store.shield < 100) {
      const nextSh = Math.min(100, store.shield + 3 * dt);
      set({ shield: nextSh });
    }
    if (store.crownHolderPower) {
      const nextSh = Math.min(100, store.shield + 2 * dt);
      if (nextSh !== store.shield) set({ shield: nextSh });
    }

    let moving = false;
    if (!inSuitWeapons) {
      const overdriveActive = runtime.overdriveUntil > runtime.clock;
      const jetFlying = runtime.jetpackActive && (runtime.jetpackFuel > 0 || overdriveActive);
      const sprinting = k.has("ShiftLeft") && fwd > 0 && !aiming && !crouching && useT.current <= 0;
      const thrusterMul = (store.relics.includes("thruster") ? 1.28 : 1) * (store.crownHolderPower ? 1.18 : 1);
      const speed = (jetFlying ? (overdriveActive ? JETPACK_SPEED * 1.333 : JETPACK_SPEED) : crouching ? CROUCH : aiming ? ADS : sprinting ? SPRINT : useT.current > 0 ? ADS : WALK) * thrusterMul;
      MOVE.set(0, 0, 0).addScaledVector(FORWARD, fwd).addScaledVector(RIGHT, strafe);
      moving = MOVE.lengthSq() > 0;
    if (runtime.grapplePull) {
      const gp = runtime.grapplePull;
      gp.t -= dt;
      if (gp.vehicleTarget) {
        const vt = gp.vehicleTarget;
        if (vt.kind === "aircraft") {
          const ac = runtime.aircraft[vt.id];
          if (ac && !ac.destroyed) { gp.x = ac.x; gp.y = ac.y + 1.4; gp.z = ac.z; }
        } else if (vt.kind === "tank") {
          const tk = runtime.tanks[vt.id];
          if (tk && !tk.destroyed) { gp.x = tk.x; gp.y = tk.y + 1.4; gp.z = tk.z; }
        } else if (vt.kind === "hydrofoil") {
          const hf = navalFleet.hydrofoils[vt.id];
          if (hf && !hf.destroyed) { gp.x = hf.x; gp.y = hf.y + 1; gp.z = hf.z; }
        } else {
          const c = runtime.vehicles[vt.id];
          if (c && !c.destroyed) { gp.x = c.x; gp.y = c.y + 1; gp.z = c.z; }
        }
      }
      const dx = gp.x - pos.x;
      const dy = gp.y - height.current;
      const dz = gp.z - pos.z;
      const distGp = Math.hypot(dx, dy, dz);
      const arriveDist = gp.vehicleTarget ? 6.0 : 3.2;
      if (distGp < arriveDist || gp.t <= 0 || pressed.has("Space")) {
        if (gp.vehicleTarget && distGp < arriveDist && !pressed.has("Space")) {
          const vt = gp.vehicleTarget;
          const ejectEnemyDriver = (driverTag: number | null, label: string) => {
            if (driverTag === null) return;
            clearDriverOccupant(driverTag);
            if (driverTag >= 0) {
              const eb = runtime.bots[driverTag];
              if (eb && eb.alive && isHostileToBot(eb, store.playerTeam)) {
                eb.pos.set(gp.x + 3, gp.y + 2, gp.z + 3);
                if (hurtBot(eb, 75)) store.addKill(eb.name, { isBoss: eb.isBoss, isLeader: eb.isLeader });
                store.pushFeed(`🪝 SKYJACKED ${eb.name}'s ${label}!`);
                return;
              }
            }
            store.pushFeed(`🪝 Grappled into ${label}!`);
          };
          if (vt.kind === "aircraft") {
            const ac = runtime.aircraft[vt.id];
            if (ac && !ac.destroyed) {
              ejectEnemyDriver(ac.pilotBotId, ac.kind === "jet" ? "Fighter Jet" : "Helicopter");
              ac.pilotBotId = null;
              cancelActions();
              sound.vehicleMount(ac.kind === "jet" ? "jet" : "heli");
              runtime.piloting = vt.id;
              look.yaw = ac.yaw;
              look.pitch = 0;
              set({ prompt: null });
            }
          } else if (vt.kind === "tank") {
            const tk = runtime.tanks[vt.id];
            if (tk && !tk.destroyed) {
              ejectEnemyDriver(tk.driverBotId, tk.name);
              tk.driverBotId = null;
              cancelActions();
              sound.vehicleMount("tank");
              runtime.tank = vt.id;
              look.yaw = tk.turretYaw;
              set({ prompt: null });
            }
          } else if (vt.kind === "hydrofoil") {
            const hf = navalFleet.hydrofoils[vt.id];
            if (hf && !hf.destroyed) {
              ejectEnemyDriver(hf.pilotBotId, hf.name);
              hf.pilotBotId = null;
              cancelActions();
              sound.vehicleMount("hydrofoil");
              runtime.hydrofoil = vt.id;
              set({ prompt: null });
            }
          } else {
            const c = runtime.vehicles[vt.id];
            if (c && !c.destroyed) {
              ejectEnemyDriver(c.botDriver, "Combat Car");
              c.botDriver = null;
              cancelActions();
              sound.vehicleMount("car");
              runtime.driving = vt.id;
              look.yaw = c.yaw;
              set({ prompt: null });
            }
          }
        } else if (pressed.has("Space")) {
          vy.current = 13;
        }
        runtime.grapplePull = null;
      } else {
        const pullSpd = 60;
        const step = Math.min(distGp, pullSpd * dt) / distGp;
        moveWithCollision(pos, dx * step, dz * step, 0.45, height.current);
        height.current = Math.min(240, height.current + dy * step);
        vy.current = 0;
        store.updateMaxSpeed(pullSpd * 3.6);
        MUZ.set(pos.x, height.current + 1.35, pos.z);
        HIT.set(gp.x, gp.y, gp.z);
        addTracer(MUZ, HIT, false, "grapple");
      }
    } else if (moving) {
      MOVE.normalize().multiplyScalar(speed * dt);
      moveWithCollision(pos, MOVE.x, MOVE.z, 0.45, height.current);
      if (store.battleMode === "tutorial" && store.tutorialStep === 1) {
        tutMoveDist.current += speed * dt;
        if (tutMoveDist.current >= 6) store.completeTutorialAction("move");
      }
      if (jetFlying) store.updateMaxSpeed(overdriveActive ? 240 : 180);
    }
    const bInfo = mega ? megaBiomeAt(pos.x, pos.z) : null;
    const inPulseLowG = runtime.gravityPulseUntil > runtime.clock;
    const inSkyLowG = sky && isInSkyLowGravity(pos.x, height.current, pos.z);
    const inMoonLowG = (mega && bInfo?.id === "moon") || store.lowGravityMutator;
    const effGravity = inPulseLowG ? GRAVITY * 0.42 : inSkyLowG ? GRAVITY * 0.55 : inMoonLowG ? GRAVITY * 0.5 : GRAVITY;
    if (mega && bInfo) {
      const lavaNow = isInMegaLava(pos.x, height.current, pos.z);
      if (store.biomeLabel !== bInfo.label || store.lowGravity !== (inMoonLowG || inPulseLowG) || store.inLava !== lavaNow) {
        set({ biomeLabel: bInfo.label, lowGravity: inMoonLowG || inPulseLowG, inLava: lavaNow });
      }
      if (lavaNow) {
        lavaTick.current += dt;
        if (lavaTick.current >= 0.65) {
          lavaTick.current = 0;
          store.damage(14);
        }
      } else {
        lavaTick.current = 0;
      }
    } else if (sky) {
      const skyLabel = inSkyLowG ? "Orbital Starfighter Ring (0.55g)" : "Aether Sky Citadel";
      if (store.biomeLabel !== skyLabel || store.lowGravity !== (inSkyLowG || inPulseLowG) || store.inLava) {
        set({ biomeLabel: skyLabel, lowGravity: inSkyLowG || inPulseLowG, inLava: false });
      }
    } else if (store.biomeLabel !== "" || store.inLava || store.lowGravity !== inPulseLowG) {
      set({ biomeLabel: "", inLava: false, lowGravity: inPulseLowG });
    }
    const onGround = height.current <= floor + 0.001;
    if (runtime.grapplePull) {
      lastVy.current = 0;
    } else {
      if (jetFlying) {
        if (k.has("Space")) {
          vy.current += ((overdriveActive ? 22 : 16) - vy.current) * (1 - Math.exp(-8 * dt));
        } else if (crouching) {
          vy.current += (-14 - vy.current) * (1 - Math.exp(-8 * dt));
        } else {
          vy.current *= Math.exp(-6 * dt);
        }
        const fuelDrain = overdriveActive ? 0 : (!onGround || k.has("Space") || moving) ? 15 : 5;
        runtime.jetpackFuel = Math.max(0, runtime.jetpackFuel - fuelDrain * dt);
        if (runtime.jetpackFuel <= 0) {
          runtime.jetpackFuel = 0;
          runtime.jetpackActive = false;
          set({ jetpackFuel: 0, jetpackActive: false });
          store.pushFeed("Jetpack fuel depleted! Find a ⛽ Refuel Station.");
        }
      } else if (k.has("Space") && onGround && vy.current <= 0) {
        vy.current = inPulseLowG ? 11.2 : inSkyLowG ? 10.6 : inMoonLowG ? 9.8 : 7.2;
        sound.jump();
      }
      lastVy.current = vy.current;
      if (!jetFlying) vy.current -= effGravity * dt;
      height.current = Math.min(240, height.current + vy.current * dt);
    }

    if (vy.current > 0 && collides(pos.x, pos.z, 0.3, height.current)) {
      height.current -= vy.current * dt;
      vy.current = 0;
    }
    floor = groundAt(pos.x, pos.z, Math.max(height.current, floor));

    if (naval && vy.current <= 0) {
      for (const v of navalFleet.vessels) {
        const deck = v.y + v.deckY;
        if (height.current < deck - 1.5 || height.current > deck + 1.1) continue;
        const c = Math.cos(v.prevYaw), sn = Math.sin(v.prevYaw);
        const rx = pos.x - v.prevX, rz = pos.z - v.prevZ;
        const lx = rx * c - rz * sn, lz = rx * sn + rz * c;
        if (Math.abs(lx) > v.deckW / 2 || Math.abs(lz) > v.deckL / 2) continue;
        floor = Math.max(floor, deck);
        if (height.current <= deck + 0.05) {
          const c2 = Math.cos(v.yaw), s2 = Math.sin(v.yaw);
          pos.x = v.x + lx * c2 + lz * s2;
          pos.z = v.z - lx * s2 + lz * c2;
        }
        break;
      }
      for (const ms of ARCHIPELAGO_WORLD.mooredShips) {
        if (height.current < ms.deckY - 1.5 || height.current > ms.deckY + 1.1) continue;
        const len = Math.max(ms.w, ms.d);
        const beam = Math.min(ms.w, ms.d);
        const dx = pos.x - ms.x, dz = pos.z - ms.z;
        const c = Math.cos(ms.yaw), sn = Math.sin(ms.yaw);
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (Math.abs(lx) <= beam / 2 && Math.abs(lz) <= len / 2) {
          floor = Math.max(floor, ms.deckY);
          break;
        }
      }
    }
    if (runtime.skyCarrier.active && vy.current <= 0) {
      const sc = runtime.skyCarrier;
      const deck = sc.y + sc.deckY;
      if (height.current >= deck - 1.8 && height.current <= deck + 1.4) {
        const c = Math.cos(sc.prevYaw), sn = Math.sin(sc.prevYaw);
        const rx = pos.x - sc.prevX, rz = pos.z - sc.prevZ;
        const lx = rx * c - rz * sn, lz = rx * sn + rz * c;
        if (Math.abs(lx) <= sc.deckW / 2 && Math.abs(lz) <= sc.deckL / 2) {
          floor = Math.max(floor, deck);
          if (height.current <= deck + 0.08) {
            const c2 = Math.cos(sc.yaw), s2 = Math.sin(sc.yaw);
            pos.x = sc.x + lx * c2 + lz * s2;
            pos.z = sc.z - lx * s2 + lz * c2;
            const padScale = sc.scale || 1;
            if (Math.abs(lx) <= 3.5 * padScale && Math.abs(lz + 44 * padScale) <= 3.5 * padScale) {
              sound.launchPad();
              height.current = deck + 64;
              vy.current = 0;
              set({ phase: "dive", prompt: null, reloading: false, using: null });
              pressed.clear();
              mouse.clicked = false;
              return;
            }
          }
        }
      }
    }
    const car = currentMap === "city" ? carUnder(pos.x, pos.z) : -1;
    if (car >= 0 && height.current >= TRAIN_ROOF - 1.5 && height.current <= TRAIN_ROOF + 1.1 && vy.current <= 0) {
      floor = Math.max(floor, TRAIN_ROOF);
      const pc = prevCars[car]!, nc = trainCars[car]!;
      if (height.current <= TRAIN_ROOF + 0.05) {
        let dyaw = nc.yaw - pc.yaw;
        if (dyaw > Math.PI) dyaw -= Math.PI * 2;
        if (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const rx = pos.x - pc.x, rz = pos.z - pc.z;
        const cs = Math.cos(dyaw), sn = Math.sin(dyaw);
        pos.x = nc.x + rx * cs + rz * sn;
        pos.z = nc.z - rx * sn + rz * cs;
        look.yaw += dyaw;
      }
    }
    if (height.current <= floor) {
      if (wasAir.current && !jetFlying && lastVy.current < -5) sound.land(-lastVy.current);
      wasAir.current = false;
      height.current = floor;
      vy.current = 0;
    } else if (height.current > floor + 0.25) {
      wasAir.current = true;
    }
    pos.y = height.current;
    runtime.altitude = height.current;

    if (moving && height.current <= floor + 0.001) {
      bobT.current += dt * (sprinting ? 13 : 9);
      const nextStep = Math.floor(bobT.current / Math.PI);
      if (nextStep !== stepIdx.current) {
        stepIdx.current = nextStep;
        const surf =
          floor > 3.2 || (naval && floor > 16)
            ? "metal"
            : naval && floor <= 0.15
              ? "water"
              : "land";
        sound.footstep(surf, sprinting);
      }
    }
    runtime.view.bob = Math.sin(bobT.current) * (moving ? (sprinting ? 0.03 : 0.015) : 0);
    runtime.view.ads = aiming;

    const eyeH = crouching ? 1.1 : 1.62;
    EYE.set(pos.x, height.current + eyeH, pos.z);
    cam.position.copy(EYE);
    cam.lookAt(EYE.x + AIM.x, EYE.y + AIM.y, EYE.z + AIM.z);
    const sniperScopedNow = aiming && !store.dynamiteSelected && w?.kind === "sniper";
    let targetFov = aiming && spec ? spec.adsFov : 80;
      if (sniperScopedNow) {
        let zoomIdx = store.sniperZoomIdx;
        if (wheelZoom.delta !== 0) {
          zoomIdx = THREE.MathUtils.clamp(zoomIdx - Math.sign(wheelZoom.delta), 0, 2);
          wheelZoom.delta = 0;
        }
        targetFov = SNIPER_FOVS[zoomIdx]!;
        let rangeM: number | null = null;
        for (let d = 8; d <= 450; d += 6) {
          const px = EYE.x + AIM.x * d;
          const py = EYE.y + AIM.y * d;
          const pz = EYE.z + AIM.z * d;
          if (py <= groundAt(px, pz, py + 1.5, 0.3) || collides(px, pz, 0.25, py)) {
            rangeM = d;
            break;
          }
        }
        for (const bot of runtime.bots) {
          if (!bot.alive || !bot.landed) continue;
          BODY.set(bot.pos.x, bot.pos.y + 1.0, bot.pos.z);
          const tb = raySphere(EYE, AIM, BODY, 0.9);
          if (tb !== null && (rangeM === null || tb < rangeM)) rangeM = Math.round(tb);
        }
        if (!store.sniperScoped || store.sniperZoomIdx !== zoomIdx || store.sniperRange !== rangeM) {
          set({ sniperScoped: true, sniperZoomIdx: zoomIdx, sniperRange: rangeM });
        }
      } else {
        wheelZoom.delta = 0;
        if (store.sniperScoped) set({ sniperScoped: false, sniperRange: null });
      }
      setFov(targetFov);
    } else {
      runtime.view.ads = aiming;
      if (aiming && spec) setFov(spec.adsFov);
      wheelZoom.delta = 0;
      if (store.sniperScoped) set({ sniperScoped: false, sniperRange: null });
    }

    // ---- weapon slots & consumables ------------------------------
    (["Digit1", "Digit2", "Digit3", "Digit6", "Digit7", "Digit8", "Digit9"] as const).forEach((code, idx) => {
      if (pressed.has(code) && (store.slot !== idx || store.dynamiteSelected)) {
        cancelActions();
        sound.weaponSwitch();
        set({ slot: idx, dynamiteSelected: false });
      }
    });
    if (pressed.has("Digit0") && !store.dynamiteSelected) {
      cancelActions();
      sound.weaponSwitch();
      set({ dynamiteSelected: true });
    }
    if (pressed.has("Digit4") && useT.current <= 0 && store.potions.shield > 0 && store.shield < 100) {
      reloadT.current = 0;
      useT.current = 2;
      useKind.current = "shield";
      sound.consumableStart("shield");
      set({ using: "Drinking Shield Potion…", reloading: false });
    }
    if (pressed.has("Digit5") && useT.current <= 0 && store.potions.med > 0 && store.health < 100) {
      reloadT.current = 0;
      useT.current = 4;
      useKind.current = "med";
      sound.consumableStart("med");
      set({ using: "Using Medkit…", reloading: false });
    }
    if (useT.current > 0) {
      useT.current -= dt;
      if (useT.current <= 0) {
        const cur = useGameStore.getState();
        if (useKind.current === "shield") {
          sound.consumableDone("shield");
          set({ shield: Math.min(100, cur.shield + 50), potions: { ...cur.potions, shield: cur.potions.shield - 1 }, using: null });
        } else {
          sound.consumableDone("med");
          set({ health: 100, potions: { ...cur.potions, med: cur.potions.med - 1 }, using: null });
        }
      }
    }

    // ---- chests, supply drops & vehicle mounts --------------------
    if (!inSuitWeapons) {
    collectStarCoresNear(pos.x, height.current, pos.z);
    const { nearOmega, nearDrop, near } = findNearbyLoot(pos.x, height.current, pos.z);

    let nearIronMan = -1;
    if (store.opVehiclesEnabled) {
      let bestImDist = 5;
      for (const im of runtime.ironMen) {
        if (im.locked || im.mounted || im.pilotBotId !== null || Math.abs(im.y - height.current) >= 5) continue;
        const d = Math.hypot(im.x - pos.x, im.z - pos.z);
        if (d < bestImDist) { bestImDist = d; nearIronMan = im.id; }
      }
    }

    let nearMech = -1;
    for (const bm of runtime.mechs) if (!bm.destroyed && bm.pilotBotId === null && Math.hypot(bm.x - pos.x, bm.z - pos.z) < 5.5 && Math.abs(bm.y - height.current) < 5) nearMech = bm.id;

    let nearTank = -1;
    for (const tk of runtime.tanks) if (!tk.destroyed && tk.driverBotId === null && Math.hypot(tk.x - pos.x, tk.z - pos.z) < 5.5 && Math.abs(tk.y - height.current) < 5) nearTank = tk.id;

    let nearCar = -1;
    for (const v of runtime.vehicles) if (!v.destroyed && v.botDriver === null && Math.hypot(v.x - pos.x, v.z - pos.z) < 3.5 && Math.abs(v.y - height.current) < 5) nearCar = v.id;

    let nearAir = -1;
    for (const a of runtime.aircraft) if (!a.destroyed && a.pilotBotId === null && Math.hypot(a.x - pos.x, a.z - pos.z) < (a.kind === "jet" ? 7 : 6) && Math.abs(a.y - height.current) < 3.5) nearAir = a.id;
    let nearRide = -1;
    for (const v of runtime.transit) if (Math.abs(height.current - (v.y ?? 0)) < 2.5 && Math.hypot(v.x - pos.x, v.z - pos.z) < (v.kind === "bus" ? 6 : 4)) nearRide = v.id;

    let nearTrainCar = -1;
    if (currentMap === "city" && store.vehiclesEnabled) for (let i = 0; i < trainCars.length; i++) {
      const tc = trainCars[i]!;
      const d = Math.hypot(tc.x - pos.x, tc.z - pos.z);
      if (d < 4.5 && Math.abs(height.current - TRAIN_Y) < 4.5) {
        nearTrainCar = i;
        break;
      }
    }

    let nearHydrofoil = -1;
    for (const hf of navalFleet.hydrofoils) {
      if (!hf.destroyed && hf.pilotBotId === null && Math.hypot(hf.x - pos.x, hf.z - pos.z) < 9 && Math.abs(hf.y - height.current) < 6) { nearHydrofoil = hf.id; break; }
    }
    let nearSub = -1;
    let nearVessel = -1;
    let nearMoored = -1;
    if (naval) {
      for (const sb of navalFleet.submarines) {
        if (Math.hypot(sb.x - pos.x, sb.z - pos.z) < 9 && height.current < 6) { nearSub = sb.id; break; }
      }
      for (const v of navalFleet.vessels) {
        const dx = pos.x - v.x, dz = pos.z - v.z;
        const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (Math.abs(lx) <= v.deckW / 2 + 6 && Math.abs(lz) <= v.deckL / 2 + 7 && height.current <= v.y + v.deckY + 4) {
          nearVessel = v.id;
          break;
        }
      }
      if (nearVessel < 0 && store.vehiclesEnabled) {
        for (const ms of ARCHIPELAGO_WORLD.mooredShips) {
          const len = Math.max(ms.w, ms.d);
          const beam = Math.min(ms.w, ms.d);
          const dx = pos.x - ms.x, dz = pos.z - ms.z;
          const c = Math.cos(ms.yaw), sn = Math.sin(ms.yaw);
          const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
          if (Math.abs(lx) <= beam / 2 + 5 && Math.abs(lz) <= len / 2 + 6 && height.current <= ms.deckY + 4) {
            nearMoored = ms.id;
            break;
          }
        }
      }
    }
    const nearVaultFoot = isNearCarrierVault(pos.x, height.current, pos.z, 7.5);
    const isHeistFoot = store.battleMode === "heist" || store.battleMode === "heist_tutorial";
    const prompt = nearVaultFoot
      ? isHeistFoot
        ? runtime.skyCarrier.vaultShielded
          ? "🛡 Vault Shielded! Destroy AA Turrets first"
          : runtime.skyCarrier.drillProgress > 0
            ? `🚨 Drilling Vault (${Math.round(runtime.skyCarrier.drillProgress)}%) — Defend!`
            : "Press F to start Vault Drill (or shoot Core!)"
        : "Press F to breach Sky-Dreadnought Vault!"
      : nearOmega
      ? "Press F to open OMEGA CHEST (Black-Hole + Omega Piercer!)"
      : nearDrop
      ? "Press F to open Supply Drop"
      : near
      ? "Press F to open chest"
      : nearIronMan >= 0
        ? `Press E to enter ${runtime.ironMen[nearIronMan]!.name}`
      : nearHydrofoil >= 0
        ? `Press E to pilot ${navalFleet.hydrofoils[nearHydrofoil]!.name} (Mach 30 Hydrofoil)`
      : nearSub >= 0
        ? "Press E to pilot missile submarine"
      : nearVessel >= 0
        ? `Press E to ride ${navalFleet.vessels[nearVessel]!.name}`
      : nearMoored >= 0
        ? `Press E to ride ${ARCHIPELAGO_WORLD.mooredShips[nearMoored]!.name}`
      : nearTrainCar >= 0 
        ? "Press E to board train" 
        : nearMech >= 0
          ? `Press E to pilot ${runtime.mechs[nearMech]!.name} (Hulkbuster Mech)`
        : nearTank >= 0
          ? `Press E to drive ${runtime.tanks[nearTank]!.name}`
        : nearAir >= 0
          ? `Press E to fly ${runtime.aircraft[nearAir]!.kind === "jet" ? "jet" : "helicopter"}`
          : nearRide >= 0
            ? `Press E to ride ${runtime.transit[nearRide]!.kind}`
            : nearCar >= 0
              ? "Press E to drive"
              : nearFuelName
                ? `⛽ ${nearFuelName} · Jetpack Fuel ${Math.round(runtime.jetpackFuel)}/${JETPACK_MAX_FUEL}`
                : null;

    if (prompt !== store.prompt) set({ prompt });

    if (nearIronMan >= 0 && pressed.has("KeyE")) {
      runtime.jetpackActive = false;
      cancelActions();
      const im = runtime.ironMen[nearIronMan]!;
      sound.vehicleMount("ironman");
      im.mounted = true;
      runtime.ironManIdx = nearIronMan;
      runtime.ironMan = im;
      runtime.ironManMounted = true;
      look.yaw = im.yaw;
      set({
        inIronMan: true,
        ironManInvisible: im.invisible,
        ironManMach40: im.mach40,
        ironManPoison: im.poisonAura,
        ironManShield: im.unlimitedShield,
        dynamiteSelected: false,
        prompt: null,
      });
    } else if (nearHydrofoil >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("hydrofoil");
      runtime.hydrofoil = nearHydrofoil;
      set({ prompt: null });
    } else if (nearSub >= 0 && pressed.has("KeyE")) {
      cancelActions();
      const sb = navalFleet.submarines[nearSub]!;
      clearDriverOccupant(sb.pilotBotId);
      sb.pilotBotId = null;
      sound.vehicleMount("sub");
      runtime.sub = nearSub;
      set({ prompt: null });
    } else if (nearVessel >= 0 && pressed.has("KeyE")) {
      cancelActions();
      const vs = navalFleet.vessels[nearVessel]!;
      clearDriverOccupant(vs.pilotBotId);
      vs.pilotBotId = null;
      sound.vehicleMount("ship");
      runtime.vessel = nearVessel;
      set({ prompt: null });
    } else if (nearMoored >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("ship");
      runtime.mooredShip = nearMoored;
      set({ prompt: null });
    } else if (nearAir >= 0 && pressed.has("KeyE")) {
      cancelActions();
      const a = runtime.aircraft[nearAir]!;
      sound.vehicleMount(a.kind === "jet" ? "jet" : "heli");
      runtime.piloting = nearAir;
      look.yaw = a.yaw;
      look.pitch = 0;
      set({ prompt: null });
    } else if (nearRide >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("transit");
      runtime.riding = nearRide;
      look.yaw = runtime.transit[nearRide]!.yaw;
      set({ prompt: null });
    } else if (nearTrainCar >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("train");
      runtime.ridingTrain = nearTrainCar;
      look.yaw = trainCars[nearTrainCar]!.yaw;
      set({ prompt: null });
    } else if (nearMech >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("ironman");
      runtime.mech = nearMech;
      look.yaw = runtime.mechs[nearMech]!.yaw;
      set({ prompt: null });
    } else if (nearTank >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("tank");
      runtime.tank = nearTank;
      look.yaw = runtime.tanks[nearTank]!.turretYaw;
      set({ prompt: null });
    } else if (nearCar >= 0 && pressed.has("KeyE")) {
      cancelActions();
      sound.vehicleMount("car");
      runtime.driving = nearCar;
      look.yaw = runtime.vehicles[nearCar]!.yaw;
      set({ prompt: null });
    }

    if (pressed.has("KeyF")) {
      if (nearVaultFoot) {
        if (isHeistFoot && !runtime.skyCarrier.vaultShielded) drillLatched.current = true;
        else openSkyCarrierVault();
      }
      else if (nearOmega || nearDrop || near) openLootTarget({ nearOmega, nearDrop, near });
    }
    }

    // ---- shooting & infinite dynamite placement (Hotbar 6) -------
    fireCd.current -= dt;
    if (store.dynamiteSelected) {
      if (mouse.clicked && (fireCd.current <= 0 || store.zeroReloadMutator) && useT.current <= 0) {
        fireCd.current = store.vehicleMode === "normal" && store.battleMode !== "rush" ? 0.65 : 0.25;
        let px = clampMap(pos.x + AIM.x * 3.2);
        let pz = clampMap(pos.z + AIM.z * 3.2);
        if (collides(px, pz, 0.35, height.current)) {
          px = pos.x;
          pz = pos.z;
        }
        const gPlace = groundAt(px, pz, height.current + 2.5);
        const py = Math.max(gPlace, floor > 0 && Math.abs(floor - height.current) < 1.5 ? floor : 0);
        placeDynamite(px, py, pz, look.yaw);
        sound.dynamitePlace();
        store.completeTutorialAction("dynamite");
      }
    } else if (w && spec) {
      let curWeapon = w;
      if (store.zeroReloadMutator) {
        reloadT.current = 0;
        if (store.reloading) set({ reloading: false });
        if (curWeapon.mag < spec.mag && (store.infiniteAmmoMutator || store.ammo[curWeapon.kind] > 0)) {
          const take = store.infiniteAmmoMutator
            ? spec.mag - curWeapon.mag
            : Math.min(spec.mag - curWeapon.mag, store.ammo[curWeapon.kind]);
          if (take > 0) {
            const slots = [...store.slots];
            curWeapon = { ...curWeapon, mag: curWeapon.mag + take };
            slots[store.slot] = curWeapon;
            set({
              slots,
              ...(store.infiniteAmmoMutator ? {} : { ammo: { ...store.ammo, [curWeapon.kind]: store.ammo[curWeapon.kind] - take } }),
              reloading: false,
            });
          }
        }
      } else if (reloadT.current > 0) {
        reloadT.current -= dt;
        if (reloadT.current <= 0) {
          const cur = useGameStore.getState();
          const cw = cur.slots[cur.slot];
          if (cw) {
            const take = Math.min(WEAPONS[cw.kind].mag - cw.mag, cur.ammo[cw.kind]);
            const slots = [...cur.slots];
            curWeapon = { ...cw, mag: cw.mag + take };
            slots[cur.slot] = curWeapon;
            set({ slots, ammo: { ...cur.ammo, [cw.kind]: cur.ammo[cw.kind] - take }, reloading: false });
          }
          useGameStore.getState().completeTutorialAction("reload");
        }
      } else if ((pressed.has("KeyR") || curWeapon.mag === 0) && (burstLeft.current = 0) === 0 && curWeapon.mag < spec.mag && store.ammo[curWeapon.kind] > 0 && useT.current <= 0) {
        reloadT.current = spec.reload;
        sound.reload();
        set({ reloading: true });
        store.completeTutorialAction("reload");
      }
      if (pressed.has("KeyR")) store.completeTutorialAction("reload");

      const trigger = spec.auto ? mouse.firing : mouse.clicked;
      const bursting = burstLeft.current > 0;
      if (mouse.clicked && curWeapon.mag === 0 && reloadT.current <= 0) {
        sound.emptyClick();
      }
      if ((trigger || bursting) && (fireCd.current <= 0 || (store.zeroReloadMutator && mouse.clicked)) && curWeapon.mag > 0 && reloadT.current <= 0 && useT.current <= 0) {
        if (spec.burst) {
          if (!bursting || (store.zeroReloadMutator && mouse.clicked)) burstLeft.current = spec.burst;
          burstLeft.current--;
          fireCd.current = burstLeft.current > 0 ? 0.07 : spec.interval;
        } else fireCd.current = spec.interval;
        sound.gunshot(curWeapon.kind);
        store.completeTutorialAction("shoot");
        const shakeAmt =
          curWeapon.kind === "blackhole" || curWeapon.kind === "omegaLaser" || curWeapon.kind === "swarm" || curWeapon.kind === "rpg"
            ? 0.16
            : curWeapon.kind === "katana" || curWeapon.kind === "shotgun" || curWeapon.kind === "sniper" || curWeapon.kind === "railgun"
              ? 0.095
              : 0;
        if (shakeAmt > 0) addCameraShake(shakeAmt);
        const emitDmgPopup = (wx: number, wy: number, wz: number, amount: number, color: string, crit = false) => {
          BODY.set(wx, wy, wz).project(cam);
          if (BODY.z > 0 && BODY.z < 1) {
            const sx = THREE.MathUtils.clamp(50 + BODY.x * 50, 8, 92);
            const sy = THREE.MathUtils.clamp(50 - BODY.y * 50, 10, 85);
            store.pushDamagePopup(crit ? `${Math.round(amount)}!` : `${Math.round(amount)}`, sx, sy, color, crit);
          }
        };
        if (!store.infiniteAmmoMutator) {
          const afterSnap = useGameStore.getState();
          const slots = [...afterSnap.slots];
          const activeItem = slots[afterSnap.slot] ?? curWeapon;
          slots[afterSnap.slot] = { ...activeItem, mag: Math.max(0, activeItem.mag - 1) };
          set({ slots });
        }
        runtime.muzzle = 0.06;
        MUZ.copy(EYE).addScaledVector(RIGHT, 0.22).addScaledVector(AIM, 0.6);
        MUZ.y -= 0.18;
        const baseSpread = (aiming ? spec.adsSpread : spec.spread) + (moving ? 0.01 : 0) + recoil.current * 0.008;
        let hitAny = false;
        let hitHead = false;
        let totalDmg = 0;
        if (w.kind === "katana") {
          const zoneDmgMul = (store.battleMode === "team" && store.teamZonesOwned >= 2 ? 1.2 : 1) * (store.relics.includes("fury") ? 1.2 : 1) * (store.crownHolderPower ? 1.2 : 1);
          const katanaDmg = spec.dmg * RARITY[w.rarity]!.mul * (ocActiveNow ? 1.35 : 1) * zoneDmgMul;
          const dashStep = 14;
          moveWithCollision(pos, AIM.x * dashStep, AIM.z * dashStep, 0.45, height.current);
          height.current = Math.max(groundAt(pos.x, pos.z, height.current + 3), height.current + AIM.y * 4);
          runtime.slashArcs.push({ id: Date.now() + Math.random(), x: pos.x, y: height.current, z: pos.z, yaw: look.yaw, life: 0.28 });
          addShockwave(pos.x, height.current + 0.15, pos.z, 7.5, "#22d3ee", 0.3);
          HIT.copy(EYE).addScaledVector(AIM, 8);
          addTracer(MUZ, HIT, false, "rail");
          // Deflect nearby hostile rockets & shells
          for (let ri = runtime.rockets.length - 1; ri >= 0; ri--) {
            const rk = runtime.rockets[ri]!;
            if (rk.shooterBotId !== null && Math.hypot(rk.x - pos.x, rk.z - pos.z) < 8) {
              runtime.rockets.splice(ri, 1);
              hitAny = true;
            }
          }
          for (const bot of runtime.bots) {
            if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
            if (Math.hypot(bot.pos.x - pos.x, bot.pos.z - pos.z) < 6.8 && Math.abs(bot.pos.y - height.current) < 4.5) {
              hitAny = true;
              hitHead = true;
              totalDmg += katanaDmg;
              emitDmgPopup(bot.pos.x, bot.pos.y + 2.0, bot.pos.z, katanaDmg, "#22d3ee", true);
              if (hurtBot(bot, katanaDmg)) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader, omegaWeapon: bot.omegaWeapon });
            }
          }
          if (runtime.titanMech.active && !runtime.titanMech.defeated && distToGalactus(pos.x, height.current, pos.z) < 12) {
            hitAny = true;
            totalDmg += katanaDmg * 1.6;
            emitDmgPopup(runtime.titanMech.x, runtime.titanMech.y + 38, runtime.titanMech.z, katanaDmg * 1.6, "#ec4899", true);
            hurtTitanMech(katanaDmg * 1.6, true);
          }
          if (runtime.skyCarrier.active && (store.battleMode === "heist" || store.battleMode === "heist_tutorial")) {
            const scK = runtime.skyCarrier;
            for (const tur of scK.aaTurrets) {
              if (!tur.destroyed && Math.hypot(scK.x + tur.lx - pos.x, scK.z + tur.lz - pos.z) < 9.0 && Math.abs(scK.y + scK.deckY + 2 - height.current) < 6) {
                if (damageCarrierTurret(tur.id, katanaDmg * 1.4)) {
                  hitAny = true;
                  totalDmg += katanaDmg * 1.4;
                  emitDmgPopup(scK.x + tur.lx, scK.y + scK.deckY + 5, scK.z + tur.lz, katanaDmg * 1.4, "#fb7185", true);
                }
              }
            }
            if (!scK.vaultOpened) {
              const scScale = scK.scale || 1;
              const vx = scK.x + Math.sin(scK.yaw) * 30 * scScale;
              const vz = scK.z + Math.cos(scK.yaw) * 30 * scScale;
              if (Math.hypot(vx - pos.x, vz - pos.z) < 6.5 * scScale && Math.abs(scK.y + scK.deckY + 2 - height.current) < 7 && damageSkyCarrierVault(katanaDmg * 1.4)) {
                hitAny = true;
                totalDmg += katanaDmg * 1.4;
                emitDmgPopup(vx, scK.y + 6.2 * scScale + 4, vz, katanaDmg * 1.4, "#f472b6", true);
              }
            }
          }
        } else if (w.kind === "swarm") {
          let bestTarget: { kind: "bot" | "titan" | "tank" | "aircraft" | "mech" | "turret" | "vault"; id: number } | undefined;
          let bestScore = Infinity;
          for (const b of runtime.bots) {
            if (!b.alive || !b.landed || !isHostileToBot(b, store.playerTeam)) continue;
            const dx = b.pos.x - EYE.x, dy = b.pos.y + 1.1 - EYE.y, dz = b.pos.z - EYE.z;
            const d = Math.hypot(dx, dy, dz);
            if (d > 260) continue;
            const dot = (dx * AIM.x + dy * AIM.y + dz * AIM.z) / Math.max(1, d);
            if (dot > 0.72 && d * (1.25 - dot) < bestScore) { bestScore = d * (1.25 - dot); bestTarget = { kind: "bot", id: b.id }; }
          }
          for (const ac of runtime.aircraft) {
            if (ac.destroyed || ac.pilotBotId === null || allyIdFromTag(ac.pilotBotId) !== null) continue;
            const dx = ac.x - EYE.x, dy = ac.y - EYE.y, dz = ac.z - EYE.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < 280 && (dx * AIM.x + dy * AIM.y + dz * AIM.z) / Math.max(1, d) > 0.75) { bestTarget = { kind: "aircraft", id: ac.id }; break; }
          }
          for (const bm of runtime.mechs) {
            if (bm.destroyed || bm.pilotBotId === null) continue;
            const d = Math.hypot(bm.x - EYE.x, bm.z - EYE.z);
            if (d < 240 && ((bm.x - EYE.x) * AIM.x + (bm.z - EYE.z) * AIM.z) / Math.max(1, d) > 0.75) { bestTarget = { kind: "mech", id: bm.id }; break; }
          }
          if (!bestTarget && runtime.titanMech.active && !runtime.titanMech.defeated && Math.hypot(runtime.titanMech.x - EYE.x, runtime.titanMech.z - EYE.z) < 280) {
            bestTarget = { kind: "titan", id: 0 };
          }
          if (!bestTarget && runtime.skyCarrier.active && (store.battleMode === "heist" || store.battleMode === "heist_tutorial")) {
            const scSw = runtime.skyCarrier;
            for (const tur of scSw.aaTurrets) {
              if (tur.destroyed) continue;
              const dx = scSw.x + tur.lx - EYE.x, dy = scSw.y + scSw.deckY + 3.2 - EYE.y, dz = scSw.z + tur.lz - EYE.z;
              const d = Math.hypot(dx, dy, dz);
              if (d < 240 && (dx * AIM.x + dy * AIM.y + dz * AIM.z) / Math.max(1, d) > 0.78) {
                bestTarget = { kind: "turret", id: tur.id };
                break;
              }
            }
            if (!bestTarget && !scSw.vaultOpened && !scSw.vaultShielded) {
              const scScale = scSw.scale || 1;
              const vx = scSw.x + Math.sin(scSw.yaw) * 30 * scScale;
              const vz = scSw.z + Math.cos(scSw.yaw) * 30 * scScale;
              const dx = vx - EYE.x, dy = scSw.y + 6.2 * scScale - EYE.y, dz = vz - EYE.z;
              const d = Math.hypot(dx, dy, dz);
              if (d < 240 && (dx * AIM.x + dy * AIM.y + dz * AIM.z) / Math.max(1, d) > 0.78) {
                bestTarget = { kind: "vault", id: 0 };
              }
            }
          }
          sound.missileLaunch();
          for (let sIdx = 0; sIdx < 4; sIdx++) {
            const spreadAng = (sIdx - 1.5) * 0.14;
            runtime.rockets.push({
              id: Date.now() + Math.random() + sIdx * 0.01,
              x: EYE.x + RIGHT.x * (sIdx - 1.5) * 0.35 + AIM.x * 1.4,
              y: EYE.y + AIM.y * 1.4 + 0.3,
              z: EYE.z + RIGHT.z * (sIdx - 1.5) * 0.35 + AIM.z * 1.4,
              vx: (AIM.x + RIGHT.x * spreadAng) * 84,
              vy: (AIM.y + 0.08) * 84,
              vz: (AIM.z + RIGHT.z * spreadAng) * 84,
              life: 4.0,
              shooterBotId: null,
              shooterAllyId: null,
              homing: bestTarget,
            });
          }
        } else if (w.kind === "rpg") {
          const rSpd = 95;
          runtime.rockets.push({
            id: Date.now() + Math.random(),
            x: EYE.x + AIM.x * 1.4,
            y: EYE.y + AIM.y * 1.4,
            z: EYE.z + AIM.z * 1.4,
            vx: AIM.x * rSpd,
            vy: AIM.y * rSpd + 1.5,
            vz: AIM.z * rSpd,
            life: 3.5,
            shooterBotId: null,
            shooterAllyId: null,
          });
        } else if (w.kind === "blackhole") {
          const bhSpd = 72;
          runtime.vortexes.push({
            id: Date.now() + Math.random(),
            x: EYE.x + AIM.x * 1.8,
            y: EYE.y + AIM.y * 1.8,
            z: EYE.z + AIM.z * 1.8,
            vx: AIM.x * bhSpd,
            vy: AIM.y * bhSpd,
            vz: AIM.z * bhSpd,
            armed: false,
            life: 4.2,
            travel: 85,
            pullTick: 0.25,
            ownerPlayer: true,
          });
          if (runtime.vortexes.length > 6) runtime.vortexes.shift();
          HIT.copy(EYE).addScaledVector(AIM, 32);
          addTracer(MUZ, HIT, false, "omega");
        } else if (w.kind === "omegaLaser") {
          const rangeMax = spec.range;
          HIT.copy(EYE).addScaledVector(AIM, rangeMax);
          addTracer(MUZ, HIT, false, "omega");
          const zoneDmgMul = (store.battleMode === "team" && store.teamZonesOwned >= 2 ? 1.2 : 1) * (store.relics.includes("fury") ? 1.2 : 1) * (store.crownHolderPower ? 1.2 : 1);
          const ocMul = (ocActiveNow ? 1.35 : 1) * zoneDmgMul;
          const beamDmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul;
          for (const bot of runtime.bots) {
            if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
            BODY.set(bot.pos.x, bot.pos.y + 1.05, bot.pos.z);
            const tHit = raySphere(EYE, AIM, BODY, 1.35);
            if (tHit !== null && tHit <= rangeMax) {
              hitAny = true;
              totalDmg += beamDmg;
              emitDmgPopup(bot.pos.x, bot.pos.y + 2.0, bot.pos.z, beamDmg, "#ec4899", true);
              if (hurtBot(bot, beamDmg)) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader, omegaWeapon: bot.omegaWeapon });
            }
          }
          for (const c of runtime.vehicles) {
            if (c.destroyed) continue;
            const tv = raySphere(EYE, AIM, BODY.set(c.x, c.y + 0.9, c.z), 2.6);
            if (tv !== null && tv <= rangeMax) { damageVehicle("car", c.id, beamDmg * 2.5, true); hitAny = true; }
          }
          for (const tk of runtime.tanks) {
            if (tk.destroyed) continue;
            const tv = raySphere(EYE, AIM, BODY.set(tk.x, tk.y + 1.4, tk.z), 3.6);
            if (tv !== null && tv <= rangeMax) { damageVehicle("tank", tk.id, beamDmg * 2.5, true); hitAny = true; }
          }
          for (const bm of runtime.mechs) {
            if (bm.destroyed || runtime.mech === bm.id) continue;
            const tv = raySphere(EYE, AIM, BODY.set(bm.x, bm.y + 2.2, bm.z), 3.8);
            if (tv !== null && tv <= rangeMax) { damageVehicle("mech", bm.id, beamDmg * 2.5, true); hitAny = true; }
          }
          const tMech = hitGalactusRay(EYE, AIM);
          if (tMech !== null && tMech <= rangeMax) {
            hitAny = true;
            hitHead = true;
            totalDmg += beamDmg * 2.2;
            hurtTitanMech(beamDmg * 2.2, true);
          }
          const scBeam = runtime.skyCarrier;
          if (scBeam.active && (store.battleMode === "heist" || store.battleMode === "heist_tutorial")) {
            for (const tur of scBeam.aaTurrets) {
              if (tur.destroyed) continue;
              const tx = scBeam.x + tur.lx;
              const tz = scBeam.z + tur.lz;
              const t1 = raySphere(EYE, AIM, BODY.set(tx, scBeam.y + scBeam.deckY + 2.2, tz), 4.2);
              const t2 = raySphere(EYE, AIM, BODY.set(tx, scBeam.y + scBeam.deckY + 4.2, tz), 4.2);
              const tTur = t1 !== null && t2 !== null ? Math.min(t1, t2) : (t1 ?? t2);
              if (tTur !== null && tTur <= rangeMax) {
                damageCarrierTurret(tur.id, beamDmg * 1.9);
                hitAny = true;
                totalDmg += beamDmg * 1.9;
                emitDmgPopup(tx, scBeam.y + scBeam.deckY + 5.5, tz, beamDmg * 1.9, "#fb7185", true);
              }
            }
          }
          if (scBeam.active && !scBeam.vaultOpened) {
            const scScale = scBeam.scale || 1;
            const vx = scBeam.x + Math.sin(scBeam.yaw) * 30 * scScale;
            const vyVault = scBeam.y + 6.2 * scScale;
            const vz = scBeam.z + Math.cos(scBeam.yaw) * 30 * scScale;
            const tVault = raySphere(EYE, AIM, BODY.set(vx, vyVault, vz), 4.8 * scScale);
            if (tVault !== null && tVault <= rangeMax) {
              if (damageSkyCarrierVault(beamDmg * 1.8)) {
                hitAny = true;
                totalDmg += beamDmg * 1.8;
                emitDmgPopup(vx, vyVault + 4, vz, beamDmg * 1.8, "#f472b6", true);
              }
            }
          }
        } else if (w.kind === "grapple") {
          if (launchGrappleHook(spec.range, false)) hitAny = true;
        } else for (let p = 0; p < spec.pellets; p++) {
          DIR.copy(AIM);
          DIR.x += (Math.random() - 0.5) * baseSpread * 2;
          DIR.y += (Math.random() - 0.5) * baseSpread * 2;
          DIR.z += (Math.random() - 0.5) * baseSpread * 2;
          DIR.normalize();
          let bestT = spec.range * 2;
          let best = -1;
          let bestAlly = -1;
          let head = false;
          let bestVeh: null | { kind: "car" | "aircraft" | "hydrofoil" | "tank" | "mech"; id: number } = null;
          let hitMechT: number | null = null;
          let hitVault = false;
          let hitTurretId = -1;
          const tmHit = hitGalactusRay(EYE, DIR);
          if (tmHit !== null && tmHit < bestT) { bestT = tmHit; hitMechT = tmHit; }
          const scShot = runtime.skyCarrier;
          if (scShot.active && (store.battleMode === "heist" || store.battleMode === "heist_tutorial")) {
            for (const tur of scShot.aaTurrets) {
              if (tur.destroyed) continue;
              const tx = scShot.x + tur.lx;
              const tz = scShot.z + tur.lz;
              const t1 = raySphere(EYE, DIR, BODY.set(tx, scShot.y + scShot.deckY + 2.2, tz), 4.2);
              const t2 = raySphere(EYE, DIR, BODY.set(tx, scShot.y + scShot.deckY + 4.2, tz), 4.2);
              const tTur = t1 !== null && t2 !== null ? Math.min(t1, t2) : (t1 ?? t2);
              if (tTur !== null && tTur < bestT) {
                bestT = tTur;
                hitTurretId = tur.id;
                hitVault = false;
                hitMechT = null;
              }
            }
          }
          if (scShot.active && !scShot.vaultOpened) {
            const scScale = scShot.scale || 1;
            const vx = scShot.x + Math.sin(scShot.yaw) * 30 * scScale;
            const vyVault = scShot.y + 6.2 * scScale;
            const vz = scShot.z + Math.cos(scShot.yaw) * 30 * scScale;
            const tvVault = raySphere(EYE, DIR, BODY.set(vx, vyVault, vz), 4.8 * scScale);
            if (tvVault !== null && tvVault < bestT) {
              bestT = tvVault;
              hitVault = true;
              hitTurretId = -1;
              hitMechT = null;
            }
          }
          for (const bot of runtime.bots) {
            if (!bot.landed && runtime.clock >= bot.landAt) bot.landed = true;
            if (!bot.alive || !bot.landed || !isHostileToBot(bot, store.playerTeam)) continue;
            if (Math.abs(bot.pos.x - pos.x) > bestT || Math.abs(bot.pos.z - pos.z) > bestT) continue;
            HEAD.set(bot.pos.x, bot.pos.y + 1.6, bot.pos.z);
            BODY.set(bot.pos.x, bot.pos.y + 0.95, bot.pos.z);
            const th = raySphere(EYE, DIR, HEAD, 0.45);
            const tb = raySphere(EYE, DIR, BODY, 0.75);
            const t = th ?? tb;
            if (t !== null && t < bestT) {
              bestT = t;
              best = bot.id;
              bestAlly = -1;
              head = th !== null;
              bestVeh = null;
            }
          }
          for (const ally of runtime.allies) {
            if (!ally.alive) continue;
            if (Math.abs(ally.pos.x - pos.x) > bestT || Math.abs(ally.pos.z - pos.z) > bestT) continue;
            HEAD.set(ally.pos.x, ally.pos.y + 1.6, ally.pos.z);
            BODY.set(ally.pos.x, ally.pos.y + 0.95, ally.pos.z);
            const th = raySphere(EYE, DIR, HEAD, 0.45);
            const tb = raySphere(EYE, DIR, BODY, 0.75);
            const t = th ?? tb;
            if (t !== null && t < bestT) {
              bestT = t;
              bestAlly = ally.id;
              best = -1;
              head = th !== null;
              bestVeh = null;
            }
          }
          for (const c of runtime.vehicles) {
            if (c.destroyed || Math.abs(c.x - pos.x) > bestT || Math.abs(c.z - pos.z) > bestT) continue;
            BODY.set(c.x, c.y + 0.9, c.z);
            const tv = raySphere(EYE, DIR, BODY, 2.3);
            if (tv !== null && tv < bestT) { bestT = tv; best = -1; bestAlly = -1; head = false; bestVeh = { kind: "car", id: c.id }; }
          }
          for (const tk of runtime.tanks) {
            if (tk.destroyed || Math.abs(tk.x - pos.x) > bestT || Math.abs(tk.z - pos.z) > bestT) continue;
            BODY.set(tk.x, tk.y + 1.4, tk.z);
            const tv = raySphere(EYE, DIR, BODY, 3.2);
            if (tv !== null && tv < bestT) { bestT = tv; best = -1; bestAlly = -1; head = false; bestVeh = { kind: "tank", id: tk.id }; }
          }
          for (const bm of runtime.mechs) {
            if (bm.destroyed || runtime.mech === bm.id || Math.abs(bm.x - pos.x) > bestT || Math.abs(bm.z - pos.z) > bestT) continue;
            BODY.set(bm.x, bm.y + 2.2, bm.z);
            const tv = raySphere(EYE, DIR, BODY, 3.4);
            if (tv !== null && tv < bestT) { bestT = tv; best = -1; bestAlly = -1; head = false; bestVeh = { kind: "mech", id: bm.id }; }
          }
          for (const hf of navalFleet.hydrofoils) {
            if (hf.destroyed || Math.abs(hf.x - pos.x) > bestT || Math.abs(hf.z - pos.z) > bestT) continue;
            BODY.set(hf.x, hf.y + 0.9, hf.z);
            const tv = raySphere(EYE, DIR, BODY, 3.3);
            if (tv !== null && tv < bestT) { bestT = tv; best = -1; bestAlly = -1; head = false; bestVeh = { kind: "hydrofoil", id: hf.id }; }
          }
          for (const ac of runtime.aircraft) {
            if (ac.destroyed || Math.abs(ac.x - pos.x) > bestT || Math.abs(ac.z - pos.z) > bestT) continue;
            BODY.set(ac.x, ac.y + 1.5, ac.z);
            const tv = raySphere(EYE, DIR, BODY, 4.0);
            if (tv !== null && tv < bestT) { bestT = tv; best = -1; bestAlly = -1; head = false; bestVeh = { kind: "aircraft", id: ac.id }; }
          }
          const dynHit = hitDynamiteAlongRay(EYE, DIR, spec.range * 2, 0.9);
          const dynCloser = !!dynHit && dynHit.dist <= bestT;
          const reach = dynCloser ? dynHit.dist : (best >= 0 || bestAlly >= 0 || bestVeh || hitMechT !== null || hitVault || hitTurretId >= 0) ? bestT : spec.range * 2;
          const blocked = rayBlocked(EYE, DIR, Math.max(0, reach - 0.6));
          HIT.copy(EYE).addScaledVector(DIR, reach);
          if (p < 3) addTracer(MUZ, HIT, false, w.kind === "railgun" ? "rail" : undefined);
          const zoneDmgMul = (store.battleMode === "team" && store.teamZonesOwned >= 2 ? 1.2 : 1) * (store.relics.includes("fury") ? 1.2 : 1) * (store.crownHolderPower ? 1.2 : 1);
          const ocMul = (ocActiveNow ? 1.35 : 1) * zoneDmgMul;
          if (dynCloser && !blocked) {
            detonateDynamite(dynHit.dynamite, null, pos, height.current, false, true);
            hitAny = true;
            hitHead = true;
          } else if (hitTurretId >= 0) {
            const scShot = runtime.skyCarrier;
            const tur = scShot.aaTurrets[hitTurretId];
            if (tur) {
              const tx = scShot.x + tur.lx;
              const ty = scShot.y + scShot.deckY + 3.4;
              const tz = scShot.z + tur.lz;
              const turCenterDist = Math.hypot(tx - EYE.x, ty - EYE.y, tz - EYE.z);
              const turWallBlocked = turCenterDist > 4.6 && rayBlocked(EYE, DIR, turCenterDist - 4.4);
              if (!turWallBlocked) {
                const falloff = bestT > spec.range ? 0.7 : 1;
                const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * falloff * (w.kind === "railgun" ? 2.0 : 1.15);
                if (damageCarrierTurret(hitTurretId, dmg)) {
                  hitAny = true;
                  totalDmg += dmg;
                  if (p === 0) emitDmgPopup(tx, ty + 3.5, tz, dmg, "#fb7185", true);
                }
              }
            }
          } else if (hitVault) {
            const scShot = runtime.skyCarrier;
            const scScale = scShot.scale || 1;
            const vx = scShot.x + Math.sin(scShot.yaw) * 30 * scScale;
            const vyVault = scShot.y + 6.2 * scScale;
            const vz = scShot.z + Math.cos(scShot.yaw) * 30 * scScale;
            const vDist = Math.hypot(vx - EYE.x, vyVault - EYE.y, vz - EYE.z);
            const vBlocked = vDist > 5.0 * scScale && rayBlocked(EYE, DIR, vDist - 4.8 * scScale);
            if (!vBlocked) {
              const falloff = bestT > spec.range ? 0.65 : 1;
              const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * falloff * (w.kind === "railgun" ? 2.0 : 1.1);
              if (damageSkyCarrierVault(dmg)) {
                hitAny = true;
                totalDmg += dmg;
                if (p === 0) emitDmgPopup(vx, vyVault + 4, vz, dmg, "#f472b6", true);
              }
            }
          } else if (hitMechT !== null && !blocked) {
            const falloff = bestT > spec.range ? 0.5 : 1;
            const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * falloff * (w.kind === "railgun" ? 2.0 : 1.15);
            hurtTitanMech(dmg, true);
            hitAny = true;
            totalDmg += dmg;
            if (p === 0) emitDmgPopup(runtime.titanMech.x, runtime.titanMech.y + 42, runtime.titanMech.z, dmg, "#f0abfc", true);
          } else if (bestVeh && !blocked) {
            const falloff = bestT > spec.range ? 0.5 : 1;
            const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * falloff * (w.kind === "railgun" ? 2.2 : 0.9);
            damageVehicle(bestVeh.kind, bestVeh.id, dmg, true);
            hitAny = true;
          } else if (bestAlly >= 0 && !blocked) {
            const ally = runtime.allies[bestAlly]!;
            const falloff = bestT > spec.range ? 0.5 : 1;
            const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * (head ? spec.head : 1) * falloff;
            hitAny = true;
            if (head) hitHead = true;
            hurtAlly(ally, dmg, "you");
          } else if (best >= 0 && !blocked) {
            const bot = runtime.bots[best]!;
            const falloff = bestT > spec.range ? 0.5 : 1;
            const dmg = spec.dmg * RARITY[w.rarity]!.mul * ocMul * (head ? spec.head : 1) * falloff;
            bot.aware = true;
            hitAny = true;
            totalDmg += dmg;
            if (head) hitHead = true;
            if (!isBlockedByShieldDome(pos.x, pos.z, bot.pos.x, bot.pos.z, true, dmg)) {
              if (p === 0 || head) emitDmgPopup(bot.pos.x, bot.pos.y + (head ? 2.1 : 1.6), bot.pos.z, dmg, head ? "#facc15" : "#ffffff", head);
              if (hurtBot(bot, dmg)) store.addKill(bot.name, { isBoss: bot.isBoss, isLeader: bot.isLeader, omegaWeapon: bot.omegaWeapon });
            }
          } else if (blocked) {
            hitPlayerBuildAlongRay(EYE, DIR, reach, spec.dmg * RARITY[w.rarity]!.mul * ocMul);
          }
        }
        store.recordShot(hitAny, totalDmg, w.kind);
        if (hitAny) {
          sound.hitmarker(hitHead);
          store.markHit();
        }
        recoil.current = Math.min(1, recoil.current + (spec.pellets > 1 || spec.mag === 1 ? 1 : 0.3));
        look.pitch = Math.min(1.3, look.pitch + 0.004 + recoil.current * (spec.mag <= 5 ? 0.02 : 0.002));
      }
    }
    recoil.current *= Math.exp(-5 * dt);

    // ---- storm damage (health only) ------------------------------
    const dxz = Math.hypot(pos.x - store.zoneX, pos.z - store.zoneZ);
    const outside = dxz > store.zoneRadius;
    if (outside === store.inZone) set({ inZone: !outside });
    if (outside) {
      zoneTick.current += dt;
      if (zoneTick.current >= 1) {
        zoneTick.current = 0;
        const stormMul = DIFFICULTY_TUNING[store.difficulty].stormMul;
        store.stormDamage(Math.round((STORM_DPS[store.stormStage] ?? 12) * stormMul * 10) / 10);
      }
    } else zoneTick.current = 0;

    if (runtime.shake > 0.002) {
      cam.position.x += (Math.random() - 0.5) * runtime.shake;
      cam.position.y += (Math.random() - 0.5) * runtime.shake * 0.75;
      runtime.shake *= Math.exp(-16 * dt);
    } else {
      runtime.shake = 0;
    }

    pressed.clear();
    mouse.clicked = false;
  });

  return null;
}
