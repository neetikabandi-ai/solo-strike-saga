import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { amongUsRuntime, getDisplayAppearance, type AmongUsActor } from "../lib/amongus";
import { useGameStore } from "../store/useGameStore";
import { Soldier, type SoldierClip } from "./Soldier";

function CrewActorMesh({ actor, viewerId }: { actor: AmongUsActor; viewerId: number }) {
  const group = useRef<THREE.Group>(null);
  const scanRing = useRef<THREE.Mesh>(null);
  const shieldSphere = useRef<THREE.Mesh>(null);
  const badge = useRef<THREE.Mesh>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");
  const [tint, setTint] = useState(actor.colorHex);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const viewer = amongUsRuntime.actors[viewerId];
    const clockT = amongUsRuntime.clock;
    const isPhantomInvis = clockT < actor.invisibleUntil;
    const viewerCanSeeGhost = !actor.alive && (!viewer || !viewer.alive);
    const inVent = actor.ventId !== null;
    const visible = !actor.isPlayer && !inVent && ((actor.alive && (!isPhantomInvis || (viewer?.team === "impostor"))) || viewerCanSeeGhost);

    group.current.visible = visible;
    if (!visible) return;

    const app = getDisplayAppearance(actor);
    if (tint !== app.colorHex) setTint(app.colorHex);

    group.current.position.set(actor.pos.x, actor.alive ? 0 : 0.45 + Math.sin(clock.elapsedTime * 3 + actor.id) * 0.12, actor.pos.z);
    group.current.rotation.y = actor.yaw;

    if (scanRing.current) {
      const showScan = clockT < actor.visualPulseUntil;
      scanRing.current.visible = showScan;
      if (showScan) {
        scanRing.current.position.y = 0.2 + ((clock.elapsedTime * 2.2) % 1.8);
      }
    }
    if (shieldSphere.current) {
      shieldSphere.current.visible = clockT < actor.shieldUntil && (!viewer || viewer.team !== "impostor" || !viewer.alive);
    }
    if (badge.current) {
      // Impostors see fellow Impostor markers clearly
      const sameImp = viewer?.team === "impostor" && actor.team === "impostor";
      badge.current.visible = actor.alive && sameImp;
    }

    const nextClip: SoldierClip = !actor.alive ? "idle" : actor.moving ? "walk" : "idle";
    if (nextClip !== clip) setClip(nextClip);
  });

  if (actor.isPlayer) return null;

  return (
    <group ref={group} visible={false}>
      <Soldier url="/models/soldier.glb" tint={tint} clip={clip} withRifle={false} phaseOffset={actor.id * 0.37} />
      <mesh ref={badge} position={[0, 2.35, 0]} visible={false}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshBasicMaterial color="#ef4444" toneMapped={false} />
      </mesh>
      <mesh ref={scanRing} position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.9, 0.05, 6, 20]} />
        <meshBasicMaterial color="#34d399" toneMapped={false} />
      </mesh>
      <mesh ref={shieldSphere} position={[0, 1.05, 0]} visible={false}>
        <sphereGeometry args={[1.05, 16, 12]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function AmongUsScene() {
  const battleMode = useGameStore((s) => s.battleMode);
  const auState = useGameStore((s) => s.amongUsState);
  const lightsRef = useRef<THREE.Group>(null);

  const deckColors = useMemo(
    () =>
      auState?.arena === "mini_backrooms"
        ? { floor: "#e3d491", trim: "#b79e4a", table: "#78350f", btn: "#ef4444" }
        : { floor: "#1e293b", trim: "#38bdf8", table: "#475569", btn: "#ef4444" },
    [auState?.arena],
  );

  useFrame(({ scene, clock }) => {
    if (useGameStore.getState().battleMode !== "amongus") return;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      const p = amongUsRuntime.actors[0];
      const dark = amongUsRuntime.sabotage?.kind === "lights" && p && p.alive && p.team !== "impostor";
      if (dark) {
        fog.color.set("#020617");
        fog.near = 2;
        fog.far = 14;
      } else if (amongUsRuntime.arena === "mini_backrooms") {
        fog.color.set("#d8ca82");
        fog.near = 22;
        fog.far = 135;
      } else {
        fog.color.set("#0f172a");
        fog.near = 35;
        fog.far = 180;
      }
    }
    void lightsRef.current;
    void clock;
  });

  if (battleMode !== "amongus" || !amongUsRuntime.active) return null;

  const pActor = amongUsRuntime.actors[0];
  const isDetective = pActor?.role === "detective";
  const sab = amongUsRuntime.sabotage;

  return (
    <group ref={lightsRef}>
      {/* Arena Floor Deck Plate */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[amongUsRuntime.halfW * 2 + 4, amongUsRuntime.halfD * 2 + 4]} />
        <meshStandardMaterial color={deckColors.floor} roughness={0.78} metalness={auState?.arena === "mini_backrooms" ? 0.05 : 0.35} />
      </mesh>

      {/* Emergency Meeting Pedestal & Crimson Button */}
      <group position={[amongUsRuntime.emergencySpot.x, 0, amongUsRuntime.emergencySpot.z]}>
        <mesh position={[0, 1.3, 0]}>
          <cylinderGeometry args={[0.95, 1.05, 0.16, 18]} />
          <meshStandardMaterial color={deckColors.table} metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.48, 0]}>
          <cylinderGeometry args={[0.42, 0.48, 0.18, 16]} />
          <meshBasicMaterial color={deckColors.btn} toneMapped={false} />
        </mesh>
      </group>

      {/* Admin Table */}
      <group position={[amongUsRuntime.adminSpot.x, 0, amongUsRuntime.adminSpot.z]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[2.2, 1.2, 1.6]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.55, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.9, 1.3]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
      </group>

      {/* Security Cams Console */}
      <group position={[amongUsRuntime.camsSpot.x, 0, amongUsRuntime.camsSpot.z]}>
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[2.0, 1.4, 1.2]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.5, 0.62]}>
          <planeGeometry args={[1.6, 0.8]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      </group>

      {/* Ceiling Security Cam Domes */}
      {amongUsRuntime.cams.map((c) => (
        <group key={c.id} position={[c.x, 4.1, c.z]}>
          <mesh>
            <sphereGeometry args={[0.28, 10, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.25, -0.1, 0]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshBasicMaterial color={auState?.popup?.type === "cameras" ? "#ef4444" : "#22c55e"} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Task Stations */}
      {amongUsRuntime.playerTasks.map((t) => (
        <group key={t.id} position={[t.x, 0, t.z]}>
          <mesh position={[0, 1.05, 0]}>
            <boxGeometry args={[1.2, 2.0, 0.8]} />
            <meshStandardMaterial color={t.done ? "#065f46" : "#1e293b"} metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.4, 0.42]}>
            <planeGeometry args={[0.9, 0.65]} />
            <meshBasicMaterial color={t.done ? "#10b981" : "#facc15"} toneMapped={false} />
          </mesh>
          {!t.done && (
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
              <ringGeometry args={[0.9, 1.25, 18]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.75} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}

      {/* Active Sabotage Repair Panels */}
      {sab &&
        amongUsRuntime.sabStations
          .filter((s) => s.kind === sab.kind)
          .map((s) => {
            const fixed = (s.slot === "a" && sab.fixA) || (s.slot === "b" && sab.fixB);
            if (fixed) return null;
            return (
              <group key={`${s.kind}-${s.slot}`} position={[s.x, 0, s.z]}>
                <mesh position={[0, 1.1, 0]}>
                  <boxGeometry args={[1.4, 2.1, 0.9]} />
                  <meshStandardMaterial color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.45} />
                </mesh>
                <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]}>
                  <ringGeometry args={[1.1, 1.6, 18]} />
                  <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} toneMapped={false} />
                </mesh>
              </group>
            );
          })}

      {/* Vent Grates */}
      {amongUsRuntime.vents.map((v) => (
        <mesh key={v.id} position={[v.x, 0.05, v.z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.6, 1.6]} />
          <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.35} />
        </mesh>
      ))}

      {/* Dead Bodies (including Viper Acid Dissolve + Noisemaker Siren Ring) */}
      {(auState?.bodies ?? []).map((b) => (
        <group key={b.id} position={[b.x, 0.25, b.z]}>
          {b.stage === "fresh" ? (
            <>
              <mesh rotation-z={Math.PI / 2}>
                <capsuleGeometry args={[0.36, 0.7, 6, 12]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.6} />
              </mesh>
              <mesh position={[0.5, 0.16, 0]}>
                <sphereGeometry args={[0.14, 8, 8]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
            </>
          ) : (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, -0.18, 0]}>
                <circleGeometry args={[1.1, 16]} />
                <meshBasicMaterial color="#84cc16" transparent opacity={0.55} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.05, 0]}>
                <boxGeometry args={[0.7, 0.22, 0.4]} />
                <meshStandardMaterial color={b.stage === "dissolving" ? b.colorHex : "#e2e8f0"} />
              </mesh>
            </group>
          )}
          {b.noisemakerLeft > 0 && (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, 0.2, 0]}>
                <ringGeometry args={[1.4, 2.2, 24]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 8, 0]}>
                <cylinderGeometry args={[0.18, 0.35, 16, 10, 1, true]} />
                <meshBasicMaterial color="#ef4444" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Detective Glowing Killer Footprints */}
      {isDetective &&
        amongUsRuntime.footprints.map((fp, i) => (
          <mesh key={i} position={[fp.x, 0.06, fp.z]} rotation={[-Math.PI / 2, 0, fp.yaw]}>
            <planeGeometry args={[0.35, 0.6]} />
            <meshBasicMaterial color="#ef4444" transparent opacity={0.75} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}

      {/* Transient Role Ability VFX (Shapeshift Puff, Phantom Vanish, Guardian Shield, Viper Acid) */}
      {amongUsRuntime.vfx.map((fx, i) => (
        <mesh key={i} position={[fx.x, fx.y, fx.z]}>
          <sphereGeometry args={[1.15, 14, 12]} />
          <meshBasicMaterial color={fx.color} transparent opacity={0.42} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Colored Crewmate & Impostor 3D Soldiers */}
      {amongUsRuntime.actors.map((a) => (
        <CrewActorMesh key={a.id} actor={a} viewerId={0} />
      ))}
    </group>
  );
}
