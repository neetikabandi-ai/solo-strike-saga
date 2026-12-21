import { useEffect, useMemo, useRef, useState } from "react";
import { setPauseHandlers } from "../lib/input";
import { DIFFICULTY_TUNING, type Difficulty } from "../lib/botActions";
import { MEGA_HALF, megaSurfaceAt, MEGA_WORLD } from "../lib/mega";
import { BACKROOMS_TOP_Y, BACKROOMS_WORLD } from "../lib/backrooms";
import { ARCHIPELAGO_WORLD, navalFleet, terrainBiomeAt, terrainHeightAt, type MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { allyIdFromTag, buyShopReward, initRun, runtime, SHOP_CATALOG, syncAlliesToPlayer, type ShopPerkId } from "../lib/runtime";
import { LOOP, MAP_HALF, PADS, POIS, setWorldMap } from "../lib/world";
import { RARITY, WEAPONS } from "../lib/weapons";
import { getBossCount, getTotalBots, JETPACK_MAX_FUEL, TEAM_COLORS, TEAMS, useGameStore, type BattleMode, type SquadSize, type TeamColor, type TribeOrder, type VehicleMode } from "../store/useGameStore";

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
  document.exitPointerLock?.();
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
        const half = naval ? ARCHIPELAGO_WORLD.size / 2 : mega ? MEGA_HALF : MAP_HALF;
        const m = (v: number) => ((v + half) / (half * 2)) * S;
        const sc = S / (half * 2);
        ctx.fillStyle = naval ? "#38bdf8" : backrooms ? "#cbbd78" : mega ? "#272c38" : "#141827";
        ctx.fillRect(0, 0, S, S);
        if (mega && megaMapCanvas) {
          ctx.drawImage(megaMapCanvas, 0, 0);
        }
        if (backrooms && backroomsMapCanvas) {
          ctx.drawImage(backroomsMapCanvas, 0, 0);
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
  }, [terrainMapCanvas, backroomsMapCanvas]);
  return <canvas ref={ref} width={160} height={160} className="rounded border-2 border-foreground/40" />;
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
            TELEPORT · {naval ? "ARCHIPELAGO" : backrooms ? "THE BACKROOMS" : mega ? "5×5 KM MEGA (5 BIOMES)" : "NEON CITY"}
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

export function HUD() {
  const s = useGameStore();
  const [tp, setTp] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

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
        st.togglePaused();
      },
      () => {
        const st = useGameStore.getState();
        if (st.phase !== "playing" && st.phase !== "dive" && st.phase !== "bus") return;
        if (!runtime.tpOpen && !runtime.shopOpen && !runtime.cmdOpen && !st.paused) {
          st.setPaused(true);
        }
      },
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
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
      if (runtime.shopOpen && (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4" || e.code === "Digit5")) {
        const idx = Number(e.code.replace("Digit", "")) - 1;
        const item = SHOP_CATALOG[idx];
        if (item && buyShopReward(item.id)) {
          runtime.shopOpen = false;
          setShopOpen(false);
        }
        return;
      }
      if (e.code === "KeyB") {
        if (st.paused) st.setPaused(false);
        runtime.tpOpen = false; setTp(false);
        runtime.cmdOpen = false; setCmdOpen(false);
        setShopOpen((o) => {
          const next = !o;
          runtime.shopOpen = next;
          return next;
        });
        return;
      }
      if (e.code === "KeyT") {
        if (st.paused) st.setPaused(false);
        runtime.tpOpen = false; setTp(false);
        runtime.shopOpen = false; setShopOpen(false);
        setCmdOpen((o) => {
          const next = !o;
          runtime.cmdOpen = next;
          return next;
        });
        return;
      }
      if (e.code !== "KeyM") return;
      if (st.paused) st.setPaused(false);
      runtime.shopOpen = false; setShopOpen(false);
      runtime.cmdOpen = false; setCmdOpen(false);
      setTp((o) => {
        const next = !o;
        runtime.tpOpen = next;
        return next;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      setPauseHandlers(null, null);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const [hit, setHit] = useState(false);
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
    if (s.phase === "menu" || s.phase === "dead" || s.phase === "won") {
      runtime.tpOpen = false;
      runtime.shopOpen = false;
      runtime.cmdOpen = false;
      setTp(false);
      setShopOpen(false);
      setCmdOpen(false);
      if (s.paused) useGameStore.getState().setPaused(false);
      document.exitPointerLock?.();
    }
  }, [s.phase]);

  useEffect(() => {
    runtime.tpOpen = tp;
    runtime.shopOpen = shopOpen;
    runtime.cmdOpen = cmdOpen;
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
    const mapLabel = naval ? "Archipelago" : backrooms ? "The Backrooms" : mega ? "5×5 km Mega" : "Neon City";
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-background/60">
        <div className="w-[min(880px,95vw)] max-h-[92vh] overflow-y-auto rounded-lg border border-border bg-card p-6 sm:p-8 text-center text-card-foreground shadow-xl">
          <h1 className="text-4xl font-black tracking-widest">ZONE ROYALE</h1>
          <p className="mt-2 text-muted-foreground">Solo vs {getTotalBots(s.mapId)} bots. Stay in the zone. Be the last one standing.</p>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ["city", "Neon City"],
                ["naval", "Archipelago"],
                ["backrooms", "The Backrooms"],
                ["mega", "5×5 km Mega"],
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
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {(
              [
                ["royale", "🏆 Battle Royale"],
                ["team", "⚔️ Team Battle (R vs B vs G vs Y)"],
              ] as const
            ).map(([bm, label]) => (
              <button
                key={bm}
                type="button"
                onClick={() => selectBattleMode(bm)}
                className={`rounded border px-2 py-2 text-xs font-bold transition-colors ${
                  s.battleMode === bm
                    ? "border-amber-400 bg-amber-500 text-black"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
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
          {s.battleMode !== "team" && (
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {(
                [
                  [1, "Solo"],
                  [2, "Duo (+1 Ally)"],
                  [4, "Squad (+3 Allies)"],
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
            <li>Visit green ⛽ <b>Refuelling Stations</b> to top up Fuel & repair vehicles · 📦 <b>Supply Drops</b> & Bosses drop RPG, Railgun & Grapple!</li>
            <li>Mouse look · Left click fire · Right click aim (<b>Sniper = 4x/8x/14x Scope + Rangefinder</b>) · R reload</li>
            <li>1-3 weapons · 4 shield · 5 medkit · 6 Dynamite (∞, click place, shoot boom!) · F open chest / drop</li>
            {(s.vehicleMode === "all" || s.vehicleMode === "only") && (
              <>
                <li>E enter/exit 4 Iron Man suits (1-9 powers), buses, taxis, tanks, hydrofoils, ships, subs, or cars</li>
                <li>E fly aircraft · Jets/Helis & bots drop nukes · Shoot enemy vehicles to blow them up!</li>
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
          <div className="mt-4 flex items-center justify-center gap-3 rounded border border-border bg-secondary/40 px-4 py-2 text-xs font-bold">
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
              className="rounded bg-primary px-8 py-3 font-bold text-primary-foreground hover:opacity-90"
            >
              DROP IN · {mapLabel.toUpperCase()}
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

  if (s.phase === "dead" || s.phase === "won") {
    const acc = s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0;
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-background/75">
        <div className="w-[min(460px,92vw)] rounded-lg border border-border bg-card p-8 text-center text-card-foreground shadow-2xl">
          <h2 className="text-3xl font-black">
            {s.phase === "won"
              ? s.battleMode === "team"
                ? `${TEAM_COLORS[s.playerTeam].name.toUpperCase()} VICTORY!`
                : "WINNER WINNER CHICKEN DINNER!"
              : `You placed #${s.alive}`}
          </h2>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
            {s.mapId === "naval" ? "Archipelago" : s.mapId === "backrooms" ? "The Backrooms" : s.mapId === "mega" ? "5×5 km Mega" : "Neon City"} ·{" "}
            {s.battleMode === "team" ? `${TEAM_COLORS[s.playerTeam].name} · ` : ""}
            {s.vehicleMode === "off" ? "Without Vehicles" : s.vehicleMode === "only" ? "Only Vehicles!" : s.vehicleMode === "normal" ? "Normal" : "All Vehicles (OP)"} ·{" "}
            {DIFFICULTY_TUNING[s.difficulty].label}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-left text-sm">
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Eliminations</div>
              <div className="text-xl font-black">{s.kills}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Bosses Slain</div>
              <div className="text-xl font-black text-amber-400">{s.bossKills} / {getBossCount(s.mapId)}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Accuracy</div>
              <div className="text-xl font-black">{acc}% <span className="text-xs font-normal text-muted-foreground">({s.shotsHit}/{s.shotsFired})</span></div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Damage Dealt</div>
              <div className="text-xl font-black">{s.damageDealt.toLocaleString()}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Vehicles Destroyed</div>
              <div className="text-xl font-black">{s.vehiclesDestroyed}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Peak Speed</div>
              <div className="text-xl font-black">{s.maxSpeedKmh.toLocaleString()} km/h</div>
            </div>
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            Dynamites Detonated: {s.dynamiteDetonated}
            {s.battleMode === "team" ? ` · Enemy Leaders Slain: ${s.leaderKills} / 3` : ""}
          </div>
          <button
            onClick={returnToMenu}
            className="mt-6 rounded bg-primary px-8 py-3 font-bold text-primary-foreground hover:opacity-90"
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
        <div className="pointer-events-auto fixed inset-0 z-25 flex items-center justify-center bg-background/70">
          <div className="w-[min(560px,94vw)] rounded-lg border-2 border-amber-400/70 bg-card p-6 text-card-foreground shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black tracking-wider text-amber-300">⚔️ TACTICAL UPGRADE SHOP</h2>
                <p className="text-xs text-muted-foreground">Earn War Credits from kills, bosses, vehicles &amp; Zone captures · Keys 1-5 or click</p>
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
            <div className="grid grid-cols-1 gap-2">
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
                        [{idx + 1}] {item.icon} {item.name}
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
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
              {s.mapId === "naval" ? "Archipelago" : s.mapId === "backrooms" ? "The Backrooms" : s.mapId === "mega" ? "5×5 km Mega" : "Neon City"} ·{" "}
              {s.vehicleMode === "off" ? "Without Vehicles" : s.vehicleMode === "only" ? "Only Vehicles!" : s.vehicleMode === "normal" ? "Normal" : "All Vehicles"} ·{" "}
              {DIFFICULTY_TUNING[s.difficulty].label} · {s.battleMode === "team" ? TEAM_COLORS[s.playerTeam].name : s.squadSize === 1 ? "Solo" : s.squadSize === 2 ? "Duo" : "Squad"}
            </p>
            <div className="mt-4 flex justify-center gap-4 text-sm font-bold">
              <span>Alive: {s.alive}</span>
              <span>Kills: {s.kills}</span>
              <span>Bosses: {s.bossKills}/{getBossCount(s.mapId)}</span>
            </div>
            <div className="mt-4 flex items-center justify-center gap-3 rounded border border-border bg-secondary/40 px-4 py-2 text-xs font-bold">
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
                  void Promise.resolve(document.getElementById("game-wrap")?.requestPointerLock?.()).catch(() => {});
                }}
                className="rounded bg-primary px-6 py-2.5 font-bold text-primary-foreground hover:opacity-90"
              >
                RESUME MATCH (P / Esc)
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
            <div className="absolute left-1/2 top-5 -translate-x-1/2 rounded bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
              OPTIC {zoomLabels[s.sniperZoomIdx]} · Scroll Zoom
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
      <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
        <Minimap />
        <div className="flex items-center gap-2">
          <div className="rounded bg-card/80 px-2.5 py-1 text-xs">{s.muted ? "🔇 (N)" : "🔊 (N)"}</div>
          <div className="rounded border border-amber-400/60 bg-amber-950/80 px-2.5 py-1 text-xs font-black text-amber-300">
            💰 {s.credits} Cr (B)
          </div>
          <div className="rounded bg-card/80 px-3 py-1 text-sm">Alive {s.alive} · Kills {s.kills}</div>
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
          </div>
        )}
        {s.stormLabel && (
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
        {s.supplyDropsActive > 0 && (
          <div className="rounded border border-sky-400/70 bg-sky-950/80 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
            📦 {s.supplyDropsActive} Supply Drop{s.supplyDropsActive > 1 ? "s" : ""} Active
          </div>
        )}
        {s.biomeLabel && (
          <div className="rounded border border-amber-400/50 bg-card/85 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
            {s.biomeLabel}
          </div>
        )}
      </div>
      <div className="absolute left-4 top-4 space-y-1 text-sm">
        {s.feed.map((f) => (
          <div key={f.id} className="rounded bg-card/70 px-2 py-0.5">{f.text}</div>
        ))}
        {s.battleMode === "team" && (
          <div
            className="mt-2 w-56 rounded border bg-card/85 px-2 py-1 text-xs font-bold"
            style={{ borderColor: TEAM_COLORS[s.playerTeam].hex, color: TEAM_COLORS[s.playerTeam].light }}
          >
            <div>🛡️ {TEAM_COLORS[s.playerTeam].name} Tribe · {s.teamCounts[s.playerTeam]} Bots{s.allyStatus.length > 0 ? ` + ${s.allyStatus.filter((a) => a.alive).length} Squad` : ""}</div>
            <div className="text-[10px] text-sky-300">🧭 Order: {s.tribeOrder.toUpperCase()} (T) · Shop (B)</div>
          </div>
        )}
        {s.battleMode !== "team" && (
          <div className="mt-1 rounded border border-border bg-card/75 px-2 py-0.5 text-[10px] font-bold text-sky-300">
            🧭 Orders (T): {s.tribeOrder.toUpperCase()} · 💰 Shop (B)
          </div>
        )}
        {s.allyStatus.length > 0 && (
          <div className="mt-2 w-52 space-y-1 rounded border border-sky-400/40 bg-card/80 p-2 text-xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-sky-300">Squadmates</div>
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
        )}
      </div>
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
        <div className="pointer-events-none fixed left-1/2 top-28 z-30 -translate-x-1/2 animate-pulse rounded-lg border-2 border-amber-400 bg-red-950/95 px-5 py-2.5 text-center shadow-2xl">
          <div className="text-xs font-black uppercase tracking-widest text-amber-300">
            🆘 LOW HEALTH TP REQUEST · {s.tpRequest.allyName} ({s.tpRequest.health}/{s.tpRequest.maxHealth} HP)
          </div>
          <div className="mt-1 flex items-center justify-center gap-3 text-xs font-bold">
            <span className="rounded bg-emerald-600/90 px-2 py-0.5 text-white">[Y] Accept TP</span>
            <span className="rounded bg-rose-700/90 px-2 py-0.5 text-white">[X] Decline</span>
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
      {s.inIronMan && (
        <div className="pointer-events-none fixed inset-0 border-4 border-amber-500/25">
          <div className="absolute left-1/2 top-5 -translate-x-1/2 rounded border border-amber-400/50 bg-red-950/75 px-4 py-1 text-xs font-bold text-amber-300">
            IRON MAN HUD · {s.ironManMach40 ? "MACH 40" : "120 KM/H"}
            {s.ironManInvisible ? " · INVISIBLE" : ""}
            {s.ironManPoison ? " · POISON AURA" : ""}
            {s.ironManShield ? " · ∞ SHIELD" : ""}
          </div>
        </div>
      )}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {s.vehicleName && s.vehicleMaxHp > 0 && (
          <div className="w-80 rounded bg-card/80 px-2.5 py-1 text-xs">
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
        <div className="w-80 space-y-1">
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
        {s.inIronMan ? (
          <div className="flex gap-1.5">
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
              <div
                key={slot.k}
                className={`relative flex h-16 w-16 flex-col items-center justify-center rounded border-2 text-[10px] font-bold leading-tight transition-transform ${slot.col} ${
                  slot.on ? "-translate-y-1 bg-amber-500/30 ring-2 ring-amber-300 text-amber-200" : "bg-red-950/80 text-amber-100"
                }`}
              >
                <span className="absolute left-1 top-0.5 text-[10px] opacity-80">{slot.k}</span>
                <span className="text-lg">{slot.icon}</span>
                <span className="mt-0.5">{slot.label}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-1.5">
            {s.slots.map((w, i) => (
              <div
                key={i}
                className={`relative flex h-16 w-20 flex-col justify-end rounded border-2 bg-card/80 p-1 text-[10px] leading-tight ${i === s.slot && !s.dynamiteSelected ? "-translate-y-1 ring-2 ring-foreground" : ""}`}
                style={{ borderColor: w ? RARITY[w.rarity]!.color : "hsl(var(--border))" }}
              >
                <span className="absolute left-1 top-0.5 text-muted-foreground">{i + 1}</span>
                {w ? (
                  <>
                    <span className="font-bold" style={{ color: RARITY[w.rarity]!.color }}>{WEAPONS[w.kind].name}</span>
                    <span>{w.mag}/{s.ammo[w.kind]}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Empty</span>
                )}
              </div>
            ))}
            <div className="relative flex h-16 w-16 flex-col items-center justify-center rounded border-2 border-sky-400 bg-card/80 text-xs">
              <span className="absolute left-1 top-0.5 text-[10px] text-muted-foreground">4</span>
              <span className="text-xl">🧪</span>x{s.potions.shield}
            </div>
            <div className="relative flex h-16 w-16 flex-col items-center justify-center rounded border-2 border-green-500 bg-card/80 text-xs">
              <span className="absolute left-1 top-0.5 text-[10px] text-muted-foreground">5</span>
              <span className="text-xl">➕</span>x{s.potions.med}
            </div>
            <div
              className={`relative flex h-16 w-16 flex-col items-center justify-center rounded border-2 border-red-500 bg-card/80 text-xs ${s.dynamiteSelected ? "-translate-y-1 ring-2 ring-foreground" : ""}`}
            >
              <span className="absolute left-1 top-0.5 text-[10px] text-muted-foreground">6</span>
              <span className="text-xl">🧨</span>∞
            </div>
          </div>
        )}
      </div>
      <div className="absolute bottom-6 right-6 text-right">
        {s.inIronMan ? (
          <div className="text-xl font-black text-amber-400">IRON MAN MK-85</div>
        ) : s.dynamiteSelected ? (
          <div className="text-2xl font-black text-red-400">🧨 DYNAMITE ∞</div>
        ) : (
          <div className="text-4xl font-black">
            {s.slots[s.slot]?.mag ?? 0}<span className="text-lg text-muted-foreground"> / {s.slots[s.slot] ? s.ammo[s.slots[s.slot]!.kind] : 0}</span>
          </div>
        )}
        {!s.inIronMan && s.reloading && <div className="text-sm">Reloading…</div>}
      </div>
    </div>
  );
}
