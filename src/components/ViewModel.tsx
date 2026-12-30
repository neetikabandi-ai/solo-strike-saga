import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { runtime } from "../lib/runtime";
import { RARITY } from "../lib/weapons";
import { useGameStore } from "../store/useGameStore";

/** First-person gun that follows the camera. Must be mounted after <Player />. */
export function ViewModel() {
  const root = useRef<THREE.Group>(null);
  const gun = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const weapon = useGameStore((s) => s.slots[s.slot] ?? null);
  const dynamiteSelected = useGameStore((s) => s.dynamiteSelected);
  const inIronMan = useGameStore((s) => s.inIronMan);
  const ironManWeapons = useGameStore((s) => s.ironManWeapons);
  const ironManInvisible = useGameStore((s) => s.ironManInvisible);
  const phase = useGameStore((s) => s.phase);
  const paused = useGameStore((s) => s.paused);
  const busy = useGameStore((s) => s.reloading || !!s.using);

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05);
    if (!root.current || !gun.current) return;
    const inOtherVehicle =
      runtime.driving >= 0 ||
      runtime.tank >= 0 ||
      runtime.mech >= 0 ||
      runtime.piloting >= 0 ||
      runtime.hydrofoil >= 0 ||
      runtime.sub >= 0 ||
      runtime.vessel >= 0 ||
      runtime.mooredShip >= 0 ||
      runtime.riding >= 0 ||
      runtime.ridingTrain >= 0;
    root.current.visible = phase === "playing" && !paused && useGameStore.getState().battleMode !== "amongus" && (inIronMan || !!weapon || dynamiteSelected) && !inOtherVehicle;
    root.current.position.copy(camera.position);
    root.current.quaternion.copy(camera.quaternion);
    const ads = (!inIronMan || ironManWeapons) && !dynamiteSelected && runtime.view.ads;
    const hideForScope = (!inIronMan || ironManWeapons) && ads && weapon?.kind === "sniper";
    gun.current.visible = !hideForScope;
    if (paused) return;
    const kick = runtime.muzzle > 0 ? 0.05 : 0;
    const suitGauntlets = inIronMan && !ironManWeapons;
    const tx = suitGauntlets ? 0 : ads ? 0 : 0.24;
    const ty = suitGauntlets ? -0.22 : (ads ? -0.13 : -0.22) + runtime.view.bob - (busy ? 0.18 : 0);
    const tz = suitGauntlets ? -0.45 + kick : (ads ? -0.38 : -0.5) + kick;
    const s = 1 - Math.exp(-18 * dt);
    gun.current.position.x += (tx - gun.current.position.x) * s;
    gun.current.position.y += (ty - gun.current.position.y) * s;
    gun.current.position.z += (tz - gun.current.position.z) * s;
    if (flash.current) flash.current.visible = runtime.muzzle > 0 && !hideForScope;
    runtime.muzzle = Math.max(0, runtime.muzzle - dt);
  });

  const kind = weapon?.kind ?? "ar";
  const accent = RARITY[weapon?.rarity ?? 0]!.color;
  const barrel = kind === "sniper" ? 0.75 : kind === "railgun" ? 0.65 : kind === "shotgun" ? 0.42 : kind === "smg" ? 0.18 : 0.34;
  const bodyLen = kind === "smg" ? 0.34 : 0.5;
  const radius = kind === "shotgun" ? 0.03 : 0.018;

  return (
    <group ref={root}>
      <group ref={gun} position={[0.24, -0.22, -0.5]}>
        {inIronMan && !ironManWeapons ? (
          <group>
            {[-0.26, 0.26].map((gx) => (
              <group key={gx} position={[gx, 0, 0]} rotation={[0.18, gx > 0 ? -0.12 : 0.12, 0]}>
                <mesh>
                  <boxGeometry args={[0.11, 0.09, 0.24]} />
                  <meshStandardMaterial
                    color="#b91c1c"
                    metalness={0.8}
                    roughness={0.22}
                    transparent={ironManInvisible}
                    opacity={ironManInvisible ? 0.22 : 1}
                  />
                </mesh>
                <mesh position={[0, 0.01, -0.13]}>
                  <boxGeometry args={[0.12, 0.095, 0.08]} />
                  <meshStandardMaterial
                    color="#f59e0b"
                    metalness={0.85}
                    roughness={0.18}
                    transparent={ironManInvisible}
                    opacity={ironManInvisible ? 0.22 : 1}
                  />
                </mesh>
                <mesh position={[0, 0.02, -0.175]}>
                  <circleGeometry args={[0.028, 12]} />
                  <meshBasicMaterial color="#38bdf8" toneMapped={false} />
                </mesh>
              </group>
            ))}
          </group>
        ) : dynamiteSelected ? (
          <group rotation={[0.35, -0.2, 0.15]}>
            {[-0.032, 0, 0.032].map((ox, i) => (
              <mesh key={i} position={[ox, 0, (i === 1 ? -0.015 : 0.01)]}>
                <cylinderGeometry args={[0.024, 0.024, 0.24, 8]} />
                <meshStandardMaterial color="#dc2626" roughness={0.45} />
              </mesh>
            ))}
            <mesh>
              <cylinderGeometry args={[0.058, 0.058, 0.045, 10]} />
              <meshStandardMaterial color="#18181b" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.15, 0]}>
              <cylinderGeometry args={[0.006, 0.006, 0.08, 6]} />
              <meshStandardMaterial color="#fde047" />
            </mesh>
            <mesh position={[0, 0.19, 0]}>
              <sphereGeometry args={[0.018, 8, 8]} />
              <meshBasicMaterial color="#fb923c" toneMapped={false} />
            </mesh>
          </group>
        ) : kind === "rpg" ? (
          <group>
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.075, 0.075, 0.85, 12]} />
              <meshStandardMaterial color="#3f4d36" roughness={0.6} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0, -0.46]} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.068, 0.18, 12]} />
              <meshStandardMaterial color="#991b1b" roughness={0.45} metalness={0.3} />
            </mesh>
            <mesh position={[0, -0.09, -0.05]} rotation-x={0.18}>
              <boxGeometry args={[0.045, 0.13, 0.06]} />
              <meshStandardMaterial color="#78350f" />
            </mesh>
            <mesh ref={flash} position={[0, 0, -0.58]} visible={false}>
              <sphereGeometry args={[0.1, 8, 8]} />
              <meshBasicMaterial color="#fb923c" />
            </mesh>
          </group>
        ) : kind === "blackhole" ? (
          <group>
            <mesh>
              <boxGeometry args={[0.11, 0.13, 0.56]} />
              <meshStandardMaterial color="#1e1b4b" roughness={0.3} metalness={0.78} />
            </mesh>
            <mesh position={[0, 0.02, -0.34]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.072, 0.014, 8, 18]} />
              <meshBasicMaterial color="#a855f7" toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.02, -0.34]}>
              <sphereGeometry args={[0.042, 12, 10]} />
              <meshBasicMaterial color="#090314" />
            </mesh>
            <mesh ref={flash} position={[0, 0.02, -0.44]} visible={false}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <meshBasicMaterial color="#c084fc" toneMapped={false} />
            </mesh>
          </group>
        ) : kind === "omegaLaser" ? (
          <group>
            <mesh>
              <boxGeometry args={[0.095, 0.125, 0.52]} />
              <meshStandardMaterial color="#27122a" roughness={0.32} metalness={0.8} />
            </mesh>
            {[-0.036, 0.036].map((rx) => (
              <mesh key={rx} position={[rx, 0.02, -0.55]}>
                <boxGeometry args={[0.022, 0.048, 0.68]} />
                <meshStandardMaterial color="#ec4899" emissive="#f472b6" emissiveIntensity={1} metalness={0.85} roughness={0.18} />
              </mesh>
            ))}
            <mesh position={[0, 0.02, -0.52]}>
              <boxGeometry args={[0.028, 0.028, 0.62]} />
              <meshBasicMaterial color="#fbcfe8" toneMapped={false} />
            </mesh>
            <mesh ref={flash} position={[0, 0.02, -0.9]} visible={false}>
              <sphereGeometry args={[0.1, 8, 8]} />
              <meshBasicMaterial color="#ec4899" toneMapped={false} />
            </mesh>
          </group>
        ) : kind === "railgun" ? (
          <group>
            <mesh>
              <boxGeometry args={[0.09, 0.12, 0.48]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.7} />
            </mesh>
            {[-0.032, 0.032].map((rx) => (
              <mesh key={rx} position={[rx, 0.02, -0.52]}>
                <boxGeometry args={[0.02, 0.05, 0.62]} />
                <meshStandardMaterial color="#0ea5e9" emissive="#38bdf8" emissiveIntensity={0.8} metalness={0.8} roughness={0.2} />
              </mesh>
            ))}
            <mesh position={[0, 0.02, -0.48]}>
              <boxGeometry args={[0.025, 0.025, 0.56]} />
              <meshBasicMaterial color="#bae6fd" toneMapped={false} />
            </mesh>
            <mesh ref={flash} position={[0, 0.02, -0.84]} visible={false}>
              <sphereGeometry args={[0.09, 8, 8]} />
              <meshBasicMaterial color="#38bdf8" />
            </mesh>
          </group>
        ) : kind === "grapple" ? (
          <group>
            <mesh>
              <boxGeometry args={[0.075, 0.1, 0.34]} />
              <meshStandardMaterial color="#eab308" roughness={0.4} metalness={0.4} />
            </mesh>
            <mesh position={[0, 0.01, -0.22]} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.045, 0.16, 4]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.09, 0.04]} rotation-x={0.2}>
              <boxGeometry args={[0.045, 0.12, 0.06]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
            <mesh ref={flash} position={[0, 0.01, -0.32]} visible={false}>
              <sphereGeometry args={[0.05, 8, 8]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          </group>
        ) : kind === "katana" ? (
          <group rotation={[0.42, -0.35, -0.25]}>
            <mesh position={[0, -0.14, 0.02]}>
              <cylinderGeometry args={[0.018, 0.02, 0.24, 8]} />
              <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.01, 0.02]}>
              <boxGeometry args={[0.1, 0.02, 0.05]} />
              <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.36, -0.01]} rotation-x={-0.06}>
              <boxGeometry args={[0.014, 0.72, 0.045]} />
              <meshStandardMaterial color="#e0f2fe" emissive="#22d3ee" emissiveIntensity={1.1} metalness={0.9} roughness={0.12} />
            </mesh>
            <mesh ref={flash} position={[0, 0.42, -0.04]} visible={false}>
              <sphereGeometry args={[0.14, 8, 8]} />
              <meshBasicMaterial color="#67e8f9" transparent opacity={0.8} toneMapped={false} />
            </mesh>
          </group>
        ) : kind === "swarm" ? (
          <group>
            <mesh>
              <boxGeometry args={[0.14, 0.14, 0.62]} />
              <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
            </mesh>
            {[[-0.036, 0.036], [0.036, 0.036], [-0.036, -0.036], [0.036, -0.036]].map(([ox, oy], idx) => (
              <mesh key={idx} position={[ox, oy, -0.34]} rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.022, 0.022, 0.16, 8]} />
                <meshBasicMaterial color="#fb923c" toneMapped={false} />
              </mesh>
            ))}
            <mesh ref={flash} position={[0, 0, -0.46]} visible={false}>
              <sphereGeometry args={[0.12, 8, 8]} />
              <meshBasicMaterial color="#fdba74" toneMapped={false} />
            </mesh>
          </group>
        ) : (
          <>
            <mesh>
              <boxGeometry args={[0.08, 0.11, bodyLen]} />
              <meshStandardMaterial color="#2d3138" roughness={0.6} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0.058, 0]}>
              <boxGeometry args={[0.082, 0.012, bodyLen * 0.8]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.4} />
            </mesh>
            <mesh position={[0, 0.02, -bodyLen / 2 - barrel / 2]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[radius, radius, barrel, 8]} />
              <meshStandardMaterial color="#1c1f24" metalness={0.5} roughness={0.4} />
            </mesh>
            {kind !== "shotgun" && (
              <mesh position={[0, -0.1, -0.06]} rotation-x={0.2}>
                <boxGeometry args={[0.05, 0.14, 0.07]} />
                <meshStandardMaterial color={accent} />
              </mesh>
            )}
            {kind === "sniper" && (
              <mesh position={[0, 0.1, -0.02]} rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.03, 0.03, 0.26, 10]} />
                <meshStandardMaterial color="#111" />
              </mesh>
            )}
            <mesh position={[0, -0.06, bodyLen / 2 - 0.02]}>
              <boxGeometry args={[0.07, 0.14, 0.12]} />
              <meshStandardMaterial color="#6b4a2e" />
            </mesh>
            <mesh ref={flash} position={[0, 0.02, -bodyLen / 2 - barrel - 0.05]} visible={false}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshBasicMaterial color="#ffd27a" />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}
