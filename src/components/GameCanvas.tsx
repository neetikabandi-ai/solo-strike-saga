import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, Stars } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { installInput } from "../lib/input";
import type { MapId } from "../lib/naval";
import { initRun, runtime } from "../lib/runtime";
import { useGameStore } from "../store/useGameStore";
import { Bots } from "./Bots";
import { AmongUsScene } from "./AmongUsScene";
import { HUD } from "./HUD";
import { Player } from "./Player";
import { Ground, Structures } from "./Terrain";
import { Tracers } from "./Tracers";
import { BattleBus } from "./BattleBus";
import { ViewModel } from "./ViewModel";
import { AirSupportGunship, AirportAircraft, AmbientVfxMotes, BlackHoleVortexes, BreakableDebris, BusterMechs, CaptureZones, Deployables, Dynamites, EmpPulses, FuelStations, GalactusEyeLasers, GliderAvatar, IronManSuitMesh, KatanaSlashes, LaunchPads, MaglevTrain, MeteorsAndStars, OmegaChests, OmegaCrownWorldItem, PlayerCombatAura, Rockets, ShockwaveRings, SupplyDrops, Tanks, TitanMechWorldEvent, Vehicles, WingmanDrone } from "./Extras";
import { Aircraft, Beacons, Nukes, SkyDreadnought, TransitFleet, VehicleAbilityFx } from "./Fleet";
import { HydrofoilFleet, NavalScene } from "./NavalScene";
import { Zone } from "./Zone";
import { ZoneController } from "./ZoneController";

initRun();

function SkyDome({ mapId }: { mapId: MapId }) {
  const mat = useMemo(() => {
    const zenith =
      mapId === "naval"
        ? new THREE.Color("#0284c7")
        : mapId === "backrooms"
          ? new THREE.Color("#efe5b2")
          : mapId === "mega"
            ? new THREE.Color("#081026")
            : mapId === "sky"
              ? new THREE.Color("#020617")
              : new THREE.Color("#040610");
    const horizon =
      mapId === "naval"
        ? new THREE.Color("#bae6fd")
        : mapId === "backrooms"
          ? new THREE.Color("#d8ca82")
          : mapId === "mega"
            ? new THREE.Color("#45222a")
            : mapId === "sky"
              ? new THREE.Color("#1e3a8a")
              : new THREE.Color("#2a1647");
    const nadir =
      mapId === "naval"
        ? new THREE.Color("#7dd3fc")
        : mapId === "backrooms"
          ? new THREE.Color("#8d7f46")
          : mapId === "sky"
            ? new THREE.Color("#60a5fa")
            : new THREE.Color("#070914");

    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: zenith },
        uHorizon: { value: horizon },
        uNadir: { value: nadir },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uNadir;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(uHorizon, uNadir, clamp(-h * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [mapId]);

  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh material={mat} frustumCulled={false}>
      <sphereGeometry args={[mapId === "naval" ? 1450 : mapId === "mega" ? 1600 : 2100, 24, 16]} />
    </mesh>
  );
}

/** Keeps directional sunlight & crisp shadow frustum centered near the player across the whole map. */
function SceneLightRig({ mapId, disableShadows = false }: { mapId: MapId; disableShadows?: boolean }) {
  const naval = mapId === "naval";
  const backrooms = mapId === "backrooms";
  const mega = mapId === "mega";
  const sky = mapId === "sky";
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const targetObj = useMemo(() => new THREE.Object3D(), []);
  const offset = useMemo(
    () => (naval ? new THREE.Vector3(160, 220, 120) : backrooms ? new THREE.Vector3(95, 180, 75) : mega ? new THREE.Vector3(180, 240, 140) : sky ? new THREE.Vector3(150, 230, 110) : new THREE.Vector3(60, 95, 45)),
    [naval, backrooms, mega, sky],
  );

  useFrame(() => {
    const px = Math.round(runtime.player.x / 4) * 4;
    const pz = Math.round(runtime.player.z / 4) * 4;
    targetObj.position.set(px, backrooms ? 24 : sky ? 18 : 0, pz);
    targetObj.updateMatrixWorld();
    if (dirRef.current) {
      dirRef.current.position.set(px + offset.x, offset.y, pz + offset.z);
    }
  });

  return (
    <>
      <primitive object={targetObj} />
      <directionalLight
        ref={dirRef}
        target={targetObj}
        position={[offset.x, offset.y, offset.z]}
        intensity={naval ? 1.55 : backrooms ? 1.35 : mega ? 1.45 : sky ? 1.85 : 0.95}
        color={naval ? "#fff7ed" : backrooms ? "#fffbeb" : mega ? "#ffe4d6" : sky ? "#fff4e6" : "#a5b4fc"}
        castShadow={!mega && !disableShadows}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
        shadow-mapSize-width={naval ? 1024 : 2048}
        shadow-mapSize-height={naval ? 1024 : 2048}
        shadow-camera-left={-130}
        shadow-camera-right={130}
        shadow-camera-top={130}
        shadow-camera-bottom={-130}
        shadow-camera-far={360}
      />
      {naval && (
        <mesh position={[320, 220, 240]} fog={false}>
          <sphereGeometry args={[28, 16, 16]} />
          <meshBasicMaterial color="#fffbeb" toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

function VictoryOrbitCamera() {
  const phase = useGameStore((s) => s.phase);
  const endCinematicAt = useGameStore((s) => s.endCinematicAt);
  useFrame(({ camera, clock }) => {
    if (phase !== "won" || Date.now() - endCinematicAt > 2500) return;
    const t = clock.elapsedTime * 0.65;
    const px = runtime.player.x;
    const py = runtime.altitude;
    const pz = runtime.player.z;
    camera.position.set(px + Math.cos(t) * 8.5, py + 4.2, pz + Math.sin(t) * 8.5);
    camera.lookAt(px, py + 1.5, pz);
  });
  return null;
}

function DynamicAtmosphere({ mapId }: { mapId: MapId }) {
  const naval = mapId === "naval";
  const backrooms = mapId === "backrooms";
  const mega = mapId === "mega";
  const sky = mapId === "sky";
  const baseColor = useMemo(
    () => new THREE.Color(naval ? "#b8dce8" : backrooms ? "#dad098" : mega ? "#2e1f2d" : sky ? "#0f172a" : "#1c1236"),
    [naval, backrooms, mega, sky],
  );
  const duskColor = useMemo(
    () => new THREE.Color(naval ? "#7dd3fc" : backrooms ? "#b8a762" : sky ? "#1d4ed8" : "#3b1742"),
    [naval, backrooms, sky],
  );
  const stormColor = useMemo(() => new THREE.Color("#e0f2fe"), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame(({ scene, clock }) => {
    if (useGameStore.getState().battleMode === "amongus") return;
    const fog = scene.fog as THREE.Fog | null;
    if (!fog) return;
    const enabled = useGameStore.getState().dynamicWeather;
    if (!enabled) {
      fog.color.copy(baseColor);
      return;
    }
    const wave = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 0.065);
    tmpColor.copy(baseColor).lerp(duskColor, wave * 0.55);
    // Occasional brief lightning pulse inside storm cycle
    const pulsePhase = (clock.elapsedTime * 0.14) % 1;
    if (pulsePhase > 0.965 && Math.sin(clock.elapsedTime * 42) > 0.72) {
      tmpColor.lerp(stormColor, 0.35);
    }
    fog.color.copy(tmpColor);
  });
  return null;
}

export function GameCanvas() {
  const mapId = useGameStore((s) => s.mapId);
  const vehicleMode = useGameStore((s) => s.vehicleMode);
  const battleMode = useGameStore((s) => s.battleMode);
  const inAmongUs = battleMode === "amongus";
  const highEffAmongUs = inAmongUs && useGameStore((s) => s.amongUsHighEfficiencyMode);
  const vehiclesEnabled = !inAmongUs && useGameStore((s) => s.vehiclesEnabled);
  const opVehiclesEnabled = !inAmongUs && useGameStore((s) => s.opVehiclesEnabled);
  const naval = mapId === "naval";
  const backrooms = mapId === "backrooms";
  const mega = mapId === "mega";
  const city = mapId === "city";
  const sky = mapId === "sky";
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wrap.current) return;
    return installInput(wrap.current);
  }, []);

  const bgColor = naval ? "#8ecae6" : backrooms ? "#dfd49d" : mega ? "#181426" : sky ? "#0c1d42" : "#070a14";
  const fogColor = naval ? "#b8dce8" : backrooms ? "#dad098" : mega ? "#2e1f2d" : sky ? "#1b3668" : "#1c1236";
  const fogNear = naval ? 220 : backrooms ? 55 : mega ? 240 : sky ? 280 : 45;
  const fogFar = naval ? 1150 : backrooms ? 560 : mega ? 1080 : sky ? 1380 : 300;

  return (
    <div ref={wrap} id="game-wrap" className="fixed inset-0 touch-none select-none">
      <Canvas
        shadows={highEffAmongUs ? false : "soft"}
        dpr={highEffAmongUs ? 1 : naval || mega || sky ? [1, 1.25] : [1, 1.75]}
        gl={{
          antialias: !mega,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: naval ? 1.05 : backrooms ? 1.08 : mega ? 1.15 : sky ? 1.18 : 1.22,
        }}
        camera={{ position: [0, 10, 14], fov: 70, far: naval ? 1700 : mega ? 1750 : 2500, near: mega ? 0.18 : 0.05 }}
      >
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
        <SkyDome mapId={mapId} />
        {(city || mega || sky) && <Stars radius={mega ? 1200 : sky ? 950 : 440} depth={90} count={mega ? 1400 : sky ? 2200 : 2400} factor={4.5} saturation={0.35} fade speed={0.3} />}
        <hemisphereLight
          args={[
            naval ? "#e0f2fe" : backrooms ? "#fffbeb" : mega ? "#cbd5e1" : sky ? "#bae6fd" : "#7c6ae6",
            naval ? "#38bdf8" : backrooms ? "#b8a762" : mega ? "#2b1d19" : sky ? "#3b82f6" : "#0e132b",
            naval ? 1.4 : backrooms ? 1.35 : mega ? 1.25 : sky ? 1.65 : 0.98,
          ]}
        />
        <ambientLight
          intensity={naval ? 0.55 : backrooms ? 0.78 : mega ? 0.6 : sky ? 0.72 : 0.38}
          color={naval ? "#e0f2fe" : backrooms ? "#fef3c7" : sky ? "#dbeafe" : "#9cb2ff"}
        />
        <SceneLightRig mapId={mapId} disableShadows={highEffAmongUs} />
        <Environment>
          {naval && <color attach="background" args={["#bae6fd"]} />}
          {backrooms && <color attach="background" args={["#e8dfaa"]} />}
          <Lightformer
            intensity={1.15}
            color={naval ? "#ffffff" : backrooms ? "#fef9c3" : sky ? "#bae6fd" : "#f0abfc"}
            position={[0, 5, 0]}
            scale={[10, 10, 1]}
          />
          <Lightformer
            intensity={0.9}
            color={naval ? "#bae6fd" : backrooms ? "#fde68a" : "#22d3ee"}
            position={[-5, 1, -1]}
            rotation-y={Math.PI / 2}
            scale={[20, 1, 1]}
          />
        </Environment>
        <Suspense fallback={null}>
          <Ground />
          <Structures key={`${mapId}-${battleMode}`} />
          <Player />
          <Bots />
          <AmongUsScene />
          <ViewModel />
          {!inAmongUs && <BattleBus />}
          <LaunchPads key={`pads-${mapId}`} />
          <FuelStations key={`fuel-${mapId}`} />
          {vehiclesEnabled && <Vehicles key={`cars-${mapId}-${vehicleMode}`} />}
          {opVehiclesEnabled && <Tanks key={`tanks-${mapId}-${vehicleMode}`} />}
          {opVehiclesEnabled && <BusterMechs key={`mechs-${mapId}-${vehicleMode}`} />}
          <Dynamites key={`dyn-${mapId}`} />
          <Deployables key={`dep-${mapId}`} />
          <SupplyDrops key={`drops-${mapId}`} />
          <CaptureZones key={`cap-${mapId}`} />
          <Rockets key={`rockets-${mapId}`} />
          <BreakableDebris key={`deb-${mapId}`} />
          {opVehiclesEnabled && <IronManSuitMesh key={`im-${mapId}-${vehicleMode}`} />}
          <GliderAvatar />
          {city && vehiclesEnabled && <MaglevTrain />}
          {city && <AirportAircraft />}
          {opVehiclesEnabled && <Aircraft key={`air-${mapId}-${vehicleMode}`} />}
          {!naval && vehiclesEnabled && <TransitFleet />}
          {naval && <NavalScene key={`naval-${vehicleMode}`} />}
          {opVehiclesEnabled && <HydrofoilFleet key={`hydro-${mapId}-${vehicleMode}`} water={naval || mega} />}
          <Nukes />
          <EmpPulses />
          <WingmanDrone />
          <AirSupportGunship />
          <KatanaSlashes />
          <ShockwaveRings />
          <PlayerCombatAura />
          <AmbientVfxMotes mapId={mapId} />
          <MeteorsAndStars />
          <TitanMechWorldEvent />
          <GalactusEyeLasers />
          <OmegaChests />
          <OmegaCrownWorldItem />
          <BlackHoleVortexes />
          {!inAmongUs && <SkyDreadnought />}
          {!inAmongUs && <VehicleAbilityFx />}
          {!naval && !inAmongUs && <Beacons />}
        </Suspense>
        {!inAmongUs && <Zone />}
        <ZoneController />
        <VictoryOrbitCamera />
        <DynamicAtmosphere mapId={mapId} />
        <Tracers />
      </Canvas>
      <HUD />
    </div>
  );
}
