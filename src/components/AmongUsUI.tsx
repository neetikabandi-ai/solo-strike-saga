import { useEffect, useMemo, useState } from "react";
import {
  amongUsRuntime,
  castAmongUsVote,
  closeAmongUsPopup,
  completePlayerTask,
  dismissRoleBanner,
  morphPlayerAs,
  sendPlayerMeetingChat,
  toggleAmongUsMapPopup,
  triggerPlayerAmongUsAction,
  triggerSabotage,
} from "../lib/amongus";
import { AMONGUS_ROLE_INFO, type AmongUsHudState } from "../store/useGameStore";

function CrewmateIcon({ colorHex, dead = false, size = 34 }: { colorHex: string; dead?: boolean; size?: number }) {
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 40 46" className={dead ? "opacity-45 grayscale" : ""}>
      {/* Backpack */}
      <rect x="2" y="13" width="8" height="20" rx="4" fill={colorHex} stroke="#020617" strokeWidth="2.5" />
      {/* Body */}
      <path d="M9 14 C9 4, 32 4, 32 14 L32 39 L24 39 L24 31 L17 31 L17 39 L9 39 Z" fill={colorHex} stroke="#020617" strokeWidth="2.5" />
      {/* Visor */}
      <rect x="16" y="10" width="17" height="10" rx="5" fill="#93c5fd" stroke="#020617" strokeWidth="2.5" />
      <rect x="20" y="12" width="9" height="3" rx="1.5" fill="#e0f2fe" />
    </svg>
  );
}

function TacticalMapPopup({ au }: { au: AmongUsHudState }) {
  const isSkeld = au.arena === "skeld";
  const halfW = amongUsRuntime.halfW;
  const halfD = amongUsRuntime.halfD;
  const rooms = amongUsRuntime.rooms;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-[min(680px,96vw)] rounded-2xl border-2 border-cyan-400/80 bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-cyan-400">
              {isSkeld ? "🚀 THE SKELD SCHEMATIC" : "🟨 MINI BACKROOMS FLOORPLAN"}
            </div>
            <div className="text-lg font-black">Current Location: <span className="text-amber-300">{au.currentRoom}</span></div>
          </div>
          <button type="button" onClick={closeAmongUsPopup} className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-black hover:bg-white/20">
            ✕ Close [M]
          </button>
        </div>

        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-xl border border-cyan-500/40 bg-slate-950">
          {rooms.map((r) => {
            const left = ((r.x0 + halfW) / (halfW * 2)) * 100;
            const width = ((r.x1 - r.x0) / (halfW * 2)) * 100;
            const top = ((r.z0 + halfD) / (halfD * 2)) * 100;
            const height = ((r.z1 - r.z0) / (halfD * 2)) * 100;
            const active = r.name === au.currentRoom;
            return (
              <div
                key={r.id}
                style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                className={`absolute flex items-center justify-center border text-center text-[9px] font-black uppercase sm:text-[10px] ${
                  active ? "border-cyan-300 bg-cyan-500/20 text-cyan-200" : "border-slate-700 bg-slate-900/70 text-slate-400"
                }`}
              >
                <span className="px-0.5 leading-tight">{r.name}</span>
              </div>
            );
          })}

          {/* Tasks */}
          {au.tasks
            .filter((t) => !t.done)
            .map((t) => {
              const px = ((t.x + halfW) / (halfW * 2)) * 100;
              const pz = ((t.z + halfD) / (halfD * 2)) * 100;
              return (
                <div
                  key={t.id}
                  style={{ left: `${px}%`, top: `${pz}%` }}
                  title={t.label}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full border border-black bg-yellow-400 text-[11px] font-black text-black shadow"
                >
                  !
                </div>
              );
            })}

          {/* Sabotage Warning */}
          {au.sabotage &&
            amongUsRuntime.sabStations
              .filter((s) => s.kind === au.sabotage?.kind)
              .map((s) => {
                const px = ((s.x + halfW) / (halfW * 2)) * 100;
                const pz = ((s.z + halfD) / (halfD * 2)) * 100;
                return (
                  <div
                    key={`${s.kind}-${s.slot}`}
                    style={{ left: `${px}%`, top: `${pz}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 h-5 w-5 animate-ping rounded-full bg-rose-500"
                  />
                );
              })}

          {/* Player Marker */}
          <div
            style={{ left: `${au.playerNormX * 100}%`, top: `${au.playerNormZ * 100}%`, backgroundColor: au.playerColorHex }}
            className="absolute -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
          />
        </div>

        <div className="mt-3 flex flex-wrap justify-between gap-2 text-[11px] text-slate-300">
          <span><b className="text-yellow-300">● !</b> Remaining Tasks</span>
          <span><b className="text-white">● YOU</b> Current Room: {au.currentRoom}</span>
          <span>{au.team === "impostor" ? "Press [B] for Sabotage · [Q] Kill · [V] Vent" : "Press [F] on Terminals · [R] Report Bodies"}</span>
        </div>
      </div>
    </div>
  );
}

function TaskMiniPopup({
  taskId,
  kind,
  label,
  room,
}: {
  taskId: number;
  kind: "wires" | "reactor_seq" | "upload" | "medbay" | "asteroids" | "shields" | "filter";
  label: string;
  room: string;
}) {
  const wireCols = useMemo(() => ["#ef4444", "#3b82f6", "#eab308", "#ec4899"], []);
  const rightOrder = useMemo(() => [2, 0, 3, 1], []);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [seqStep, setSeqStep] = useState(0);
  const [pct, setPct] = useState(0);
  const [running, setRunning] = useState(false);
  const [hits, setHits] = useState<number[]>([]);
  const [sliderVal, setSliderVal] = useState(15);

  useEffect(() => {
    if (!running) return;
    const iv = window.setInterval(() => {
      setPct((p) => {
        if (p >= 100) {
          window.clearInterval(iv);
          completePlayerTask(taskId);
          return 100;
        }
        return p + 5;
      });
    }, 85);
    return () => window.clearInterval(iv);
  }, [running, taskId]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-[min(490px,95vw)] rounded-2xl border-2 border-slate-500 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-5 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-cyan-300">{room} TERMINAL</div>
            <div className="text-lg font-black">{label}</div>
          </div>
          <button type="button" onClick={closeAmongUsPopup} className="rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-black hover:bg-rose-500/30">
            ✕ ESC
          </button>
        </div>

        {kind === "wires" && (
          <div className="space-y-2">
            <div className="text-xs text-slate-300">Connect matching electrical leads ({matched.length}/4):</div>
            <div className="relative rounded-xl border border-slate-700 bg-slate-950 p-4">
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 400 200" preserveAspectRatio="none">
                {matched.map((origIdx) => {
                  const rPos = rightOrder.indexOf(origIdx);
                  const y1 = 28 + origIdx * 48;
                  const y2 = 28 + rPos * 48;
                  return <line key={origIdx} x1="95" y1={y1} x2="305" y2={y2} stroke={wireCols[origIdx]} strokeWidth="10" strokeLinecap="round" />;
                })}
              </svg>
              <div className="relative z-10 grid grid-cols-2 gap-14">
                <div className="space-y-3">
                  {wireCols.map((col, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={matched.includes(idx)}
                      onClick={() => setSelectedLeft(idx)}
                      className={`flex h-9 w-full items-center justify-between rounded-lg border-2 px-3 text-xs font-black shadow ${
                        matched.includes(idx) ? "border-emerald-400" : selectedLeft === idx ? "scale-105 border-white ring-2 ring-white" : "border-white/25"
                      }`}
                      style={{ backgroundColor: col }}
                    >
                      <span>WIRE {idx + 1}</span>
                      <span>●</span>
                    </button>
                  ))}
                </div>
                <div className="space-y-3">
                  {rightOrder.map((origIdx, posIdx) => (
                    <button
                      key={posIdx}
                      type="button"
                      disabled={matched.includes(origIdx)}
                      onClick={() => {
                        if (selectedLeft === origIdx) {
                          const next = [...matched, origIdx];
                          setMatched(next);
                          setSelectedLeft(null);
                          if (next.length >= 4) setTimeout(() => completePlayerTask(taskId), 260);
                        } else {
                          setSelectedLeft(null);
                        }
                      }}
                      className={`flex h-9 w-full items-center justify-between rounded-lg border-2 px-3 text-xs font-black shadow ${
                        matched.includes(origIdx) ? "border-emerald-400" : "border-white/25 hover:border-white"
                      }`}
                      style={{ backgroundColor: wireCols[origIdx] }}
                    >
                      <span>●</span>
                      <span>PORT {posIdx + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {kind === "reactor_seq" && (
          <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-center">
            <div className="text-xs text-slate-300">Unlock Reactor Keypad in exact order: <span className="font-black text-cyan-300">1 → 2 → 3 → 4 → 5</span></div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    if (num === seqStep + 1) {
                      const next = seqStep + 1;
                      setSeqStep(next);
                      if (next >= 5) completePlayerTask(taskId);
                    } else {
                      setSeqStep(0);
                    }
                  }}
                  className={`h-16 rounded-xl border-2 text-xl font-black transition-all ${
                    num <= seqStep
                      ? "border-emerald-400 bg-emerald-500/35 text-emerald-200"
                      : num === seqStep + 1
                        ? "animate-pulse border-cyan-300 bg-cyan-500/30 text-white"
                        : "border-white/20 bg-slate-800 text-slate-400"
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>
        )}

        {(kind === "upload" || kind === "medbay") && (
          <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-center">
            <div className="text-xs text-slate-300">
              {kind === "medbay" ? "Standing on Bio-Scanner — Witnesses can confirm you are Crewmate!" : "Uploading encrypted sector telemetry..."}
            </div>
            <div className="h-7 overflow-hidden rounded-full border border-white/20 bg-black">
              <div className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-base font-black text-cyan-300">{pct}%</div>
            {!running && (
              <button
                type="button"
                onClick={() => setRunning(true)}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-3 text-sm font-black text-black shadow-lg hover:brightness-110"
              >
                {kind === "medbay" ? "🧬 BEGIN BIOMETRIC SCAN" : "📡 START UPLOAD"}
              </button>
            )}
          </div>
        )}

        {kind === "asteroids" && (
          <div className="space-y-2 text-center">
            <div className="text-xs text-slate-300">Tap to laser-blast all 5 Meteors ({hits.length}/5):</div>
            <div className="relative h-48 w-full overflow-hidden rounded-xl border-2 border-emerald-400/60 bg-black">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,transparent_30%,rgba(16,185,129,0.12)_100%)]" />
              {[
                { id: 0, x: 18, y: 24 },
                { id: 1, x: 74, y: 20 },
                { id: 2, x: 46, y: 52 },
                { id: 3, x: 22, y: 76 },
                { id: 4, x: 78, y: 72 },
              ].map((ast) =>
                hits.includes(ast.id) ? null : (
                  <button
                    key={ast.id}
                    type="button"
                    onClick={() => {
                      const next = [...hits, ast.id];
                      setHits(next);
                      if (next.length >= 5) completePlayerTask(taskId);
                    }}
                    style={{ left: `${ast.x}%`, top: `${ast.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-300 bg-amber-800 px-3 py-2 text-xs font-black shadow-lg hover:scale-110"
                  >
                    ☄️ TARGET
                  </button>
                ),
              )}
            </div>
          </div>
        )}

        {kind === "shields" && (
          <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-center">
            <div className="text-xs text-slate-300">Activate all 4 Red Shield Cores ({hits.length}/4):</div>
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (hits.includes(id)) return;
                    const next = [...hits, id];
                    setHits(next);
                    if (next.length >= 4) completePlayerTask(taskId);
                  }}
                  className={`h-16 rounded-xl border-2 text-xs font-black transition-all ${
                    hits.includes(id) ? "border-cyan-300 bg-cyan-500/35 text-cyan-200" : "border-rose-400 bg-rose-600/35 text-rose-100"
                  }`}
                >
                  {hits.includes(id) ? "🛡 CORE ONLINE" : "⚠ TAP TO PRIME"}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === "filter" && (
          <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-center">
            <div className="text-xs text-slate-300">Align Engine Output into the Green Zone (45% - 55%):</div>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderVal}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSliderVal(v);
                if (v >= 45 && v <= 55) completePlayerTask(taskId);
              }}
              className="w-full accent-emerald-400"
            />
            <div className={`text-xl font-black ${sliderVal >= 45 && sliderVal <= 55 ? "text-emerald-300" : "text-amber-300"}`}>
              Output: {sliderVal}% (Target 50%)
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LiteCrewBadge({ colorHex, dead = false, size = 18 }: { colorHex: string; dead?: boolean; size?: number }) {
  return (
    <span
      className={`relative inline-block shrink-0 rounded-t-full rounded-b-sm border border-black ${dead ? "opacity-45 grayscale" : ""}`}
      style={{ width: size, height: Math.round(size * 1.15), backgroundColor: colorHex }}
    >
      <span
        className="absolute right-0.5 top-1 rounded-full border border-black bg-sky-300"
        style={{ width: Math.max(6, Math.round(size * 0.55)), height: Math.max(4, Math.round(size * 0.34)) }}
      />
    </span>
  );
}

export function AmongUsOverlay({ au }: { au: AmongUsHudState }) {
  const [chatDraft, setChatDraft] = useState("");
  const [quickOpen, setQuickOpen] = useState(true);
  const [quickTab, setQuickTab] = useState<"remarks" | "accuse" | "location" | "ask" | "defense">("remarks");
  const [qcColor, setQcColor] = useState("Red");
  const [qcRoom, setQcRoom] = useState("Cafeteria");
  const [participantFilter, setParticipantFilter] = useState("");
  const [aliveOnlyFilter, setAliveOnlyFilter] = useState(false);
  const roleInfo = AMONGUS_ROLE_INFO[au.role];

  const impPartnerIds = useMemo(
    () => (au.team === "impostor" ? new Set(au.impostorPartners.map((ip) => ip.id)) : new Set<number>()),
    [au.team, au.impostorPartners],
  );

  useEffect(() => {
    if (au.roleBannerLeft <= 0) return;
    const onSpace = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") dismissRoleBanner();
    };
    window.addEventListener("keydown", onSpace);
    return () => window.removeEventListener("keydown", onSpace);
  }, [au.roleBannerLeft > 0]);

  return (
    <>
      {/* FULL-SCREEN DRAMATIC ROLE REVEAL SPLASH SCREEN (Shows your role + fellow Impostors!) */}
      {au.roleBannerLeft > 0 && !au.meeting && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center text-white backdrop-blur-md"
          style={{
            background:
              au.team === "impostor"
                ? "radial-gradient(circle at center, rgba(159,18,57,0.92), rgba(2,6,23,0.98))"
                : au.role === "jester"
                  ? "radial-gradient(circle at center, rgba(134,25,143,0.92), rgba(2,6,23,0.98))"
                  : "radial-gradient(circle at center, rgba(3,105,161,0.92), rgba(2,6,23,0.98))",
          }}
        >
          <div className="mb-2 text-xs font-black uppercase tracking-[0.4em] text-white/70">🤫 SHHHH!</div>
          <div className="text-4xl font-black uppercase tracking-widest sm:text-6xl" style={{ color: roleInfo.color }}>
            {roleInfo.name}
          </div>
          <div className="mt-2 max-w-md text-sm font-semibold text-slate-200">{roleInfo.desc}</div>

          {au.team === "impostor" ? (
            <div className="mt-6 max-w-2xl rounded-2xl border border-rose-400/50 bg-black/50 px-6 py-4">
              <div className="mb-3 text-xs font-black uppercase tracking-wider text-rose-300">
                🔪 IMPOSTOR SYNDICATE ({au.impostorPartners.length})
              </div>
              <div className="flex max-h-44 flex-wrap items-center justify-center gap-4 overflow-y-auto">
                {au.impostorPartners.slice(0, 48).map((imp) => (
                  <div key={imp.id} className="flex flex-col items-center gap-1">
                    {au.impostorPartners.length > 24 ? (
                      <LiteCrewBadge colorHex={imp.colorHex} size={26} />
                    ) : (
                      <CrewmateIcon colorHex={imp.colorHex} size={44} />
                    )}
                    <div className="text-xs font-black text-red-400">{imp.name}</div>
                    <div className="rounded bg-rose-500/30 px-2 py-0.5 text-[10px] font-black text-rose-200">
                      {imp.roleName}{imp.isSelf ? " · YOU" : ""}
                    </div>
                  </div>
                ))}
                {au.impostorPartners.length > 48 && (
                  <div className="w-full text-center text-xs font-black text-rose-300">
                    + {au.impostorPartners.length - 48} more fellow Impostors!
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-white/20 bg-black/45 px-8 py-4">
              <CrewmateIcon colorHex={au.playerColorHex} size={46} />
              <div className="text-sm font-black" style={{ color: au.playerColorHex }}>
                {au.playerColorName} (YOU)
              </div>
              <div className="text-xs font-bold text-rose-300">
                There {au.totalImpostorCount === 1 ? "is" : "are"} {au.totalImpostorCount} Impostor{au.totalImpostorCount === 1 ? "" : "s"} among us.
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={dismissRoleBanner}
            className="mt-6 rounded-xl bg-white px-7 py-2.5 text-sm font-black text-black shadow-xl hover:scale-105 active:scale-95"
          >
            BEGIN SHIFT ({Math.ceil(au.roleBannerLeft)}s) ▶
          </button>
        </div>
      )}

      {/* Top HUD Bar: Role + Ship Tasks + Location */}
      <div className="pointer-events-none fixed left-1/2 top-2 z-20 flex w-[min(600px,94vw)] -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-500/50 bg-slate-950/90 px-3.5 py-2 text-xs text-white shadow-xl backdrop-blur-xs">
          <div className="flex items-center gap-2 font-black uppercase" style={{ color: roleInfo.color }}>
            <CrewmateIcon colorHex={au.playerColorHex} dead={!au.alive} size={20} />
            <div>
              <div>{roleInfo.name}</div>
              <div className="text-[9px] text-slate-400">{au.currentRoom}</div>
            </div>
          </div>
          <div className="flex-1">
            <div className="mb-0.5 flex justify-between text-[10px] font-bold text-slate-300">
              <span>
                {au.noTasks
                  ? "🚫 NO TASKS MODE · Task Win OFF"
                  : au.commsJammed
                    ? "📡 COMMS JAMMED"
                    : `TOTAL TASKS (${au.globalTasksDone}/${au.globalTasksTotal})`}
              </span>
              <span>
                {au.crewAliveCount} Crew · {au.impostorAliveCount} Imp
                {au.noReporting ? ` · 🔇 ${au.meetingsLeft}/2 Mtgs` : ""}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full border border-white/15 bg-black/70">
              {au.noTasks ? (
                <div className="h-full w-full bg-rose-950/80 text-center text-[8px] font-black leading-3 tracking-wider text-rose-200">
                  VOTE OUT IMPOSTORS TO WIN
                </div>
              ) : (
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all"
                  style={{ width: `${au.commsJammed ? 0 : Math.min(100, (au.globalTasksDone / Math.max(1, au.globalTasksTotal)) * 100)}%` }}
                />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={toggleAmongUsMapPopup}
            className="pointer-events-auto rounded-lg border border-cyan-400/50 bg-cyan-950/80 px-2.5 py-1.5 text-[11px] font-black text-cyan-200 hover:bg-cyan-400 hover:text-black"
          >
            🗺 Map [M]
          </button>
        </div>

        {au.killGraceLeft > 0 && (
          <div className="w-full rounded-lg border border-sky-400/70 bg-sky-950/90 px-3 py-1 text-center text-xs font-black text-sky-200 shadow">
            🛡 GRACE PERIOD: No kills allowed for {Math.ceil(au.killGraceLeft)}s!
          </div>
        )}

        {au.sabotage && (
          <div className="w-full animate-pulse rounded-lg border-2 border-rose-500 bg-rose-950/92 px-3 py-1.5 text-center text-xs font-black text-rose-100 shadow-lg">
            {au.sabotage.label}
            {au.sabotage.kind === "reactor" || au.sabotage.kind === "o2"
              ? ` · ${Math.ceil(au.sabotage.timer)}s LEFT! (Pad A: ${au.sabotage.fixA ? "✓" : "○"} | Pad B: ${au.sabotage.fixB ? "✓" : "○"})`
              : ""}
          </div>
        )}

        {au.trackedTarget && (
          <div className="rounded-lg border border-lime-400/70 bg-slate-950/90 px-3 py-1 text-xs font-bold text-lime-200">
            📍 Tracking <span style={{ color: au.trackedTarget.colorHex }}>{au.trackedTarget.name}</span> → {au.trackedTarget.room} ({au.trackedTarget.dist}m · {au.trackedTarget.left}s)
          </div>
        )}

        {au.disguisedAs && (
          <div className="rounded-lg border border-fuchsia-400/80 bg-fuchsia-950/85 px-3 py-1 text-xs font-black text-fuchsia-200">
            🎭 MORPHED AS {au.disguisedAs.name} ({Math.ceil(au.abilityActiveLeft)}s) · Press [T] to Unshift
          </div>
        )}

        {au.bodies.some((b) => b.noisemakerLeft > 0) && (
          <div className="rounded-lg border border-amber-400 bg-amber-950/90 px-3 py-1 text-xs font-black text-amber-200">
            📢 NOISEMAKER SIREN IN {au.bodies.find((b) => b.noisemakerLeft > 0)?.room.toUpperCase()}!
          </div>
        )}
      </div>

      {/* Left Task Checklist & Impostor Kill Leaderboard */}
      <div className="pointer-events-none fixed left-3 top-20 z-20 flex w-60 flex-col gap-2 text-xs text-white">
        <div className="hidden rounded-xl border border-slate-600/50 bg-slate-950/88 p-3 shadow-xl sm:block">
          <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-300">
            {au.noTasks
              ? "🚫 No Tasks Mode"
              : au.team === "impostor"
                ? "🕵️ Fake Tasks & Targets"
                : "📋 Assigned Tasks"}
          </div>
          {au.noTasks ? (
            <div className="text-[11px] font-semibold text-rose-200">
              Crewmates cannot win by completing tasks. Call meetings &amp; eject all Impostors!
            </div>
          ) : (
            <div className="space-y-1.5">
              {au.tasks.map((t) => (
                <div key={t.id} className={`flex items-center justify-between text-[11px] font-semibold ${t.done ? "text-emerald-400 line-through" : "text-slate-200"}`}>
                  <span>{t.done ? "✓" : "○"} {t.label}</span>
                  <span className="text-[9px] text-slate-400">{t.room}</span>
                </div>
              ))}
            </div>
          )}
          {au.noReporting && (
            <div className="mt-2 rounded border border-amber-400/40 bg-amber-950/60 px-2 py-1 text-[10px] font-bold text-amber-200">
              🔇 Body Reporting OFF · {au.meetingsLeft}/2 Meetings Left
            </div>
          )}
          {au.team === "impostor" && au.impostorPartners.length > 1 && (
            <div className="mt-2.5 border-t border-white/10 pt-2">
              <div className="text-[9px] font-black uppercase text-rose-400">Fellow Impostors</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {au.impostorPartners
                  .filter((x) => !x.isSelf)
                  .slice(0, 8)
                  .map((x) => (
                    <span key={x.id} className="rounded bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-bold" style={{ color: x.colorHex }}>
                      {x.name} ({x.roleName})
                    </span>
                  ))}
                {au.totalImpostorCount > 9 && (
                  <span className="px-1 py-0.5 text-[9px] font-bold text-slate-400">
                    +{au.totalImpostorCount - 9} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {au.team === "impostor" && au.impostorLeaderboard.length > 0 && (
          <div className="rounded-xl border border-rose-500/45 bg-slate-950/90 p-3 shadow-xl backdrop-blur-xs">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-rose-400">
              <span>🏆 Impostor Kills</span>
              <span className="text-[9px] text-slate-400">{au.totalImpostorCount} Total</span>
            </div>
            <div className="space-y-1">
              {au.impostorLeaderboard.map((row) => (
                <div
                  key={row.id}
                  className={`flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[11px] ${
                    row.isSelf
                      ? "border border-amber-400/50 bg-amber-950/45 font-black"
                      : "bg-slate-900/80 font-semibold"
                  } ${!row.alive ? "opacity-55" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className={`w-5 text-[10px] font-black ${row.rank <= 3 ? "text-amber-300" : "text-slate-400"}`}>
                      #{row.rank}
                    </span>
                    <LiteCrewBadge colorHex={row.colorHex} dead={!row.alive} size={13} />
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-[11px] text-white">{row.name}</div>
                      <div className="text-[9px] font-bold text-rose-300">{row.roleName}</div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black text-rose-300">
                    {row.kills} 🗡
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Role Action Dock */}
      {!au.meeting && !au.popup && au.roleBannerLeft <= 0 && (
        <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-600/60 bg-slate-950/92 px-3.5 py-2.5 text-xs text-white shadow-2xl">
          {(au.canFixSabotageSlot !== null || au.canTaskId !== null || au.canEmergency || au.canAdmin || au.canCameras) && (
            <button
              type="button"
              onClick={() => triggerPlayerAmongUsAction("task")}
              className="rounded-xl bg-cyan-400 px-3.5 py-2 font-black text-black shadow active:scale-95"
            >
              {au.canFixSabotageSlot ? "🔧 [F] Repair Sabotage" : au.canEmergency ? `🚨 [F] Call Meeting (${au.meetingsLeft} left)` : au.canAdmin ? "🗺 [F] Admin Table" : au.canCameras ? "📷 [F] Security Cams" : "⚙ [F] Open Task"}
            </button>
          )}

          {au.canReportBodyId !== null && (
            <button
              type="button"
              onClick={() => triggerPlayerAmongUsAction("report")}
              className="animate-bounce rounded-xl bg-amber-400 px-3.5 py-2 font-black text-black shadow active:scale-95"
            >
              📢 [R] Report Body
            </button>
          )}

          {au.team === "impostor" && au.alive && (
            <>
              <button
                type="button"
                disabled={au.killGraceLeft > 0 || au.killCd > 0 || au.canKillId === null || au.abilityActiveLeft > 0}
                onClick={() => triggerPlayerAmongUsAction("kill")}
                className="rounded-xl bg-rose-500 px-3.5 py-2 font-black text-white shadow disabled:opacity-40 active:scale-95"
              >
                🗡 [Q / Click] Kill{" "}
                {au.killGraceLeft > 0
                  ? `(Grace ${Math.ceil(au.killGraceLeft)}s)`
                  : au.killCd > 0
                    ? `(${Math.ceil(au.killCd)}s)`
                    : ""}
              </button>
              <button
                type="button"
                onClick={() => triggerPlayerAmongUsAction("emergency")}
                className="rounded-xl border border-rose-400/60 bg-rose-950 px-3.5 py-2 font-black text-rose-200 active:scale-95"
              >
                💣 [B] Sabotage
              </button>
            </>
          )}

          {(au.team === "impostor" || au.role === "engineer") && au.alive && au.canVentId !== null && (
            <>
              <button
                type="button"
                disabled={au.ventCd > 0}
                onClick={() => triggerPlayerAmongUsAction("vent")}
                className="rounded-xl bg-slate-700 px-3.5 py-2 font-black text-cyan-200 disabled:opacity-40 active:scale-95"
              >
                🕳 [V] {au.ventInside ? `Exit Vent (${Math.ceil(au.ventStayLeft)}s)` : au.ventCd > 0 ? `Vent (${Math.ceil(au.ventCd)}s)` : "Vent"}
              </button>
              {au.ventInside &&
                (amongUsRuntime.vents[au.canVentId]?.links ?? []).map((linkId, idx) => (
                  <button
                    key={linkId}
                    type="button"
                    onClick={() => triggerPlayerAmongUsAction("vent", linkId)}
                    className="rounded-xl border border-cyan-400 bg-cyan-950 px-2.5 py-2 text-[11px] font-black text-cyan-200"
                  >
                    [{idx + 1}] → {amongUsRuntime.vents[linkId]?.room}
                  </button>
                ))}
            </>
          )}

          {(au.role === "scientist" ||
            au.role === "shapeshifter" ||
            au.role === "phantom" ||
            au.role === "tracker" ||
            au.role === "detective" ||
            au.role === "guardian_angel") && (
            <button
              type="button"
              disabled={au.abilityCd > 0 && au.role !== "scientist" && au.role !== "detective" && au.disguisedAs === null}
              onClick={() => triggerPlayerAmongUsAction("ability")}
              className="rounded-xl border border-white/30 px-3.5 py-2 font-black shadow disabled:opacity-40 active:scale-95"
              style={{ backgroundColor: roleInfo.color, color: "#020617" }}
            >
              ✨ {roleInfo.abilityName} {au.abilityCd > 0 && au.role !== "scientist" && au.role !== "detective" ? `(${Math.ceil(au.abilityCd)}s)` : ""}
            </button>
          )}
        </div>
      )}

      {/* Interactive Popups */}
      {au.popup?.type === "map" && <TacticalMapPopup au={au} />}
      {au.popup?.type === "task" && (
        <TaskMiniPopup taskId={au.popup.taskId} kind={au.popup.kind} label={au.popup.label} room={au.popup.room} />
      )}

      {au.popup?.type === "sabotage" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="w-[min(460px,95vw)] rounded-2xl border-2 border-rose-500 bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <div className="text-lg font-black text-rose-400">💣 IMPOSTOR SABOTAGE TABLET</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-black">✕ Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button type="button" disabled={!!au.sabotage || au.sabotageCd > 0} onClick={() => triggerSabotage("lights", true)} className="rounded-xl border border-amber-400/60 bg-amber-950/60 p-3 font-black disabled:opacity-40 hover:bg-amber-900/70">
                💡 LIGHTS OUT<div className="mt-1 text-[10px] font-normal text-amber-200">Cuts Crew Vision</div>
              </button>
              <button type="button" disabled={!!au.sabotage || au.sabotageCd > 0} onClick={() => triggerSabotage("reactor", true)} className="rounded-xl border border-rose-400/60 bg-rose-950/60 p-3 font-black disabled:opacity-40 hover:bg-rose-900/70">
                ☢️ REACTOR MELTDOWN<div className="mt-1 text-[10px] font-normal text-rose-200">40s Dual-Pad Crisis</div>
              </button>
              <button type="button" disabled={!!au.sabotage || au.sabotageCd > 0} onClick={() => triggerSabotage("o2", true)} className="rounded-xl border border-sky-400/60 bg-sky-950/60 p-3 font-black disabled:opacity-40 hover:bg-sky-900/70">
                💨 O2 DEPLETION<div className="mt-1 text-[10px] font-normal text-sky-200">O2 + Admin Split Fix</div>
              </button>
              <button type="button" disabled={!!au.sabotage || au.sabotageCd > 0} onClick={() => triggerSabotage("comms", true)} className="rounded-xl border border-purple-400/60 bg-purple-950/60 p-3 font-black disabled:opacity-40 hover:bg-purple-900/70">
                📡 COMMS JAM<div className="mt-1 text-[10px] font-normal text-purple-200">Disables Cams & Admin</div>
              </button>
            </div>
            <button type="button" disabled={au.doorCd > 0} onClick={() => triggerSabotage("doors", true)} className="mt-3 w-full rounded-xl border border-red-500 bg-red-600/35 py-2.5 text-xs font-black text-red-100 disabled:opacity-40">
              🚪 SLAM BLAST DOORS (10s) {au.doorCd > 0 ? `· ${Math.ceil(au.doorCd)}s` : ""}
            </button>
          </div>
        </div>
      )}

      {au.popup?.type === "morph" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-[min(460px,95vw)] rounded-2xl border-2 border-fuchsia-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-fuchsia-300">🎭 SHAPESHIFTER DISGUISE WHEEL</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {au.vitals
                .filter((v) => v.alive && v.id !== 0)
                .slice(0, 120)
                .map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => morphPlayerAs(v.id)}
                    className="flex items-center gap-2 rounded-xl border border-white/20 bg-slate-900 p-2.5 text-xs font-black hover:border-fuchsia-400"
                  >
                    <LiteCrewBadge colorHex={v.colorHex} size={18} />
                    <span>{v.colorName}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {au.popup?.type === "vitals" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-[min(480px,95vw)] rounded-2xl border-2 border-emerald-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-emerald-300">💓 SCIENTIST PORTABLE VITALS</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto pr-1 text-xs sm:grid-cols-3">
              {au.vitals.slice(0, 150).map((v) => (
                <div
                  key={v.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 font-bold ${
                    v.alive ? "border-emerald-400/40 bg-emerald-950/30" : "border-rose-500/60 bg-rose-950/50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <LiteCrewBadge colorHex={v.colorHex} dead={!v.alive} size={16} />
                    <span className={impPartnerIds.has(v.id) ? "font-black text-red-400" : ""}>{v.colorName}</span>
                  </span>
                  <span className={v.alive ? "text-emerald-300" : "text-rose-400"}>
                    {v.alive ? "OK" : v.recentlyDead ? "RECENT DEAD!" : "DEAD"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {au.popup?.type === "admin" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-[min(540px,95vw)] rounded-2xl border-2 border-cyan-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-cyan-300">🗺 ADMIN ROOM TRACKER</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {au.adminRooms.map((r) => (
                <div key={r.name} className={`rounded-lg border p-2.5 ${r.hasDead ? "border-rose-400 bg-rose-950/40" : r.count > 0 ? "border-cyan-400/60 bg-cyan-950/35" : "border-white/10 bg-slate-900"}`}>
                  <div className="font-black text-slate-200">{r.name}</div>
                  <div className="mt-1 text-lg font-black text-cyan-300">
                    {r.count} 👤 {r.hasDead ? "💀" : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {au.popup?.type === "cameras" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-[min(480px,95vw)] rounded-2xl border-2 border-sky-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-sky-300">📷 SECURITY SURVEILLANCE</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            {(() => {
              const idx = au.popup.camIdx;
              const cam = au.cameras[idx] ?? au.cameras[0];
              if (!cam) return null;
              return (
                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-400/40 bg-black p-4">
                    <div className="flex items-center justify-between text-xs font-black text-rose-400">
                      <span>● REC · CAM {idx + 1}</span>
                      <span className="text-sky-300">{cam.name}</span>
                    </div>
                    <div className="mt-3 min-h-[76px] space-y-1.5">
                      {cam.occupants.length === 0 ? (
                        <div className="text-center text-xs text-slate-500">No movement detected on feed...</div>
                      ) : (
                        cam.occupants.map((o, i) => (
                          <div key={i} className="flex items-center gap-2 rounded bg-slate-900 px-3 py-1.5 text-xs font-black">
                            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: o.colorHex }} />
                            <span>{o.name} spotted on camera!</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {au.cameras.map((c, ci) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => triggerPlayerAmongUsAction("cam_switch", ci)}
                        className={`rounded-lg py-2 text-xs font-black ${ci === idx ? "bg-sky-400 text-black" : "bg-slate-800 text-slate-200"}`}
                      >
                        CAM {ci + 1}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {au.popup?.type === "forensics" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-[min(420px,95vw)] rounded-2xl border-2 border-blue-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-blue-300">🔍 DETECTIVE FORENSIC SCAN</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="space-y-2 text-xs">
              <div>Victim: <span className="font-black" style={{ color: au.popup.report.colorHex }}>{au.popup.report.victimName}</span> in <span className="font-bold">{au.popup.report.room}</span></div>
              <div>Time Since Death: <span className="font-black text-amber-300">~{au.popup.report.ageSec} seconds ago</span></div>
              <div className="rounded bg-rose-950/50 p-2 text-rose-200">{au.popup.report.killerHint}</div>
              <div>Recent Room Visitors: <span className="font-bold text-cyan-200">{au.popup.report.visitors.join(", ") || "None logged"}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Meeting & Staggered Realistic Voting Tablet */}
      {au.meeting && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm">
          <div className="w-[min(820px,96vw)] max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-slate-500 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
              <div className="flex items-center gap-3">
                <CrewmateIcon colorHex={au.meeting.bodyColorHex ?? au.meeting.callerColorHex} dead={au.meeting.reason === "body"} size={30} />
                <div>
                  <div className="text-lg font-black uppercase tracking-wider text-rose-400">
                    {au.meeting.reason === "body" ? `💀 DEAD BODY FOUND · ${au.meeting.bodyColorName} in ${au.meeting.bodyRoom}` : "🚨 EMERGENCY MEETING"}
                  </div>
                  <div className="text-xs text-slate-300">Reported by {au.meeting.callerName}</div>
                </div>
              </div>
              <div className={`rounded-xl border px-3.5 py-1.5 text-sm font-black ${
                au.meeting.discussionLeft > 0 ? "border-cyan-400/70 bg-cyan-950/60 text-cyan-200" : "border-amber-400/70 bg-amber-950/60 text-amber-300"
              }`}>
                {au.meeting.phase === "results"
                  ? "🚀 RESOLVING..."
                  : au.meeting.discussionLeft > 0
                    ? `💬 DISCUSSION: ${au.meeting.discussionLeft}s`
                    : `🗳 VOTING: ${au.meeting.timer}s`}
              </div>
            </div>

            {au.meeting.ejectText && (
              <div className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-950/75 p-4 text-center text-lg font-black text-amber-200 shadow-lg">
                {au.meeting.ejectText}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                    {au.meeting.discussionLeft > 0 ? "Voting Unlocks After Discussion" : "Select Suspect or Skip Vote"}
                  </div>
                  {au.team === "impostor" && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-red-400">
                      🔴 Red = Impostor
                    </span>
                  )}
                </div>
                {au.meeting.participants.length > 20 && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={participantFilter}
                      onChange={(e) => setParticipantFilter(e.target.value)}
                      placeholder={`Search ${au.meeting.participants.length} colors...`}
                      className="flex-1 rounded-lg border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] text-white outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => setAliveOnlyFilter((v) => !v)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-black ${
                        aliveOnlyFilter ? "border-emerald-400 bg-emerald-500/25 text-emerald-200" : "border-white/15 bg-slate-800 text-slate-300"
                      }`}
                    >
                      Alive Only
                    </button>
                  </div>
                )}
                {(() => {
                  const mtg = au.meeting!;
                  const q = participantFilter.trim().toLowerCase();
                  const filteredPts = mtg.participants
                    .filter((pt) => (!aliveOnlyFilter || pt.alive) && (!q || pt.name.toLowerCase().includes(q)))
                    .slice(0, 120);
                  const useLite = mtg.participants.length > 50;
                  const votersByTarget = new Map<number, typeof mtg.participants>();
                  if (mtg.phase === "results") {
                    for (const v of mtg.participants) {
                      if (v.votedFor !== null && v.votedFor >= 0) {
                        let arr = votersByTarget.get(v.votedFor);
                        if (!arr) { arr = []; votersByTarget.set(v.votedFor, arr); }
                        arr.push(v);
                      }
                    }
                  }
                  return (
                    <>
                      <div className="grid max-h-[38vh] grid-cols-2 gap-2 overflow-y-auto pr-1">
                        {filteredPts.map((pt) => {
                          const isVoted = mtg.playerVoted === pt.id;
                          const isImpRed = impPartnerIds.has(pt.id);
                          const votersList = votersByTarget.get(pt.id) ?? [];
                          return (
                            <button
                              key={pt.id}
                              type="button"
                              disabled={!pt.alive || !au.alive || mtg.phase !== "voting" || mtg.discussionLeft > 0 || mtg.playerVoted !== null}
                              onClick={() => castAmongUsVote(0, pt.id)}
                              className={`flex flex-col gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-all ${
                                !pt.alive
                                  ? "border-white/10 bg-slate-950/40 opacity-45 line-through"
                                  : isVoted
                                    ? "border-emerald-400 bg-emerald-500/25 shadow"
                                    : isImpRed
                                      ? "border-rose-500/70 bg-rose-950/35 hover:border-red-400"
                                      : "border-white/20 bg-slate-900 hover:border-sky-400"
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-1">
                                <span className="flex items-center gap-2 truncate">
                                  {useLite ? (
                                    <LiteCrewBadge colorHex={pt.colorHex} dead={!pt.alive} size={17} />
                                  ) : (
                                    <CrewmateIcon colorHex={pt.colorHex} dead={!pt.alive} size={20} />
                                  )}
                                  <span className={`truncate ${isImpRed ? "font-black text-red-400" : ""}`}>
                                    {pt.name}
                                  </span>
                                </span>
                                <span className="flex items-center gap-1 text-[10px]">
                                  {pt.hasVoted && mtg.phase === "voting" && <span className="rounded bg-emerald-500/30 px-1.5 py-0.5 text-emerald-300">VOTED</span>}
                                  {votersList.length > 0 && <span className="font-black text-amber-300">{votersList.length} vote{votersList.length > 1 ? "s" : ""}</span>}
                                </span>
                              </div>
                              {votersList.length > 0 && (
                                <div className="flex max-h-14 flex-wrap items-center gap-1 overflow-y-auto border-t border-white/10 pt-1">
                                  {votersList.slice(0, 32).map((v) => (
                                    <span
                                      key={v.id}
                                      title={`${v.colorName} voted ${pt.colorName}`}
                                      className="inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-black"
                                      style={{ color: impPartnerIds.has(v.id) ? "#f87171" : v.colorHex }}
                                    >
                                      {useLite ? (
                                        <LiteCrewBadge colorHex={v.colorHex} size={11} />
                                      ) : (
                                        <CrewmateIcon colorHex={v.colorHex} size={13} />
                                      )}
                                      {v.colorName}
                                    </span>
                                  ))}
                                  {votersList.length > 32 && (
                                    <span className="text-[9px] font-bold text-slate-400">+{votersList.length - 32} more</span>
                                  )}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {mtg.participants.length > 120 && !q && (
                        <div className="text-[10px] text-slate-400">Showing 120 of {mtg.participants.length} — use Search above to find any color.</div>
                      )}
                    </>
                  );
                })()}
                {(() => {
                  const skipVoters = au.meeting.phase === "results"
                    ? au.meeting.participants.filter((v) => v.votedFor === -1)
                    : [];
                  return (
                    <div className="mt-1 space-y-1.5">
                      <button
                        type="button"
                        disabled={!au.alive || au.meeting.phase !== "voting" || au.meeting.discussionLeft > 0 || au.meeting.playerVoted !== null}
                        onClick={() => castAmongUsVote(0, -1)}
                        className="w-full rounded-xl border border-slate-500 bg-slate-800 py-2.5 text-xs font-black text-slate-200 disabled:opacity-40 hover:bg-slate-700"
                      >
                        ⏭ SKIP VOTE {au.meeting.playerVoted === -1 ? "(LOCKED)" : ""}{skipVoters.length > 0 ? ` · ${skipVoters.length} Skipped` : ""}
                      </button>
                      {skipVoters.length > 0 && (
                        <div className="flex max-h-14 flex-wrap items-center gap-1 overflow-y-auto rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5">
                          <span className="text-[10px] font-bold text-slate-400 mr-1">Skipped:</span>
                          {skipVoters.slice(0, 40).map((v) => (
                            <span
                              key={v.id}
                              className="inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-black"
                              style={{ color: impPartnerIds.has(v.id) ? "#f87171" : v.colorHex }}
                            >
                              <LiteCrewBadge colorHex={v.colorHex} size={11} />
                              {v.colorName}
                            </span>
                          ))}
                          {skipVoters.length > 40 && (
                            <span className="text-[9px] font-bold text-slate-400">+{skipVoters.length - 40} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-col rounded-xl border border-white/15 bg-slate-900/90 p-3">
                <div className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-cyan-300">💬 Meeting Chat &amp; Clues</div>
                <div className="max-h-60 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {au.meeting.chat.map((c) => (
                    <div key={c.id} className="rounded-lg bg-black/45 px-3 py-1.5">
                      <span className="font-black" style={{ color: c.colorHex }}>{c.sender}: </span>
                      <span className="text-slate-200">{c.text}</span>
                    </div>
                  ))}
                </div>
                {au.alive && au.meeting.phase === "voting" && (
                  <div className="mt-2 space-y-2">
                    <form
                      className="flex gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendPlayerMeetingChat(chatDraft);
                        setChatDraft("");
                      }}
                    >
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        placeholder="Type message or use Quick Chat below..."
                        className="flex-1 rounded-lg border border-white/20 bg-black/60 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={() => setQuickOpen((v) => !v)}
                        title="Toggle Quick Chat Menus"
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-black transition-all ${
                          quickOpen ? "border-amber-400 bg-amber-500/25 text-amber-200" : "border-white/20 bg-slate-800 text-slate-300"
                        }`}
                      >
                        ⚡ Quick
                      </button>
                      <button type="submit" className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-black text-black">
                        Send
                      </button>
                    </form>

                    {quickOpen && (() => {
                      const mtg = au.meeting;
                      if (!mtg) return null;
                      const aliveBots = mtg.participants.filter((pt) => pt.alive && pt.id !== 0);
                      const validColor = aliveBots.some((b) => b.colorName === qcColor) ? qcColor : (aliveBots[0]?.colorName ?? "Red");
                      const namedRooms = amongUsRuntime.rooms.filter((r) => !r.id.includes("hall")).map((r) => r.name);
                      const validRoom = namedRooms.includes(qcRoom) ? qcRoom : (mtg.bodyRoom ?? namedRooms[0] ?? "Cafeteria");
                      const victim = mtg.bodyColorName ?? "them";

                      const tabs: { id: typeof quickTab; label: string }[] = [
                        { id: "remarks", label: "⚡ Remarks" },
                        { id: "accuse", label: "🚨 Accuse" },
                        { id: "location", label: "📍 Room" },
                        { id: "ask", label: "❓ Ask" },
                        { id: "defense", label: "🛡 Crew" },
                      ];

                      const phrases: Record<typeof quickTab, string[]> = {
                        remarks: [
                          "Where?",
                          "Who?",
                          "Self report!",
                          "Skip vote",
                          "Any sus?",
                          "Check Vitals!",
                          "Check Cams / Admin",
                          "Not me! I'm innocent",
                        ],
                        accuse: [
                          `${validColor} is sus!`,
                          `Vote ${validColor}!`,
                          `I saw ${validColor} vent!`,
                          `I saw ${validColor} kill!`,
                          `${validColor} chased me!`,
                          `${validColor} faked tasks!`,
                          `${validColor} is lying!`,
                          `If not ${validColor}, vote me`,
                        ],
                        location: [
                          `I was in ${validRoom}`,
                          `I saw ${validColor} in ${validRoom}`,
                          `Who was in ${validRoom}?`,
                          `Body was in ${validRoom}`,
                        ],
                        ask: [
                          "Where was the body?",
                          `Where is ${validColor}?`,
                          `Who saw ${validColor}?`,
                          `Can anyone vouch for ${validColor}?`,
                          `When did ${victim} die?`,
                          "Who are we voting?",
                        ],
                        defense: [
                          `${validColor} is clear!`,
                          `I trust ${validColor}`,
                          `Me and ${validColor} were together`,
                          "I did visual task (Scan / Asteroids)",
                          "Why me?",
                          `Check ${validRoom} — I'm clear!`,
                        ],
                      };

                      const showColors = quickTab !== "remarks";
                      const showRooms = quickTab === "location" || quickTab === "defense";

                      return (
                        <div className="rounded-xl border border-cyan-500/30 bg-slate-950/85 p-2 space-y-2">
                          <div className="flex flex-wrap gap-1">
                            {tabs.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setQuickTab(t.id)}
                                className={`rounded-md px-2 py-1 text-[10px] font-black transition-all ${
                                  quickTab === t.id ? "bg-cyan-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>

                          {showColors && aliveBots.length > 0 && (
                            <div className="flex max-h-20 flex-wrap items-center gap-1 overflow-y-auto border-t border-white/10 pt-1.5">
                              <span className="text-[9px] font-black uppercase text-slate-400 mr-0.5">Player:</span>
                              {aliveBots.slice(0, 80).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => setQcColor(b.colorName)}
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black border ${
                                    validColor === b.colorName ? "border-white bg-white/15" : "border-white/10 bg-black/40 opacity-75 hover:opacity-100"
                                  }`}
                                  style={{ color: impPartnerIds.has(b.id) ? "#f87171" : b.colorHex }}
                                >
                                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.colorHex }} />
                                  {b.colorName}
                                </button>
                              ))}
                            </div>
                          )}

                          {showRooms && namedRooms.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 border-t border-white/10 pt-1.5">
                              <span className="text-[9px] font-black uppercase text-slate-400 mr-0.5">Room:</span>
                              {namedRooms.map((rn) => (
                                <button
                                  key={rn}
                                  type="button"
                                  onClick={() => setQcRoom(rn)}
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold border ${
                                    validRoom === rn
                                      ? "border-amber-400 bg-amber-500/25 text-amber-200"
                                      : "border-white/10 bg-black/40 text-slate-300 hover:bg-slate-800"
                                  }`}
                                >
                                  {rn === au.meeting?.bodyRoom ? `💀 ${rn}` : rn}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5">
                            {phrases[quickTab].map((msg) => (
                              <button
                                key={msg}
                                type="button"
                                onClick={() => sendPlayerMeetingChat(msg)}
                                className="truncate rounded-lg border border-white/15 bg-slate-800/90 px-2 py-1.5 text-left text-[10px] font-bold text-slate-100 hover:border-cyan-400 hover:bg-cyan-950/70"
                                title={msg}
                              >
                                {msg}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
