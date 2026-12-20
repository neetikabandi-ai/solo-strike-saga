import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

export type SoldierClip = "idle" | "walk" | "sprint" | "die" | "shoot";

const CLIP_CANDIDATES: Record<SoldierClip, readonly string[]> = {
  idle: ["holding-both", "idle", "Idle"],
  walk: ["walk", "Walk", "sprint", "Sprint", "run", "Run"],
  sprint: ["sprint", "Sprint", "run", "Run", "walk", "Walk"],
  die: ["die", "Die", "death", "Death"],
  shoot: ["holding-both-shoot", "shoot", "Shoot", "holding-both", "idle"],
};

type TintedMat = { mat: THREE.MeshStandardMaterial; base: THREE.Color };
type LimbPose = { obj: THREE.Object3D; baseRotX: number; baseRotZ: number };
type LimbRefs = {
  root: THREE.Object3D;
  baseRootY: number;
  legL: LimbPose | null;
  legR: LimbPose | null;
  armL: LimbPose | null;
  armR: LimbPose | null;
  torso: LimbPose | null;
  tintedMats: TintedMat[];
};

function findNamedAction(
  actions: Record<string, THREE.AnimationAction | null | undefined>,
  candidates: readonly string[],
): { name: string; action: THREE.AnimationAction } | null {
  for (const cand of candidates) {
    const act = actions[cand];
    if (act) return { name: cand, action: act };
  }
  const lowerEntries = Object.entries(actions);
  for (const cand of candidates) {
    const lc = cand.toLowerCase();
    for (const [k, act] of lowerEntries) {
      if (act && k.toLowerCase().includes(lc)) return { name: k, action: act };
    }
  }
  return null;
}

/**
 * One low-poly soldier: cloned GLB with fast in-place tinting (no re-clone on pool
 * swap), rifle attached to the right arm, and procedural stride fallback when a
 * GLB lacks walk/sprint keyframes.
 */
export function Soldier({
  url,
  tint,
  clip,
  withRifle = true,
  phaseOffset = 0,
}: {
  url: string;
  tint: string;
  clip: SoldierClip;
  withRifle?: boolean;
  phaseOffset?: number;
}) {
  const group = useRef<THREE.Group>(null);
  const strideGroup = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(url);
  const rifleGltf = useGLTF("/models/rifle.glb");

  const modelData = useMemo<LimbRefs>(() => {
    const c = skeletonClone(scene);
    const tintedMats: TintedMat[] = [];
    let legL: LimbPose | null = null;
    let legR: LimbPose | null = null;
    let armL: LimbPose | null = null;
    let armR: LimbPose | null = null;
    let torso: LimbPose | null = null;

    c.traverse((o) => {
      const n = o.name.toLowerCase();
      if (!legL && n.includes("leg") && (n.includes("left") || n.endsWith("-l") || n.endsWith("_l"))) {
        legL = { obj: o, baseRotX: o.rotation.x, baseRotZ: o.rotation.z };
      } else if (!legR && n.includes("leg") && (n.includes("right") || n.endsWith("-r") || n.endsWith("_r"))) {
        legR = { obj: o, baseRotX: o.rotation.x, baseRotZ: o.rotation.z };
      } else if (!armL && n.includes("arm") && (n.includes("left") || n.endsWith("-l") || n.endsWith("_l"))) {
        armL = { obj: o, baseRotX: o.rotation.x, baseRotZ: o.rotation.z };
      } else if (!armR && n.includes("arm") && (n.includes("right") || n.endsWith("-r") || n.endsWith("_r"))) {
        armR = { obj: o, baseRotX: o.rotation.x, baseRotZ: o.rotation.z };
      } else if (!torso && (n === "torso" || n.includes("spine") || n.includes("body"))) {
        torso = { obj: o, baseRotX: o.rotation.x, baseRotZ: o.rotation.z };
      }

      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      const next = mat.clone();
      const base = next.color.clone();
      next.roughness = 0.9;
      next.metalness = 0;
      m.material = next;
      tintedMats.push({ mat: next, base });
    });

    if (withRifle) {
      const arm = c.getObjectByName("arm-right");
      const rifle = rifleGltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(rifle);
      const size = box.getSize(new THREE.Vector3());
      rifle.scale.setScalar(0.85 / (size.z || 1));
      rifle.position.set(0.12, -0.42, 0.22);
      rifle.rotation.set(0, 0, 0);
      rifle.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = true;
      });
      (arm ?? c).add(rifle);
    }

    return { root: c, baseRootY: c.position.y, legL, legR, armL, armR, torso, tintedMats };
  }, [scene, withRifle, rifleGltf.scene]);

  useEffect(() => {
    const color = new THREE.Color(tint);
    for (const entry of modelData.tintedMats) {
      entry.mat.color.copy(entry.base).multiply(color);
    }
  }, [modelData, tint]);

  const { actions } = useAnimations(animations, group);
  const prevAction = useRef<THREE.AnimationAction | null>(null);
  const needsProceduralStride = useRef<false | "walk" | "sprint">(false);
  const strideClock = useRef(phaseOffset);

  useEffect(() => {
    const match = findNamedAction(actions, CLIP_CANDIDATES[clip]);
    const idleFallback = !match && (clip === "walk" || clip === "sprint")
      ? findNamedAction(actions, CLIP_CANDIDATES.idle)
      : null;
    const chosen = match ?? idleFallback;

    needsProceduralStride.current = !match && (clip === "walk" || clip === "sprint") ? clip : false;

    if (!chosen) {
      if (prevAction.current) {
        prevAction.current.fadeOut(0.12);
        prevAction.current = null;
      }
      return;
    }

    const { name, action: next } = chosen;
    if (prevAction.current !== next) {
      prevAction.current?.fadeOut(0.15);
      if (clip === "die") {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
      }
      next.reset().fadeIn(0.15).play();
      prevAction.current = next;
    }
    next.timeScale =
      clip === "sprint" && name.toLowerCase().includes("walk")
        ? 1.35
        : clip === "walk" && name.toLowerCase().includes("sprint")
          ? 0.78
          : 1;
  }, [actions, clip, modelData]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const mode = needsProceduralStride.current;
    if (!mode) {
      if (strideGroup.current && (strideGroup.current.position.y !== 0 || strideGroup.current.rotation.x !== 0 || strideGroup.current.rotation.z !== 0)) {
        strideGroup.current.position.y = 0;
        strideGroup.current.rotation.set(0, 0, 0);
      }
      return;
    }

    const freq = mode === "sprint" ? 12.5 : 8.5;
    strideClock.current += dt * freq;
    const s = Math.sin(strideClock.current);
    const bob = Math.abs(Math.cos(strideClock.current)) * (mode === "sprint" ? 0.1 : 0.06);
    const legAmp = mode === "sprint" ? 0.68 : 0.45;
    const armAmp = mode === "sprint" ? 0.34 : 0.22;

    if (strideGroup.current) {
      strideGroup.current.position.y = bob;
      strideGroup.current.rotation.z = s * (mode === "sprint" ? 0.055 : 0.03);
      strideGroup.current.rotation.x = mode === "sprint" ? 0.09 : 0.035;
    }
    if (modelData.legL) modelData.legL.obj.rotation.x = modelData.legL.baseRotX + s * legAmp;
    if (modelData.legR) modelData.legR.obj.rotation.x = modelData.legR.baseRotX - s * legAmp;
    if (modelData.armL) modelData.armL.obj.rotation.x = modelData.armL.baseRotX - s * armAmp;
    if (modelData.armR) modelData.armR.obj.rotation.x = modelData.armR.baseRotX + s * armAmp * 0.45;
    if (modelData.torso) modelData.torso.obj.rotation.z = modelData.torso.baseRotZ + s * 0.04;
  });

  return (
    <group ref={group}>
      <group ref={strideGroup}>
        <primitive object={modelData.root} />
      </group>
    </group>
  );
}

useGLTF.preload("/models/soldier.glb");
useGLTF.preload("/models/enemy.glb");
useGLTF.preload("/models/rifle.glb");
