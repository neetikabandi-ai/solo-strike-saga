import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { runtime } from "../lib/runtime";
import { useGameStore } from "../store/useGameStore";

const MAX = 64;
const BEAM_POOL = 12;
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();

/** Bullet tracers + layered Blox-Fruits-style glowing anime energy beams for Omega/Rail shots. */
export function Tracers() {
  const ref = useRef<THREE.LineSegments>(null);
  const beamGroups = useRef<(THREE.Group | null)[]>([]);
  const outerMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const coreMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const positions = useMemo(() => new Float32Array(MAX * 6), []);
  const colors = useMemo(() => new Float32Array(MAX * 6), []);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [positions, colors]);

  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    if (st.paused) return;
    const dt = Math.min(rawDelta, 0.05);
    const list = runtime.tracers;
    for (let i = list.length - 1; i >= 0; i--) {
      list[i]!.life -= dt;
      if (list[i]!.life <= 0) list.splice(i, 1);
    }

    let n = 0;
    let bIdx = 0;
    const highVfx = st.vfxQuality === "high";
    for (const t of list) {
      if (highVfx && (t.color === "omega" || t.color === "rail") && bIdx < BEAM_POOL) {
        const bg = beamGroups.current[bIdx];
        const om = outerMats.current[bIdx];
        const cm = coreMats.current[bIdx];
        if (bg && om && cm) {
          const len = Math.max(0.5, t.from.distanceTo(t.to));
          _mid.copy(t.from).add(t.to).multiplyScalar(0.5);
          _dir.subVectors(t.to, t.from).normalize();
          _quat.setFromUnitVectors(_up, _dir);
          bg.visible = true;
          bg.position.copy(_mid);
          bg.quaternion.copy(_quat);
          const maxLife = t.color === "omega" ? 0.34 : 0.24;
          const k = Math.max(0, Math.min(1, t.life / maxLife));
          const rad = (t.color === "omega" ? 0.32 : 0.16) * (0.45 + k * 0.55);
          bg.scale.set(rad, len, rad);
          om.color.set(t.color === "omega" ? (t.hostile ? "#f43f5e" : "#ec4899") : "#22d3ee");
          om.opacity = 0.52 * k;
          cm.opacity = 0.9 * k;
          bIdx++;
        }
      }
      if (n >= MAX) break;
      const o = n * 6;
      positions[o] = t.from.x;
      positions[o + 1] = t.from.y;
      positions[o + 2] = t.from.z;
      positions[o + 3] = t.to.x;
      positions[o + 4] = t.to.y;
      positions[o + 5] = t.to.z;
      let r = 1;
      let g = 0.85;
      let b = 0.4;
      if (t.color === "omega") {
        r = 1;
        g = 0.2;
        b = 0.72;
      } else if (t.color === "rail") {
        r = 0.2;
        g = 0.92;
        b = 1.0;
      } else if (t.color === "ally") {
        r = 0.25;
        g = 0.85;
        b = 0.98;
      } else if (t.color === "grapple") {
        r = 0.98;
        g = 0.88;
        b = 0.25;
      } else if (t.hostile) {
        r = 1;
        g = 0.35;
        b = 0.15;
      }
      for (let v = 0; v < 2; v++) {
        colors[o + v * 3] = r;
        colors[o + v * 3 + 1] = g;
        colors[o + v * 3 + 2] = b;
      }
      n++;
    }
    for (let i = bIdx; i < BEAM_POOL; i++) {
      const bg = beamGroups.current[i];
      if (bg) bg.visible = false;
    }
    geometry.setDrawRange(0, n * 2);
    geometry.attributes["position"]!.needsUpdate = true;
    geometry.attributes["color"]!.needsUpdate = true;
  });

  return (
    <group>
      <lineSegments ref={ref} geometry={geometry} frustumCulled={false}>
        <lineBasicMaterial vertexColors transparent opacity={0.92} />
      </lineSegments>
      {Array.from({ length: BEAM_POOL }, (_, i) => (
        <group key={`bm-${i}`} ref={(el) => { beamGroups.current[i] = el; }} visible={false}>
          <mesh>
            <cylinderGeometry args={[1, 1, 1, 7, 1, true]} />
            <meshBasicMaterial
              ref={(el) => { outerMats.current[i] = el; }}
              color="#ec4899"
              transparent
              opacity={0.5}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh scale={[0.38, 1, 0.38]}>
            <cylinderGeometry args={[1, 1, 1, 6, 1, true]} />
            <meshBasicMaterial
              ref={(el) => { coreMats.current[i] = el; }}
              color="#ffffff"
              transparent
              opacity={0.9}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
