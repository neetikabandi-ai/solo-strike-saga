import { useEffect, useMemo, useState } from "react";
import {
  amongUsRuntime,
  castAmongUsVote,
  closeAmongUsPopup,
  completePlayerTask,
  morphPlayerAs,
  sendPlayerMeetingChat,
  triggerPlayerAmongUsAction,
  triggerSabotage,
} from "../lib/amongus";
import { AMONGUS_ROLE_INFO, type AmongUsHudState, useGameStore } from "../store/useGameStore";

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
  // 1. Wires state
  const wireCols = useMemo(() => ["#ef4444", "#3b82f6", "#eab308", "#ec4899"], []);
  const rightOrder = useMemo(() => [2, 0, 3, 1], []);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);

  // 2. Reactor sequence
  const [seqStep, setSeqStep] = useState(0);

  // 3. Upload / Medbay bar
  const [pct, setPct] = useState(0);
  const [running, setRunning] = useState(false);

  // 4. Asteroids / Filter / Shields clicks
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
    }, 95);
    return () => window.clearInterval(iv);
  }, [running, taskId]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-[min(460px,95vw)] rounded-2xl border-2 border-cyan-400/80 bg-slate-950 p-5 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">{room}</div>
            <div className="text-lg font-black">{label}</div>
          </div>
          <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20">
            ✕ Close
          </button>
        </div>

        {kind === "wires" && (
          <div className="space-y-2">
            <div className="text-xs text-slate-300">Click a left wire color, then click the matching color on the right ({matched.length}/4):</div>
            <div className="grid grid-cols-2 gap-6 py-2">
              <div className="space-y-2">
                {wireCols.map((col, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={matched.includes(idx)}
                    onClick={() => setSelectedLeft(idx)}
                    className={`flex h-9 w-full items-center justify-between rounded border-2 px-3 text-xs font-black ${
                      matched.includes(idx) ? "border-emerald-400 opacity-50" : selectedLeft === idx ? "border-white scale-105" : "border-white/25"
                    }`}
                    style={{ backgroundColor: col }}
                  >
                    <span>WIRE {idx + 1}</span>
                    {matched.includes(idx) && <span>✓</span>}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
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
                        if (next.length >= 4) completePlayerTask(taskId);
                      } else {
                        setSelectedLeft(null);
                      }
                    }}
                    className={`flex h-9 w-full items-center justify-between rounded border-2 px-3 text-xs font-black ${
                      matched.includes(origIdx) ? "border-emerald-400 opacity-50" : "border-white/25 hover:border-white"
                    }`}
                    style={{ backgroundColor: wireCols[origIdx] }}
                  >
                    <span>PORT {posIdx + 1}</span>
                    {matched.includes(origIdx) && <span>✓</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {kind === "reactor_seq" && (
          <div className="space-y-3 text-center">
            <div className="text-xs text-slate-300">Tap nodes in exact sequence: <span className="font-black text-cyan-300">1 → 2 → 3 → 4 → 5</span> ({seqStep}/5)</div>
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
                  className={`h-14 rounded-lg border-2 text-lg font-black transition-all ${
                    num <= seqStep
                      ? "border-emerald-400 bg-emerald-500/40 text-emerald-200"
                      : num === seqStep + 1
                        ? "animate-pulse border-cyan-300 bg-cyan-500/30 text-white"
                        : "border-white/20 bg-slate-800 text-slate-300"
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>
        )}

        {(kind === "upload" || kind === "medbay") && (
          <div className="space-y-3 text-center">
            <div className="text-xs text-slate-300">
              {kind === "medbay" ? "Stand still on the Medbay Bio-Scanner (visible to witnesses!)" : "Transferring encrypted ship telemetry packets..."}
            </div>
            <div className="h-6 overflow-hidden rounded-full border border-white/20 bg-slate-900">
              <div className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-sm font-black text-cyan-300">{pct}%</div>
            {!running && (
              <button
                type="button"
                onClick={() => setRunning(true)}
                className="w-full rounded-lg bg-cyan-400 py-2.5 text-sm font-black text-black hover:bg-cyan-300"
              >
                {kind === "medbay" ? "🧬 START BIOMETRIC SCAN" : "📡 START DATA TRANSFER"}
              </button>
            )}
          </div>
        )}

        {kind === "asteroids" && (
          <div className="space-y-2 text-center">
            <div className="text-xs text-slate-300">Blast all 5 incoming Asteroids ({hits.length}/5):</div>
            <div className="relative h-44 w-full overflow-hidden rounded-xl border border-emerald-400/50 bg-slate-900">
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
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-300 bg-amber-700 px-3 py-2 text-xs font-black shadow-lg hover:scale-110"
                  >
                    ☄️ HIT
                  </button>
                ),
              )}
            </div>
          </div>
        )}

        {kind === "shields" && (
          <div className="space-y-3 text-center">
            <div className="text-xs text-slate-300">Tap all 4 Offline Red Shield Cores ({hits.length}/4):</div>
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
                  className={`h-14 rounded-xl border-2 text-xs font-black ${
                    hits.includes(id) ? "border-cyan-300 bg-cyan-500/35 text-cyan-200" : "border-rose-400 bg-rose-500/35 text-rose-200"
                  }`}
                >
                  {hits.includes(id) ? "🛡 ONLINE" : "⚠ OFFLINE CORE"}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === "filter" && (
          <div className="space-y-3 text-center">
            <div className="text-xs text-slate-300">Align the Engine / Filter Output Gauge into the Green Zone (45% - 55%):</div>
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
            <div className={`text-lg font-black ${sliderVal >= 45 && sliderVal <= 55 ? "text-emerald-300" : "text-amber-300"}`}>
              Output: {sliderVal}% (Target: 50%)
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AmongUsOverlay({ au }: { au: AmongUsHudState }) {
  const [chatDraft, setChatDraft] = useState("");
  const s = useGameStore.getState();

  const roleInfo = AMONGUS_ROLE_INFO[au.role];

  return (
    <>
      {/* Top Role Splash Banner */}
      {au.roleBannerLeft > 0 && !au.meeting && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-30 w-[min(460px,92vw)] -translate-x-1/2 rounded-2xl border-2 bg-slate-950/92 p-4 text-center shadow-2xl backdrop-blur-xs" style={{ borderColor: roleInfo.color }}>
          <div className="text-xs font-black uppercase tracking-widest text-slate-400">YOUR SECRET ROLE</div>
          <div className="mt-1 text-3xl font-black uppercase tracking-wider" style={{ color: roleInfo.color }}>
            {roleInfo.name}
          </div>
          <div className="mt-1 text-xs text-slate-200">{roleInfo.desc}</div>
        </div>
      )}

      {/* Top Task Bar + Role Badge + Sabotage Alert */}
      <div className="pointer-events-none fixed left-1/2 top-2 z-20 flex w-[min(560px,94vw)] -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex w-full items-center gap-3 rounded-xl border border-white/15 bg-slate-950/88 px-3 py-2 text-xs text-white shadow-lg">
          <div className="flex items-center gap-1.5 font-black uppercase" style={{ color: roleInfo.color }}>
            <span className="inline-block h-3 w-3 rounded-full border border-white/60" style={{ backgroundColor: au.playerColorHex }} />
            <span>{roleInfo.name}</span>
          </div>
          <div className="flex-1">
            <div className="mb-0.5 flex justify-between text-[10px] font-bold text-slate-300">
              <span>{au.commsJammed ? "📡 COMMS JAMMED" : `SHIP TASKS (${au.globalTasksDone}/${au.globalTasksTotal})`}</span>
              <span>{au.crewAliveCount} Crew · {au.impostorAliveCount} Imp</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${au.commsJammed ? 0 : Math.min(100, (au.globalTasksDone / Math.max(1, au.globalTasksTotal)) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {au.sabotage && (
          <div className="w-full animate-pulse rounded-lg border-2 border-rose-500 bg-rose-950/90 px-3 py-1.5 text-center text-xs font-black text-rose-200 shadow-lg">
            {au.sabotage.label}
            {au.sabotage.kind === "reactor" || au.sabotage.kind === "o2"
              ? ` · ${Math.ceil(au.sabotage.timer)}s LEFT! (Pad A: ${au.sabotage.fixA ? "✓" : "○"} | Pad B: ${au.sabotage.fixB ? "✓" : "○"})`
              : ""}
          </div>
        )}

        {au.trackedTarget && (
          <div className="rounded-lg border border-lime-400/70 bg-slate-950/90 px-3 py-1 text-xs font-bold text-lime-200">
            📍 Tracker Target: <span style={{ color: au.trackedTarget.colorHex }}>{au.trackedTarget.name}</span> · {au.trackedTarget.room} ({au.trackedTarget.dist}m · {au.trackedTarget.left}s)
          </div>
        )}

        {au.disguisedAs && (
          <div className="rounded-lg border border-fuchsia-400/80 bg-fuchsia-950/85 px-3 py-1 text-xs font-black text-fuchsia-200">
            🎭 MORPHED AS {au.disguisedAs.name} ({Math.ceil(au.abilityActiveLeft)}s) · Press [T] to Unshift
          </div>
        )}

        {au.bodies.some((b) => b.noisemakerLeft > 0) && (
          <div className="rounded-lg border border-amber-400 bg-amber-950/85 px-3 py-1 text-xs font-black text-amber-200">
            📢 NOISEMAKER SIREN ACTIVE IN {au.bodies.find((b) => b.noisemakerLeft > 0)?.room.toUpperCase()}!
          </div>
        )}
      </div>

      {/* Left Task Checklist Card */}
      <div className="pointer-events-none fixed left-3 top-20 z-20 hidden w-56 rounded-xl border border-white/15 bg-slate-950/85 p-2.5 text-xs text-white sm:block">
        <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-300">
          {au.team === "impostor" ? "🕵️ Fake Tasks & Objectives" : "📋 Your Tasks"}
        </div>
        <div className="space-y-1">
          {au.tasks.map((t) => (
            <div key={t.id} className={`flex items-center justify-between text-[11px] font-semibold ${t.done ? "text-emerald-400 line-through" : "text-slate-200"}`}>
              <span>{t.done ? "✓" : "○"} {t.label}</span>
              <span className="text-[9px] text-slate-400">{t.room}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Interactive Role Action Bar (Clickable + Keyboard Hotkeys!) */}
      {!au.meeting && !au.popup && (
        <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-slate-950/90 px-3 py-2 text-xs text-white shadow-2xl">
          {(au.canFixSabotageSlot !== null || au.canTaskId !== null || au.canEmergency || au.canAdmin || au.canCameras) && (
            <button
              type="button"
              onClick={() => triggerPlayerAmongUsAction("task")}
              className="rounded-lg bg-cyan-400 px-3 py-2 font-black text-black active:scale-95"
            >
              {au.canFixSabotageSlot ? "🔧 [F] Repair" : au.canEmergency ? "🚨 [F] Meeting" : au.canAdmin ? "🗺 [F] Admin" : au.canCameras ? "📷 [F] Cams" : "⚙ [F] Use Task"}
            </button>
          )}

          {au.canReportBodyId !== null && (
            <button
              type="button"
              onClick={() => triggerPlayerAmongUsAction("report")}
              className="animate-bounce rounded-lg bg-amber-400 px-3 py-2 font-black text-black active:scale-95"
            >
              📢 [R] Report Body
            </button>
          )}

          {au.team === "impostor" && au.alive && (
            <>
              <button
                type="button"
                disabled={au.killCd > 0 || au.canKillId === null || au.abilityActiveLeft > 0}
                onClick={() => triggerPlayerAmongUsAction("kill")}
                className="rounded-lg bg-rose-500 px-3 py-2 font-black text-white disabled:opacity-40 active:scale-95"
              >
                🗡 [Q] Kill {au.killCd > 0 ? `(${Math.ceil(au.killCd)}s)` : ""}
              </button>
              <button
                type="button"
                onClick={() => triggerPlayerAmongUsAction("emergency")}
                className="rounded-lg border border-rose-400/60 bg-rose-950 px-3 py-2 font-black text-rose-200 active:scale-95"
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
                className="rounded-lg bg-slate-700 px-3 py-2 font-black text-cyan-200 disabled:opacity-40 active:scale-95"
              >
                🕳 [V] {au.ventInside ? `Exit Vent (${Math.ceil(au.ventStayLeft)}s)` : au.ventCd > 0 ? `Vent (${Math.ceil(au.ventCd)}s)` : "Enter Vent"}
              </button>
              {au.ventInside &&
                (amongUsRuntime.vents[au.canVentId]?.links ?? []).map((linkId, idx) => (
                  <button
                    key={linkId}
                    type="button"
                    onClick={() => triggerPlayerAmongUsAction("vent", linkId)}
                    className="rounded-lg border border-cyan-400 bg-cyan-950 px-2.5 py-2 text-[11px] font-black text-cyan-200"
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
              className="rounded-lg border border-white/30 px-3 py-2 font-black text-white disabled:opacity-40 active:scale-95"
              style={{ backgroundColor: roleInfo.color, color: "#020617" }}
            >
              ✨ {roleInfo.abilityName} {au.abilityCd > 0 && au.role !== "scientist" && au.role !== "detective" ? `(${Math.ceil(au.abilityCd)}s)` : ""}
            </button>
          )}
        </div>
      )}

      {/* Task Mini-Popup */}
      {au.popup?.type === "task" && (
        <TaskMiniPopup taskId={au.popup.taskId} kind={au.popup.kind} label={au.popup.label} room={au.popup.room} />
      )}

      {/* Impostor Sabotage Tablet */}
      {au.popup?.type === "sabotage" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-[min(440px,95vw)] rounded-2xl border-2 border-rose-500 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-rose-400">💣 IMPOSTOR SABOTAGE TABLET</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                disabled={!!au.sabotage || au.sabotageCd > 0}
                onClick={() => triggerSabotage("lights", true)}
                className="rounded-xl border border-amber-400/60 bg-amber-950/60 p-3 font-black disabled:opacity-40 hover:bg-amber-900/70"
              >
                💡 LIGHTS OUT<div className="mt-1 text-[10px] font-normal text-amber-200">Blinds Crewmates</div>
              </button>
              <button
                type="button"
                disabled={!!au.sabotage || au.sabotageCd > 0}
                onClick={() => triggerSabotage("reactor", true)}
                className="rounded-xl border border-rose-400/60 bg-rose-950/60 p-3 font-black disabled:opacity-40 hover:bg-rose-900/70"
              >
                ☢️ REACTOR MELTDOWN<div className="mt-1 text-[10px] font-normal text-rose-200">40s Critical Timer</div>
              </button>
              <button
                type="button"
                disabled={!!au.sabotage || au.sabotageCd > 0}
                onClick={() => triggerSabotage("o2", true)}
                className="rounded-xl border border-sky-400/60 bg-sky-950/60 p-3 font-black disabled:opacity-40 hover:bg-sky-900/70"
              >
                💨 O2 DEPLETION<div className="mt-1 text-[10px] font-normal text-sky-200">Dual Filter Fix</div>
              </button>
              <button
                type="button"
                disabled={!!au.sabotage || au.sabotageCd > 0}
                onClick={() => triggerSabotage("comms", true)}
                className="rounded-xl border border-purple-400/60 bg-purple-950/60 p-3 font-black disabled:opacity-40 hover:bg-purple-900/70"
              >
                📡 COMMS JAM<div className="mt-1 text-[10px] font-normal text-purple-200">Hides Cams & Admin</div>
              </button>
            </div>
            <button
              type="button"
              disabled={au.doorCd > 0}
              onClick={() => triggerSabotage("doors", true)}
              className="mt-3 w-full rounded-xl border border-red-500 bg-red-600/30 py-2.5 text-xs font-black text-red-100 disabled:opacity-40"
            >
              🚪 SLAM CORRIDOR BLAST DOORS (10s) {au.doorCd > 0 ? `· ${Math.ceil(au.doorCd)}s` : ""}
            </button>
          </div>
        </div>
      )}

      {/* Shapeshifter Morph Wheel */}
      {au.popup?.type === "morph" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-[min(460px,95vw)] rounded-2xl border-2 border-fuchsia-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-fuchsia-300">🎭 SHAPESHIFTER DISGUISE WHEEL</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {au.vitals
                .filter((v) => v.alive && v.id !== 0)
                .map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => morphPlayerAs(v.id)}
                    className="flex items-center gap-2 rounded-xl border border-white/20 bg-slate-900 p-2.5 text-xs font-black hover:border-fuchsia-400"
                  >
                    <span className="h-4 w-4 rounded-full border border-white/60" style={{ backgroundColor: v.colorHex }} />
                    <span>{v.colorName}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Scientist Portable Vitals */}
      {au.popup?.type === "vitals" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-[min(480px,95vw)] rounded-2xl border-2 border-emerald-400 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-lg font-black text-emerald-300">💓 SCIENTIST PORTABLE VITALS</div>
              <button type="button" onClick={closeAmongUsPopup} className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold">✕ Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {au.vitals.map((v) => (
                <div
                  key={v.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 font-bold ${
                    v.alive ? "border-emerald-400/40 bg-emerald-950/30" : "border-rose-500/60 bg-rose-950/50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-full border border-white/50" style={{ backgroundColor: v.colorHex }} />
                    {v.colorName}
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

      {/* Admin Room-Occupancy Table */}
      {au.popup?.type === "admin" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-[min(520px,95vw)] rounded-2xl border-2 border-cyan-400 bg-slate-950 p-5 text-white shadow-2xl">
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

      {/* Security Cams Switcher */}
      {au.popup?.type === "cameras" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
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

      {/* Detective Forensic Report */}
      {au.popup?.type === "forensics" && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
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

      {/* Emergency Meeting & Voting Tablet */}
      {au.meeting && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 backdrop-blur-xs">
          <div className="w-[min(780px,96vw)] max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-sky-400 bg-slate-950 p-4 text-white shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div>
                <div className="text-lg font-black uppercase tracking-wider text-rose-400">
                  {au.meeting.reason === "body" ? `💀 DEAD BODY FOUND (${au.meeting.bodyColorName} in ${au.meeting.bodyRoom})` : "🚨 EMERGENCY MEETING"}
                </div>
                <div className="text-xs text-slate-300">Called by {au.meeting.callerName}</div>
              </div>
              <div className="rounded-xl border border-amber-400/60 bg-amber-950/60 px-3 py-1.5 text-sm font-black text-amber-300">
                {au.meeting.phase === "voting" ? `⏱ ${au.meeting.timer}s` : "EJECTING..."}
              </div>
            </div>

            {au.meeting.ejectText && (
              <div className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-950/70 p-4 text-center text-lg font-black text-amber-200">
                {au.meeting.ejectText}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Vote Cards */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">Cast Your Vote</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {au.meeting.participants.map((pt) => {
                    const isVoted = au.meeting?.playerVoted === pt.id;
                    const votersCount = au.meeting?.phase === "results"
                      ? au.meeting.participants.filter((v) => v.votedFor === pt.id).length
                      : 0;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        disabled={!pt.alive || !au.alive || au.meeting?.phase !== "voting" || au.meeting?.playerVoted !== null}
                        onClick={() => castAmongUsVote(0, pt.id)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-bold transition-all ${
                          !pt.alive
                            ? "border-white/10 bg-slate-900/40 opacity-45 line-through"
                            : isVoted
                              ? "border-emerald-400 bg-emerald-500/25"
                              : "border-white/20 bg-slate-900 hover:border-sky-400"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/60" style={{ backgroundColor: pt.colorHex }} />
                          <span className="truncate">{pt.name}</span>
                        </span>
                        <span className="text-[10px] text-emerald-300">
                          {pt.hasVoted ? "✓" : ""} {votersCount > 0 ? `(${votersCount})` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={!au.alive || au.meeting.phase !== "voting" || au.meeting.playerVoted !== null}
                  onClick={() => castAmongUsVote(0, -1)}
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-slate-800 py-2 text-xs font-black text-slate-200 disabled:opacity-40 hover:bg-slate-700"
                >
                  ⏭ SKIP VOTE {au.meeting.playerVoted === -1 ? "(LOCKED)" : ""}
                </button>
              </div>

              {/* AI Testimony Chat */}
              <div className="flex flex-col rounded-xl border border-white/15 bg-slate-900/80 p-2.5">
                <div className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-cyan-300">💬 Meeting Chat & Alibis</div>
                <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs max-h-56">
                  {au.meeting.chat.map((c) => (
                    <div key={c.id} className="rounded bg-black/40 px-2.5 py-1.5">
                      <span className="font-black" style={{ color: c.colorHex }}>{c.sender}: </span>
                      <span className="text-slate-200">{c.text}</span>
                    </div>
                  ))}
                </div>
                {au.alive && au.meeting.phase === "voting" && (
                  <form
                    className="mt-2 flex gap-1.5"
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
                      placeholder="Send alibi or suspect..."
                      className="flex-1 rounded-lg border border-white/20 bg-black/60 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                    />
                    <button type="submit" className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-black text-black">
                      Send
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
  void s;
}
