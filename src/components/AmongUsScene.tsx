import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { amongUsRuntime, getDisplayAppearance, type AmongUsActor } from "../lib/amongus";
import { useGameStore } from "../store/useGameStore";
import { Soldier, type SoldierClip } from "./Soldier";

function makeNameBadgeTexture(label: string, colorHex: string, isImpAlly: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = "rgba(2, 6, 23, 0.86)";
  ctx.strokeStyle = isImpAlly ? "#ef4444" : colorHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 44, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(34, 32, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "900 24px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillStyle = isImpAlly ? "#fca5a5" : "#f8fafc";
  ctx.fillText(label.replace(" (YOU)", ""), 54, 33, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CrewActorMesh({ actor, viewerId }: { actor: AmongUsActor; viewerId: number }) {
  const group = useRef<THREE.Group>(null);
  const scanRing = useRef<THREE.Mesh>(null);
  const shieldSphere = useRef<THREE.Mesh>(null);
  const badge = useRef<THREE.Mesh>(null);
  const [clip, setClip] = useState<SoldierClip>("idle");
  const [appState, setAppState] = useState(() => ({ name: actor.colorName, hex: actor.colorHex }));

  const viewer = amongUsRuntime.actors[viewerId];
  const isImpAlly = !!(viewer?.team === "impostor" && actor.team === "impostor");
  const nameTex = useMemo(() => makeNameBadgeTexture(appState.name, appState.hex, isImpAlly), [appState.name, appState.hex, isImpAlly]);
  useEffect(() => () => nameTex.dispose(), [nameTex]);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const vNow = amongUsRuntime.actors[viewerId];
    const clockT = amongUsRuntime.clock;
    const isPhantomInvis = clockT < actor.invisibleUntil;
    const viewerCanSeeGhost = !actor.alive && (!vNow || !vNow.alive);
    const inVent = actor.ventId !== null;
    const visible = !actor.isPlayer && !inVent && ((actor.alive && (!isPhantomInvis || vNow?.team === "impostor")) || viewerCanSeeGhost);

    group.current.visible = visible;
    if (!visible) return;

    const app = getDisplayAppearance(actor);
    if (app.colorHex !== appState.hex || app.colorName !== appState.name) {
      setAppState({ name: app.colorName, hex: app.colorHex });
    }

    group.current.position.set(actor.pos.x, actor.alive ? 0 : 0.45 + Math.sin(clock.elapsedTime * 3 + actor.id) * 0.12, actor.pos.z);
    group.current.rotation.y = actor.yaw;

    if (scanRing.current) {
      const showScan = clockT < actor.visualPulseUntil;
      scanRing.current.visible = showScan;
      if (showScan) scanRing.current.position.y = 0.2 + ((clock.elapsedTime * 2.2) % 1.8);
    }
    if (shieldSphere.current) {
      shieldSphere.current.visible = clockT < actor.shieldUntil && (!vNow || vNow.team !== "impostor" || !vNow.alive);
    }
    if (badge.current) {
      badge.current.visible = actor.alive && vNow?.team === "impostor" && actor.team === "impostor";
    }

    const nextClip: SoldierClip = !actor.alive ? "idle" : actor.moving ? "walk" : "idle";
    if (nextClip !== clip) setClip(nextClip);
  });

  if (actor.isPlayer) return null;

  return (
    <group ref={group} visible={false}>
      <Soldier url="/models/soldier.glb" tint={appState.hex} clip={clip} withRifle={false} phaseOffset={actor.id * 0.37} />
      <sprite position={[0, 2.25, 0]} scale={[2.1, 0.52, 1]}>
        <spriteMaterial map={nameTex} transparent depthWrite={false} />
      </sprite>
      <mesh ref={badge} position={[0, 2.65, 0]} visible={false}>
        <octahedronGeometry args={[0.16, 0]} />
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

function SkeldArchitecture({ lightsOut }: { lightsOut: boolean }) {
  const reactorRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (reactorRef.current) {
      reactorRef.current.rotation.y = clock.elapsedTime * 1.4;
    }
  });

  const lightColor = lightsOut ? "#1e293b" : "#bae6fd";
  const lightIntensity = lightsOut ? 0.12 : 1.0;

  return (
    <group scale={[2.2, 1.3, 2.2]}>
      {/* Sleek Starship Hull Deck Floor + Room Accent Tiles */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 80]} />
        <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.42} />
      </mesh>
      {/* Room Floor Plates */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}>
        <planeGeometry args={[26, 26]} />
        <meshStandardMaterial color="#27364f" roughness={0.5} metalness={0.35} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-24, 0.03, -22]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#0f3d3e" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-52, 0.03, 0]}>
        <planeGeometry args={[10, 22]} />
        <meshStandardMaterial color="#1e1b4b" roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-24, 0.03, 22]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#2e2412" roughness={0.6} metalness={0.35} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 25]}>
        <planeGeometry args={[26, 20]} />
        <meshStandardMaterial color="#312e2b" roughness={0.75} metalness={0.2} />
      </mesh>

      {/* Overhead Starship Ceiling Girders & Light Strips */}
      {[-42, -24, 0, 22, 42].map((gx) => (
        <group key={`girder-${gx}`} position={[gx, 4.65, 0]}>
          <mesh>
            <boxGeometry args={[1.4, 0.35, 74]} />
            <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.2, 0]}>
            <boxGeometry args={[0.45, 0.08, 68]} />
            <meshBasicMaterial color={lightColor} transparent opacity={lightIntensity} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {[-24, 0, 22].map((gz) => (
        <mesh key={`cross-${gz}`} position={[0, 4.72, gz]}>
          <boxGeometry args={[112, 0.25, 1.2]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}

      {/* Cafeteria Seating Benches around Emergency Table */}
      {[
        [0, -3.3],
        [0, 3.3],
        [-3.3, 0],
        [3.3, 0],
      ].map(([sx, sz], i) => (
        <mesh key={`seat-${i}`} position={[sx, 0.45, sz]}>
          <cylinderGeometry args={[0.55, 0.55, 0.5, 12]} />
          <meshStandardMaterial color="#2563eb" roughness={0.5} />
        </mesh>
      ))}

      {/* Glowing Reactor Core Pillar */}
      <group position={[-55.5, 0, 0]}>
        <mesh ref={reactorRef} position={[0, 2.2, 0]}>
          <cylinderGeometry args={[1.2, 1.4, 4.2, 8]} />
          <meshStandardMaterial color="#1d4ed8" emissive="#38bdf8" emissiveIntensity={lightsOut ? 0.3 : 1.1} wireframe />
        </mesh>
        <mesh position={[0, 2.2, 0]}>
          <cylinderGeometry args={[0.65, 0.65, 4.0, 14]} />
          <meshBasicMaterial color="#67e8f9" toneMapped={false} />
        </mesh>
      </group>

      {/* Upper & Lower Engine Glow Thrusters */}
      {[-24, 24].map((ez, i) => (
        <group key={`eng-${i}`} position={[-55, 1.8, ez]}>
          <mesh rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[1.4, 1.7, 3.2, 14]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[1.7, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[1.0, 1.0, 0.25, 14]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Medbay Infirmary Pod & Glass Tube */}
      <group position={[-24, 0, -28]}>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[1.6, 1.7, 0.25, 18]} />
          <meshStandardMaterial color="#0f766e" metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.3, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.1, 1.5, 22]} />
          <meshBasicMaterial color="#34d399" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>

      {/* O2 Bio-Canisters */}
      <group position={[42, 0, -22]}>
        {[-1.5, 1.5].map((ox, i) => (
          <mesh key={i} position={[ox, 1.6, 0]}>
            <cylinderGeometry args={[0.7, 0.7, 3.2, 12]} />
            <meshStandardMaterial color="#15803d" emissive="#22c55e" emissiveIntensity={0.2} roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* Weapons Gunner Console & Cannon Frame */}
      <group position={[28, 0, -30]}>
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[2.2, 1.2, 1.6]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} />
        </mesh>
        <mesh position={[0, 1.7, 0]} rotation-x={-0.3}>
          <cylinderGeometry args={[0.22, 0.28, 2.2, 10]} />
          <meshBasicMaterial color="#22c55e" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function MiniBackroomsArchitecture({ lightsOut }: { lightsOut: boolean }) {
  return (
    <group scale={[2.2, 1.3, 2.2]}>
      {/* Backrooms Carpeted Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[102, 102]} />
        <meshStandardMaterial color="#d9c67a" roughness={0.94} metalness={0.03} />
      </mesh>
      {/* Acoustic Ceiling Slab + Fluorescent Light Panels */}
      <mesh rotation-x={Math.PI / 2} position={[0, 4.9, 0]}>
        <planeGeometry args={[102, 102]} />
        <meshStandardMaterial color={lightsOut ? "#1c1917" : "#cfc28f"} roughness={0.9} />
      </mesh>
      {[-32, 0, 32].map((lx) =>
        [-32, 0, 32].map((lz) => (
          <mesh key={`fl-${lx}-${lz}`} rotation-x={Math.PI / 2} position={[lx, 4.82, lz]}>
            <planeGeometry args={[5.5, 2.4]} />
            <meshBasicMaterial color={lightsOut ? "#292524" : "#fef9c3"} toneMapped={false} />
          </mesh>
        )),
      )}
      {/* Industrial Generator Pillars in North Generator */}
      {[-6, 6].map((gx, i) => (
        <mesh key={`bg-${i}`} position={[gx, 1.8, -42]}>
          <cylinderGeometry args={[1.1, 1.2, 3.6, 12]} />
          <meshStandardMaterial color="#78350f" emissive="#f59e0b" emissiveIntensity={lightsOut ? 0.1 : 0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function AmongUsScene() {
  const battleMode = useGameStore((s) => s.battleMode);
  const auState = useGameStore((s) => s.amongUsState);

  useFrame(({ scene }) => {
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
        fog.near = 35;
        fog.far = 175;
      } else {
        fog.color.set("#0b1326");
        fog.near = 60;
        fog.far = 260;
      }
    }
  });

  if (battleMode !== "amongus" || !amongUsRuntime.active) return null;

  const pActor = amongUsRuntime.actors[0];
  const isDetective = pActor?.role === "detective";
  const sab = amongUsRuntime.sabotage;
  const lightsOut = sab?.kind === "lights";

  return (
    <group>
      {auState?.arena === "mini_backrooms" ? (
        <MiniBackroomsArchitecture lightsOut={!!lightsOut} />
      ) : (
        <SkeldArchitecture lightsOut={!!lightsOut} />
      )}

      {/* Emergency Meeting Table + Glowing Button */}
      <group position={[amongUsRuntime.emergencySpot.x, 0, amongUsRuntime.emergencySpot.z]}>
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[1.25, 1.35, 0.2, 20]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.42, 0]}>
          <cylinderGeometry args={[0.45, 0.5, 0.2, 16]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
      </group>

      {/* Admin Table */}
      <group position={[amongUsRuntime.adminSpot.x, 0, amongUsRuntime.adminSpot.z]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[2.2, 1.2, 1.6]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.3} />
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
            <boxGeometry args={[1.25, 2.0, 0.85]} />
            <meshStandardMaterial color={t.done ? "#065f46" : "#1e293b"} metalness={0.55} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.4, 0.44]}>
            <planeGeometry args={[0.92, 0.68]} />
            <meshBasicMaterial color={t.done ? "#10b981" : "#facc15"} toneMapped={false} />
          </mesh>
          {!t.done && (
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
              <ringGeometry args={[0.95, 1.35, 20]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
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
                  <meshStandardMaterial color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.55} />
                </mesh>
                <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]}>
                  <ringGeometry args={[1.1, 1.75, 20]} />
                  <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} toneMapped={false} />
                </mesh>
              </group>
            );
          })}

      {/* Vent Grates */}
      {amongUsRuntime.vents.map((v) => (
        <group key={v.id} position={[v.x, 0.05, v.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[1.7, 1.7]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
            <ringGeometry args={[0.85, 0.98, 4]} />
            <meshBasicMaterial color="#94a3b8" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Dead Bodies */}
      {(auState?.bodies ?? []).map((b) => (
        <group key={b.id} position={[b.x, 0.25, b.z]}>
          {b.stage === "fresh" ? (
            <>
              <mesh rotation-z={Math.PI / 2}>
                <capsuleGeometry args={[0.38, 0.72, 6, 12]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.55} />
              </mesh>
              <mesh position={[0.52, 0.16, 0]}>
                <sphereGeometry args={[0.14, 8, 8]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
            </>
          ) : (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, -0.18, 0]}>
                <circleGeometry args={[1.15, 16]} />
                <meshBasicMaterial color="#84cc16" transparent opacity={0.6} side={THREE.DoubleSide} toneMapped={false} />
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
                <ringGeometry args={[1.4, 2.3, 24]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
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
            <meshBasicMaterial color="#ef4444" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}

      {/* Role Ability VFX */}
      {amongUsRuntime.vfx.map((fx, i) => (
        <mesh key={i} position={[fx.x, fx.y, fx.z]}>
          <sphereGeometry args={[1.2, 14, 12]} />
          <meshBasicMaterial color={fx.color} transparent opacity={0.42} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Colored Crewmate & Impostor Actors */}
      {amongUsRuntime.actors.map((a) => (
        <CrewActorMesh key={a.id} actor={a} viewerId={0} />
      ))}
    </group>
  );
}
