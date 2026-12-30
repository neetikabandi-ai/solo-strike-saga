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
  ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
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

function makeRoomSignTexture(roomName: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 308, 60, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = "900 26px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(roomName.toUpperCase(), 160, 37, 286);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function RoomSignBadge({ name, x, z, accent }: { name: string; x: number; z: number; accent: string }) {
  const tex = useMemo(() => makeRoomSignTexture(name, accent), [name, accent]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={[x, 4.9, z]} scale={[6.8, 1.55, 1]}>
      <spriteMaterial map={tex} transparent depthWrite={false} />
    </sprite>
  );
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
      <sprite position={[0, 2.25, 0]} scale={[2.2, 0.54, 1]}>
        <spriteMaterial map={nameTex} transparent depthWrite={false} />
      </sprite>
      <mesh ref={badge} position={[0, 2.68, 0]} visible={false}>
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

const ROOM_PALETTE: Record<string, { floor: string; accent: string }> = {
  cafeteria: { floor: "#3b4758", accent: "#38bdf8" },
  medbay: { floor: "#4b7b7d", accent: "#34d399" },
  electrical: { floor: "#282c34", accent: "#facc15" },
  reactor: { floor: "#22244a", accent: "#60a5fa" },
  upper_engine: { floor: "#2b3648", accent: "#38bdf8" },
  lower_engine: { floor: "#2b3648", accent: "#38bdf8" },
  security: { floor: "#27303f", accent: "#cbd5e1" },
  storage: { floor: "#3b3530", accent: "#f59e0b" },
  admin: { floor: "#1e3a5f", accent: "#22d3ee" },
  weapons: { floor: "#283548", accent: "#4ade80" },
  o2: { floor: "#1f4037", accent: "#4ade80" },
  navigation: { floor: "#1e293b", accent: "#818cf8" },
  shields: { floor: "#263652", accent: "#38bdf8" },
  comms: { floor: "#2d3240", accent: "#f472b6" },
};

function SkeldArchitecture({ lightsOut }: { lightsOut: boolean }) {
  const reactorRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (reactorRef.current) {
      reactorRef.current.rotation.y = clock.elapsedTime * 1.4;
    }
  });

  const S = 2.2;
  const lightCol = lightsOut ? "#1e293b" : "#e0f2fe";
  const rooms = amongUsRuntime.rooms;

  return (
    <group>
      {/* Room-Fitted Hull Floor Tiles & Ceiling Light Strips (Starfield Void visible outside ship!) */}
      {rooms.map((r) => {
        const pal = ROOM_PALETTE[r.id] ?? { floor: "#263040", accent: "#64748b" };
        const w = r.x1 - r.x0;
        const d = r.z1 - r.z0;
        return (
          <group key={r.id}>
            <mesh rotation-x={-Math.PI / 2} position={[r.cx, 0.02, r.cz]} receiveShadow>
              <planeGeometry args={[w + 1.2, d + 1.2]} />
              <meshStandardMaterial color={pal.floor} roughness={0.58} metalness={0.38} />
            </mesh>
            {/* Ceiling Support Girder & Light Strip */}
            <mesh position={[r.cx, 6.25, r.cz]}>
              <boxGeometry args={[Math.min(w - 2, 16), 0.28, 1.4]} />
              <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[r.cx, 6.08, r.cz]}>
              <boxGeometry args={[Math.min(w - 4, 12), 0.08, 0.6]} />
              <meshBasicMaterial color={lightCol} transparent opacity={lightsOut ? 0.12 : 0.95} toneMapped={false} />
            </mesh>
            {!r.id.includes("hall") && <RoomSignBadge name={r.name} x={r.cx} z={r.cz} accent={pal.accent} />}
          </group>
        );
      })}

      {/* Classic Cafeteria: 4 Outer Blue Round Dining Tables around Emergency Table */}
      {[
        [-8 * S, -20 * S],
        [8 * S, -20 * S],
        [-8 * S, -6 * S],
        [8 * S, -6 * S],
      ].map(([tx, tz], idx) => (
        <group key={`c-tab-${idx}`} position={[tx, 0, tz]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[2.1, 2.2, 0.25, 18]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.45, 0.6, 1.1, 10]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      ))}

      {/* Reactor Core Pillar (x=-56*S, z=10*S) */}
      <group position={[-56 * S, 0, 10 * S]}>
        <mesh ref={reactorRef} position={[0, 2.8, 0]}>
          <cylinderGeometry args={[2.0, 2.4, 5.4, 8]} />
          <meshStandardMaterial color="#1d4ed8" emissive="#38bdf8" emissiveIntensity={lightsOut ? 0.3 : 1.1} wireframe />
        </mesh>
        <mesh position={[0, 2.8, 0]}>
          <cylinderGeometry args={[1.1, 1.1, 5.2, 14]} />
          <meshBasicMaterial color="#67e8f9" toneMapped={false} />
        </mesh>
      </group>

      {/* Upper Engine & Lower Engine Giant Thruster Cores */}
      {[-14 * S, 34 * S].map((ez, i) => (
        <group key={`eng-${i}`} position={[-53 * S, 2.2, ez]}>
          <mesh rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[2.1, 2.6, 4.8, 16]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[2.5, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[1.5, 1.5, 0.35, 16]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Medbay Infirmary Beds & Bio-Scanner Ring */}
      <group position={[-26 * S, 0, 8 * S]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[2.4, 2.5, 0.3, 20]} />
          <meshStandardMaterial color="#0f766e" metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.35, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.7, 2.3, 24]} />
          <meshBasicMaterial color="#34d399" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {[-5, 5].map((bx, i) => (
          <mesh key={`bed-${i}`} position={[bx, 0.55, -8]}>
            <boxGeometry args={[2.2, 0.8, 4.2]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
          </mesh>
        ))}
      </group>

      {/* Weapons Swivel Gunner Chair & Laser Turret */}
      <group position={[34 * S, 0, -20 * S]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[3.2, 1.5, 2.4]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} />
        </mesh>
        <mesh position={[0, 2.0, 0]} rotation-x={-0.3}>
          <cylinderGeometry args={[0.3, 0.4, 3.2, 10]} />
          <meshBasicMaterial color="#4ade80" toneMapped={false} />
        </mesh>
      </group>

      {/* O2 Bio-Canisters */}
      <group position={[22 * S, 0, 3 * S]}>
        {[-2.2, 2.2].map((ox, i) => (
          <mesh key={`o2-${i}`} position={[ox, 2.1, 0]}>
            <cylinderGeometry args={[1.0, 1.0, 4.2, 12]} />
            <meshStandardMaterial color="#15803d" emissive="#22c55e" emissiveIntensity={0.25} roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* Navigation Panoramic Helm Console */}
      <group position={[63 * S, 0, 11 * S]}>
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[2.6, 1.8, 6.5]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} />
        </mesh>
        <mesh position={[-1.35, 1.4, 0]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[5.5, 1.1]} />
          <meshBasicMaterial color="#818cf8" toneMapped={false} />
        </mesh>
      </group>

      {/* Storage Classic Red Gas Canisters */}
      <group position={[8 * S, 0, 38 * S]}>
        {[-1.5, 1.5].map((rx, i) => (
          <mesh key={`gas-${i}`} position={[rx, 1.1, 0]}>
            <boxGeometry args={[1.4, 2.2, 1.4]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function MiniBackroomsArchitecture({ lightsOut }: { lightsOut: boolean }) {
  const S = 2.2;
  const rooms = amongUsRuntime.rooms;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[102 * S, 102 * S]} />
        <meshStandardMaterial color="#d9c67a" roughness={0.94} metalness={0.03} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 6.2, 0]}>
        <planeGeometry args={[102 * S, 102 * S]} />
        <meshStandardMaterial color={lightsOut ? "#1c1917" : "#cfc28f"} roughness={0.9} />
      </mesh>
      {rooms.map((r) => (
        <RoomSignBadge key={r.id} name={r.name} x={r.cx} z={r.cz} accent="#eab308" />
      ))}
      {[-32 * S, 0, 32 * S].map((lx) =>
        [-32 * S, 0, 32 * S].map((lz) => (
          <mesh key={`fl-${lx}-${lz}`} rotation-x={Math.PI / 2} position={[lx, 6.1, lz]}>
            <planeGeometry args={[11, 4.5]} />
            <meshBasicMaterial color={lightsOut ? "#292524" : "#fef9c3"} toneMapped={false} />
          </mesh>
        )),
      )}
      {[-6 * S, 6 * S].map((gx, i) => (
        <mesh key={`bg-${i}`} position={[gx, 2.1, -42 * S]}>
          <cylinderGeometry args={[1.6, 1.8, 4.2, 12]} />
          <meshStandardMaterial color="#78350f" emissive="#f59e0b" emissiveIntensity={lightsOut ? 0.1 : 0.45} />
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
        fog.near = 65;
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
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[1.9, 2.0, 0.22, 22]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.54, 0]}>
          <cylinderGeometry args={[0.55, 0.62, 0.22, 16]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
      </group>

      {/* Admin Table */}
      <group position={[amongUsRuntime.adminSpot.x, 0, amongUsRuntime.adminSpot.z]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[2.6, 1.3, 1.8]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.6, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.2, 1.4]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
      </group>

      {/* Security Cams Console */}
      <group position={[amongUsRuntime.camsSpot.x, 0, amongUsRuntime.camsSpot.z]}>
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[2.4, 1.5, 1.3]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.55, 0.68]}>
          <planeGeometry args={[1.9, 0.9]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      </group>

      {/* Ceiling Security Cam Domes */}
      {amongUsRuntime.cams.map((c) => (
        <group key={c.id} position={[c.x, 5.2, c.z]}>
          <mesh>
            <sphereGeometry args={[0.32, 10, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.28, -0.1, 0]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshBasicMaterial color={auState?.popup?.type === "cameras" ? "#ef4444" : "#22c55e"} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Task Stations */}
      {amongUsRuntime.playerTasks.map((t) => (
        <group key={t.id} position={[t.x, 0, t.z]}>
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[1.4, 2.2, 0.9]} />
            <meshStandardMaterial color={t.done ? "#065f46" : "#1e293b"} metalness={0.55} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.5, 0.47]}>
            <planeGeometry args={[1.0, 0.72]} />
            <meshBasicMaterial color={t.done ? "#10b981" : "#facc15"} toneMapped={false} />
          </mesh>
          {!t.done && (
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
              <ringGeometry args={[1.1, 1.55, 22]} />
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
                <mesh position={[0, 1.15, 0]}>
                  <boxGeometry args={[1.5, 2.2, 0.95]} />
                  <meshStandardMaterial color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.55} />
                </mesh>
                <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]}>
                  <ringGeometry args={[1.2, 1.9, 22]} />
                  <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} toneMapped={false} />
                </mesh>
              </group>
            );
          })}

      {/* Vent Grates */}
      {amongUsRuntime.vents.map((v) => (
        <group key={v.id} position={[v.x, 0.05, v.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[2.0, 2.0]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
            <ringGeometry args={[1.0, 1.15, 4]} />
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
                <capsuleGeometry args={[0.42, 0.78, 6, 12]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.55} />
              </mesh>
              <mesh position={[0.56, 0.16, 0]}>
                <sphereGeometry args={[0.15, 8, 8]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
            </>
          ) : (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, -0.18, 0]}>
                <circleGeometry args={[1.25, 16]} />
                <meshBasicMaterial color="#84cc16" transparent opacity={0.6} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.05, 0]}>
                <boxGeometry args={[0.75, 0.24, 0.45]} />
                <meshStandardMaterial color={b.stage === "dissolving" ? b.colorHex : "#e2e8f0"} />
              </mesh>
            </group>
          )}
          {b.noisemakerLeft > 0 && (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, 0.2, 0]}>
                <ringGeometry args={[1.5, 2.5, 24]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 8, 0]}>
                <cylinderGeometry args={[0.2, 0.4, 16, 10, 1, true]} />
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
            <planeGeometry args={[0.38, 0.65]} />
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
