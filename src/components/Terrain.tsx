import { useFrame, useLoader } from "@react-three/fiber";
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { MEGA_WORLD, type MegaTerrain } from "../lib/mega";
import { BACKROOMS_WORLD } from "../lib/backrooms";
import { runtime } from "../lib/runtime";
import type { MapId } from "../lib/naval";
import { SKY_DECK_Y } from "../lib/sky";
import { LAMPS, MAP_SIZE, NEON, OBSTACLES, TREES, type Box } from "../lib/world";
import {
  makeBackroomsCarpetTexture,
  makeBackroomsWallBumpTexture,
  makeBackroomsWallTexture,
  makeConcreteTexture,
  makeGroundTexture,
  makeSurfaceBumpTexture,
  makeWaterColorTexture,
  makeWaterNormalTexture,
  makeWindowTexture,
} from "../lib/textures";
import { useGameStore } from "../store/useGameStore";

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

class AssetBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state: { failed: boolean } = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function NavalWaterFallback() {
  const colorMap = useMemo(() => makeWaterColorTexture(), []);
  const normalMap = useMemo(() => makeWaterNormalTexture(), []);
  useEffect(() => () => {
    colorMap.dispose();
    normalMap.dispose();
  }, [colorMap, normalMap]);

  useFrame((_, dt) => {
    normalMap.offset.x = (normalMap.offset.x + dt * 0.028) % 1;
    normalMap.offset.y = (normalMap.offset.y + dt * 0.018) % 1;
    colorMap.offset.x = (colorMap.offset.x - dt * 0.01) % 1;
    colorMap.offset.y = (colorMap.offset.y + dt * 0.012) % 1;
  });

  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0}>
      <planeGeometry args={[6000, 6000]} />
      <meshStandardMaterial
        map={colorMap}
        normalMap={normalMap}
        normalScale={new THREE.Vector2(0.32, 0.32)}
        color="#bae6fd"
        emissive="#38bdf8"
        emissiveIntensity={0.34}
        roughness={0.28}
        metalness={0.04}
      />
    </mesh>
  );
}

/** Single-pass bright tropical ocean using waternormals.jpg + sunlit aqua tint without dark spots. */
function FastTexturedOcean() {
  const rawNormals = useLoader(THREE.TextureLoader, "/textures/waternormals.jpg");
  const colorMap = useMemo(() => makeWaterColorTexture(), []);

  const normalMap = useMemo(() => {
    const n = rawNormals.clone();
    n.wrapS = THREE.RepeatWrapping;
    n.wrapT = THREE.RepeatWrapping;
    n.repeat.set(130, 130);
    n.needsUpdate = true;
    return n;
  }, [rawNormals]);

  useEffect(() => () => {
    normalMap.dispose();
    colorMap.dispose();
  }, [normalMap, colorMap]);

  useFrame((_, dt) => {
    normalMap.offset.x = (normalMap.offset.x + dt * 0.024) % 1;
    normalMap.offset.y = (normalMap.offset.y + dt * 0.016) % 1;
    colorMap.offset.x = (colorMap.offset.x - dt * 0.008) % 1;
    colorMap.offset.y = (colorMap.offset.y + dt * 0.01) % 1;
  });

  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0}>
      <planeGeometry args={[6000, 6000]} />
      <meshStandardMaterial
        map={colorMap}
        normalMap={normalMap}
        normalScale={new THREE.Vector2(0.34, 0.34)}
        color="#bae6fd"
        emissive="#38bdf8"
        emissiveIntensity={0.34}
        roughness={0.28}
        metalness={0.04}
        envMapIntensity={1.0}
      />
    </mesh>
  );
}

export function Ground() {
  const mapId = useGameStore((s) => s.mapId);
  const battleMode = useGameStore((s) => s.battleMode);
  const amongUsMap = useGameStore((s) => s.amongUsMap);
  const tex = useMemo(() => {
    const t = makeGroundTexture();
    t.repeat.set(160, 160);
    return t;
  }, []);
  const roadBump = useMemo(() => makeSurfaceBumpTexture(160, 4), []);
  const carpetTex = useMemo(() => makeBackroomsCarpetTexture(), []);
  const carpetBump = useMemo(() => makeSurfaceBumpTexture(90, 4), []);
  useEffect(() => () => {
    tex.dispose();
    roadBump.dispose();
    carpetTex.dispose();
    carpetBump.dispose();
  }, [tex, roadBump, carpetTex, carpetBump]);

  if (mapId === "naval") {
    return (
      <AssetBoundary fallback={<NavalWaterFallback />}>
        <Suspense fallback={<NavalWaterFallback />}>
          <FastTexturedOcean />
        </Suspense>
      </AssetBoundary>
    );
  }

  if (mapId === "backrooms") {
    return (
      <group>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[MAP_SIZE + 40, MAP_SIZE + 40]} />
          <meshStandardMaterial map={carpetTex} bumpMap={carpetBump} bumpScale={0.06} color="#f5e9b5" roughness={0.93} metalness={0.02} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.6}>
          <planeGeometry args={[6000, 6000]} />
          <meshStandardMaterial color="#1f1c12" roughness={0.9} metalness={0.05} />
        </mesh>
      </group>
    );
  }

  if (mapId === "mega") {
    return (
      <AssetBoundary fallback={<MegaGroundPlain />}>
        <Suspense fallback={<MegaGroundPlain />}>
          <MegaGroundTextured />
        </Suspense>
      </AssetBoundary>
    );
  }

  if (battleMode === "amongus" && amongUsMap === "skeld") {
    return (
      <mesh rotation-x={-Math.PI / 2} position-y={-2}>
        <planeGeometry args={[1800, 1800]} />
        <meshBasicMaterial color="#020617" />
      </mesh>
    );
  }

  if (mapId === "sky") {
    return (
      <AssetBoundary fallback={<SkyGroundPlain />}>
        <Suspense fallback={<SkyGroundPlain />}>
          <SkyGroundTextured />
        </Suspense>
      </AssetBoundary>
    );
  }

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[MAP_SIZE + 40, MAP_SIZE + 40]} />
        <meshStandardMaterial map={tex} bumpMap={roadBump} bumpScale={0.05} color="#9aa0b4" roughness={0.5} metalness={0.22} />
      </mesh>
      {/* sea around the island */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.6}>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#0b1330" roughness={0.14} metalness={0.72} />
      </mesh>
    </group>
  );
}

const MEGA_EULER = new THREE.Euler();

function buildMegaTerrainGeo(terrain: MegaTerrain): THREE.BufferGeometry {
  const { cols, half, step, heights, biome, surface } = terrain;
  const vertCount = cols * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const cGrassA = new THREE.Color("#446c3d");
  const cGrassB = new THREE.Color("#5b7d48");
  const cVolcano = new THREE.Color("#1f1d1b");
  const cEmber = new THREE.Color("#7c2d12");
  const cMoonA = new THREE.Color("#9ca3af");
  const cMoonB = new THREE.Color("#64748b");
  const cAlpineSnow = new THREE.Color("#f1f5f9");
  const cAlpineRock = new THREE.Color("#7c8ba1");
  const cDesertA = new THREE.Color("#c2591b");
  const cDesertB = new THREE.Color("#e09145");
  const cVenice = new THREE.Color("#cbd5e1");
  const cSeabed = new THREE.Color("#0f293a");
  const cRoad = new THREE.Color("#272c38");
  const cRoadStripe = new THREE.Color("#94a3b8");
  const col = new THREE.Color();

  for (let iz = 0; iz < cols; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix < cols; ix++) {
      const x = -half + ix * step;
      const i = iz * cols + ix;
      const h = heights[i]!;
      const b = biome[i]!;
      const surf = surface[i]!;

      positions[i * 3] = x;
      positions[i * 3 + 1] = h;
      positions[i * 3 + 2] = z;
      uvs[i * 2] = x / 28;
      uvs[i * 2 + 1] = z / 28;

      const patch = 0.5 + 0.5 * Math.sin(x * 0.017 + z * 0.013);
      if (surf === 3 || surf === 2) {
        col.copy(cSeabed);
      } else if (b === 1) {
        const rimGlow = Math.max(0, 1 - Math.abs(Math.hypot(x, z) - 365) / 80);
        col.copy(cVolcano).lerp(cEmber, rimGlow * 0.65);
      } else if (b === 2) {
        const t = THREE.MathUtils.clamp((h + 2) / 10, 0, 1);
        col.copy(cMoonB).lerp(cMoonA, t);
      } else if (b === 3) {
        const snowMix = THREE.MathUtils.clamp((h - 3.5) / 12, 0, 1);
        col.copy(cAlpineRock).lerp(cAlpineSnow, 0.45 + snowMix * 0.55);
      } else if (b === 4) {
        const strata = 0.5 + 0.5 * Math.sin(h * 0.9 + patch * 1.4);
        col.copy(cDesertA).lerp(cDesertB, strata * 0.8);
      } else if (b === 5) {
        col.copy(cVenice).offsetHSL(0, 0, (patch - 0.5) * 0.08);
      } else if (b === 6) {
        const nearLine = Math.abs(x) < 11 || Math.abs(z) < 11 || Math.abs(Math.abs(x) - 1450) < 11 || Math.abs(Math.abs(z) - 1450) < 11;
        col.copy(cRoad).lerp(cRoadStripe, nearLine ? 0.14 : 0);
      } else {
        const t = THREE.MathUtils.clamp((h - 0.5) / 5.5, 0, 1);
        col.copy(cGrassA).lerp(cGrassB, t * 0.7 + patch * 0.3);
      }

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
  }

  const indices: number[] = [];
  for (let iz = 0; iz < cols - 1; iz++) {
    for (let ix = 0; ix < cols - 1; ix++) {
      const i00 = iz * cols + ix;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;
      const h00 = heights[i00]!;
      const h10 = heights[i10]!;
      const h01 = heights[i01]!;
      const h11 = heights[i11]!;
      if (Math.abs(h00 - h11) <= Math.abs(h10 - h01)) {
        indices.push(i00, i01, i11, i00, i11, i10);
      } else {
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Swirling procedural molten magma shader sitting 2.25m above the recessed caldera pit (zero z-fighting). */
function MegaLavaPool() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWp;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWp = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vWp;
          float n2(vec2 p) {
            return sin(p.x) * cos(p.y) + 0.5 * sin(p.x * 2.13 + p.y * 1.7) + 0.25 * cos(p.x * 4.1 - p.y * 3.7);
          }
          void main() {
            vec2 p = vWp.xz * 0.032;
            float v1 = n2(p + vec2(uTime * 0.16, -uTime * 0.11));
            float v2 = n2(p * 1.65 - vec2(uTime * 0.12, uTime * 0.19));
            float heat = smoothstep(-0.9, 1.15, v1 + v2 * 0.65);
            vec3 crust = vec3(0.16, 0.03, 0.01);
            vec3 red = vec3(0.95, 0.22, 0.02);
            vec3 gold = vec3(1.0, 0.72, 0.12);
            vec3 col = mix(crust, red, smoothstep(0.18, 0.58, heat));
            col = mix(col, gold, smoothstep(0.64, 0.98, heat));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => {
    mat.uniforms.uTime!.value += dt;
  });

  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.15, 0]} material={mat}>
      <circleGeometry args={[375, 64]} />
    </mesh>
  );
}

function MegaWaterAndIce() {
  return (
    <>
      <MegaLavaPool />
      {/* Frozen Mirror Lake translucent walkable ice sheet (2.45m above carved bed) */}
      <mesh rotation-x={-Math.PI / 2} position={[1320, 0.25, -1240]} scale={[205, 155, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.2} roughness={0.14} metalness={0.25} />
      </mesh>
      {/* Flooded Cyber-Venice canal lagoon water (2.4m above seabed) */}
      <mesh rotation-x={-Math.PI / 2} position={[1520, 0.0, 1520]}>
        <planeGeometry args={[1960, 1960]} />
        <meshStandardMaterial color="#0284c7" emissive="#0ea5e9" emissiveIntensity={0.22} roughness={0.22} metalness={0.18} />
      </mesh>
      {/* Desert Canyon Mega Dam turquoise reservoir */}
      <mesh rotation-x={-Math.PI / 2} position={[-1450, 0.45, 965]}>
        <planeGeometry args={[480, 410]} />
        <meshStandardMaterial color="#0369a1" emissive="#38bdf8" emissiveIntensity={0.2} roughness={0.24} metalness={0.15} />
      </mesh>
      {/* Dark abyssal skirt outside 5x5 km arena perimeter */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -3.5, 0]}>
        <planeGeometry args={[8000, 8000]} />
        <meshStandardMaterial color="#090d16" roughness={0.9} />
      </mesh>
    </>
  );
}

function MegaGroundPlain() {
  const geo = useMemo(() => buildMegaTerrainGeo(MEGA_WORLD.terrain), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors roughness={0.92} metalness={0.04} />
      </mesh>
      <MegaWaterAndIce />
    </group>
  );
}

function MegaGroundTextured() {
  const rawConcrete = useLoader(THREE.TextureLoader, "/textures/concrete.jpg");
  const detailMap = useMemo(() => prepStaticTex(rawConcrete, 1), [rawConcrete]);
  const geo = useMemo(() => buildMegaTerrainGeo(MEGA_WORLD.terrain), []);
  useEffect(() => () => {
    detailMap.dispose();
    geo.dispose();
  }, [detailMap, geo]);
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial map={detailMap} vertexColors roughness={0.9} metalness={0.04} />
      </mesh>
      <MegaWaterAndIce />
    </group>
  );
}

function populateBoxInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: Box[], tintOffset = false) {
  const mesh = ref.current;
  if (!mesh) return;
  const maxN = mesh.instanceMatrix.count;
  const count = Math.min(items.length, maxN);
  for (let i = 0; i < count; i++) {
    const b = items[i]!;
    M.compose(P.set(b.x, b.y0 + b.h / 2, b.z), Q.identity(), S.set(b.w, b.h, b.d));
    mesh.setMatrixAt(i, M);
    C.set(b.color);
    if (tintOffset) C.offsetHSL(0, 0, 0.1);
    mesh.setColorAt(i, C);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function prepStaticTex(src: THREE.Texture, repeat: number, srgb = true) {
  const c = src.clone();
  c.wrapS = THREE.RepeatWrapping;
  c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(repeat, repeat);
  if (srgb) c.colorSpace = THREE.SRGBColorSpace;
  c.needsUpdate = true;
  return c;
}

/** Lightweight volumetric 3D cloud banks + orbiting space shards under/around Orbital Sky Citadel. */
function SkyCloudsAndShards() {
  const cloudRef = useRef<THREE.InstancedMesh>(null);
  const shardRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const clouds: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    for (let i = 0; i < 84; i++) {
      const ang = i * 2.3999632;
      const rad = 110 + ((i * 197) % 1050);
      clouds.push({
        x: Math.cos(ang) * rad,
        y: -1.8 + ((i * 17) % 8),
        z: Math.sin(ang) * rad,
        sx: 38 + ((i * 23) % 55),
        sy: 5 + ((i * 7) % 8),
        sz: 28 + ((i * 31) % 46),
        ry: (i * 0.7) % Math.PI,
      });
    }
    const shards: { x: number; y: number; z: number; s: number; rx: number; ry: number; col: string }[] = [];
    const cols = ["#475569", "#64748b", "#38bdf8", "#818cf8"];
    for (let i = 0; i < 44; i++) {
      const ang = i * 2.3999632 + 0.5;
      const rad = 260 + ((i * 173) % 620);
      shards.push({
        x: Math.cos(ang) * rad,
        y: 8 + ((i * 13) % 34),
        z: Math.sin(ang) * rad,
        s: 3.5 + (i % 5) * 1.4,
        rx: (i * 0.5) % 3,
        ry: (i * 0.9) % 6,
        col: cols[i % cols.length]!,
      });
    }
    return { clouds, shards };
  }, []);

  useLayoutEffect(() => {
    seeds.clouds.forEach((c, i) => {
      Q.setFromAxisAngle(UP, c.ry);
      M.compose(P.set(c.x, c.y, c.z), Q, S.set(c.sx, c.sy, c.sz));
      cloudRef.current?.setMatrixAt(i, M);
    });
    if (cloudRef.current) {
      cloudRef.current.instanceMatrix.needsUpdate = true;
      cloudRef.current.computeBoundingSphere();
    }
    seeds.shards.forEach((sh, i) => {
      MEGA_EULER.set(sh.rx, sh.ry, 0.2);
      Q.setFromEuler(MEGA_EULER);
      M.compose(P.set(sh.x, sh.y, sh.z), Q, S.set(sh.s, sh.s * 1.4, sh.s));
      shardRef.current?.setMatrixAt(i, M);
      shardRef.current?.setColorAt(i, C.set(sh.col));
    });
    if (shardRef.current) {
      shardRef.current.instanceMatrix.needsUpdate = true;
      if (shardRef.current.instanceColor) shardRef.current.instanceColor.needsUpdate = true;
      shardRef.current.computeBoundingSphere();
    }
  }, [seeds]);

  return (
    <group>
      <instancedMesh ref={cloudRef} args={[undefined, undefined, seeds.clouds.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#cbd5e1" emissive="#1e3a8a" emissiveIntensity={0.22} roughness={0.95} transparent opacity={0.78} />
      </instancedMesh>
      <instancedMesh ref={shardRef} args={[undefined, undefined, seeds.shards.length]} frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.45} metalness={0.4} flatShading />
      </instancedMesh>
    </group>
  );
}

function SkyGroundPlain() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-2.8} receiveShadow>
        <planeGeometry args={[6400, 6400]} />
        <meshStandardMaterial color="#cbd5e1" emissive="#1e3a8a" emissiveIntensity={0.3} roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.6}>
        <planeGeometry args={[5200, 5200]} />
        <meshBasicMaterial color="#93c5fd" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <SkyCloudsAndShards />
    </group>
  );
}

function SkyGroundTextured() {
  const rawNormals = useLoader(THREE.TextureLoader, "/textures/waternormals.jpg");
  const cloudColor = useMemo(() => makeWaterColorTexture(), []);
  const cloudNormals = useMemo(() => {
    const n = rawNormals.clone();
    n.wrapS = THREE.RepeatWrapping;
    n.wrapT = THREE.RepeatWrapping;
    n.repeat.set(90, 90);
    n.needsUpdate = true;
    return n;
  }, [rawNormals]);

  useEffect(() => () => {
    cloudNormals.dispose();
    cloudColor.dispose();
  }, [cloudNormals, cloudColor]);

  useFrame((_, dt) => {
    cloudNormals.offset.x = (cloudNormals.offset.x + dt * 0.012) % 1;
    cloudNormals.offset.y = (cloudNormals.offset.y + dt * 0.008) % 1;
    cloudColor.offset.x = (cloudColor.offset.x - dt * 0.006) % 1;
  });

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-2.8} receiveShadow>
        <planeGeometry args={[6400, 6400]} />
        <meshStandardMaterial
          map={cloudColor}
          normalMap={cloudNormals}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          color="#e2e8f0"
          emissive="#1e40af"
          emissiveIntensity={0.32}
          roughness={0.86}
          metalness={0.06}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.6}>
        <planeGeometry args={[5200, 5200]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.14} depthWrite={false} />
      </mesh>
      <SkyCloudsAndShards />
    </group>
  );
}

/** Realistic static-textured instanced world geometry for Archipelago and Orbital Sky Citadel. */
function NavalTexturedStructures({ mapId = "naval" }: { mapId?: "naval" | "sky" }) {
  const isSky = mapId === "sky";
  const [rawSand, rawGrass, rawRock, rawWood, rawWoodBump, rawMetal, rawConcrete] = useLoader(THREE.TextureLoader, [
    "/textures/sand.jpg",
    "/textures/grass.jpg",
    "/textures/rock.jpg",
    "/textures/wood.jpg",
    "/textures/wood_bump.jpg",
    "/textures/metal.jpg",
    "/textures/concrete.jpg",
  ]);
  const windows = useMemo(() => makeWindowTexture(), []);

  const mats = useMemo(() => ({
    sand: prepStaticTex(rawSand!, 3),
    grass: prepStaticTex(rawGrass!, 3),
    rock: prepStaticTex(rawRock!, 2),
    wood: prepStaticTex(rawWood!, 2),
    woodBump: prepStaticTex(rawWoodBump!, 2, false),
    metal: prepStaticTex(rawMetal!, 2),
    concrete: prepStaticTex(rawConcrete!, 3),
  }), [rawSand, rawGrass, rawRock, rawWood, rawWoodBump, rawMetal, rawConcrete]);

  useEffect(() => () => {
    windows.dispose();
    Object.values(mats).forEach((t) => t.dispose());
  }, [windows, mats]);

  const groups = useMemo(() => {
    const visible = OBSTACLES.filter((b) => b.visual !== false);
    const sand: Box[] = [];
    const grass: Box[] = [];
    const wood: Box[] = [];
    const metal: Box[] = [];
    const concrete: Box[] = [];
    const rock: Box[] = [];
    const tower: Box[] = [];

    for (const b of visible) {
      if (b.kind === "tower") tower.push(b);
      else if (b.kind === "rock" || b.mat === "rock") rock.push(b);
      else if (b.mat === "sand") sand.push(b);
      else if (b.mat === "grass") grass.push(b);
      else if (b.mat === "wood") wood.push(b);
      else if (b.mat === "metal") metal.push(b);
      else concrete.push(b);
    }
    return { sand, grass, wood, metal, concrete, rock, tower };
  }, []);

  const sandRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const woodRef = useRef<THREE.InstancedMesh>(null);
  const metalRef = useRef<THREE.InstancedMesh>(null);
  const concreteRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const towerRef = useRef<THREE.InstancedMesh>(null);
  const neonRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownRef = useRef<THREE.InstancedMesh>(null);
  const lampRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const syncedVersion = useRef(-1);

  const skyTrees = useMemo(() => {
    if (!isSky) return [];
    const pts: [number, number, number][] = [
      [-165, -205, 1.1], [-205, -165, 1.25], [-165, -165, 0.95], [-205, -205, 1.15],
      [-165, 205, 1.1], [-205, 165, 1.2], [-165, 165, 0.9], [-205, 205, 1.05],
      [332, -332, 1.2], [388, -332, 1.1], [332, -388, 1.15], [388, -388, 1.25],
      [250, -515, 1.1], [545, -230, 1.15],
    ];
    return pts;
  }, [isSky]);

  const syncNavalInstances = () => {
    const sand: Box[] = [];
    const grass: Box[] = [];
    const wood: Box[] = [];
    const metal: Box[] = [];
    const concrete: Box[] = [];
    const rock: Box[] = [];
    const tower: Box[] = [];
    for (const b of OBSTACLES) {
      if (b.visual === false) continue;
      if (b.kind === "tower") tower.push(b);
      else if (b.kind === "rock" || b.mat === "rock") rock.push(b);
      else if (b.mat === "sand") sand.push(b);
      else if (b.mat === "grass") grass.push(b);
      else if (b.mat === "wood") wood.push(b);
      else if (b.mat === "metal") metal.push(b);
      else concrete.push(b);
    }
    populateBoxInstances(sandRef, sand);
    populateBoxInstances(grassRef, grass);
    populateBoxInstances(woodRef, wood);
    populateBoxInstances(metalRef, metal);
    populateBoxInstances(concreteRef, concrete);
    populateBoxInstances(rockRef, rock);
    populateBoxInstances(towerRef, tower, true);
  };

  useFrame(() => {
    if (syncedVersion.current === runtime.worldVersion) return;
    syncedVersion.current = runtime.worldVersion;
    syncNavalInstances();
  });

  useLayoutEffect(() => {
    syncedVersion.current = runtime.worldVersion;
    populateBoxInstances(sandRef, groups.sand);
    populateBoxInstances(grassRef, groups.grass);
    populateBoxInstances(woodRef, groups.wood);
    populateBoxInstances(metalRef, groups.metal);
    populateBoxInstances(concreteRef, groups.concrete);
    populateBoxInstances(rockRef, groups.rock);
    populateBoxInstances(towerRef, groups.tower, true);

    LAMPS.forEach((l, i) => {
      M.compose(P.set(l.x, (isSky ? SKY_DECK_Y : 3) + 3.5, l.z), Q.identity(), S.set(1, 1, 1));
      lampRef.current?.setMatrixAt(i, M);
      M.compose(P.set(l.x, (isSky ? SKY_DECK_Y : 3) + 7.1, l.z), Q.identity(), S.set(1, 1, 1));
      bulbRef.current?.setMatrixAt(i, M);
    });
    for (const r of [lampRef, bulbRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
    if (isSky && neonRef.current) {
      NEON.forEach((n, i) => {
        M.compose(P.set(n.x, n.y, n.z), Q.identity(), S.set(n.w, n.h, n.d));
        neonRef.current?.setMatrixAt(i, M);
        neonRef.current?.setColorAt(i, C.set(n.color).multiplyScalar(2.4));
      });
      neonRef.current.instanceMatrix.needsUpdate = true;
      if (neonRef.current.instanceColor) neonRef.current.instanceColor.needsUpdate = true;
      neonRef.current.computeBoundingSphere();
    }
    if (isSky && skyTrees.length > 0) {
      skyTrees.forEach(([x, z, s], i) => {
        const ty = SKY_DECK_Y + (Math.abs(x) === 250 || Math.abs(x) === 545 ? 6 : 0.7);
        M.compose(P.set(x, ty + 1.7 * s, z), Q.identity(), S.set(s, s, s));
        treeTrunkRef.current?.setMatrixAt(i, M);
        M.compose(P.set(x, ty + 4.5 * s, z), Q.setFromAxisAngle(UP, i), S.set(s, s, s));
        treeCrownRef.current?.setMatrixAt(i, M);
        treeCrownRef.current?.setColorAt(i, C.set(i % 2 === 0 ? "#10b981" : "#34d399"));
      });
      for (const r of [treeTrunkRef, treeCrownRef]) {
        if (!r.current) continue;
        r.current.instanceMatrix.needsUpdate = true;
        if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
        r.current.computeBoundingSphere();
      }
    }
  }, [groups, isSky, skyTrees]);

  return (
    <group>
      {groups.sand.length > 0 && (
        <instancedMesh ref={sandRef} args={[undefined, undefined, groups.sand.length + 256]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={mats.sand} roughness={0.92} metalness={0.02} />
        </instancedMesh>
      )}
      {groups.grass.length > 0 && (
        <instancedMesh ref={grassRef} args={[undefined, undefined, groups.grass.length + 256]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={mats.grass} roughness={0.86} metalness={0.04} />
        </instancedMesh>
      )}
      {groups.wood.length > 0 && (
        <instancedMesh ref={woodRef} args={[undefined, undefined, groups.wood.length + 256]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={mats.wood} bumpMap={mats.woodBump} bumpScale={0.06} roughness={0.8} />
        </instancedMesh>
      )}
      {groups.metal.length > 0 && (
        <instancedMesh ref={metalRef} args={[undefined, undefined, groups.metal.length + 256]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={mats.metal} roughness={isSky ? 0.36 : 0.48} metalness={isSky ? 0.52 : 0.35} />
        </instancedMesh>
      )}
      {groups.concrete.length > 0 && (
        <instancedMesh ref={concreteRef} args={[undefined, undefined, groups.concrete.length + 256]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={mats.concrete} roughness={isSky ? 0.65 : 0.85} metalness={isSky ? 0.14 : 0.02} />
        </instancedMesh>
      )}
      {groups.rock.length > 0 && (
        <instancedMesh ref={rockRef} args={[undefined, undefined, groups.rock.length + 128]} frustumCulled={false}>
          {isSky ? <dodecahedronGeometry args={[0.7, 0]} /> : <boxGeometry />}
          <meshStandardMaterial map={mats.rock} roughness={isSky ? 0.35 : 0.95} metalness={isSky ? 0.35 : 0} />
        </instancedMesh>
      )}
      {groups.tower.length > 0 && (
        <instancedMesh ref={towerRef} args={[undefined, undefined, groups.tower.length + 128]} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial
            map={windows}
            emissiveMap={windows}
            emissive={isSky ? "#38bdf8" : "#b7d5e8"}
            emissiveIntensity={isSky ? 0.72 : 0.2}
            roughness={0.34}
            metalness={0.48}
          />
        </instancedMesh>
      )}
      {isSky && NEON.length > 0 && (
        <instancedMesh ref={neonRef} args={[undefined, undefined, NEON.length]}>
          <boxGeometry />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
      {isSky && skyTrees.length > 0 && (
        <group>
          <instancedMesh ref={treeTrunkRef} args={[undefined, undefined, skyTrees.length]}>
            <cylinderGeometry args={[0.24, 0.36, 3.4, 6]} />
            <meshStandardMaterial color="#78502e" roughness={0.95} />
          </instancedMesh>
          <instancedMesh ref={treeCrownRef} args={[undefined, undefined, skyTrees.length]}>
            <coneGeometry args={[2.0, 4.6, 6]} />
            <meshStandardMaterial roughness={0.85} flatShading />
          </instancedMesh>
        </group>
      )}
      {LAMPS.length > 0 && (
        <>
          <instancedMesh ref={lampRef} args={[undefined, undefined, LAMPS.length]}>
            <cylinderGeometry args={[0.08, 0.12, 7, 6]} />
            <meshStandardMaterial color="#222733" />
          </instancedMesh>
          <instancedMesh ref={bulbRef} args={[undefined, undefined, LAMPS.length]}>
            <sphereGeometry args={[0.3, 8, 8]} />
            <meshBasicMaterial color={[3, 2.4, 1.6]} toneMapped={false} />
          </instancedMesh>
        </>
      )}
      <Chests />
    </group>
  );
}

function ProceduralStructures({ mapId }: { mapId: MapId }) {
  const concrete = useMemo(() => makeConcreteTexture(), []);
  const concreteBump = useMemo(() => makeSurfaceBumpTexture(1, 4), []);
  const windows = useMemo(() => makeWindowTexture(), []);
  const backroomsWall = useMemo(() => makeBackroomsWallTexture(), []);
  const backroomsWallBump = useMemo(() => makeBackroomsWallBumpTexture(), []);
  useEffect(() => () => {
    concrete.dispose();
    concreteBump.dispose();
    windows.dispose();
    backroomsWall.dispose();
    backroomsWallBump.dispose();
  }, [concrete, concreteBump, windows, backroomsWall, backroomsWallBump]);
  const backrooms = mapId === "backrooms";
  const mega = mapId === "mega";
  const sky = mapId === "sky";
  const useDecks = backrooms || mega || sky;
  const solids = useMemo(() => OBSTACLES.filter((b) => b.visual !== false && b.kind !== "rock" && b.kind !== "tower" && (!useDecks || (b.kind !== "floor" && b.kind !== "step"))), [mapId, useDecks]);
  const decks = useMemo(() => (useDecks ? OBSTACLES.filter((b) => b.visual !== false && (b.kind === "floor" || b.kind === "step")) : []), [mapId, useDecks]);
  const towers = useMemo(() => OBSTACLES.filter((b) => b.visual !== false && b.kind === "tower"), [mapId]);
  const rocks = useMemo(() => OBSTACLES.filter((b) => b.visual !== false && b.kind === "rock"), [mapId]);
  const solidRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const hatchRef = useRef<THREE.InstancedMesh>(null);
  const towerRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const neonRef = useRef<THREE.InstancedMesh>(null);
  const lampRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const syncedVersion = useRef(-1);

  const syncWorldMeshes = (sList: Box[], dList: Box[], tList: Box[], rList: Box[]) => {
    populateBoxInstances(solidRef, sList);
    if (useDecks) populateBoxInstances(deckRef, dList);
    populateBoxInstances(towerRef, tList, !backrooms);
    if (rockRef.current) {
      const rCount = Math.min(rList.length, rockRef.current.instanceMatrix.count);
      for (let i = 0; i < rCount; i++) {
        const b = rList[i]!;
        if (mapId === "naval") {
          M.compose(P.set(b.x, b.y0 + b.h / 2, b.z), Q.identity(), S.set(b.w, b.h, b.d));
          rockRef.current.setMatrixAt(i, M);
          rockRef.current.setColorAt(i, C.set(b.color));
        } else if (mega || sky) {
          MEGA_EULER.set((i * 0.71) % 3.14, (i * 1.13) % 6.28, (i * 0.43) % 3.14);
          Q.setFromEuler(MEGA_EULER);
          M.compose(P.set(b.x, b.y0 + b.h * 0.42, b.z), Q, S.set(b.w * 0.56, b.h * 0.62, b.d * 0.56));
          rockRef.current.setMatrixAt(i, M);
          rockRef.current.setColorAt(i, C.set(b.color));
        } else {
          M.compose(P.set(b.x, b.y0 + b.h * 0.35, b.z), Q.setFromAxisAngle(UP, i), S.set(b.w * 0.6, b.h * 0.7, b.d * 0.6));
          rockRef.current.setMatrixAt(i, M);
        }
      }
      rockRef.current.count = rCount;
      rockRef.current.instanceMatrix.needsUpdate = true;
      if (rockRef.current.instanceColor) rockRef.current.instanceColor.needsUpdate = true;
      rockRef.current.computeBoundingSphere();
    }
  };

  useFrame(() => {
    if (syncedVersion.current === runtime.worldVersion) return;
    syncedVersion.current = runtime.worldVersion;
    const sList: Box[] = [];
    const dList: Box[] = [];
    const tList: Box[] = [];
    const rList: Box[] = [];
    for (const b of OBSTACLES) {
      if (b.visual === false) continue;
      if (b.kind === "tower") tList.push(b);
      else if (b.kind === "rock") rList.push(b);
      else if (useDecks && (b.kind === "floor" || b.kind === "step")) dList.push(b);
      else sList.push(b);
    }
    syncWorldMeshes(sList, dList, tList, rList);
  });

  useLayoutEffect(() => {
    syncedVersion.current = runtime.worldVersion;
    syncWorldMeshes(solids, decks, towers, rocks);
    if (backrooms && hatchRef.current) {
      BACKROOMS_WORLD.hatches.forEach((h, i) => {
        // Open hinged trapdoor / roof hatch tilted upward (~72 deg) above stair openings
        Q.setFromEuler(new THREE.Euler(0, h.rotY, 1.15, "YXZ"));
        P.set(h.x, h.y + h.w * 0.44, h.z);
        S.set(h.w, 0.14, h.d);
        M.compose(P, Q, S);
        hatchRef.current?.setMatrixAt(i, M);
        C.set(h.roof ? "#eab308" : "#9c7234");
        hatchRef.current?.setColorAt(i, C);
      });
      hatchRef.current.instanceMatrix.needsUpdate = true;
      if (hatchRef.current.instanceColor) hatchRef.current.instanceColor.needsUpdate = true;
      hatchRef.current.computeBoundingSphere();
    }
    NEON.forEach((n, i) => {
      M.compose(P.set(n.x, n.y, n.z), Q.identity(), S.set(n.w, n.h, n.d));
      neonRef.current?.setMatrixAt(i, M);
      neonRef.current?.setColorAt(i, C.set(n.color).multiplyScalar(2.2));
    });
    LAMPS.forEach((l, i) => {
      const baseY = mapId === "naval" ? 3 : sky ? 18 : 0;
      M.compose(P.set(l.x, baseY + 3.5, l.z), Q.identity(), S.set(1, 1, 1));
      lampRef.current?.setMatrixAt(i, M);
      M.compose(P.set(l.x, baseY + 7.1, l.z), Q.identity(), S.set(1, 1, 1));
      bulbRef.current?.setMatrixAt(i, M);
    });
    for (const r of [neonRef, lampRef, bulbRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [solids, decks, towers, rocks, mapId, backrooms, sky, useDecks]);

  return (
    <group>
      <instancedMesh ref={solidRef} args={[undefined, undefined, Math.max(1, solids.length + 640)]} castShadow={mapId === "city"} receiveShadow={mapId === "city" || backrooms} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial
          map={backrooms ? backroomsWall : (mega || sky) ? undefined : concrete}
          bumpMap={backrooms ? backroomsWallBump : (mega || sky) ? undefined : concreteBump}
          bumpScale={backrooms ? 0.06 : 0.045}
          roughness={backrooms ? 0.84 : sky ? 0.42 : 0.78}
          metalness={backrooms ? 0.04 : sky ? 0.35 : 0.1}
        />
      </instancedMesh>
      {useDecks && decks.length > 0 && (
        <instancedMesh ref={deckRef} args={[undefined, undefined, Math.max(1, decks.length + 640)]} receiveShadow={backrooms} frustumCulled={false}>
          <boxGeometry />
          <meshStandardMaterial map={(mega || sky) ? undefined : concrete} bumpMap={(mega || sky) ? undefined : concreteBump} bumpScale={0.04} roughness={sky ? 0.45 : 0.82} metalness={sky ? 0.28 : 0.04} />
        </instancedMesh>
      )}
      {backrooms && BACKROOMS_WORLD.hatches.length > 0 && (
        <instancedMesh ref={hatchRef} args={[undefined, undefined, BACKROOMS_WORLD.hatches.length]}>
          <boxGeometry />
          <meshStandardMaterial roughness={0.42} metalness={0.5} />
        </instancedMesh>
      )}
      <instancedMesh ref={towerRef} args={[undefined, undefined, Math.max(1, towers.length + 256)]} castShadow={mapId === "city" || backrooms} receiveShadow={mapId === "city" || backrooms} frustumCulled={false}>
        <boxGeometry />
        {backrooms ? (
          <meshStandardMaterial map={backroomsWall} bumpMap={backroomsWallBump} bumpScale={0.06} roughness={0.82} />
        ) : (
          <meshStandardMaterial
            map={windows}
            emissiveMap={windows}
            emissive={mapId === "naval" ? "#b7d5e8" : "#ffd9a0"}
            emissiveIntensity={mapId === "naval" ? 0.2 : 0.95}
            roughness={0.32}
            metalness={0.5}
          />
        )}
      </instancedMesh>
      {NEON.length > 0 && (
        <instancedMesh ref={neonRef} args={[undefined, undefined, NEON.length]}>
          <boxGeometry />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
      {LAMPS.length > 0 && (
        <>
          <instancedMesh ref={lampRef} args={[undefined, undefined, LAMPS.length]}>
            <cylinderGeometry args={[0.08, 0.12, 7, 6]} />
            <meshStandardMaterial color="#222733" />
          </instancedMesh>
          <instancedMesh ref={bulbRef} args={[undefined, undefined, LAMPS.length]}>
            <sphereGeometry args={[0.3, 8, 8]} />
            <meshBasicMaterial color={[3, 2.4, 1.6]} toneMapped={false} />
          </instancedMesh>
        </>
      )}
      <instancedMesh ref={rockRef} args={[undefined, undefined, Math.max(1, rocks.length + 128)]} castShadow={mapId === "city"} receiveShadow={mapId === "city"}>
        {mapId === "naval" ? <boxGeometry /> : <dodecahedronGeometry args={[1, 0]} />}
        <meshStandardMaterial color={mapId === "naval" || mega || sky ? "#ffffff" : "#565b66"} roughness={sky ? 0.28 : 0.92} metalness={sky ? 0.45 : 0} flatShading={mapId !== "naval"} />
      </instancedMesh>
      {mapId === "city" && <Trees />}
      {mega && <MegaTrees />}
      <Chests />
    </group>
  );
}

export function Structures() {
  const mapId = useGameStore((s) => s.mapId);
  const battleMode = useGameStore((s) => s.battleMode);
  if (battleMode !== "amongus" && (mapId === "naval" || mapId === "sky")) {
    return (
      <AssetBoundary fallback={<ProceduralStructures mapId={mapId} />}>
        <Suspense fallback={<ProceduralStructures mapId={mapId} />}>
          <NavalTexturedStructures mapId={mapId} />
        </Suspense>
      </AssetBoundary>
    );
  }
  return <ProceduralStructures mapId={mapId} />;
}

function MegaTrees() {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  const list = MEGA_WORLD.trees;
  useLayoutEffect(() => {
    list.forEach((t, i) => {
      const cactus = t.kind === "cactus";
      M.compose(
        P.set(t.x, t.y + (cactus ? 1.5 * t.s : 1.7 * t.s), t.z),
        Q.setFromAxisAngle(UP, (i * 0.9) % 6.28),
        S.set(cactus ? t.s * 1.1 : t.s, cactus ? t.s * 1.1 : t.s, cactus ? t.s * 1.1 : t.s),
      );
      trunk.current?.setMatrixAt(i, M);
      trunk.current?.setColorAt(i, C.set(t.kind === "burnt" ? "#292524" : cactus ? "#3f6212" : "#6b4423"));

      const crownScale = t.kind === "burnt" ? 0.01 : cactus ? t.s * 0.65 : t.s * 1.25;
      M.compose(
        P.set(t.x, t.y + (cactus ? 2.6 * t.s : 4.5 * t.s), t.z),
        Q.setFromAxisAngle(UP, (i * 1.4) % 6.28),
        S.set(crownScale, t.kind === "palm" ? crownScale * 0.55 : crownScale, crownScale),
      );
      crown.current?.setMatrixAt(i, M);
      crown.current?.setColorAt(
        i,
        C.set(
          t.kind === "palm"
            ? i % 2 === 0 ? "#16a34a" : "#22c55e"
            : t.kind === "cactus"
              ? "#4d7c0f"
              : i % 3 === 0 ? "#14532d" : i % 3 === 1 ? "#166534" : "#15803d",
        ),
      );
    });
    for (const r of [trunk, crown]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [list]);

  if (!list.length) return null;
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, list.length]}>
        <cylinderGeometry args={[0.24, 0.36, 3.4, 6]} />
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={crown} args={[undefined, undefined, list.length]}>
        <coneGeometry args={[1.9, 4.4, 6]} />
        <meshStandardMaterial roughness={0.92} flatShading />
      </instancedMesh>
    </group>
  );
}

function Trees() {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    TREES.forEach((t, i) => {
      M.compose(P.set(t.x, 1.6 * t.s, t.z), Q.identity(), S.setScalar(t.s));
      trunk.current?.setMatrixAt(i, M);
      M.compose(P.set(t.x, 4.2 * t.s, t.z), Q.setFromAxisAngle(UP, i), S.setScalar(t.s));
      leaves.current?.setMatrixAt(i, M);
      leaves.current?.setColorAt(i, C.set(i % 3 === 0 ? "#1f4d3a" : i % 3 === 1 ? "#24583f" : "#173d33"));
    });
    for (const r of [trunk, leaves]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, []);
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, TREES.length]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 3.2, 6]} />
        <meshStandardMaterial color="#7a5433" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, TREES.length]} castShadow>
        <coneGeometry args={[1.8, 4, 7]} />
        <meshStandardMaterial roughness={1} flatShading />
      </instancedMesh>
    </group>
  );
}

const MAX_CHESTS = 3200;

function Chests() {
  const body = useRef<THREE.InstancedMesh>(null);
  const lid = useRef<THREE.InstancedMesh>(null);
  const version = useRef(-1);

  useFrame(({ clock }) => {
    if (!body.current || !lid.current) return;
    const list = runtime.chests;
    const pulse = 0.35 + Math.sin(clock.elapsedTime * 4) * 0.15;
    (body.current.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
    if (version.current === runtime.chestVersion) return;
    version.current = runtime.chestVersion;
    for (let i = 0; i < MAX_CHESTS; i++) {
      const c = list[i];
      const show = !!c && !c.opened;
      Q.setFromAxisAngle(UP, c?.rot ?? 0);
      M.compose(P.set(c?.x ?? 0, (c?.y ?? 0) + 0.4, c?.z ?? 0), Q, S.set(show ? 1.3 : 0, show ? 0.8 : 0, show ? 0.8 : 0));
      body.current.setMatrixAt(i, M);
      M.compose(P.set(c?.x ?? 0, (c?.y ?? 0) + 0.9, c?.z ?? 0), Q, S.set(show ? 1.36 : 0, show ? 0.25 : 0, show ? 0.86 : 0));
      lid.current.setMatrixAt(i, M);
    }
    body.current.count = lid.current.count = Math.min(MAX_CHESTS, list.length);
    body.current.instanceMatrix.needsUpdate = true;
    lid.current.instanceMatrix.needsUpdate = true;
    body.current.computeBoundingSphere();
    lid.current.computeBoundingSphere();
  });

  return (
    <group>
      <instancedMesh ref={body} args={[undefined, undefined, MAX_CHESTS]} castShadow frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#c98a1b" emissive="#ffb300" emissiveIntensity={0.4} metalness={0.4} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={lid} args={[undefined, undefined, MAX_CHESTS]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#ffd54a" emissive="#ffcc33" emissiveIntensity={0.5} metalness={0.5} roughness={0.3} />
      </instancedMesh>
    </group>
  );
}
