import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { NUKE_RADIUS } from "../lib/fleet";
import { isHeistLaserGateActive, runtime, trainCars } from "../lib/runtime";
import { POIS, TOWER_TOPS } from "../lib/world";
import { useGameStore } from "../store/useGameStore";

function FighterJet({ damaged, shadow = true }: { damaged: boolean; shadow?: boolean }) {
  const hull = damaged ? "#3f3f46" : "#7d858c";
  return (
    <group>
      <mesh position={[0, 1.6, 0]} rotation-x={Math.PI / 2} castShadow={shadow}>
        <capsuleGeometry args={[0.8, 9, 4, 10]} />
        <meshStandardMaterial color={hull} metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.6, -6.2]} rotation-x={-Math.PI / 2}>
        <coneGeometry args={[0.8, 2.6, 10]} />
        <meshStandardMaterial color="#5f666c" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.35, -2.6]}>
        <sphereGeometry args={[0.6, 10, 8]} />
        <meshStandardMaterial color="#1c2a33" metalness={0.8} roughness={0.15} />
      </mesh>
      <mesh position={[0, 1.5, 0.8]}>
        <boxGeometry args={[9, 0.18, 3.2]} />
        <meshStandardMaterial color="#6d757c" metalness={0.45} roughness={0.45} />
      </mesh>
      <mesh position={[0, 3, 4.6]}>
        <boxGeometry args={[0.16, 2.6, 1.8]} />
        <meshStandardMaterial color="#6d757c" />
      </mesh>
      <mesh position={[0, 1.7, 4.8]}>
        <boxGeometry args={[4, 0.14, 1.4]} />
        <meshStandardMaterial color="#6d757c" />
      </mesh>
      <mesh position={[0, 1.6, 6]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.55, 0.45, 0.4, 10]} />
        <meshBasicMaterial color="#ff8a3d" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Helicopter({ rotor, damaged, shadow = true }: { rotor: (el: THREE.Mesh | null) => void; damaged: boolean; shadow?: boolean }) {
  const hull = damaged ? "#27272a" : "#3e4a3a";
  return (
    <group>
      <mesh position={[0, 1.6, 0]} castShadow={shadow}>
        <sphereGeometry args={[1.5, 12, 10]} />
        <meshStandardMaterial color={hull} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.8, -1]}>
        <sphereGeometry args={[1.05, 10, 8]} />
        <meshStandardMaterial color="#1c2a33" metalness={0.8} roughness={0.15} />
      </mesh>
      <mesh position={[0, 1.9, 3.4]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.18, 0.35, 4.5, 8]} />
        <meshStandardMaterial color="#3e4a3a" />
      </mesh>
      <mesh position={[0.25, 2.4, 5.5]}>
        <boxGeometry args={[0.08, 1.4, 0.25]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.15, 0]}>
          <boxGeometry args={[0.12, 0.12, 3.4]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      ))}
      <mesh ref={rotor} position={[0, 3.25, 0]}>
        <boxGeometry args={[9, 0.06, 0.35]} />
        <meshStandardMaterial color="#1a1a1a" />
      </mesh>
    </group>
  );
}

export function Aircraft() {
  useGameStore((s) => s.runSeed);
  useGameStore((s) => s.vehicleSpawnVersion);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const rotors = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    const cull = runtime.aircraft.length > 24;
    const px = runtime.player.x;
    const pz = runtime.player.z;
    runtime.aircraft.forEach((a, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (a.destroyed) { g.visible = false; return; }
      if (cull && runtime.piloting !== i) {
        const dx = a.x - px;
        const dz = a.z - pz;
        if (dx * dx + dz * dz > 600 * 600) { g.visible = false; return; }
      }
      g.visible = true;
      g.position.set(a.x, a.y, a.z);
      g.rotation.set(a.kind === "jet" ? a.pitch * 0.6 : -a.speed * 0.008, a.yaw, 0, "YXZ");
      const r = rotors.current[i];
      if (r) r.rotation.y += dt * (runtime.piloting === i || a.pilotBotId !== null ? 28 : 0.4);
    });
  });
  const lowShadow = runtime.aircraft.length <= 24;
  return (
    <>
      {runtime.aircraft.map((a, i) => (
        <group key={a.id} ref={(el) => { groups.current[i] = el; }}>
          {a.kind === "jet"
            ? <FighterJet damaged={a.hp < a.maxHp * 0.45} shadow={lowShadow} />
            : <Helicopter damaged={a.hp < a.maxHp * 0.45} shadow={lowShadow} rotor={(el) => { rotors.current[i] = el; }} />}
        </group>
      ))}
    </>
  );
}

export function TransitFleet() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const cull = runtime.transit.length > 14;
    const px = runtime.player.x;
    const pz = runtime.player.z;
    runtime.transit.forEach((t, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (cull && runtime.riding !== i) {
        const dx = t.x - px;
        const dz = t.z - pz;
        if (dx * dx + dz * dz > 520 * 520) { g.visible = false; return; }
      }
      g.visible = true;
      g.position.set(t.x, t.y ?? 0, t.z);
      g.rotation.y = t.yaw;
    });
  });
  const shadow = runtime.transit.length <= 14;
  return (
    <>
      {runtime.transit.map((t, i) => {
        const bus = t.kind === "bus";
        const L = bus ? 11 : 4.4, W = bus ? 2.6 : 1.9, H = bus ? 3.1 : 1.1;
        return (
          <group key={t.id} ref={(el) => { groups.current[i] = el; }}>
            <mesh position={[0, 0.5 + H / 2, 0]} castShadow={shadow}>
              <boxGeometry args={[W, H, L]} />
              <meshStandardMaterial color={t.color} roughness={0.5} />
            </mesh>
            <mesh position={[0, bus ? 2.4 : 1.95, bus ? 0 : 0.3]}>
              <boxGeometry args={[W + 0.04, bus ? 1 : 0.7, bus ? L - 1 : 2]} />
              <meshStandardMaterial color="#1b252c" metalness={0.6} roughness={0.2} />
            </mesh>
            {!bus && (
              <mesh position={[0, 2.4, 0.3]}>
                <boxGeometry args={[0.7, 0.25, 0.3]} />
                <meshBasicMaterial color="#fff3b0" toneMapped={false} />
              </mesh>
            )}
            <mesh position={[0, 0.9, -L / 2 - 0.01]}>
              <boxGeometry args={[W - 0.3, 0.25, 0.05]} />
              <meshBasicMaterial color="#fff6d8" toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

const BOMB_POOL = 24;
const BLAST_POOL = 12;
export function Nukes() {
  const bombs = useRef<(THREE.Mesh | null)[]>([]);
  const blasts = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < BOMB_POOL; i++) {
      const m = bombs.current[i], b = runtime.bombs[i];
      if (!m) continue;
      m.visible = !!b;
      if (b) m.position.set(b.x, b.y, b.z);
    }
    for (let i = 0; i < BLAST_POOL; i++) {
      const m = blasts.current[i], b = runtime.blasts[i];
      if (!m) continue;
      m.visible = !!b;
      if (!b) continue;
      const k = 1 - b.life / 1.4;
      m.position.set(b.x, b.y, b.z);
      m.scale.setScalar(2 + k * (b.radius ?? NUKE_RADIUS));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
  });
  return (
    <>
      {Array.from({ length: BOMB_POOL }, (_, i) => (
        <mesh key={i} ref={(el) => { bombs.current[i] = el; }} visible={false}>
          <capsuleGeometry args={[0.35, 1.2, 4, 8]} />
          <meshStandardMaterial color="#2f3a2a" />
        </mesh>
      ))}
      {Array.from({ length: BLAST_POOL }, (_, i) => (
        <mesh key={i} ref={(el) => { blasts.current[i] = el; }} visible={false}>
          <sphereGeometry args={[1, 20, 14]} />
          <meshBasicMaterial color="#ffb347" transparent opacity={0.8} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

const BEAM_H = 600;
const DISTRICT_COLORS = ["#8b5cf6", "#f59e0b", "#38bdf8", "#f43f5e", "#22c55e", "#eab308", "#06b6d4", "#ec4899", "#a3e635", "#fb923c", "#60a5fa", "#e879f9"];

function Beam({ x, y, z, color, width = 2.2 }: { x: number; y: number; z: number; color: string; width?: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, BEAM_H / 2, 0]}>
        <cylinderGeometry args={[width * 0.6, width, BEAM_H, 10, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, BEAM_H / 2, 0]}>
        <cylinderGeometry args={[width * 0.2, width * 0.35, BEAM_H, 8, 1, true]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function Beacons() {
  const mapId = useGameStore((s) => s.mapId);
  const train = useRef<THREE.Group>(null);
  useFrame(() => {
    const c = trainCars[1]!;
    train.current?.position.set(c.x, 21, c.z);
  });
  return (
    <>
      {POIS.map((p, i) => <Beam key={p.name} x={p.x} y={mapId === "sky" ? 18 : 0} z={p.z} color={DISTRICT_COLORS[i % DISTRICT_COLORS.length]!} width={3} />)}
      {TOWER_TOPS.map((t, i) => <Beam key={i} x={t.x} y={t.y} z={t.z} color="#fde68a" width={1.4} />)}
      {mapId === "city" && (
        <group ref={train}>
          <Beam x={0} y={0} z={0} color="#10f0a0" width={2.6} />
        </group>
      )}
    </>
  );
}

/** Flying Helicarrier / Sky-Dreadnought with walkable flight deck, bow launch pad & Bridge Vault. */
export function SkyDreadnought() {
  const grp = useRef<THREE.Group>(null);
  const gateRefs = useRef<(THREE.Group | null)[]>([]);
  const vaultOpened = useGameStore((s) => s.skyCarrierVaultOpened);
  const vaultShielded = useGameStore((s) => s.heistVaultShielded);
  useGameStore((s) => s.heistTurretsDestroyed);
  useGameStore((s) => s.runSeed);
  const battleMode = useGameStore((s) => s.battleMode);
  const heistStage = useGameStore((s) => s.heistStage);
  const heist = battleMode === "heist" || battleMode === "heist_tutorial";
  useFrame(({ clock }) => {
    const sc = runtime.skyCarrier;
    if (!grp.current) return;
    grp.current.visible = sc.active;
    if (!sc.active) return;
    const bob = heist ? 0 : Math.sin(clock.elapsedTime * 0.9) * 0.6;
    grp.current.position.set(sc.x, sc.y + bob, sc.z);
    grp.current.rotation.y = sc.yaw;
    if (heist && sc.laserGates.length > 0) {
      const clk = useGameStore.getState().phase === "playing" ? runtime.clock : clock.elapsedTime;
      for (let i = 0; i < sc.laserGates.length; i++) {
        const g = gateRefs.current[i];
        const gate = sc.laserGates[i];
        if (g && gate) g.visible = isHeistLaserGateActive(gate, clk);
      }
    }
  });
  return (
    <group ref={grp} scale={heist ? 2.2 : 1}>
      {/* Main armored flight deck & angled hull underbelly */}
      <mesh position={[0, 2.2, 0]} receiveShadow>
        <boxGeometry args={[40, 4.4, 108]} />
        <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.38} />
      </mesh>
      <mesh position={[0, -0.8, 0]}>
        <boxGeometry args={[26, 3.2, 82]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* Flight deck center runway stripe + cyan edge rails */}
      <mesh position={[0, 4.45, -4]}>
        <boxGeometry args={[2.6, 0.08, 86]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
      <mesh position={[-19.2, 4.5, 0]}>
        <boxGeometry args={[0.8, 0.25, 104]} />
        <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
      </mesh>
      <mesh position={[19.2, 4.5, 0]}>
        <boxGeometry args={[0.8, 0.25, 104]} />
        <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
      </mesh>
      {/* 4 Anti-Gravity Repulsor Nacelles */}
      {([[-23, -34], [23, -34], [-23, 34], [23, 34]] as const).map(([nx, nz], i) => (
        <group key={i} position={[nx, 1.5, nz]}>
          <mesh>
            <cylinderGeometry args={[6.5, 5.2, 3.2, 14]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, -1.5, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[4.8, 0.45, 8, 20]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Starboard Bridge Command Island */}
      <mesh position={[13.5, 8.2, 18]}>
        <boxGeometry args={[9, 7.6, 22]} />
        <meshStandardMaterial color="#475569" metalness={0.45} roughness={0.4} />
      </mesh>
      <mesh position={[13.5, 10.6, 18]}>
        <boxGeometry args={[9.4, 1.6, 16]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
      {/* Bow Skydive Launch Pad */}
      <mesh position={[0, 4.55, -44]}>
        <cylinderGeometry args={[3.2, 3.5, 0.25, 18]} />
        <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.7} />
      </mesh>
      {/* Bridge Omega Vault Core (Press F / Loot or shoot!) */}
      <mesh position={[0, 6.2, 30]}>
        <boxGeometry args={[5.5, 3.6, 5.5]} />
        <meshStandardMaterial
          color={vaultOpened ? "#334155" : "#ec4899"}
          emissive={vaultOpened ? "#000000" : "#ec4899"}
          emissiveIntensity={vaultOpened ? 0 : 1.15}
          metalness={0.5}
          roughness={0.25}
        />
      </mesh>
      {!vaultOpened && <Beam x={0} y={4.5} z={30} color={heist && vaultShielded ? "#38bdf8" : "#ec4899"} width={2.2} />}
      {heist && vaultShielded && !vaultOpened && (
        <group position={[0, 6.2, 30]}>
          <mesh>
            <sphereGeometry args={[4.4, 18, 14]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.22} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[4.48, 12, 10]} />
            <meshBasicMaterial color="#7dd3fc" wireframe transparent opacity={0.45} toneMapped={false} />
          </mesh>
        </group>
      )}
      {heist && (
        <>
          {/* 2 Extra Mid-Ship Repulsor Nacelles (6 Total in Heist) */}
          {([[-25, 0], [25, 0]] as const).map(([nx, nz], i) => (
            <group key={`mid-nac-${i}`} position={[nx, 1.5, nz]}>
              <mesh>
                <cylinderGeometry args={[6.8, 5.4, 3.4, 14]} />
                <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, -1.6, 0]} rotation-x={Math.PI / 2}>
                <torusGeometry args={[5.0, 0.45, 8, 20]} />
                <meshBasicMaterial color="#ec4899" toneMapped={false} />
              </mesh>
            </group>
          ))}
          {/* Bow Bastion Blast Walls (matched to 2.2x addDynamicBox) */}
          {([-10, 10] as const).map((bx, i) => (
            <group key={`bow-wall-${i}`} position={[bx, 5.5, -28.18]}>
              <mesh>
                <boxGeometry args={[10, 2.2, 1.9]} />
                <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.3} />
              </mesh>
              <mesh position={[0, 1.15, 0]}>
                <boxGeometry args={[10.1, 0.16, 2.0]} />
                <meshBasicMaterial color="#38bdf8" toneMapped={false} />
              </mesh>
            </group>
          ))}
          {/* Mid-Deck Armored Bunkers */}
          {([-8.18, 8.18] as const).map((mx, i) => (
            <group key={`mid-bunk-${i}`} position={[mx, 5.22, -6.36]}>
              <mesh>
                <boxGeometry args={[7.27, 1.64, 1.64]} />
                <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.85, 0]}>
                <boxGeometry args={[7.35, 0.14, 1.7]} />
                <meshBasicMaterial color="#f59e0b" toneMapped={false} />
              </mesh>
            </group>
          ))}
          <group position={[0, 5.22, 6.36]}>
            <mesh>
              <boxGeometry args={[10.9, 1.64, 1.64]} />
              <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.85, 0]}>
              <boxGeometry args={[11.0, 0.14, 1.7]} />
              <meshBasicMaterial color="#f59e0b" toneMapped={false} />
            </mesh>
          </group>
          {/* Twin Armored Citadel Towers */}
          {([-10.9, 10.9] as const).map((tx, i) => (
            <group key={`citadel-${i}`} position={[tx, 6.9, 19.09]}>
              <mesh>
                <boxGeometry args={[5.45, 5.0, 6.36]} />
                <meshStandardMaterial color="#1e1b4b" metalness={0.6} roughness={0.32} />
              </mesh>
              <mesh position={[0, 2.55, 0]}>
                <boxGeometry args={[5.6, 0.28, 6.5]} />
                <meshBasicMaterial color="#a855f7" toneMapped={false} />
              </mesh>
            </group>
          ))}
          {/* Aft Vault Perimeter Bastions */}
          {([-7.27, 7.27] as const).map((ax, i) => (
            <group key={`aft-wall-${i}`} position={[ax, 5.42, 23.64]}>
              <mesh>
                <boxGeometry args={[5.45, 2.05, 1.6]} />
                <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[0, 1.06, 0]}>
                <boxGeometry args={[5.55, 0.15, 1.65]} />
                <meshBasicMaterial color="#ec4899" toneMapped={false} />
              </mesh>
            </group>
          ))}
          {/* Destructible Fortified Deck AA Laser Turrets */}
          {runtime.skyCarrier.aaTurrets.map((tur, i) => {
            const dead = tur.destroyed;
            return (
              <group key={`aa-tur-${i}`} position={[tur.lx / 2.2, 5.13, tur.lz / 2.2]}>
                <mesh>
                  <boxGeometry args={[2.36, 1.45, 2.36]} />
                  <meshStandardMaterial color={dead ? "#18181b" : "#4c0519"} metalness={0.65} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.9, 0]}>
                  <sphereGeometry args={[0.95, 10, 8]} />
                  <meshStandardMaterial
                    color={dead ? "#27272a" : "#f43f5e"}
                    emissive={dead ? "#000000" : "#e11d48"}
                    emissiveIntensity={dead ? 0 : 1.2}
                  />
                </mesh>
                <mesh position={[0, 1.35, -0.6]} rotation-x={dead ? 0.95 : Math.PI / 4}>
                  <cylinderGeometry args={[0.16, 0.22, 1.5, 8]} />
                  <meshStandardMaterial color={dead ? "#3f3f46" : "#94a3b8"} metalness={0.8} roughness={0.2} />
                </mesh>
                {!dead && <Beam x={0} y={1.2} z={0} color="#fb7185" width={0.45} />}
              </group>
            );
          })}
          {/* Pulsing Laser Security Grids across Center Deck */}
          {runtime.skyCarrier.laserGates.map((gate, gi) => (
            <group key={`l-gate-${gi}`} position={[0, 4.45, gate.z / 2.2]}>
              {([-gate.xSpan / 4.4, gate.xSpan / 4.4] as const).map((px, pi) => (
                <mesh key={pi} position={[px, 0.85, 0]}>
                  <boxGeometry args={[0.45, 1.7, 0.45]} />
                  <meshStandardMaterial color="#18181b" emissive="#dc2626" emissiveIntensity={0.6} />
                </mesh>
              ))}
              <group ref={(el) => { gateRefs.current[gi] = el; }}>
                {[0.45, 0.95, 1.45].map((ly, bi) => (
                  <mesh key={bi} position={[0, ly, 0]} rotation-z={Math.PI / 2}>
                    <cylinderGeometry args={[0.07, 0.07, gate.xSpan / 2.2, 6]} />
                    <meshBasicMaterial color="#ef4444" toneMapped={false} />
                  </mesh>
                ))}
              </group>
            </group>
          ))}
          {/* Deck Extraction Beacon Rings (pulse gold/emerald once Vault is breached) */}
          {heistStage === "extract" && (
            <group position={[0, 4.55, 0]}>
              <mesh rotation-x={Math.PI / 2}>
                <torusGeometry args={[12, 0.45, 8, 32]} />
                <meshBasicMaterial color="#10b981" toneMapped={false} />
              </mesh>
              <Beam x={0} y={0} z={0} color="#10b981" width={3.6} />
            </group>
          )}
        </>
      )}
    </group>
  );
}

/** Energy Shield Bubble & Nitro Turbo Ring around player's active vehicle. */
export function VehicleAbilityFx() {
  const grp = useRef<THREE.Group>(null);
  const shMesh = useRef<THREE.Mesh>(null);
  const turboMesh = useRef<THREE.Mesh>(null);
  const active = useGameStore((s) => s.vehShieldLeft > 0 || s.vehTurboLeft > 0);
  useFrame(({ clock }) => {
    if (!grp.current) return;
    const st = useGameStore.getState();
    const on = st.vehShieldLeft > 0 || st.vehTurboLeft > 0;
    grp.current.visible = on;
    if (!on) return;
    grp.current.position.set(runtime.player.x, runtime.altitude + 1.4, runtime.player.z);
    if (shMesh.current) {
      shMesh.current.visible = st.vehShieldLeft > 0;
      const sc = 1 + Math.sin(clock.elapsedTime * 7) * 0.04;
      shMesh.current.scale.setScalar(sc);
      shMesh.current.rotation.y += 0.02;
    }
    if (turboMesh.current) {
      turboMesh.current.visible = st.vehTurboLeft > 0;
      turboMesh.current.rotation.z += 0.14;
    }
  });
  if (!active) return null;
  return (
    <group ref={grp}>
      <mesh ref={shMesh}>
        <sphereGeometry args={[4.4, 18, 14]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.24} wireframe depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={turboMesh} rotation-x={Math.PI / 2}>
        <torusGeometry args={[3.4, 0.28, 8, 24]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.75} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
