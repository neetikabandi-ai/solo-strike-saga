import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { makeOceanTextures } from "../lib/textures";

/** Visual water only: sea level and naval collision remain unchanged. */
export function OceanWater() {
  const maps = useMemo(() => makeOceanTextures(), []);
  const reducedMotion = useRef(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => { reducedMotion.current = preference.matches; };
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => {
      preference.removeEventListener("change", updatePreference);
      maps.albedo.dispose();
      maps.normal.dispose();
      maps.roughness.dispose();
    };
  }, [maps]);

  useFrame((_, delta) => {
    if (reducedMotion.current) return;
    const dt = Math.min(delta, 0.05);
    // The fine normals drift across slower swells for layered surface motion.
    maps.normal.offset.x = (maps.normal.offset.x + dt * 0.018) % 1;
    maps.normal.offset.y = (maps.normal.offset.y + dt * 0.009) % 1;
    maps.albedo.offset.x = (maps.albedo.offset.x + dt * 0.004) % 1;
    maps.albedo.offset.y = (maps.albedo.offset.y + dt * 0.002) % 1;
    maps.roughness.offset.copy(maps.albedo.offset);
  });

  return (
    <mesh name="archipelago-ocean" rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[6000, 6000]} />
      <meshStandardMaterial
        map={maps.albedo}
        normalMap={maps.normal}
        normalScale={[0.7, 0.7]}
        roughnessMap={maps.roughness}
        roughness={0.42}
        metalness={0.12}
        envMapIntensity={1.25}
      />
    </mesh>
  );
}