import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useGameStore } from "../store/useGameStore";

/** Glowing purple storm wall + crisp pulsing next-zone beacon ring. */
export function Zone() {
  const ref = useRef<THREE.Mesh>(null);
  const markerRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const { zoneRadius, zoneX, zoneZ, zoneNext, nextX, nextZ } = useGameStore.getState();
    const pulse = 0.28 + Math.sin(clock.elapsedTime * 2.2) * 0.05;
    if (ref.current) {
      ref.current.position.set(zoneX, 150, zoneZ);
      ref.current.scale.set(Math.max(0.1, zoneRadius), 1, Math.max(0.1, zoneRadius));
      (ref.current.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
    if (markerRef.current) {
      markerRef.current.position.set(nextX, 0.18, nextZ);
      markerRef.current.scale.setScalar(Math.max(0.1, zoneNext));
    }
  });

  return (
    <group>
      <mesh ref={ref}>
        <cylinderGeometry args={[1, 1, 300, 96, 1, true]} />
        <meshBasicMaterial
          color="#a855f7"
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={markerRef} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.992, 1, 128]} />
        <meshBasicMaterial color="#f0abfc" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
