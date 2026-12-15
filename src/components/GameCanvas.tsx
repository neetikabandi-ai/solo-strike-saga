import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Suspense, useEffect, useRef } from "react";
import { installInput } from "../lib/input";
import { initRun } from "../lib/runtime";
import { useGameStore } from "../store/useGameStore";
import { Bots } from "./Bots";
import { HUD } from "./HUD";
import { Player } from "./Player";
import { Ground, Structures } from "./Terrain";
import { Tracers } from "./Tracers";
import { BattleBus } from "./BattleBus";
import { ViewModel } from "./ViewModel";
import { AirportAircraft, Dynamites, GliderAvatar, IronManSuitMesh, LaunchPads, MaglevTrain, Tanks, Vehicles } from "./Extras";
import { Aircraft, Beacons, Nukes, TransitFleet } from "./Fleet";
import { HydrofoilFleet, NavalScene } from "./NavalScene";
import { Zone } from "./Zone";
import { ZoneController } from "./ZoneController";

initRun();

export function GameCanvas() {
  const mapId = useGameStore((s) => s.mapId);
  const vehiclesEnabled = useGameStore((s) => s.vehiclesEnabled);
  const naval = mapId === "naval";
  const backrooms = mapId === "backrooms";
  const city = mapId === "city";
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wrap.current) return;
    return installInput(wrap.current);
  }, []);

  const bgColor = naval ? "#8ecae6" : backrooms ? "#dfd49d" : "#070a14";
  const fogColor = naval ? "#b8dce8" : backrooms ? "#dad098" : "#1a0f2e";
  const fogNear = naval ? 200 : backrooms ? 45 : 40;
  const fogFar = naval ? 1050 : backrooms ? 540 : 260;

  return (
    <div ref={wrap} id="game-wrap" className="fixed inset-0">
      <Canvas
        shadows
        dpr={naval ? [1, 1.25] : [1, 1.5]}
        camera={{ position: [0, 10, 14], fov: 70, far: naval ? 1600 : 2500, near: 0.05 }}
      >
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
        <hemisphereLight
          args={[
            naval ? "#e0f2fe" : backrooms ? "#fff8d6" : "#6d5bd0",
            naval ? "#38bdf8" : backrooms ? "#7a6b3b" : "#0b1024",
            naval ? 1.35 : backrooms ? 1.18 : 0.9,
          ]}
        />
        <ambientLight
          intensity={naval ? 0.55 : backrooms ? 0.52 : 0.35}
          color={naval ? "#e0f2fe" : backrooms ? "#fef3c7" : "#8fa3ff"}
        />
        <directionalLight
          position={naval ? [160, 220, 120] : backrooms ? [95, 180, 75] : [60, 90, 40]}
          intensity={naval ? 1.45 : backrooms ? 1.25 : 0.8}
          color={naval ? "#fff7ed" : backrooms ? "#fffbeb" : "#9fb4ff"}
          castShadow
          shadow-mapSize-width={naval ? 1024 : 2048}
          shadow-mapSize-height={naval ? 1024 : 2048}
          shadow-camera-left={-120}
          shadow-camera-right={120}
          shadow-camera-top={120}
          shadow-camera-bottom={-120}
          shadow-camera-far={300}
        />
        <Environment>
          {naval && <color attach="background" args={["#bae6fd"]} />}
          {backrooms && <color attach="background" args={["#e8dfaa"]} />}
          <Lightformer
            intensity={1}
            color={naval ? "#ffffff" : backrooms ? "#fef9c3" : "#f0abfc"}
            position={[0, 5, 0]}
            scale={[10, 10, 1]}
          />
          <Lightformer
            intensity={0.8}
            color={naval ? "#bae6fd" : backrooms ? "#fde68a" : "#22d3ee"}
            position={[-5, 1, -1]}
            rotation-y={Math.PI / 2}
            scale={[20, 1, 1]}
          />
        </Environment>
        <Suspense fallback={null}>
          <Ground />
          <Structures key={mapId} />
          <Player />
          <Bots />
          <ViewModel />
          <BattleBus />
          <LaunchPads key={`pads-${mapId}`} />
          {vehiclesEnabled && <Vehicles key={`cars-${mapId}`} />}
          {vehiclesEnabled && <Tanks key={`tanks-${mapId}`} />}
          <Dynamites key={`dyn-${mapId}`} />
          {vehiclesEnabled && <IronManSuitMesh key={`im-${mapId}`} />}
          <GliderAvatar />
          {city && vehiclesEnabled && <MaglevTrain />}
          {city && <AirportAircraft />}
          {vehiclesEnabled && <Aircraft key={`air-${mapId}`} />}
          {!naval && vehiclesEnabled && <TransitFleet />}
          {naval && <NavalScene key={`naval-${vehiclesEnabled}`} />}
          {vehiclesEnabled && <HydrofoilFleet key={`hydro-${mapId}`} water={naval} />}
          <Nukes />
          {!naval && <Beacons />}
        </Suspense>
        <Zone />
        <ZoneController />
        <Tracers />
      </Canvas>
      <HUD />
    </div>
  );
}
