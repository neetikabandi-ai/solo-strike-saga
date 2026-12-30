import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { runtime, spawnSupplyDrop, triggerCosmicStormEvent } from "../lib/runtime";
import { getStartZone, START_ZONE, STORM_DPS, useGameStore } from "../store/useGameStore";

/** Minimum final safe-zone radius so the storm never finishes closing the entire map. */
export const MIN_FINAL_ZONE_RADIUS = 38;

const CLASSIC_STAGES = [
  { wait: 25, shrink: 20, nextR: 520 },
  { wait: 20, shrink: 18, nextR: 320 },
  { wait: 18, shrink: 16, nextR: 180 },
  { wait: 15, shrink: 14, nextR: 95 },
  { wait: 14, shrink: 12, nextR: MIN_FINAL_ZONE_RADIUS },
];

const MEGA_STAGES = [
  { wait: 24, shrink: 22, nextR: 1700 },
  { wait: 20, shrink: 20, nextR: 1050 },
  { wait: 18, shrink: 18, nextR: 580 },
  { wait: 16, shrink: 16, nextR: 290 },
  { wait: 15, shrink: 14, nextR: 130 },
  { wait: 14, shrink: 14, nextR: MIN_FINAL_ZONE_RADIUS },
];

function stagesFor() {
  return useGameStore.getState().mapId === "mega" ? MEGA_STAGES : CLASSIC_STAGES;
}

function nextTarget(cx: number, cz: number, r: number, nextR: number) {
  const maxShift = Math.max(0, r - nextR - 10);
  const a = Math.random() * Math.PI * 2;
  const d = Math.random() * maxShift * 0.65;
  return { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d };
}

export function ZoneController() {
  const seed = useGameStore((s) => s.runSeed);
  const stage = useRef(0);
  const t = useRef(0);
  const target = useRef({ x: 0, z: 0, fromX: 0, fromZ: 0, fromR: START_ZONE });
  const dpsTick = useRef(0);
  const dropCd = useRef(16);
  const eventCd = useRef(36);

  useEffect(() => {
    const startR = getStartZone(useGameStore.getState().mapId);
    const stages = stagesFor();
    stage.current = 0;
    t.current = 0;
    const nt = nextTarget(0, 0, startR, stages[0]!.nextR);
    target.current = { x: nt.x, z: nt.z, fromX: 0, fromZ: 0, fromR: startR };
    useGameStore.setState({ zoneNext: stages[0]!.nextR, nextX: nt.x, nextZ: nt.z, stormStage: 0, stormLabel: "", stormEvent: null, gravityPulseActive: false });
    dropCd.current = 16;
    eventCd.current = 34;
  }, [seed]);

  useFrame((_, dt) => {
    const store = useGameStore.getState();
    const { phase, paused } = store;
    if (paused) return;
    if (phase !== "playing" && phase !== "dive") return;

    if (store.battleMode === "amongus") {
      if (store.stormLabel !== "Among Us Protocol · No Storm") {
        useGameStore.setState({ stormLabel: "Among Us Protocol · No Storm", inZone: true });
      }
      return;
    }

    if (store.battleMode === "tutorial") {
      if (store.stormLabel !== "Training Range · Storm Disabled") {
        useGameStore.setState({ stormLabel: "Training Range · Storm Disabled" });
      }
      return;
    }

    if (store.battleMode === "heist" || store.battleMode === "heist_tutorial") {
      const isTut = store.battleMode === "heist_tutorial";
      const heistR = store.heistStage === "extract" ? (isTut ? 120 : 95) : 230;
      const heistLabel = store.heistStage === "extract"
        ? `🚨 EXTRACT ON DECK · Tight Zone ${heistR}m (${isTut ? "8" : "25"} DPS!)`
        : `🛸 Sky-Dreadnought Perimeter · ${heistR}m`;
      if (store.zoneRadius !== heistR || store.zoneX !== 0 || store.zoneZ !== 0 || store.stormLabel !== heistLabel) {
        useGameStore.setState({ zoneX: 0, zoneZ: 0, zoneRadius: heistR, zoneNext: heistR, nextX: 0, nextZ: 0, stormLabel: heistLabel });
      }
      if (phase === "playing" && !store.inZone) {
        dpsTick.current += dt;
        if (dpsTick.current >= 1) {
          dpsTick.current -= 1;
          store.stormDamage(store.heistStage === "extract" ? (isTut ? 8 : 25) : 12);
        }
      } else {
        dpsTick.current = 0;
      }
      return;
    }

    if (phase === "playing") {
      dropCd.current -= dt;
      if (dropCd.current <= 0) {
        dropCd.current = store.mapId === "mega" ? 28 : 34;
        if (runtime.supplyDrops.filter((d) => !d.opened).length < 4) {
          spawnSupplyDrop(store.zoneX, store.zoneZ, store.zoneRadius);
        }
      }
      if (store.stormEvent && runtime.clock >= store.stormEvent.endsAt) {
        store.setStormEvent(null, runtime.gravityPulseUntil > runtime.clock);
      } else if (store.gravityPulseActive && runtime.clock >= runtime.gravityPulseUntil) {
        useGameStore.setState({ gravityPulseActive: false });
      }
      if (store.dynamicWeather) {
        eventCd.current -= dt;
        if (eventCd.current <= 0) {
          eventCd.current = store.difficulty === "chaos" || store.battleMode === "rush" ? 38 : 54;
          triggerCosmicStormEvent();
        }
      }
    }

    const stages = stagesFor();
    const s = stages[stage.current];
    if (!s) {
      // Storm has reached final safe-zone radius; keep final zone active and deal steady perimeter damage outside.
      const finalLabel = `Final Safe Zone · ${Math.round(store.zoneRadius)}m`;
      if (store.stormLabel !== finalLabel) useGameStore.setState({ stormLabel: finalLabel });
      if (phase === "playing" && !store.inZone) {
        dpsTick.current += dt;
        if (dpsTick.current >= 1) {
          dpsTick.current -= 1;
          store.stormDamage(STORM_DPS[stage.current] ?? 10);
        }
      } else {
        dpsTick.current = 0;
      }
      return;
    }

    const spdMul = Math.max(0.25, (store.stormSpeedMul || 1) * (store.battleMode === "gungame" ? 1.35 : 1));
    t.current += dt * spdMul;
    const waiting = t.current <= s.wait;
    const rawRem = waiting ? s.wait - t.current : s.wait + s.shrink - t.current;
    const secs = Math.max(0, Math.ceil(rawRem / spdMul));
    const speedTag = spdMul !== 1 ? ` (${spdMul}x)` : "";
    const stormLabel = waiting
      ? `Zone ${stage.current + 1} shrinks in ${secs}s${speedTag}`
      : `Storm closing! ${secs}s${speedTag}`;

    if (waiting) {
      if (store.stormLabel !== stormLabel) useGameStore.setState({ stormLabel });
    } else {
      const k = Math.min(1, (t.current - s.wait) / s.shrink);
      const minR = store.battleMode === "rush" ? 140 : MIN_FINAL_ZONE_RADIUS;
      useGameStore.setState({
        zoneRadius: Math.max(minR, target.current.fromR + (s.nextR - target.current.fromR) * k),
        zoneX: target.current.fromX + (target.current.x - target.current.fromX) * k,
        zoneZ: target.current.fromZ + (target.current.z - target.current.fromZ) * k,
        stormLabel,
      });
      if (k >= 1) {
        stage.current++;
        t.current = 0;
        const ns = stages[stage.current];
        if (ns) {
          const nt = nextTarget(target.current.x, target.current.z, s.nextR, ns.nextR);
          target.current = { x: nt.x, z: nt.z, fromX: target.current.x, fromZ: target.current.z, fromR: s.nextR };
          useGameStore.setState({ zoneNext: ns.nextR, nextX: nt.x, nextZ: nt.z, stormStage: stage.current });
        } else {
          useGameStore.setState({ stormStage: stage.current });
        }
      }
    }

    if (phase === "playing" && !store.inZone) {
      dpsTick.current += dt;
      if (dpsTick.current >= 1) {
        dpsTick.current -= 1;
        store.stormDamage(STORM_DPS[stage.current] ?? 10);
      }
    } else {
      dpsTick.current = 0;
    }
  });

  return null;
}
