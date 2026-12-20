import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { runtime, spawnSupplyDrop } from "../lib/runtime";
import { sound } from "../lib/sound";
import { getStartZone, useGameStore } from "../store/useGameStore";

export const MIN_FINAL_ZONE_RADIUS = 38;

// Each stage: wait (seconds) then shrink over `shrink` seconds to `radius`.
// Final circle stops at MIN_FINAL_ZONE_RADIUS so the storm never closes off the whole map.
const CLASSIC_STAGES = [
  { wait: 70, shrink: 45, radius: 420 },
  { wait: 40, shrink: 35, radius: 240 },
  { wait: 30, shrink: 30, radius: 135 },
  { wait: 25, shrink: 25, radius: 75 },
  { wait: 20, shrink: 20, radius: 52 },
  { wait: 15, shrink: 15, radius: MIN_FINAL_ZONE_RADIUS },
];

const MEGA_STAGES = [
  { wait: 65, shrink: 50, radius: 1450 },
  { wait: 40, shrink: 40, radius: 800 },
  { wait: 35, shrink: 35, radius: 420 },
  { wait: 25, shrink: 25, radius: 200 },
  { wait: 20, shrink: 20, radius: 95 },
  { wait: 15, shrink: 15, radius: MIN_FINAL_ZONE_RADIUS },
];

export function ZoneController() {
  const runSeed = useGameStore((s) => s.runSeed);
  const mapId = useGameStore((s) => s.mapId);
  const t = useRef(0);
  const stage = useRef(0);
  const from = useRef({ r: getStartZone(mapId), x: 0, z: 0 });
  const to = useRef({ r: getStartZone(mapId), x: 0, z: 0 });
  const lastLabel = useRef("");
  const warnedShrink = useRef(false);
  const dropCd = useRef(8);

  const stagesFor = () => (useGameStore.getState().mapId === "mega" ? MEGA_STAGES : CLASSIC_STAGES);

  const pickNext = () => {
    const s = stagesFor()[stage.current];
    if (!s) {
      const label = `Final Zone (${MIN_FINAL_ZONE_RADIUS}m safe)`;
      if (lastLabel.current !== label) {
        lastLabel.current = label;
        useGameStore.setState({
          zoneRadius: from.current.r,
          zoneNext: from.current.r,
          nextX: from.current.x,
          nextZ: from.current.z,
          stormLabel: label,
        });
      }
      return;
    }
    const cur = from.current;
    const maxOff = Math.max(0, cur.r - s.radius);
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * maxOff * 0.8;
    to.current = { r: s.radius, x: cur.x + Math.cos(a) * d, z: cur.z + Math.sin(a) * d };
    useGameStore.setState({
      zoneRadius: cur.r,
      zoneX: cur.x,
      zoneZ: cur.z,
      zoneNext: s.radius,
      nextX: to.current.x,
      nextZ: to.current.z,
      stormStage: stage.current,
    });
  };

  useEffect(() => {
    const startR = getStartZone(useGameStore.getState().mapId);
    t.current = 0;
    stage.current = 0;
    dropCd.current = 8;
    warnedShrink.current = false;
    from.current = { r: startR, x: 0, z: 0 };
    pickNext();
  }, [runSeed, mapId]);

  useFrame((_, raw) => {
    const store = useGameStore.getState();
    if (store.paused) return;
    if (store.phase !== "playing" && store.phase !== "bus" && store.phase !== "dive") return;
    const dt = Math.min(raw, 0.05);

    if (store.phase === "playing") {
      dropCd.current -= dt;
      if (dropCd.current <= 0) {
        dropCd.current = 28;
        const activeDrops = runtime.supplyDrops.filter((d) => !d.opened).length;
        if (activeDrops < 4) {
          spawnSupplyDrop(store.zoneX, store.zoneZ, store.zoneRadius);
        }
      }
    }

    const s = stagesFor()[stage.current];
    if (!s) return;
    t.current += dt;
    const waiting = t.current <= s.wait;
    const secs = Math.ceil(waiting ? s.wait - t.current : s.wait + s.shrink - t.current);
    const label = `${waiting ? "Storm shrinks in" : "Storm closing"} ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    if (label !== lastLabel.current) {
      lastLabel.current = label;
      useGameStore.setState({ stormLabel: label });
    }
    if (waiting) {
      warnedShrink.current = false;
      return;
    }
    if (!warnedShrink.current) {
      warnedShrink.current = true;
      sound.stormWarning();
    }
    const k = Math.min(1, (t.current - s.wait) / s.shrink);
    const f = from.current;
    const n = to.current;
    useGameStore.setState({
      zoneRadius: f.r + (n.r - f.r) * k,
      zoneX: f.x + (n.x - f.x) * k,
      zoneZ: f.z + (n.z - f.z) * k,
    });
    if (k >= 1) {
      from.current = { ...n };
      stage.current++;
      t.current = 0;
      pickNext();
    }
  });
  return null;
}
