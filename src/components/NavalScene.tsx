import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import corvetteAsset from "../assets/models/corvette.glb.asset.json";
import subAsset from "../assets/models/missile-submarine.glb.asset.json";
import carrierAsset from "../assets/models/naval-carrier.glb.asset.json";
import linerAsset from "../assets/models/pool-liner.glb.asset.json";
import {
  ARCHIPELAGO_WORLD,
  NAVAL_SUBSONIC_SPEED,
  navalFleet,
  SPEED_OF_SOUND_NAVAL,
  type NavalHydrofoil,
  type NavalMooredShip,
  type NavalOrganicIsland,
} from "../lib/naval";
import { runtime } from "../lib/runtime";
import { useGameStore } from "../store/useGameStore";

const CARRIER_URL = carrierAsset.url;
const LINER_URL = linerAsset.url;
const CORVETTE_URL = corvetteAsset.url;
const SUB_URL = subAsset.url;

const CARRIER_POS: [number, number, number] = [-145, 0, 0];
const MISSILE_POOL = 24;
const BEAM_H = 480;

const PARENT_OBJ = new THREE.Object3D();
const CHILD_OBJ = new THREE.Object3D();
const OUT_MAT = new THREE.Matrix4();
const TILT_MAT = new THREE.Matrix4();
const TMP_COLOR = new THREE.Color();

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
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    root.add(clone);
    root.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(clone);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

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
      <mesh position={[0, 8, 0]}>
        <boxGeometry args={[186, 16, 42]} />
        <meshStandardMaterial color="#4e585d" roughness={0.7} metalness={0.35} />
      </mesh>
      <mesh position={[0, 16.2, 0]}>
        <boxGeometry args={[192, 0.8, 54]} />
        <meshStandardMaterial color="#374046" roughness={0.85} />
      </mesh>
      <mesh position={[28, 25, -18]}>
        <boxGeometry args={[28, 17, 10]} />
        <meshStandardMaterial color="#5f6b70" roughness={0.65} />
      </mesh>
    </group>
  );
}

function LinerFallback() {
  return (
    <group>
      <mesh position={[0, 3.8, 0]}>
        <boxGeometry args={[18, 7.6, 84]} />
        <meshStandardMaterial color="#dce4ea" roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 7.8, -6]}>
        <boxGeometry args={[11, 0.35, 32]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.45} roughness={0.15} />
      </mesh>
      <mesh position={[0, 11.5, 22]}>
        <boxGeometry args={[14, 7.5, 24]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.4} />
      </mesh>
    </group>
  );
}

function CorvetteFallback() {
  return (
    <group>
      <mesh position={[0, 2.3, 0]}>
        <boxGeometry args={[10, 4.6, 42]} />
        <meshStandardMaterial color="#5d6a70" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[0, 6.1, -3]}>
        <boxGeometry args={[7, 3.6, 15]} />
        <meshStandardMaterial color="#4a565b" roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  );
}

function SubmarineFallback() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} rotation-x={Math.PI / 2}>
        <capsuleGeometry args={[2.1, 22, 6, 12]} />
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh position={[0, 3.1, -2]}>
        <boxGeometry args={[2.2, 3.2, 6.5]} />
        <meshStandardMaterial color="#273444" roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  );
}

function makeIslandBandGeo(
  isl: NavalOrganicIsland,
  innerScale: number,
  outerScale: number,
  innerOff: number,
  outerOff: number,
  innerY: number,
  outerY: number,
  uvScale = 24,
): THREE.BufferGeometry {
  const n = isl.radii.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    const rBase = isl.radii[i]!;
    const rOut = Math.max(1, rBase * outerScale + outerOff);
    const rIn = Math.max(0.5, rBase * innerScale + innerOff);

    const ox = isl.x + cs * rOut;
    const oz = isl.z + sn * rOut;
    const ix = isl.x + cs * rIn;
    const iz = isl.z + sn * rIn;

    positions.push(ox, outerY, oz);
    uvs.push(ox / uvScale, oz / uvScale);
    positions.push(ix, innerY, iz);
    uvs.push(ix / uvScale, iz / uvScale);
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a0 = i * 2;
    const b0 = i * 2 + 1;
    const a1 = j * 2;
    const b1 = j * 2 + 1;
    // CCW upward-facing (+Y) winding
    indices.push(a0, b0, a1);
    indices.push(b0, b1, a1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeIslandCapGeo(isl: NavalOrganicIsland, scale: number, off: number, rimY: number, centerY: number, uvScale = 22): THREE.BufferGeometry {
  const n = isl.radii.length;
  const positions: number[] = [isl.x, centerY, isl.z];
  const uvs: number[] = [isl.x / uvScale, isl.z / uvScale];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const r = Math.max(1, isl.radii[i]! * scale + off);
    const wx = isl.x + Math.cos(th) * r;
    const wz = isl.z + Math.sin(th) * r;
    positions.push(wx, rimY, wz);
    uvs.push(wx / uvScale, wz / uvScale);
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    indices.push(0, 1 + j, 1 + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMergedOrganicGeos(islands: NavalOrganicIsland[]) {
  const shoreRockGeos: THREE.BufferGeometry[] = [];
  const beachSandGeos: THREE.BufferGeometry[] = [];
  const topGrassGeos: THREE.BufferGeometry[] = [];
  const topConcreteGeos: THREE.BufferGeometry[] = [];

  for (const isl of islands) {
    if (isl.beach) {
      // Sloped underwater sand shelf -> sandy shoreline -> beach shoulder -> lush grass interior
      beachSandGeos.push(makeIslandBandGeo(isl, 1, 1, -isl.slopeWidth, 2.5, isl.top, -0.75, 20));
      beachSandGeos.push(makeIslandBandGeo(isl, 0.66, 1, -isl.slopeWidth * 0.66, -isl.slopeWidth, isl.top + 0.12, isl.top, 20));
      topGrassGeos.push(makeIslandCapGeo(isl, 0.66, -isl.slopeWidth * 0.66, isl.top + 0.12, isl.top + 0.35, 20));
    } else {
      // Sloped rocky cliff edge -> sandy/rocky ledge -> grassy or concrete island plateau
      shoreRockGeos.push(makeIslandBandGeo(isl, 1, 1, -isl.slopeWidth, 2.5, isl.top, -0.85, 18));
      const useGrass = isl.id % 2 === 0;
      if (useGrass) {
        beachSandGeos.push(makeIslandBandGeo(isl, 0.78, 1, -isl.slopeWidth * 0.78, -isl.slopeWidth, isl.top + 0.06, isl.top, 20));
        topGrassGeos.push(makeIslandCapGeo(isl, 0.78, -isl.slopeWidth * 0.78, isl.top + 0.06, isl.top + 0.45, 20));
      } else {
        topConcreteGeos.push(makeIslandCapGeo(isl, 1, -isl.slopeWidth, isl.top, isl.top + 0.05, 22));
      }
    }
  }

  const mergeOrNull = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null;
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    return merged;
  };

  return {
    rockGeo: mergeOrNull(shoreRockGeos),
    sandGeo: mergeOrNull(beachSandGeos),
    grassGeo: mergeOrNull(topGrassGeos),
    concreteGeo: mergeOrNull(topConcreteGeos),
  };
}

/** Renders all curved irregular organic islands merged into 4 static textured meshes. */
function OrganicIslandsMesh() {
  const islands = ARCHIPELAGO_WORLD.organicIslands;
  const [rawSand, rawGrass, rawRock, rawConcrete] = useLoader(THREE.TextureLoader, [
    "/textures/sand.jpg",
    "/textures/grass.jpg",
    "/textures/rock.jpg",
    "/textures/concrete.jpg",
  ]);

  const maps = useMemo(() => {
    const prep = (src: THREE.Texture) => {
      const c = src.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.colorSpace = THREE.SRGBColorSpace;
      c.needsUpdate = true;
      return c;
    };
    return {
      sand: prep(rawSand),
      grass: prep(rawGrass),
      rock: prep(rawRock),
      concrete: prep(rawConcrete),
    };
  }, [rawSand, rawGrass, rawRock, rawConcrete]);

  const geos = useMemo(() => buildMergedOrganicGeos(islands), [islands]);

  useEffect(() => () => {
    Object.values(maps).forEach((m) => m.dispose());
    geos.rockGeo?.dispose();
    geos.sandGeo?.dispose();
    geos.grassGeo?.dispose();
    geos.concreteGeo?.dispose();
  }, [maps, geos]);

  return (
    <group>
      {geos.rockGeo && (
        <mesh geometry={geos.rockGeo}>
          <meshStandardMaterial map={maps.rock} color="#9ca3af" roughness={0.95} />
        </mesh>
      )}
      {geos.sandGeo && (
        <mesh geometry={geos.sandGeo}>
          <meshStandardMaterial map={maps.sand} roughness={0.92} />
        </mesh>
      )}
      {geos.grassGeo && (
        <mesh geometry={geos.grassGeo}>
          <meshStandardMaterial map={maps.grass} roughness={0.88} />
        </mesh>
      )}
      {geos.concreteGeo && (
        <mesh geometry={geos.concreteGeo}>
          <meshStandardMaterial map={maps.concrete} color="#d4d8dc" roughness={0.85} />
        </mesh>
      )}
    </group>
  );
}

function OrganicIslandsFallback() {
  const islands = ARCHIPELAGO_WORLD.organicIslands;
  const geos = useMemo(() => buildMergedOrganicGeos(islands), [islands]);
  useEffect(() => () => {
    geos.rockGeo?.dispose();
    geos.sandGeo?.dispose();
    geos.grassGeo?.dispose();
    geos.concreteGeo?.dispose();
  }, [geos]);
  return (
    <group>
      {geos.rockGeo && (
        <mesh geometry={geos.rockGeo}>
          <meshStandardMaterial color="#6e7775" roughness={0.95} />
        </mesh>
      )}
      {geos.sandGeo && (
        <mesh geometry={geos.sandGeo}>
          <meshStandardMaterial color="#e6cc8f" roughness={0.92} />
        </mesh>
      )}
      {geos.grassGeo && (
        <mesh geometry={geos.grassGeo}>
          <meshStandardMaterial color="#5c8a56" roughness={0.88} />
        </mesh>
      )}
      {geos.concreteGeo && (
        <mesh geometry={geos.concreteGeo}>
          <meshStandardMaterial color="#8a8b80" roughness={0.85} />
        </mesh>
      )}
    </group>
  );
}

function applyMooredShipTransform(
  s: NavalMooredShip,
  i: number,
  hullRef: React.RefObject<THREE.InstancedMesh | null>,
  deckRef: React.RefObject<THREE.InstancedMesh | null>,
  bridgeRef: React.RefObject<THREE.InstancedMesh | null>,
  stackRef: React.RefObject<THREE.InstancedMesh | null>,
) {
  const length = Math.max(s.w, s.d);
  const beam = Math.min(s.w, s.d);

  PARENT_OBJ.position.set(s.x, 0, s.z);
  PARENT_OBJ.rotation.set(0, s.yaw, 0);
  PARENT_OBJ.scale.setScalar(1);
  PARENT_OBJ.updateMatrix();

  CHILD_OBJ.position.set(0, s.deckY / 2 - 0.3, 0);
  CHILD_OBJ.rotation.set(0, 0, 0);
  CHILD_OBJ.scale.set(beam, s.deckY - 0.2, length);
  CHILD_OBJ.updateMatrix();
  OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
  hullRef.current?.setMatrixAt(i, OUT_MAT);

  CHILD_OBJ.position.set(0, s.deckY - 0.1, 0);
  CHILD_OBJ.scale.set(beam * 0.94, 0.24, length * 0.95);
  CHILD_OBJ.updateMatrix();
  OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
  deckRef.current?.setMatrixAt(i, OUT_MAT);

  CHILD_OBJ.position.set(0, s.deckY + 2.8, length * 0.28);
  CHILD_OBJ.scale.set(beam * 0.65, 5.4, length * 0.22);
  CHILD_OBJ.updateMatrix();
  OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
  bridgeRef.current?.setMatrixAt(i, OUT_MAT);

  CHILD_OBJ.position.set(0, s.deckY + 6.4, length * 0.31);
  CHILD_OBJ.scale.set(beam * 0.2, 2.4, beam * 0.2);
  CHILD_OBJ.updateMatrix();
  OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
  stackRef.current?.setMatrixAt(i, OUT_MAT);
}

/** Textured, ridable moored ships rendered in 4 batched instanced draw calls. */
function InstancedMooredShips() {
  const ships = ARCHIPELAGO_WORLD.mooredShips;
  const runSeed = useGameStore((s) => s.runSeed);
  const [rawMetal, rawWood] = useLoader(THREE.TextureLoader, ["/textures/metal.jpg", "/textures/wood.jpg"]);

  const { metalMap, woodMap } = useMemo(() => {
    const m = rawMetal.clone();
    m.wrapS = THREE.RepeatWrapping;
    m.wrapT = THREE.RepeatWrapping;
    m.repeat.set(2, 2);
    m.colorSpace = THREE.SRGBColorSpace;
    m.needsUpdate = true;

    const w = rawWood.clone();
    w.wrapS = THREE.RepeatWrapping;
    w.wrapT = THREE.RepeatWrapping;
    w.repeat.set(2, 4);
    w.colorSpace = THREE.SRGBColorSpace;
    w.needsUpdate = true;
    return { metalMap: m, woodMap: w };
  }, [rawMetal, rawWood]);

  useEffect(() => () => {
    metalMap.dispose();
    woodMap.dispose();
  }, [metalMap, woodMap]);

  const hullRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const bridgeRef = useRef<THREE.InstancedMesh>(null);
  const stackRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    ships.forEach((s, i) => {
      applyMooredShipTransform(s, i, hullRef, deckRef, bridgeRef, stackRef);
      hullRef.current?.setColorAt(i, TMP_COLOR.set(s.color));
    });
    for (const r of [hullRef, deckRef, bridgeRef, stackRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [ships, runSeed]);

  useFrame(() => {
    const idx = runtime.mooredShip;
    if (idx < 0) return;
    const s = ships[idx];
    if (!s) return;
    applyMooredShipTransform(s, idx, hullRef, deckRef, bridgeRef, stackRef);
    for (const r of [hullRef, deckRef, bridgeRef, stackRef]) {
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (!ships.length) return null;

  return (
    <group>
      <instancedMesh ref={hullRef} args={[undefined, undefined, ships.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={metalMap} roughness={0.62} metalness={0.28} />
      </instancedMesh>
      <instancedMesh ref={deckRef} args={[undefined, undefined, ships.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={woodMap} roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={bridgeRef} args={[undefined, undefined, ships.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={stackRef} args={[undefined, undefined, ships.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.45, 0.55, 1, 8]} />
        <meshStandardMaterial color="#ea580c" roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

/** Organic jagged coastal boulders around irregular island shorelines using rock.jpg. */
function InstancedCoastBoulders() {
  const boulders = ARCHIPELAGO_WORLD.boulders;
  const rawRock = useLoader(THREE.TextureLoader, "/textures/rock.jpg");
  const rockMap = useMemo(() => {
    const r = rawRock.clone();
    r.wrapS = THREE.RepeatWrapping;
    r.wrapT = THREE.RepeatWrapping;
    r.repeat.set(2, 2);
    r.colorSpace = THREE.SRGBColorSpace;
    r.needsUpdate = true;
    return r;
  }, [rawRock]);

  useEffect(() => () => rockMap.dispose(), [rockMap]);

  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    boulders.forEach((b, i) => {
      CHILD_OBJ.position.set(b.x, b.y, b.z);
      CHILD_OBJ.rotation.set(0, b.ry, b.rz);
      CHILD_OBJ.scale.set(b.sx, b.sy, b.sz);
      CHILD_OBJ.updateMatrix();
      ref.current?.setMatrixAt(i, CHILD_OBJ.matrix);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  }, [boulders]);

  if (!boulders.length) return null;

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, boulders.length]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial map={rockMap} color="#9ca3af" roughness={0.95} flatShading />
    </instancedMesh>
  );
}

const FRONDS_PER_PALM = 7;

/** Batches all island coconut trees into 4 instanced draw calls for high FPS. */
function InstancedCoconutTrees() {
  const palms = ARCHIPELAGO_WORLD.palms;
  const rawWood = useLoader(THREE.TextureLoader, "/textures/wood.jpg");
  const barkMap = useMemo(() => {
    const w = rawWood.clone();
    w.wrapS = THREE.RepeatWrapping;
    w.wrapT = THREE.RepeatWrapping;
    w.repeat.set(1, 2);
    w.colorSpace = THREE.SRGBColorSpace;
    w.needsUpdate = true;
    return w;
  }, [rawWood]);
  useEffect(() => () => barkMap.dispose(), [barkMap]);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const nutRef = useRef<THREE.InstancedMesh>(null);
  const frondInnerRef = useRef<THREE.InstancedMesh>(null);
  const frondOuterRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const trunkSegs: [number, number, number, number, number][] = [
      [0, 1.3, 0.1, 0.07, 1.0],
      [0, 3.7, 0.35, 0.14, 0.85],
      [0, 5.9, 0.72, 0.2, 0.72],
    ];
    const nuts: [number, number, number][] = [
      [-0.24, 6.7, 1.1],
      [0.24, 6.73, 1.04],
      [0, 6.67, 0.68],
    ];

    let ti = 0;
    let ni = 0;
    let fi = 0;

    for (const palm of palms) {
      PARENT_OBJ.position.set(palm.x, palm.y, palm.z);
      PARENT_OBJ.rotation.set(0, palm.rot, 0);
      PARENT_OBJ.scale.setScalar(palm.scale);
      PARENT_OBJ.updateMatrix();

      for (const [tx, ty, tz, rx, s] of trunkSegs) {
        CHILD_OBJ.position.set(tx, ty, tz);
        CHILD_OBJ.rotation.set(rx, 0, 0);
        CHILD_OBJ.scale.set(s, 1, s);
        CHILD_OBJ.updateMatrix();
        OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
        trunkRef.current?.setMatrixAt(ti++, OUT_MAT);
      }

      for (const [cx, cy, cz] of nuts) {
        CHILD_OBJ.position.set(cx, cy, cz);
        CHILD_OBJ.rotation.set(0, 0, 0);
        CHILD_OBJ.scale.setScalar(1);
        CHILD_OBJ.updateMatrix();
        OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
        nutRef.current?.setMatrixAt(ni++, OUT_MAT);
      }

      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        const ang = (f / FRONDS_PER_PALM) * Math.PI * 2;
        const c = Math.cos(ang);
        const s = Math.sin(ang);

        CHILD_OBJ.position.set(s * 1.45, 7.1, 0.92 + c * 1.45);
        CHILD_OBJ.rotation.set(0, ang, 0);
        CHILD_OBJ.scale.setScalar(1);
        CHILD_OBJ.updateMatrix();
        TILT_MAT.makeRotationX(0.28);
        CHILD_OBJ.matrix.multiply(TILT_MAT);
        OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
        frondInnerRef.current?.setMatrixAt(fi, OUT_MAT);
        frondInnerRef.current?.setColorAt(fi, TMP_COLOR.set(f % 2 === 0 ? "#2e7d32" : "#388e3c"));

        CHILD_OBJ.position.set(s * 3.15, 6.5, 0.92 + c * 3.15);
        CHILD_OBJ.rotation.set(0, ang, 0);
        CHILD_OBJ.scale.setScalar(1);
        CHILD_OBJ.updateMatrix();
        TILT_MAT.makeRotationX(0.72);
        CHILD_OBJ.matrix.multiply(TILT_MAT);
        OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
        frondOuterRef.current?.setMatrixAt(fi, OUT_MAT);
        fi++;
      }
    }

    for (const r of [trunkRef, nutRef, frondInnerRef, frondOuterRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [palms]);

  if (!palms.length) return null;

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, palms.length * 3]}>
        <cylinderGeometry args={[0.25, 0.36, 2.7, 6]} />
        <meshStandardMaterial map={barkMap} color="#9c7248" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={nutRef} args={[undefined, undefined, palms.length * 3]}>
        <sphereGeometry args={[0.24, 6, 6]} />
        <meshStandardMaterial color="#4a2e16" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={frondInnerRef} args={[undefined, undefined, palms.length * FRONDS_PER_PALM]}>
        <boxGeometry args={[0.62, 0.08, 2.9]} />
        <meshStandardMaterial roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={frondOuterRef} args={[undefined, undefined, palms.length * FRONDS_PER_PALM]}>
        <boxGeometry args={[0.45, 0.06, 1.75]} />
        <meshStandardMaterial color="#1b5e20" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/** Batches all beach sunbathing beds & umbrellas into 6 instanced draw calls. */
function InstancedBeachLoungers() {
  const loungers = ARCHIPELAGO_WORLD.loungers;
  const umbrellas = useMemo(() => loungers.filter((l) => l.umbrella), [loungers]);
  const frameRef = useRef<THREE.InstancedMesh>(null);
  const cushionRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);
  const towelRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    loungers.forEach((l, i) => {
      PARENT_OBJ.position.set(l.x, l.y, l.z);
      PARENT_OBJ.rotation.set(0, l.yaw, 0);
      PARENT_OBJ.scale.setScalar(1);
      PARENT_OBJ.updateMatrix();

      const place = (mesh: THREE.InstancedMesh | null, x: number, y: number, z: number, rx = 0) => {
        if (!mesh) return;
        CHILD_OBJ.position.set(x, y, z);
        CHILD_OBJ.rotation.set(rx, 0, 0);
        CHILD_OBJ.scale.setScalar(1);
        CHILD_OBJ.updateMatrix();
        OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
        mesh.setMatrixAt(i, OUT_MAT);
      };

      place(frameRef.current, 0, 0.28, 0);
      place(cushionRef.current, 0, 0.39, 0.22);
      place(backRef.current, 0, 0.62, -0.78, -0.55);
      place(towelRef.current, 0, 0.46, 0.34);
      towelRef.current?.setColorAt(i, TMP_COLOR.set(l.color));
    });

    umbrellas.forEach((l, i) => {
      PARENT_OBJ.position.set(l.x, l.y, l.z);
      PARENT_OBJ.rotation.set(0, l.yaw, 0);
      PARENT_OBJ.scale.setScalar(1);
      PARENT_OBJ.updateMatrix();

      CHILD_OBJ.position.set(1.05, 1.3, -0.4);
      CHILD_OBJ.rotation.set(0, 0, 0);
      CHILD_OBJ.scale.setScalar(1);
      CHILD_OBJ.updateMatrix();
      OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
      poleRef.current?.setMatrixAt(i, OUT_MAT);

      CHILD_OBJ.position.set(1.05, 2.55, -0.4);
      CHILD_OBJ.updateMatrix();
      OUT_MAT.multiplyMatrices(PARENT_OBJ.matrix, CHILD_OBJ.matrix);
      canopyRef.current?.setMatrixAt(i, OUT_MAT);
      canopyRef.current?.setColorAt(i, TMP_COLOR.set(l.color));
    });

    for (const r of [frameRef, cushionRef, backRef, towelRef, poleRef, canopyRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [loungers, umbrellas]);

  if (!loungers.length) return null;

  return (
    <group>
      <instancedMesh ref={frameRef} args={[undefined, undefined, loungers.length]}>
        <boxGeometry args={[1.05, 0.14, 2.25]} />
        <meshStandardMaterial color="#8c6239" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={cushionRef} args={[undefined, undefined, loungers.length]}>
        <boxGeometry args={[0.92, 0.12, 1.6]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={backRef} args={[undefined, undefined, loungers.length]}>
        <boxGeometry args={[0.92, 0.12, 0.72]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={towelRef} args={[undefined, undefined, loungers.length]}>
        <boxGeometry args={[0.78, 0.03, 1.05]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      {umbrellas.length > 0 && (
        <>
          <instancedMesh ref={poleRef} args={[undefined, undefined, umbrellas.length]}>
            <cylinderGeometry args={[0.05, 0.05, 2.6, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.5} />
          </instancedMesh>
          <instancedMesh ref={canopyRef} args={[undefined, undefined, umbrellas.length]}>
            <coneGeometry args={[1.65, 0.58, 10]} />
            <meshStandardMaterial roughness={0.7} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      )}
    </group>
  );
}

/** Sleek water + Mach 30 airborne hydrofoil craft. */
function HydrofoilMesh({
  foil,
  flameRef,
}: {
  foil: NavalHydrofoil;
  flameRef: (el: THREE.Mesh | null) => void;
}) {
  return (
    <group>
      {/* Twin catamaran/hydrofoil sponson pontoons */}
      {[-1.55, 1.55].map((px) => (
        <mesh key={px} position={[px, 0.25, 0.3]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.42, 9.2, 4, 8]} />
          <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.3} />
        </mesh>
      ))}
      {/* Submerged foil struts & horizontal hydro-wing */}
      <mesh position={[0, -0.55, 0.5]}>
        <boxGeometry args={[4.4, 0.1, 1.3]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
      </mesh>
      {[-1.55, 1.55].map((px) => (
        <mesh key={`strut-${px}`} position={[px, -0.15, 0.5]}>
          <boxGeometry args={[0.14, 0.9, 0.7]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      {/* Aerodynamic needle fuselage & swept delta wings for Mach 30 flight */}
      <mesh position={[0, 0.9, 0]} rotation-x={Math.PI / 2}>
        <capsuleGeometry args={[0.75, 8.6, 5, 10]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.4} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.9, -5.8]} rotation-x={-Math.PI / 2}>
        <coneGeometry args={[0.75, 2.8, 10]} />
        <meshStandardMaterial color="#0284c7" metalness={0.45} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.5, -1.6]}>
        <sphereGeometry args={[0.58, 10, 8]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.12} />
      </mesh>
      <mesh position={[0, 0.85, 1.2]}>
        <boxGeometry args={[8.8, 0.16, 2.8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.45} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.0, 4.2]}>
        <boxGeometry args={[0.14, 2.0, 1.4]} />
        <meshStandardMaterial color="#0ea5e9" metalness={0.45} roughness={0.3} />
      </mesh>
      {/* Afterburner plume */}
      <mesh ref={flameRef} position={[0, 0.9, 5.8]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.55, 2.4, 8]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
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

/** Renders hydrofoils, Mach 30 afterburner cones, and hydrofoil/naval missiles across both maps. */
export function HydrofoilFleet({ water = false }: { water?: boolean }) {
  const hydrofoilRefs = useRef<(THREE.Group | null)[]>([]);
  const foilFlameRefs = useRef<(THREE.Mesh | null)[]>([]);
  const wakeRef = useRef<THREE.InstancedMesh>(null);
  const missileRefs = useRef<(THREE.Group | null)[]>([]);
  const foilCount = navalFleet.hydrofoils.length;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let wakeIdx = 0;

    navalFleet.hydrofoils.forEach((h, i) => {
      const g = hydrofoilRefs.current[i];
      if (g) {
        const bob = h.airborne ? 0 : Math.sin(t * 2.2 + i) * (water ? 0.12 : 0.04);
        g.position.set(h.x, h.y + bob, h.z);
        g.rotation.set(h.pitch * 0.75, h.yaw, h.roll, "YXZ");
      }
      const fl = foilFlameRefs.current[i];
      if (fl) {
        const mach = Math.abs(h.speed) / SPEED_OF_SOUND_NAVAL;
        const stretch = 0.6 + Math.min(mach, 30) * 0.16;
        fl.scale.set(1, stretch, 1);
        (fl.material as THREE.MeshBasicMaterial).color.set(mach >= 1 ? "#fb923c" : "#38bdf8");
      }
      if (water && wakeRef.current && !h.airborne && Math.abs(h.speed) > 2) {
        const wx = h.x + Math.sin(h.yaw) * 9;
        const wz = h.z + Math.cos(h.yaw) * 9;
        CHILD_OBJ.position.set(wx, 0.06, wz);
        CHILD_OBJ.rotation.set(-Math.PI / 2, 0, h.yaw, "YXZ");
        CHILD_OBJ.scale.set(4.5, 14 + Math.min(Math.abs(h.speed), 140) * 0.12, 1);
        CHILD_OBJ.updateMatrix();
        wakeRef.current.setMatrixAt(wakeIdx++, CHILD_OBJ.matrix);
      }
    });

    if (wakeRef.current) {
      wakeRef.current.count = wakeIdx;
      wakeRef.current.instanceMatrix.needsUpdate = true;
    }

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
      {water && foilCount > 0 && (
        <instancedMesh ref={wakeRef} args={[undefined, undefined, foilCount]} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.3} depthWrite={false} />
        </instancedMesh>
      )}
      {navalFleet.hydrofoils.map((h, i) => (
        <group
          key={h.id}
          ref={(el) => {
            hydrofoilRefs.current[i] = el;
          }}
          position={[h.x, h.y, h.z]}
          rotation-y={h.yaw}
        >
          <HydrofoilMesh
            foil={h}
            flameRef={(el) => {
              foilFlameRefs.current[i] = el;
            }}
          />
        </group>
      ))}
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

export function NavalScene() {
  const carrierRef = useRef<THREE.Group>(null);
  const vesselRefs = useRef<(THREE.Group | null)[]>([]);
  const subRefs = useRef<(THREE.Group | null)[]>([]);
  const wakeRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    useGLTF.preload(CARRIER_URL);
    useGLTF.preload(LINER_URL);
    useGLTF.preload(CORVETTE_URL);
    useGLTF.preload(SUB_URL);
  }, []);

  const totalWakes = navalFleet.vessels.length + navalFleet.submarines.length;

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

    let wakeIdx = 0;

    navalFleet.vessels.forEach((v, i) => {
      const g = vesselRefs.current[i];
      if (g) {
        const wavePhase = t * 1.15 + i * 1.9;
        const bob = Math.sin(wavePhase) * (v.kind === "liner" ? 0.25 : 0.32);
        const roll = Math.sin(wavePhase * 0.8) * (v.kind === "liner" ? 0.012 : 0.024);
        const pitch = Math.cos(wavePhase * 0.65) * 0.01;
        g.position.set(v.x, v.y + bob, v.z);
        g.rotation.set(pitch, v.yaw, roll, "YXZ");
      }

      if (wakeRef.current) {
        const liner = v.kind === "liner";
        const back = liner ? 54 : 30;
        const wx = v.x + Math.sin(v.yaw) * back;
        const wz = v.z + Math.cos(v.yaw) * back;
        CHILD_OBJ.position.set(wx, 0.06, wz);
        CHILD_OBJ.rotation.set(-Math.PI / 2, 0, v.yaw, "YXZ");
        CHILD_OBJ.scale.set(liner ? 14 : 7, liner ? 28 : 18, 1);
        CHILD_OBJ.updateMatrix();
        wakeRef.current.setMatrixAt(wakeIdx++, CHILD_OBJ.matrix);
      }
    });

    navalFleet.submarines.forEach((sb, i) => {
      const g = subRefs.current[i];
      if (g) {
        const fast = sb.speed > 90;
        const phase = t * (fast ? 3.2 : 1.0) + i * 1.3;
        const bob = Math.sin(phase) * (fast ? 0.12 : 0.22);
        const roll = Math.sin(phase * 0.7) * 0.016;
        const pitch = Math.cos(phase * 0.6) * (fast ? 0.008 : 0.014);
        g.position.set(sb.x, sb.y + bob, sb.z);
        g.rotation.set(pitch, sb.yaw, roll, "YXZ");
      }

      if (wakeRef.current) {
        const wx = sb.x + Math.sin(sb.yaw) * 20;
        const wz = sb.z + Math.cos(sb.yaw) * 20;
        const len = 14 + Math.min(sb.speed, NAVAL_SUBSONIC_SPEED) * 0.06;
        CHILD_OBJ.position.set(wx, 0.06, wz);
        CHILD_OBJ.rotation.set(-Math.PI / 2, 0, sb.yaw, "YXZ");
        CHILD_OBJ.scale.set(sb.speed > 90 ? 7.5 : 5, len, 1);
        CHILD_OBJ.updateMatrix();
        wakeRef.current.setMatrixAt(wakeIdx++, CHILD_OBJ.matrix);
      }
    });

    if (wakeRef.current) {
      wakeRef.current.count = wakeIdx;
      wakeRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <ModelBoundary fallback={<OrganicIslandsFallback />}>
        <Suspense fallback={<OrganicIslandsFallback />}>
          <OrganicIslandsMesh />
        </Suspense>
      </ModelBoundary>

      <Suspense fallback={null}>
        <InstancedCoastBoulders />
        <InstancedCoconutTrees />
        <InstancedMooredShips />
      </Suspense>
      <InstancedBeachLoungers />

      {/* Single batched draw call for all moving ship, sub & hydrofoil wakes */}
      <instancedMesh ref={wakeRef} args={[undefined, undefined, Math.max(1, totalWakes)]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.3} depthWrite={false} />
      </instancedMesh>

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

      {/* Moving Luxury Liners + Escort Corvettes */}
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
        </group>
      ))}

    </group>
  );
}
