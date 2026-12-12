import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import corvetteAsset from "../assets/models/corvette.glb.asset.json";
import subAsset from "../assets/models/missile-submarine.glb.asset.json";
import carrierAsset from "../assets/models/naval-carrier.glb.asset.json";
import linerAsset from "../assets/models/pool-liner.glb.asset.json";
import { ARCHIPELAGO_WORLD, NAVAL_SUBSONIC_SPEED, navalFleet, type NavalLounger, type NavalPalm } from "../lib/naval";

const CARRIER_URL = carrierAsset.url;
const LINER_URL = linerAsset.url;
const CORVETTE_URL = corvetteAsset.url;
const SUB_URL = subAsset.url;

const CARRIER_POS: [number, number, number] = [-145, 0, 0];
const MISSILE_POOL = 20;
const BEAM_H = 480;

type BoundaryProps = { fallback: ReactNode; children: ReactNode };
type BoundaryState = { failed: boolean };

class ModelBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  override componentDidCatch() {
    // Fallback procedural hull stays visible when a model URL cannot be loaded.
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function NormalizedGlb({
  url,
  targetLength,
  lengthAxis,
  yOffset,
}: {
  url: string;
  targetLength: number;
  lengthAxis: "x" | "z";
  yOffset: number;
}) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => {
    const root = new THREE.Group();
    const clone = scene.clone(true);
    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    root.add(clone);
    root.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(clone);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    // Align the model's longest horizontal axis with the gameplay axis.
    if (lengthAxis === "x" && rawSize.z > rawSize.x) {
      clone.rotation.y = Math.PI / 2;
    } else if (lengthAxis === "z" && rawSize.x > rawSize.z) {
      clone.rotation.y = Math.PI / 2;
    }
    clone.updateMatrixWorld(true);

    const alignedBox = new THREE.Box3().setFromObject(clone);
    const alignedSize = new THREE.Vector3();
    alignedBox.getSize(alignedSize);
    const span = lengthAxis === "x" ? alignedSize.x : alignedSize.z;
    const scale = span > 0.001 ? targetLength / span : 1;
    clone.scale.setScalar(scale);
    clone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    clone.position.x -= center.x;
    clone.position.z -= center.z;
    clone.position.y += yOffset - scaledBox.min.y;
    return root;
  }, [scene, targetLength, lengthAxis, yOffset]);

  return <primitive object={model} />;
}

function ShipModel({
  url,
  targetLength,
  lengthAxis,
  yOffset,
  fallback,
}: {
  url: string;
  targetLength: number;
  lengthAxis: "x" | "z";
  yOffset: number;
  fallback: ReactNode;
}) {
  return (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <NormalizedGlb
          url={url}
          targetLength={targetLength}
          lengthAxis={lengthAxis}
          yOffset={yOffset}
        />
      </Suspense>
    </ModelBoundary>
  );
}

function CarrierFallback() {
  return (
    <group>
      <mesh position={[0, 8, 0]} castShadow receiveShadow>
        <boxGeometry args={[186, 16, 42]} />
        <meshStandardMaterial color="#4e585d" roughness={0.7} metalness={0.35} />
      </mesh>
      <mesh position={[0, 16.2, 0]} receiveShadow>
        <boxGeometry args={[192, 0.8, 54]} />
        <meshStandardMaterial color="#374046" roughness={0.85} />
      </mesh>
      <mesh position={[28, 25, -18]} castShadow>
        <boxGeometry args={[28, 17, 10]} />
        <meshStandardMaterial color="#5f6b70" roughness={0.65} />
      </mesh>
    </group>
  );
}

function LinerFallback() {
  return (
    <group>
      <mesh position={[0, 3.8, 0]} castShadow receiveShadow>
        <boxGeometry args={[18, 7.6, 84]} />
        <meshStandardMaterial color="#dce4ea" roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 7.8, -6]}>
        <boxGeometry args={[11, 0.35, 32]} />
        <meshStandardMaterial color="#0ea5e9" emissive="#0284c7" emissiveIntensity={0.45} roughness={0.15} />
      </mesh>
      <mesh position={[0, 11.5, 22]} castShadow>
        <boxGeometry args={[14, 7.5, 24]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.4} />
      </mesh>
    </group>
  );
}

function CorvetteFallback() {
  return (
    <group>
      <mesh position={[0, 2.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[10, 4.6, 42]} />
        <meshStandardMaterial color="#5d6a70" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[0, 6.1, -3]} castShadow>
        <boxGeometry args={[7, 3.6, 15]} />
        <meshStandardMaterial color="#4a565b" roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  );
}

function SubmarineFallback() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} rotation-x={Math.PI / 2} castShadow>
        <capsuleGeometry args={[2.1, 22, 6, 12]} />
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh position={[0, 3.1, -2]} castShadow>
        <boxGeometry args={[2.2, 3.2, 6.5]} />
        <meshStandardMaterial color="#273444" roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  );
}

function CoconutTree({ palm }: { palm: NavalPalm }) {
  const fronds = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <group position={[palm.x, palm.y, palm.z]} rotation-y={palm.rot} scale={palm.scale}>
      {/* Segmented curved coconut palm trunk */}
      <mesh position={[0, 1.3, 0.1]} rotation-x={0.07} castShadow>
        <cylinderGeometry args={[0.28, 0.42, 2.7, 7]} />
        <meshStandardMaterial color="#7a5230" roughness={0.95} />
      </mesh>
      <mesh position={[0, 3.7, 0.35]} rotation-x={0.14} castShadow>
        <cylinderGeometry args={[0.22, 0.29, 2.6, 7]} />
        <meshStandardMaterial color="#875d39" roughness={0.95} />
      </mesh>
      <mesh position={[0, 5.9, 0.72]} rotation-x={0.2} castShadow>
        <cylinderGeometry args={[0.16, 0.22, 2.2, 7]} />
        <meshStandardMaterial color="#6e4829" roughness={0.95} />
      </mesh>

      {/* Coconut cluster & arching palm fronds */}
      <group position={[0, 6.95, 0.92]}>
        {[
          [-0.24, -0.25, 0.18],
          [0.24, -0.22, 0.12],
          [0, -0.28, -0.24],
        ].map(([cx, cy, cz], ci) => (
          <mesh key={ci} position={[cx!, cy!, cz!]} castShadow>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshStandardMaterial color="#4a2e16" roughness={0.85} />
          </mesh>
        ))}

        {fronds.map((f) => {
          const angle = (f / fronds.length) * Math.PI * 2;
          return (
            <group key={f} rotation-y={angle}>
              <mesh position={[0, 0.15, 1.45]} rotation-x={0.28} castShadow>
                <boxGeometry args={[0.62, 0.08, 2.9]} />
                <meshStandardMaterial color={f % 2 === 0 ? "#2e7d32" : "#388e3c"} roughness={0.75} />
              </mesh>
              <mesh position={[0, -0.45, 3.15]} rotation-x={0.72} castShadow>
                <boxGeometry args={[0.45, 0.06, 1.75]} />
                <meshStandardMaterial color="#1b5e20" roughness={0.8} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function SunbathingBed({ lounger }: { lounger: NavalLounger }) {
  return (
    <group position={[lounger.x, lounger.y, lounger.z]} rotation-y={lounger.yaw}>
      {/* Teak wood lounge frame */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.14, 2.25]} />
        <meshStandardMaterial color="#8c6239" roughness={0.8} />
      </mesh>
      {[-0.45, 0.45].map((lx) =>
        [-0.9, 0.9].map((lz) => (
          <mesh key={`${lx}-${lz}`} position={[lx, 0.12, lz]}>
            <boxGeometry args={[0.09, 0.24, 0.09]} />
            <meshStandardMaterial color="#6e4b2a" roughness={0.85} />
          </mesh>
        )),
      )}
      {/* Cushion mattress & raised backrest */}
      <mesh position={[0, 0.39, 0.22]} castShadow>
        <boxGeometry args={[0.92, 0.12, 1.6]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.62, -0.78]} rotation-x={-0.55} castShadow>
        <boxGeometry args={[0.92, 0.12, 0.72]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.65} />
      </mesh>
      {/* Beach towel */}
      <mesh position={[0, 0.46, 0.34]}>
        <boxGeometry args={[0.78, 0.03, 1.05]} />
        <meshStandardMaterial color={lounger.color} roughness={0.9} />
      </mesh>
      {/* Side table & umbrella */}
      {lounger.umbrella && (
        <group position={[1.05, 0, -0.4]}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.32, 0.32, 0.06, 10]} />
            <meshStandardMaterial color="#a47549" roughness={0.75} />
          </mesh>
          <mesh position={[0, 1.3, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 2.6, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0, 2.55, 0]} castShadow>
            <coneGeometry args={[1.65, 0.58, 12]} />
            <meshStandardMaterial color={lounger.color} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function IslandShallows() {
  const foamRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    foamRefs.current.forEach((m, i) => {
      if (!m) return;
      const pulse = 1 + Math.sin(t * 1.4 + i * 0.7) * 0.025;
      m.scale.set(pulse, pulse, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(t * 1.8 + i) * 0.08;
    });
  });

  return (
    <group>
      {ARCHIPELAGO_WORLD.islands.map((isl, i) => (
        <group key={isl.name} position={[isl.x, 0, isl.z]}>
          {/* Turquoise shallow reef shelf around each island */}
          <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
            <planeGeometry args={[isl.w + (isl.beach ? 44 : 26), isl.d + (isl.beach ? 44 : 26)]} />
            <meshBasicMaterial
              color={isl.beach ? "#2dd4bf" : "#0ea5e9"}
              transparent
              opacity={isl.beach ? 0.36 : 0.24}
              depthWrite={false}
            />
          </mesh>
          {/* Animated surf foam edge */}
          <mesh
            ref={(el) => {
              foamRefs.current[i] = el;
            }}
            rotation-x={-Math.PI / 2}
            position-y={0.08}
          >
            <planeGeometry args={[isl.w + (isl.beach ? 24 : 12), isl.d + (isl.beach ? 24 : 12)]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CarrierBeacon() {
  return (
    <group position={[CARRIER_POS[0], 17, CARRIER_POS[2]]}>
      <mesh position={[0, BEAM_H / 2, 0]}>
        <cylinderGeometry args={[2, 3.2, BEAM_H, 10, 1, true]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          fog={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function NavalScene() {
  const carrierRef = useRef<THREE.Group>(null);
  const vesselRefs = useRef<(THREE.Group | null)[]>([]);
  const vesselWakes = useRef<(THREE.Mesh | null)[]>([]);
  const subRefs = useRef<(THREE.Group | null)[]>([]);
  const subWakes = useRef<(THREE.Mesh | null)[]>([]);
  const missileRefs = useRef<(THREE.Group | null)[]>([]);
  const poolShimmerRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    useGLTF.preload(CARRIER_URL);
    useGLTF.preload(LINER_URL);
    useGLTF.preload(CORVETTE_URL);
    useGLTF.preload(SUB_URL);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    if (carrierRef.current) {
      carrierRef.current.position.set(
        CARRIER_POS[0],
        CARRIER_POS[1] + Math.sin(t * 0.45) * 0.14,
        CARRIER_POS[2],
      );
      carrierRef.current.rotation.set(
        Math.cos(t * 0.28) * 0.003,
        0,
        Math.sin(t * 0.33) * 0.004,
      );
    }

    if (poolShimmerRef.current) {
      const mat = poolShimmerRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.35 + Math.sin(t * 2.4) * 0.15;
    }

    // Moving surface fleet: 3 luxury liners + 9 corvettes.
    navalFleet.vessels.forEach((v, i) => {
      const g = vesselRefs.current[i];
      if (!g) return;
      const wavePhase = t * 1.15 + i * 1.9;
      const bob = Math.sin(wavePhase) * (v.kind === "liner" ? 0.28 : 0.36);
      const roll = Math.sin(wavePhase * 0.8) * (v.kind === "liner" ? 0.014 : 0.028);
      const pitch = Math.cos(wavePhase * 0.65) * 0.012;
      g.position.set(v.x, v.y + bob, v.z);
      g.rotation.set(pitch, v.yaw, roll, "YXZ");

      const wake = vesselWakes.current[i];
      if (wake) {
        const stretch = 1 + Math.sin(t * 3.5 + i) * 0.12 + Math.min(v.speed, 30) * 0.03;
        wake.scale.set(1, 1, stretch);
        const mat = wake.material as THREE.MeshBasicMaterial;
        mat.opacity = v.speed > 0.5 ? 0.3 + Math.sin(t * 4 + i) * 0.08 : 0.05;
      }
    });

    // Five moving / player-pilotable missile submarines.
    navalFleet.submarines.forEach((sb, i) => {
      const g = subRefs.current[i];
      if (!g) return;
      const fast = sb.speed > 90;
      const supersonic = sb.speed >= NAVAL_SUBSONIC_SPEED * 0.8;
      const phase = t * (fast ? 3.2 : 1.0) + i * 1.3;
      const bob = Math.sin(phase) * (fast ? 0.12 : 0.25);
      const roll = Math.sin(phase * 0.7) * 0.018;
      const pitch = Math.cos(phase * 0.6) * (fast ? 0.008 : 0.016);
      g.position.set(sb.x, sb.y + bob, sb.z);
      g.rotation.set(pitch, sb.yaw, roll, "YXZ");

      const wake = subWakes.current[i];
      if (wake) {
        const len = 1 + Math.min(sb.speed, NAVAL_SUBSONIC_SPEED) * 0.012;
        wake.scale.set(fast ? 1.4 : 1, 1, len);
        const mat = wake.material as THREE.MeshBasicMaterial;
        mat.color.set(supersonic ? "#67e8f9" : "#e0f2fe");
        mat.opacity = sb.speed > 1 ? (supersonic ? 0.62 : 0.32) : 0.04;
      }
    });

    for (let i = 0; i < MISSILE_POOL; i++) {
      const g = missileRefs.current[i];
      const m = navalFleet.missiles[i];
      if (!g) continue;
      g.visible = !!m;
      if (!m) continue;
      g.position.set(m.x, m.y, m.z);
      g.rotation.set(0, m.yaw, 0);
    }
  });

  return (
    <group>
      <IslandShallows />

      {/* Coconut trees and sunbathing beds across beach islands */}
      {ARCHIPELAGO_WORLD.palms.map((palm, i) => (
        <CoconutTree key={`palm-${i}`} palm={palm} />
      ))}
      {ARCHIPELAGO_WORLD.loungers.map((lounger, i) => (
        <SunbathingBed key={`bed-${i}`} lounger={lounger} />
      ))}

      {/* Fixed hero aircraft carrier aligned with the walkable flight deck */}
      <group ref={carrierRef} position={CARRIER_POS}>
        <ShipModel
          url={CARRIER_URL}
          targetLength={196}
          lengthAxis="x"
          yOffset={-5}
          fallback={<CarrierFallback />}
        />
      </group>
      <CarrierBeacon />

      {/* Luxury Liners + Escort Corvettes */}
      {navalFleet.vessels.map((v, i) => {
        const liner = v.kind === "liner";
        return (
          <group
            key={v.id}
            ref={(el) => {
              vesselRefs.current[i] = el;
            }}
          >
            <ShipModel
              url={liner ? LINER_URL : CORVETTE_URL}
              targetLength={liner ? 88 : 44}
              lengthAxis="z"
              yOffset={liner ? -2.2 : -1.5}
              fallback={liner ? <LinerFallback /> : <CorvetteFallback />}
            />
            {liner && i === 0 && (
              <mesh ref={poolShimmerRef} rotation-x={-Math.PI / 2} position={[0, 8.08, -6]}>
                <planeGeometry args={[10.5, 28]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#0ea5e9"
                  emissiveIntensity={0.4}
                  roughness={0.1}
                  metalness={0.25}
                  transparent
                  opacity={0.78}
                />
              </mesh>
            )}
            <mesh
              ref={(el) => {
                vesselWakes.current[i] = el;
              }}
              rotation-x={-Math.PI / 2}
              position={[0, 0.08, liner ? 54 : 30]}
            >
              <planeGeometry args={[liner ? 15 : 8, liner ? 32 : 20]} />
              <meshBasicMaterial
                color="#e0f2fe"
                transparent
                opacity={0.3}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Five supersonic missile submarines */}
      {navalFleet.submarines.map((sb, i) => (
        <group
          key={sb.id}
          ref={(el) => {
            subRefs.current[i] = el;
          }}
        >
          <ShipModel
            url={SUB_URL}
            targetLength={30}
            lengthAxis="z"
            yOffset={-1.2}
            fallback={<SubmarineFallback />}
          />
          <mesh
            ref={(el) => {
              subWakes.current[i] = el;
            }}
            rotation-x={-Math.PI / 2}
            position={[0, -0.55, 22]}
          >
            <planeGeometry args={[5.5, 18]} />
            <meshBasicMaterial
              color="#e0f2fe"
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* Pooled naval missiles */}
      {Array.from({ length: MISSILE_POOL }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            missileRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.32, 2.2, 4, 8]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 1.8]} rotation-x={Math.PI / 2}>
            <coneGeometry args={[0.45, 2.2, 8]} />
            <meshBasicMaterial color="#fb923c" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
