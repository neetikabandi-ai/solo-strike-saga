import { useEffect, useMemo, useRef, useState } from "react";
import { DIFFICULTY_TUNING, type Difficulty } from "../lib/botActions";
import { BACKROOMS_TOP_Y, BACKROOMS_WORLD } from "../lib/backrooms";
import { ARCHIPELAGO_WORLD, navalFleet, terrainBiomeAt, terrainHeightAt, type MapId } from "../lib/naval";
import { sound } from "../lib/sound";
import { runtime, initRun } from "../lib/runtime";
import { LOOP, MAP_HALF, PADS, POIS, setWorldMap } from "../lib/world";
import { RARITY, WEAPONS } from "../lib/weapons";
import { getTotalBots, useGameStore, type VehicleMode } from "../store/useGameStore";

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
        const half = naval ? ARCHIPELAGO_WORLD.size / 2 : MAP_HALF;
        const m = (v: number) => ((v + half) / (half * 2)) * S;
        const sc = S / (half * 2);
        ctx.fillStyle = naval ? "#38bdf8" : backrooms ? "#cbbd78" : "#141827";
        ctx.fillRect(0, 0, S, S);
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
          if (!b.alive || !b.isBoss) continue;
          ctx.fillStyle = "#f59e0b";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(m(b.pos.x), m(b.pos.z), 4, 0, Math.PI * 2);
          ctx.fill();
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
  const goFuel = (fuelStation: number) => {
    sound.uiClick();
    runtime.teleport = { x: runtime.player.x, z: runtime.player.z, fuelStation };
    onClose();
  };

  const aliveBosses = runtime.bots.filter((b) => b.alive && b.isBoss);
  let nearestBoss: (typeof aliveBosses)[number] | null = null;
  let nearestBossDist = Infinity;
  for (const b of aliveBosses) {
    const d = Math.hypot(b.pos.x - runtime.player.x, b.pos.z - runtime.player.z);
    if (d < nearestBossDist) {
      nearestBossDist = d;
      nearestBoss = b;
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
          <h2 className="text-2xl font-black tracking-widest">TELEPORT · {naval ? "ARCHIPELAGO" : backrooms ? "THE BACKROOMS" : "NEON CITY"}</h2>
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

        <h3 className="mb-2 text-xs font-bold uppercase text-amber-300">Boss Hunt · {aliveBosses.length} / 4 Alive</h3>
        <div className="mb-5 grid grid-cols-1 gap-2">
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
                : "All 4 bosses have been eliminated"}
            </div>
          </button>
        </div>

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

        <h3 className="mb-2 text-xs font-bold uppercase text-emerald-400">⛽ Refuelling Stations · Jetpack Fuel (180 km/h) & Vehicle Repair</h3>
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

        <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground">{naval ? "Carrier & Islands" : backrooms ? "Maze Sectors" : "Districts"}</h3>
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyN") {
        useGameStore.getState().toggleMute();
        return;
      }
      if (e.code !== "KeyM") return;
      const ph = useGameStore.getState().phase;
      if (ph !== "playing" && ph !== "dive" && ph !== "bus") return;
      setTp((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
      setTp(false);
      document.exitPointerLock?.();
    }
  }, [s.phase]);

  useEffect(() => {
    try {
      if (tp) document.exitPointerLock?.();
      else if (s.phase === "playing" || s.phase === "dive") {
        void Promise.resolve(document.getElementById("game-wrap")?.requestPointerLock?.()).catch(() => {});
      }
    } catch {
      // Ignore pointer-lock denial when document focus is absent
    }
  }, [tp]);

  if (s.phase === "menu") {
    const naval = s.mapId === "naval";
    const backrooms = s.mapId === "backrooms";
    const mapLabel = naval ? "Archipelago" : backrooms ? "The Backrooms" : "Neon City";
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-background/60">
        <div className="max-w-lg rounded-lg border border-border bg-card p-8 text-center text-card-foreground shadow-xl">
          <h1 className="text-4xl font-black tracking-widest">ZONE ROYALE</h1>
          <p className="mt-2 text-muted-foreground">Solo vs {getTotalBots(s.mapId)} bots. Stay in the zone. Be the last one standing.</p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {(
              [
                ["city", "Neon City"],
                ["naval", "Archipelago"],
                ["backrooms", "The Backrooms"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => selectMap(id)}
                className={`rounded border px-3 py-2.5 text-sm font-bold transition-colors ${
                  s.mapId === id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {(
              [
                ["all", "All Vehicles (OP)"],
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
                    ? "border-primary bg-primary text-primary-foreground"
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
          <p className="mt-2 text-xs text-muted-foreground">
            {s.vehicleMode === "off"
              ? `${mapLabel} · Pure infantry vs ${getTotalBots(s.mapId)} bots (incl. 4 Gold Bosses!).`
              : s.vehicleMode === "normal"
                ? naval
                  ? "Archipelago · Normal Mode: Cars & Boats/Ships only (No Iron Man, Jets, Helis, Tanks, Subs or Hydrofoils)."
                  : backrooms
                    ? "The Backrooms · 500 bots · Normal Mode: Cars, Buses & Taxis only (No OP Suits, Jets, Helis, Tanks or Hydrofoils)."
                    : "Neon City · Normal Mode: Cars, Buses, Taxis & Maglev Train only (No OP Suits, Jets, Helis, Tanks or Hydrofoils)."
                : naval
                  ? "Archipelago · 4 Iron Man suits, 4 Gold Bosses, destructible vehicles, bot subs, ships & nuking aircraft!"
                  : backrooms
                    ? "The Backrooms · 500 bots, 7-layer maze with stairs & open trapdoors, buses/taxis below, and Jets, Helis, Hydrofoils & Iron Man on Top Layer!"
                    : "Neon City · 4 Iron Man suits, 4 Gold Bosses, destructible vehicles, tanks, 2 hydrofoils & nuking jets!"}
          </p>

          <ul className="mt-4 space-y-1 text-left text-sm text-muted-foreground">
            <li>WASD move · Shift sprint · C crouch · Space jump · <b>J / mid-air Space: Jetpack (180 km/h)</b></li>
            <li>Visit green ⛽ <b>Refuelling Stations</b> to top up Jetpack Fuel & repair vehicles (all modes!)</li>
            <li>Mouse look · Left click fire · Right click aim · R reload</li>
            <li>1-3 weapons · 4 shield · 5 medkit · 6 Dynamite (∞, click place, shoot boom!) · F chest</li>
            {s.vehicleMode === "all" && (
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
                  ? "bosses, fuel & islands"
                  : backrooms
                    ? "bosses, fuel & maze sectors"
                    : "bosses, fuel, districts & Skyport"
                : s.vehicleMode === "normal"
                  ? naval
                    ? "bosses, fuel, ships & islands"
                    : backrooms
                      ? "bosses, fuel, buses, taxis & maze sectors"
                      : "bosses, fuel, train, buses, taxis & districts"
                  : naval
                    ? "Iron Man, fuel, tanks, hydrofoils, ships, subs & islands"
                    : backrooms
                      ? "Iron Man, fuel, buses, taxis, tanks, hydrofoils & maze sectors"
                      : "Iron Man, fuel, tanks, hydrofoils, districts & Skyport"}
              ) · N mute audio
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
            {s.phase === "won" ? "WINNER WINNER CHICKEN DINNER!" : `You placed #${s.alive}`}
          </h2>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
            {s.mapId === "naval" ? "Archipelago" : s.mapId === "backrooms" ? "The Backrooms" : "Neon City"} ·{" "}
            {s.vehicleMode === "off" ? "Without Vehicles" : s.vehicleMode === "normal" ? "Normal" : "All Vehicles (OP)"} ·{" "}
            {DIFFICULTY_TUNING[s.difficulty].label}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-left text-sm">
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Eliminations</div>
              <div className="text-xl font-black">{s.kills}</div>
            </div>
            <div className="rounded bg-secondary/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Bosses Slain</div>
              <div className="text-xl font-black text-amber-400">{s.bossKills} / 4</div>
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
          <div className="mt-3 text-xs text-muted-foreground">Dynamites Detonated: {s.dynamiteDetonated}</div>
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

  return (
    <div className="pointer-events-none fixed inset-0 z-10 font-mono text-foreground">
      {tp && <TeleportMenu onClose={() => setTp(false)} />}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className={`h-6 w-6 rounded-full border-2 ${hit ? "border-destructive" : "border-foreground/80"}`} />
      </div>
      <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
        <Minimap />
        <div className="flex items-center gap-2">
          <div className="rounded bg-card/80 px-2.5 py-1 text-xs">{s.muted ? "🔇 Muted (N)" : "🔊 Sound (N)"}</div>
          <div className="rounded bg-card/80 px-3 py-1 text-sm">Alive {s.alive} · Kills {s.kills}</div>
        </div>
      </div>
      <div className="absolute left-4 top-4 space-y-1 text-sm">
        {s.feed.map((f) => (
          <div key={f.id} className="rounded bg-card/70 px-2 py-0.5">{f.text}</div>
        ))}
      </div>
      {streakVisible && s.streakText && (
        <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 animate-pulse rounded border-2 border-amber-400 bg-red-950/90 px-5 py-1.5 text-lg font-black tracking-widest text-amber-300 shadow-lg">
          ⚡ {s.streakText}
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
              className={`h-full transition-all ${s.jetpackActive ? "bg-emerald-400" : s.jetpackFuel < 25 ? "bg-red-500" : "bg-amber-400"}`}
              style={{ width: `${Math.max(0, Math.min(100, s.jetpackFuel))}%` }}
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
            <span className={s.jetpackActive ? "font-bold text-emerald-300" : "text-amber-300"}>
              🚀 {Math.round(s.jetpackFuel)}% {s.jetpackActive ? "· 180 KM/H (J)" : "(J)"}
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
