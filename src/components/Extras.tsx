import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { IRON_MAN_COUNT, TANK_COUNT } from "../lib/fleet";
import type { MapId } from "../lib/naval";
import { CAR_H, CAR_LEN, CAR_W, DYNAMITE_VISUAL_RADIUS, runtime, trainCars, TRAIN_CARS } from "../lib/runtime";
import { groundAt, PADS, TRAIN_Y, VEHICLE_SPOTS } from "../lib/world";
import { SUIT_STYLES, TEAM_COLORS, useGameStore } from "../store/useGameStore";

export function LaunchPads() {
  const ring = useRef<THREE.Group>(null);
  const placed = useMemo(() => PADS.map((p) => ({ x: p.x, z: p.z, y: Math.max(0, groundAt(p.x, p.z, 65)) })), []);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.08;
    ring.current.children.forEach((c) => c.scale.set(s, 1, s));
  });
  return (
    <group ref={ring}>
      {placed.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          <mesh position={[0, 0.15, 0]} receiveShadow>
            <cylinderGeometry args={[1.6, 1.8, 0.3, 20]} />
            <meshStandardMaterial color="#2b2b2b" />
          </mesh>
          <mesh position={[0, 0.32, 0]}>
            <cylinderGeometry args={[1.3, 1.3, 0.06, 20]} />
            <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0, 4, 0]}>
            <cylinderGeometry args={[0.6, 1.3, 8, 16, 1, true]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const MAX_CARS = 180;
const CAR_OBJ = new THREE.Object3D();
const CAR_CHILD = new THREE.Object3D();
const CAR_OUT = new THREE.Matrix4();
const CAR_COL = new THREE.Color();
const CAR_WHEEL_OFFSETS: [number, number][] = [
  [-1.05, -1.3],
  [1.05, -1.3],
  [-1.05, 1.3],
  [1.05, 1.3],
];

export function Vehicles() {
  const runSeed = useGameStore((s) => s.runSeed);
  useGameStore((s) => s.vehicleSpawnVersion);
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const cabinRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const tailRef = useRef<THREE.InstancedMesh>(null);
  const tireRef = useRef<THREE.InstancedMesh>(null);
  const rimRef = useRef<THREE.InstancedMesh>(null);
  const useShadows = runtime.vehicles.length <= 45;

  useFrame(() => {
    const px = runtime.player.x;
    const pz = runtime.player.z;
    const cull = runtime.vehicles.length > 60;
    const cullSq = cull ? 360 * 360 : 540 * 540;
    let carIdx = 0;
    let wheelIdx = 0;

    const list = runtime.vehicles;
    const limit = Math.min(list.length, MAX_CARS);
    for (let i = 0; i < limit; i++) {
      const v = list[i]!;
      if (v.destroyed) continue;
      if (cull && runtime.driving !== i) {
        const dx = v.x - px;
        const dz = v.z - pz;
        if (dx * dx + dz * dz > cullSq) continue;
      }

      CAR_OBJ.position.set(v.x, v.y, v.z);
      CAR_OBJ.rotation.set(0, v.yaw, 0);
      CAR_OBJ.scale.setScalar(1);
      CAR_OBJ.updateMatrix();

      const put = (mesh: THREE.InstancedMesh | null, idx: number, x: number, y: number, z: number, rz = 0) => {
        if (!mesh) return;
        CAR_CHILD.position.set(x, y, z);
        CAR_CHILD.rotation.set(0, 0, rz);
        CAR_CHILD.scale.setScalar(1);
        CAR_CHILD.updateMatrix();
        CAR_OUT.multiplyMatrices(CAR_OBJ.matrix, CAR_CHILD.matrix);
        mesh.setMatrixAt(idx, CAR_OUT);
      };

      put(bodyRef.current, carIdx, 0, 0.8, 0);
      if (bodyRef.current) {
        CAR_COL.set(v.hp < v.maxHp * 0.45 ? "#3f3f46" : "#e2572b");
        bodyRef.current.setColorAt(carIdx, CAR_COL);
      }
      put(cabinRef.current, carIdx, 0, 1.4, 0.3);
      put(headRef.current, carIdx, 0, 1.1, -1.6);
      put(tailRef.current, carIdx, 0, 0.9, 1.81);

      for (let w = 0; w < 4; w++) {
        const [wx, wz] = CAR_WHEEL_OFFSETS[w]!;
        put(tireRef.current, wheelIdx, wx, 0.45, wz, Math.PI / 2);
        put(rimRef.current, wheelIdx, wx, 0.45, wz, Math.PI / 2);
        wheelIdx++;
      }
      carIdx++;
    }

    for (const r of [bodyRef.current, cabinRef.current, headRef.current, tailRef.current]) {
      if (!r) continue;
      r.count = carIdx;
      r.instanceMatrix.needsUpdate = true;
      if (r.instanceColor) r.instanceColor.needsUpdate = true;
    }
    for (const w of [tireRef.current, rimRef.current]) {
      if (!w) continue;
      w.count = wheelIdx;
      w.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group key={runSeed}>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, MAX_CARS]} castShadow={useShadows} receiveShadow frustumCulled={false}>
        <boxGeometry args={[2, 0.6, 3.6]} />
        <meshStandardMaterial metalness={0.55} roughness={0.22} />
      </instancedMesh>
      <instancedMesh ref={cabinRef} args={[undefined, undefined, MAX_CARS]} frustumCulled={false}>
        <boxGeometry args={[1.7, 0.6, 1.6]} />
        <meshStandardMaterial color="#111827" metalness={0.88} roughness={0.12} />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[undefined, undefined, MAX_CARS]} frustumCulled={false}>
        <boxGeometry args={[1.8, 0.2, 0.3]} />
        <meshStandardMaterial color="#fef3c7" emissive="#fef3c7" emissiveIntensity={0.85} />
      </instancedMesh>
      <instancedMesh ref={tailRef} args={[undefined, undefined, MAX_CARS]} frustumCulled={false}>
        <boxGeometry args={[1.7, 0.16, 0.08]} />
        <meshBasicMaterial color="#ef4444" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={tireRef} args={[undefined, undefined, MAX_CARS * 4]} frustumCulled={false}>
        <cylinderGeometry args={[0.45, 0.45, 0.35, 10]} />
        <meshStandardMaterial color="#111" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={rimRef} args={[undefined, undefined, MAX_CARS * 4]} frustumCulled={false}>
        <cylinderGeometry args={[0.25, 0.25, 0.37, 8]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.25} />
      </instancedMesh>
    </group>
  );
}

const SHELL_POOL = 24;
const SHELL_BLAST_POOL = 12;

function TankMesh({ id }: { id: number }) {
  const hull = useRef<THREE.Group>(null);
  const turret = useRef<THREE.Group>(null);
  const hullMat = useRef<THREE.MeshStandardMaterial>(null);
  const wasDamaged = useRef(false);
  const heavyShadow = runtime.tanks.length <= 8;
  useFrame(() => {
    const tk = runtime.tanks[id];
    if (!hull.current || !tk) return;
    if (tk.destroyed) { hull.current.visible = false; return; }
    if (runtime.tanks.length > 10 && runtime.tank !== id) {
      const dx = tk.x - runtime.player.x;
      const dz = tk.z - runtime.player.z;
      if (dx * dx + dz * dz > 460 * 460) { hull.current.visible = false; return; }
    }
    hull.current.visible = true;
    hull.current.position.set(tk.x, tk.y, tk.z);
    hull.current.rotation.y = tk.yaw;
    if (turret.current) turret.current.rotation.y = tk.turretYaw - tk.yaw;
    const isDmg = tk.hp < tk.maxHp * 0.45;
    if (hullMat.current && wasDamaged.current !== isDmg) {
      wasDamaged.current = isDmg;
      hullMat.current.color.set(isDmg ? "#27272a" : "#4b5a3e");
    }
  });

  const trackZ = [-2.0, -1.0, 0, 1.0, 2.0];
  return (
    <group ref={hull}>
      {/* Armored lower & upper hull */}
      <mesh position={[0, 0.85, 0]} castShadow={heavyShadow} receiveShadow>
        <boxGeometry args={[3.1, 0.95, 5.2]} />
        <meshStandardMaterial ref={hullMat} color="#4b5a3e" roughness={0.68} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.38, -0.25]}>
        <boxGeometry args={[2.5, 0.32, 4.0]} />
        <meshStandardMaterial color="#586949" roughness={0.65} metalness={0.38} />
      </mesh>
      {/* Armored caterpillar treads & roadwheels */}
      {[-1.72, 1.72].map((tx) => (
        <group key={tx} position={[tx, 0.55, 0]}>
          <mesh>
            <boxGeometry args={[0.7, 0.86, 5.6]} />
            <meshStandardMaterial color="#1f2428" roughness={0.85} metalness={0.4} />
          </mesh>
          {trackZ.map((wz, wi) => (
            <mesh key={wi} position={[tx > 0 ? 0.12 : -0.12, -0.1, wz]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.38, 0.38, 0.55, 8]} />
              <meshStandardMaterial color="#374151" roughness={0.7} metalness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Rotating armored turret & 120mm cannon barrel */}
      <group ref={turret} position={[0, 1.65, -0.15]}>
        <mesh position={[0, 0.45, 0]} castShadow={heavyShadow}>
          <boxGeometry args={[2.3, 0.9, 2.85]} />
          <meshStandardMaterial color="#5f724e" roughness={0.62} metalness={0.42} />
        </mesh>
        <mesh position={[0.45, 1.0, 0.35]}>
          <cylinderGeometry args={[0.42, 0.46, 0.26, 8]} />
          <meshStandardMaterial color="#3f4d36" roughness={0.6} metalness={0.45} />
        </mesh>
        <mesh position={[-0.5, 0.65, -1.45]}>
          <boxGeometry args={[0.42, 0.25, 0.2]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.46, -2.75]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.14, 0.17, 3.6, 10]} />
          <meshStandardMaterial color="#333b2e" roughness={0.45} metalness={0.65} />
        </mesh>
        <mesh position={[0, 0.46, -4.55]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.2, 0.2, 0.38, 12]} />
          <meshStandardMaterial color="#1f2937" roughness={0.4} metalness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

export function Tanks() {
  const runSeed = useGameStore((s) => s.runSeed);
  useGameStore((s) => s.vehicleSpawnVersion);
  const shells = useRef<(THREE.Mesh | null)[]>([]);
  const blasts = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < SHELL_POOL; i++) {
      const m = shells.current[i];
      const s = runtime.shells[i];
      if (!m) continue;
      m.visible = !!s;
      if (s) m.position.set(s.x, s.y, s.z);
    }
    for (let i = 0; i < SHELL_BLAST_POOL; i++) {
      const m = blasts.current[i];
      const b = runtime.shellBlasts[i];
      if (!m) continue;
      m.visible = !!b;
      if (!b) continue;
      const k = 1 - b.life / 0.55;
      m.position.set(b.x, b.y, b.z);
      m.scale.setScalar(1.2 + k * 7.5);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
  });
  return (
    <group key={runSeed}>
      {runtime.tanks.map((_, i) => (
        <TankMesh key={i} id={i} />
      ))}
      {Array.from({ length: SHELL_POOL }, (_, i) => (
        <mesh key={`sh-${i}`} ref={(el) => { shells.current[i] = el; }} visible={false}>
          <sphereGeometry args={[0.32, 8, 8]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: SHELL_BLAST_POOL }, (_, i) => (
        <mesh key={`sb-${i}`} ref={(el) => { blasts.current[i] = el; }} visible={false}>
          <sphereGeometry args={[1, 14, 10]} />
          <meshBasicMaterial color="#fb923c" transparent opacity={0.8} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Player body + glider, visible only in third person while gliding. */
export function GliderAvatar() {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const on = useGameStore.getState().phase === "dive" && runtime.gliding;
    g.current.visible = on;
    if (!on) return;
    g.current.position.set(runtime.player.x, runtime.altitude, runtime.player.z);
    g.current.rotation.y = runtime.playerYaw;
  });
  return (
    <group ref={g} visible={false}>
      <mesh position={[0, 1, 0]}>
        <capsuleGeometry args={[0.35, 0.9, 4, 8]} />
        <meshStandardMaterial color="#2563eb" />
      </mesh>
      <mesh position={[0, 1.8, 0]}>
        <sphereGeometry args={[0.28, 12, 12]} />
        <meshStandardMaterial color="#f1c27d" />
      </mesh>
      <mesh position={[0, 3.3, 0.2]} rotation={[0.15, 0, 0]}>
        <boxGeometry args={[4.5, 0.12, 1.6]} />
        <meshStandardMaterial color="#f97316" />
      </mesh>
      {[-1.8, 1.8].map((x) => (
        <mesh key={x} position={[x / 2, 2.4, 0.1]} rotation={[0, 0, x > 0 ? -0.55 : 0.55]}>
          <cylinderGeometry args={[0.02, 0.02, 2, 4]} />
          <meshBasicMaterial color="#222" />
        </mesh>
      ))}
    </group>
  );
}

export function MaglevTrain() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < TRAIN_CARS; i++) {
      const g = refs.current[i];
      const c = trainCars[i]!;
      if (g) {
        g.position.set(c.x, TRAIN_Y, c.z);
        g.rotation.y = c.yaw;
      }
    }
  });
  return (
    <group>
      {Array.from({ length: TRAIN_CARS }, (_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }}>
          <mesh position={[0, CAR_H / 2 + 0.18, 0]} rotation-x={Math.PI / 2} castShadow>
            <capsuleGeometry args={[CAR_W / 2, CAR_LEN - CAR_W, 5, 12]} />
            <meshStandardMaterial color={i === 0 ? "#d8dde1" : "#c6ccd1"} metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, CAR_H * 0.68, 0]}>
            <boxGeometry args={[CAR_W + 0.04, 0.75, CAR_LEN - 2.2]} />
            <meshStandardMaterial color="#25313a" metalness={0.7} roughness={0.18} />
          </mesh>
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[sd * (CAR_W / 2 + 0.01), CAR_H * 0.6, 0]}>
              <boxGeometry args={[0.04, 0.5, CAR_LEN - 1]} />
              <meshStandardMaterial color="#315b69" emissive="#315b69" emissiveIntensity={0.25} />
            </mesh>
          ))}
          {i === 0 && (
            <mesh position={[0, CAR_H * 0.55, CAR_LEN / 2 + 0.02]}>
              <boxGeometry args={[CAR_W - 0.6, 0.5, 0.05]} />
              <meshStandardMaterial color="#f3f0d6" emissive="#f3f0d6" emissiveIntensity={0.8} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

const AIRCRAFT_SPOTS = [
  [540, -430, 0],
  [640, -430, Math.PI],
  [590, -600, 0],
  [700, -600, Math.PI],
] as const;

function Aircraft({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  return (
    <group position={[x, 0.65, z]} rotation-y={yaw}>
      <mesh position={[0, 3, 0]} rotation-z={-Math.PI / 2} castShadow>
        <capsuleGeometry args={[1.55, 24, 6, 14]} />
        <meshStandardMaterial color="#d8dce0" metalness={0.35} roughness={0.42} />
      </mesh>
      <mesh position={[13.4, 3, 0]} rotation-z={-Math.PI / 2} castShadow>
        <coneGeometry args={[1.5, 4.8, 14]} />
        <meshStandardMaterial color="#e5e7e9" metalness={0.3} roughness={0.38} />
      </mesh>
      <mesh position={[8.7, 3.65, 0]} rotation-z={-Math.PI / 2}>
        <capsuleGeometry args={[0.7, 3.2, 4, 10]} />
        <meshStandardMaterial color="#273844" metalness={0.55} roughness={0.2} />
      </mesh>
      <mesh position={[0.5, 2.9, 0]} castShadow>
        <boxGeometry args={[7, 0.32, 28]} />
        <meshStandardMaterial color="#b9bec3" metalness={0.38} roughness={0.46} />
      </mesh>
      <mesh position={[-10.4, 5.4, 0]} castShadow>
        <boxGeometry args={[4.8, 4.8, 0.35]} />
        <meshStandardMaterial color="#aeb4b9" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[-10.3, 3.4, 0]} castShadow>
        <boxGeometry args={[4.6, 0.25, 10]} />
        <meshStandardMaterial color="#b9bec3" metalness={0.3} roughness={0.5} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[-1, 1.05, side * 2.2]}>
          <mesh rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.24, 12]} />
            <meshStandardMaterial color="#202326" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[10, 1.05, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.38, 0.38, 0.24, 12]} />
        <meshStandardMaterial color="#202326" roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.15, 1.56]}>
        <boxGeometry args={[18, 0.22, 0.08]} />
        <meshStandardMaterial color="#3d5967" emissive="#3d5967" emissiveIntensity={0.2} />
      </mesh>
    </group>
  );
}

export function AirportAircraft() {
  return (
    <group>
      {AIRCRAFT_SPOTS.map(([x, z, yaw]) => <Aircraft key={`${x}-${z}`} x={x} z={z} yaw={yaw} />)}
    </group>
  );
}

const DYN_POOL = 1000;
const DYN_BLAST_POOL = 48;
const DYN_OBJ = new THREE.Object3D();

export function Dynamites() {
  const sticksRef = useRef<THREE.InstancedMesh>(null);
  const tapeRef = useRef<THREE.InstancedMesh>(null);
  const fuseRef = useRef<THREE.InstancedMesh>(null);
  const sparkRef = useRef<THREE.InstancedMesh>(null);
  const coreRefs = useRef<(THREE.Mesh | null)[]>([]);
  const fireRefs = useRef<(THREE.Mesh | null)[]>([]);
  const shockRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let count = 0;
    const list = runtime.dynamites;

    for (let i = 0; i < list.length && count < DYN_POOL; i++) {
      const d = list[i]!;
      if (d.exploded) continue;

      for (let k = 0; k < 3; k++) {
        const ox = k === 0 ? -0.12 : k === 1 ? 0 : 0.12;
        const oz = k === 1 ? -0.06 : 0.05;
        const c = Math.cos(d.rot);
        const s = Math.sin(d.rot);
        DYN_OBJ.position.set(d.x + ox * c + oz * s, d.y + 0.28, d.z - ox * s + oz * c);
        DYN_OBJ.rotation.set(0, d.rot, 0);
        DYN_OBJ.scale.setScalar(1);
        DYN_OBJ.updateMatrix();
        sticksRef.current?.setMatrixAt(count * 3 + k, DYN_OBJ.matrix);
      }

      DYN_OBJ.position.set(d.x, d.y + 0.28, d.z);
      DYN_OBJ.rotation.set(0, d.rot, 0);
      DYN_OBJ.scale.setScalar(1);
      DYN_OBJ.updateMatrix();
      tapeRef.current?.setMatrixAt(count, DYN_OBJ.matrix);

      DYN_OBJ.position.set(d.x, d.y + 0.66, d.z);
      DYN_OBJ.updateMatrix();
      fuseRef.current?.setMatrixAt(count, DYN_OBJ.matrix);

      DYN_OBJ.position.set(d.x, d.y + 0.78, d.z);
      DYN_OBJ.scale.setScalar(0.85 + Math.sin(t * 24 + i) * 0.35);
      DYN_OBJ.updateMatrix();
      sparkRef.current?.setMatrixAt(count, DYN_OBJ.matrix);

      count++;
    }

    if (sticksRef.current) {
      sticksRef.current.count = count * 3;
      sticksRef.current.instanceMatrix.needsUpdate = true;
    }
    for (const r of [tapeRef, fuseRef, sparkRef]) {
      if (!r.current) continue;
      r.current.count = count;
      r.current.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < DYN_BLAST_POOL; i++) {
      const b = runtime.dynamiteBlasts[i];
      const cr = coreRefs.current[i];
      const f = fireRefs.current[i];
      const s = shockRefs.current[i];
      if (cr) {
        cr.visible = !!b;
        if (b) {
          const k = 1 - b.life / 1.05;
          cr.position.set(b.x, b.y + 0.5, b.z);
          cr.scale.setScalar(1.4 + k * (DYNAMITE_VISUAL_RADIUS * 0.52));
          (cr.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - k * 1.4));
        }
      }
      if (f) {
        f.visible = !!b;
        if (b) {
          const k = 1 - b.life / 1.05;
          f.position.set(b.x, b.y + 0.4, b.z);
          f.scale.setScalar(2 + k * DYNAMITE_VISUAL_RADIUS);
          (f.material as THREE.MeshBasicMaterial).opacity = 0.82 * (1 - k);
        }
      }
      if (s) {
        s.visible = !!b;
        if (b) {
          const k = 1 - b.life / 1.05;
          s.position.set(b.x, b.y + 0.25, b.z);
          s.scale.setScalar(2.6 + k * (DYNAMITE_VISUAL_RADIUS * 1.2));
          (s.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k);
        }
      }
    }
  });

  return (
    <group>
      <instancedMesh ref={sticksRef} args={[undefined, undefined, DYN_POOL * 3]} frustumCulled={false}>
        <cylinderGeometry args={[0.075, 0.075, 0.58, 7]} />
        <meshStandardMaterial color="#dc2626" roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={tapeRef} args={[undefined, undefined, DYN_POOL]} frustumCulled={false}>
        <cylinderGeometry args={[0.2, 0.2, 0.11, 8]} />
        <meshStandardMaterial color="#18181b" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={fuseRef} args={[undefined, undefined, DYN_POOL]} frustumCulled={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.22, 5]} />
        <meshStandardMaterial color="#fde047" />
      </instancedMesh>
      <instancedMesh ref={sparkRef} args={[undefined, undefined, DYN_POOL]} frustumCulled={false}>
        <sphereGeometry args={[0.08, 6, 6]} />
        <meshBasicMaterial color="#fb923c" toneMapped={false} />
      </instancedMesh>
      {Array.from({ length: DYN_BLAST_POOL }, (_, i) => (
        <group key={`db-${i}`}>
          <mesh ref={(el) => { coreRefs.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshBasicMaterial color="#fff7cc" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { fireRefs.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#ff5a1f" transparent opacity={0.82} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { shockRefs.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.5} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Individual Red & Gold Iron Man Suit (rendered when parked or flown by a bot) + Poison Aura sphere. */
function IronManSuitInstance({ id }: { id: number }) {
  const suitGroup = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const thrustRef = useRef<THREE.Mesh>(null);
  const auraGroup = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const auraSphere = useRef<THREE.Mesh>(null);
  const lastMach40 = useRef(false);
  const heavyShadow = id === 0 || runtime.ironMen.length <= 8;

  useFrame(({ clock }) => {
    const im = runtime.ironMen[id];
    const t = clock.elapsedTime;
    const activePlayerHere = runtime.ironManMounted && runtime.ironManIdx === id;
    const farAway =
      !activePlayerHere &&
      runtime.ironMen.length > 8 &&
      !!im &&
      ((im.x - runtime.player.x) ** 2 + (im.z - runtime.player.z) ** 2 > 440 * 440);
    if (suitGroup.current) {
      if (!im || activePlayerHere || farAway || (im.pilotBotId !== null && im.invisible)) {
        suitGroup.current.visible = false;
      } else {
        suitGroup.current.visible = true;
        suitGroup.current.position.set(im.x, im.y, im.z);
        const tilt = im.pilotBotId !== null ? -Math.min(0.65, Math.abs(im.speed) * 0.012) : 0;
        suitGroup.current.rotation.set(tilt, im.yaw, 0, "YXZ");
        if (beaconRef.current) beaconRef.current.visible = im.pilotBotId === null;
        if (thrustRef.current) {
          thrustRef.current.visible = im.pilotBotId !== null && im.speed > 4;
          if (thrustRef.current.visible && lastMach40.current !== im.mach40) {
            lastMach40.current = im.mach40;
            (thrustRef.current.material as THREE.MeshBasicMaterial).color.set(im.mach40 ? "#fb923c" : "#38bdf8");
          }
        }
      }
    }
    if (auraGroup.current) {
      const showAura = !!im && !farAway && (activePlayerHere || im.pilotBotId !== null) && im.poisonAura && (!im.invisible || activePlayerHere);
      auraGroup.current.visible = showAura;
      if (showAura && im) {
        auraGroup.current.position.set(im.x, im.y + 1, im.z);
        if (ringRef.current) {
          ringRef.current.rotation.z = t * 1.4;
          const s = 1 + Math.sin(t * 4) * 0.05;
          ringRef.current.scale.set(s, s, 1);
        }
        if (auraSphere.current) {
          (auraSphere.current.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 5) * 0.04;
        }
      }
    }
  });

  const isSolo = id === 0;
  const suitStyle = useGameStore((s) => s.suitStyle);
  const pal = isSolo ? SUIT_STYLES[suitStyle] : SUIT_STYLES.classic;
  return (
    <group>
      <group ref={suitGroup}>
        {/* Boots & Armored Legs */}
        {[-0.22, 0.22].map((lx) => (
          <group key={lx} position={[lx, 0, 0]}>
            <mesh position={[0, 0.28, 0]}>
              <boxGeometry args={[0.26, 0.56, 0.3]} />
              <meshStandardMaterial color={pal.primary} metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.78, 0]}>
              <boxGeometry args={[0.28, 0.48, 0.3]} />
              <meshStandardMaterial color={pal.trim} metalness={0.8} roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* Armored Crimson & Gold Torso + Glowing Arc Reactor */}
        <mesh position={[0, 1.32, 0]} castShadow={heavyShadow}>
          <boxGeometry args={[0.74, 0.66, 0.42]} />
          <meshStandardMaterial color={pal.primary} metalness={0.78} roughness={0.22} />
        </mesh>
        <mesh position={[0, 1.36, -0.215]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.11, 0.11, 0.05, 14]} />
          <meshBasicMaterial color={pal.glow} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.1, -0.2]}>
          <boxGeometry args={[0.56, 0.18, 0.04]} />
          <meshStandardMaterial color={pal.trim} metalness={0.82} roughness={0.2} />
        </mesh>
        {/* Shoulder Pauldrons & Gauntlet Arms */}
        {[-0.5, 0.5].map((ax) => (
          <group key={ax} position={[ax, 1.32, 0]}>
            <mesh position={[0, 0.28, 0]}>
              <sphereGeometry args={[0.2, 8, 6]} />
              <meshStandardMaterial color={pal.primary} metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.05, 0]}>
              <boxGeometry args={[0.22, 0.56, 0.24]} />
              <meshStandardMaterial color={pal.trim} metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.35, 0]}>
              <boxGeometry args={[0.24, 0.22, 0.24]} />
              <meshStandardMaterial color={pal.primary} metalness={0.75} roughness={0.22} />
            </mesh>
          </group>
        ))}
        {/* Helmet, Gold Faceplate & Glowing Eye Slits */}
        <mesh position={[0, 1.88, 0]}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshStandardMaterial color={pal.primary} metalness={0.78} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.87, -0.18]}>
          <boxGeometry args={[0.28, 0.3, 0.14]} />
          <meshStandardMaterial color={pal.trim} metalness={0.85} roughness={0.18} />
        </mesh>
        {[-0.075, 0.075].map((ex) => (
          <mesh key={ex} position={[ex, 1.92, -0.255]}>
            <boxGeometry args={[0.08, 0.032, 0.02]} />
            <meshBasicMaterial color={pal.glow} toneMapped={false} />
          </mesh>
        ))}
        {/* Flight Thruster plume for airborne bot Iron Man pilots */}
        <mesh ref={thrustRef} position={[0, -0.5, 0.2]} visible={false}>
          <coneGeometry args={[0.35, 1.6, 8]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} toneMapped={false} />
        </mesh>
        {/* Beacon ring underneath parked suit (Gold VIP for Suit 1 Solo Only) */}
        <mesh ref={beaconRef} position={[0, 0.05, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.0, 1.35, 24]} />
          <meshBasicMaterial color={isSolo ? "#facc15" : "#fb7185"} side={THREE.DoubleSide} transparent opacity={0.78} toneMapped={false} />
        </mesh>
      </group>

      {/* Poison Aura visual sphere + ground toxic ring when Power 7 is active */}
      <group ref={auraGroup} visible={false}>
        <mesh ref={auraSphere}>
          <sphereGeometry args={[22, 24, 16]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.15} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh ref={ringRef} position={[0, -0.8, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[18, 22, 36]} />
          <meshBasicMaterial color="#a3e635" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Renders all 4 Iron Man suits on the map. */
export function IronManSuitMesh() {
  const runSeed = useGameStore((s) => s.runSeed);
  useGameStore((s) => s.vehicleSpawnVersion);
  return (
    <group key={runSeed}>
      {runtime.ironMen.map((_, i) => (
        <IronManSuitInstance key={i} id={i} />
      ))}
    </group>
  );
}

const RUBBLE_COLOR = new THREE.Color();
const DEB_OBJ = new THREE.Object3D();

/** Renders broken map rubble chunks (matching real collision hitboxes), ground cracks, & flying debris shards. */
export function BreakableDebris() {
  const rubbleRef = useRef<THREE.InstancedMesh>(null);
  const craterRef = useRef<THREE.InstancedMesh>(null);
  const crackRef = useRef<THREE.InstancedMesh>(null);
  const fxRef = useRef<THREE.InstancedMesh>(null);
  const lastVer = useRef(-1);

  useFrame(() => {
    if (lastVer.current !== runtime.worldVersion) {
      lastVer.current = runtime.worldVersion;

      if (rubbleRef.current) {
        const list = runtime.rubble;
        const count = Math.min(list.length, 650);
        for (let i = 0; i < count; i++) {
          const r = list[i]!;
          DEB_OBJ.position.set(r.x, r.y0 + r.h / 2, r.z);
          DEB_OBJ.rotation.set(r.tiltX, r.rotY, r.tiltZ);
          DEB_OBJ.scale.set(r.w, r.h, r.d);
          DEB_OBJ.updateMatrix();
          rubbleRef.current.setMatrixAt(i, DEB_OBJ.matrix);
          RUBBLE_COLOR.set(r.color).multiplyScalar(0.85);
          rubbleRef.current.setColorAt(i, RUBBLE_COLOR);
        }
        rubbleRef.current.count = count;
        rubbleRef.current.instanceMatrix.needsUpdate = true;
        if (rubbleRef.current.instanceColor) rubbleRef.current.instanceColor.needsUpdate = true;
      }

      if (craterRef.current && crackRef.current) {
        const cracks = runtime.cracks;
        const cCount = Math.min(cracks.length, 220);
        let segCount = 0;
        for (let i = 0; i < cCount; i++) {
          const c = cracks[i]!;
          DEB_OBJ.position.set(c.x, c.y + 0.025, c.z);
          DEB_OBJ.rotation.set(0, c.rot, 0);
          DEB_OBJ.scale.set(c.radius * 0.62, 1, c.radius * 0.62);
          DEB_OBJ.updateMatrix();
          craterRef.current.setMatrixAt(i, DEB_OBJ.matrix);

          for (let arm = 0; arm < 7; arm++) {
            const ang = c.rot + (arm / 7) * Math.PI * 2 + (arm % 2 ? 0.22 : -0.18);
            const len = c.radius * (0.65 + (arm % 3) * 0.25);
            const dist = len * 0.52;
            DEB_OBJ.position.set(c.x + Math.cos(ang) * dist, c.y + 0.04, c.z + Math.sin(ang) * dist);
            DEB_OBJ.rotation.set(0, -ang, 0);
            DEB_OBJ.scale.set(len, 0.04, 0.16 + (arm % 2) * 0.1);
            DEB_OBJ.updateMatrix();
            crackRef.current.setMatrixAt(segCount++, DEB_OBJ.matrix);
          }
        }
        craterRef.current.count = cCount;
        craterRef.current.instanceMatrix.needsUpdate = true;
        crackRef.current.count = segCount;
        crackRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    if (fxRef.current) {
      const fx = runtime.debrisFx;
      const fCount = Math.min(fx.length, 180);
      for (let i = 0; i < fCount; i++) {
        const d = fx[i]!;
        DEB_OBJ.position.set(d.x, d.y, d.z);
        DEB_OBJ.rotation.set(d.rx, d.ry, 0);
        DEB_OBJ.scale.setScalar(d.size * Math.min(1, d.life));
        DEB_OBJ.updateMatrix();
        fxRef.current.setMatrixAt(i, DEB_OBJ.matrix);
        RUBBLE_COLOR.set(d.color);
        fxRef.current.setColorAt(i, RUBBLE_COLOR);
      }
      fxRef.current.count = fCount;
      fxRef.current.instanceMatrix.needsUpdate = true;
      if (fxRef.current.instanceColor) fxRef.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={rubbleRef} args={[undefined, undefined, 650]} castShadow receiveShadow frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.92} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={craterRef} args={[undefined, undefined, 220]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 0.04, 14]} />
        <meshBasicMaterial color="#161310" transparent opacity={0.6} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={crackRef} args={[undefined, undefined, 220 * 7]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial color="#0d0b09" transparent opacity={0.78} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={fxRef} args={[undefined, undefined, 180]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Visible glowing green Refuelling Stations for Jetpacks (180 km/h) & vehicles across all modes. */
export function FuelStations() {
  const beacons = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < beacons.current.length; i++) {
      const m = beacons.current[i];
      if (!m) continue;
      m.rotation.y = t * 1.8 + i;
      m.position.y = 4.6 + Math.sin(t * 3 + i) * 0.25;
    }
  });
  return (
    <group>
      {runtime.fuelStations.map((fs, i) => (
        <group key={fs.id} position={[fs.x, fs.y, fs.z]}>
          {/* Striped base bay */}
          <mesh position={[0, 0.14, 0]} receiveShadow>
            <boxGeometry args={[5.2, 0.28, 5.2]} />
            <meshStandardMaterial color="#1f2937" roughness={0.75} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.29, 0]}>
            <boxGeometry args={[4.6, 0.04, 4.6]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.45} />
          </mesh>
          {/* Twin fuel pumps */}
          {[-1.5, 1.5].map((px) => (
            <group key={px} position={[px, 0.28, 0]}>
              <mesh position={[0, 0.9, 0]} castShadow>
                <boxGeometry args={[0.7, 1.8, 0.7]} />
                <meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.35} />
              </mesh>
              <mesh position={[0, 1.25, 0.37]}>
                <boxGeometry args={[0.48, 0.35, 0.04]} />
                <meshBasicMaterial color="#bbf7d0" toneMapped={false} />
              </mesh>
              <mesh position={[0, 1.85, 0]}>
                <boxGeometry args={[0.76, 0.18, 0.76]} />
                <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.35} />
              </mesh>
            </group>
          ))}
          {/* Canopy pillars & glowing green roof */}
          {[-2.1, 2.1].map((px) => (
            <mesh key={`p-${px}`} position={[px, 2.0, -1.8]} castShadow>
              <cylinderGeometry args={[0.14, 0.16, 3.8, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, 3.85, 0]} castShadow>
            <boxGeometry args={[5.4, 0.36, 5.2]} />
            <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.5} />
          </mesh>
          <mesh position={[0, 3.86, 0]}>
            <boxGeometry args={[5.5, 0.14, 5.3]} />
            <meshBasicMaterial color="#22c55e" toneMapped={false} />
          </mesh>
          {/* Floating fuel emblem */}
          <mesh ref={(el) => { beacons.current[i] = el; }} position={[0, 4.6, 0]}>
            <octahedronGeometry args={[0.55, 0]} />
            <meshBasicMaterial color="#4ade80" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const MAX_SUPPLY_DROPS = 4;
const ROCKET_POOL = 20;

/** Parachute Supply Drops descending with golden/cyan sky beams & Mythic special weapons. */
export function SupplyDrops() {
  const dropRefs = useRef<(THREE.Group | null)[]>([]);
  const chuteRefs = useRef<(THREE.Group | null)[]>([]);

  useFrame(({ clock }, rawDelta) => {
    const store = useGameStore.getState();
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.elapsedTime;
    const drops = runtime.supplyDrops;

    if (!store.paused && store.phase === "playing") {
      let changed = false;
      for (const d of drops) {
        if (d.opened || d.landed) continue;
        d.y -= 13.5 * dt;
        if (d.y <= d.landY) {
          d.y = d.landY;
          d.landed = true;
          changed = true;
        }
      }
      if (changed) runtime.supplyDropVersion++;
    }

    for (let i = 0; i < MAX_SUPPLY_DROPS; i++) {
      const g = dropRefs.current[i];
      const chute = chuteRefs.current[i];
      const d = drops[i];
      if (!g) continue;
      if (!d || d.opened) {
        g.visible = false;
        continue;
      }
      g.visible = true;
      g.position.set(d.x, d.y, d.z);
      g.rotation.y = d.landed ? 0 : Math.sin(t * 1.4 + i) * 0.14;
      if (chute) chute.visible = !d.landed;
    }
  });

  return (
    <group>
      {Array.from({ length: MAX_SUPPLY_DROPS }, (_, i) => (
        <group key={`sd-${i}`} ref={(el) => { dropRefs.current[i] = el; }} visible={false}>
          {/* Heavy supply crate */}
          <mesh position={[0, 0.85, 0]} castShadow>
            <boxGeometry args={[1.9, 1.7, 1.9]} />
            <meshStandardMaterial color="#0369a1" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <boxGeometry args={[1.96, 0.24, 1.96]} />
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.45} metalness={0.6} roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.72, 0]}>
            <boxGeometry args={[1.4, 0.1, 1.4]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
          {/* Sky beacon beam */}
          <mesh position={[0, 95, 0]}>
            <cylinderGeometry args={[0.38, 0.9, 190, 10, 1, true]} />
            <meshBasicMaterial
              color="#38bdf8"
              transparent
              opacity={0.24}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              fog={false}
              toneMapped={false}
            />
          </mesh>
          {/* Parachute canopy while descending */}
          <group ref={(el) => { chuteRefs.current[i] = el; }}>
            <mesh position={[0, 5.8, 0]}>
              <sphereGeometry args={[2.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshStandardMaterial color="#facc15" side={THREE.DoubleSide} roughness={0.55} />
            </mesh>
            {[
              [-1.4, -1.4],
              [1.4, -1.4],
              [-1.4, 1.4],
              [1.4, 1.4],
            ].map(([cx, cz], ri) => (
              <mesh
                key={ri}
                position={[cx * 0.55, 3.6, cz * 0.55]}
                rotation={[cz > 0 ? 0.34 : -0.34, 0, cx > 0 ? -0.34 : 0.34]}
              >
                <cylinderGeometry args={[0.025, 0.025, 4.4, 5]} />
                <meshBasicMaterial color="#cbd5e1" />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}

/** Active RPG rockets in flight. */
export function Rockets() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < ROCKET_POOL; i++) {
      const m = refs.current[i];
      const r = runtime.rockets[i];
      if (!m) continue;
      m.visible = !!r;
      if (!r) continue;
      m.position.set(r.x, r.y, r.z);
      m.lookAt(r.x + r.vx, r.y + r.vy, r.z + r.vz);
    }
  });
  return (
    <group>
      {Array.from({ length: ROCKET_POOL }, (_, i) => (
        <group key={`rk-${i}`} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.14, 0.14, 0.9, 8]} />
            <meshStandardMaterial color="#3f4d36" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.55]} rotation-x={Math.PI / 2}>
            <coneGeometry args={[0.15, 0.35, 8]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
          <mesh position={[0, 0, -0.58]}>
            <sphereGeometry args={[0.18, 8, 8]} />
            <meshBasicMaterial color="#fb923c" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Glowing territory Capture Zones / Flags in Team Battle mode. */
export function CaptureZones() {
  const runSeed = useGameStore((s) => s.runSeed);
  const battleMode = useGameStore((s) => s.battleMode);
  const ringMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const beamMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const flagRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    if (battleMode !== "team") return;
    const zones = runtime.captureZones;
    for (let i = 0; i < zones.length; i++) {
      const cz = zones[i]!;
      const colHex = cz.owner
        ? TEAM_COLORS[cz.owner].hex
        : cz.capturingTeam
          ? TEAM_COLORS[cz.capturingTeam].light
          : "#e2e8f0";
      const rm = ringMats.current[i];
      if (rm) {
        rm.color.set(colHex);
        rm.opacity = cz.capturingTeam ? 0.55 + Math.sin(clock.elapsedTime * 8) * 0.25 : 0.6;
      }
      const bm = beamMats.current[i];
      if (bm) {
        bm.color.set(colHex);
        bm.opacity = cz.owner ? 0.14 : 0.08 + (cz.progress / 100) * 0.08;
      }
      const fm = flagRefs.current[i];
      if (fm) {
        (fm.material as THREE.MeshStandardMaterial).color.set(colHex);
        (fm.material as THREE.MeshStandardMaterial).emissive.set(colHex);
        fm.rotation.y = clock.elapsedTime * 1.4 + i;
        fm.position.y = 4.2 + (cz.progress / 100) * 3.8 + Math.sin(clock.elapsedTime * 2.5 + i) * 0.35;
      }
    }
  });

  if (battleMode !== "team" || runtime.captureZones.length === 0) return null;
  return (
    <group key={runSeed}>
      {runtime.captureZones.map((cz, i) => (
        <group key={`${runSeed}-cz-${cz.id}`} position={[cz.x, cz.y + 0.15, cz.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <ringGeometry args={[cz.radius - 0.9, cz.radius, 40]} />
            <meshBasicMaterial
              ref={(el) => { ringMats.current[i] = el; }}
              color="#e2e8f0"
              transparent
              opacity={0.6}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 4.5, 0]}>
            <cylinderGeometry args={[0.14, 0.18, 9, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh ref={(el) => { flagRefs.current[i] = el; }} position={[0, 4.5, 0]}>
            <octahedronGeometry args={[1.35, 0]} />
            <meshStandardMaterial color="#e2e8f0" emissive="#e2e8f0" emissiveIntensity={0.85} toneMapped={false} />
          </mesh>
          <mesh position={[0, 58, 0]}>
            <cylinderGeometry args={[1.6, 2.8, 116, 14, 1, true]} />
            <meshBasicMaterial
              ref={(el) => { beamMats.current[i] = el; }}
              color="#e2e8f0"
              transparent
              opacity={0.09}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Hovering autonomous Wingman Laser Drone orbiting the player when active. */
export function WingmanDrone() {
  const grp = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const active = runtime.wingmanUntil > runtime.clock;
    if (!grp.current) return;
    grp.current.visible = active;
    if (!active) return;
    const t = clock.elapsedTime;
    const px = runtime.player.x + Math.cos(t * 2.4) * 1.45;
    const py = runtime.altitude + 2.35 + Math.sin(t * 4.2) * 0.18;
    const pz = runtime.player.z + Math.sin(t * 2.4) * 1.45;
    grp.current.position.set(px, py, pz);
    grp.current.rotation.y = runtime.playerYaw;
    if (ring.current) ring.current.rotation.z = t * 8;
  });
  return (
    <group ref={grp} visible={false}>
      <mesh>
        <octahedronGeometry args={[0.32, 1]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, -0.28]}>
        <sphereGeometry args={[0.14, 10, 8]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.45, 0.04, 6, 18]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
    </group>
  );
}

const EMP_POOL = 6;
/** Expanding cyan EMP shockwave spheres + rings when Orbital EMP triggers. */
export function EmpPulses() {
  const spheres = useRef<(THREE.Mesh | null)[]>([]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    for (let i = runtime.empPulses.length - 1; i >= 0; i--) {
      runtime.empPulses[i]!.life -= dt;
      if (runtime.empPulses[i]!.life <= 0) runtime.empPulses.splice(i, 1);
    }
    for (let i = 0; i < EMP_POOL; i++) {
      const p = runtime.empPulses[i];
      const sp = spheres.current[i];
      const rg = rings.current[i];
      if (!sp || !rg) continue;
      sp.visible = !!p;
      rg.visible = !!p;
      if (!p) continue;
      const k = 1 - Math.max(0, p.life / 1.1);
      const r = 4 + k * p.maxRadius;
      sp.position.set(p.x, p.y, p.z);
      sp.scale.setScalar(r);
      (sp.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 - k);
      rg.position.set(p.x, p.y, p.z);
      rg.scale.set(r, r, 1);
      (rg.material as THREE.MeshBasicMaterial).opacity = 0.72 * (1 - k);
    }
  });
  return (
    <group>
      {Array.from({ length: EMP_POOL }, (_, i) => (
        <group key={i}>
          <mesh ref={(el) => { spheres.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { rings.current[i] = el; }} visible={false} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.92, 1, 36]} />
            <meshBasicMaterial color="#67e8f9" transparent opacity={0.72} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Colossal ~84m Cosmic Galactus World Event Boss + horned helmet + Power Cosmic sky beam. */
export function TitanMechWorldEvent() {
  const grp = useRef<THREE.Group>(null);
  const core = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const tm = runtime.titanMech;
    if (!grp.current) return;
    grp.current.visible = tm.active && !tm.defeated;
    if (!grp.current.visible) return;
    const t = clock.elapsedTime;
    grp.current.position.set(tm.x, tm.y, tm.z);
    grp.current.rotation.y = tm.yaw;
    if (core.current) core.current.scale.setScalar(1 + Math.sin(t * 6) * 0.14);
    if (halo.current) {
      halo.current.rotation.z = t * 0.9;
      halo.current.rotation.y = t * 0.5;
    }
  });
  return (
    <group ref={grp} visible={false}>
      {/* Colossal Cosmic Boots & Legs (0m -> 31m) */}
      {[-7.5, 7.5].map((lx) => (
        <group key={lx} position={[lx, 0, 0]}>
          {/* Heavy Boots */}
          <mesh position={[0, 5, -1.2]} castShadow>
            <boxGeometry args={[7.4, 10, 10.5]} />
            <meshStandardMaterial color="#581c87" metalness={0.72} roughness={0.26} />
          </mesh>
          {/* Shin Guards */}
          <mesh position={[0, 15.5, 0]} castShadow>
            <boxGeometry args={[6.4, 12, 7.0]} />
            <meshStandardMaterial color="#3b0764" metalness={0.68} roughness={0.3} />
          </mesh>
          {/* Silver Knee & Thigh Plates */}
          <mesh position={[0, 24.5, 0]}>
            <boxGeometry args={[7.2, 11, 7.6]} />
            <meshStandardMaterial color="#4c1d95" metalness={0.75} roughness={0.24} />
          </mesh>
          <mesh position={[0, 21.5, -3.9]}>
            <boxGeometry args={[4.6, 4.2, 0.8]} />
            <meshStandardMaterial color="#a855f7" emissive="#9333ea" emissiveIntensity={0.45} metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Armored Cosmic Waist & Tunic Skirt (29m -> 38m) */}
      <mesh position={[0, 33.5, 0]}>
        <boxGeometry args={[21, 8.5, 12.5]} />
        <meshStandardMaterial color="#701a75" metalness={0.78} roughness={0.24} />
      </mesh>
      <mesh position={[0, 35.5, -6.4]}>
        <boxGeometry args={[18, 2.6, 0.8]} />
        <meshStandardMaterial color="#e879f9" emissive="#c026d3" emissiveIntensity={0.55} />
      </mesh>

      {/* Massive Royal-Purple Cosmic Torso (37m -> 55m) */}
      <mesh position={[0, 45.5, 0]} castShadow>
        <boxGeometry args={[25, 18.5, 14]} />
        <meshStandardMaterial color="#581c87" metalness={0.8} roughness={0.22} />
      </mesh>
      {/* Metallic Indigo Chest Harness & Collar */}
      <mesh position={[0, 48.5, -7.2]}>
        <boxGeometry args={[21, 4.2, 1.2]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.18} />
      </mesh>
      {/* Pulsing Power Cosmic Chest Reactor Core */}
      <mesh ref={core} position={[0, 44.5, -7.5]}>
        <sphereGeometry args={[4.2, 18, 14]} />
        <meshBasicMaterial color="#e879f9" toneMapped={false} />
      </mesh>
      <mesh position={[0, 44.5, -7.4]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[5.4, 0.65, 8, 24]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>

      {/* Broad Spiked Cosmic Pauldrons, Arms & Gauntlets */}
      {[-17.2, 17.2].map((ax) => (
        <group key={ax} position={[ax, 48, 0]}>
          {/* Giant Shoulder Pauldron */}
          <mesh position={[0, 4.5, 0]} castShadow>
            <boxGeometry args={[11, 8.5, 12]} />
            <meshStandardMaterial color="#6b21a8" metalness={0.82} roughness={0.2} />
          </mesh>
          <mesh position={[0, 9.2, -2.5]}>
            <boxGeometry args={[8.5, 2.2, 6]} />
            <meshBasicMaterial color="#ec4899" toneMapped={false} />
          </mesh>
          {/* Upper Arm */}
          <mesh position={[ax > 0 ? 1.2 : -1.2, -5.5, 0]}>
            <boxGeometry args={[7.2, 14, 7.6]} />
            <meshStandardMaterial color="#3b0764" metalness={0.75} roughness={0.26} />
          </mesh>
          {/* Cosmic Forearm Gauntlet + Glowing Emitter Palm */}
          <mesh position={[ax > 0 ? 1.8 : -1.8, -16.5, -1.2]}>
            <boxGeometry args={[8.2, 12, 8.6]} />
            <meshStandardMaterial color="#7e22ce" metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh position={[ax > 0 ? 1.8 : -1.8, -22.8, -1.2]}>
            <sphereGeometry args={[2.8, 12, 10]} />
            <meshBasicMaterial color="#f0abfc" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Giant Galactus Head, Silver Faceplate & Blazing Eyes (55m -> 66m) */}
      <mesh position={[0, 60.5, 0]} castShadow>
        <boxGeometry args={[11.5, 11.5, 11]} />
        <meshStandardMaterial color="#6b21a8" metalness={0.85} roughness={0.18} />
      </mesh>
      {/* Metallic Silver Humanoid Face */}
      <mesh position={[0, 59.8, -5.6]}>
        <boxGeometry args={[7.6, 8.2, 0.8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.72} roughness={0.24} />
      </mesh>
      {/* Twin Blazing Cyan-White Power Cosmic Eyes */}
      {[-1.9, 1.9].map((ex) => (
        <mesh key={ex} position={[ex, 61.2, -6.1]}>
          <boxGeometry args={[2.1, 0.95, 0.3]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      ))}

      {/* Iconic Giant Two-Prong Galactus Tuning-Fork Helmet Horns (up to 84m!) */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Lower Horn Wing */}
          <mesh position={[side * 8.8, 63, -0.5]} rotation-z={side * -0.42}>
            <boxGeometry args={[8.5, 3.2, 3.6]} />
            <meshStandardMaterial color="#7e22ce" metalness={0.85} roughness={0.18} />
          </mesh>
          {/* Colossal Vertical Tuning-Fork Spire */}
          <mesh position={[side * 12.2, 72.5, -0.5]} rotation-z={side * -0.06}>
            <boxGeometry args={[3.4, 23, 3.8]} />
            <meshStandardMaterial color="#581c87" metalness={0.86} roughness={0.18} />
          </mesh>
          {/* Glowing Neon-Magenta Horn Edge */}
          <mesh position={[side * 10.6, 72.5, -2.5]} rotation-z={side * -0.06}>
            <boxGeometry args={[0.9, 22, 0.6]} />
            <meshBasicMaterial color="#ec4899" toneMapped={false} />
          </mesh>
          {/* Secondary Outer Horn Crest */}
          <mesh position={[side * 14.5, 67.5, 1.2]} rotation-z={side * -0.18}>
            <boxGeometry args={[2.2, 13, 2.4]} />
            <meshStandardMaterial color="#a855f7" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Rotating Power Cosmic Ring Halo around Torso */}
      <mesh ref={halo} position={[0, 45, 0]} rotation-x={Math.PI / 2.6}>
        <torusGeometry args={[24, 0.85, 8, 36]} />
        <meshBasicMaterial color="#c084fc" transparent opacity={0.62} toneMapped={false} />
      </mesh>

      {/* Towering 600m Cosmic Sky Beacon */}
      <mesh position={[0, 300, 0]}>
        <cylinderGeometry args={[4.5, 8.5, 600, 12, 1, true]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.24} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Glowing Magenta/Gold Omega Chests dropped by Titan Mech. */
export function OmegaChests() {
  useGameStore((s) => s.omegaChestVersion);
  const runSeed = useGameStore((s) => s.runSeed);
  const beacons = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    beacons.current.forEach((b, i) => {
      if (b) b.rotation.y = t * 2 + i;
    });
  });
  return (
    <group key={runSeed}>
      {runtime.omegaChests.map((oc, i) =>
        oc.opened ? null : (
          <group key={oc.id} position={[oc.x, oc.y, oc.z]}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[1.8, 1.1, 1.25]} />
              <meshStandardMaterial color="#701a75" metalness={0.7} roughness={0.25} />
            </mesh>
            <mesh position={[0, 1.15, 0]}>
              <boxGeometry args={[1.88, 0.22, 1.32]} />
              <meshStandardMaterial color="#facc15" emissive="#ec4899" emissiveIntensity={0.8} metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh ref={(el) => { beacons.current[i] = el; }} position={[0, 2.2, 0]}>
              <octahedronGeometry args={[0.48, 0]} />
              <meshBasicMaterial color="#f472b6" toneMapped={false} />
            </mesh>
            <mesh position={[0, 180, 0]}>
              <cylinderGeometry args={[0.9, 1.6, 360, 10, 1, true]} />
              <meshBasicMaterial color="#ec4899" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          </group>
        ),
      )}
    </group>
  );
}

const VORTEX_POOL = 6;
/** Active Black-Hole Singularity Cores & Gravitational Accretion Rings. */
export function BlackHoleVortexes() {
  const cores = useRef<(THREE.Mesh | null)[]>([]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const halos = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < VORTEX_POOL; i++) {
      const v = runtime.vortexes[i];
      const c = cores.current[i];
      const r = rings.current[i];
      const h = halos.current[i];
      if (!c || !r || !h) continue;
      c.visible = !!v;
      r.visible = !!v;
      h.visible = !!v && v.armed;
      if (!v) continue;
      const sc = v.armed ? 2.4 + Math.sin(t * 9 + i) * 0.25 : 0.7;
      c.position.set(v.x, v.y, v.z);
      c.scale.setScalar(sc);
      r.position.set(v.x, v.y, v.z);
      r.rotation.set(Math.PI / 2 + Math.sin(t * 2.5 + i) * 0.35, t * 5, 0);
      r.scale.setScalar(sc * 1.45);
      h.position.set(v.x, v.y, v.z);
      h.scale.setScalar(18 + Math.sin(t * 10) * 1.8);
    }
  });
  return (
    <group>
      {Array.from({ length: VORTEX_POOL }, (_, i) => (
        <group key={i}>
          <mesh ref={(el) => { cores.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#05020a" />
          </mesh>
          <mesh ref={(el) => { rings.current[i] = el; }} visible={false}>
            <torusGeometry args={[1.35, 0.2, 8, 24]} />
            <meshBasicMaterial color="#a855f7" toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { halos.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#7e22ce" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const EYE_BEAM_POOL = 8;
const _beamA = new THREE.Vector3();
const _beamB = new THREE.Vector3();
const _beamMid = new THREE.Vector3();
const _beamDir = new THREE.Vector3();
const _beamUp = new THREE.Vector3(0, 1, 0);
const _beamQuat = new THREE.Quaternion();

/** Playable Heavy Hulkbuster Buster Mechs (Crimson + Gold Armor, Twin Gatlings & Shoulder Rockets). */
export function BusterMechs() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const runSeed = useGameStore((s) => s.runSeed);
  const suitStyle = useGameStore((s) => s.suitStyle);
  const pal = SUIT_STYLES[suitStyle];
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    runtime.mechs.forEach((bm, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.visible = !bm.destroyed;
      const walkBob = Math.abs(bm.speed) > 1 ? Math.abs(Math.sin(t * 7 + i)) * 0.22 : 0;
      g.position.set(bm.x, bm.y + walkBob, bm.z);
      g.rotation.y = bm.yaw;
    });
  });
  return (
    <group key={runSeed}>
      {runtime.mechs.map((bm, i) => (
        <group key={bm.id} ref={(el) => { refs.current[i] = el; }} position={[bm.x, bm.y, bm.z]}>
          {[-0.85, 0.85].map((lx) => (
            <group key={lx} position={[lx, 0, 0]}>
              <mesh position={[0, 0.3, -0.15]} castShadow>
                <boxGeometry args={[0.92, 0.6, 1.35]} />
                <meshStandardMaterial color={pal.primary} metalness={0.78} roughness={0.28} />
              </mesh>
              <mesh position={[0, 1.25, 0]} castShadow>
                <boxGeometry args={[0.78, 1.4, 0.88]} />
                <meshStandardMaterial color={pal.primary} metalness={0.75} roughness={0.26} />
              </mesh>
              <mesh position={[0, 1.2, -0.46]}>
                <boxGeometry args={[0.45, 0.45, 0.1]} />
                <meshStandardMaterial color={pal.trim} metalness={0.85} roughness={0.22} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 2.75, 0]} castShadow>
            <boxGeometry args={[2.5, 1.75, 1.65]} />
            <meshStandardMaterial color={pal.primary} metalness={0.8} roughness={0.24} />
          </mesh>
          <mesh position={[0, 2.85, -0.85]}>
            <boxGeometry args={[1.9, 1.15, 0.16]} />
            <meshStandardMaterial color={pal.trim} metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[0, 2.88, -0.96]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.34, 0.34, 0.1, 14]} />
            <meshBasicMaterial color={pal.glow} toneMapped={false} />
          </mesh>
          <mesh position={[0, 3.85, -0.1]} castShadow>
            <boxGeometry args={[1.05, 0.85, 1.05]} />
            <meshStandardMaterial color={pal.primary} metalness={0.84} roughness={0.2} />
          </mesh>
          <mesh position={[0, 3.88, -0.64]}>
            <boxGeometry args={[0.7, 0.38, 0.08]} />
            <meshStandardMaterial color={pal.trim} metalness={0.9} roughness={0.18} />
          </mesh>
          <mesh position={[0, 3.92, -0.69]}>
            <boxGeometry args={[0.52, 0.12, 0.04]} />
            <meshBasicMaterial color={pal.glow} toneMapped={false} />
          </mesh>
          {[-1.55, 1.55].map((ax) => (
            <group key={ax} position={[ax, 2.9, 0]}>
              <mesh position={[0, 0.72, 0]} castShadow>
                <boxGeometry args={[0.92, 0.72, 1.25]} />
                <meshStandardMaterial color={pal.trim} metalness={0.85} roughness={0.22} />
              </mesh>
              <mesh position={[0, -0.45, -0.35]} castShadow>
                <boxGeometry args={[0.72, 1.25, 0.95]} />
                <meshStandardMaterial color={pal.primary} metalness={0.78} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.45, -1.25]} rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.18, 0.22, 1.1, 8]} />
                <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Visible Sweeping Cosmic Eye-Laser Beams fired by Galactus. */
export function GalactusEyeLasers() {
  const beamRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    for (let i = runtime.eyeLasers.length - 1; i >= 0; i--) {
      runtime.eyeLasers[i]!.life -= dt;
      if (runtime.eyeLasers[i]!.life <= 0) runtime.eyeLasers.splice(i, 1);
    }
    for (let i = 0; i < EYE_BEAM_POOL; i++) {
      const l = runtime.eyeLasers[i];
      const b = beamRefs.current[i];
      const r = ringRefs.current[i];
      if (!b || !r) continue;
      b.visible = !!l;
      r.visible = !!l;
      if (!l) continue;
      _beamA.set(l.fromX, l.fromY, l.fromZ);
      _beamB.set(l.toX, l.toY, l.toZ);
      const len = _beamA.distanceTo(_beamB);
      _beamMid.copy(_beamA).add(_beamB).multiplyScalar(0.5);
      _beamDir.subVectors(_beamB, _beamA).normalize();
      _beamQuat.setFromUnitVectors(_beamUp, _beamDir);
      b.position.copy(_beamMid);
      b.quaternion.copy(_beamQuat);
      b.scale.set(1, Math.max(1, len), 1);
      r.position.set(l.toX, l.toY + 0.35, l.toZ);
      r.scale.setScalar(3.5 + (1 - Math.max(0, l.life)) * 9);
    }
  });
  return (
    <group>
      {Array.from({ length: EYE_BEAM_POOL }, (_, i) => (
        <group key={i}>
          <mesh ref={(el) => { beamRefs.current[i] = el; }} visible={false}>
            <cylinderGeometry args={[0.85, 1.35, 1, 10]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { ringRefs.current[i] = el; }} visible={false} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.65, 1, 24]} />
            <meshBasicMaterial color="#f0abfc" transparent opacity={0.78} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Player-deployed Auto Laser Turrets, Twin-Omega Turrets, Shield Domes, Tactical Builds, Bunkers & Launch Pads. */
export function Deployables() {
  useGameStore((s) => s.deployablesCount);
  const runSeed = useGameStore((s) => s.runSeed);
  const turretHeads = useRef<(THREE.Group | null)[]>([]);
  const turretGroups = useRef<(THREE.Group | null)[]>([]);
  const domeGroups = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    runtime.turrets.forEach((tu, i) => {
      const g = turretGroups.current[i];
      if (g) g.visible = tu.life > 0 && tu.hp > 0;
      const h = turretHeads.current[i];
      if (h) h.rotation.y = tu.yaw;
    });
    runtime.shieldDomes.forEach((dm, i) => {
      const dg = domeGroups.current[i];
      if (dg) dg.visible = dm.life > 0 && dm.hp > 0;
    });
  });
  return (
    <group key={`${runSeed}-${runtime.deployVersion}`}>
      {runtime.turrets.map((tu, i) => {
        const up = !!tu.upgraded;
        return (
          <group key={tu.id} ref={(el) => { turretGroups.current[i] = el; }} position={[tu.x, tu.y, tu.z]}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.5, 0.85, 1.1, 8]} />
              <meshStandardMaterial color={up ? "#4a044e" : "#334155"} metalness={0.8} roughness={0.28} />
            </mesh>
            <group ref={(el) => { turretHeads.current[i] = el; }} position={[0, 1.35, 0]}>
              <mesh castShadow>
                <boxGeometry args={[up ? 1.15 : 0.95, 0.65, 1.1]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.22} />
              </mesh>
              {up ? (
                <>
                  {[-0.24, 0.24].map((bx) => (
                    <mesh key={bx} position={[bx, 0.1, -0.82]} rotation-x={Math.PI / 2}>
                      <cylinderGeometry args={[0.11, 0.14, 1.05, 8]} />
                      <meshStandardMaterial color="#ec4899" emissive="#be185d" emissiveIntensity={0.6} metalness={0.9} roughness={0.18} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.4, 0]}>
                    <sphereGeometry args={[0.26, 10, 8]} />
                    <meshBasicMaterial color="#f0abfc" toneMapped={false} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[0, 0.1, -0.75]} rotation-x={Math.PI / 2}>
                    <cylinderGeometry args={[0.12, 0.15, 0.9, 8]} />
                    <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.2} />
                  </mesh>
                  <mesh position={[0, 0.36, 0]}>
                    <sphereGeometry args={[0.22, 10, 8]} />
                    <meshBasicMaterial color="#22d3ee" toneMapped={false} />
                  </mesh>
                </>
              )}
            </group>
          </group>
        );
      })}
      {runtime.bunkers.map((bk) => (
        <group key={bk.id}>
          {bk.boxes.map((bx, j) => (
            <group key={j} position={[bx.x, bx.y + bx.h / 2, bx.z]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[bx.w, bx.h, bx.d]} />
                <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.34} />
              </mesh>
              <mesh position={[0, bx.h / 2 + 0.05, 0]}>
                <boxGeometry args={[bx.w + 0.08, 0.12, bx.d + 0.08]} />
                <meshBasicMaterial color="#38bdf8" toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {runtime.builds.map((bd) => {
        const hpRatio = Math.max(0.2, bd.hp / Math.max(1, bd.maxHp));
        const trimCol = hpRatio < 0.4 ? "#f97316" : bd.kind === "ramp" ? "#fbbf24" : bd.kind === "pod" ? "#34d399" : "#38bdf8";
        return (
          <group key={bd.id}>
            {bd.boxes.map((bx, j) => (
              <group key={j} position={[bx.x, bx.y0 + bx.h / 2, bx.z]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[bx.w, bx.h, bx.d]} />
                  <meshStandardMaterial
                    color={bd.kind === "ramp" ? "#1e293b" : "#0f172a"}
                    metalness={0.72}
                    roughness={0.32}
                  />
                </mesh>
                <mesh position={[0, bx.h / 2 + 0.03, 0]}>
                  <boxGeometry args={[bx.w + 0.06, 0.07, bx.d + 0.06]} />
                  <meshBasicMaterial color={trimCol} toneMapped={false} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
      {runtime.shieldDomes.map((dm, i) => {
        const col = dm.ownerHostile ? "#f43f5e" : "#22d3ee";
        return (
          <group key={dm.id} ref={(el) => { domeGroups.current[i] = el; }} position={[dm.x, dm.y, dm.z]}>
            <mesh>
              <sphereGeometry args={[dm.radius, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
              <meshBasicMaterial color={col} transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>
            <mesh>
              <sphereGeometry args={[dm.radius, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
              <meshBasicMaterial color={col} wireframe transparent opacity={0.38} depthWrite={false} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.12, 0]} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[dm.radius - 0.35, dm.radius, 36]} />
              <meshBasicMaterial color={col} transparent opacity={0.75} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      {runtime.portablePads.map((pd) => (
        <group key={pd.id} position={[pd.x, pd.y, pd.z]}>
          <mesh position={[0, 0.15, 0]} receiveShadow>
            <cylinderGeometry args={[1.6, 1.8, 0.3, 18]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0, 0.33, 0]}>
            <cylinderGeometry args={[1.35, 1.35, 0.06, 18]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0, 4, 0]}>
            <cylinderGeometry args={[0.6, 1.35, 8, 14, 1, true]} />
            <meshBasicMaterial color="#67e8f9" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const METEOR_POOL = 4;
const STAR_POOL = 6;
const SLASH_POOL = 6;

/** Falling Cosmic Meteors with ground warning rings + collectible Star-Core Craters. */
export function MeteorsAndStars() {
  const mBodies = useRef<(THREE.Group | null)[]>([]);
  const mRings = useRef<(THREE.Mesh | null)[]>([]);
  const sRefs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < METEOR_POOL; i++) {
      const m = runtime.meteors[i];
      const b = mBodies.current[i];
      const r = mRings.current[i];
      if (!b || !r) continue;
      b.visible = !!m;
      r.visible = !!m;
      if (!m) continue;
      b.position.set(m.x, m.y, m.z);
      b.rotation.set(t * 3, t * 2, 0);
      r.position.set(m.tx, m.ty + 0.35, m.tz);
      const pulse = 10 + Math.sin(t * 14) * 1.4;
      r.scale.setScalar(pulse);
    }
    const activeStars = runtime.starCores.filter((s) => !s.collected);
    for (let i = 0; i < STAR_POOL; i++) {
      const sc = activeStars[i];
      const g = sRefs.current[i];
      if (!g) continue;
      g.visible = !!sc;
      if (!sc) continue;
      g.position.set(sc.x, sc.y + 1.1 + Math.sin(t * 3.5 + i) * 0.25, sc.z);
      g.rotation.y = t * 2.4 + i;
    }
  });
  return (
    <group>
      {Array.from({ length: METEOR_POOL }, (_, i) => (
        <group key={`met-${i}`}>
          <group ref={(el) => { mBodies.current[i] = el; }} visible={false}>
            <mesh>
              <dodecahedronGeometry args={[3.4, 0]} />
              <meshStandardMaterial color="#7c2d12" emissive="#ea580c" emissiveIntensity={1.2} roughness={0.6} />
            </mesh>
            <mesh>
              <sphereGeometry args={[4.4, 10, 8]} />
              <meshBasicMaterial color="#fb923c" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
          <mesh ref={(el) => { mRings.current[i] = el; }} visible={false} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.82, 1, 24]} />
            <meshBasicMaterial color="#f97316" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: STAR_POOL }, (_, i) => (
        <group key={`star-${i}`} ref={(el) => { sRefs.current[i] = el; }} visible={false}>
          <mesh>
            <octahedronGeometry args={[0.85, 0]} />
            <meshBasicMaterial color="#fde047" toneMapped={false} />
          </mesh>
          <mesh position={[0, 45, 0]}>
            <cylinderGeometry args={[0.35, 0.7, 90, 8, 1, true]} />
            <meshBasicMaterial color="#facc15" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Blox-Fruits-style dual-layered Energy Katana crescent dash-slash waves. */
export function KatanaSlashes() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const outerMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const innerMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame((_, dt) => {
    for (let i = runtime.slashArcs.length - 1; i >= 0; i--) {
      runtime.slashArcs[i]!.life -= dt;
      if (runtime.slashArcs[i]!.life <= 0) runtime.slashArcs.splice(i, 1);
    }
    for (let i = 0; i < SLASH_POOL; i++) {
      const sa = runtime.slashArcs[i];
      const g = groups.current[i];
      const om = outerMats.current[i];
      const im = innerMats.current[i];
      if (!g) continue;
      g.visible = !!sa;
      if (!sa) continue;
      const k = 1 - Math.max(0, sa.life / 0.28);
      g.position.set(sa.x, sa.y + 1.25, sa.z);
      g.rotation.set(Math.PI / 2, sa.yaw, 0);
      g.scale.setScalar(2.6 + k * 4.8);
      if (om) om.opacity = 0.72 * (1 - k);
      if (im) im.opacity = 0.95 * (1 - k);
    }
  });
  return (
    <group>
      {Array.from({ length: SLASH_POOL }, (_, i) => (
        <group key={i} ref={(el) => { groups.current[i] = el; }} visible={false}>
          <mesh>
            <ringGeometry args={[0.55, 1.15, 22, 1, -Math.PI * 0.52, Math.PI * 1.04]} />
            <meshBasicMaterial
              ref={(el) => { outerMats.current[i] = el; }}
              color="#ec4899"
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <ringGeometry args={[0.72, 0.96, 22, 1, -Math.PI * 0.45, Math.PI * 0.9]} />
            <meshBasicMaterial
              ref={(el) => { innerMats.current[i] = el; }}
              color="#67e8f9"
              transparent
              opacity={0.95}
              side={THREE.DoubleSide}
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

const SHOCK_POOL = 10;
/** Expanding concentric anime impact shockwave rings + domes for explosions & slams. */
export function ShockwaveRings() {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const domes = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const list = runtime.shockwaves;
    for (let i = list.length - 1; i >= 0; i--) {
      list[i]!.life -= dt;
      if (list[i]!.life <= 0) list.splice(i, 1);
    }
    const highVfx = useGameStore.getState().vfxQuality === "high";
    for (let i = 0; i < SHOCK_POOL; i++) {
      const sw = list[i];
      const r = rings.current[i];
      const d = domes.current[i];
      if (!r || !d) continue;
      const show = !!sw;
      r.visible = show;
      d.visible = show && highVfx;
      if (!sw) continue;
      const k = 1 - Math.max(0, sw.life / Math.max(0.05, sw.maxLife));
      const easeOut = 1 - Math.pow(1 - k, 2.2);
      const rad = 1.6 + easeOut * sw.maxRadius;
      r.position.set(sw.x, sw.y + 0.28, sw.z);
      r.scale.setScalar(rad);
      const rMat = r.material as THREE.MeshBasicMaterial;
      rMat.color.set(sw.color);
      rMat.opacity = 0.82 * (1 - k);
      if (highVfx) {
        d.position.set(sw.x, sw.y + 0.2, sw.z);
        d.scale.setScalar(rad * 0.72);
        const dMat = d.material as THREE.MeshBasicMaterial;
        dMat.color.set(sw.color);
        dMat.opacity = 0.22 * (1 - k);
      }
    }
  });
  return (
    <group>
      {Array.from({ length: SHOCK_POOL }, (_, i) => (
        <group key={`sw-${i}`}>
          <mesh ref={(el) => { rings.current[i] = el; }} visible={false} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.78, 1.0, 28]} />
            <meshBasicMaterial color="#fb923c" transparent opacity={0.8} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { domes.current[i] = el; }} visible={false}>
            <sphereGeometry args={[1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshBasicMaterial color="#fb923c" transparent opacity={0.22} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Swirling Haki / Omega ground aura beneath the player when Overdrive, Relics, Overcharge, or Iron Man is active. */
export function PlayerCombatAura() {
  const grp = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Mesh>(null);
  const outer = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const st = useGameStore.getState();
    const active =
      st.phase === "playing" &&
      st.vfxQuality === "high" &&
      (st.relics.length > 0 || st.overdriveLeft > 0 || st.overchargeLeft > 0 || st.inIronMan || st.gravityPulseActive || st.crownHolderPower);
    if (!grp.current) return;
    grp.current.visible = active;
    if (!active) return;
    const t = clock.elapsedTime;
    grp.current.position.set(runtime.player.x, runtime.altitude + 0.1, runtime.player.z);
    const col = st.crownHolderPower ? "#facc15" : st.inIronMan ? "#facc15" : st.overchargeLeft > 0 ? "#ec4899" : st.overdriveLeft > 0 ? "#22d3ee" : "#a855f7";
    if (inner.current) {
      inner.current.rotation.z = t * 2.6;
      const m = inner.current.material as THREE.MeshBasicMaterial;
      m.color.set(col);
      m.opacity = 0.48 + Math.sin(t * 7) * 0.12;
    }
    if (outer.current) {
      outer.current.rotation.z = -t * 1.8;
      outer.current.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
      (outer.current.material as THREE.MeshBasicMaterial).color.set(col);
    }
  });
  return (
    <group ref={grp} visible={false}>
      <mesh ref={inner} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.85, 1.15, 24]} />
        <meshBasicMaterial color="#ec4899" transparent opacity={0.5} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={outer} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[1.38, 1.56, 6]} />
        <meshBasicMaterial color="#ec4899" transparent opacity={0.35} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

const MOTE_POOL = 110;
const _moteObj = new THREE.Object3D();

/** Single-draw-call instanced ambient atmosphere motes (embers, ocean sparkles, star motes) around the player. */
export function AmbientVfxMotes({ mapId }: { mapId: MapId }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(
    () =>
      Array.from({ length: MOTE_POOL }, (_, i) => ({
        ox: Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1),
        oz: Math.abs((Math.sin(i * 78.233) * 19341.123) % 1),
        oy: (i % 19) / 19,
        spd: 0.55 + (i % 7) * 0.14,
        phase: i * 0.83,
        sz: 0.09 + (i % 4) * 0.035,
      })),
    [],
  );
  const color = mapId === "naval" ? "#67e8f9" : mapId === "backrooms" ? "#fde047" : mapId === "mega" ? "#fb923c" : mapId === "sky" ? "#f0abfc" : "#38bdf8";

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const st = useGameStore.getState();
    const n = st.vfxQuality === "high" ? MOTE_POOL : 34;
    mesh.count = n;
    const t = clock.elapsedTime;
    const px = runtime.player.x;
    const py = runtime.altitude;
    const pz = runtime.player.z;
    for (let i = 0; i < n; i++) {
      const s = seeds[i]!;
      const wx = px + (s.ox - 0.5) * 68 + Math.sin(t * 0.7 + s.phase) * 2.2;
      const wz = pz + (s.oz - 0.5) * 68 + Math.cos(t * 0.65 + s.phase) * 2.2;
      const wy = py + ((s.oy * 22 + t * s.spd * 2.1) % 22) - 2;
      _moteObj.position.set(wx, wy, wz);
      const pulse = s.sz * (0.75 + 0.35 * Math.sin(t * 4 + s.phase));
      _moteObj.scale.setScalar(pulse);
      _moteObj.rotation.set(t * s.spd, t * 0.8, s.phase);
      _moteObj.updateMatrix();
      mesh.setMatrixAt(i, _moteObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MOTE_POOL]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={color} transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

/** Floating Golden Omega Crown & Sky Beacon for Omega Juggernaut mode. */
export function OmegaCrownWorldItem() {
  const grp = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const cr = runtime.omegaCrown;
    const st = useGameStore.getState();
    const visible = cr.active && st.battleMode === "juggernaut" && (st.phase === "playing" || st.phase === "dive" || st.phase === "bus");
    if (!grp.current) return;
    grp.current.visible = visible;
    if (!visible) return;
    const t = clock.elapsedTime;
    const yOff = cr.holderKind === "none" ? 1.5 + Math.sin(t * 3.5) * 0.25 : cr.holderKind === "bot" ? 3.55 : 2.35;
    grp.current.position.set(cr.x, cr.y + yOff, cr.z);
    grp.current.rotation.y = t * 2.2;
    if (ring.current) {
      ring.current.rotation.z = -t * 1.8;
      ring.current.scale.setScalar(1 + Math.sin(t * 5) * 0.1);
    }
    if (beacon.current) {
      beacon.current.visible = cr.holderKind !== "player";
    }
  });
  return (
    <group ref={grp} visible={false}>
      <mesh>
        <octahedronGeometry args={[0.62, 0]} />
        <meshBasicMaterial color="#fde047" toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.92, 0.09, 8, 20]} />
        <meshBasicMaterial color="#f59e0b" toneMapped={false} />
      </mesh>
      <mesh ref={beacon} position={[0, 120, 0]}>
        <cylinderGeometry args={[0.45, 1.1, 240, 10, 1, true]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Orbiting Air-Support Gunship called via the War Credits Shop. */
export function AirSupportGunship() {
  const grp = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const active = runtime.gunshipUntil > runtime.clock;
    if (!grp.current) return;
    grp.current.visible = active;
    if (!active) return;
    const t = clock.elapsedTime * 0.85;
    const gx = runtime.player.x + Math.cos(t) * 24;
    const gz = runtime.player.z + Math.sin(t) * 24;
    const gy = Math.max(runtime.altitude + 24, 34);
    grp.current.position.set(gx, gy, gz);
    grp.current.rotation.y = Math.atan2(-(runtime.player.x - gx), -(runtime.player.z - gz));
  });
  return (
    <group ref={grp} visible={false}>
      <mesh>
        <boxGeometry args={[3.2, 1.1, 6.2]} />
        <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.1, 0.5]}>
        <boxGeometry args={[8.8, 0.22, 1.6]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
      </mesh>
      {[-3.6, 3.6].map((wx) => (
        <mesh key={wx} position={[wx, -0.2, 0.4]}>
          <cylinderGeometry args={[0.35, 0.35, 1.1, 8]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
