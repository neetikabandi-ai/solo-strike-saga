import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { navalFleet } from "../lib/naval";
import carrierAsset from "../assets/models/naval-carrier.glb.asset.json";
import linerAsset from "../assets/models/pool-liner.glb.asset.json";
import corvetteAsset from "../assets/models/corvette.glb.asset.json";
import subAsset from "../assets/models/missile-submarine.glb.asset.json";

class ModelErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function GltfShip({
  url,
  targetLength,
  alignAxis,
  baseY,
}: {
  url: string;
  targetLength: number;
  alignAxis: "x" | "z";
  baseY: number;
}) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => {
    const root = new THREE.Group();
    const clone = scene.clone(true);
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const horizX = Math.max(size.x, 0.001);
    const horizZ = Math.max(size.z, 0.001);
    const rotateHalfPi = alignAxis === "z" ? horizX > horizZ : horizZ > horizX;
    const longSide = rotateHalfPi
      ? alignAxis === "z"
        ? horizX
        : horizZ
      : alignAxis === "z"
        ? horizZ
        : horizX;
    const scale = targetLength / Math.max(longSide, 0.001);

    clone.position.set(-center.x, -box.min.y, -center.z);
    const inner = new THREE.Group();
    inner.add(clone);
    if (rotateHalfPi) inner.rotation.y = Math.PI / 2;
    inner.scale.setScalar(scale);
    inner.position.y = baseY;
    root.add(inner);
    return root;
  }, [scene, targetLength, alignAxis, baseY]);

  return <primitive object={model} />;
}

function ShipModel({
  url,
  targetLength,
  alignAxis,
  baseY,
  fallback,
}: {
  url: string;
  targetLength: number;
  alignAxis: "x" | "z";
  baseY: number;
  fallback: ReactNode;
}) {
  return (
    <ModelErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <GltfShip url={url} targetLength={targetLength} alignAxis={alignAxis} baseY={baseY} />
      </Suspense>
    </ModelErrorBoundary>
  );
}

function CarrierFallback() {
  return (
    <group>
      <mesh position={[0, 8.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[186, 16, 44]} />
        <meshStandardMaterial color="#4a5568" roughness={0.7} metalness={0.35} />
      </mesh>
      <mesh position={[0, 16.4, 0]} receiveShadow>
        <boxGeometry args={[190, 0.6, 56]} />
        <meshStandardMaterial color="#64748b" roughness={0.65} metalness={0.25} />
      </mesh>
      <mesh position={[28, 24, -20]} castShadow>
        <boxGeometry args={[28, 15, 10]} />
        <meshStandardMaterial color="#718096" roughness={0.6} />
      </mesh>
    </group>
  );
}

function LinerFallback({ deckW, deckL, deckY }: { deckW: number; deckL: number; deckY: number }) {
  return (
    <group>
      <mesh position={[0, deckY / 2 - 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[deckW, deckY, deckL]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
      </mesh>
      <mesh position={[0, deckY + 0.1, -6]}>
        <boxGeometry args={[deckW * 0.55, 0.2, deckL * 0.35]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, deckY + 3, 18]} castShadow>
        <boxGeometry args={[deckW * 0.7, 5, 18]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
    </group>
  );
}

function CorvetteFallback({ deckW, deckL, deckY }: { deckW: number; deckL: number; deckY: number }) {
  return (
    <group>
      <mesh position={[0, deckY / 2 - 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[deckW, deckY, deckL]} />
        <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[0, deckY + 1.8, 3]} castShadow>
        <boxGeometry args={[deckW * 0.65, 3.6, deckL * 0.35]} />
        <meshStandardMaterial color="#64748b" roughness={0.5} metalness={0.35} />
      </mesh>
    </group>
  );
}

function SubmarineFallback() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} rotation-x={Math.PI / 2} castShadow>
        <capsuleGeometry args={[2.1, 28, 6, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0, 2.4, -2]} castShadow>
        <boxGeometry args={[1.6, 2.6, 5.5]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  );
}

const MISSILE_POOL = 24;

export function NavalFleet() {
  const vesselRefs = useRef<(THREE.Group | null)[]>([]);
  const subRefs = useRef<(THREE.Group | null)[]>([]);
  const missileRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(() => {
    for (let i = 0; i < navalFleet.vessels.length; i++) {
      const v = navalFleet.vessels[i];
      const g = vesselRefs.current[i];
      if (!v || !g) continue;
      g.position.set(v.x, v.y, v.z);
      g.rotation.y = v.yaw;
    }
    for (let i = 0; i < navalFleet.submarines.length; i++) {
      const sb = navalFleet.submarines[i];
      const g = subRefs.current[i];
      if (!sb || !g) continue;
      g.position.set(sb.x, sb.y, sb.z);
      g.rotation.y = sb.yaw;
    }
    for (let i = 0; i < MISSILE_POOL; i++) {
      const m = missileRefs.current[i];
      const ms = navalFleet.missiles[i];
      if (!m) continue;
      m.visible = !!ms;
      if (ms) {
        m.position.set(ms.x, ms.y, ms.z);
        m.rotation.y = ms.yaw;
      }
    }
  });

  return (
    <group>
      <group position={[-145, 0, 0]}>
        <ShipModel
          url={carrierAsset.url}
          targetLength={196}
          alignAxis="x"
          baseY={-1}
          fallback={<CarrierFallback />}
        />
      </group>

      {navalFleet.vessels.map((v, i) => (
        <group
          key={v.id}
          ref={(el) => {
            vesselRefs.current[i] = el;
          }}
          position={[v.x, v.y, v.z]}
          rotation-y={v.yaw}
        >
          {v.kind === "liner" ? (
            <ShipModel
              url={linerAsset.url}
              targetLength={v.deckL}
              alignAxis="z"
              baseY={-0.8}
              fallback={<LinerFallback deckW={v.deckW} deckL={v.deckL} deckY={v.deckY} />}
            />
          ) : (
            <ShipModel
              url={corvetteAsset.url}
              targetLength={v.deckL}
              alignAxis="z"
              baseY={-0.6}
              fallback={<CorvetteFallback deckW={v.deckW} deckL={v.deckL} deckY={v.deckY} />}
            />
          )}
        </group>
      ))}

      {navalFleet.submarines.map((sb, i) => (
        <group
          key={sb.id}
          ref={(el) => {
            subRefs.current[i] = el;
          }}
          position={[sb.x, sb.y, sb.z]}
          rotation-y={sb.yaw}
        >
          <ShipModel
            url={subAsset.url}
            targetLength={34}
            alignAxis="z"
            baseY={-1.2}
            fallback={<SubmarineFallback />}
          />
        </group>
      ))}

      {Array.from({ length: MISSILE_POOL }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            missileRefs.current[i] = el;
          }}
          visible={false}
          rotation-x={Math.PI / 2}
        >
          <capsuleGeometry args={[0.35, 2.4, 4, 8]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
