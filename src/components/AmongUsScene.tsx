import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { amongUsRuntime, getDisplayAppearance, type AmongUsActor } from "../lib/amongus";
import { rayBlocked } from "../lib/world";
import { useGameStore } from "../store/useGameStore";

function makeNameBadgeTexture(label: string, colorHex: string, isImpAlly: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
  ctx.strokeStyle = isImpAlly ? "#ef4444" : colorHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 44, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(34, 32, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "900 24px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillStyle = isImpAlly ? "#fca5a5" : "#f8fafc";
  ctx.fillText(label.replace(" (YOU)", ""), 54, 33, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoomSignTexture(roomName: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 308, 60, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = "900 26px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(roomName.toUpperCase(), 160, 37, 286);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function RoomSignBadge({ name, x, z, accent }: { name: string; x: number; z: number; accent: string }) {
  const tex = useMemo(() => makeRoomSignTexture(name, accent), [name, accent]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={[x, 4.9, z]} scale={[6.8, 1.55, 1]}>
      <spriteMaterial map={tex} transparent depthWrite={false} />
    </sprite>
  );
}

const NP_EYE = new THREE.Vector3();
const NP_T = new THREE.Vector3();
const NP_DIR = new THREE.Vector3();

function CrewActorMesh({ actor, viewerId }: { actor: AmongUsActor; viewerId: number }) {
  const group = useRef<THREE.Group>(null);
  const bodyWrap = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Mesh>(null);
  const legR = useRef<THREE.Mesh>(null);
  const nameSprite = useRef<THREE.Sprite>(null);
  const scanRing = useRef<THREE.Mesh>(null);
  const shieldSphere = useRef<THREE.Mesh>(null);
  const badge = useRef<THREE.Mesh>(null);
  const [appState, setAppState] = useState(() => ({ name: actor.colorName, hex: actor.colorHex }));

  const viewer = amongUsRuntime.actors[viewerId];
  const isImpAlly = !!(viewer?.team === "impostor" && actor.team === "impostor");
  const nameTex = useMemo(() => makeNameBadgeTexture(appState.name, appState.hex, isImpAlly), [appState.name, appState.hex, isImpAlly]);
  useEffect(() => () => nameTex.dispose(), [nameTex]);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const vNow = amongUsRuntime.actors[viewerId];
    const clockT = amongUsRuntime.clock;
    const isPhantomInvis = clockT < actor.invisibleUntil;
    const viewerCanSeeGhost = !actor.alive && (!vNow || !vNow.alive);
    const inVent = actor.ventId !== null;
    const visible = !actor.isPlayer && !inVent && ((actor.alive && (!isPhantomInvis || vNow?.team === "impostor")) || viewerCanSeeGhost);

    group.current.visible = visible;
    if (!visible) return;

    const app = getDisplayAppearance(actor);
    if (app.colorHex !== appState.hex || app.colorName !== appState.name) {
      setAppState({ name: app.colorName, hex: app.colorHex });
    }

    const walkPhase = clock.elapsedTime * 11 + actor.id * 1.1;
    const bob = actor.alive && actor.moving ? Math.abs(Math.sin(walkPhase)) * 0.08 : 0;
    group.current.position.set(actor.pos.x, actor.alive ? bob : 0.45 + Math.sin(clock.elapsedTime * 3 + actor.id) * 0.14, actor.pos.z);
    group.current.rotation.y = actor.yaw;

    if (bodyWrap.current) {
      bodyWrap.current.rotation.z = actor.alive && actor.moving ? Math.sin(walkPhase) * 0.06 : 0;
    }
    const swing = actor.alive && actor.moving ? Math.sin(walkPhase) * 0.62 : 0;
    if (legL.current) legL.current.rotation.x = swing;
    if (legR.current) legR.current.rotation.x = -swing;

    if (nameSprite.current && vNow) {
      const dark = amongUsRuntime.sabotage?.kind === "lights" && vNow.alive && vNow.team !== "impostor";
      const maxD = dark ? 11 : 28;
      const dx = actor.pos.x - vNow.pos.x;
      const dz = actor.pos.z - vNow.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxD) {
        nameSprite.current.visible = false;
      } else if (dist < 2.6) {
        nameSprite.current.visible = true;
      } else {
        NP_EYE.set(vNow.pos.x, 1.65, vNow.pos.z);
        NP_T.set(actor.pos.x, 1.65, actor.pos.z);
        NP_DIR.copy(NP_T).sub(NP_EYE).normalize();
        nameSprite.current.visible = !rayBlocked(NP_EYE, NP_DIR, dist - 0.6);
      }
    }

    if (scanRing.current) {
      const showScan = clockT < actor.visualPulseUntil;
      scanRing.current.visible = showScan;
      if (showScan) scanRing.current.position.y = 0.2 + ((clock.elapsedTime * 2.2) % 1.8);
    }
    if (shieldSphere.current) {
      shieldSphere.current.visible = clockT < actor.shieldUntil && (!vNow || vNow.team !== "impostor" || !vNow.alive);
    }
    if (badge.current) {
      badge.current.visible = actor.alive && vNow?.team === "impostor" && actor.team === "impostor";
    }
  });

  if (actor.isPlayer) return null;

  const ghostOpacity = actor.alive ? 1 : 0.48;

  return (
    <group ref={group} visible={false}>
      {/* Sculpted 3D Among Us Astronaut */}
      <group ref={bodyWrap}>
        {/* Rounded Bean Torso & Dome Head */}
        <mesh position={[0, 1.04, 0]} scale={[1.02, 1.0, 0.88]} castShadow>
          <capsuleGeometry args={[0.42, 0.62, 6, 14]} />
          <meshStandardMaterial color={appState.hex} roughness={0.38} metalness={0.12} transparent={!actor.alive} opacity={ghostOpacity} />
        </mesh>
        {/* Backpack (-Z) */}
        <mesh position={[0, 0.92, -0.38]} scale={[1.12, 1.0, 0.72]} castShadow>
          <capsuleGeometry args={[0.21, 0.42, 5, 10]} />
          <meshStandardMaterial color={appState.hex} roughness={0.44} metalness={0.12} transparent={!actor.alive} opacity={ghostOpacity} />
        </mesh>
        {/* Glossy Cyan Visor (+Z) + Specular Highlight */}
        <mesh position={[0, 1.24, 0.34]} rotation={[0, 0, Math.PI / 2]} scale={[1.0, 1.0, 0.65]}>
          <capsuleGeometry args={[0.16, 0.34, 6, 12]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#0ea5e9" emissiveIntensity={0.28} roughness={0.15} metalness={0.3} transparent={!actor.alive} opacity={ghostOpacity} />
        </mesh>
        <mesh position={[0.08, 1.31, 0.44]}>
          <boxGeometry args={[0.26, 0.055, 0.04]} />
          <meshBasicMaterial color="#f0f9ff" transparent={!actor.alive} opacity={ghostOpacity} />
        </mesh>
        {/* Animated Chunky Legs (or Tapered Ghost Tail when Dead) */}
        {actor.alive ? (
          <>
            <mesh ref={legL} position={[-0.19, 0.32, 0]} castShadow>
              <capsuleGeometry args={[0.145, 0.28, 4, 10]} />
              <meshStandardMaterial color={appState.hex} roughness={0.42} metalness={0.1} />
            </mesh>
            <mesh ref={legR} position={[0.19, 0.32, 0]} castShadow>
              <capsuleGeometry args={[0.145, 0.28, 4, 10]} />
              <meshStandardMaterial color={appState.hex} roughness={0.42} metalness={0.1} />
            </mesh>
          </>
        ) : (
          <mesh position={[0, 0.22, -0.05]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.38, 0.55, 10]} />
            <meshStandardMaterial color={appState.hex} transparent opacity={0.42} roughness={0.5} />
          </mesh>
        )}
      </group>

      <sprite ref={nameSprite} position={[0, 2.28, 0]} scale={[2.35, 0.58, 1]}>
        <spriteMaterial map={nameTex} transparent depthWrite={false} />
      </sprite>
      <mesh ref={badge} position={[0, 2.68, 0]} visible={false}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshBasicMaterial color="#ef4444" toneMapped={false} />
      </mesh>
      <mesh ref={scanRing} position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.9, 0.05, 6, 20]} />
        <meshBasicMaterial color="#34d399" toneMapped={false} />
      </mesh>
      <mesh ref={shieldSphere} position={[0, 1.05, 0]} visible={false}>
        <sphereGeometry args={[1.05, 16, 12]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function makeSkeldTileTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(15, 23, 42, 0.34)";
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  for (let x = 0; x < 256; x += 64) {
    for (let y = 0; y < 256; y += 64) {
      if ((x / 64 + y / 64) % 2 === 0) {
        ctx.fillRect(x + 4, y + 4, 56, 56);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ROOM_PALETTE: Record<string, { floor: string; accent: string }> = {
  cafeteria: { floor: "#6c89a8", accent: "#38bdf8" },
  medbay: { floor: "#4bb8a8", accent: "#34d399" },
  electrical: { floor: "#525866", accent: "#facc15" },
  reactor: { floor: "#46498f", accent: "#818cf8" },
  upper_engine: { floor: "#5a6678", accent: "#fb923c" },
  lower_engine: { floor: "#5a6678", accent: "#fb923c" },
  security: { floor: "#4d5e75", accent: "#38bdf8" },
  storage: { floor: "#8f714c", accent: "#f59e0b" },
  admin: { floor: "#2f6b99", accent: "#22d3ee" },
  weapons: { floor: "#3b6e52", accent: "#4ade80" },
  o2: { floor: "#2f8568", accent: "#34d399" },
  navigation: { floor: "#3a4c8a", accent: "#a78bfa" },
  shields: { floor: "#336ba3", accent: "#38bdf8" },
  comms: { floor: "#684880", accent: "#f472b6" },
};

function RoomFloorTile({
  baseTex,
  cx,
  cz,
  w,
  d,
  color,
}: {
  baseTex: THREE.CanvasTexture;
  cx: number;
  cz: number;
  w: number;
  d: number;
  color: string;
}) {
  const tex = useMemo(() => {
    const t = baseTex.clone();
    t.repeat.set(Math.max(1, Math.round(w / 10)), Math.max(1, Math.round(d / 10)));
    t.needsUpdate = true;
    return t;
  }, [baseTex, w, d]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[cx, 0.02, cz]} receiveShadow>
      <planeGeometry args={[w + 1.2, d + 1.2]} />
      <meshStandardMaterial map={tex} color={color} roughness={0.52} metalness={0.28} />
    </mesh>
  );
}

function SkeldArchitecture({ lightsOut }: { lightsOut: boolean }) {
  const reactorRef = useRef<THREE.Mesh>(null);
  const baseTileTex = useMemo(() => makeSkeldTileTexture(), []);
  useEffect(() => () => baseTileTex.dispose(), [baseTileTex]);
  useFrame(({ clock }) => {
    if (reactorRef.current) {
      reactorRef.current.rotation.y = clock.elapsedTime * 1.4;
    }
  });

  const S = 2.2;
  const rooms = amongUsRuntime.rooms;

  return (
    <group>
      {/* Colorful Skeld Deck Tiles, Neon Ceiling Bars & Accent Strips */}
      {rooms.map((r) => {
        const pal = ROOM_PALETTE[r.id] ?? { floor: "#5c6f87", accent: "#94a3b8" };
        const w = r.x1 - r.x0;
        const d = r.z1 - r.z0;
        const isHall = r.id.includes("hall");
        return (
          <group key={r.id}>
            <RoomFloorTile baseTex={baseTileTex} cx={r.cx} cz={r.cz} w={w} d={d} color={pal.floor} />
            {/* Glowing Accent Trim Strip on Floor Center Perimeter */}
            {!isHall && (
              <mesh rotation-x={-Math.PI / 2} position={[r.cx, 0.03, r.cz]}>
                <ringGeometry args={[Math.min(w, d) * 0.3, Math.min(w, d) * 0.32, 4]} />
                <meshBasicMaterial color={pal.accent} transparent opacity={lightsOut ? 0.14 : 0.48} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
            )}
            {/* Ceiling Support Girder & Colored Light Strip */}
            <mesh position={[r.cx, 6.25, r.cz]}>
              <boxGeometry args={[Math.min(w - 2, 16), 0.28, 1.4]} />
              <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[r.cx, 6.08, r.cz]}>
              <boxGeometry args={[Math.min(w - 4, 12), 0.09, 0.65]} />
              <meshBasicMaterial color={lightsOut ? "#1e293b" : pal.accent} transparent opacity={lightsOut ? 0.15 : 0.92} toneMapped={false} />
            </mesh>
            {!isHall && <RoomSignBadge name={r.name} x={r.cx} z={r.cz} accent={pal.accent} />}
          </group>
        );
      })}

      {/* Classic Cafeteria: 4 Vibrant Blue Tables with Pizza Trays & Drinks */}
      {[
        [-8 * S, -20 * S],
        [8 * S, -20 * S],
        [-8 * S, -6 * S],
        [8 * S, -6 * S],
      ].map(([tx, tz], idx) => (
        <group key={`c-tab-${idx}`} position={[tx, 0, tz]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[2.1, 2.2, 0.25, 18]} />
            <meshStandardMaterial color="#2563eb" roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh position={[0, 1.24, 0]}>
            <cylinderGeometry args={[1.65, 1.65, 0.04, 18]} />
            <meshStandardMaterial color="#60a5fa" roughness={0.4} />
          </mesh>
          <mesh position={[0.4, 1.28, -0.3]}>
            <cylinderGeometry args={[0.42, 0.42, 0.06, 12]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
          <mesh position={[-0.5, 1.38, 0.35]}>
            <cylinderGeometry args={[0.14, 0.11, 0.24, 10]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.45, 0.6, 1.1, 10]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
        </group>
      ))}

      {/* Reactor Core Pillar (x=-56*S, z=10*S) */}
      <group position={[-56 * S, 0, 10 * S]}>
        <mesh ref={reactorRef} position={[0, 2.8, 0]}>
          <cylinderGeometry args={[2.0, 2.4, 5.4, 8]} />
          <meshStandardMaterial color="#38bdf8" emissive="#818cf8" emissiveIntensity={lightsOut ? 0.3 : 1.25} wireframe />
        </mesh>
        <mesh position={[0, 2.8, 0]}>
          <cylinderGeometry args={[1.15, 1.15, 5.2, 14]} />
          <meshBasicMaterial color="#67e8f9" toneMapped={false} />
        </mesh>
      </group>

      {/* Upper Engine & Lower Engine Giant Thruster Cores + Orange Plasma Glow */}
      {[-14 * S, 34 * S].map((ez, i) => (
        <group key={`eng-${i}`} position={[-53 * S, 2.2, ez]}>
          <mesh rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[2.1, 2.6, 4.8, 16]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.25} />
          </mesh>
          <mesh position={[2.5, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[1.55, 1.55, 0.35, 16]} />
            <meshBasicMaterial color="#fb923c" toneMapped={false} />
          </mesh>
          <mesh position={[-2.5, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[1.35, 1.35, 0.35, 16]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Medbay Infirmary Beds & Bio-Scanner Ring */}
      <group position={[-26 * S, 0, 8 * S]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[2.4, 2.5, 0.3, 20]} />
          <meshStandardMaterial color="#14b8a6" metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.35, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.7, 2.3, 24]} />
          <meshBasicMaterial color="#34d399" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {[-5, 5].map((bx, i) => (
          <group key={`bed-${i}`} position={[bx, 0, -8]}>
            <mesh position={[0, 0.55, 0]}>
              <boxGeometry args={[2.2, 0.8, 4.2]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.98, 0.6]}>
              <boxGeometry args={[2.1, 0.16, 2.6]} />
              <meshStandardMaterial color="#38bdf8" roughness={0.6} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Electrical Hazard Floor Strip & Colorful Breaker LEDs */}
      <group position={[-25 * S, 0, 21 * S]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 5.2]}>
          <planeGeometry args={[9.5, 1.1]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {["#ef4444", "#38bdf8", "#facc15", "#22c55e"].map((col, bi) => (
          <mesh key={`el-led-${bi}`} position={[-2.2 + bi * 1.45, 2.4, -6.2]}>
            <boxGeometry args={[0.7, 1.6, 0.35]} />
            <meshBasicMaterial color={col} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Weapons Swivel Gunner Chair & Emerald Targeting Console */}
      <group position={[34 * S, 0, -20 * S]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[3.2, 1.5, 2.4]} />
          <meshStandardMaterial color="#1e3a2f" metalness={0.55} />
        </mesh>
        <mesh position={[0, 2.0, 0]} rotation-x={-0.3}>
          <cylinderGeometry args={[0.3, 0.4, 3.2, 10]} />
          <meshBasicMaterial color="#4ade80" toneMapped={false} />
        </mesh>
      </group>

      {/* O2 Bio-Canisters & Lush Greenery Trees */}
      <group position={[22 * S, 0, 3 * S]}>
        {[-2.2, 2.2].map((ox, i) => (
          <mesh key={`o2-${i}`} position={[ox, 2.1, 0]}>
            <cylinderGeometry args={[1.0, 1.0, 4.2, 12]} />
            <meshStandardMaterial color="#16a34a" emissive="#4ade80" emissiveIntensity={0.38} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0, 2.4, 5.2]}>
          <sphereGeometry args={[1.45, 12, 10]} />
          <meshStandardMaterial color="#22c55e" roughness={0.7} />
        </mesh>
      </group>

      {/* Navigation Panoramic Helm Console & Star-Chart Lights */}
      <group position={[63 * S, 0, 11 * S]}>
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[2.6, 1.8, 6.5]} />
          <meshStandardMaterial color="#312e81" metalness={0.65} />
        </mesh>
        <mesh position={[-1.35, 1.4, 0]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[5.5, 1.2]} />
          <meshBasicMaterial color="#a78bfa" toneMapped={false} />
        </mesh>
      </group>

      {/* Shields Hex Core & Communications Waveform Bars */}
      <group position={[37 * S, 0, 36 * S]}>
        <mesh position={[0, 1.2, 0]}>
          <cylinderGeometry args={[1.6, 1.8, 2.2, 6]} />
          <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.6} />
        </mesh>
      </group>
      <group position={[21 * S, 0, 48 * S]}>
        {["#ef4444", "#facc15", "#22c55e", "#ec4899"].map((col, ci) => (
          <mesh key={`cm-${ci}`} position={[-2.1 + ci * 1.4, 1.2 + (ci % 2) * 0.4, 3.2]}>
            <boxGeometry args={[0.85, 1.5 + (ci % 2) * 0.7, 0.5]} />
            <meshBasicMaterial color={col} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Storage Classic Red Gas Canisters */}
      <group position={[8 * S, 0, 38 * S]}>
        {[-1.5, 1.5].map((rx, i) => (
          <mesh key={`gas-${i}`} position={[rx, 1.1, 0]}>
            <boxGeometry args={[1.4, 2.2, 1.4]} />
            <meshStandardMaterial color="#ef4444" roughness={0.35} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function MiniBackroomsArchitecture({ lightsOut }: { lightsOut: boolean }) {
  const S = 2.2;
  const rooms = amongUsRuntime.rooms;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[102 * S, 102 * S]} />
        <meshStandardMaterial color="#d9c67a" roughness={0.94} metalness={0.03} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 6.2, 0]}>
        <planeGeometry args={[102 * S, 102 * S]} />
        <meshStandardMaterial color={lightsOut ? "#1c1917" : "#cfc28f"} roughness={0.9} />
      </mesh>
      {rooms.map((r) => (
        <RoomSignBadge key={r.id} name={r.name} x={r.cx} z={r.cz} accent="#eab308" />
      ))}
      {[-32 * S, 0, 32 * S].map((lx) =>
        [-32 * S, 0, 32 * S].map((lz) => (
          <mesh key={`fl-${lx}-${lz}`} rotation-x={Math.PI / 2} position={[lx, 6.1, lz]}>
            <planeGeometry args={[11, 4.5]} />
            <meshBasicMaterial color={lightsOut ? "#292524" : "#fef9c3"} toneMapped={false} />
          </mesh>
        )),
      )}
      {[-6 * S, 6 * S].map((gx, i) => (
        <mesh key={`bg-${i}`} position={[gx, 2.1, -42 * S]}>
          <cylinderGeometry args={[1.6, 1.8, 4.2, 12]} />
          <meshStandardMaterial color="#78350f" emissive="#f59e0b" emissiveIntensity={lightsOut ? 0.1 : 0.45} />
        </mesh>
      ))}
    </group>
  );
}

const CROWD_M = new THREE.Matrix4();
const CROWD_Q = new THREE.Quaternion();
const CROWD_VQ = new THREE.Quaternion();
const CROWD_EULER = new THREE.Euler();
const CROWD_P = new THREE.Vector3();
const CROWD_S = new THREE.Vector3();
const CROWD_C = new THREE.Color();
const CROWD_UP = new THREE.Vector3(0, 1, 0);
const FLAT_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const COLOR_OBJ_CACHE = new Map<string, THREE.Color>();
function getCachedColor(hex: string): THREE.Color {
  let c = COLOR_OBJ_CACHE.get(hex);
  if (!c) {
    if (COLOR_OBJ_CACHE.size > 12000) COLOR_OBJ_CACHE.clear();
    c = new THREE.Color(hex);
    COLOR_OBJ_CACHE.set(hex, c);
  }
  return c;
}

/** Ultra-fast InstancedMesh renderer for sculpted 3D Among Us astronauts (650 closest + Lambert low-poly in High Efficiency Mode!) */
function AmongUsCrowdInstanced({ hiEff }: { hiEff: boolean }) {
  const MAX = hiEff ? 650 : 10000;
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const packRef = useRef<THREE.InstancedMesh>(null);
  const visorRef = useRef<THREE.InstancedMesh>(null);
  const legLRef = useRef<THREE.InstancedMesh>(null);
  const legRRef = useRef<THREE.InstancedMesh>(null);
  const impTagRef = useRef<THREE.InstancedMesh>(null);

  const matSuit = useMemo(
    () =>
      hiEff
        ? new THREE.MeshLambertMaterial({ color: "#ffffff" })
        : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.38, metalness: 0.12 }),
    [hiEff],
  );
  const matVisor = useMemo(
    () =>
      hiEff
        ? new THREE.MeshLambertMaterial({ color: "#7dd3fc", emissive: "#0ea5e9", emissiveIntensity: 0.25 })
        : new THREE.MeshStandardMaterial({ color: "#7dd3fc", emissive: "#0ea5e9", emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.3 }),
    [hiEff],
  );
  const matImpTag = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ef4444", toneMapped: false }), []);
  useEffect(() => () => { matSuit.dispose(); matVisor.dispose(); matImpTag.dispose(); }, [matSuit, matVisor, matImpTag]);

  useFrame(({ clock }) => {
    if (!bodyRef.current || !packRef.current || !visorRef.current || !legLRef.current || !legRRef.current || !impTagRef.current) return;
    const vNow = amongUsRuntime.actors[0];
    const clockT = amongUsRuntime.clock;
    const playerIsImp = vNow?.team === "impostor";
    const st = useGameStore.getState();
    const eff = st.amongUsEfficiencyMode || hiEff;
    const hugeCrowd = eff && amongUsRuntime.actors.length > 1000;
    const dark = amongUsRuntime.sabotage?.kind === "lights" && vNow?.alive && !playerIsImp;
    const vx = vNow?.pos.x ?? 0;
    const vz = vNow?.pos.z ?? 0;

    // Zero-alloc distance-band cutoff in High Efficiency Mode so we only render up to 650 nearest players
    let cutSq = 99999999;
    if (hiEff) {
      const capSq = dark ? 256 : 9025; // 16m dark, 95m normal
      if (amongUsRuntime.actors.length > MAX) {
        let c12 = 0;
        let c24 = 0;
        let c48 = 0;
        const actors = amongUsRuntime.actors;
        for (let i = 1; i < actors.length; i++) {
          const a = actors[i]!;
          if (a.ventId !== null) continue;
          const isPh = clockT < a.invisibleUntil;
          const vis = (a.alive && (!isPh || playerIsImp)) || (!a.alive && (!vNow || !vNow.alive));
          if (!vis) continue;
          const dx = a.pos.x - vx;
          const dz = a.pos.z - vz;
          const dSq = dx * dx + dz * dz;
          if (dSq <= 144) c12++;
          if (dSq <= 576) c24++;
          if (dSq <= 2304) c48++;
        }
        cutSq = c12 >= MAX ? 144 : c24 >= MAX ? 576 : c48 >= MAX ? 2304 : capSq;
        if (dark && cutSq > 256) cutSq = 256;
      } else {
        cutSq = capSq;
      }
    }

    const maxCull = hugeCrowd ? (dark ? 18 : amongUsRuntime.arena === "mini_backrooms" ? 175 : 225) : 9999;
    const legAnimRange = hiEff ? 28 : 55;
    let count = 0;
    let legCount = 0;
    let tagCount = 0;

    for (const actor of amongUsRuntime.actors) {
      if (actor.isPlayer || actor.ventId !== null) continue;
      const isPhantomInvis = clockT < actor.invisibleUntil;
      const viewerCanSeeGhost = !actor.alive && (!vNow || !vNow.alive);
      const visible = (actor.alive && (!isPhantomInvis || playerIsImp)) || viewerCanSeeGhost;
      if (!visible || count >= MAX) continue;
      const dxV = actor.pos.x - vx;
      const dzV = actor.pos.z - vz;
      if (hiEff) {
        if (dxV * dxV + dzV * dzV > cutSq) continue;
      } else if (hugeCrowd && (Math.abs(dxV) > maxCull || Math.abs(dzV) > maxCull)) {
        continue;
      }

      const hasDisg = actor.disguisedAsId !== null && clockT < actor.disguiseUntil;
      const dActor = hasDisg ? amongUsRuntime.actors[actor.disguisedAsId!] : null;
      const hex = dActor ? dActor.colorHex : actor.colorHex;
      const colObj = getCachedColor(hex);
      const farAnim = (hiEff || hugeCrowd) && (Math.abs(dxV) > legAnimRange || Math.abs(dzV) > legAnimRange);
      const walkPhase = clock.elapsedTime * 11 + actor.id * 1.1;
      const bob = !farAnim && actor.alive && actor.moving ? Math.abs(Math.sin(walkPhase)) * 0.08 : 0;
      const baseY = actor.alive ? bob : 0.45 + (farAnim ? 0 : Math.sin(clock.elapsedTime * 3 + actor.id) * 0.14);
      CROWD_Q.setFromAxisAngle(CROWD_UP, actor.yaw);

      // Rounded bean body
      CROWD_P.set(actor.pos.x, baseY + 1.04, actor.pos.z);
      CROWD_S.set(1.02, 1.0, 0.88);
      CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
      bodyRef.current.setMatrixAt(count, CROWD_M);
      bodyRef.current.setColorAt(count, colObj);

      const sinY = Math.sin(actor.yaw);
      const cosY = Math.cos(actor.yaw);

      // Rounded backpack (-Z)
      CROWD_P.set(actor.pos.x - sinY * 0.38, baseY + 0.92, actor.pos.z - cosY * 0.38);
      CROWD_S.set(1.12, 1.0, 0.72);
      CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
      packRef.current.setMatrixAt(count, CROWD_M);
      packRef.current.setColorAt(count, colObj);

      // Horizontal curved visor (+Z)
      CROWD_P.set(actor.pos.x + sinY * 0.34, baseY + 1.24, actor.pos.z + cosY * 0.34);
      CROWD_EULER.set(0, actor.yaw, Math.PI / 2, "YXZ");
      CROWD_VQ.setFromEuler(CROWD_EULER);
      CROWD_S.set(1.0, 1.0, 0.65);
      CROWD_M.compose(CROWD_P, CROWD_VQ, CROWD_S);
      visorRef.current.setMatrixAt(count, CROWD_M);

      // Two animated walking legs
      if (actor.alive) {
        const swing = !farAnim && actor.moving ? Math.sin(walkPhase) * 0.62 : 0;
        if (swing === 0) {
          CROWD_VQ.copy(CROWD_Q);
        } else {
          CROWD_EULER.set(swing, actor.yaw, 0, "YXZ");
          CROWD_VQ.setFromEuler(CROWD_EULER);
        }
        CROWD_P.set(actor.pos.x - cosY * 0.19, baseY + 0.32, actor.pos.z + sinY * 0.19);
        CROWD_S.set(1, 1, 1);
        CROWD_M.compose(CROWD_P, CROWD_VQ, CROWD_S);
        legLRef.current.setMatrixAt(legCount, CROWD_M);
        legLRef.current.setColorAt(legCount, colObj);

        if (swing !== 0) {
          CROWD_EULER.set(-swing, actor.yaw, 0, "YXZ");
          CROWD_VQ.setFromEuler(CROWD_EULER);
        }
        CROWD_P.set(actor.pos.x + cosY * 0.19, baseY + 0.32, actor.pos.z - sinY * 0.19);
        CROWD_M.compose(CROWD_P, CROWD_VQ, CROWD_S);
        legRRef.current.setMatrixAt(legCount, CROWD_M);
        legRRef.current.setColorAt(legCount, colObj);
        legCount++;
      }

      if (playerIsImp && actor.team === "impostor" && actor.alive) {
        CROWD_P.set(actor.pos.x, baseY + 2.18, actor.pos.z);
        CROWD_S.set(0.24, 0.24, 0.24);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        impTagRef.current.setMatrixAt(tagCount++, CROWD_M);
      }
      count++;
    }

    bodyRef.current.count = packRef.current.count = visorRef.current.count = count;
    legLRef.current.count = legRRef.current.count = legCount;
    impTagRef.current.count = tagCount;
    bodyRef.current.instanceMatrix.needsUpdate = true;
    packRef.current.instanceMatrix.needsUpdate = true;
    visorRef.current.instanceMatrix.needsUpdate = true;
    legLRef.current.instanceMatrix.needsUpdate = true;
    legRRef.current.instanceMatrix.needsUpdate = true;
    impTagRef.current.instanceMatrix.needsUpdate = true;
    if (bodyRef.current.instanceColor) bodyRef.current.instanceColor.needsUpdate = true;
    if (packRef.current.instanceColor) packRef.current.instanceColor.needsUpdate = true;
    if (legLRef.current.instanceColor) legLRef.current.instanceColor.needsUpdate = true;
    if (legRRef.current.instanceColor) legRRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[undefined, undefined, MAX]} material={matSuit} frustumCulled={false}>
        <capsuleGeometry args={hiEff ? [0.42, 0.62, 2, 6] : [0.42, 0.62, 4, 10]} />
      </instancedMesh>
      <instancedMesh ref={packRef} args={[undefined, undefined, MAX]} material={matSuit} frustumCulled={false}>
        <capsuleGeometry args={hiEff ? [0.21, 0.42, 1, 5] : [0.21, 0.42, 3, 8]} />
      </instancedMesh>
      <instancedMesh ref={visorRef} args={[undefined, undefined, MAX]} material={matVisor} frustumCulled={false}>
        <capsuleGeometry args={hiEff ? [0.16, 0.34, 2, 5] : [0.16, 0.34, 4, 8]} />
      </instancedMesh>
      <instancedMesh ref={legLRef} args={[undefined, undefined, MAX]} material={matSuit} frustumCulled={false}>
        <capsuleGeometry args={hiEff ? [0.145, 0.28, 1, 5] : [0.145, 0.28, 3, 6]} />
      </instancedMesh>
      <instancedMesh ref={legRRef} args={[undefined, undefined, MAX]} material={matSuit} frustumCulled={false}>
        <capsuleGeometry args={hiEff ? [0.145, 0.28, 1, 5] : [0.145, 0.28, 3, 6]} />
      </instancedMesh>
      <instancedMesh ref={impTagRef} args={[undefined, undefined, MAX]} material={matImpTag} frustumCulled={false}>
        <octahedronGeometry />
      </instancedMesh>
    </group>
  );
}

function AmongUsBodiesInstanced({ hiEff }: { hiEff: boolean }) {
  const MAX = hiEff ? 600 : 4000;
  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const legRef = useRef<THREE.InstancedMesh>(null);
  const cutRef = useRef<THREE.InstancedMesh>(null);
  const shaftRef = useRef<THREE.InstancedMesh>(null);
  const knobRef = useRef<THREE.InstancedMesh>(null);
  const acidRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);

  const matColored = useMemo(
    () => (hiEff ? new THREE.MeshLambertMaterial({ color: "#ffffff" }) : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45 })),
    [hiEff],
  );
  const matCut = useMemo(() => new THREE.MeshBasicMaterial({ color: "#991b1b", side: THREE.DoubleSide }), []);
  const matBone = useMemo(
    () => (hiEff ? new THREE.MeshLambertMaterial({ color: "#f8fafc" }) : new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.4 })),
    [hiEff],
  );
  const matAcid = useMemo(() => new THREE.MeshBasicMaterial({ color: "#84cc16", transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false }), []);
  const matRing = useMemo(() => new THREE.MeshBasicMaterial({ color: "#facc15", transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }), []);
  useEffect(() => () => { matColored.dispose(); matCut.dispose(); matBone.dispose(); matAcid.dispose(); matRing.dispose(); }, [matColored, matCut, matBone, matAcid, matRing]);

  useFrame(() => {
    if (!torsoRef.current || !legRef.current || !cutRef.current || !shaftRef.current || !knobRef.current || !acidRef.current || !ringRef.current) return;
    const vNow = amongUsRuntime.actors[0];
    const vx = vNow?.pos.x ?? 0;
    const vz = vNow?.pos.z ?? 0;
    let freshC = 0;
    let legC = 0;
    let knobC = 0;
    let acidC = 0;
    let ringC = 0;
    CROWD_Q.identity();
    CROWD_S.set(1, 1, 1);

    for (const b of amongUsRuntime.bodies) {
      if (b.dissolved) continue;
      if (hiEff && (Math.abs(b.x - vx) > 95 || Math.abs(b.z - vz) > 95)) continue;
      if (!b.viperAcid && freshC < MAX) {
        const bCol = getCachedColor(b.colorHex);
        CROWD_P.set(b.x, 0.47, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        torsoRef.current.setMatrixAt(freshC, CROWD_M);
        torsoRef.current.setColorAt(freshC, bCol);

        CROWD_P.set(b.x - 0.18, 0.21, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        legRef.current.setMatrixAt(legC, CROWD_M);
        legRef.current.setColorAt(legC, bCol);
        legC++;

        CROWD_P.set(b.x + 0.18, 0.21, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        legRef.current.setMatrixAt(legC, CROWD_M);
        legRef.current.setColorAt(legC, bCol);
        legC++;

        CROWD_P.set(b.x, 0.71, b.z);
        CROWD_M.compose(CROWD_P, FLAT_Q, CROWD_S);
        cutRef.current.setMatrixAt(freshC, CROWD_M);

        CROWD_P.set(b.x, 0.89, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        shaftRef.current.setMatrixAt(freshC, CROWD_M);

        CROWD_P.set(b.x - 0.08, 1.1, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        knobRef.current.setMatrixAt(knobC++, CROWD_M);

        CROWD_P.set(b.x + 0.08, 1.1, b.z);
        CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
        knobRef.current.setMatrixAt(knobC++, CROWD_M);

        freshC++;
      } else if (b.viperAcid && acidC < MAX) {
        CROWD_P.set(b.x, 0.07, b.z);
        CROWD_M.compose(CROWD_P, FLAT_Q, CROWD_S);
        acidRef.current.setMatrixAt(acidC++, CROWD_M);
      }
      if (b.noisemakerLeft > 0 && ringC < MAX) {
        CROWD_P.set(b.x, 0.45, b.z);
        CROWD_M.compose(CROWD_P, FLAT_Q, CROWD_S);
        ringRef.current.setMatrixAt(ringC++, CROWD_M);
      }
    }

    torsoRef.current.count = cutRef.current.count = shaftRef.current.count = freshC;
    legRef.current.count = legC;
    knobRef.current.count = knobC;
    acidRef.current.count = acidC;
    ringRef.current.count = ringC;
    torsoRef.current.instanceMatrix.needsUpdate = true;
    legRef.current.instanceMatrix.needsUpdate = true;
    cutRef.current.instanceMatrix.needsUpdate = true;
    shaftRef.current.instanceMatrix.needsUpdate = true;
    knobRef.current.instanceMatrix.needsUpdate = true;
    acidRef.current.instanceMatrix.needsUpdate = true;
    ringRef.current.instanceMatrix.needsUpdate = true;
    if (torsoRef.current.instanceColor) torsoRef.current.instanceColor.needsUpdate = true;
    if (legRef.current.instanceColor) legRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={torsoRef} args={[undefined, undefined, MAX]} material={matColored} frustumCulled={false}>
        <cylinderGeometry args={[0.42, 0.44, 0.48, 10]} />
      </instancedMesh>
      <instancedMesh ref={legRef} args={[undefined, undefined, MAX * 2]} material={matColored} frustumCulled={false}>
        <capsuleGeometry args={[0.14, 0.16, 3, 6]} />
      </instancedMesh>
      <instancedMesh ref={cutRef} args={[undefined, undefined, MAX]} material={matCut} frustumCulled={false}>
        <circleGeometry args={[0.38, 10]} />
      </instancedMesh>
      <instancedMesh ref={shaftRef} args={[undefined, undefined, MAX]} material={matBone} frustumCulled={false}>
        <cylinderGeometry args={[0.09, 0.09, 0.44, 6]} />
      </instancedMesh>
      <instancedMesh ref={knobRef} args={[undefined, undefined, MAX * 2]} material={matBone} frustumCulled={false}>
        <sphereGeometry args={[0.11, 6, 6]} />
      </instancedMesh>
      <instancedMesh ref={acidRef} args={[undefined, undefined, MAX]} material={matAcid} frustumCulled={false}>
        <circleGeometry args={[1.25, 12]} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[undefined, undefined, MAX]} material={matRing} frustumCulled={false}>
        <ringGeometry args={[1.5, 2.5, 16]} />
      </instancedMesh>
    </group>
  );
}

function AmongUsFootprintsInstanced() {
  const MAX = 256;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false }), []);
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(() => {
    if (!meshRef.current) return;
    let c = 0;
    CROWD_S.set(1, 1, 1);
    const fps = amongUsRuntime.footprints;
    const start = Math.max(0, fps.length - MAX);
    for (let i = start; i < fps.length; i++) {
      const fp = fps[i]!;
      CROWD_P.set(fp.x, 0.06, fp.z);
      CROWD_EULER.set(-Math.PI / 2, 0, fp.yaw);
      CROWD_Q.setFromEuler(CROWD_EULER);
      CROWD_M.compose(CROWD_P, CROWD_Q, CROWD_S);
      meshRef.current.setMatrixAt(c++, CROWD_M);
    }
    meshRef.current.count = c;
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX]} material={mat} frustumCulled={false}>
      <planeGeometry args={[0.38, 0.65]} />
    </instancedMesh>
  );
}

const MAX_CROWD_PLATES = 20;

/** Renders crisp occluded nameplates for the closest 20 visible crewmates even in 1,000-player lobbies! */
function NearbyCrowdNameplates() {
  const spriteRefs = useRef<(THREE.Sprite | null)[]>([]);
  const texCacheRef = useRef<Map<string, THREE.CanvasTexture>>(new Map());
  useEffect(() => {
    const cache = texCacheRef.current;
    return () => {
      for (const tex of cache.values()) tex.dispose();
      cache.clear();
    };
  }, []);

  useFrame(({ clock }) => {
    const vNow = amongUsRuntime.actors[0];
    if (!vNow) return;
    const st = useGameStore.getState();
    const hiEff = st.amongUsHighEfficiencyMode;
    const eff = st.amongUsEfficiencyMode || hiEff;
    const clockT = amongUsRuntime.clock;
    const playerIsImp = vNow.team === "impostor";
    const dark = amongUsRuntime.sabotage?.kind === "lights" && vNow.alive && !playerIsImp;
    const maxD = dark ? 11 : 24;

    const candidates: { actor: AmongUsActor; dist: number; y: number; app: { name: string; colorHex: string }; isImpAlly: boolean }[] = [];
    let worstIdx = -1;
    let worstDist = maxD;
    for (const actor of amongUsRuntime.actors) {
      if (actor.isPlayer || actor.ventId !== null) continue;
      const isPhantomInvis = clockT < actor.invisibleUntil;
      const viewerCanSeeGhost = !actor.alive && !vNow.alive;
      const visible = (actor.alive && (!isPhantomInvis || playerIsImp)) || viewerCanSeeGhost;
      if (!visible) continue;
      const dx = actor.pos.x - vNow.pos.x;
      const dz = actor.pos.z - vNow.pos.z;
      if (Math.abs(dx) > worstDist || Math.abs(dz) > worstDist) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > worstDist) continue;

      if (!eff && dist >= 2.6) {
        NP_EYE.set(vNow.pos.x, 1.65, vNow.pos.z);
        NP_T.set(actor.pos.x, 1.65, actor.pos.z);
        NP_DIR.copy(NP_T).sub(NP_EYE).normalize();
        if (rayBlocked(NP_EYE, NP_DIR, dist - 0.6)) continue;
      }

      const app = getDisplayAppearance(actor);
      const bob = actor.alive && actor.moving ? Math.abs(Math.sin(clock.elapsedTime * 11 + actor.id * 1.1)) * 0.08 : 0;
      const baseY = actor.alive ? bob : 0.45 + Math.sin(clock.elapsedTime * 3 + actor.id) * 0.14;
      const entry = { actor, dist, y: baseY + 2.28, app, isImpAlly: !!(playerIsImp && actor.team === "impostor") };

      if (hiEff) {
        if (candidates.length < 48) {
          candidates.push(entry);
          if (candidates.length === 48) {
            worstIdx = 0;
            worstDist = candidates[0]!.dist;
            for (let k = 1; k < 48; k++) {
              if (candidates[k]!.dist > worstDist) { worstDist = candidates[k]!.dist; worstIdx = k; }
            }
          }
        } else if (worstIdx >= 0) {
          candidates[worstIdx] = entry;
          worstIdx = 0;
          worstDist = candidates[0]!.dist;
          for (let k = 1; k < 48; k++) {
            if (candidates[k]!.dist > worstDist) { worstDist = candidates[k]!.dist; worstIdx = k; }
          }
        }
      } else {
        candidates.push(entry);
      }
    }

    candidates.sort((u, v) => u.dist - v.dist);
    const cache = texCacheRef.current;

    let shown = 0;
    let rayBudget = 0;
    for (let ci = 0; ci < candidates.length && shown < MAX_CROWD_PLATES; ci++) {
      const c = candidates[ci]!;
      if (eff && c.dist >= 2.6) {
        if (rayBudget >= 32) break;
        rayBudget++;
        NP_EYE.set(vNow.pos.x, 1.65, vNow.pos.z);
        NP_T.set(c.actor.pos.x, 1.65, c.actor.pos.z);
        NP_DIR.copy(NP_T).sub(NP_EYE).normalize();
        if (rayBlocked(NP_EYE, NP_DIR, c.dist - 0.6)) continue;
      }
      const sp = spriteRefs.current[shown++];
      if (!sp) continue;
      const key = `${c.app.name}|${c.app.colorHex}|${c.isImpAlly ? 1 : 0}`;
      let tex = cache.get(key);
      if (!tex) {
        if (cache.size > 160) {
          const oldest = cache.keys().next().value;
          if (oldest) {
            cache.get(oldest)?.dispose();
            cache.delete(oldest);
          }
        }
        tex = makeNameBadgeTexture(c.app.name, c.app.colorHex, c.isImpAlly);
        cache.set(key, tex);
      }
      const mat = sp.material as THREE.SpriteMaterial;
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      sp.position.set(c.actor.pos.x, c.y, c.actor.pos.z);
      sp.visible = true;
    }
    for (let i = shown; i < MAX_CROWD_PLATES; i++) {
      const sp = spriteRefs.current[i];
      if (sp) sp.visible = false;
    }
  });

  return (
    <group>
      {Array.from({ length: MAX_CROWD_PLATES }, (_, i) => (
        <sprite
          key={i}
          ref={(el) => { spriteRefs.current[i] = el; }}
          visible={false}
          scale={[2.35, 0.58, 1]}
        >
          <spriteMaterial transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function AmongUsScene() {
  const battleMode = useGameStore((s) => s.battleMode);
  const auState = useGameStore((s) => s.amongUsState);
  const efficiencyMode = useGameStore((s) => s.amongUsEfficiencyMode);
  const highEfficiencyMode = useGameStore((s) => s.amongUsHighEfficiencyMode);
  const efficiencyActive = efficiencyMode || highEfficiencyMode;

  useFrame(({ scene }) => {
    if (useGameStore.getState().battleMode !== "amongus") return;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      const p = amongUsRuntime.actors[0];
      const dark = amongUsRuntime.sabotage?.kind === "lights" && p && p.alive && p.team !== "impostor";
      if (dark) {
        fog.color.set("#020617");
        fog.near = 2;
        fog.far = 14;
      } else if (amongUsRuntime.arena === "mini_backrooms") {
        fog.color.set("#d8ca82");
        fog.near = 35;
        fog.far = 175;
      } else {
        fog.color.set("#13203d");
        fog.near = 88;
        fog.far = 310;
      }
    }
  });

  if (battleMode !== "amongus" || !amongUsRuntime.active) return null;

  const pActor = amongUsRuntime.actors[0];
  const isDetective = pActor?.role === "detective";
  const sab = amongUsRuntime.sabotage;
  const lightsOut = sab?.kind === "lights";

  return (
    <group>
      {auState?.arena === "mini_backrooms" ? (
        <MiniBackroomsArchitecture lightsOut={!!lightsOut} />
      ) : (
        <SkeldArchitecture lightsOut={!!lightsOut} />
      )}

      {/* Emergency Meeting Table + Glowing Button */}
      <group position={[amongUsRuntime.emergencySpot.x, 0, amongUsRuntime.emergencySpot.z]}>
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[1.9, 2.0, 0.22, 22]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.54, 0]}>
          <cylinderGeometry args={[0.55, 0.62, 0.22, 16]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
      </group>

      {/* Admin Table */}
      <group position={[amongUsRuntime.adminSpot.x, 0, amongUsRuntime.adminSpot.z]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[2.6, 1.3, 1.8]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.6, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.2, 1.4]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
      </group>

      {/* Security Cams Console */}
      <group position={[amongUsRuntime.camsSpot.x, 0, amongUsRuntime.camsSpot.z]}>
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[2.4, 1.5, 1.3]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.55, 0.68]}>
          <planeGeometry args={[1.9, 0.9]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      </group>

      {/* Ceiling Security Cam Domes */}
      {amongUsRuntime.cams.map((c) => (
        <group key={c.id} position={[c.x, 5.2, c.z]}>
          <mesh>
            <sphereGeometry args={[0.32, 10, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.28, -0.1, 0]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshBasicMaterial color={auState?.popup?.type === "cameras" ? "#ef4444" : "#22c55e"} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Task Stations */}
      {amongUsRuntime.playerTasks.map((t) => (
        <group key={t.id} position={[t.x, 0, t.z]}>
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[1.4, 2.2, 0.9]} />
            <meshStandardMaterial color={t.done ? "#065f46" : "#1e293b"} metalness={0.55} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.5, 0.47]}>
            <planeGeometry args={[1.0, 0.72]} />
            <meshBasicMaterial color={t.done ? "#10b981" : "#facc15"} toneMapped={false} />
          </mesh>
          {!t.done && (
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
              <ringGeometry args={[1.1, 1.55, 22]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}

      {/* Active Sabotage Repair Panels */}
      {sab &&
        amongUsRuntime.sabStations
          .filter((s) => s.kind === sab.kind)
          .map((s) => {
            const fixed = (s.slot === "a" && sab.fixA) || (s.slot === "b" && sab.fixB);
            if (fixed) return null;
            return (
              <group key={`${s.kind}-${s.slot}`} position={[s.x, 0, s.z]}>
                <mesh position={[0, 1.15, 0]}>
                  <boxGeometry args={[1.5, 2.2, 0.95]} />
                  <meshStandardMaterial color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.55} />
                </mesh>
                <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]}>
                  <ringGeometry args={[1.2, 1.9, 22]} />
                  <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} toneMapped={false} />
                </mesh>
              </group>
            );
          })}

      {/* Vent Grates */}
      {amongUsRuntime.vents.map((v) => (
        <group key={v.id} position={[v.x, 0.05, v.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[2.0, 2.0]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
            <ringGeometry args={[1.0, 1.15, 4]} />
            <meshBasicMaterial color="#94a3b8" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Dead Bodies (Batched InstancedMesh in Efficiency Mode / High Efficiency Mode) */}
      {efficiencyActive ? (
        <AmongUsBodiesInstanced key={highEfficiencyMode ? "bhi" : "bstd"} hiEff={highEfficiencyMode} />
      ) : (
        (auState?.bodies ?? []).map((b) => (
        <group key={b.id} position={[b.x, 0.25, b.z]}>
          {b.stage === "fresh" ? (
            <>
              {/* Classic half-cut lower torso + stubby legs + white protruding bone! */}
              <mesh position={[0, 0.22, 0]}>
                <cylinderGeometry args={[0.42, 0.44, 0.48, 12]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.45} />
              </mesh>
              <mesh position={[-0.18, -0.04, 0]}>
                <capsuleGeometry args={[0.14, 0.16, 4, 8]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.45} />
              </mesh>
              <mesh position={[0.18, -0.04, 0]}>
                <capsuleGeometry args={[0.14, 0.16, 4, 8]} />
                <meshStandardMaterial color={b.colorHex} roughness={0.45} />
              </mesh>
              <mesh position={[0, 0.46, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.38, 12]} />
                <meshBasicMaterial color="#991b1b" side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0.64, 0]}>
                <cylinderGeometry args={[0.09, 0.09, 0.44, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              <mesh position={[-0.08, 0.85, 0]}>
                <sphereGeometry args={[0.11, 8, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              <mesh position={[0.08, 0.85, 0]}>
                <sphereGeometry args={[0.11, 8, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
            </>
          ) : (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, -0.18, 0]}>
                <circleGeometry args={[1.25, 16]} />
                <meshBasicMaterial color="#84cc16" transparent opacity={0.6} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.05, 0]}>
                <boxGeometry args={[0.75, 0.24, 0.45]} />
                <meshStandardMaterial color={b.stage === "dissolving" ? b.colorHex : "#e2e8f0"} />
              </mesh>
            </group>
          )}
          {b.noisemakerLeft > 0 && (
            <group>
              <mesh rotation-x={-Math.PI / 2} position={[0, 0.2, 0]}>
                <ringGeometry args={[1.5, 2.5, 24]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
              <mesh position={[0, 8, 0]}>
                <cylinderGeometry args={[0.2, 0.4, 16, 10, 1, true]} />
                <meshBasicMaterial color="#ef4444" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>
        ))
      )}

      {/* Neutral Shapeshift Morph Sign (shows somebody shapeshifted here recently, without revealing colors) */}
      {amongUsRuntime.shiftEvidence.map((ev) => (
        <group key={ev.id} position={[ev.x, 0.08, ev.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.72, 1.05, 18]} />
            <meshBasicMaterial color="#e879f9" transparent opacity={0.88} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.1, 0]} scale={[1.05, 0.3, 1.05]}>
            <sphereGeometry args={[0.54, 12, 8]} />
            <meshBasicMaterial color="#7e22ce" transparent opacity={0.78} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.58, 0]}>
            <octahedronGeometry args={[0.2, 0]} />
            <meshBasicMaterial color="#f0abfc" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Detective Glowing Killer Footprints */}
      {isDetective &&
        (efficiencyActive ? (
          <AmongUsFootprintsInstanced />
        ) : (
          amongUsRuntime.footprints.map((fp, i) => (
            <mesh key={i} position={[fp.x, 0.06, fp.z]} rotation={[-Math.PI / 2, 0, fp.yaw]}>
              <planeGeometry args={[0.38, 0.65]} />
              <meshBasicMaterial color="#ef4444" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          ))
        ))}

      {/* Role Ability VFX */}
      {amongUsRuntime.vfx.map((fx, i) => (
        <mesh key={i} position={[fx.x, fx.y, fx.z]}>
          <sphereGeometry args={[1.2, 14, 12]} />
          <meshBasicMaterial color={fx.color} transparent opacity={0.42} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Colored Crewmate & Impostor Actors (Full Soldier below 49, Instanced Crowd up to 10,000!) */}
      {amongUsRuntime.actors.length > 48 ? (
        <>
          <AmongUsCrowdInstanced key={highEfficiencyMode ? "hi" : "std"} hiEff={highEfficiencyMode} />
          <NearbyCrowdNameplates />
        </>
      ) : (
        amongUsRuntime.actors.map((a) => <CrewActorMesh key={a.id} actor={a} viewerId={0} />)
      )}
    </group>
  );
}
