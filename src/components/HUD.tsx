import { useEffect, useMemo, useRef, useState } from "react";
import { holdKey, isTouchDevice, mouse, setMenuKeyHandler, setPauseHandlers, setVirtualAim, setVirtualFire, setVirtualMove, tapKey, wheelZoom } from "../lib/input";
import { DIFFICULTY_TUNING, type Difficulty } from "../lib/botActions";
import { MEGA_HALF, megaSurfaceAt, MEGA_WORLD } from "../lib/mega";
import { BACKROOMS_TOP_Y, BACKROOMS_WORLD } from "../lib/backrooms";
import { SKY_HANGAR_Y, SKY_WORLD } from "../lib/sky";
import { ARCHIPELAGO_WORLD, navalFleet, terrainBiomeAt, terrainHeightAt, type MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { amongUsRuntime, closeAmongUsPopup, toggleAmongUsMapPopup, triggerPlayerAmongUsAction } from "../lib/amongus";
import { AmongUsOverlay } from "./AmongUsUI";
import { allyIdFromTag, BUILD_COSTS, buyShopReward, initRun, placePlayerBuild, runtime, SHOP_CATALOG, syncAlliesToPlayer, type ShopPerkId } from "../lib/runtime";
import { LOOP, MAP_HALF, PADS, POIS, setWorldMap } from "../lib/world";
import { KINDS, OMEGA_WEAPON_KINDS, RARITY, WEAPONS, type SpecialWeaponKind, type WeaponKind } from "../lib/weapons";
import { AMONGUS_ROLE_INFO, BOSS_RELIC_INFO, getBossCount, getEffectiveBotCount, getTotalBots, GUN_GAME_LADDER, HEIST_TUTORIAL_STEPS, JETPACK_MAX_FUEL, SUIT_STYLES, TEAM_COLORS, TEAMS, TUTORIAL_STEPS, useGameStore, type AmongUsCustomizableRole, type AmongUsRolePref, type BattleMode, type SquadSize, type SuitStyle, type TeamColor, type TribeOrder, type VehicleMode } from "../store/useGameStore";

export function selectMap(id: MapId) {
  sound.unlock();
  sound.uiClick();
  setWorldMap(id);
  useGameStore.getState().setMap(id);
  initRun();
}

export function selectVehicleMode(mode: VehicleMode) {
  sound.unlock();
  sound.uiClick();
  useGameStore.getState().setVehicleMode(mode);
  initRun();
}

export function selectVehicles(enabled: boolean) {
  selectVehicleMode(enabled ? "all" : "off");
}

export function selectDifficulty(d: Difficulty) {
  sound.unlock();
  sound.uiClick();
  useGameStore.getState().setDifficulty(d);
  initRun();
}

export function selectSquadSize(size: SquadSize) {
  sound.unlock();
  sound.uiClick();
  useGameStore.getState().setSquadSize(size);
  initRun();
}

export function selectBattleMode(mode: BattleMode) {
  sound.unlock();
  sound.uiClick();
  useGameStore.getState().setBattleMode(mode);
  initRun();
}

export function selectPlayerTeam(team: TeamColor) {
  sound.unlock();
  sound.uiClick();
  useGameStore.getState().setPlayerTeam(team);
  initRun();
}

export function startMatch() {
  sound.unlock();
  sound.uiClick();
  setWorldMap(useGameStore.getState().mapId);
  initRun();
  useGameStore.getState().start();
}

export function returnToMenu() {
  sound.unlock();
  sound.uiClick();
  if (!isTouchDevice()) document.exitPointerLock?.();
  useGameStore.getState().reset();
  initRun();
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const terrainMapCanvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const S = 160;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const cctx = canvas.getContext("2d");
    if (!cctx) return null;
    const t = ARCHIPELAGO_WORLD.terrain;
    const half = ARCHIPELAGO_WORLD.size / 2;
    for (let py = 0; py < S; py++) {
      const wz = (py / S) * (half * 2) - half;
      for (let px = 0; px < S; px++) {
        const wx = (px / S) * (half * 2) - half;
        const h = terrainHeightAt(t, wx, wz);
        if (h <= 0.05) {
          cctx.fillStyle = "#38bdf8";
        } else {
          const b = terrainBiomeAt(t, wx, wz);
          cctx.fillStyle = b === 2 ? "#7a8784" : b === 1 || h < 2.0 ? "#e6cc8f" : "#4a7d52";
        }
        cctx.fillRect(px, py, 1, 1);
      }
    }
    return canvas;
  }, []);

  const megaMapCanvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const S = 160;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const cctx = canvas.getContext("2d");
    if (!cctx) return null;
    const t = MEGA_WORLD.terrain;
    for (let py = 0; py < S; py++) {
      const wz = (py / S) * (MEGA_HALF * 2) - MEGA_HALF;
      for (let px = 0; px < S; px++) {
        const wx = (px / S) * (MEGA_HALF * 2) - MEGA_HALF;
        const surf = megaSurfaceAt(t, wx, wz);
        if (surf === 1) cctx.fillStyle = "#ff5500";
        else if (surf === 2) cctx.fillStyle = "#bae6fd";
        else if (surf === 3) cctx.fillStyle = "#0284c7";
        else {
          const ix = Math.max(0, Math.min(t.cols - 1, Math.round((wx + t.half) / t.step)));
          const iz = Math.max(0, Math.min(t.cols - 1, Math.round((wz + t.half) / t.step)));
          const b = t.biome[iz * t.cols + ix]!;
          cctx.fillStyle =
            b === 1 ? "#292524"
            : b === 2 ? "#94a3b8"
            : b === 3 ? "#e2e8f0"
            : b === 4 ? "#c2591b"
            : b === 5 ? "#cbd5e1"
            : b === 6 ? "#334155"
            : "#446c3d";
        }
        cctx.fillRect(px, py, 1, 1);
      }
    }
    return canvas;
  }, []);

  const backroomsMapCanvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const S = 160;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const cctx = canvas.getContext("2d");
    if (!cctx) return null;
    const half = MAP_HALF;
    const toPx = (v: number) => ((v + half) / (half * 2)) * S;
    const sc = S / (half * 2);
    cctx.fillStyle = "#cbbd78";
    cctx.fillRect(0, 0, S, S);
    for (const b of BACKROOMS_WORLD.boxes) {
      if (b.kind === "step") continue;
      if (b.y0 >= BACKROOMS_TOP_Y) {
        cctx.fillStyle =
          b.kind === "floor"
            ? "#94864b"
            : b.color === "#6e1f1f"
              ? "#7f1d1d"
              : b.kind === "tower"
                ? "#713f12"
                : "#78692f";
      } else if (b.y0 === 0 && b.kind === "floor") {
        cctx.fillStyle = b.color === "#38bdf8" ? "#38bdf8" : "#a39454";
      } else {
        continue;
      }
      cctx.fillRect(
        toPx(b.x - b.w / 2),
        toPx(b.z - b.d / 2),
        Math.max(1, b.w * sc),
        Math.max(1, b.d * sc),
      );
    }
    for (const h of BACKROOMS_WORLD.hatches) {
      if (!h.roof) continue;
      cctx.fillStyle = "#facc15";
      cctx.fillRect(toPx(h.x) - 1, toPx(h.z) - 1, 2, 2);
    }
    return canvas;
  }, []);

  const skyMapCanvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const S = 160;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const cctx = canvas.getContext("2d");
    if (!cctx) return null;
    const half = MAP_HALF;
    const toPx = (v: number) => ((v + half) / (half * 2)) * S;
    const sc = S / (half * 2);
    cctx.fillStyle = "#0b1633";
    cctx.fillRect(0, 0, S, S);
    for (const b of SKY_WORLD.boxes) {
      if (b.kind !== "floor" && b.kind !== "step") continue;
      cctx.fillStyle = b.y0 + b.h >= SKY_HANGAR_Y - 1 ? "#38bdf8" : b.mat === "grass" ? "#22c55e" : "#475569";
      cctx.fillRect(toPx(b.x - b.w / 2), toPx(b.z - b.d / 2), Math.max(1, b.w * sc), Math.max(1, b.d * sc));
    }
    return canvas;
  }, []);

  useEffect(() => {
    let id = 0;
    const draw = () => {
      const c = ref.current;
      const ctx = c?.getContext("2d");
      if (c && ctx) {
        const S = c.width;
        const st = useGameStore.getState();
        const naval = st.mapId === "naval";
        const backrooms = st.mapId === "backrooms";
        const mega = st.mapId === "mega";
        const sky = st.mapId === "sky";
        const half = naval ? ARCHIPELAGO_WORLD.size / 2 : mega ? MEGA_HALF : MAP_HALF;
        const m = (v: number) => ((v + half) / (half * 2)) * S;
        const sc = S / (half * 2);
        ctx.fillStyle = naval ? "#38bdf8" : backrooms ? "#cbbd78" : mega ? "#272c38" : sky ? "#0b1633" : "#141827";
        ctx.fillRect(0, 0, S, S);
        if (mega && megaMapCanvas) {
          ctx.drawImage(megaMapCanvas, 0, 0);
        }
        if (backrooms && backroomsMapCanvas) {
          ctx.drawImage(backroomsMapCanvas, 0, 0);
        }
        if (sky && skyMapCanvas) {
          ctx.drawImage(skyMapCanvas, 0, 0);
        }
        if (naval) {
          if (terrainMapCanvas) ctx.drawImage(terrainMapCanvas, 0, 0);
          if (st.vehiclesEnabled) {
            ctx.fillStyle = "#94a3b8";
            for (const ms of ARCHIPELAGO_WORLD.mooredShips) {
              ctx.fillRect(m(ms.x - ms.w / 2), m(ms.z - ms.d / 2), Math.max(2, ms.w * sc), Math.max(2, ms.d * sc));
            }
          }
          ctx.fillStyle = "#64748b";
          ctx.fillRect(m(-240), m(-28), 190 * sc, 56 * sc);
          for (const v of navalFleet.vessels) {
            ctx.fillStyle = v.kind === "liner" ? "#f8fafc" : "#cbd5e1";
            ctx.fillRect(m(v.x) - 2.5, m(v.z) - 2.5, 5, 5);
          }
          ctx.fillStyle = "#0ea5e9";
          for (const sb of navalFleet.submarines) {
            ctx.beginPath();
            ctx.arc(m(sb.x), m(sb.z), 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = "#f472b6";
        for (const hf of navalFleet.hydrofoils) {
          if (hf.destroyed) continue;
          const hx = m(hf.x);
          const hz = m(hf.z);
          ctx.beginPath();
          ctx.moveTo(hx, hz - 3);
          ctx.lineTo(hx + 3, hz);
          ctx.lineTo(hx, hz + 3);
          ctx.lineTo(hx - 3, hz);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m(st.zoneX), m(st.zoneZ), st.zoneRadius * sc, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#facc15";
        for (const pd of PADS) ctx.fillRect(m(pd.x) - 1.5, m(pd.z) - 1.5, 3, 3);
        ctx.fillStyle = "#22c55e";
        for (const fs of runtime.fuelStations) {
          ctx.fillRect(m(fs.x) - 2.5, m(fs.z) - 2.5, 5, 5);
        }
        for (const sd of runtime.supplyDrops) {
          if (sd.opened) continue;
          ctx.fillStyle = "#38bdf8";
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1.5;
          ctx.fillRect(m(sd.x) - 3.5, m(sd.z) - 3.5, 7, 7);
          ctx.strokeRect(m(sd.x) - 3.5, m(sd.z) - 3.5, 7, 7);
        }
        if (runtime.titanMech.active && !runtime.titanMech.defeated) {
          ctx.fillStyle = "#ec4899";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(m(runtime.titanMech.x), m(runtime.titanMech.z), 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (runtime.skyCarrier.active) {
          const scCar = runtime.skyCarrier;
          ctx.save();
          ctx.translate(m(scCar.x), m(scCar.z));
          ctx.rotate(-scCar.yaw);
          ctx.fillStyle = "#0ea5e9";
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1.4;
          ctx.fillRect(-4, -9, 8, 18);
          ctx.strokeRect(-4, -9, 8, 18);
          if (!scCar.vaultOpened) {
            ctx.fillStyle = "#ec4899";
            ctx.fillRect(-2, 1, 4, 4);
          }
          ctx.restore();
        }
        for (const oc of runtime.omegaChests) {
          if (oc.opened) continue;
          ctx.fillStyle = "#f472b6";
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1.5;
          ctx.fillRect(m(oc.x) - 4, m(oc.z) - 4, 8, 8);
          ctx.strokeRect(m(oc.x) - 4, m(oc.z) - 4, 8, 8);
        }
        ctx.fillStyle = "#f97316";
        for (const v of runtime.vehicles) if (!v.destroyed) ctx.fillRect(m(v.x) - 2, m(v.z) - 2, 4, 4);
        ctx.fillStyle = "#84cc16";
        for (const tk of runtime.tanks) if (!tk.destroyed) ctx.fillRect(m(tk.x) - 3, m(tk.z) - 3, 6, 6);
        ctx.fillStyle = "#ef4444";
        for (const d of runtime.dynamites) if (!d.exploded) ctx.fillRect(m(d.x) - 1.5, m(d.z) - 1.5, 3, 3);
        if (st.opVehiclesEnabled) {
          for (const im of runtime.ironMen) {
            ctx.fillStyle = im.pilotBotId !== null ? "#f87171" : "#fbbf24";
            ctx.strokeStyle = im.soloOnly ? "#fef08a" : "#dc2626";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(m(im.x), m(im.z), 3.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        for (const v of runtime.transit) {
          ctx.fillStyle = v.kind === "bus" ? "#60a5fa" : "#fde047";
          ctx.fillRect(m(v.x) - 1.5, m(v.z) - 1.5, 3, 3);
        }
        for (const a of runtime.aircraft) {
          if (a.destroyed) continue;
          ctx.fillStyle = a.kind === "heli" ? "#34d399" : "#f43f5e";
          if (a.kind === "heli") {
            ctx.beginPath();
            ctx.arc(m(a.x), m(a.z), 2.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(m(a.x) - 2, m(a.z) - 2, 4, 4);
          }
        }
        for (const b of runtime.bots) {
          if (!b.alive) continue;
          if (st.battleMode === "team" && b.team) {
            if (!b.isBoss && !b.isLeader && b.team !== st.playerTeam && b.id % 2 !== 0 && !mega) continue;
            ctx.fillStyle = TEAM_COLORS[b.team].hex;
            if (b.isLeader) {
              ctx.fillRect(m(b.pos.x) - 3, m(b.pos.z) - 3, 6, 6);
              ctx.strokeStyle = "#facc15";
              ctx.lineWidth = 1.4;
              ctx.strokeRect(m(b.pos.x) - 3.5, m(b.pos.z) - 3.5, 7, 7);
            } else if (b.team === st.playerTeam) {
              const sz = st.onlyVehiclesMode ? 4.5 : 3.5;
              ctx.fillRect(m(b.pos.x) - sz / 2, m(b.pos.z) - sz / 2, sz, sz);
              ctx.strokeStyle = "#38bdf8";
              ctx.lineWidth = 1;
              ctx.strokeRect(m(b.pos.x) - sz / 2 - 0.5, m(b.pos.z) - sz / 2 - 0.5, sz + 1, sz + 1);
            } else {
              ctx.fillRect(m(b.pos.x) - 1.5, m(b.pos.z) - 1.5, 3, 3);
              if (b.isBoss) {
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 1;
                ctx.strokeRect(m(b.pos.x) - 2, m(b.pos.z) - 2, 4, 4);
              }
            }
          } else if (b.isBoss) {
            ctx.fillStyle = "#f59e0b";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(m(b.pos.x), m(b.pos.z), 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        for (const cz of runtime.captureZones) {
          const cx = m(cz.x);
          const czm = m(cz.z);
          const col = cz.owner ? TEAM_COLORS[cz.owner].hex : cz.capturingTeam ? TEAM_COLORS[cz.capturingTeam].light : "#e2e8f0";
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, czm, Math.max(4, cz.radius * sc), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.fillRect(cx - 4, czm - 4, 8, 8);
          ctx.fillStyle = "#090d16";
          ctx.font = "bold 7px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(cz.name[0]!, cx, czm + 0.5);
        }
        for (const a of runtime.allies) {
          if (!a.alive) continue;
          ctx.fillStyle = "#38bdf8";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(m(a.pos.x), m(a.pos.z), 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(m(a.pos.x), m(a.pos.z), 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        const p = runtime.player;
        ctx.save();
        ctx.translate(m(p.x), m(p.z));
        ctx.rotate(-runtime.playerYaw);
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 4);
        ctx.fill();
        ctx.restore();
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [terrainMapCanvas, backroomsMapCanvas, megaMapCanvas, skyMapCanvas]);
  return <canvas ref={ref} width={160} height={160} className="h-24 w-24 sm:h-40 sm:w-40 rounded border-2 border-foreground/40" />;
}

const STRUCTURES = [
  { name: "Laser Tag Command Deck", x: 0, z: 0 },
  { name: "Station Platform", x: -LOOP + 8, z: 20 },
  { name: "Skyport Control Tower", x: 720, z: -300 },
  { name: "Skyport Runway", x: 600, z: -500 },
  { name: "Arcade Promenade", x: 600, z: 400 },
  { name: "Maglev Track (North)", x: 0, z: -LOOP },
  { name: "Maglev Track (South)", x: 0, z: LOOP },
  { name: "Maglev Track (East)", x: LOOP, z: 0 },
];

function TeleportMenu({ onClose }: { onClose: () => void }) {
  const mapId = useGameStore((s) => s.mapId);
  const naval = mapId === "naval";
  const backrooms = mapId === "backrooms";
  const mega = mapId === "mega";
  const city = mapId === "city";
  const sky = mapId === "sky";
  const vehiclesEnabled = useGameStore((s) => s.vehiclesEnabled);
  const opVehiclesEnabled = useGameStore((s) => s.opVehiclesEnabled);
  const volume = useGameStore((s) => s.volume);
  const go = (x: number, z: number, train = false, ride?: "bus" | "taxi") => {
    sound.uiClick();
    runtime.teleport = ride ? { x, z, train, ride } : { x, z, train };
    onClose();
  };
  const goAircraft = (aircraft: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, aircraft };
    onClose();
  };
  const goVessel = (vessel: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, vessel };
    onClose();
  };
  const goSub = (sub: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, sub };
    onClose();
  };
  const goHydrofoil = (hydrofoil: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, hydrofoil };
    onClose();
  };
  const goTank = (tank: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, tank };
    onClose();
  };
  const goMech = (mech: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, mech };
    onClose();
  };
  const goIronMan = (ironMan: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, ironMan };
    onClose();
  };
  const goBoss = () => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, boss: true };
    onClose();
  };
  const goSkyCarrier = () => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, skyCarrier: true };
    onClose();
  };
  const recallTribe = () => {
    sound.uiClick();
    sound.consumableDone("med");
    const count = syncAlliesToPlayer(runtime.player.x, runtime.altitude, runtime.player.z);
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, alliesToMe: true };
    useGameStore.setState({ tpRequest: null, paused: false });
    useGameStore.getState().pushFeed(`🛡️ Teleported ${count} tribe members to you!`);
    onClose();
  };
  const goFuel = (fuelStation: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, fuelStation };
    onClose();
  };
  const goSupplyDrop = (supplyDrop: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, supplyDrop };
    onClose();
  };

  const battleMode = useGameStore((s) => s.battleMode);
  const playerTeam = useGameStore((s) => s.playerTeam);
  const aliveBosses = runtime.bots.filter((b) => b.alive && b.isBoss);
  const aliveLeaders = runtime.bots.filter((b) => b.alive && b.isLeader);
  const aliveAllies = runtime.allies.filter((a) => a.alive);
  const teamTribe = battleMode === "team" ? runtime.bots.filter((b) => b.team === playerTeam) : [];
  const aliveTeamTribe = teamTribe.filter((b) => b.alive);
  const tribeAliveCount = aliveAllies.length + aliveTeamTribe.length;
  const tribeTotalCount = runtime.allies.length + teamTribe.length;
  let nearestBoss: (typeof aliveBosses)[number] | null = null;
  let nearestBossDist = Infinity;
  for (const b of aliveBosses) {
    const d = Math.hypot(b.pos.x - runtime.player.x, b.pos.z - runtime.player.z);
    if (d < nearestBossDist) {
      nearestBossDist = d;
      nearestBoss = b;
    }
  }
  let nearestLeader: (typeof aliveLeaders)[number] | null = null;
  let nearestLeaderDist = Infinity;
  for (const l of aliveLeaders) {
    const d = Math.hypot(l.pos.x - runtime.player.x, l.pos.z - runtime.player.z);
    if (d < nearestLeaderDist) {
      nearestLeaderDist = d;
      nearestLeader = l;
    }
  }

  const Btn = ({ d, train = false }: { d: { name: string; x: number; z: number }; train?: boolean }) => (
    <button
      onClick={() => go(d.x, d.z, train)}
      className="rounded border border-border bg-secondary px-3 py-2 text-left text-sm text-secondary-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
    >
      <div className="font-bold flex items-center justify-between">
        <span>{d.name}</span>
        {train && <span className="text-xs bg-primary text-primary-foreground px-1.5 py-0.5 rounded">LIVE</span>}
      </div>
      <div className="text-[10px] opacity-70">{train ? "Moving Train Car" : `${d.x}, ${d.z}`}</div>
    </button>
  );

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-background/70">
      <div className="max-h-[90vh] w-[min(720px,94vw)] overflow-auto rounded-lg border border-border bg-card p-6 text-card-foreground shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-black tracking-widest">
            TELEPORT · {naval ? "ARCHIPELAGO" : backrooms ? "THE BACKROOMS" : mega ? "5×5 KM MEGA (5 BIOMES)" : sky ? "ORBITAL SKY CITADEL" : "NEON CITY"}
          </h2>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>🔊 {Math.round(volume * 100)}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => useGameStore.getState().setVolume(Number(e.target.value) / 100)}
                className="w-24 accent-amber-400"
              />
            </label>
            <button onClick={onClose} className="rounded border border-border px-3 py-1 text-sm">Close (M)</button>
          </div>
        </div>

        <h3 className="mb-2 text-xs font-bold uppercase text-amber-300">
          Boss Hunt &amp; Tribe · {aliveBosses.length} / {getBossCount(mapId)} Bosses{battleMode === "team" ? ` · ${aliveLeaders.length} / 3 Enemy Leaders` : ""} Alive
        </h3>
        <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {runtime.titanMech.active && !runtime.titanMech.defeated && (
            <button
              onClick={() => go(runtime.titanMech.x, runtime.titanMech.z)}
              className="rounded border-2 border-fuchsia-400 bg-fuchsia-950/70 px-3 py-2 text-left text-sm transition-colors hover:bg-fuchsia-500 hover:text-black sm:col-span-2"
            >
              <div className="flex items-center justify-between font-bold text-fuchsia-300">
                <span>🌌 TP to Galactus Titan World Boss ({Math.round(runtime.titanMech.hp)}/{runtime.titanMech.maxHp} HP)</span>
                <span className="rounded bg-fuchsia-400 px-1.5 py-0.5 text-[10px] font-black text-black">WORLD EVENT</span>
              </div>
              <div className="text-[10px] opacity-85">Drops Omega Chest with Black-Hole Cannon &amp; Omega Piercer</div>
            </button>
          )}
          {runtime.omegaChests.filter((oc) => !oc.opened).map((oc) => (
            <button
              key={oc.id}
              onClick={() => go(oc.x, oc.z)}
              className="rounded border-2 border-pink-400 bg-pink-950/70 px-3 py-2 text-left text-sm transition-colors hover:bg-pink-500 hover:text-black sm:col-span-2"
            >
              <div className="flex items-center justify-between font-bold text-pink-300">
                <span>💎 TP to Omega Chest</span>
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black">OMEGA LOOT</span>
              </div>
              <div className="text-[10px] opacity-85">Contains Black-Hole Cannon + Omega Piercer + 200 Cr</div>
            </button>
          ))}
          {runtime.skyCarrier.active && (
            <button
              onClick={goSkyCarrier}
              className="rounded border-2 border-cyan-400 bg-cyan-950/75 px-3 py-2 text-left text-sm transition-colors hover:bg-cyan-400 hover:text-black sm:col-span-2"
            >
              <div className="flex items-center justify-between font-bold text-cyan-200">
                <span>🛸 TP to Sky-Dreadnought Flying Carrier ({Math.round(runtime.skyCarrier.x)}, {Math.round(runtime.skyCarrier.z)})</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-black text-black ${runtime.skyCarrier.vaultOpened ? "bg-slate-400" : "bg-pink-400"}`}>
                  {runtime.skyCarrier.vaultOpened ? "VAULT CLEARED" : "OMEGA VAULT"}
                </span>
              </div>
              <div className="text-[10px] opacity-85">Moving Airbase Deck · Breach Bridge Vault ([F]/Loot) for Omega Weapons &amp; +350 Cr!</div>
            </button>
          )}
          <button
            disabled={!nearestBoss}
            onClick={goBoss}
            className={`rounded border-2 px-3 py-2 text-left text-sm transition-colors ${
              nearestBoss
                ? "border-amber-400 bg-amber-950/60 hover:bg-amber-600 hover:text-black"
                : "border-border bg-muted opacity-40 cursor-not-allowed"
            }`}
          >
            <div className="flex items-center justify-between font-bold text-amber-300">
              <span>👑 TP to Nearest Boss{nearestBoss ? ` · ${nearestBoss.name}` : ""}</span>
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                {nearestBoss ? `${Math.round(nearestBossDist)}m` : "ALL SLAIN"}
              </span>
            </div>
            <div className="text-[10px] opacity-80">
              {nearestBoss
                ? `(${Math.round(nearestBoss.pos.x)}, ${Math.round(nearestBoss.pos.z)}) · Drops Mythic Upgrade & Supplies`
                : `All ${getBossCount(mapId)} bosses have been eliminated`}
            </div>
          </button>
          <button
            disabled={tribeAliveCount === 0}
            onClick={recallTribe}
            className={`rounded border-2 px-3 py-2 text-left text-sm transition-colors ${
              tribeAliveCount > 0
                ? "border-sky-400 bg-sky-950/60 hover:bg-sky-500 hover:text-black"
                : "border-border bg-muted opacity-40 cursor-not-allowed"
            }`}
          >
            <div className="flex items-center justify-between font-bold text-sky-300">
              <span>🛡️ TP All of Tribe to You</span>
              <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                {tribeTotalCount === 0 ? "SOLO" : `${tribeAliveCount}/${tribeTotalCount} ALIVE`}
              </span>
            </div>
            <div className="text-[10px] opacity-80">
              {tribeTotalCount === 0
                ? "Switch to Duo, Squad, or Team Battle mode"
                : tribeAliveCount > 0
                  ? battleMode === "team"
                    ? `Summons ${TEAM_COLORS[playerTeam].name} (${aliveTeamTribe.length} tribe bots${aliveAllies.length > 0 ? ` + ${aliveAllies.length} squad` : ""})`
                    : `Summons ${aliveAllies.map((a) => a.name).join(", ")} to your position`
                  : "All tribe members have been eliminated"}
            </div>
          </button>
          {battleMode === "team" && (
            <button
              disabled={!nearestLeader}
              onClick={() => nearestLeader && go(nearestLeader.pos.x, nearestLeader.pos.z)}
              className={`rounded border-2 px-3 py-2 text-left text-sm transition-colors sm:col-span-2 ${
                nearestLeader
                  ? "border-rose-400 bg-rose-950/60 hover:bg-rose-600 hover:text-black"
                  : "border-border bg-muted opacity-40 cursor-not-allowed"
              }`}
            >
              <div className="flex items-center justify-between font-bold text-rose-300">
                <span>🎯 TP to Nearest Enemy Leader{nearestLeader ? ` · ${nearestLeader.name}` : ""}</span>
                <span className="rounded bg-rose-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                  {nearestLeader ? `${Math.round(nearestLeaderDist)}m` : "ALL SLAIN"}
                </span>
              </div>
              <div className="text-[10px] opacity-80">
                {nearestLeader
                  ? `Credits: ${Math.round(nearestLeader.leaderCredits ?? 0)} Cr · Has Chest Loot, ∞ Dynamite, Shop & Troop TP`
                  : "All 3 enemy Team Leaders have been eliminated"}
              </div>
            </button>
          )}
        </div>

        {battleMode === "team" && runtime.captureZones.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-amber-300">⚑ Control Zones (HP Regen &amp; Credits · Eliminate All Enemy Teams to Win)</h3>
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {runtime.captureZones.map((cz) => {
                const ownerCol = cz.owner ? TEAM_COLORS[cz.owner].hex : "#64748b";
                return (
                  <button
                    key={cz.id}
                    onClick={() => go(cz.x, cz.z)}
                    className="rounded border-2 bg-secondary/70 px-2.5 py-2 text-left text-xs transition-colors hover:bg-secondary"
                    style={{ borderColor: ownerCol }}
                  >
                    <div className="flex items-center justify-between font-black">
                      <span>⚑ {cz.name}</span>
                      <span style={{ color: ownerCol }}>{cz.owner ? cz.owner.toUpperCase() : "NEUTRAL"}</span>
                    </div>
                    <div className="text-[10px] opacity-75">
                      {cz.capturingTeam ? `Capturing (${Math.round(cz.progress)}%)` : `${Math.round(cz.progress)}% Control`}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {opVehiclesEnabled && runtime.ironMen.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-amber-400">4 Iron Man Suits · Keys 1-9 (Bots Pilot #2-4, No #1 Nuke)</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {runtime.ironMen.map((im, i) => (
                <button
                  key={im.id}
                  disabled={im.locked}
                  onClick={() => goIronMan(i)}
                  className={`rounded border-2 px-3 py-2 text-left text-sm transition-colors ${
                    im.locked
                      ? "border-rose-700/60 bg-zinc-900/80 opacity-65 cursor-not-allowed"
                      : "border-amber-500/70 bg-red-950/60 hover:bg-red-700"
                  }`}
                >
                  <div className="font-bold flex items-center justify-between text-amber-300">
                    <span>{im.name}</span>
                    {im.locked ? (
                      <span className="text-[10px] bg-rose-700 text-white px-1.5 py-0.5 rounded font-black">LOCKED BOT</span>
                    ) : allyIdFromTag(im.pilotBotId) !== null ? (
                      <span className="text-[10px] bg-sky-500 text-black px-1.5 py-0.5 rounded font-black">ALLY PILOTING</span>
                    ) : im.pilotBotId !== null ? (
                      <span className="text-[10px] bg-rose-600 text-white px-1.5 py-0.5 rounded font-black">BOT PILOTING</span>
                    ) : (
                      <span className="text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded font-black">SUIT UP</span>
                    )}
                  </div>
                  <div className="text-[10px] opacity-80">
                    ({Math.round(im.x)}, {Math.round(im.z)}) · {im.locked ? "Occupied from start · Cannot remove pilot" : im.soloOnly ? "Player Reserved" : "Bot-Capable (2-9)"}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        {runtime.mechs.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-rose-400">Hulkbuster Mechs · Twin Gatlings &amp; Stomp Rockets</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {runtime.mechs.map((bm, i) => (
                <button
                  key={bm.id}
                  disabled={bm.destroyed}
                  onClick={() => goMech(i)}
                  className={`rounded border border-border px-3 py-2 text-left text-sm transition-colors ${bm.destroyed ? "bg-muted opacity-40 cursor-not-allowed" : "bg-secondary hover:bg-primary hover:text-primary-foreground"}`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>🤖 {bm.name}</span>
                    {bm.destroyed ? (
                      <span className="text-[10px] bg-destructive text-destructive-foreground px-1.5 py-0.5 rounded">WRECKED</span>
                    ) : runtime.mech === i ? (
                      <span className="text-[10px] bg-amber-400 text-black px-1.5 py-0.5 rounded font-black">YOU</span>
                    ) : null}
                  </div>
                  <div className="text-[10px] opacity-70">({Math.round(bm.x)}, {Math.round(bm.z)}) · HP {Math.round(bm.hp)}/{bm.maxHp}</div>
                </button>
              ))}
            </div>
          </>
        )}
        {runtime.tanks.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-lime-400">Armored Tanks · 120mm Cannon</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {runtime.tanks.map((tk, i) => (
                <button
                  key={tk.id}
                  disabled={tk.destroyed}
                  onClick={() => goTank(i)}
                  className={`rounded border border-border px-3 py-2 text-left text-sm transition-colors ${tk.destroyed ? "bg-muted opacity-40 cursor-not-allowed" : "bg-secondary hover:bg-primary hover:text-primary-foreground"}`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>{tk.name}</span>
                    {tk.destroyed ? (
                      <span className="text-[10px] bg-destructive text-destructive-foreground px-1.5 py-0.5 rounded">WRECKED</span>
                    ) : allyIdFromTag(tk.driverBotId) !== null ? (
                      <span className="text-[10px] bg-sky-500 text-black px-1.5 py-0.5 rounded font-black">ALLY</span>
                    ) : tk.driverBotId !== null ? (
                      <span className="text-[10px] bg-lime-600 text-white px-1.5 py-0.5 rounded">BOT</span>
                    ) : null}
                  </div>
                  <div className="text-[10px] opacity-70">({Math.round(tk.x)}, {Math.round(tk.z)}) · HP {Math.round(tk.hp)}/{tk.maxHp}</div>
                </button>
              ))}
            </div>
          </>
        )}
        {navalFleet.hydrofoils.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-pink-400">Hydrofoils · Land Hover, Water & Mach 30 Flight</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {navalFleet.hydrofoils.map((hf, i) => (
                <button
                  key={hf.id}
                  disabled={hf.destroyed}
                  onClick={() => goHydrofoil(i)}
                  className={`rounded border border-border px-3 py-2 text-left text-sm transition-colors ${hf.destroyed ? "bg-muted opacity-40 cursor-not-allowed" : "bg-secondary hover:bg-primary hover:text-primary-foreground"}`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>{hf.name}</span>
                    {hf.destroyed ? (
                      <span className="text-[10px] bg-destructive text-destructive-foreground px-1.5 py-0.5 rounded">WRECKED</span>
                    ) : allyIdFromTag(hf.pilotBotId) !== null ? (
                      <span className="text-[10px] bg-sky-500 text-black px-1.5 py-0.5 rounded font-black">ALLY</span>
                    ) : hf.pilotBotId !== null ? (
                      <span className="text-[10px] bg-pink-500/80 text-white px-1.5 py-0.5 rounded">BOT</span>
                    ) : null}
                  </div>
                  <div className="text-[10px] opacity-70">({Math.round(hf.x)}, {Math.round(hf.z)}) · HP {Math.round(hf.hp)}/{hf.maxHp}</div>
                </button>
              ))}
            </div>
          </>
        )}
        {naval ? (
          <>
            {vehiclesEnabled && navalFleet.vessels.length > 0 && (
              <>
                <h3 className="mb-2 text-xs font-bold uppercase text-cyan-400">Moving Fleet Ships (Bot-Crewed)</h3>
                <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {navalFleet.vessels.map((v, i) => (
                    <button
                      key={v.id}
                      onClick={() => goVessel(i)}
                      className="rounded border border-border bg-secondary px-3 py-2 text-left text-sm hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>{v.name}</span>
                        {v.pilotBotId !== null && <span className="text-[10px] bg-cyan-600 text-white px-1.5 py-0.5 rounded">BOT</span>}
                      </div>
                      <div className="text-[10px] opacity-70">({Math.round(v.x)}, {Math.round(v.z)}) · Deck</div>
                    </button>
                  ))}
                </div>
              </>
            )}
            {opVehiclesEnabled && navalFleet.submarines.length > 0 && (
              <>
                <h3 className="mb-2 text-xs font-bold uppercase text-sky-400">Missile Submarines (Supersonic · Bot-Crewed)</h3>
                <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {navalFleet.submarines.map((sb, i) => (
                    <button
                      key={sb.id}
                      onClick={() => goSub(i)}
                      className="rounded border border-border bg-secondary px-3 py-2 text-left text-sm hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>{sb.name}</span>
                        {sb.pilotBotId !== null && <span className="text-[10px] bg-sky-600 text-white px-1.5 py-0.5 rounded">BOT</span>}
                      </div>
                      <div className="text-[10px] opacity-70">({Math.round(sb.x)}, {Math.round(sb.z)}) · Pilot</div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        ) : vehiclesEnabled ? (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground text-cyan-400">Live Transports</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {city && <Btn d={{ name: "Train Roof", x: 0, z: 0 }} train={true} />}
              <button onClick={() => go(0, 0, false, "bus")} className="rounded border border-border bg-secondary px-3 py-2 text-left text-sm font-bold">Nearest Bus</button>
              <button onClick={() => go(0, 0, false, "taxi")} className="rounded border border-border bg-secondary px-3 py-2 text-left text-sm font-bold">Nearest Taxi</button>
            </div>
          </>
        ) : null}

        {opVehiclesEnabled && runtime.aircraft.length > 0 && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Aircraft · Jets and Helicopters</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {runtime.aircraft.map((aircraft, i) => (
                <button
                  key={aircraft.id}
                  disabled={aircraft.destroyed}
                  onClick={() => goAircraft(i)}
                  className={`rounded border border-border px-3 py-2 text-left text-sm transition-colors ${aircraft.destroyed ? "bg-muted opacity-40 cursor-not-allowed" : "bg-secondary hover:bg-primary hover:text-primary-foreground"}`}
                >
                  <span className="font-bold">{aircraft.kind === "heli" ? `Helicopter ${i - 7}` : `Jet ${i + 1}`}</span>
                  <span className="ml-2 text-xs opacity-70">({Math.round(aircraft.x)}, {Math.round(aircraft.z)}) · {aircraft.destroyed ? "WRECKED" : `${Math.round(aircraft.hp)}/${aircraft.maxHp} HP`}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {runtime.supplyDrops.some((d) => !d.opened) && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-sky-400">📦 Parachute Supply Drops · Mythic Weapons & {JETPACK_MAX_FUEL} Fuel</h3>
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {runtime.supplyDrops.map((sd, i) =>
                sd.opened ? null : (
                  <button
                    key={sd.id}
                    onClick={() => goSupplyDrop(i)}
                    className="rounded border border-sky-400/70 bg-sky-950/50 px-3 py-2 text-left text-xs transition-colors hover:bg-sky-500 hover:text-black"
                  >
                    <div className="flex items-center justify-between font-bold text-sky-300">
                      <span>📦 Supply Drop #{sd.id} · {WEAPONS[sd.reward].name}</span>
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black">
                        {sd.landed ? "LANDED" : "DROPPING"}
                      </span>
                    </div>
                    <div className="text-[10px] opacity-75">({Math.round(sd.x)}, {Math.round(sd.z)}) · Y={Math.round(sd.y)}m</div>
                  </button>
                ),
              )}
            </div>
          </>
        )}

        <h3 className="mb-2 text-xs font-bold uppercase text-emerald-400">⛽ Refuelling Stations · Jetpack Fuel ({JETPACK_MAX_FUEL} Max) & Vehicle Repair</h3>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {runtime.fuelStations.map((fs, i) => (
            <button
              key={fs.id}
              onClick={() => goFuel(i)}
              className="rounded border border-emerald-500/60 bg-emerald-950/50 px-2.5 py-2 text-left text-xs transition-colors hover:bg-emerald-600 hover:text-black"
            >
              <div className="font-bold text-emerald-300">⛽ {fs.name}</div>
              <div className="text-[10px] opacity-75">({Math.round(fs.x)}, {Math.round(fs.z)}) · Y={Math.round(fs.y)}m</div>
            </button>
          ))}
        </div>

        <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground">{naval ? "Carrier & Islands" : backrooms ? "Maze Sectors" : mega ? "5 Biomes & Landmarks" : "Districts"}</h3>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">{POIS.map((d) => <Btn key={d.name} d={d} />)}</div>
        {city && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Structures</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{STRUCTURES.map((d) => <Btn key={d.name} d={d} />)}</div>
          </>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Press M again to close.</p>
      </div>
    </div>
  );
}

function MobileTouchControls({
  phase,
  inIronMan,
  ironManWeapons,
  jetpackActive,
  vehicleName,
  grappleReadyIn,
  materials,
  vehPerksUnlocked,
  vehShieldLeft,
  vehShieldCd,
  vehTurboLeft,
  vehTurboCd,
  onOpenShop,
  onOpenOrders,
  onOpenTp,
}: {
  phase: string;
  inIronMan: boolean;
  ironManWeapons: boolean;
  jetpackActive: boolean;
  vehicleName: string | null;
  grappleReadyIn: number;
  materials: number;
  vehPerksUnlocked: boolean;
  vehShieldLeft: number;
  vehShieldCd: number;
  vehTurboLeft: number;
  vehTurboCd: number;
  onOpenShop: () => void;
  onOpenOrders: () => void;
  onOpenTp: () => void;
}) {
  const joyRef = useRef<HTMLDivElement>(null);
  const joyPid = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [aimOn, setAimOn] = useState(() => mouse.aiming);
  const [buildMenu, setBuildMenu] = useState(false);
  const [fireHeld, setFireHeld] = useState(false);
  const [boostHeld, setBoostHeld] = useState(false);
  const [upHeld, setUpHeld] = useState(false);
  const [downHeld, setDownHeld] = useState(false);

  useEffect(() => {
    return () => {
      setVirtualMove(0, 0);
      setVirtualFire(false);
      setVirtualAim(false);
      holdKey("Space", false);
      holdKey("ShiftLeft", false);
      holdKey("ControlLeft", false);
    };
  }, []);

  const updateJoy = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(28, rect.width * 0.38);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    setVirtualMove(dx / maxR, dy / maxR);
  };

  const resetJoy = () => {
    joyPid.current = null;
    setKnob({ x: 0, y: 0 });
    setVirtualMove(0, 0);
  };

  return (
    <>
      <div
        className="pointer-events-auto fixed bottom-24 left-3 z-20 flex touch-none select-none flex-col items-start gap-2 sm:bottom-5 sm:left-5"
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              sound.unlock();
              setBoostHeld(true);
              holdKey("ShiftLeft", true);
            }}
            onPointerUp={() => {
              setBoostHeld(false);
              holdKey("ShiftLeft", false);
            }}
            onPointerCancel={() => {
              setBoostHeld(false);
              holdKey("ShiftLeft", false);
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black shadow ${
              boostHeld ? "border-amber-300 bg-amber-500 text-black" : "border-white/25 bg-black/55 text-white"
            }`}
          >
            ⚡ BOOST
          </button>
          {phase === "bus" && (
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                tapKey("Space");
              }}
              className="animate-pulse rounded-lg border-2 border-sky-300 bg-sky-500 px-3 py-1.5 text-xs font-black text-black shadow-lg"
            >
              🪂 DROP
            </button>
          )}
        </div>

        <div
          ref={joyRef}
          onPointerDown={(e) => {
            e.preventDefault();
            if (joyPid.current !== null) return;
            joyPid.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            sound.unlock();
            updateJoy(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyPid.current !== e.pointerId) return;
            updateJoy(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (joyPid.current !== e.pointerId) return;
            resetJoy();
          }}
          onPointerCancel={(e) => {
            if (joyPid.current !== e.pointerId) return;
            resetJoy();
          }}
          className="relative h-28 w-28 touch-none rounded-full border-2 border-white/30 bg-black/45 shadow-inner backdrop-blur-xs sm:h-32 sm:w-32"
        >
          <div className="pointer-events-none absolute inset-4 rounded-full border border-white/10" />
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/70 bg-white/80 shadow-lg"
            style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
          />
        </div>
      </div>

      <div
        className="pointer-events-auto fixed bottom-24 right-3 z-20 flex touch-none select-none flex-col items-end gap-2 sm:bottom-5 sm:right-5"
        onContextMenu={(e) => e.preventDefault()}
      >
        {buildMenu && phase === "playing" && (
          <div className="flex flex-wrap justify-end gap-1.5 rounded-lg border border-sky-400/60 bg-black/80 p-1.5 backdrop-blur-xs">
            <button
              type="button"
              onClick={() => { sound.unlock(); placePlayerBuild("wall"); }}
              className="rounded border border-sky-400/70 bg-sky-950/90 px-2 py-1 text-[10px] font-black text-sky-200 active:scale-95"
            >
              🧱 WALL ({BUILD_COSTS.wall})
            </button>
            <button
              type="button"
              onClick={() => { sound.unlock(); placePlayerBuild("ramp"); }}
              className="rounded border border-amber-400/70 bg-amber-950/90 px-2 py-1 text-[10px] font-black text-amber-200 active:scale-95"
            >
              📐 RAMP ({BUILD_COSTS.ramp})
            </button>
            <button
              type="button"
              onClick={() => { sound.unlock(); placePlayerBuild("pod"); }}
              className="rounded border border-emerald-400/70 bg-emerald-950/90 px-2 py-1 text-[10px] font-black text-emerald-200 active:scale-95"
            >
              🛡️ POD ({BUILD_COSTS.pod})
            </button>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-1.5">
          {phase === "playing" && (
            <button
              type="button"
              onClick={() => { sound.unlock(); setBuildMenu((v) => !v); }}
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-black ${
                buildMenu ? "border-sky-300 bg-sky-400 text-black" : "border-sky-400/60 bg-black/70 text-sky-200"
              }`}
            >
              🧱 {materials}
            </button>
          )}
          {inIronMan && (
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                tapKey("Tab");
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black ${
                ironManWeapons ? "border-amber-300 bg-amber-500 text-black" : "border-red-400/70 bg-red-950/80 text-amber-200"
              }`}
            >
              {ironManWeapons ? "⚡ SUIT" : "🔫 GUNS"}
            </button>
          )}
          {(!inIronMan || ironManWeapons) && (
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                tapKey("KeyR");
              }}
              className="rounded-lg border border-white/25 bg-black/60 px-2.5 py-1.5 text-[11px] font-black text-white active:bg-white/30"
            >
              ↻ RLD
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              tapKey("KeyF");
            }}
            className="rounded-lg border border-amber-400/50 bg-black/60 px-2.5 py-1.5 text-[11px] font-black text-amber-200 active:bg-amber-400/40"
          >
            📦 LOOT
          </button>
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              tapKey("KeyE");
            }}
            className="rounded-lg border border-sky-400/60 bg-black/60 px-2.5 py-1.5 text-[11px] font-black text-sky-200 active:bg-sky-400/40"
          >
            {vehicleName || inIronMan ? "🚪 EXIT" : "🚘 RIDE"}
          </button>
          {!inIronMan && !vehicleName && (
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                tapKey("KeyQ");
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black ${
                grappleReadyIn <= 0
                  ? "border-cyan-300 bg-cyan-500/85 text-black"
                  : "border-white/20 bg-black/60 text-white/60"
              }`}
            >
              🪝 {grappleReadyIn > 0 ? `${grappleReadyIn}s` : "HOOK"}
            </button>
          )}
          {!inIronMan && (
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                tapKey("KeyJ");
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black ${
                jetpackActive
                  ? "border-emerald-300 bg-emerald-500 text-black"
                  : "border-emerald-400/50 bg-black/60 text-emerald-200"
              }`}
            >
              🚀 JET
            </button>
          )}
          {(vehicleName || inIronMan) && (
            <>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  if (!vehPerksUnlocked) onOpenShop();
                  else tapKey("KeyG");
                }}
                className={`rounded-lg border px-2 py-1.5 text-[10px] font-black ${
                  !vehPerksUnlocked
                    ? "border-white/25 bg-black/70 text-slate-300"
                    : vehShieldLeft > 0
                      ? "border-cyan-300 bg-cyan-400 text-black"
                      : vehShieldCd > 0
                        ? "border-white/20 bg-black/60 text-white/55"
                        : "border-cyan-400/75 bg-cyan-950/85 text-cyan-200"
                }`}
              >
                {!vehPerksUnlocked ? "🔒 SHD" : `🛡 ${vehShieldLeft > 0 ? `${vehShieldLeft}s` : vehShieldCd > 0 ? `${vehShieldCd}s` : "SHD"}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  if (!vehPerksUnlocked) onOpenShop();
                  else tapKey("KeyH");
                }}
                className={`rounded-lg border px-2 py-1.5 text-[10px] font-black ${
                  !vehPerksUnlocked
                    ? "border-white/25 bg-black/70 text-slate-300"
                    : vehTurboLeft > 0
                      ? "border-amber-300 bg-amber-400 text-black"
                      : vehTurboCd > 0
                        ? "border-white/20 bg-black/60 text-white/55"
                        : "border-amber-400/75 bg-amber-950/85 text-amber-200"
                }`}
              >
                {!vehPerksUnlocked ? "🔒 RAM" : `⚡ ${vehTurboLeft > 0 ? `${vehTurboLeft}s` : vehTurboCd > 0 ? `${vehTurboCd}s` : "RAM"}`}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              onOpenTp();
            }}
            className="rounded-lg border border-cyan-300/70 bg-cyan-950/80 px-2 py-1.5 text-[10px] font-black text-cyan-200"
          >
            📍 TP
          </button>
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              onOpenShop();
            }}
            className="rounded-lg border border-amber-300/70 bg-amber-950/80 px-2.5 py-1.5 text-[11px] font-black text-amber-200"
          >
            💰 SHOP
          </button>
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              onOpenOrders();
            }}
            className="rounded-lg border border-sky-300/70 bg-sky-950/80 px-2.5 py-1.5 text-[11px] font-black text-sky-200"
          >
            🧭 ORD
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-col gap-1.5">
            {(!inIronMan || ironManWeapons) && (
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  const next = !aimOn;
                  setAimOn(next);
                  setVirtualAim(next);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-black shadow ${
                  aimOn ? "border-cyan-300 bg-cyan-500 text-black" : "border-white/25 bg-black/60 text-white"
                }`}
              >
                🎯 AIM
              </button>
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  sound.unlock();
                  setUpHeld(true);
                  holdKey("Space", true);
                }}
                onPointerUp={() => {
                  setUpHeld(false);
                  holdKey("Space", false);
                }}
                onPointerCancel={() => {
                  setUpHeld(false);
                  holdKey("Space", false);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-black shadow ${
                  upHeld ? "border-white bg-white text-black" : "border-white/25 bg-black/60 text-white"
                }`}
              >
                ⬆ {inIronMan || jetpackActive ? "UP" : vehicleName?.startsWith("Hulkbuster") ? "RKT" : vehicleName ? "MSL" : "JMP"}
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  sound.unlock();
                  holdKey("ShiftLeft", true);
                }}
                onPointerUp={() => holdKey("ShiftLeft", false)}
                onPointerCancel={() => holdKey("ShiftLeft", false)}
                className="rounded-lg border border-amber-400/50 bg-black/60 px-2.5 py-2 text-xs font-black text-amber-200 shadow active:bg-amber-400 active:text-black"
              >
                ⚡BST
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  sound.unlock();
                  setDownHeld(true);
                  holdKey("ControlLeft", true);
                }}
                onPointerUp={() => {
                  setDownHeld(false);
                  holdKey("ControlLeft", false);
                }}
                onPointerCancel={() => {
                  setDownHeld(false);
                  holdKey("ControlLeft", false);
                }}
                className={`rounded-lg border px-2.5 py-2 text-xs font-black shadow ${
                  downHeld ? "border-white bg-white text-black" : "border-white/25 bg-black/60 text-white"
                }`}
              >
                ⬇
              </button>
            </div>
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              sound.unlock();
              setFireHeld(true);
              setVirtualFire(true);
            }}
            onPointerUp={() => {
              setFireHeld(false);
              setVirtualFire(false);
            }}
            onPointerCancel={() => {
              setFireHeld(false);
              setVirtualFire(false);
            }}
            className={`flex h-16 w-16 items-center justify-center rounded-full border-2 text-sm font-black shadow-xl transition-transform sm:h-20 sm:w-20 ${
              fireHeld
                ? "scale-95 border-amber-300 bg-red-500 text-white ring-4 ring-red-400/50"
                : "border-red-300/80 bg-red-600/85 text-white"
            }`}
          >
            🔥 FIRE
          </button>
        </div>
      </div>
    </>
  );
}

export function HUD() {
  const s = useGameStore();
  const [tp, setTp] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [touchHud, setTouchHud] = useState(() => isTouchDevice());
  const touchHudActive = s.touchControls === "on" || touchHud;
  useEffect(() => {
    const refresh = () => { if (isTouchDevice()) setTouchHud(true); };
    window.addEventListener("touchstart", refresh, { passive: true, once: true });
    window.addEventListener("resize", refresh);
    return () => {
      window.removeEventListener("touchstart", refresh);
      window.removeEventListener("resize", refresh);
    };
  }, []);

  const toggleTpMenu = () => {
    const st = useGameStore.getState();
    if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
    if (st.battleMode === "amongus") {
      if (st.paused) st.setPaused(false);
      toggleAmongUsMapPopup();
      return;
    }
    if (st.paused) st.setPaused(false);
    runtime.shopOpen = false;
    setShopOpen(false);
    runtime.cmdOpen = false;
    setCmdOpen(false);
    const next = !runtime.tpOpen;
    runtime.tpOpen = next;
    setTp(next);
  };

  const toggleShopMenu = () => {
    const st = useGameStore.getState();
    if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
    if (st.battleMode === "amongus") {
      const pAu = amongUsRuntime.actors[0];
      if (pAu?.team === "impostor") triggerPlayerAmongUsAction("emergency");
      else if (pAu?.role === "scientist") triggerPlayerAmongUsAction("ability");
      else toggleAmongUsMapPopup();
      return;
    }
    if (st.paused) st.setPaused(false);
    runtime.tpOpen = false;
    setTp(false);
    runtime.cmdOpen = false;
    setCmdOpen(false);
    const next = !runtime.shopOpen;
    runtime.shopOpen = next;
    setShopOpen(next);
  };

  const toggleCmdMenu = () => {
    const st = useGameStore.getState();
    if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
    if (st.battleMode === "amongus") {
      triggerPlayerAmongUsAction("ability");
      return;
    }
    if (st.paused) st.setPaused(false);
    runtime.tpOpen = false;
    setTp(false);
    runtime.shopOpen = false;
    setShopOpen(false);
    const next = !runtime.cmdOpen;
    runtime.cmdOpen = next;
    setCmdOpen(next);
  };

  const chooseOrder = (order: TribeOrder) => {
    if (order === "hold") {
      runtime.holdAnchor = { x: runtime.player.x, z: runtime.player.z };
    } else {
      runtime.holdAnchor = null;
    }
    useGameStore.getState().setTribeOrder(order);
    runtime.cmdOpen = false;
    setCmdOpen(false);
  };

  const purchasePerk = (perkId: ShopPerkId) => {
    if (buyShopReward(perkId)) {
      runtime.shopOpen = false;
      setShopOpen(false);
    }
  };

  useEffect(() => {
    setPauseHandlers(
      () => {
        const st = useGameStore.getState();
        if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
        if (runtime.tpOpen || runtime.shopOpen || runtime.cmdOpen) {
          runtime.tpOpen = false;
          runtime.shopOpen = false;
          runtime.cmdOpen = false;
          setTp(false);
          setShopOpen(false);
          setCmdOpen(false);
          return;
        }
        if (st.battleMode === "amongus" && amongUsRuntime.popup) {
          closeAmongUsPopup();
          return;
        }
        st.togglePaused();
      },
      () => {
        const st = useGameStore.getState();
        if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
        if (st.touchControls === "on" || isTouchDevice()) return;
        if (st.battleMode === "amongus" && (amongUsRuntime.meeting || amongUsRuntime.popup || amongUsRuntime.roleBannerLeft > 0)) return;
        if (!runtime.tpOpen && !runtime.shopOpen && !runtime.cmdOpen && !st.paused) {
          st.setPaused(true);
        }
      },
    );
    setMenuKeyHandler(toggleTpMenu);
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const targetEl = (e.target ?? document.activeElement) as HTMLElement | null;
      if (targetEl && (targetEl.tagName === "INPUT" || targetEl.tagName === "TEXTAREA" || targetEl.tagName === "SELECT" || targetEl.isContentEditable)) {
        return;
      }
      if (e.code === "KeyN") {
        useGameStore.getState().toggleMute();
        return;
      }
      const st = useGameStore.getState();
      if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
      if (runtime.cmdOpen && (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4")) {
        const map: Record<string, TribeOrder> = { Digit1: "follow", Digit2: "hold", Digit3: "rush", Digit4: "vehicles" };
        const ord = map[e.code];
        if (ord) {
          if (ord === "hold") runtime.holdAnchor = { x: runtime.player.x, z: runtime.player.z };
          else runtime.holdAnchor = null;
          st.setTribeOrder(ord);
          runtime.cmdOpen = false;
          setCmdOpen(false);
        }
        return;
      }
      if (runtime.shopOpen && (/^Digit[0-9]$/.test(e.code) || e.code === "Minus" || e.code === "Equal")) {
        const idx = e.code === "Digit0" ? 9 : e.code === "Minus" ? 10 : e.code === "Equal" ? 11 : Number(e.code.replace("Digit", "")) - 1;
        const item = SHOP_CATALOG[idx];
        if (item && buyShopReward(item.id)) {
          runtime.shopOpen = false;
          setShopOpen(false);
        }
        return;
      }
      if (e.code === "KeyB") {
        toggleShopMenu();
        return;
      }
      if (e.code === "KeyT") {
        toggleCmdMenu();
        return;
      }
      if (e.code !== "KeyM") return;
      toggleTpMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      setPauseHandlers(null, null);
      setMenuKeyHandler(null);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const [hit, setHit] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [skipCinematic, setSkipCinematic] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [tutChars, setTutChars] = useState(0);
  const tutList = s.battleMode === "heist_tutorial" ? HEIST_TUTORIAL_STEPS : TUTORIAL_STEPS;
  const isAnyTutorial = s.battleMode === "tutorial" || s.battleMode === "heist_tutorial";
  const curTutStep = tutList[Math.min(s.tutorialStep, tutList.length - 1)]!;
  useEffect(() => {
    if (!isAnyTutorial || (s.phase !== "bus" && s.phase !== "dive" && s.phase !== "playing")) return;
    setTutChars(0);
    const fullLen = curTutStep.text.length;
    const iv = setInterval(() => {
      setTutChars((c) => {
        if (c >= fullLen) {
          clearInterval(iv);
          return c;
        }
        return c + 1;
      });
    }, 20);
    return () => clearInterval(iv);
  }, [isAnyTutorial, s.battleMode, s.tutorialStep, s.phase, curTutStep.text.length]);
  useEffect(() => {
    if (!isAnyTutorial || !s.tutorialStepJustCleared) return;
    const t = setTimeout(() => {
      useGameStore.getState().advanceTutorialStep();
    }, 1100);
    return () => clearTimeout(t);
  }, [isAnyTutorial, s.tutorialStepJustCleared, s.tutorialStep]);
  useEffect(() => {
    if (s.phase !== "won" || skipCinematic || !s.endCinematicAt) return;
    setNowTick(Date.now());
    const t = setTimeout(() => setNowTick(Date.now()), 2300);
    return () => clearTimeout(t);
  }, [s.phase, s.endCinematicAt, skipCinematic]);
  useEffect(() => {
    if (s.phase === "bus" || s.phase === "menu") {
      setSkipCinematic(false);
      setAiSpeaking(false);
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    }
  }, [s.phase]);
  useEffect(() => {
    if (!s.hitMarker) return;
    setHit(true);
    const t = setTimeout(() => setHit(false), 120);
    return () => clearTimeout(t);
  }, [s.hitMarker]);

  const [streakVisible, setStreakVisible] = useState(false);
  useEffect(() => {
    if (!s.streakAt) return;
    setStreakVisible(true);
    const t = setTimeout(() => setStreakVisible(false), 2600);
    return () => clearTimeout(t);
  }, [s.streakAt]);

  useEffect(() => {
    if (s.phase === "menu" || s.phase === "dead" || s.phase === "won" || s.phase === "spectating") {
      runtime.tpOpen = false;
      runtime.shopOpen = false;
      runtime.cmdOpen = false;
      setTp(false);
      setShopOpen(false);
      setCmdOpen(false);
      if (s.paused) useGameStore.getState().setPaused(false);
      if (!isTouchDevice()) document.exitPointerLock?.();
    }
  }, [s.phase]);

  useEffect(() => {
    runtime.tpOpen = tp;
    runtime.shopOpen = shopOpen;
    runtime.cmdOpen = cmdOpen;
    if (tp || shopOpen || cmdOpen || s.paused) {
      setVirtualMove(0, 0);
      setVirtualFire(false);
      setVirtualAim(false);
      holdKey("Space", false);
      holdKey("ShiftLeft", false);
      holdKey("ControlLeft", false);
    }
    if (touchHudActive || isTouchDevice()) {
      document.exitPointerLock?.();
      return;
    }
    try {
      if (tp || shopOpen || cmdOpen || s.paused) document.exitPointerLock?.();
      else if (s.phase === "playing" || s.phase === "dive") {
        void Promise.resolve(document.getElementById("game-wrap")?.requestPointerLock?.()).catch(() => {});
      }
    } catch {
      // Ignore pointer-lock denial when document focus is absent
    }
  }, [tp, shopOpen, cmdOpen, s.paused, s.phase]);

  if (s.phase === "menu") {
    const naval = s.mapId === "naval";
    const backrooms = s.mapId === "backrooms";
    const mega = s.mapId === "mega";
    const sky = s.mapId === "sky";
    const mapLabel = naval ? "Archipelago" : backrooms ? "The Backrooms" : mega ? "5×5 km Mega" : sky ? "Orbital Sky Citadel" : "Neon City";
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-background/60">
        <div className="w-[min(880px,95vw)] max-h-[92vh] overflow-y-auto rounded-lg border border-border bg-card p-6 sm:p-8 text-center text-card-foreground shadow-xl">
          <h1 className="text-4xl font-black tracking-widest">
            {s.battleMode === "amongus" ? "AMONG US PROTOCOL" : "ZONE ROYALE"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {s.battleMode === "amongus"
              ? `Among Us Social Deduction (${s.amongUsPlayers} Players · ${s.amongUsImpostors} Impostor${s.amongUsImpostors > 1 ? "s" : ""}). Complete Tasks or find the Impostors!`
              : `Solo vs ${getEffectiveBotCount(s.mapId, s.battleMode, s.customBotCount)} bots. Stay in the zone. Be the last one standing.`}
          </p>

          {s.battleMode !== "amongus" && (
            <>
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(
                  [
                    ["city", "Neon City"],
                    ["naval", "Archipelago"],
                    ["backrooms", "The Backrooms"],
                    ["mega", "5×5 km Mega"],
                    ["sky", "☁️ Sky Citadel"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectMap(id)}
                    className={`rounded border px-2 py-2.5 text-xs font-bold transition-colors ${
                      s.mapId === id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    ["all", "All Vehicles (OP)"],
                    ["only", "🔥 Only Vehicles!"],
                    ["normal", "Normal"],
                    ["off", "Without Vehicles"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => selectVehicleMode(mode)}
                    className={`rounded border px-2 py-2 text-xs font-bold transition-colors ${
                      s.vehicleMode === mode
                        ? mode === "only"
                          ? "border-orange-400 bg-orange-500 text-black"
                          : "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {s.battleMode !== "amongus" && (
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {(["chill", "normal", "chaos"] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => selectDifficulty(d)}
                className={`rounded border px-2 py-1.5 text-xs font-bold transition-colors ${
                  s.difficulty === d
                    ? "border-amber-400 bg-amber-500 text-black"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {DIFFICULTY_TUNING[d].label}
              </button>
            ))}
          </div>
          )}
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(
              [
                ["royale", "🏆 Battle Royale"],
                ["team", "⚔️ Team Battle (4 Teams)"],
                ["rush", "💀 Boss Rush (5 Waves)"],
                ["juggernaut", "👑 Omega Juggernaut"],
                ["gungame", "🔫 Gun Game (11 Tiers)"],
                ["heist", "🛸 Dreadnought Heist"],
                ["amongus", "🕵️ Among Us Classic"],
                ["heist_tutorial", "🎓 Heist Tutorial"],
                ["tutorial", "🎓 Core Tutorial"],
              ] as const
            ).map(([bm, label]) => (
              <button
                key={bm}
                type="button"
                onClick={() => selectBattleMode(bm)}
                className={`rounded border px-2 py-2 text-xs font-bold transition-colors ${
                  s.battleMode === bm
                    ? bm === "tutorial"
                      ? "border-emerald-400 bg-emerald-500 text-black"
                      : bm === "heist_tutorial"
                        ? "border-fuchsia-300 bg-fuchsia-500 text-black"
                        : bm === "juggernaut"
                          ? "border-yellow-300 bg-yellow-400 text-black"
                          : bm === "gungame"
                            ? "border-cyan-300 bg-cyan-400 text-black"
                            : bm === "heist"
                              ? "border-pink-400 bg-pink-500 text-black"
                              : bm === "amongus"
                                ? "border-rose-400 bg-rose-500 text-white"
                                : "border-amber-400 bg-amber-500 text-black"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {s.battleMode === "amongus" && (
            <div className="mt-3 space-y-3 rounded-xl border-2 border-rose-500/50 bg-slate-950/75 p-3.5 text-left text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black uppercase tracking-wider text-rose-400">🕵️ Among Us Protocol · Classic Settings</span>
                <span className="text-[10px] text-slate-400">Mini-Task Popups · Admin &amp; Cams · Meetings</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { sound.uiClick(); s.setAmongUsMap("skeld"); }}
                  className={`rounded-lg border px-3 py-2 text-xs font-black ${
                    s.amongUsMap === "skeld" ? "border-cyan-400 bg-cyan-500 text-black" : "border-white/15 bg-slate-900 text-slate-200"
                  }`}
                >
                  🚀 THE SKELD (Spaceship)
                </button>
                <button
                  type="button"
                  onClick={() => { sound.uiClick(); s.setAmongUsMap("mini_backrooms"); }}
                  className={`rounded-lg border px-3 py-2 text-xs font-black ${
                    s.amongUsMap === "mini_backrooms" ? "border-amber-400 bg-amber-400 text-black" : "border-white/15 bg-slate-900 text-slate-200"
                  }`}
                >
                  🟨 MINI BACKROOMS (Maze)
                </button>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-black uppercase text-sky-300">Role Selection (Your Guaranteed Role or Random)</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["random", "🎲 Random"],
                      ["crewmate", "👨‍🚀 Crewmate"],
                      ["engineer", "🔧 Engineer"],
                      ["scientist", "💓 Scientist"],
                      ["noisemaker", "📢 Noisemaker"],
                      ["tracker", "📍 Tracker"],
                      ["detective", "🔍 Detective"],
                      ["impostor", "🔪 Impostor"],
                      ["shapeshifter", "🎭 Shapeshifter"],
                      ["phantom", "👻 Phantom"],
                      ["viper", "🧪 Viper"],
                      ["jester", "🃏 Jester"],
                    ] as [AmongUsRolePref, string][]
                  ).map(([rk, rlabel]) => {
                    const info = rk !== "random" ? AMONGUS_ROLE_INFO[rk] : null;
                    return (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsRolePref(rk); }}
                        className={`rounded border px-2 py-1 text-[11px] font-bold transition-all ${
                          s.amongUsRolePref === rk
                            ? "border-white bg-white text-black shadow"
                            : "border-white/15 bg-slate-900 text-slate-200 hover:border-white/40"
                        }`}
                        title={info?.desc ?? "Randomly roll Crewmate, Special Role, Impostor, or Jester"}
                      >
                        {rlabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded bg-slate-900/90 p-2.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                    <span>Lobby Players (8–10,000)</span>
                    <span className="text-xs font-black text-sky-300">{s.amongUsPlayers} Players</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={10000}
                    step={1}
                    value={s.amongUsPlayers}
                    onChange={(e) => s.setAmongUsPlayers(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="mt-1 flex gap-1">
                    {[10, 50, 250, 1000, 5000, 10000].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsPlayers(cnt); }}
                        className={`flex-1 rounded py-0.5 text-[10px] font-black ${s.amongUsPlayers === cnt ? "bg-sky-400 text-black" : "bg-slate-800 text-slate-300"}`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded bg-slate-900/90 p-2.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                    <span>Impostors (1–4,999) &amp; Kill CD</span>
                    <span className="text-xs font-black text-rose-400">
                      {s.amongUsImpostors} Imp
                      {s.amongUsImpostors > Math.floor((s.amongUsPlayers - 1) / 2)
                        ? ` (active ${Math.max(1, Math.floor((s.amongUsPlayers - 1) / 2))})`
                        : ""}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={4999}
                    step={1}
                    value={s.amongUsImpostors}
                    onChange={(e) => s.setAmongUsImpostors(Number(e.target.value))}
                    className="w-full accent-rose-500 cursor-pointer"
                  />
                  <div className="mt-1 flex items-center gap-1">
                    {[1, 25, 100, 500, 2000, 4999].map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsImpostors(ic); }}
                        className={`flex-1 rounded py-0.5 text-[10px] font-black ${s.amongUsImpostors === ic ? "bg-rose-500 text-white" : "bg-slate-800 text-slate-300"}`}
                      >
                        {ic}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        sound.uiClick();
                        const opts = [0, 12, 18, 24];
                        const next = opts[(opts.indexOf(s.amongUsKillCd) + 1) % opts.length] ?? 0;
                        s.setAmongUsKillCd(next);
                      }}
                      className={`rounded px-2 py-0.5 text-[10px] font-black ${
                        s.amongUsKillCd === 0 ? "bg-rose-600 text-white" : "bg-slate-800 text-amber-300"
                      }`}
                      title="Cycle Kill Cooldown (0s / 12s / 18s / 24s)"
                    >
                      CD {s.amongUsKillCd}s
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded bg-slate-900/90 p-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-300">
                    👥 Custom Role Counts (Extras stay Classic Crew / Imp)
                  </span>
                  <button
                    type="button"
                    onClick={() => { sound.uiClick(); s.resetAmongUsRoleCounts(); }}
                    className="rounded border border-white/15 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-700"
                  >
                    Reset All (1 each)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {(
                    [
                      ["engineer", "🔧 Engineer", "#22d3ee"],
                      ["scientist", "💓 Scientist", "#34d399"],
                      ["noisemaker", "📢 Noisemaker", "#fde047"],
                      ["tracker", "📍 Tracker", "#a3e635"],
                      ["detective", "🔍 Detective", "#60a5fa"],
                      ["guardian_angel", "🪽 Angel", "#bae6fd"],
                      ["shapeshifter", "🎭 Shapeshifter", "#f43f5e"],
                      ["phantom", "👻 Phantom", "#c084fc"],
                      ["viper", "🧪 Viper", "#84cc16"],
                      ["jester", "🃏 Jester", "#ec4899"],
                    ] as [AmongUsCustomizableRole, string, string][]
                  ).map(([rk, label, col]) => {
                    const cnt = s.amongUsRoleCounts[rk];
                    return (
                      <div key={rk} className="flex items-center justify-between gap-1 rounded border border-white/10 bg-black/40 px-1.5 py-1">
                        <span className="truncate text-[10px] font-bold" style={{ color: col }}>{label}</span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => { sound.uiClick(); s.setAmongUsRoleCount(rk, cnt - 1); }}
                            className="h-4 w-4 rounded bg-slate-800 text-[10px] font-black text-slate-200 hover:bg-slate-700"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={cnt}
                            onChange={(e) => s.setAmongUsRoleCount(rk, Number(e.target.value) || 0)}
                            className="w-8 rounded bg-slate-900 text-center text-[10px] font-black text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => { sound.uiClick(); s.setAmongUsRoleCount(rk, cnt + 1); }}
                            className="h-4 w-4 rounded bg-slate-800 text-[10px] font-black text-slate-200 hover:bg-slate-700"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded bg-slate-900/90 p-2">
                  <div className="mb-1 text-[10px] font-bold text-slate-400">Optional Rules</div>
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsVisualTasks(!s.amongUsVisualTasks); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsVisualTasks ? "bg-emerald-500 text-black" : "bg-slate-800 text-slate-400"}`}
                    >
                      Visual Tasks: {s.amongUsVisualTasks ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsConfirmEjects(!s.amongUsConfirmEjects); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsConfirmEjects ? "bg-cyan-400 text-black" : "bg-slate-800 text-slate-400"}`}
                    >
                      Confirm Ejects: {s.amongUsConfirmEjects ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsEfficiencyMode(!s.amongUsEfficiencyMode); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsEfficiencyMode ? "bg-lime-400 text-black" : "bg-slate-800 text-slate-400"}`}
                      title="Instance bodies & footprints + optimize crowd AI & raycasts for 60 FPS in up to 10,000-player games"
                    >
                      ⚡ Efficiency Mode: {s.amongUsEfficiencyMode ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsHighEfficiencyMode(!s.amongUsHighEfficiencyMode); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsHighEfficiencyMode ? "bg-fuchsia-400 text-black" : "bg-slate-800 text-slate-400"}`}
                      title="Ultra-fast 10,000-player mode: caps visible crowd draw count (650 closest), low-poly Lambert shading, cached colors, top-K nameplates & 6-bucket AI"
                    >
                      🚀 High Efficiency Mode: {s.amongUsHighEfficiencyMode ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsNoReporting(!s.amongUsNoReporting); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsNoReporting ? "bg-amber-400 text-black" : "bg-slate-800 text-slate-400"}`}
                      title="Disable body reports; only Emergency Meetings in Cafeteria/Lobby can be called (max 2)"
                    >
                      🔇 No Reporting: {s.amongUsNoReporting ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsNoTasks(!s.amongUsNoTasks); }}
                      className={`rounded px-1.5 py-1 font-black ${s.amongUsNoTasks ? "bg-rose-500 text-white" : "bg-slate-800 text-slate-400"}`}
                      title="Crewmates cannot win by completing tasks"
                    >
                      🚫 No Tasks: {s.amongUsNoTasks ? "ON" : "OFF"}
                    </button>
                  </div>
                </div>
                <div className="rounded bg-slate-900/90 p-2">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>Player &amp; Bot Speed</span>
                    <span className="text-amber-300 font-black">{s.amongUsSpeed}x</span>
                  </div>
                  <div className="flex gap-1">
                    {([0.75, 1, 1.25, 1.5, 2] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsSpeed(sp); }}
                        className={`flex-1 rounded py-1 text-[11px] font-black ${
                          s.amongUsSpeed === sp ? "bg-amber-400 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded bg-slate-900/90 p-2">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>Kill Cooldown</span>
                    <span className={`font-black ${s.amongUsKillCd === 0 ? "text-rose-400" : "text-amber-300"}`}>
                      {s.amongUsKillCd}s
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {([0, 12, 18, 24] as const).map((cd) => (
                      <button
                        key={cd}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsKillCd(cd); }}
                        className={`flex-1 rounded py-1 text-[11px] font-black ${
                          s.amongUsKillCd === cd
                            ? cd === 0 ? "bg-rose-500 text-white" : "bg-amber-400 text-black"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {cd}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
          {(s.battleMode === "gungame" || s.battleMode === "heist" || s.battleMode === "heist_tutorial") && (
            <div className="mt-2 rounded border border-white/10 bg-secondary/60 px-3 py-1.5 text-[11px] text-muted-foreground">
              {s.battleMode === "gungame"
                ? "🔫 Climb all 11 weapons from Hand Cannon to Omega Katana — only your direct eliminations upgrade your gun!"
                : s.battleMode === "heist_tutorial"
                  ? "🎓 Step-by-step Heist Academy on the Giant Sky-Dreadnought: shoot AA Turrets to drop Vault Shield, dodge Laser Grids, Drill Vault [F], & survive Extraction!"
                  : "🛸 DREADNOUGHT HEIST: Destroy 3/6 Anti-Air Turrets (180 HP, 10s CD) to drop Vault Shield, Drill/Blast the Vault, & Survive 65s Extraction! Tip: Squad = 15 Strike Allies & B-Shop has Reviving Beacons!"}
            </div>
          )}
          {s.battleMode === "team" && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {TEAMS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => selectPlayerTeam(t)}
                  className={`rounded border-2 px-2 py-1.5 text-xs font-black transition-all ${
                    s.playerTeam === t
                      ? "scale-[1.03] border-white text-black shadow-md"
                      : "border-border bg-secondary/80 text-secondary-foreground hover:bg-secondary"
                  }`}
                  style={s.playerTeam === t ? { backgroundColor: TEAM_COLORS[t].hex } : undefined}
                >
                  {TEAM_COLORS[t].name}
                </button>
              ))}
            </div>
          )}
          {s.battleMode !== "team" && s.battleMode !== "amongus" && (
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {(
                [
                  [1, "Solo"],
                  [2, "Duo (+1 Ally)"],
                  [4, s.battleMode === "heist" ? "Squad (+15 Strike Allies)" : s.battleMode === "heist_tutorial" ? "Squad (+5 Allies)" : "Squad (+3 Allies)"],
                ] as const
              ).map(([sz, label]) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => selectSquadSize(sz)}
                  className={`rounded border px-2 py-1.5 text-xs font-bold transition-colors ${
                    s.squadSize === sz
                      ? "border-sky-400 bg-sky-500 text-black"
                      : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {s.battleMode === "amongus" ? (
            <div className="mt-3 rounded-xl border border-white/10 bg-slate-900/70 p-3 text-left text-xs text-slate-300 space-y-1">
              <div className="font-black uppercase text-cyan-300">Controls</div>
              <div><b>WASD</b> Walk · <b>Shift</b> Sprint · <b>F</b> Open Task / Meeting Button / Admin / Cams / Repair</div>
              <div><b>R</b> Report Dead Body · <b>Q / Click</b> Assassinate (Impostor) · <b>V</b> Vent · <b>T</b> Role Ability · <b>B</b> Sabotage / Vitals · <b>M</b> Tactical Map</div>
            </div>
          ) : (
          <>
          <div className="mt-3 rounded-lg border border-amber-400/35 bg-secondary/45 p-3 text-left text-xs">
            <div className="mb-2 flex items-center justify-between font-black uppercase tracking-wider text-amber-300">
              <span>🎛️ Custom Match Mutators</span>
              <span className="text-[10px] font-bold text-muted-foreground">Applies on Drop In</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <div className="mb-1 text-[10px] font-bold text-muted-foreground">Bots ({getEffectiveBotCount(s.mapId, s.battleMode, s.customBotCount)})</div>
                <div className="flex flex-wrap gap-1">
                  {([null, 40, 80, 120, 250, 450, 600] as const).map((cnt) => (
                    <button
                      key={cnt ?? "def"}
                      type="button"
                      onClick={() => { sound.uiClick(); s.setCustomBotCount(cnt); }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        s.customBotCount === cnt ? "border-amber-400 bg-amber-400 text-black" : "border-border bg-card text-card-foreground"
                      }`}
                    >
                      {cnt === null ? "Auto" : cnt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold text-muted-foreground">Storm Speed</div>
                <div className="flex flex-wrap gap-1">
                  {([0.5, 1, 2, 3] as const).map((mul) => (
                    <button
                      key={mul}
                      type="button"
                      onClick={() => { sound.uiClick(); s.setStormSpeedMul(mul); }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        s.stormSpeedMul === mul ? "border-purple-400 bg-purple-500 text-white" : "border-border bg-card text-card-foreground"
                      }`}
                    >
                      {mul}x
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold text-muted-foreground">Starting Credits</div>
                <div className="flex flex-wrap gap-1">
                  {([100, 300, 600, 1500, 3000] as const).map((cr) => (
                    <button
                      key={cr}
                      type="button"
                      onClick={() => { sound.uiClick(); s.setStartingCredits(cr); }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        s.startingCredits === cr ? "border-emerald-400 bg-emerald-500 text-black" : "border-border bg-card text-card-foreground"
                      }`}
                    >
                      {cr}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setInfiniteAmmoMutator(!s.infiniteAmmoMutator); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.infiniteAmmoMutator ? "border-cyan-400 bg-cyan-500 text-black" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.infiniteAmmoMutator ? "✓ ∞ Infinite Mag" : "∞ Infinite Mag"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setZeroReloadMutator(!s.zeroReloadMutator); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.zeroReloadMutator ? "border-amber-400 bg-amber-500 text-black" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.zeroReloadMutator ? "✓ ⚡ Zero Reload" : "⚡ Zero Reload"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setLowGravityMutator(!s.lowGravityMutator); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.lowGravityMutator ? "border-indigo-400 bg-indigo-500 text-white" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.lowGravityMutator ? "✓ 🌙 Low Gravity (0.5g)" : "🌙 Low Gravity"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setInstantGalactus(!s.instantGalactus); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.instantGalactus ? "border-fuchsia-400 bg-fuchsia-500 text-white" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.instantGalactus ? "✓ 🌌 Instant Galactus" : "🌌 Instant Galactus"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setDynamicWeather(!s.dynamicWeather); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.dynamicWeather ? "border-sky-400 bg-sky-500 text-black" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.dynamicWeather ? "✓ 🌦 Dynamic Sky & Meteors" : "🌦 Dynamic Sky"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setVfxQuality(s.vfxQuality === "high" ? "perf" : "high"); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.vfxQuality === "high" ? "border-pink-400 bg-pink-500 text-white" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.vfxQuality === "high" ? "✓ ✨ VFX: Anime High" : "⚡ VFX: Performance"}
              </button>
              <button
                type="button"
                onClick={() => { sound.uiClick(); s.setTouchControls(s.touchControls === "on" ? "auto" : "on"); }}
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  s.touchControls === "on" ? "border-emerald-400 bg-emerald-500 text-black" : "border-border bg-card text-muted-foreground"
                }`}
              >
                {s.touchControls === "on" ? "✓ 📱 Mobile Touch: ON" : "📱 Mobile Touch: Auto"}
              </button>
            </div>
            <div className="mt-2.5 border-t border-border/60 pt-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-pink-300">🌟 Pre-Match Weapon Workshop (Keys 1-3, 6-9)</span>
                <button
                  type="button"
                  onClick={() => {
                    sound.uiClick();
                    (["ar", "swarm", null, null, null, null, null] as (WeaponKind | null)[]).forEach((wk, i) => s.setCustomLoadoutSlot(i, wk));
                  }}
                  className="rounded border border-border px-1.5 py-0.5 text-[9px] font-bold hover:bg-secondary"
                >
                  ↺ Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {([0, 1, 2, 3, 4, 5, 6] as const).map((slotIdx) => {
                  const keyLabel = slotIdx < 3 ? slotIdx + 1 : slotIdx + 3;
                  const val = s.customLoadout[slotIdx] ?? "";
                  const isOm = !!val && OMEGA_WEAPON_KINDS.includes(val as SpecialWeaponKind);
                  return (
                    <label key={slotIdx} className="flex flex-col gap-0.5 text-[9px] font-bold">
                      <span className={isOm ? "text-pink-300" : "text-muted-foreground"}>Slot {keyLabel}</span>
                      <select
                        value={val}
                        onChange={(e) => {
                          sound.uiClick();
                          const next = e.target.value;
                          s.setCustomLoadoutSlot(slotIdx, next ? (next as WeaponKind) : null);
                        }}
                        className={`rounded border bg-card px-1.5 py-1 text-[10px] font-bold ${isOm ? "border-pink-400 text-pink-300" : "border-border text-card-foreground"}`}
                      >
                        <option value="">Empty</option>
                        {KINDS.map((k) => (
                          <option key={k} value={k}>
                            {OMEGA_WEAPON_KINDS.includes(k as SpecialWeaponKind) ? `★ ${WEAPONS[k].name}` : WEAPONS[k].name}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="mt-2 text-xs text-muted-foreground">
            {s.vehicleMode === "off"
              ? `${mapLabel} · Pure infantry vs ${getTotalBots(s.mapId)} bots (incl. ${getBossCount(s.mapId)} Gold Bosses!).`
              : s.vehicleMode === "only"
                ? `${mapLabel} · ONLY VEHICLES: Massive swarm of Cars, Tanks, Jets, Helis, Hydrofoils & Iron Man suits — bots spawn in rides & ZERO on-foot play!`
                : s.vehicleMode === "normal"
                ? naval
                  ? "Archipelago · Normal Mode: Cars & Boats/Ships only (No Iron Man, Jets, Helis, Tanks, Subs or Hydrofoils)."
                  : backrooms
                    ? "The Backrooms · 500 bots · Normal Mode: Cars, Buses & Taxis only (No OP Suits, Jets, Helis, Tanks or Hydrofoils)."
                    : mega
                      ? "5×5 km Mega · All 5 Biomes (Volcano, 0.5g Moon Base, Alpine, Desert Dam & Cyber-Venice) · Normal Mode: Cars, Buses & Taxis!"
                      : "Neon City · Normal Mode: Cars, Buses, Taxis & Maglev Train only (No OP Suits, Jets, Helis, Tanks or Hydrofoils)."
                : naval
                  ? "Archipelago · 4 Iron Man suits, 4 Gold Bosses, destructible vehicles, bot subs, ships & nuking aircraft!"
                  : backrooms
                    ? "The Backrooms · 500 bots, 7-layer maze with stairs & open trapdoors, buses/taxis below, and Jets, Helis, Hydrofoils & Iron Man on Top Layer!"
                    : mega
                      ? "5×5 km Mega (5 Biomes) · Volcanic Caldera (lava!), 0.5g Moon Base, Alpine Glacier, Desert Dam & Cyber-Venice · 5 Biome Bosses, 240 bots & all vehicles!"
                      : "Neon City · 4 Iron Man suits, 4 Gold Bosses, destructible vehicles, tanks, 2 hydrofoils & nuking jets!"}
          </p>

          <ul className="mt-4 space-y-1 text-left text-sm text-muted-foreground">
            <li>WASD move · Shift sprint · C crouch · Space jump · <b>J / mid-air Space: Jetpack ({JETPACK_MAX_FUEL} Fuel, 180 km/h)</b></li>
            <li>Visit green ⛽ <b>Refuelling Stations</b> to top up Fuel · 📦 <b>Supply Drops &amp; Meteors</b> grant RPG, Katana &amp; Swarm Launcher!</li>
            <li>Mouse look · Left click fire · Right click aim (<b>Sniper = 4x/8x/14x Scope + Rangefinder</b>) · R reload</li>
            <li>1-3, 6-9 weapons · 4 shield · 5 medkit · 0 Dynamite (∞, click place, shoot boom!) · F open chest / drop</li>
            <li><b>Z Wall (15) · X Sky-Ramp (20) · K Bunker Pod (35)</b> tactical building (🧱 Mats from chests, kills &amp; rubble) · <b>B</b> Shop (Shield Dome &amp; Twin-Omega Turret)</li>
            {(s.vehicleMode === "all" || s.vehicleMode === "only") && (
              <>
                <li>E enter/exit Iron Man suits (1-9 powers), Hulkbuster Mechs, buses, taxis, tanks, hydrofoils, ships, subs, or cars</li>
                <li>E fly aircraft · Jets/Helis &amp; bots drop nukes · Shoot enemy vehicles to blow them up!</li>
              </>
            )}
            {s.vehicleMode === "normal" && (
              <li>E enter/exit cars, buses, taxis, Maglev train, or ships · Shoot enemy cars to blow them up!</li>
            )}
            <li>
              M teleport menu (
              {s.vehicleMode === "off"
                ? naval
                  ? "bosses, drops, fuel & islands"
                  : backrooms
                    ? "bosses, drops, fuel & maze sectors"
                    : "bosses, drops, fuel, districts & Skyport"
                : s.vehicleMode === "normal"
                  ? naval
                    ? "bosses, drops, fuel, ships & islands"
                    : backrooms
                      ? "bosses, drops, fuel, buses, taxis & maze sectors"
                      : "bosses, drops, fuel, train, buses, taxis & districts"
                  : naval
                    ? "Iron Man, drops, fuel, tanks, hydrofoils, ships, subs & islands"
                    : backrooms
                      ? "Iron Man, drops, fuel, buses, taxis, tanks, hydrofoils & maze sectors"
                      : "Iron Man, drops, fuel, tanks, hydrofoils, districts & Skyport"}
              ) · P / Esc pause · N mute audio
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/45 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-bold">
              <span className="text-amber-300">🏆 {s.career.wins}W / {s.career.matches}M</span>
              <span>⚔️ {s.career.totalKills} Kills</span>
              <span>👑 {s.career.totalBossKills} Bosses</span>
              <span>🌌 {s.career.totalGalactusKills} Galactus</span>
              <span className="text-muted-foreground">Best {s.career.bestKills}K</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-muted-foreground mr-1">Suit:</span>
              {(["classic", "obsidian", "emerald", "gold"] as SuitStyle[]).map((stKey) => {
                const pal = SUIT_STYLES[stKey];
                return (
                  <button
                    key={stKey}
                    type="button"
                    onClick={() => { sound.uiClick(); s.setSuitStyle(stKey); }}
                    className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-black ${
                      s.suitStyle === stKey ? "border-white bg-white/15 text-white" : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <span className="inline-block h-2.5 w-2.5 rounded-full border border-white/50" style={{ backgroundColor: pal.primary }} />
                    {pal.name.split(" ")[1] ?? pal.name}
                  </button>
                );
              })}
            </div>
          </div>
          </>
          )}
          <div className="mt-3 flex items-center justify-center gap-3 rounded border border-border bg-secondary/40 px-4 py-2 text-xs font-bold">
            <span>🔊 Volume {Math.round(s.volume * 100)}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(s.volume * 100)}
              onChange={(e) => {
                sound.unlock();
                s.setVolume(Number(e.target.value) / 100);
              }}
              className="w-40 accent-primary"
            />
          </div>
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              onClick={startMatch}
              className={`rounded px-8 py-3 font-black shadow-lg hover:opacity-90 ${
                s.battleMode === "amongus"
                  ? "bg-gradient-to-r from-rose-500 to-cyan-500 text-white"
                  : "bg-primary text-primary-foreground"
              }`}
            >
              {s.battleMode === "amongus"
                ? s.amongUsMap === "mini_backrooms"
                  ? "🟨 ENTER AMONG US · MINI BACKROOMS"
                  : "🚀 LAUNCH AMONG US · THE SKELD"
                : `DROP IN · ${mapLabel.toUpperCase()}`}
            </button>
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                s.toggleMute();
              }}
              className="rounded border border-border bg-secondary px-4 py-3 text-sm font-bold text-secondary-foreground hover:bg-secondary/80"
            >
              {s.muted ? "🔇 Muted" : "🔊 Sound"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (s.phase === "spectating") {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 font-mono text-foreground">
        <div className="mx-auto flex items-center gap-3 rounded-lg border border-sky-400/70 bg-card/90 px-4 py-2 shadow-xl">
          <span className="animate-pulse text-xs font-black text-sky-300">🎥 SPECTATING TEAMMATE</span>
          <span className="text-sm font-black">{s.spectateLabel || "Surviving Ally"}</span>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs font-bold">Alive {s.alive}</span>
        </div>
        <div className="pointer-events-auto mx-auto mb-4 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-card/90 p-2.5 shadow-2xl">
          <button
            type="button"
            onClick={() => tapKey("ArrowLeft")}
            className="rounded border border-sky-400/60 bg-sky-950/80 px-3 py-1.5 text-xs font-black text-sky-200 active:scale-95"
          >
            ◀ Prev (A)
          </button>
          <button
            type="button"
            onClick={() => tapKey("ArrowRight")}
            className="rounded border border-sky-400/60 bg-sky-950/80 px-3 py-1.5 text-xs font-black text-sky-200 active:scale-95"
          >
            Next (D) ▶
          </button>
          <button
            type="button"
            onClick={() => s.exitSpectate()}
            className="rounded border border-rose-400/70 bg-rose-700 px-4 py-1.5 text-xs font-black text-white active:scale-95"
          >
            Match Summary
          </button>
        </div>
      </div>
    );
  }

  if (s.phase === "dead" || s.phase === "won") {
    const inVictorySlowMo = s.phase === "won" && !skipCinematic && s.endCinematicAt > 0 && nowTick - s.endCinematicAt < 2200;
    if (inVictorySlowMo) {
      return (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-10 font-mono text-white">
          <div className="animate-pulse rounded-xl border-2 border-amber-400 bg-black/75 px-8 py-4 text-center shadow-2xl backdrop-blur-xs">
            <div className="text-xs font-black uppercase tracking-[0.3em] text-amber-300">⚡ FINAL BLOW · VICTORY CINEMATIC</div>
            <div className="mt-1 text-3xl font-black tracking-wider text-white sm:text-5xl">
              {s.battleMode === "team"
                ? `${TEAM_COLORS[s.playerTeam].name.toUpperCase()} VICTORY!`
                : s.battleMode === "gungame"
                  ? "GUN GAME CHAMPION!"
                  : s.battleMode === "heist"
                    ? "SKY-DREADNOUGHT HEIST COMPLETE!"
                    : s.battleMode === "heist_tutorial"
                      ? "HEIST TRAINING COMPLETE!"
                      : "VICTORY ROYALE!"}
            </div>
            <div className="mt-1 text-sm font-bold text-emerald-300">{s.kills} Eliminations · {s.damageDealt.toLocaleString()} Damage</div>
          </div>
          <button
            type="button"
            onClick={() => setSkipCinematic(true)}
            className="pointer-events-auto rounded-lg border border-amber-300/70 bg-black/80 px-5 py-2 text-xs font-black text-amber-200 hover:bg-amber-400 hover:text-black"
          >
            Skip to Match Summary &amp; AI Commentator →
          </button>
        </div>
      );
    }

    const acc = s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0;
    const mapTitle =
      s.mapId === "naval" ? "Archipelago" : s.mapId === "backrooms" ? "The Backrooms" : s.mapId === "mega" ? "5×5 km Mega" : s.mapId === "sky" ? "Orbital Sky Citadel" : "Neon City";
    const durMin = Math.floor(s.matchDurationSec / 60);
    const durSec = s.matchDurationSec % 60;
    const durStr = durMin > 0 ? `${durMin}m ${durSec}s` : `${s.matchDurationSec}s`;
    const weaponEntries = Object.entries(s.weaponDamage) as [WeaponKind, number][];
    weaponEntries.sort((a, b) => b[1] - a[1]);
    const favWeapon = weaponEntries[0]?.[0] ? WEAPONS[weaponEntries[0][0]].name : (s.slots[s.slot] ? WEAPONS[s.slots[s.slot]!.kind].name : "Combat Kit");
    const grade =
      s.phase === "won" && (s.kills >= 15 || s.galactusKilledThisRun || s.bossKills >= 2) ? "S+" :
      s.phase === "won" || s.kills >= 12 ? "S" :
      s.kills >= 6 || acc >= 35 ? "A" :
      s.kills >= 2 ? "B" : "C";

    const lines: string[] = [];
    if (s.phase === "won") {
      lines.push(
        s.battleMode === "tutorial"
          ? `🎙️ "TRAINING GRADUATED in ${durStr}! Cadet mastered movement, jetpacks, building, shopping, vehicles, and eliminated ${s.kills} targets!"`
          : s.battleMode === "juggernaut"
            ? `🎙️ "ALL HAIL THE OMEGA JUGGERNAUT in ${mapTitle}! Holding the Crown against the entire lobby with ${s.kills} eliminations for a ${durStr} win!"`
            : s.battleMode === "gungame"
              ? `🎙️ "PERFECT 11/11 LADDER RUN in ${mapTitle}! Climbed all ${GUN_GAME_LADDER.length} tiers and sealed Gun Game with the OMEGA KATANA in ${durStr}!"`
              : s.battleMode === "heist"
                ? `🎙️ "HEIST OF THE CENTURY in ${mapTitle}! Cracked the AA Shield, survived Patrol Armor, drilled the Vault & outlasted the 65s Meltdown in ${durStr}!"`
                : s.battleMode === "heist_tutorial"
                  ? `🎙️ "HEIST ACADEMY PASSED in ${durStr}! Operative mastered AA Turrets, Laser Grids, Vault Drilling, and Extraction!"`
                  : `🎙️ "UNBELIEVABLE FINISH in ${mapTitle}! What a ${durStr} clinic — ${s.kills} eliminations and last survivor standing!"`,
      );
    } else {
      lines.push(
        `🎙️ "Tough break at rank #${s.alive} after ${durStr} in ${mapTitle}, battling through ${s.kills} eliminations before going down swinging!"`,
      );
    }
    const highlightBits: string[] = [];
    if (s.galactusKilledThisRun) highlightBits.push("vanquishing Colossal Galactus himself");
    if (s.bossKills > 0) highlightBits.push(`taking down ${s.bossKills} Omega-armed Boss${s.bossKills > 1 ? "es" : ""}`);
    if (s.leaderKills > 0) highlightBits.push(`eliminating ${s.leaderKills} Enemy Team Leader${s.leaderKills > 1 ? "s" : ""}`);
    if (s.vehiclesDestroyed > 0) highlightBits.push(`wrecking ${s.vehiclesDestroyed} hostile vehicle${s.vehiclesDestroyed > 1 ? "s" : ""}`);
    if (s.buildsPlaced > 0) highlightBits.push(`snapping up ${s.buildsPlaced} tactical fortification${s.buildsPlaced > 1 ? "s" : ""}`);
    lines.push(
      highlightBits.length > 0
        ? `📊 Analyst Desk: "The turning point was ${highlightBits.slice(0, 3).join(", ")} while leaning heavily on the ${favWeapon} (${s.damageDealt.toLocaleString()} total damage)!"`
        : `📊 Analyst Desk: "The ${favWeapon} did the heavy lifting with ${s.damageDealt.toLocaleString()} damage and a peak velocity of ${s.maxSpeedKmh.toLocaleString()} km/h!"`,
    );
    lines.push(
      acc >= 40
        ? `⭐ Verdict (Grade ${grade}): "Laser precision at ${acc}% accuracy! That aim belongs in the Champion bracket."`
        : s.maxSpeedKmh >= 300
          ? `⭐ Verdict (Grade ${grade}): "Pure supersonic chaos hitting ${s.maxSpeedKmh.toLocaleString()} km/h — nonstop highlight-reel aggression!"`
          : `⭐ Verdict (Grade ${grade}): "${s.dynamiteDetonated > 3 ? `Explosive demolition with ${s.dynamiteDetonated} dynamites blown sky-high!` : "Solid combat fundamentals — queue back in and grab an Omega Drop early!"}"`,
    );

    const speakCommentary = () => {
      try {
        const synth = window.speechSynthesis;
        if (!synth) return;
        if (aiSpeaking) {
          synth.cancel();
          setAiSpeaking(false);
          return;
        }
        synth.cancel();
        const plain = lines.map((l) => l.replace(/^[^"]*"|"/g, "")).join(" ");
        const utt = new SpeechSynthesisUtterance(plain);
        utt.rate = 1.06;
        utt.pitch = 1.02;
        utt.onend = () => setAiSpeaking(false);
        utt.onerror = () => setAiSpeaking(false);
        setAiSpeaking(true);
        synth.speak(utt);
      } catch {
        setAiSpeaking(false);
      }
    };

    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center overflow-y-auto bg-background/80 p-3">
        <div className="my-auto max-h-[94vh] w-[min(580px,95vw)] overflow-y-auto rounded-xl border border-border bg-card p-5 text-center text-card-foreground shadow-2xl sm:p-7">
          <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-0.5 text-[11px] font-black text-amber-300">
            <span>MATCH GRADE {grade}</span>
            <span>·</span>
            <span>⏱ {durStr}</span>
            {s.galactusKilledThisRun && <span className="text-fuchsia-300">· 🌌 GALACTUS SLAYER</span>}
          </div>
          <h2 className="text-2xl font-black sm:text-3xl">
            {s.battleMode === "amongus" && s.amongUsState?.winnerBanner
              ? s.amongUsState.winnerBanner.title
              : s.phase === "won"
                ? s.battleMode === "team"
                  ? `${TEAM_COLORS[s.playerTeam].name.toUpperCase()} VICTORY!`
                  : s.battleMode === "gungame"
                    ? "GUN GAME CHAMPION!"
                    : s.battleMode === "heist"
                      ? "SKY-DREADNOUGHT HEIST COMPLETE!"
                      : s.battleMode === "heist_tutorial"
                        ? "HEIST TRAINING COMPLETE!"
                        : "WINNER WINNER CHICKEN DINNER!"
                : `You placed #${s.alive}`}
          </h2>
          {s.battleMode === "amongus" && s.amongUsState?.winnerBanner && (
            <p className="mt-1 text-sm font-bold text-cyan-300">{s.amongUsState.winnerBanner.subtitle}</p>
          )}
          {s.battleMode === "amongus" && s.amongUsState ? (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded bg-slate-900/80 px-3 py-2">
                <div className="text-[10px] text-slate-400">Your Role</div>
                <div className="font-black" style={{ color: AMONGUS_ROLE_INFO[s.amongUsState.role].color }}>{AMONGUS_ROLE_INFO[s.amongUsState.role].name}</div>
              </div>
              <div className="rounded bg-slate-900/80 px-3 py-2">
                <div className="text-[10px] text-slate-400">Ship Tasks</div>
                <div className="font-black text-emerald-300">{s.amongUsState.globalTasksDone}/{s.amongUsState.globalTasksTotal}</div>
              </div>
              <div className="rounded bg-slate-900/80 px-3 py-2">
                <div className="text-[10px] text-slate-400">Arena</div>
                <div className="font-black text-cyan-300">{s.amongUsMap === "mini_backrooms" ? "Mini Backrooms" : "The Skeld"}</div>
              </div>
            </div>
          ) : (
          <>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
            {mapTitle} ·{" "}
            {s.battleMode === "team" ? `${TEAM_COLORS[s.playerTeam].name} · ` : s.battleMode === "rush" ? "Boss Rush · " : s.battleMode === "juggernaut" ? "Omega Juggernaut · " : s.battleMode === "gungame" ? "Gun Game · " : s.battleMode === "heist" ? "Hardcore Heist · " : s.battleMode === "heist_tutorial" ? "Heist Academy · " : s.battleMode === "tutorial" ? "Training Academy · " : ""}
            {s.vehicleMode === "off" ? "Without Vehicles" : s.vehicleMode === "only" ? "Only Vehicles!" : s.vehicleMode === "normal" ? "Normal" : "All Vehicles (OP)"} ·{" "}
            {DIFFICULTY_TUNING[s.difficulty].label}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-left text-sm sm:grid-cols-4">
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Eliminations</div>
              <div className="text-lg font-black">{s.kills}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Bosses / Leaders</div>
              <div className="text-lg font-black text-amber-400">{s.bossKills} / {s.leaderKills}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Accuracy</div>
              <div className="text-lg font-black">{acc}%</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Damage Dealt</div>
              <div className="text-lg font-black">{s.damageDealt.toLocaleString()}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">MVP Weapon</div>
              <div className="truncate text-xs font-black text-pink-300">{favWeapon}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Builds Placed</div>
              <div className="text-lg font-black text-sky-300">{s.buildsPlaced}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Vehicles Wrecked</div>
              <div className="text-lg font-black">{s.vehiclesDestroyed}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Peak Speed</div>
              <div className="text-lg font-black">{s.maxSpeedKmh.toLocaleString()} km/h</div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-cyan-400/45 bg-cyan-950/35 p-3 text-left">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">🎙️ AI Match Commentator</span>
              <button
                type="button"
                onClick={speakCommentary}
                className={`rounded border px-2.5 py-0.5 text-[10px] font-black transition-colors ${
                  aiSpeaking ? "border-rose-400 bg-rose-500 text-white" : "border-cyan-400/70 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500 hover:text-black"
                }`}
              >
                {aiSpeaking ? "⏹ Stop Voice" : "🔊 Play Voice Recap"}
              </button>
            </div>
            <div className="space-y-1.5 text-xs leading-relaxed text-slate-200">
              {lines.map((ln, idx) => (
                <p key={idx}>{ln}</p>
              ))}
            </div>
          </div>
          </>
          )}

          {s.topKillers.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-400/40 bg-secondary/50 p-3 text-left text-xs">
              <div className="mb-1.5 font-black uppercase tracking-wider text-amber-300">🏆 Top Eliminators Podium</div>
              <div className="space-y-1">
                {s.topKillers.map((tk, idx) => (
                  <div
                    key={tk.id}
                    className={`flex items-center justify-between rounded px-2 py-0.5 font-bold ${
                      tk.isPlayer ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/60" : "bg-black/25 text-card-foreground"
                    }`}
                  >
                    <span className="truncate">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`} {tk.name}
                    </span>
                    <span className="ml-2 shrink-0 font-black">{tk.kills} K</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <button
            onClick={() => {
              try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
              setAiSpeaking(false);
              returnToMenu();
            }}
            className="mt-5 rounded bg-primary px-8 py-3 font-bold text-primary-foreground hover:opacity-90"
          >
            MAIN MENU
          </button>
        </div>
      </div>
    );
  }

  const zoomLabels = ["4x", "8x", "14x"] as const;
  return (
    <div className="pointer-events-none fixed inset-0 z-10 font-mono text-foreground">
      {tp && (
        <TeleportMenu
          onClose={() => {
            runtime.tpOpen = false;
            setTp(false);
          }}
        />
      )}
      {shopOpen && (
        <div className="pointer-events-auto fixed inset-0 z-25 flex items-center justify-center bg-background/70 p-2">
          <div className="max-h-[90vh] w-[min(780px,95vw)] overflow-y-auto rounded-lg border-2 border-amber-400/70 bg-card p-4 text-card-foreground shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black tracking-wider text-amber-300 sm:text-2xl">⚔️ TACTICAL UPGRADE SHOP</h2>
                <p className="text-xs text-muted-foreground">Earn War Credits from kills, bosses, vehicles &amp; Zone captures · Keys 1-9, 0, -, = or click</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded bg-amber-500 px-3 py-1 text-sm font-black text-black">💰 {s.credits} Cr</span>
                <button
                  type="button"
                  onClick={() => { runtime.shopOpen = false; setShopOpen(false); }}
                  className="rounded border border-border px-2.5 py-1 text-xs"
                >
                  Close (B)
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SHOP_CATALOG.map((item, idx) => {
                const canAfford = s.credits >= item.cost;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => purchasePerk(item.id)}
                    className={`flex items-center justify-between rounded border-2 px-3.5 py-2.5 text-left transition-colors ${
                      canAfford
                        ? "border-amber-400/60 bg-secondary/80 hover:bg-amber-500 hover:text-black"
                        : "border-border bg-muted/50 opacity-45 cursor-not-allowed"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-black">
                        [{idx === 9 ? "0" : idx + 1}] {item.icon} {item.name}
                      </div>
                      <div className="text-[11px] opacity-80">{item.desc}</div>
                    </div>
                    <span className={`rounded px-2.5 py-1 text-xs font-black ${canAfford ? "bg-amber-400 text-black" : "bg-black/40 text-muted-foreground"}`}>
                      {item.cost} Cr
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {cmdOpen && (
        <div className="pointer-events-auto fixed inset-0 z-25 flex items-center justify-center bg-background/60">
          <div className="w-[min(460px,92vw)] rounded-lg border-2 border-sky-400/75 bg-card p-6 text-center text-card-foreground shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-black tracking-wider text-sky-300">🧭 TRIBE COMMAND WHEEL</h2>
              <button
                type="button"
                onClick={() => { runtime.cmdOpen = false; setCmdOpen(false); }}
                className="rounded border border-border px-2.5 py-1 text-xs"
              >
                Close (T)
              </button>
            </div>
            <p className="mb-4 text-xs text-muted-foreground">Direct your Tribe &amp; Squadmates · Press Keys 1-4 or click</p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: "follow", k: 1, icon: "🛡️", title: "Follow & Escort", desc: "Stick near you & guard against threats" },
                  { id: "hold", k: 2, icon: "🛑", title: "Hold Position", desc: "Pin formation & defend your current spot" },
                  { id: "rush", k: 3, icon: "⚔️", title: "Rush & Capture", desc: "Storm Capture Zones & push enemies" },
                  { id: "vehicles", k: 4, icon: "🚘", title: "Hunt Vehicles", desc: "Prioritize Iron Man, Tanks, Jets & Boats" },
                ] as const
              ).map((cmd) => {
                const active = s.tribeOrder === cmd.id;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => chooseOrder(cmd.id)}
                    className={`rounded border-2 px-3 py-3 text-left transition-all ${
                      active
                        ? "border-white bg-sky-500 text-black shadow-lg"
                        : "border-sky-400/50 bg-secondary/80 hover:bg-sky-500/30"
                    }`}
                  >
                    <div className="text-sm font-black">[{cmd.k}] {cmd.icon} {cmd.title}</div>
                    <div className="mt-0.5 text-[10px] opacity-80">{cmd.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {s.paused && !tp && !shopOpen && !cmdOpen && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-background/75 backdrop-blur-sm">
          <div className="w-[min(420px,92vw)] rounded-lg border border-border bg-card p-7 text-center text-card-foreground shadow-2xl">
            <h2 className="text-3xl font-black tracking-widest">PAUSED</h2>
            {s.battleMode === "amongus" && s.amongUsState ? (
              <div className="mt-3 space-y-2 rounded-lg border border-cyan-500/30 bg-slate-900/70 p-3 text-xs">
                <div className="font-black uppercase tracking-wider text-cyan-300">
                  {s.amongUsMap === "mini_backrooms" ? "🟨 Mini Backrooms" : "🚀 The Skeld"} · {AMONGUS_ROLE_INFO[s.amongUsState.role].name}
                </div>
                <div className="flex justify-center gap-4 font-bold text-slate-200">
                  <span>Alive: {s.alive}</span>
                  <span>Tasks: {s.amongUsState.globalTasksDone}/{s.amongUsState.globalTasksTotal}</span>
                  <span>Crew {s.amongUsState.crewAliveCount} · Imp {s.amongUsState.impostorAliveCount}</span>
                </div>
                <div className="pt-1 border-t border-white/10">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>Player &amp; Bot Speed</span>
                    <span className="font-black text-amber-300">{s.amongUsSpeed}x</span>
                  </div>
                  <div className="flex gap-1">
                    {([0.75, 1, 1.25, 1.5, 2] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsSpeed(sp); }}
                        className={`flex-1 rounded py-1 text-[11px] font-black ${
                          s.amongUsSpeed === sp ? "bg-amber-400 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="pt-1 border-t border-white/10">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>Kill Cooldown</span>
                    <span className={`font-black ${s.amongUsKillCd === 0 ? "text-rose-400" : "text-amber-300"}`}>
                      {s.amongUsKillCd}s
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {([0, 12, 18, 24] as const).map((cd) => (
                      <button
                        key={cd}
                        type="button"
                        onClick={() => { sound.uiClick(); s.setAmongUsKillCd(cd); }}
                        className={`flex-1 rounded py-1 text-[11px] font-black ${
                          s.amongUsKillCd === cd
                            ? cd === 0 ? "bg-rose-500 text-white" : "bg-amber-400 text-black"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {cd}s
                      </button>
                    ))}
                  </div>
                </div>
                <div className="pt-1 border-t border-white/10 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => { sound.uiClick(); s.setAmongUsEfficiencyMode(!s.amongUsEfficiencyMode); }}
                    className={`w-full rounded py-1.5 text-[11px] font-black ${
                      s.amongUsEfficiencyMode ? "bg-lime-400 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    ⚡ Efficiency Mode: {s.amongUsEfficiencyMode ? "ON (Instanced Crowd & Bodies)" : "OFF (Full Detail)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { sound.uiClick(); s.setAmongUsHighEfficiencyMode(!s.amongUsHighEfficiencyMode); }}
                    className={`w-full rounded py-1.5 text-[11px] font-black ${
                      s.amongUsHighEfficiencyMode ? "bg-fuchsia-400 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    🚀 High Efficiency Mode: {s.amongUsHighEfficiencyMode ? "ON (10,000-Player Ultra Boost)" : "OFF"}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsNoReporting(!s.amongUsNoReporting); }}
                      className={`rounded py-1.5 text-[10px] font-black ${
                        s.amongUsNoReporting ? "bg-amber-400 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      🔇 No Reporting: {s.amongUsNoReporting ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { sound.uiClick(); s.setAmongUsNoTasks(!s.amongUsNoTasks); }}
                      className={`rounded py-1.5 text-[10px] font-black ${
                        s.amongUsNoTasks ? "bg-rose-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      🚫 No Tasks: {s.amongUsNoTasks ? "ON" : "OFF"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
                  {s.mapId === "naval" ? "Archipelago" : s.mapId === "backrooms" ? "The Backrooms" : s.mapId === "mega" ? "5×5 km Mega" : s.mapId === "sky" ? "Sky Citadel" : "Neon City"} ·{" "}
                  {s.vehicleMode === "off" ? "Without Vehicles" : s.vehicleMode === "only" ? "Only Vehicles!" : s.vehicleMode === "normal" ? "Normal" : "All Vehicles"} ·{" "}
                  {DIFFICULTY_TUNING[s.difficulty].label} · {s.battleMode === "team" ? TEAM_COLORS[s.playerTeam].name : s.squadSize === 1 ? "Solo" : s.squadSize === 2 ? "Duo" : "Squad"}
                </p>
                <div className="mt-4 flex justify-center gap-4 text-sm font-bold">
                  <span>Alive: {s.alive}</span>
                  <span>Kills: {s.kills}</span>
                  <span>Bosses: {s.bossKills}/{getBossCount(s.mapId)}</span>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/45 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="text-amber-300">🏆 {s.career.wins}W / {s.career.matches}M</span>
                    <span>⚔️ {s.career.totalKills} Kills</span>
                    <span>👑 {s.career.totalBossKills} Bosses</span>
                    <span>🌌 {s.career.totalGalactusKills} Galactus</span>
                    <span className="text-muted-foreground">Best {s.career.bestKills}K</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold text-muted-foreground mr-1">Suit:</span>
                    {(["classic", "obsidian", "emerald", "gold"] as SuitStyle[]).map((stKey) => {
                      const pal = SUIT_STYLES[stKey];
                      return (
                        <button
                          key={stKey}
                          type="button"
                          onClick={() => { sound.uiClick(); s.setSuitStyle(stKey); }}
                          className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-black ${
                            s.suitStyle === stKey ? "border-white bg-white/15 text-white" : "border-border bg-card text-muted-foreground"
                          }`}
                        >
                          <span className="inline-block h-2.5 w-2.5 rounded-full border border-white/50" style={{ backgroundColor: pal.primary }} />
                          {pal.name.split(" ")[1] ?? pal.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          <div className="mt-3 flex items-center justify-center gap-3 rounded border border-border bg-secondary/40 px-4 py-2 text-xs font-bold">
              <span>🔊 {Math.round(s.volume * 100)}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(s.volume * 100)}
                onChange={(e) => {
                  sound.unlock();
                  s.setVolume(Number(e.target.value) / 100);
                }}
                className="w-36 accent-primary"
              />
              <button
                type="button"
                onClick={() => s.toggleMute()}
                className="rounded border border-border bg-secondary px-2 py-1 text-[11px]"
              >
                {s.muted ? "Muted" : "Mute"}
              </button>
            </div>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  sound.uiClick();
                  s.setPaused(false);
                  if (!isTouchDevice()) {
                    void Promise.resolve(document.getElementById("game-wrap")?.requestPointerLock?.()).catch(() => {});
                  }
                }}
                className="rounded bg-primary px-6 py-2.5 font-bold text-primary-foreground hover:opacity-90"
              >
                RESUME MATCH (P / Esc)
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.uiClick();
                  setTouchHud((v) => !v);
                }}
                className={`rounded border px-6 py-2 text-sm font-bold ${
                  touchHud ? "border-cyan-400 bg-cyan-950/60 text-cyan-200" : "border-border bg-secondary text-secondary-foreground"
                }`}
              >
                📱 TOUCH CONTROLS: {touchHud ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.uiClick();
                  s.setPaused(false);
                  runtime.tpOpen = true;
                  setTp(true);
                }}
                className="rounded border border-border bg-secondary px-6 py-2 text-sm font-bold text-secondary-foreground hover:bg-secondary/80"
              >
                OPEN TELEPORT MENU (M)
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className="rounded border border-destructive/60 bg-destructive/20 px-6 py-2 text-sm font-bold text-destructive-foreground hover:bg-destructive/40"
              >
                RETURN TO MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
      {s.sniperScoped ? (
        <div
          className="pointer-events-none fixed inset-0 flex items-center justify-center"
          style={{
            background: "radial-gradient(circle at center, transparent 28%, rgba(2, 6, 14, 0.96) 44%)",
          }}
        >
          <div className="relative h-[66vmin] w-[66vmin] rounded-full border-2 border-cyan-300/70 shadow-[0_0_40px_rgba(34,211,238,0.25)]">
            <div className="absolute left-0 right-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-cyan-200/70" />
            <div className="absolute bottom-0 top-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-cyan-200/70" />
            {[-24, -12, 12, 24].map((pct) => (
              <div
                key={`v-${pct}`}
                className="absolute left-1/2 h-[1.5px] w-4 -translate-x-1/2 bg-cyan-300/80"
                style={{ top: `${50 + pct}%` }}
              />
            ))}
            {[-24, -12, 12, 24].map((pct) => (
              <div
                key={`h-${pct}`}
                className="absolute top-1/2 h-4 w-[1.5px] -translate-y-1/2 bg-cyan-300/80"
                style={{ left: `${50 + pct}%` }}
              />
            ))}
            <div className={`absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${hit ? "bg-red-500" : "bg-cyan-300"}`} />
            <div className="pointer-events-auto absolute left-1/2 top-5 flex -translate-x-1/2 items-center gap-1.5 rounded bg-black/75 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
              <button
                type="button"
                onClick={() => { wheelZoom.delta = 1; }}
                className="rounded border border-cyan-400/50 px-1.5 text-xs hover:bg-cyan-500/30"
              >
                -
              </button>
              <span>OPTIC {zoomLabels[s.sniperZoomIdx]}</span>
              <button
                type="button"
                onClick={() => { wheelZoom.delta = -1; }}
                className="rounded border border-cyan-400/50 px-1.5 text-xs hover:bg-cyan-500/30"
              >
                +
              </button>
            </div>
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              RANGE: {s.sniperRange !== null ? `${s.sniperRange}m` : ">450m"}
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className={`h-6 w-6 rounded-full border-2 ${hit ? "border-destructive" : "border-foreground/80"}`} />
        </div>
      )}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-4 sm:top-4 sm:gap-2">
        {s.battleMode !== "amongus" && <Minimap />}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => useGameStore.getState().toggleMute()}
            className="rounded bg-card/85 px-2 py-1 text-xs active:scale-95"
          >
            {s.muted ? "🔇" : "🔊"}
          </button>
          <button
            type="button"
            onClick={() => setTouchHud((v) => !v)}
            className={`rounded border px-2 py-1 text-xs font-bold active:scale-95 ${
              touchHud ? "border-cyan-400 bg-cyan-950/85 text-cyan-200" : "border-border bg-card/85 text-muted-foreground"
            }`}
            title="Toggle On-Screen Touch Controls"
          >
            📱
          </button>
          {s.battleMode !== "amongus" && (
            <>
              <button
                type="button"
                onClick={toggleTpMenu}
                className="rounded border border-sky-400/60 bg-sky-950/85 px-2 py-1 text-xs font-black text-sky-200 active:scale-95"
              >
                📍 TP
              </button>
              <button
                type="button"
                onClick={toggleShopMenu}
                className="rounded border border-amber-400/60 bg-amber-950/85 px-2 py-1 text-xs font-black text-amber-300 active:scale-95"
              >
                💰 {s.credits}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => useGameStore.getState().togglePaused()}
            className="rounded border border-border bg-card/85 px-2 py-1 text-xs font-bold active:scale-95"
          >
            ⏸
          </button>
          <div className="rounded bg-card/80 px-2 py-1 text-xs sm:px-3 sm:text-sm">
            Alive {s.alive}{s.battleMode !== "amongus" ? ` · ${s.kills}K` : ""}
          </div>
        </div>
        {s.battleMode === "team" && (
          <div className="space-y-1 rounded border border-border bg-card/85 p-1.5 text-[11px] font-bold">
            <div className="grid grid-cols-4 gap-1">
              {TEAMS.map((t) => {
                const count = s.teamCounts[t] + (s.playerTeam === t && s.phase !== "dead" ? 1 : 0);
                const mine = s.playerTeam === t;
                return (
                  <div
                    key={t}
                    className={`rounded px-1.5 py-0.5 ${mine ? "ring-1 ring-white bg-white/10" : ""}`}
                    style={{ color: TEAM_COLORS[t].light }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: TEAM_COLORS[t].hex }} />
                      <span>{count}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {s.captureZones.length > 0 && (
              <div className="grid grid-cols-4 gap-1 pt-0.5">
                {s.captureZones.map((cz) => {
                  const col = cz.owner ? TEAM_COLORS[cz.owner].hex : cz.capturingTeam ? TEAM_COLORS[cz.capturingTeam].light : "#64748b";
                  return (
                    <div
                      key={cz.id}
                      className="rounded border px-1 py-0.5 text-center text-[9px]"
                      style={{ borderColor: col, color: col }}
                    >
                      ⚑ {cz.name[0]} {cz.progress > 0 && cz.progress < 100 ? `${cz.progress}%` : ""}
                    </div>
                  );
                })}
              </div>
            )}
            {s.teamZonesOwned > 0 && (
              <div className="rounded bg-emerald-950/85 px-1.5 py-0.5 text-center text-[9px] font-black text-emerald-300">
                ⚡ {s.teamZonesOwned}/4 ZONES · {s.teamZonesOwned >= 2 ? "+20% DMG + Cr · " : ""}REGEN{s.teamZonesOwned >= 3 ? " + MYTHIC DROPS" : ""}
              </div>
            )}
          </div>
        )}
        {s.battleMode !== "amongus" && s.stormLabel && (
          <div
            className={`rounded border px-3 py-1 text-xs font-bold ${
              s.stormLabel.includes("closing")
                ? "animate-pulse border-red-400 bg-red-950/85 text-red-200"
                : "border-purple-400/60 bg-card/85 text-purple-200"
            }`}
          >
            ⚡ {s.stormLabel}
          </div>
        )}
        {s.stormEvent && (
          <div
            className="animate-pulse rounded border-2 bg-black/85 px-2.5 py-1 text-[11px] font-black shadow-lg"
            style={{ borderColor: s.stormEvent.color, color: s.stormEvent.color }}
          >
            <div>{s.stormEvent.title}</div>
            <div className="text-[9px] font-bold text-slate-200">{s.stormEvent.desc}</div>
          </div>
        )}
        {s.supplyDropsActive > 0 && (
          <div className="rounded border border-sky-400/70 bg-sky-950/80 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
            📦 {s.supplyDropsActive} Supply Drop{s.supplyDropsActive > 1 ? "s" : ""} Active
          </div>
        )}
        {s.battleMode === "rush" && s.rushWave > 0 && (
          <div className="rounded border-2 border-rose-400/80 bg-rose-950/90 px-2.5 py-1 text-[11px] font-black text-rose-200">
            💀 {s.rushBanner} · {Math.max(0, s.alive - 1)} Left
          </div>
        )}
        {s.biomeLabel && (
          <div className="rounded border border-amber-400/50 bg-card/85 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
            {s.biomeLabel}
          </div>
        )}
      </div>
      <div className="absolute left-2 top-2 max-w-[56vw] space-y-1 text-xs sm:left-4 sm:top-4 sm:max-w-none sm:text-sm">
        {s.feed.map((f) => (
          <div key={f.id} className="truncate rounded bg-card/70 px-2 py-0.5">{f.text}</div>
        ))}
        {s.battleMode === "team" && (
          <div
            className="mt-1.5 w-48 rounded border bg-card/85 px-2 py-1 text-[11px] font-bold sm:mt-2 sm:w-56 sm:text-xs"
            style={{ borderColor: TEAM_COLORS[s.playerTeam].hex, color: TEAM_COLORS[s.playerTeam].light }}
          >
            <div>🛡️ {TEAM_COLORS[s.playerTeam].name} Tribe · {s.teamCounts[s.playerTeam]} Bots{s.allyStatus.length > 0 ? ` + ${s.allyStatus.filter((a) => a.alive).length} Squad` : ""}</div>
            <div className="pointer-events-auto mt-0.5 flex flex-wrap gap-1.5 text-[10px]">
              <button type="button" onClick={toggleCmdMenu} className="rounded bg-sky-900/70 px-1.5 py-0.5 text-sky-200 underline-offset-2 active:scale-95">
                🧭 {s.tribeOrder.toUpperCase()} (T)
              </button>
              <button type="button" onClick={toggleShopMenu} className="rounded bg-amber-900/70 px-1.5 py-0.5 text-amber-200 active:scale-95">
                💰 Shop (B)
              </button>
            </div>
          </div>
        )}
        {s.battleMode !== "team" && s.battleMode !== "amongus" && (
          <div className="pointer-events-auto mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold">
            <button type="button" onClick={toggleCmdMenu} className="rounded border border-border bg-card/80 px-2 py-0.5 text-sky-300 active:scale-95">
              🧭 Orders: {s.tribeOrder.toUpperCase()}
            </button>
            <button type="button" onClick={toggleShopMenu} className="rounded border border-border bg-card/80 px-2 py-0.5 text-amber-300 active:scale-95">
              💰 Shop
            </button>
          </div>
        )}
        {s.allyStatus.length > 0 && (
          <div className="pointer-events-auto mt-1.5 hidden w-52 space-y-1 rounded border border-sky-400/40 bg-card/80 p-2 text-xs sm:mt-2 sm:block">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-sky-300">
              <span>Squadmates</span>
              <span>{s.allyStatus.filter((a) => a.alive).length}/{s.allyStatus.length}</span>
            </div>
            <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
              {s.allyStatus.map((a) => (
                <div key={a.id} className="space-y-0.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className={a.alive ? "text-sky-200" : "text-muted-foreground line-through"}>
                      {a.name} {a.alive && a.revivesLeft > 0 ? "✚" : ""}
                    </span>
                    <span className="text-[10px]">{a.alive ? `${Math.round(a.health)} HP` : "DOWN"}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded bg-black/50">
                    <div
                      className={`h-full transition-all ${a.alive ? "bg-sky-400" : "bg-red-700"}`}
                      style={{ width: `${a.alive ? Math.max(0, Math.min(100, (a.health / a.maxHealth) * 100)) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {s.topKillers.length > 0 && (
          <div className="mt-1.5 hidden w-52 rounded border border-amber-400/40 bg-card/80 p-2 text-[10px] sm:block">
            <div className="mb-1 font-black uppercase tracking-wider text-amber-300">🏆 Top Eliminators</div>
            {s.topKillers.map((tk, idx) => (
              <div key={tk.id} className={`flex items-center justify-between py-0.5 font-bold ${tk.isPlayer ? "text-amber-300" : "text-foreground/85"}`}>
                <span className="truncate">{idx + 1}. {tk.name}</span>
                <span className="ml-2 shrink-0">{tk.kills}K</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {isAnyTutorial && (
        <div className={`pointer-events-none fixed left-1/2 top-2 z-30 w-[min(92vw,600px)] -translate-x-1/2 rounded-xl border-2 bg-slate-950/92 px-4 py-2.5 text-left shadow-2xl backdrop-blur-xs sm:top-3 ${s.battleMode === "heist_tutorial" ? "border-fuchsia-400/85" : "border-emerald-400/80"}`}>
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-2 text-[11px] font-black uppercase tracking-wider ${s.battleMode === "heist_tutorial" ? "text-fuchsia-300" : "text-emerald-300"}`}>
              <span>{s.battleMode === "heist_tutorial" ? "🛸 HEIST ACADEMY" : "🎓 TUTORIAL"} · STEP {Math.min(s.tutorialStep + 1, tutList.length)}/{tutList.length}</span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] ${s.battleMode === "heist_tutorial" ? "bg-fuchsia-500/20 text-fuchsia-200" : "bg-emerald-500/20 text-emerald-200"}`}>{curTutStep.title}</span>
            </div>
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => s.skipTutorialStep()}
                className="rounded border border-emerald-400/60 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-black text-emerald-200 hover:bg-emerald-400 hover:text-black"
              >
                Skip →
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className="rounded border border-border bg-secondary/80 px-2 py-0.5 text-[10px] font-bold text-foreground hover:bg-destructive hover:text-destructive-foreground"
              >
                Exit
              </button>
            </div>
          </div>
          <div className="mt-1.5 min-h-[2.4rem] text-xs font-bold leading-snug text-white sm:text-sm">
            <span>{curTutStep.text.slice(0, tutChars)}</span>
            {tutChars < curTutStep.text.length && <span className="ml-0.5 animate-pulse text-emerald-400">▍</span>}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex flex-1 gap-1">
              {tutList.map((stItem, idx) => (
                <div
                  key={stItem.key}
                  className={`h-1.5 flex-1 rounded-full transition-all ${
                    idx < s.tutorialStep || (idx === s.tutorialStep && s.tutorialStepJustCleared)
                      ? "bg-emerald-400"
                      : idx === s.tutorialStep
                        ? "animate-pulse bg-amber-400"
                        : "bg-slate-700"
                  }`}
                />
              ))}
            </div>
            <span
              className={`shrink-0 text-[10px] font-black ${
                s.tutorialStepJustCleared ? "animate-bounce text-emerald-300" : "text-amber-300"
              }`}
            >
              {s.tutorialStepJustCleared ? "✅ NICE! NEXT…" : "⏳ Try it now"}
            </span>
          </div>
        </div>
      )}
      {s.battleMode === "juggernaut" && s.crownState && (
        <div className="pointer-events-none fixed left-1/2 top-2 z-20 w-[min(84vw,380px)] -translate-x-1/2 rounded-xl border-2 border-yellow-400/85 bg-slate-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xs sm:top-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-black">
            <span className={s.crownState.holderKind === "player" ? "animate-pulse text-yellow-300" : s.crownState.holderKind === "bot" ? "text-rose-300" : "text-amber-300"}>
              {s.crownState.holderKind === "player"
                ? "👑 YOU ARE THE OMEGA JUGGERNAUT!"
                : s.crownState.holderKind === "bot"
                  ? `👑 JUGGERNAUT: ${s.crownState.holderName}`
                  : "👑 OMEGA CROWN DROPPED — GRAB IT!"}
            </span>
            {s.crownState.holderKind !== "player" && (
              <span className="shrink-0 rounded bg-yellow-400/20 px-1.5 py-0.5 text-[10px] text-yellow-200">
                {Math.round(Math.hypot(s.crownState.x - runtime.player.x, s.crownState.z - runtime.player.z))}m
              </span>
            )}
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2 text-[10px] font-bold">
            <div>
              <div className="flex justify-between text-yellow-300">
                <span>YOU</span>
                <span>{s.crownState.playerScore}/{s.crownState.targetScore}</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-black/60">
                <div className="h-full bg-yellow-400 transition-all" style={{ width: `${Math.min(100, (s.crownState.playerScore / s.crownState.targetScore) * 100)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-rose-300">
                <span>RIVAL</span>
                <span>{s.crownState.botTopScore}/{s.crownState.targetScore}</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-black/60">
                <div className="h-full bg-rose-500 transition-all" style={{ width: `${Math.min(100, (s.crownState.botTopScore / s.crownState.targetScore) * 100)}%` }} />
              </div>
            </div>
          </div>
        </div>
      )}
      {s.battleMode === "gungame" && (
        <div className="pointer-events-none fixed left-1/2 top-2 z-20 w-[min(86vw,390px)] -translate-x-1/2 rounded-xl border-2 border-cyan-400/85 bg-slate-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xs sm:top-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-black">
            <span className="text-cyan-300">
              🔫 TIER {s.gunGameTier + 1} / {GUN_GAME_LADDER.length} · {WEAPONS[GUN_GAME_LADDER[s.gunGameTier]!]!.name.toUpperCase()}
            </span>
            <span className="shrink-0 rounded bg-cyan-400/20 px-1.5 py-0.5 text-[10px] text-cyan-200">
              {s.gunGameTier >= GUN_GAME_LADDER.length - 1
                ? "🏆 FINAL BLOW!"
                : `Next: ${WEAPONS[GUN_GAME_LADDER[s.gunGameTier + 1]!]!.name}`}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-11 gap-1">
            {GUN_GAME_LADDER.map((wk, idx) => (
              <div
                key={wk}
                className={`h-2 rounded-xs transition-all ${
                  idx < s.gunGameTier
                    ? "bg-emerald-400"
                    : idx === s.gunGameTier
                      ? "animate-pulse bg-cyan-300 shadow-[0_0_8px_#22d3ee]"
                      : "bg-slate-800"
                }`}
              />
            ))}
          </div>
        </div>
      )}
      {(s.battleMode === "heist" || s.battleMode === "heist_tutorial") && (
        <div className={`pointer-events-none fixed left-1/2 z-20 w-[min(88vw,430px)] -translate-x-1/2 rounded-xl border-2 bg-slate-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xs ${s.battleMode === "heist_tutorial" ? "top-[7.5rem] sm:top-[8.4rem]" : "top-2 sm:top-3"} ${s.heistStage === "extract" ? "border-emerald-400" : s.heistVaultShielded ? "border-sky-400/85" : "border-pink-500/85"}`}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-black">
            <span className={s.heistTurretsAlive > 0 ? "text-rose-300" : "text-emerald-300"}>
              🔴 AA Turrets Left: {s.heistTurretsAlive} {s.heistVaultShielded ? `· Shield Unlocks at ${s.heistTurretsDestroyed}/${s.heistTurretsNeeded} Killed` : "· Shield Broken"}
            </span>
            {s.heistRadarActive && (
              <span className="animate-pulse rounded bg-rose-500/30 px-1.5 py-0.5 text-rose-200">📡 RADAR LOCK</span>
            )}
          </div>
          {s.heistStage === "breach" ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] font-black">
                <span className={s.heistVaultShielded ? "text-sky-300" : "text-pink-300"}>
                  {s.heistVaultShielded ? "🛡 VAULT SHIELDED — DESTROY AA TURRETS!" : "🛸 BREACH OMEGA VAULT"}
                </span>
                <span className="shrink-0 rounded bg-pink-500/20 px-1.5 py-0.5 text-[10px] text-pink-200">
                  {Math.round(Math.hypot(
                    runtime.skyCarrier.x + Math.sin(runtime.skyCarrier.yaw) * 30 * (runtime.skyCarrier.scale || 1) - runtime.player.x,
                    runtime.skyCarrier.z + Math.cos(runtime.skyCarrier.yaw) * 30 * (runtime.skyCarrier.scale || 1) - runtime.player.z,
                  ))}m
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span>{s.heistVaultShielded ? `Destroy ${Math.max(1, s.heistTurretsNeeded - s.heistTurretsDestroyed)} more AA Turret(s)` : s.heistDrillPct > 0 ? `🚨 DRILLING VAULT: ${s.heistDrillPct}%` : "Shoot Core or Press [F] to Drill (6s)"}</span>
                <span className="text-pink-300">{s.heistVaultHp} / {s.heistVaultMaxHp} HP</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded bg-black/70">
                <div
                  className={`h-full transition-all ${s.heistVaultShielded ? "bg-gradient-to-r from-sky-500 to-indigo-400" : "bg-gradient-to-r from-pink-500 to-fuchsia-400"}`}
                  style={{ width: `${Math.max(0, Math.min(100, s.heistDrillPct > 0 && !s.heistVaultShielded ? s.heistDrillPct : (s.heistVaultHp / Math.max(1, s.heistVaultMaxHp)) * 100))}%` }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] font-black">
                <span className="animate-pulse text-emerald-300">🚨 MELTDOWN · HOLD THE {s.battleMode === "heist_tutorial" ? "120m" : "95m"} DECK!</span>
                <span className="shrink-0 rounded bg-emerald-400/25 px-2 py-0.5 text-xs font-black text-emerald-200">
                  {s.heistExtractLeft}s
                </span>
              </div>
              <div className="mt-1 text-[10px] font-bold text-amber-200">
                {s.heistExtractLeft <= 20 && s.battleMode === "heist"
                  ? "☢️ SELF-DESTRUCT METEORS + BOSS RAIDERS — SURVIVE!"
                  : s.heistExtractLeft <= 42 && s.battleMode === "heist"
                    ? "🦾 IRON MAN SKY-WING + GALACTUS ATTACKING!"
                    : "Galactus, Hulkbusters & Raiders Attacking — Stay Inside Zone!"}
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded bg-black/70">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (s.heistExtractLeft / Math.max(1, s.heistExtractTotal)) * 100))}%` }}
                />
              </div>
            </>
          )}
          {s.heistTargetTurret && Date.now() - s.heistTargetTurret.at < 4500 && (
            <div className="mt-1.5 border-t border-white/10 pt-1">
              <div className="flex items-center justify-between text-[10px] font-black text-rose-300">
                <span>🎯 AA TURRET #{s.heistTargetTurret.id + 1}</span>
                <span>{s.heistTargetTurret.hp} / {s.heistTargetTurret.maxHp} HP</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-black/70">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (s.heistTargetTurret.hp / Math.max(1, s.heistTargetTurret.maxHp)) * 100))}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
      {s.titanMechHud && (
        <div className="pointer-events-none fixed left-1/2 top-2 z-20 w-[min(64vw,290px)] -translate-x-1/2 rounded-lg border border-fuchsia-400/80 bg-fuchsia-950/85 px-3 py-1.5 shadow-xl sm:top-3">
          <div className="flex items-center justify-between text-[10px] font-black text-fuchsia-200 sm:text-xs">
            <span>🌌 GALACTUS TITAN</span>
            <span>{s.titanMechHud.hp}/{s.titanMechHud.maxHp} HP</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-black/60">
            <div
              className="h-full bg-gradient-to-r from-fuchsia-500 to-rose-500 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, (s.titanMechHud.hp / s.titanMechHud.maxHp) * 100))}%` }}
            />
          </div>
        </div>
      )}
      {streakVisible && s.streakText && (
        <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 animate-pulse rounded border-2 border-amber-400 bg-red-950/90 px-5 py-1.5 text-lg font-black tracking-widest text-amber-300 shadow-lg">
          ⚡ {s.streakText}
        </div>
      )}
      {s.squadJumpFlash && Date.now() - s.squadJumpFlash.at < 3800 && (
        <div
          key={s.squadJumpFlash.at}
          className="pointer-events-none fixed left-1/2 top-14 z-30 -translate-x-1/2 animate-pulse rounded-lg border-2 border-sky-400 bg-sky-950/95 px-5 py-2 text-center shadow-2xl"
        >
          <div className="text-sm font-black tracking-wider text-sky-200">
            🚌 {s.squadJumpFlash.name.toUpperCase()} DEBOARDED THE BATTLE BUS!
          </div>
        </div>
      )}
      {s.tpRequest && (
        <div className="pointer-events-auto fixed left-1/2 top-28 z-30 -translate-x-1/2 animate-pulse rounded-lg border-2 border-amber-400 bg-red-950/95 px-4 py-2 text-center shadow-2xl sm:px-5 sm:py-2.5">
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 sm:text-xs sm:tracking-widest">
            🆘 LOW HEALTH TP REQUEST · {s.tpRequest.allyName} ({s.tpRequest.health}/{s.tpRequest.maxHealth} HP)
          </div>
          <div className="mt-1.5 flex items-center justify-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={() => tapKey("KeyY")}
              className="rounded bg-emerald-600 px-3 py-1 text-white active:scale-95"
            >
              [Y] Accept TP
            </button>
            <button
              type="button"
              onClick={() => tapKey("KeyX")}
              className="rounded bg-rose-700 px-3 py-1 text-white active:scale-95"
            >
              [X] Decline
            </button>
          </div>
        </div>
      )}
      {s.inLava && (
        <div className="absolute left-1/2 top-28 -translate-x-1/2 animate-pulse rounded border-2 border-orange-400 bg-red-950/90 px-4 py-1 text-sm font-black text-orange-200">
          🔥 MOLTEN LAVA — BRIDGE, CLIMB OR JETPACK UP!
        </div>
      )}
      {!s.inZone && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 rounded bg-destructive px-4 py-1 font-bold text-destructive-foreground">
          OUTSIDE THE ZONE — MOVE!
        </div>
      )}
      {(s.prompt || s.using) && (
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 rounded bg-card/85 px-4 py-1.5 text-sm font-bold">
          {s.using ?? s.prompt}
        </div>
      )}
      {s.damagePopups.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {s.damagePopups.map((dp) => (
            <div
              key={dp.id}
              className={`dmg-float-pop absolute font-black tracking-tight ${dp.crit ? "text-xl sm:text-2xl" : "text-sm sm:text-base"}`}
              style={{ left: `${dp.sx}%`, top: `${dp.sy}%`, color: dp.color }}
            >
              {dp.text}
            </div>
          ))}
        </div>
      )}
      {s.inIronMan && (
        <div className="pointer-events-none fixed inset-0 border-4 border-amber-500/25">
          <div className={`absolute left-1/2 ${s.titanMechHud ? "top-14" : "top-5"} -translate-x-1/2 rounded border border-amber-400/50 bg-red-950/75 px-4 py-1 text-xs font-bold text-amber-300`}>
            IRON MAN HUD · {s.ironManWeapons ? "WEAPONS ARMED" : "SUIT POWERS"} · {s.ironManMach40 ? "MACH 40" : "120 KM/H"}
            {s.ironManInvisible ? " · INVISIBLE" : ""}
            {s.ironManPoison ? " · POISON AURA" : ""}
            {s.ironManShield ? " · ∞ SHIELD" : ""}
          </div>
        </div>
      )}
      <div className="absolute bottom-2 left-1/2 flex w-[min(96vw,540px)] -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-4 sm:w-auto sm:gap-2">
        {s.battleMode !== "amongus" && (s.wingmanLeft > 0 || s.gunshipLeft > 0 || s.overchargeLeft > 0 || s.relics.length > 0 || (!s.inIronMan && !s.vehicleName)) && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-black">
            {s.relics.map((rk) => {
              const info = BOSS_RELIC_INFO[rk];
              return (
                <span key={rk} className="rounded border border-amber-400/70 bg-amber-950/85 px-2 py-0.5 text-amber-200" title={info.desc}>
                  {info.icon} {info.name}
                </span>
              );
            })}
            {s.wingmanLeft > 0 && (
              <span className="rounded border border-cyan-400/70 bg-cyan-950/85 px-2 py-0.5 text-cyan-200">
                🤖 DRONE {s.wingmanLeft}s
              </span>
            )}
            {s.gunshipLeft > 0 && (
              <span className="rounded border border-fuchsia-400/70 bg-fuchsia-950/85 px-2 py-0.5 text-fuchsia-200">
                🛸 GUNSHIP {s.gunshipLeft}s
              </span>
            )}
            {s.overchargeLeft > 0 && (
              <span className="rounded border border-orange-400/70 bg-orange-950/85 px-2 py-0.5 text-orange-200">
                🔫 +35% OVERCHARGE {s.overchargeLeft}s
              </span>
            )}
            {!s.inIronMan && !s.vehicleName && (
              <span className={`rounded border px-2 py-0.5 ${s.grappleReadyIn <= 0 ? "border-sky-400/60 bg-sky-950/80 text-sky-200" : "border-border bg-card/80 text-muted-foreground"}`}>
                🪝 [Q] Grapple {s.grappleReadyIn > 0 ? `${s.grappleReadyIn}s` : "Ready"}
              </span>
            )}
            {(s.vehicleName || s.inIronMan) && (
              <>
                <button
                  type="button"
                  onClick={() => (!s.vehPerksUnlocked ? toggleShopMenu() : tapKey("KeyG"))}
                  className={`pointer-events-auto rounded border px-2 py-0.5 active:scale-95 ${
                    !s.vehPerksUnlocked
                      ? "border-border bg-card/75 text-muted-foreground"
                      : s.vehShieldLeft > 0
                        ? "border-cyan-300 bg-cyan-400 text-black"
                        : s.vehShieldCd > 0
                          ? "border-border bg-card/70 text-muted-foreground"
                          : "border-cyan-400/70 bg-cyan-950/85 text-cyan-200"
                  }`}
                >
                  {!s.vehPerksUnlocked
                    ? "🔒 [G] E-Shield (B Shop)"
                    : `🛡 [G] E-Shield ${s.vehShieldLeft > 0 ? `${s.vehShieldLeft}s` : s.vehShieldCd > 0 ? `${s.vehShieldCd}s` : "Ready"}`}
                </button>
                <button
                  type="button"
                  onClick={() => (!s.vehPerksUnlocked ? toggleShopMenu() : tapKey("KeyH"))}
                  className={`pointer-events-auto rounded border px-2 py-0.5 active:scale-95 ${
                    !s.vehPerksUnlocked
                      ? "border-border bg-card/75 text-muted-foreground"
                      : s.vehTurboLeft > 0
                        ? "border-amber-300 bg-amber-400 text-black"
                        : s.vehTurboCd > 0
                          ? "border-border bg-card/70 text-muted-foreground"
                          : "border-amber-400/70 bg-amber-950/85 text-amber-200"
                  }`}
                >
                  {!s.vehPerksUnlocked
                    ? "🔒 [H] Nitro Ram (B Shop)"
                    : `⚡ [H] Nitro Ram + Flares ${s.vehTurboLeft > 0 ? `${s.vehTurboLeft}s` : s.vehTurboCd > 0 ? `${s.vehTurboCd}s` : "Ready"}`}
                </button>
              </>
            )}
          </div>
        )}
        {s.vehicleName && s.vehicleMaxHp > 0 && (
          <div className="w-60 rounded bg-card/80 px-2.5 py-1 text-xs sm:w-80">
            <div className="mb-0.5 flex justify-between font-bold text-amber-300">
              <span>{s.vehicleName}</span>
              <span>{Math.round(s.vehicleHp)} / {s.vehicleMaxHp} HP</span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-black/50">
              <div
                className={`h-full transition-all ${s.vehicleHp < s.vehicleMaxHp * 0.45 ? "bg-red-500" : "bg-amber-400"}`}
                style={{ width: `${Math.max(0, Math.min(100, (s.vehicleHp / s.vehicleMaxHp) * 100))}%` }}
              />
            </div>
          </div>
        )}
        {s.battleMode !== "amongus" && (
        <div className="w-60 space-y-1 sm:w-80">
          <div className="h-2 overflow-hidden rounded bg-card/70">
            <div
              className={`h-full transition-all ${s.jetpackActive ? "bg-emerald-400" : s.jetpackFuel < 60 ? "bg-red-500" : "bg-amber-400"}`}
              style={{ width: `${Math.max(0, Math.min(100, (s.jetpackFuel / JETPACK_MAX_FUEL) * 100))}%` }}
            />
          </div>
          <div className="h-2.5 overflow-hidden rounded bg-card/70">
            <div className="h-full bg-sky-400 transition-all" style={{ width: `${s.inIronMan && s.ironManShield ? 100 : s.shield}%` }} />
          </div>
          <div className="h-3 overflow-hidden rounded bg-card/70">
            <div className="h-full bg-green-500 transition-all" style={{ width: `${s.health}%` }} />
          </div>
          <div className="flex justify-between text-xs">
            <span>🛡 {s.inIronMan && s.ironManShield ? "∞" : s.shield}</span>
            <span className={s.overdriveLeft > 0 ? "animate-pulse font-black text-cyan-300" : s.jetpackActive ? "font-bold text-emerald-300" : "text-amber-300"}>
              {s.overdriveLeft > 0
                ? `⚡ OVERDRIVE ${s.overdriveLeft}s · 240 KM/H`
                : `🚀 ${Math.round(s.jetpackFuel)}/${JETPACK_MAX_FUEL} ${s.jetpackActive ? "· 180 KM/H (J)" : "(J)"}`}
            </span>
            <span>❤ {Math.round(s.health)}</span>
          </div>
        </div>
        )}
        {s.phase === "playing" && s.battleMode !== "amongus" && (
          <div className="pointer-events-auto hidden flex-wrap items-center justify-center gap-1.5 text-[10px] font-black sm:flex">
            <span className="rounded border border-amber-400/50 bg-black/75 px-2 py-0.5 text-amber-300">
              🧱 {s.materials} Mats
            </span>
            <button
              type="button"
              onClick={() => placePlayerBuild("wall")}
              className="rounded border border-sky-400/60 bg-sky-950/85 px-2 py-0.5 text-sky-200 hover:bg-sky-500 hover:text-black active:scale-95"
            >
              [Z] Wall ({BUILD_COSTS.wall})
            </button>
            <button
              type="button"
              onClick={() => placePlayerBuild("ramp")}
              className="rounded border border-amber-400/60 bg-amber-950/85 px-2 py-0.5 text-amber-200 hover:bg-amber-500 hover:text-black active:scale-95"
            >
              [X] Ramp ({BUILD_COSTS.ramp})
            </button>
            <button
              type="button"
              onClick={() => placePlayerBuild("pod")}
              className="rounded border border-emerald-400/60 bg-emerald-950/85 px-2 py-0.5 text-emerald-200 hover:bg-emerald-500 hover:text-black active:scale-95"
            >
              [K] Pod ({BUILD_COSTS.pod})
            </button>
          </div>
        )}
        {s.inIronMan && s.battleMode !== "amongus" && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => tapKey("Tab")}
              className={`rounded border px-2.5 py-0.5 text-[10px] font-black active:scale-95 ${
                s.ironManWeapons
                  ? "border-amber-300 bg-amber-500 text-black"
                  : "border-red-400/70 bg-red-950/85 text-amber-200"
              }`}
            >
              {s.ironManWeapons ? "🔫 WEAPONS MODE · Switch to ⚡ SUIT [Tab/V]" : "⚡ SUIT POWERS · Switch to 🔫 GUNS [Tab/V]"}
            </button>
            {!s.ironManWeapons &&
              s.slots.map((w, i) =>
                w ? (
                  <button
                    key={`im-q-${i}`}
                    type="button"
                    onClick={() => {
                      useGameStore.setState({ ironManWeapons: true });
                      tapKey(`Digit${i + 1}`);
                    }}
                    className="rounded border bg-card/85 px-1.5 py-0.5 text-[10px] font-bold active:scale-95"
                    style={{ borderColor: RARITY[w.rarity]!.color, color: RARITY[w.rarity]!.color }}
                  >
                    {WEAPONS[w.kind].name}
                  </button>
                ) : null,
              )}
          </div>
        )}
        {s.battleMode !== "amongus" && (s.inIronMan && !s.ironManWeapons ? (
          <div className="pointer-events-auto flex max-w-[96vw] flex-wrap justify-center gap-1 sm:gap-1.5">
            {[
              { k: 1, icon: "☢", label: "Mega Nuke", on: false, col: "border-orange-500" },
              { k: 2, icon: "🧨", label: "300x300", on: false, col: "border-red-500" },
              { k: 3, icon: "👻", label: "Invis", on: s.ironManInvisible, col: "border-cyan-400" },
              { k: 4, icon: "🚀", label: "Head Msl", on: false, col: "border-amber-400" },
              { k: 5, icon: "💥", label: "All-Dir", on: false, col: "border-amber-500" },
              { k: 6, icon: "⚡", label: s.ironManMach40 ? "Mach 40" : "120km/h", on: s.ironManMach40, col: "border-sky-400" },
              { k: 7, icon: "☠", label: "Poison", on: s.ironManPoison, col: "border-lime-400" },
              { k: 8, icon: "🛡", label: "∞ Shield", on: s.ironManShield, col: "border-blue-400" },
              { k: 9, icon: "🔥", label: "Boom All", on: false, col: "border-rose-500" },
            ].map((slot) => (
              <button
                key={slot.k}
                type="button"
                onClick={() => tapKey(`Digit${slot.k}`)}
                className={`relative flex h-11 w-10 flex-col items-center justify-center rounded border-2 text-[9px] font-bold leading-tight transition-transform active:scale-95 sm:h-16 sm:w-16 sm:text-[10px] ${slot.col} ${
                  slot.on ? "-translate-y-1 bg-amber-500/30 ring-2 ring-amber-300 text-amber-200" : "bg-red-950/80 text-amber-100"
                }`}
              >
                <span className="absolute left-0.5 top-0 text-[9px] opacity-80 sm:left-1 sm:top-0.5 sm:text-[10px]">{slot.k}</span>
                <span className="text-sm sm:text-lg">{slot.icon}</span>
                <span className="mt-0.5 hidden sm:inline">{slot.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pointer-events-auto flex max-w-[98vw] flex-wrap justify-center gap-1 sm:gap-1.5">
            {([0, 1, 2] as const).map((slotIdx) => {
              const w = s.slots[slotIdx] ?? null;
              const keyNum = slotIdx + 1;
              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => tapKey(`Digit${keyNum}`)}
                  className={`relative flex h-11 w-12 flex-col justify-end rounded border-2 bg-card/80 p-1 text-left text-[8px] leading-tight active:scale-95 sm:h-16 sm:w-16 sm:text-[10px] ${slotIdx === s.slot && !s.dynamiteSelected ? "-translate-y-1 ring-2 ring-foreground" : ""}`}
                  style={{ borderColor: w ? RARITY[w.rarity]!.color : "hsl(var(--border))" }}
                >
                  <span className="absolute left-1 top-0.5 text-muted-foreground">{keyNum}</span>
                  {w ? (
                    <>
                      <span className="truncate font-bold" style={{ color: RARITY[w.rarity]!.color }}>{WEAPONS[w.kind].name}</span>
                      <span>{w.mag}/{s.ammo[w.kind]}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Empty</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => tapKey("Digit4")}
              className="relative flex h-11 w-10 flex-col items-center justify-center rounded border-2 border-sky-400 bg-card/80 text-[9px] active:scale-95 sm:h-16 sm:w-14 sm:text-xs"
            >
              <span className="absolute left-1 top-0.5 text-[9px] text-muted-foreground sm:text-[10px]">4</span>
              <span className="text-sm sm:text-xl">🧪</span>x{s.potions.shield}
            </button>
            <button
              type="button"
              onClick={() => tapKey("Digit5")}
              className="relative flex h-11 w-10 flex-col items-center justify-center rounded border-2 border-green-500 bg-card/80 text-[9px] active:scale-95 sm:h-16 sm:w-14 sm:text-xs"
            >
              <span className="absolute left-1 top-0.5 text-[9px] text-muted-foreground sm:text-[10px]">5</span>
              <span className="text-sm sm:text-xl">➕</span>x{s.potions.med}
            </button>
            {([3, 4, 5, 6] as const).map((slotIdx) => {
              const w = s.slots[slotIdx] ?? null;
              const keyNum = slotIdx + 3;
              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => tapKey(`Digit${keyNum}`)}
                  className={`relative flex h-11 w-12 flex-col justify-end rounded border-2 bg-card/80 p-1 text-left text-[8px] leading-tight active:scale-95 sm:h-16 sm:w-16 sm:text-[10px] ${slotIdx === s.slot && !s.dynamiteSelected ? "-translate-y-1 ring-2 ring-foreground" : ""}`}
                  style={{ borderColor: w ? RARITY[w.rarity]!.color : "hsl(var(--border))" }}
                >
                  <span className="absolute left-1 top-0.5 text-muted-foreground">{keyNum}</span>
                  {w ? (
                    <>
                      <span className="truncate font-bold" style={{ color: RARITY[w.rarity]!.color }}>{WEAPONS[w.kind].name}</span>
                      <span>{w.mag}/{s.ammo[w.kind]}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Empty</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => tapKey("Digit0")}
              className={`relative flex h-11 w-10 flex-col items-center justify-center rounded border-2 border-red-500 bg-card/80 text-[9px] active:scale-95 sm:h-16 sm:w-14 sm:text-xs ${s.dynamiteSelected ? "-translate-y-1 ring-2 ring-foreground" : ""}`}
            >
              <span className="absolute left-1 top-0.5 text-[9px] text-muted-foreground sm:text-[10px]">0</span>
              <span className="text-sm sm:text-xl">🧨</span>∞
            </button>
          </div>
        ))}
      </div>
      {s.battleMode !== "amongus" && (
      <div className={`absolute bottom-6 right-6 text-right ${touchHudActive ? "hidden sm:block" : ""}`}>
        {s.inIronMan && !s.ironManWeapons ? (
          <div className="text-xl font-black text-amber-400">IRON MAN MK-85</div>
        ) : s.dynamiteSelected ? (
          <div className="text-2xl font-black text-red-400">🧨 DYNAMITE ∞</div>
        ) : (
          <div className="text-4xl font-black">
            {s.slots[s.slot]?.mag ?? 0}<span className="text-lg text-muted-foreground"> / {s.slots[s.slot] ? s.ammo[s.slots[s.slot]!.kind] : 0}</span>
          </div>
        )}
        {(!s.inIronMan || s.ironManWeapons) && s.reloading && <div className="text-sm">Reloading…</div>}
      </div>
      )}
      {s.battleMode === "amongus" && s.amongUsState && !s.paused && (
        <AmongUsOverlay au={s.amongUsState} />
      )}
      {touchHudActive && s.battleMode !== "amongus" && !tp && !shopOpen && !cmdOpen && !s.paused && (s.phase === "playing" || s.phase === "dive" || s.phase === "bus") && (
        <MobileTouchControls
          phase={s.phase}
          inIronMan={s.inIronMan}
          ironManWeapons={s.ironManWeapons}
          jetpackActive={s.jetpackActive}
          vehicleName={s.vehicleName}
          grappleReadyIn={s.grappleReadyIn}
          materials={s.materials}
          vehPerksUnlocked={s.vehPerksUnlocked}
          vehShieldLeft={s.vehShieldLeft}
          vehShieldCd={s.vehShieldCd}
          vehTurboLeft={s.vehTurboLeft}
          vehTurboCd={s.vehTurboCd}
          onOpenShop={toggleShopMenu}
          onOpenOrders={toggleCmdMenu}
          onOpenTp={toggleTpMenu}
        />
      )}
    </div>
  );
}
