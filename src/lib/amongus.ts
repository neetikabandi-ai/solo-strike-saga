import * as THREE from "three";
import { sound } from "./sound";
import {
  AMONGUS_ROLE_INFO,
  type AmongUsBodyHud,
  type AmongUsChatMsg,
  type AmongUsHudState,
  type AmongUsMapId,
  type AmongUsMeetingHud,
  type AmongUsPopup,
  type AmongUsRole,
  type AmongUsSabotageKind,
  type AmongUsTaskHud,
  useGameStore,
} from "../store/useGameStore";
import { addDynamicBox, clampMap, moveWithCollision, rayBlocked, removeDynamicBox, setCustomWorldBoxes, type Box } from "./world";

export const AMONGUS_COLORS: readonly { name: string; hex: string }[] = [
  { name: "Red", hex: "#ef4444" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#eab308" },
  { name: "Black", hex: "#334155" },
  { name: "White", hex: "#f8fafc" },
  { name: "Purple", hex: "#a855f7" },
  { name: "Brown", hex: "#92400e" },
  { name: "Cyan", hex: "#06b6d4" },
  { name: "Lime", hex: "#84cc16" },
  { name: "Maroon", hex: "#9f1239" },
  { name: "Coral", hex: "#fb7185" },
];

export type AmongUsRoom = {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cx: number;
  cz: number;
  doors: { to: string; x: number; z: number }[];
};

export type AmongUsVent = {
  id: number;
  room: string;
  x: number;
  z: number;
  links: number[];
};

export type AmongUsCam = {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
};

export type AmongUsSabotageStation = {
  kind: AmongUsSabotageKind;
  slot: "a" | "b";
  room: string;
  x: number;
  z: number;
};

export type AmongUsDoorLock = {
  id: number;
  room: string;
  x: number;
  z: number;
  w: number;
  d: number;
  closedLeft: number;
  box: Box | null;
};

export type AmongUsActor = {
  id: number; // 0 = human player, 1..N = AI
  isPlayer: boolean;
  colorName: string;
  colorHex: string;
  role: AmongUsRole;
  team: "crewmate" | "impostor" | "neutral";
  alive: boolean;
  pos: THREE.Vector3;
  yaw: number;
  moving: boolean;
  invisibleUntil: number;
  shieldUntil: number;
  disguisedAsId: number | null;
  disguiseUntil: number;
  ventId: number | null;
  ventStayLeft: number;
  ventCd: number;
  killCd: number;
  abilityCd: number;
  visualPulseUntil: number;
  visualKind: "medbay" | "weapons" | null;
  // Bot AI
  tasksTotal: number;
  tasksDone: number;
  route: { x: number; z: number; room: string }[];
  pauseUntil: number;
  doingTaskAtSpot: boolean;
  targetRoom: string;
  lastRoom: string;
  lastRoomAt: number;
  // Memory for meetings
  seenKill: { killerColor: string; room: string; at: number } | null;
  seenVent: { whoColor: string; room: string; at: number } | null;
  seenShapeshift: { whoColor: string; room: string; at: number } | null;
  recentSightings: { color: string; room: string; at: number }[];
  roomHistory: Map<string, number>;
};

export type AmongUsBody = {
  id: number;
  victimId: number;
  colorName: string;
  colorHex: string;
  killerId: number;
  killerColorName: string;
  room: string;
  x: number;
  z: number;
  diedAt: number;
  viperAcid: boolean;
  dissolveLeft: number; // 15s -> 0 -> vanished
  dissolved: boolean;
  noisemakerLeft: number;
  reported: boolean;
  visitors: string[];
};

export type AmongUsFootprint = {
  x: number;
  z: number;
  yaw: number;
  colorHex: string;
  expiresAt: number;
};

export type AmongUsVisualFx = {
  kind: "shift" | "vanish" | "shield" | "acid";
  x: number;
  y: number;
  z: number;
  color: string;
  expiresAt: number;
};

type ArenaBlueprint = {
  arena: AmongUsMapId;
  halfW: number;
  halfD: number;
  wallColor: string;
  trimColor: string;
  boxes: Box[];
  rooms: AmongUsRoom[];
  taskSpots: { kind: AmongUsTaskHud["kind"]; label: string; room: string; x: number; z: number; visual?: boolean }[];
  vents: AmongUsVent[];
  cams: AmongUsCam[];
  sabStations: AmongUsSabotageStation[];
  doors: { room: string; x: number; z: number; w: number; d: number }[];
  adminSpot: { x: number; z: number; room: string };
  camsSpot: { x: number; z: number; room: string };
  emergencySpot: { x: number; z: number; room: string };
};

export const amongUsRuntime = {
  active: false,
  arena: "skeld" as AmongUsMapId,
  clock: 0,
  halfW: 58,
  halfD: 38,
  rooms: [] as AmongUsRoom[],
  roomMap: new Map<string, AmongUsRoom>(),
  actors: [] as AmongUsActor[],
  playerTasks: [] as AmongUsTaskHud[],
  vents: [] as AmongUsVent[],
  cams: [] as AmongUsCam[],
  sabStations: [] as AmongUsSabotageStation[],
  doors: [] as AmongUsDoorLock[],
  adminSpot: { x: 22, z: 20, room: "Admin" },
  camsSpot: { x: -40, z: 0, room: "Security" },
  emergencySpot: { x: 0, z: 0, room: "Cafeteria" },
  bodies: [] as AmongUsBody[],
  footprints: [] as AmongUsFootprint[],
  vfx: [] as AmongUsVisualFx[],
  sabotage: null as null | { kind: AmongUsSabotageKind; timer: number; maxTimer: number; fixA: boolean; fixB: boolean; label: string },
  sabotageCd: 15,
  doorCd: 8,
  meetingsLeft: 1,
  meetingCd: 15,
  roleBannerLeft: 4.5,
  trackedBotId: null as number | null,
  trackedUntil: -1,
  meeting: null as null | {
    reason: "body" | "emergency";
    callerId: number;
    callerName: string;
    callerColorHex: string;
    bodyColorName?: string;
    bodyColorHex?: string;
    bodyRoom?: string;
    timer: number;
    phase: "voting" | "results";
    resultsTimer: number;
    chat: AmongUsChatMsg[];
    votes: Map<number, number>; // voterId -> targetId (-1 skip)
    ejectText: string | null;
    ejectedId: number | null;
    botVoteCds: Map<number, number>;
  },
  popup: null as AmongUsPopup,
  winner: null as null | { winner: "crewmate" | "impostor" | "jester"; title: string; subtitle: string },
  hudAccum: 0,
  stepAccum: 0,
  footprintAccum: 0,
  nextId: 1,
};

function addRoomPerimeter(
  boxes: Box[],
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  openings: { side: "n" | "s" | "w" | "e"; center: number; width: number }[],
  wallColor: string,
  h = 4.6,
  t = 1.2,
) {
  const pushSpan = (fixed: number, a: number, b: number, horiz: boolean) => {
    const cuts = openings
      .filter((o) => (horiz ? (o.side === "n" && Math.abs(fixed - z0) < 0.1) || (o.side === "s" && Math.abs(fixed - z1) < 0.1) : (o.side === "w" && Math.abs(fixed - x0) < 0.1) || (o.side === "e" && Math.abs(fixed - x1) < 0.1)))
      .map((o) => ({ s: o.center - o.width / 2, e: o.center + o.width / 2 }))
      .sort((u, v) => u.s - v.s);
    let cur = a;
    for (const c of cuts) {
      if (c.s - cur > 0.6) {
        const len = c.s - cur;
        const mid = (cur + c.s) / 2;
        boxes.push(
          horiz
            ? { x: mid, z: fixed, w: len, d: t, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" }
            : { x: fixed, z: mid, w: t, d: len, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" },
        );
      }
      cur = Math.max(cur, c.e);
    }
    if (b - cur > 0.6) {
      const len = b - cur;
      const mid = (cur + b) / 2;
      boxes.push(
        horiz
          ? { x: mid, z: fixed, w: len, d: t, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" }
          : { x: fixed, z: mid, w: t, d: len, h, y0: 0, kind: "wall", color: wallColor, g: 0, mat: "metal" },
      );
    }
  };
  pushSpan(z0, x0, x1, true);
  pushSpan(z1, x0, x1, true);
  pushSpan(x0, z0, z1, false);
  pushSpan(x1, z0, z1, false);
}

function buildSkeldArena(): ArenaBlueprint {
  const boxes: Box[] = [];
  const wallColor = "#334155";
  const trimColor = "#1e293b";

  const rooms: AmongUsRoom[] = [
    {
      id: "cafeteria", name: "Cafeteria", x0: -14, x1: 14, z0: -14, z1: 14, cx: 0, cz: 0,
      doors: [
        { to: "upper_hall", x: -14, z: 0 },
        { to: "east_hall", x: 14, z: 0 },
        { to: "storage", x: 0, z: 14 },
      ],
    },
    {
      id: "upper_hall", name: "West Hall", x0: -34, x1: -14, z0: -10, z1: 10, cx: -24, cz: 0,
      doors: [
        { to: "cafeteria", x: -14, z: 0 },
        { to: "medbay", x: -24, z: -10 },
        { to: "electrical", x: -24, z: 10 },
        { to: "security", x: -34, z: 0 },
      ],
    },
    {
      id: "medbay", name: "Medbay", x0: -34, x1: -14, z0: -34, z1: -10, cx: -24, cz: -22,
      doors: [
        { to: "upper_hall", x: -24, z: -10 },
        { to: "upper_engine", x: -34, z: -22 },
      ],
    },
    {
      id: "electrical", name: "Electrical", x0: -34, x1: -14, z0: 10, z1: 34, cx: -24, cz: 22,
      doors: [
        { to: "upper_hall", x: -24, z: 10 },
        { to: "storage", x: -14, z: 22 },
        { to: "lower_engine", x: -34, z: 22 },
      ],
    },
    {
      id: "security", name: "Security", x0: -46, x1: -34, z0: -12, z1: 12, cx: -40, cz: 0,
      doors: [
        { to: "upper_hall", x: -34, z: 0 },
        { to: "reactor", x: -46, z: 0 },
        { to: "upper_engine", x: -40, z: -12 },
        { to: "lower_engine", x: -40, z: 12 },
      ],
    },
    {
      id: "reactor", name: "Reactor", x0: -58, x1: -46, z0: -12, z1: 12, cx: -52, cz: 0,
      doors: [{ to: "security", x: -46, z: 0 }],
    },
    {
      id: "upper_engine", name: "Upper Engine", x0: -58, x1: -34, z0: -36, z1: -12, cx: -46, cz: -24,
      doors: [
        { to: "security", x: -40, z: -12 },
        { to: "medbay", x: -34, z: -22 },
      ],
    },
    {
      id: "lower_engine", name: "Lower Engine", x0: -58, x1: -34, z0: 12, z1: 36, cx: -46, cz: 24,
      doors: [
        { to: "security", x: -40, z: 12 },
        { to: "electrical", x: -34, z: 22 },
      ],
    },
    {
      id: "storage", name: "Storage", x0: -14, x1: 14, z0: 14, z1: 36, cx: 0, cz: 25,
      doors: [
        { to: "cafeteria", x: 0, z: 14 },
        { to: "electrical", x: -14, z: 22 },
        { to: "admin", x: 14, z: 22 },
      ],
    },
    {
      id: "east_hall", name: "East Hall", x0: 14, x1: 30, z0: -14, z1: 14, cx: 22, cz: 0,
      doors: [
        { to: "cafeteria", x: 14, z: 0 },
        { to: "weapons", x: 22, z: -14 },
        { to: "admin", x: 22, z: 14 },
        { to: "navigation", x: 30, z: 0 },
      ],
    },
    {
      id: "weapons", name: "Weapons", x0: 14, x1: 34, z0: -36, z1: -14, cx: 24, cz: -25,
      doors: [{ to: "east_hall", x: 22, z: -14 }],
    },
    {
      id: "admin", name: "Admin", x0: 14, x1: 30, z0: 14, z1: 28, cx: 22, cz: 21,
      doors: [
        { to: "east_hall", x: 22, z: 14 },
        { to: "storage", x: 14, z: 22 },
        { to: "shields", x: 22, z: 28 },
      ],
    },
    {
      id: "shields", name: "Shields & Comms", x0: 14, x1: 42, z0: 28, z1: 38, cx: 28, cz: 33,
      doors: [
        { to: "admin", x: 22, z: 28 },
        { to: "navigation", x: 36, z: 28 },
      ],
    },
    {
      id: "o2", name: "O2", x0: 30, x1: 46, z0: -26, z1: -6, cx: 38, cz: -16,
      doors: [{ to: "navigation", x: 38, z: -6 }],
    },
    {
      id: "navigation", name: "Navigation", x0: 30, x1: 58, z0: -6, z1: 28, cx: 44, cz: 10,
      doors: [
        { to: "east_hall", x: 30, z: 0 },
        { to: "o2", x: 38, z: -6 },
        { to: "shields", x: 36, z: 28 },
      ],
    },
  ];

  for (const r of rooms) {
    const ops: { side: "n" | "s" | "w" | "e"; center: number; width: number }[] = [];
    for (const d of r.doors) {
      if (Math.abs(d.z - r.z0) < 0.2) ops.push({ side: "n", center: d.x, width: 5.5 });
      else if (Math.abs(d.z - r.z1) < 0.2) ops.push({ side: "s", center: d.x, width: 5.5 });
      else if (Math.abs(d.x - r.x0) < 0.2) ops.push({ side: "w", center: d.z, width: 5.5 });
      else if (Math.abs(d.x - r.x1) < 0.2) ops.push({ side: "e", center: d.z, width: 5.5 });
    }
    addRoomPerimeter(boxes, r.x0, r.x1, r.z0, r.z1, ops, wallColor, 4.6, 1.0);
  }

  // Cafeteria central Emergency Table pedestal + Storage crates for sleek cover
  boxes.push({ x: 0, z: 0, w: 3.4, d: 3.4, h: 1.2, y0: 0, kind: "wall", color: "#475569", g: 0, mat: "metal" });
  boxes.push({ x: -5, z: 25, w: 3.6, d: 3.6, h: 2.2, y0: 0, kind: "wall", color: "#78350f", g: 0, mat: "wood" });
  boxes.push({ x: 6, z: 28, w: 3.2, d: 3.2, h: 2.0, y0: 0, kind: "wall", color: "#854d0e", g: 0, mat: "wood" });

  const taskSpots: ArenaBlueprint["taskSpots"] = [
    { kind: "upload", label: "Upload Cafeteria Data", room: "Cafeteria", x: 10, z: -10 },
    { kind: "asteroids", label: "Clear Asteroids", room: "Weapons", x: 28, z: -26, visual: true },
    { kind: "filter", label: "Clean O2 Filter", room: "O2", x: 42, z: -18 },
    { kind: "upload", label: "Chart Course", room: "Navigation", x: 52, z: 8 },
    { kind: "shields", label: "Prime Shields", room: "Shields & Comms", x: 35, z: 34, visual: true },
    { kind: "wires", label: "Fix Comms Wiring", room: "Shields & Comms", x: 18, z: 34 },
    { kind: "wires", label: "Fix Admin Wiring", room: "Admin", x: 26, z: 18 },
    { kind: "upload", label: "Swipe Admin Card", room: "Admin", x: 25, z: 25 },
    { kind: "wires", label: "Fix Electrical Wiring", room: "Electrical", x: -24, z: 30 },
    { kind: "reactor_seq", label: "Calibrate Distributor", room: "Electrical", x: -30, z: 24 },
    { kind: "medbay", label: "Submit Medbay Scan", room: "Medbay", x: -24, z: -28, visual: true },
    { kind: "reactor_seq", label: "Start Reactor", room: "Reactor", x: -53, z: 0 },
    { kind: "upload", label: "Align Upper Engine", room: "Upper Engine", x: -52, z: -28 },
    { kind: "filter", label: "Fuel Lower Engine", room: "Lower Engine", x: -52, z: 28 },
  ];

  const vents: AmongUsVent[] = [
    { id: 0, room: "Upper Engine", x: -42, z: -30, links: [1, 2] },
    { id: 1, room: "Reactor", x: -54, z: 7, links: [0, 2] },
    { id: 2, room: "Lower Engine", x: -42, z: 30, links: [0, 1] },
    { id: 3, room: "Medbay", x: -18, z: -28, links: [4, 5] },
    { id: 4, room: "Security", x: -38, z: -8, links: [3, 5] },
    { id: 5, room: "Electrical", x: -30, z: 16, links: [3, 4] },
    { id: 6, room: "Cafeteria", x: 10, z: 10, links: [7, 8] },
    { id: 7, room: "Admin", x: 18, z: 17, links: [6, 8] },
    { id: 8, room: "Navigation", x: 46, z: 20, links: [6, 7, 9] },
    { id: 9, room: "Weapons", x: 18, z: -28, links: [8, 10] },
    { id: 10, room: "Shields & Comms", x: 38, z: 33, links: [8, 9] },
  ];

  const cams: AmongUsCam[] = [
    { id: 0, name: "Cafeteria Cross", x: -12, z: 0, radius: 16 },
    { id: 1, name: "West Security Hall", x: -25, z: 0, radius: 15 },
    { id: 2, name: "Admin / East Corridor", x: 22, z: 6, radius: 16 },
    { id: 3, name: "Nav / Shields Airlock", x: 36, z: 12, radius: 16 },
  ];

  const sabStations: AmongUsSabotageStation[] = [
    { kind: "lights", slot: "a", room: "Electrical", x: -18, z: 30 },
    { kind: "reactor", slot: "a", room: "Reactor", x: -53, z: -8 },
    { kind: "reactor", slot: "b", room: "Reactor", x: -53, z: 8 },
    { kind: "o2", slot: "a", room: "O2", x: 35, z: -20 },
    { kind: "o2", slot: "b", room: "Admin", x: 19, z: 24 },
    { kind: "comms", slot: "a", room: "Shields & Comms", x: 22, z: 35 },
  ];

  const doors: ArenaBlueprint["doors"] = [
    { room: "Cafeteria West", x: -14, z: 0, w: 1.1, d: 5.5 },
    { room: "Cafeteria South", x: 0, z: 14, w: 5.5, d: 1.1 },
    { room: "Medbay", x: -24, z: -10, w: 5.5, d: 1.1 },
    { room: "Electrical", x: -24, z: 10, w: 5.5, d: 1.1 },
    { room: "Storage West", x: -14, z: 22, w: 1.1, d: 5.5 },
    { room: "Security", x: -34, z: 0, w: 1.1, d: 5.5 },
  ];

  return {
    arena: "skeld",
    halfW: 58,
    halfD: 38,
    wallColor,
    trimColor,
    boxes,
    rooms,
    taskSpots,
    vents,
    cams,
    sabStations,
    doors,
    adminSpot: { x: 22, z: 20, room: "Admin" },
    camsSpot: { x: -41, z: 2, room: "Security" },
    emergencySpot: { x: 0, z: 0, room: "Cafeteria" },
  };
}

function buildMiniBackroomsArena(): ArenaBlueprint {
  const boxes: Box[] = [];
  const wallColor = "#d6be6b";
  const trimColor = "#a89249";

  // Compact 3x3 Backrooms Grid (-48..48 x -48..48)
  const rooms: AmongUsRoom[] = [
    {
      id: "lobby", name: "Main Lobby", x0: -16, x1: 16, z0: -16, z1: 16, cx: 0, cz: 0,
      doors: [
        { to: "north_gen", x: 0, z: -16 },
        { to: "south_archive", x: 0, z: 16 },
        { to: "west_breakers", x: -16, z: 0 },
        { to: "east_bio", x: 16, z: 0 },
      ],
    },
    {
      id: "north_gen", name: "North Generator", x0: -16, x1: 16, z0: -48, z1: -16, cx: 0, cz: -32,
      doors: [
        { to: "lobby", x: 0, z: -16 },
        { to: "nw_obs", x: -16, z: -32 },
        { to: "ne_ducts", x: 16, z: -32 },
      ],
    },
    {
      id: "south_archive", name: "Archive Room", x0: -16, x1: 16, z0: 16, z1: 48, cx: 0, cz: 32,
      doors: [
        { to: "lobby", x: 0, z: 16 },
        { to: "sw_maze", x: -16, z: 32 },
        { to: "se_armory", x: 16, z: 32 },
      ],
    },
    {
      id: "west_breakers", name: "Breaker Vault", x0: -48, x1: -16, z0: -16, z1: 16, cx: -32, cz: 0,
      doors: [
        { to: "lobby", x: -16, z: 0 },
        { to: "nw_obs", x: -32, z: -16 },
        { to: "sw_maze", x: -32, z: 16 },
      ],
    },
    {
      id: "east_bio", name: "Bio-Alcove", x0: 16, x1: 48, z0: -16, z1: 16, cx: 32, cz: 0,
      doors: [
        { to: "lobby", x: 16, z: 0 },
        { to: "ne_ducts", x: 32, z: -16 },
        { to: "se_armory", x: 32, z: 16 },
      ],
    },
    {
      id: "nw_obs", name: "Observation", x0: -48, x1: -16, z0: -48, z1: -16, cx: -32, cz: -32,
      doors: [
        { to: "north_gen", x: -16, z: -32 },
        { to: "west_breakers", x: -32, z: -16 },
      ],
    },
    {
      id: "ne_ducts", name: "Ventilation Ducts", x0: 16, x1: 48, z0: -48, z1: -16, cx: 32, cz: -32,
      doors: [
        { to: "north_gen", x: 16, z: -32 },
        { to: "east_bio", x: 32, z: -16 },
      ],
    },
    {
      id: "sw_maze", name: "Yellow Maze", x0: -48, x1: -16, z0: 16, z1: 48, cx: -32, cz: 32,
      doors: [
        { to: "west_breakers", x: -32, z: 16 },
        { to: "south_archive", x: -16, z: 32 },
      ],
    },
    {
      id: "se_armory", name: "Backrooms Armory", x0: 16, x1: 48, z0: 16, z1: 48, cx: 32, cz: 32,
      doors: [
        { to: "east_bio", x: 32, z: 16 },
        { to: "south_archive", x: 16, z: 32 },
      ],
    },
  ];

  for (const r of rooms) {
    const ops: { side: "n" | "s" | "w" | "e"; center: number; width: number }[] = [];
    for (const d of r.doors) {
      if (Math.abs(d.z - r.z0) < 0.2) ops.push({ side: "n", center: d.x, width: 6.2 });
      else if (Math.abs(d.z - r.z1) < 0.2) ops.push({ side: "s", center: d.x, width: 6.2 });
      else if (Math.abs(d.x - r.x0) < 0.2) ops.push({ side: "w", center: d.z, width: 6.2 });
      else if (Math.abs(d.x - r.x1) < 0.2) ops.push({ side: "e", center: d.z, width: 6.2 });
    }
    addRoomPerimeter(boxes, r.x0, r.x1, r.z0, r.z1, ops, wallColor, 4.8, 1.2);
  }

  // Interior Backrooms maze columns for sneaky ambushes & cover
  boxes.push({ x: 0, z: 0, w: 3.4, d: 3.4, h: 1.2, y0: 0, kind: "wall", color: "#854d0e", g: 0, mat: "wood" });
  boxes.push({ x: -32, z: 32, w: 7, d: 1.4, h: 4.6, y0: 0, kind: "wall", color: wallColor, g: 0 });
  boxes.push({ x: 32, z: -32, w: 1.4, d: 7, h: 4.6, y0: 0, kind: "wall", color: wallColor, g: 0 });
  boxes.push({ x: 32, z: 32, w: 5.5, d: 5.5, h: 4.6, y0: 0, kind: "wall", color: wallColor, g: 0 });

  const taskSpots: ArenaBlueprint["taskSpots"] = [
    { kind: "wires", label: "Fix Breaker Wiring", room: "Breaker Vault", x: -40, z: -6 },
    { kind: "reactor_seq", label: "Stabilize Generator", room: "North Generator", x: 0, z: -40 },
    { kind: "medbay", label: "Bio-Alcove Scan", room: "Bio-Alcove", x: 40, z: 0, visual: true },
    { kind: "upload", label: "Upload Archive Logs", room: "Archive Room", x: 8, z: 40 },
    { kind: "filter", label: "Clean Duct Filters", room: "Ventilation Ducts", x: 40, z: -40 },
    { kind: "asteroids", label: "Laser Turret Test", room: "Backrooms Armory", x: 42, z: 42, visual: true },
    { kind: "shields", label: "Prime Containment", room: "Yellow Maze", x: -40, z: 40, visual: true },
    { kind: "wires", label: "Reconnect Observation", room: "Observation", x: -40, z: -40 },
    { kind: "upload", label: "Sync Lobby Terminal", room: "Main Lobby", x: 10, z: -10 },
  ];

  const vents: AmongUsVent[] = [
    { id: 0, room: "Observation", x: -24, z: -40, links: [1, 2] },
    { id: 1, room: "Breaker Vault", x: -40, z: 8, links: [0, 2] },
    { id: 2, room: "Yellow Maze", x: -24, z: 40, links: [0, 1, 3] },
    { id: 3, room: "Archive Room", x: -10, z: 40, links: [2, 4] },
    { id: 4, room: "Backrooms Armory", x: 24, z: 40, links: [3, 5] },
    { id: 5, room: "Bio-Alcove", x: 40, z: -8, links: [4, 6] },
    { id: 6, room: "Ventilation Ducts", x: 24, z: -40, links: [5, 0] },
  ];

  const cams: AmongUsCam[] = [
    { id: 0, name: "Main Lobby Hall", x: 0, z: 8, radius: 17 },
    { id: 1, name: "North Generator", x: 0, z: -26, radius: 17 },
    { id: 2, name: "West Breaker Cross", x: -28, z: 0, radius: 17 },
    { id: 3, name: "East Bio Corridor", x: 28, z: 0, radius: 17 },
  ];

  const sabStations: AmongUsSabotageStation[] = [
    { kind: "lights", slot: "a", room: "Breaker Vault", x: -42, z: 0 },
    { kind: "reactor", slot: "a", room: "North Generator", x: -10, z: -42 },
    { kind: "reactor", slot: "b", room: "North Generator", x: 10, z: -42 },
    { kind: "o2", slot: "a", room: "Ventilation Ducts", x: 40, z: -22 },
    { kind: "o2", slot: "b", room: "Archive Room", x: -10, z: 32 },
    { kind: "comms", slot: "a", room: "Archive Room", x: 10, z: 36 },
  ];

  const doors: ArenaBlueprint["doors"] = [
    { room: "Lobby North", x: 0, z: -16, w: 6.2, d: 1.2 },
    { room: "Lobby South", x: 0, z: 16, w: 6.2, d: 1.2 },
    { room: "Lobby West", x: -16, z: 0, w: 1.2, d: 6.2 },
    { room: "Lobby East", x: 16, z: 0, w: 1.2, d: 6.2 },
  ];

  return {
    arena: "mini_backrooms",
    halfW: 50,
    halfD: 50,
    wallColor,
    trimColor,
    boxes,
    rooms,
    taskSpots,
    vents,
    cams,
    sabStations,
    doors,
    adminSpot: { x: 0, z: 22, room: "Archive Room" },
    camsSpot: { x: -26, z: -24, room: "Observation" },
    emergencySpot: { x: 0, z: 0, room: "Main Lobby" },
  };
}

export function getAmongUsRoomAt(x: number, z: number): AmongUsRoom {
  for (const r of amongUsRuntime.rooms) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  }
  let best = amongUsRuntime.rooms[0]!;
  let bestD = Infinity;
  for (const r of amongUsRuntime.rooms) {
    const d = Math.hypot(x - r.cx, z - r.cz);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function buildWaypointRoute(fromRoomId: string, toRoomId: string, tx: number, tz: number): { x: number; z: number; room: string }[] {
  const from = amongUsRuntime.roomMap.get(fromRoomId);
  const to = amongUsRuntime.roomMap.get(toRoomId);
  if (!from || !to) return [{ x: tx, z: tz, room: toRoomId }];
  if (from.id === to.id) return [{ x: tx, z: tz, room: to.name }];

  // BFS shortest room path through real doorways
  const queue: string[] = [from.id];
  const parent = new Map<string, { prev: string; doorX: number; doorZ: number } | null>([[from.id, null]]);
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (curId === to.id) break;
    const cur = amongUsRuntime.roomMap.get(curId);
    if (!cur) continue;
    for (const d of cur.doors) {
      if (!parent.has(d.to)) {
        parent.set(d.to, { prev: curId, doorX: d.x, doorZ: d.z });
        queue.push(d.to);
      }
    }
  }
  const steps: { x: number; z: number; room: string }[] = [];
  let cur: string | undefined = to.id;
  while (cur && cur !== from.id) {
    const link = parent.get(cur);
    if (!link) break;
    const rObj = amongUsRuntime.roomMap.get(cur);
    steps.push({ x: rObj ? rObj.cx : tx, z: rObj ? rObj.cz : tz, room: rObj?.name ?? cur });
    steps.push({ x: link.doorX, z: link.doorZ, room: rObj?.name ?? cur });
    cur = link.prev;
  }
  steps.reverse();
  if (steps.length > 0) {
    steps[steps.length - 1] = { x: tx, z: tz, room: to.name };
  } else {
    steps.push({ x: tx, z: tz, room: to.name });
  }
  return steps;
}

const CREW_SPECIALS: AmongUsRole[] = ["engineer", "scientist", "noisemaker", "tracker", "detective"];
const IMP_SPECIALS: AmongUsRole[] = ["shapeshifter", "phantom", "viper"];

export function initAmongUsMatch(playerOutPos: THREE.Vector3) {
  const st = useGameStore.getState();
  const arena = st.amongUsMap;
  const bp = arena === "mini_backrooms" ? buildMiniBackroomsArena() : buildSkeldArena();
  setCustomWorldBoxes(bp.boxes);

  amongUsRuntime.active = true;
  amongUsRuntime.arena = bp.arena;
  amongUsRuntime.clock = 0;
  amongUsRuntime.halfW = bp.halfW;
  amongUsRuntime.halfD = bp.halfD;
  amongUsRuntime.rooms = bp.rooms;
  amongUsRuntime.roomMap = new Map(bp.rooms.map((r) => [r.id, r]));
  amongUsRuntime.vents = bp.vents.map((v) => ({ ...v, links: [...v.links] }));
  amongUsRuntime.cams = bp.cams.map((c) => ({ ...c }));
  amongUsRuntime.sabStations = bp.sabStations.map((s) => ({ ...s }));
  amongUsRuntime.doors = bp.doors.map((d, id) => ({ ...d, id, closedLeft: 0, box: null }));
  amongUsRuntime.adminSpot = bp.adminSpot;
  amongUsRuntime.camsSpot = bp.camsSpot;
  amongUsRuntime.emergencySpot = bp.emergencySpot;
  amongUsRuntime.bodies = [];
  amongUsRuntime.footprints = [];
  amongUsRuntime.vfx = [];
  amongUsRuntime.sabotage = null;
  amongUsRuntime.sabotageCd = 16;
  amongUsRuntime.doorCd = 10;
  amongUsRuntime.meetingsLeft = 1;
  amongUsRuntime.meetingCd = 14;
  amongUsRuntime.roleBannerLeft = 4.5;
  amongUsRuntime.trackedBotId = null;
  amongUsRuntime.trackedUntil = -1;
  amongUsRuntime.meeting = null;
  amongUsRuntime.popup = null;
  amongUsRuntime.winner = null;
  amongUsRuntime.hudAccum = 0;
  amongUsRuntime.stepAccum = 0;
  amongUsRuntime.footprintAccum = 0;

  const totalPlayers = Math.max(6, Math.min(14, st.amongUsPlayers));
  const impCount = Math.min(Math.max(1, Math.floor(totalPlayers / 3)), st.amongUsImpostors);
  const colors = [...AMONGUS_COLORS].slice(0, totalPlayers);
  // Shuffle colors so player gets varied colors each run
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [colors[i], colors[j]] = [colors[j]!, colors[i]!];
  }

  // Assign Roles honoring Player Role Preference
  const roles = new Array<AmongUsRole>(totalPlayers).fill("crewmate");
  const pref = st.amongUsRolePref;
  const isPrefImp = pref === "impostor" || pref === "shapeshifter" || pref === "phantom" || pref === "viper";
  const isPrefCrew = pref === "crewmate" || pref === "engineer" || pref === "scientist" || pref === "noisemaker" || pref === "tracker" || pref === "detective" || pref === "guardian_angel";
  const isPrefJester = pref === "jester";

  const playerStartsImp = isPrefImp || (pref === "random" && Math.random() < impCount / totalPlayers);
  const impIndices = new Set<number>();
  if (playerStartsImp) impIndices.add(0);
  while (impIndices.size < impCount) {
    const r = playerStartsImp ? Math.floor(Math.random() * totalPlayers) : 1 + Math.floor(Math.random() * (totalPlayers - 1));
    if (!isPrefCrew && !isPrefJester && r === 0) impIndices.add(0);
    else if (r > 0) impIndices.add(r);
  }
  const impList = Array.from(impIndices);
  impList.forEach((idx, k) => {
    if (idx === 0 && isPrefImp && pref !== "impostor") {
      roles[idx] = pref;
    } else if (k === 0) {
      roles[idx] = IMP_SPECIALS[Math.floor(Math.random() * IMP_SPECIALS.length)]!;
    } else if (k === 1) {
      roles[idx] = Math.random() < 0.75 ? IMP_SPECIALS[(Math.floor(Math.random() * IMP_SPECIALS.length))]! : "impostor";
    } else {
      roles[idx] = "viper";
    }
  });

  // Assign Optional Jester
  const jesterEligible = st.amongUsJesterEnabled || isPrefJester;
  let jesterIdx = -1;
  if (jesterEligible && totalPlayers >= 7) {
    if (isPrefJester) {
      jesterIdx = 0;
      roles[0] = "jester";
    } else if (!playerStartsImp && pref === "random" && Math.random() < 0.2) {
      jesterIdx = 0;
      roles[0] = "jester";
    } else if (!isPrefCrew) {
      const candidates = Array.from({ length: totalPlayers - 1 }, (_, i) => i + 1).filter((idx) => !impIndices.has(idx));
      if (candidates.length > 0 && Math.random() < 0.65) {
        jesterIdx = candidates[Math.floor(Math.random() * candidates.length)]!;
        roles[jesterIdx] = "jester";
      }
    }
  }

  // Assign Crewmate Special Roles
  const crewIndices = Array.from({ length: totalPlayers }, (_, i) => i).filter((i) => !impIndices.has(i) && i !== jesterIdx);
  if (isPrefCrew && roles[0] !== "jester") {
    roles[0] = pref === "guardian_angel" ? "crewmate" : pref;
  }
  const usedCrewSpecial = new Set<AmongUsRole>(isPrefCrew && roles[0] !== "crewmate" ? [roles[0]!] : []);
  for (const idx of crewIndices) {
    if (idx === 0 && isPrefCrew) continue;
    const avail = CREW_SPECIALS.filter((r) => !usedCrewSpecial.has(r));
    if (avail.length > 0) {
      const picked = avail[Math.floor(Math.random() * avail.length)]!;
      roles[idx] = picked;
      usedCrewSpecial.add(picked);
    }
  }

  // Spawn everyone cleanly around the Emergency Table
  amongUsRuntime.actors = colors.map((col, idx) => {
    const ang = (idx / colors.length) * Math.PI * 2;
    const rSpawn = 6.5;
    const sx = Math.cos(ang) * rSpawn;
    const sz = Math.sin(ang) * rSpawn;
    const role = roles[idx]!;
    const team: AmongUsActor["team"] =
      role === "jester" ? "neutral" : role === "impostor" || role === "shapeshifter" || role === "phantom" || role === "viper" ? "impostor" : "crewmate";
    const actor: AmongUsActor = {
      id: idx,
      isPlayer: idx === 0,
      colorName: idx === 0 ? `${col.name} (YOU)` : col.name,
      colorHex: col.hex,
      role,
      team,
      alive: true,
      pos: new THREE.Vector3(sx, 0, sz),
      yaw: ang + Math.PI,
      moving: false,
      invisibleUntil: -1,
      shieldUntil: -1,
      disguisedAsId: null,
      disguiseUntil: -1,
      ventId: null,
      ventStayLeft: 0,
      ventCd: 0,
      killCd: st.amongUsKillCd * 0.65,
      abilityCd: 6,
      visualPulseUntil: -1,
      visualKind: null,
      tasksTotal: team === "crewmate" ? 5 : 0,
      tasksDone: 0,
      route: [],
      pauseUntil: 1.8 + Math.random() * 2.5,
      doingTaskAtSpot: false,
      targetRoom: bp.rooms[0]!.id,
      lastRoom: bp.rooms[0]!.name,
      lastRoomAt: 0,
      seenKill: null,
      seenVent: null,
      seenShapeshift: null,
      recentSightings: [],
      roomHistory: new Map([[bp.rooms[0]!.name, 0]]),
    };
    return actor;
  });

  // Assign 5 interactive Tasks to human player (or fake task markers if Impostor/Jester)
  const shuffledSpots = [...bp.taskSpots].sort(() => Math.random() - 0.5).slice(0, 5);
  amongUsRuntime.playerTasks = shuffledSpots.map((t, i) => ({
    id: i,
    kind: t.kind,
    label: t.label,
    room: t.room,
    x: t.x,
    z: t.z,
    done: false,
    visual: t.visual,
  }));

  const pActor = amongUsRuntime.actors[0]!;
  playerOutPos.copy(pActor.pos);
  syncAmongUsHud();
}

export function getDisplayAppearance(actor: AmongUsActor): { name: string; colorName: string; colorHex: string } {
  if (actor.disguisedAsId !== null && amongUsRuntime.clock < actor.disguiseUntil) {
    const target = amongUsRuntime.actors[actor.disguisedAsId];
    if (target) {
      return { name: target.colorName, colorName: target.colorName.replace(" (YOU)", ""), colorHex: target.colorHex };
    }
  }
  return { name: actor.colorName, colorName: actor.colorName.replace(" (YOU)", ""), colorHex: actor.colorHex };
}

function getEffectiveSightDist(actor: AmongUsActor): number {
  if (amongUsRuntime.sabotage?.kind === "lights" && actor.team !== "impostor") return 9.5;
  return 24;
}

function checkWinConditions() {
  if (amongUsRuntime.winner) return;
  const aliveCrew = amongUsRuntime.actors.filter((a) => a.alive && a.team === "crewmate").length;
  const aliveImp = amongUsRuntime.actors.filter((a) => a.alive && a.team === "impostor").length;

  let tasksDone = 0;
  let tasksTotal = 0;
  for (const a of amongUsRuntime.actors) {
    if (a.team !== "crewmate") continue;
    if (a.isPlayer) {
      tasksTotal += amongUsRuntime.playerTasks.length;
      tasksDone += amongUsRuntime.playerTasks.filter((t) => t.done).length;
    } else {
      tasksTotal += a.tasksTotal;
      tasksDone += a.tasksDone;
    }
  }
  if (tasksTotal > 0 && tasksDone >= tasksTotal) {
    finishAmongUsMatch("crewmate", "CREWMATES VICTORY!", "All ship tasks were completed cleanly!");
    return;
  }
  if (aliveImp <= 0) {
    finishAmongUsMatch("crewmate", "CREWMATES VICTORY!", "Every Impostor has been ejected into the void!");
    return;
  }
  if (aliveImp >= aliveCrew + amongUsRuntime.actors.filter((a) => a.alive && a.team === "neutral").length) {
    finishAmongUsMatch("impostor", "IMPOSTORS VICTORY!", "Impostors outnumbered the remaining Crewmates!");
  }
}

function finishAmongUsMatch(winner: "crewmate" | "impostor" | "jester", title: string, subtitle: string) {
  if (amongUsRuntime.winner) return;
  amongUsRuntime.winner = { winner, title, subtitle };
  amongUsRuntime.popup = null;
  amongUsRuntime.meeting = null;
  const p = amongUsRuntime.actors[0];
  const playerWon = p ? p.team === winner || (winner === "jester" && p.role === "jester") : false;
  sound.matchResult(playerWon);
  useGameStore.getState().recordCareerEnd(playerWon);
  useGameStore.setState({ phase: playerWon ? "won" : "dead", paused: false });
  syncAmongUsHud();
}

function toggleBlastDoorsForSabotage() {
  const st = useGameStore.getState();
  amongUsRuntime.doorCd = 20;
  for (const door of amongUsRuntime.doors) {
    if (door.closedLeft <= 0) {
      const box: Box = { x: door.x, z: door.z, w: door.w, d: door.d, h: 4.5, y0: 0, kind: "wall", color: "#991b1b", g: 0, mat: "metal" };
      door.box = box;
      addDynamicBox(box);
    }
    door.closedLeft = 10;
  }
  sound.bossAlert();
  st.pushFeed("🚪 BLAST DOORS SEALED across sector corridors for 10s!");
}

export function triggerSabotage(kind: AmongUsSabotageKind | "doors", fromPlayer = false) {
  if (amongUsRuntime.winner || amongUsRuntime.meeting) return false;
  if (kind === "doors") {
    if (amongUsRuntime.doorCd > 0) return false;
    toggleBlastDoorsForSabotage();
    if (fromPlayer) {
      amongUsRuntime.popup = null;
      syncAmongUsHud();
    }
    return true;
  }
  if (amongUsRuntime.sabotage || amongUsRuntime.sabotageCd > 0) return false;
  const labels: Record<AmongUsSabotageKind, string> = {
    lights: "💡 LIGHTS OUT — Repair Electrical Breaker!",
    reactor: "☢️ REACTOR MELTDOWN — Hold Both Pads!",
    o2: "💨 O2 DEPLETING — Reset O2 + Admin Filters!",
    comms: "📡 COMMS JAMMED — Restore Comms Panel!",
  };
  const maxTimer = kind === "reactor" || kind === "o2" ? 40 : 999;
  amongUsRuntime.sabotage = { kind, timer: maxTimer, maxTimer, fixA: false, fixB: false, label: labels[kind] };
  amongUsRuntime.sabotageCd = 28;
  sound.bossAlert();
  useGameStore.getState().pushFeed(`🚨 SABOTAGE: ${labels[kind]}`);
  if (fromPlayer) {
    amongUsRuntime.popup = null;
    syncAmongUsHud();
  }
  return true;
}

export function fixSabotageSlot(slot: "a" | "b") {
  const sab = amongUsRuntime.sabotage;
  if (!sab) return;
  if (sab.kind === "lights" || sab.kind === "comms") {
    amongUsRuntime.sabotage = null;
    sound.consumableDone("shield");
    useGameStore.getState().pushFeed(`🔧 ${sab.kind === "lights" ? "Lights restored" : "Comms restored"}!`);
    syncAmongUsHud();
    return;
  }
  if (slot === "a") sab.fixA = true;
  if (slot === "b") sab.fixB = true;
  sound.uiClick();
  if (sab.fixA && sab.fixB) {
    amongUsRuntime.sabotage = null;
    sound.consumableDone("shield");
    useGameStore.getState().pushFeed(`✅ ${sab.kind === "reactor" ? "Reactor Stabilized" : "O2 Restored"}!`);
  }
  syncAmongUsHud();
}

export function attemptKillActor(killer: AmongUsActor, target: AmongUsActor): boolean {
  if (!killer.alive || !target.alive || killer.id === target.id || target.team === "impostor") return false;
  if (killer.killCd > 0 || killer.ventId !== null || target.ventId !== null) return false;
  if (amongUsRuntime.clock < killer.invisibleUntil) return false; // Phantom must uncloak!

  // Guardian Angel shield block check!
  if (amongUsRuntime.clock < target.shieldUntil) {
    killer.killCd = useGameStore.getState().amongUsKillCd * 0.5;
    target.shieldUntil = -1;
    amongUsRuntime.vfx.push({ kind: "shield", x: target.pos.x, y: 1.4, z: target.pos.z, color: "#38bdf8", expiresAt: amongUsRuntime.clock + 1.2 });
    sound.hitmarker(false);
    if (killer.isPlayer || target.isPlayer) {
      useGameStore.getState().pushFeed(`🛡 Guardian Angel Shield deflected an assassination on ${target.colorName}!`);
    }
    return false;
  }

  killer.killCd = useGameStore.getState().amongUsKillCd;
  target.alive = false;
  target.moving = false;
  target.route = [];
  const killApp = getDisplayAppearance(killer);
  const room = getAmongUsRoomAt(target.pos.x, target.pos.z);

  // Move killer slightly onto kill spot like classic Among Us
  killer.pos.x = target.pos.x;
  killer.pos.z = target.pos.z;

  const body: AmongUsBody = {
    id: amongUsRuntime.nextId++,
    victimId: target.id,
    colorName: target.colorName.replace(" (YOU)", ""),
    colorHex: target.colorHex,
    killerId: killer.id,
    killerColorName: killApp.colorName,
    room: room.name,
    x: target.pos.x,
    z: target.pos.z,
    diedAt: amongUsRuntime.clock,
    viperAcid: killer.role === "viper",
    dissolveLeft: killer.role === "viper" ? 15 : 9999,
    dissolved: false,
    noisemakerLeft: target.role === "noisemaker" ? 11 : 0,
    reported: false,
    visitors: Array.from(target.roomHistory.keys()),
  };
  amongUsRuntime.bodies.push(body);

  if (killer.role === "viper") {
    amongUsRuntime.vfx.push({ kind: "acid", x: target.pos.x, y: 0.3, z: target.pos.z, color: "#84cc16", expiresAt: amongUsRuntime.clock + 1.5 });
  }
  if (target.role === "noisemaker") {
    sound.bossAlert();
    useGameStore.getState().pushFeed(`📢 NOISEMAKER ALERT! ${body.colorName}'s distress siren is ringing in ${room.name}!`);
  }

  // Become Guardian Angel if a Crewmate dies & no Guardian Angel yet
  if (target.team === "crewmate" && !amongUsRuntime.actors.some((a) => a.role === "guardian_angel")) {
    target.role = "guardian_angel";
    target.abilityCd = 8;
    if (target.isPlayer) {
      useGameStore.getState().pushFeed("🪽 You fell in battle and awakened as a GUARDIAN ANGEL! Press [T] near teammates to Shield them!");
    }
  }

  if (target.isPlayer) {
    sound.hurt(false);
    useGameStore.getState().pushFeed(`☠ You were eliminated by ${killer.colorName}! Finish Ghost Tasks or watch!`);
  } else if (killer.isPlayer) {
    sound.elim();
    useGameStore.getState().pushFeed(`🗡 Eliminated ${body.colorName}${killer.role === "viper" ? " (Viper Acid dissolving in 15s!)" : ""}`);
  }

  // Witness checks
  for (const w of amongUsRuntime.actors) {
    if (!w.alive || w.isPlayer || w.id === killer.id || w.id === target.id) continue;
    if (Math.hypot(w.pos.x - body.x, w.pos.z - body.z) <= getEffectiveSightDist(w)) {
      const EYE = new THREE.Vector3(w.pos.x, 1.4, w.pos.z);
      const T = new THREE.Vector3(body.x, 1.4, body.z);
      const dir = T.clone().sub(EYE);
      const dist = dir.length();
      if (dist < 1.2 || !rayBlocked(EYE, dir.normalize(), dist - 0.6)) {
        w.seenKill = { killerColor: killApp.colorName, room: room.name, at: amongUsRuntime.clock };
      }
    }
  }

  checkWinConditions();
  return true;
}

export function startAmongUsMeeting(caller: AmongUsActor, reason: "body" | "emergency", body?: AmongUsBody) {
  if (amongUsRuntime.winner || amongUsRuntime.meeting) return;
  if (reason === "emergency" && (amongUsRuntime.sabotage || amongUsRuntime.meetingCd > 0)) return;
  if (body) body.reported = true;
  amongUsRuntime.popup = null;
  amongUsRuntime.sabotage = null; // Meeting clears active sabotages cleanly except resetting states
  for (const d of amongUsRuntime.doors) {
    d.closedLeft = 0;
    if (d.box) { removeDynamicBox(d.box); d.box = null; }
  }
  // Reset positions around the Cafeteria / Lobby Emergency Table
  const n = amongUsRuntime.actors.length;
  amongUsRuntime.actors.forEach((a, idx) => {
    a.ventId = null;
    a.invisibleUntil = -1;
    a.disguisedAsId = null;
    a.moving = false;
    a.route = [];
    if (a.alive) {
      const ang = (idx / Math.max(1, n)) * Math.PI * 2;
      a.pos.set(Math.cos(ang) * 6.5, 0, Math.sin(ang) * 6.5);
      a.yaw = ang + Math.PI;
    }
  });
  amongUsRuntime.bodies = [];
  amongUsRuntime.footprints = [];

  // Build AI testimony chat based on real observed evidence!
  const chat: AmongUsChatMsg[] = [];
  let chatId = 1;
  const callerName = caller.colorName;
  if (reason === "body" && body) {
    chat.push({ id: chatId++, sender: callerName, colorHex: caller.colorHex, text: `Dead body (${body.colorName}) reported in ${body.room}!` });
  } else {
    chat.push({ id: chatId++, sender: callerName, colorHex: caller.colorHex, text: `Called an Emergency Meeting at the table!` });
  }

  const suspects = new Map<number, number>(); // actorId -> suspicion weight
  for (const bot of amongUsRuntime.actors) {
    if (!bot.alive || bot.isPlayer) continue;
    let line = "";
    if (bot.team === "crewmate") {
      if (bot.seenKill && amongUsRuntime.clock - bot.seenKill.at < 28) {
        line = `I SAW ${bot.seenKill.killerColor} kill right inside ${bot.seenKill.room}!! Vote ${bot.seenKill.killerColor}!`;
        const blamed = amongUsRuntime.actors.find((a) => a.colorName.replace(" (YOU)", "") === bot.seenKill!.killerColor);
        if (blamed && blamed.alive) suspects.set(blamed.id, (suspects.get(blamed.id) ?? 0) + 5);
      } else if (bot.seenVent && amongUsRuntime.clock - bot.seenVent.at < 25) {
        line = `${bot.seenVent.whoColor} vented near ${bot.seenVent.room}!`;
        const blamed = amongUsRuntime.actors.find((a) => a.colorName.replace(" (YOU)", "") === bot.seenVent!.whoColor);
        if (blamed && blamed.alive) suspects.set(blamed.id, (suspects.get(blamed.id) ?? 0) + 3);
      } else if (bot.seenShapeshift && amongUsRuntime.clock - bot.seenShapeshift.at < 28) {
        line = `WATCH OUT! Someone Shapeshifted in ${bot.seenShapeshift.room}!`;
      } else if (bot.role === "scientist" && body) {
        const ago = Math.max(1, Math.round(amongUsRuntime.clock - body.diedAt));
        line = `Scientist Vitals: ${body.colorName} died ${ago}s ago!`;
      } else if (bot.role === "detective" && body) {
        const recent = body.visitors.filter((v) => v !== body.colorName).slice(-2);
        line = recent.length > 0 ? `Forensics: ${recent.join(" & ")} visited ${body.room} near death!` : `No clear prints in ${body.room}.`;
      } else if (bot.recentSightings.length > 0 && Math.random() < 0.7) {
        const s = bot.recentSightings[bot.recentSightings.length - 1]!;
        line = `I was in ${bot.lastRoom}; saw ${s.color} around ${s.room}.`;
      } else {
        line = `I was doing tasks in ${bot.lastRoom}. Any leads?`;
      }
    } else if (bot.role === "jester") {
      line = `Uhh... I was totally NOT near ${body?.room ?? "Vent"}... don't look at me 👀`;
    } else {
      // Impostor alibi + occasional blame deflect
      if (Math.random() < 0.35 && bot.recentSightings.length > 0) {
        const frame = bot.recentSightings[0]!;
        line = `Pretty sure I saw ${frame.color} acting sus near ${body?.room ?? frame.room}.`;
        const blamed = amongUsRuntime.actors.find((a) => a.colorName.replace(" (YOU)", "") === frame.color);
        if (blamed && blamed.alive && blamed.team !== "impostor") suspects.set(blamed.id, (suspects.get(blamed.id) ?? 0) + 1);
      } else {
        line = `I was nowhere near ${body?.room ?? "there"} — busy in ${bot.lastRoom}.`;
      }
    }
    if (chat.length < 9 && line) {
      chat.push({ id: chatId++, sender: bot.colorName, colorHex: bot.colorHex, text: line });
    }
  }

  const botVoteCds = new Map<number, number>();
  for (const a of amongUsRuntime.actors) {
    if (a.alive && !a.isPlayer) botVoteCds.set(a.id, 1.8 + Math.random() * 6.5);
  }

  // Store suspects bias subtly via meeting votes logic later
  amongUsRuntime.meeting = {
    reason,
    callerId: caller.id,
    callerName,
    callerColorHex: caller.colorHex,
    bodyColorName: body?.colorName,
    bodyColorHex: body?.colorHex,
    bodyRoom: body?.room,
    timer: 32,
    phase: "voting",
    resultsTimer: 0,
    chat,
    votes: new Map(),
    ejectText: null,
    ejectedId: null,
    botVoteCds,
  };

  if (typeof document !== "undefined") document.exitPointerLock?.();
  sound.bossAlert();
  syncAmongUsHud();
}

export function castAmongUsVote(voterId: number, targetId: number) {
  const m = amongUsRuntime.meeting;
  if (!m || m.phase !== "voting") return;
  const voter = amongUsRuntime.actors[voterId];
  if (!voter || !voter.alive || m.votes.has(voterId)) return;
  m.votes.set(voterId, targetId);
  if (voterId === 0) sound.uiClick();

  const aliveCount = amongUsRuntime.actors.filter((a) => a.alive).length;
  if (m.votes.size >= aliveCount) {
    resolveAmongUsVotes();
  } else {
    syncAmongUsHud();
  }
}

export function sendPlayerMeetingChat(text: string) {
  const m = amongUsRuntime.meeting;
  const p = amongUsRuntime.actors[0];
  const clean = text.trim();
  if (!m || !p || !p.alive || !clean) return;
  m.chat.push({ id: m.chat.length + 1, sender: p.colorName, colorHex: p.colorHex, text: clean.slice(0, 90) });
  syncAmongUsHud();
}

function resolveAmongUsVotes() {
  const m = amongUsRuntime.meeting;
  if (!m || m.phase !== "voting") return;
  const tally = new Map<number, number>();
  for (const target of m.votes.values()) {
    tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  let topTarget = -1;
  let topVotes = 0;
  let tie = false;
  for (const [target, count] of tally.entries()) {
    if (count > topVotes) {
      topVotes = count;
      topTarget = target;
      tie = false;
    } else if (count === topVotes) {
      tie = true;
    }
  }

  let ejectText = tie ? "No one was ejected. (Tie Vote)" : topTarget === -1 ? "No one was ejected. (Skipped)" : "";
  let ejectedId: number | null = null;
  if (!tie && topTarget >= 0) {
    const ejected = amongUsRuntime.actors[topTarget];
    if (ejected && ejected.alive) {
      ejected.alive = false;
      ejectedId = ejected.id;
      const confirm = useGameStore.getState().amongUsConfirmEjects;
      const roleWord = ejected.team === "impostor" ? `An Impostor (${AMONGUS_ROLE_INFO[ejected.role].name})` : ejected.role === "jester" ? "The Jester!" : `not An Impostor`;
      const remImp = amongUsRuntime.actors.filter((a) => a.alive && a.team === "impostor").length;
      ejectText = confirm
        ? `${ejected.colorName} was ${roleWord}. ${remImp} Impostor${remImp === 1 ? "" : "s"} remain.`
        : `${ejected.colorName} was ejected.`;
    }
  }
  m.phase = "results";
  m.resultsTimer = 4.2;
  m.ejectText = ejectText;
  m.ejectedId = ejectedId;
  sound.supplyDropSignal();
  syncAmongUsHud();
}

export function completePlayerTask(taskId: number) {
  const t = amongUsRuntime.playerTasks.find((x) => x.id === taskId);
  if (!t || t.done) return;
  t.done = true;
  const p = amongUsRuntime.actors[0];
  if (p) {
    p.tasksDone++;
    if (t.visual && useGameStore.getState().amongUsVisualTasks) {
      p.visualKind = t.kind === "medbay" ? "medbay" : "weapons";
      p.visualPulseUntil = amongUsRuntime.clock + 4.5;
    }
  }
  amongUsRuntime.popup = null;
  sound.consumableDone("shield");
  useGameStore.getState().pushFeed(`✅ Completed Task: ${t.label}`);
  checkWinConditions();
  syncAmongUsHud();
}

export function triggerPlayerAmongUsAction(action: "kill" | "report" | "vent" | "task" | "ability" | "emergency" | "sab_fix" | "cam_switch", extra?: number) {
  if (!amongUsRuntime.active || amongUsRuntime.winner) return;
  const p = amongUsRuntime.actors[0];
  if (!p) return;

  if (action === "kill") {
    if (p.role === "tracker" && p.alive) {
      const target = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 5.5);
      if (target && p.abilityCd <= 0) {
        amongUsRuntime.trackedBotId = target.id;
        amongUsRuntime.trackedUntil = amongUsRuntime.clock + 25;
        p.abilityCd = 26;
        sound.uiClick();
        useGameStore.getState().pushFeed(`📍 Planted Tracker on ${target.colorName} (25s)!`);
        syncAmongUsHud();
      }
      return;
    }
    if (p.team !== "impostor" || !p.alive) return;
    let best: AmongUsActor | null = null;
    let bestD = 4.6;
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.id === 0 || a.team === "impostor") continue;
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) {
      attemptKillActor(p, best);
      syncAmongUsHud();
    }
  } else if (action === "report") {
    if (!p.alive) return;
    for (const b of amongUsRuntime.bodies) {
      if (b.dissolved || b.reported) continue;
      if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) <= 6.5) {
        startAmongUsMeeting(p, "body", b);
        return;
      }
    }
  } else if (action === "vent") {
    if (!p.alive || (p.team !== "impostor" && p.role !== "engineer")) return;
    if (p.ventId !== null) {
      const cur = amongUsRuntime.vents[p.ventId];
      if (extra !== undefined && cur && cur.links.includes(extra)) {
        const nextV = amongUsRuntime.vents[extra];
        if (nextV) {
          p.ventId = nextV.id;
          p.pos.set(nextV.x, 0, nextV.z);
          sound.uiClick();
          syncAmongUsHud();
        }
        return;
      }
      // Hop out of vent
      p.ventId = null;
      p.ventCd = p.role === "engineer" ? 20 : 2;
      sound.gliderDeploy();
      syncAmongUsHud();
      return;
    }
    if (p.ventCd > 0) return;
    for (const v of amongUsRuntime.vents) {
      if (Math.hypot(v.x - p.pos.x, v.z - p.pos.z) <= 4.2) {
        p.ventId = v.id;
        p.ventStayLeft = p.role === "engineer" ? 12 : 999;
        p.pos.set(v.x, 0, v.z);
        sound.uiClick();
        // Witness check for venting!
        const app = getDisplayAppearance(p);
        const r = getAmongUsRoomAt(v.x, v.z);
        for (const w of amongUsRuntime.actors) {
          if (!w.alive || w.isPlayer) continue;
          if (Math.hypot(w.pos.x - v.x, w.pos.z - v.z) <= getEffectiveSightDist(w)) {
            w.seenVent = { whoColor: app.colorName, room: r.name, at: amongUsRuntime.clock };
          }
        }
        syncAmongUsHud();
        return;
      }
    }
  } else if (action === "task") {
    if (!p.alive) {
      // Ghosts can still complete their tasks!
    }
    if (p.ventId !== null) return;
    // Check Sabotage repair station first
    if (amongUsRuntime.sabotage && p.alive) {
      for (const s of amongUsRuntime.sabStations) {
        if (s.kind === amongUsRuntime.sabotage.kind && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) <= 5.2) {
          fixSabotageSlot(s.slot);
          return;
        }
      }
    }
    // Emergency button
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.emergencySpot.x, p.pos.z - amongUsRuntime.emergencySpot.z) <= 5.0) {
      if (amongUsRuntime.meetingsLeft > 0 && !amongUsRuntime.sabotage && amongUsRuntime.meetingCd <= 0) {
        amongUsRuntime.meetingsLeft--;
        startAmongUsMeeting(p, "emergency");
        return;
      }
    }
    // Admin Table
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.adminSpot.x, p.pos.z - amongUsRuntime.adminSpot.z) <= 5.0) {
      amongUsRuntime.popup = { type: "admin" };
      if (typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
      return;
    }
    // Security Cams
    if (p.alive && Math.hypot(p.pos.x - amongUsRuntime.camsSpot.x, p.pos.z - amongUsRuntime.camsSpot.z) <= 5.0) {
      amongUsRuntime.popup = { type: "cameras", camIdx: 0 };
      if (typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
      return;
    }
    // Open matching task popup
    for (const t of amongUsRuntime.playerTasks) {
      if (!t.done && Math.hypot(t.x - p.pos.x, t.z - p.pos.z) <= 5.0) {
        if (p.team === "crewmate" || p.role === "jester") {
          amongUsRuntime.popup = { type: "task", taskId: t.id, kind: t.kind, label: t.label, room: t.room };
          if (typeof document !== "undefined") document.exitPointerLock?.();
          syncAmongUsHud();
          return;
        }
      }
    }
  } else if (action === "ability") {
    if (p.role === "scientist" && p.alive) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "vitals" ? null : { type: "vitals" };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
    } else if (p.role === "shapeshifter" && p.alive) {
      if (p.disguisedAsId !== null && amongUsRuntime.clock < p.disguiseUntil) {
        p.disguiseUntil = -1;
        p.disguisedAsId = null;
        amongUsRuntime.vfx.push({ kind: "shift", x: p.pos.x, y: 1.2, z: p.pos.z, color: "#c084fc", expiresAt: amongUsRuntime.clock + 1.0 });
        syncAmongUsHud();
      } else if (p.abilityCd <= 0) {
        amongUsRuntime.popup = { type: "morph" };
        if (typeof document !== "undefined") document.exitPointerLock?.();
        syncAmongUsHud();
      }
    } else if (p.role === "phantom" && p.alive && p.abilityCd <= 0) {
      if (amongUsRuntime.clock < p.invisibleUntil) {
        p.invisibleUntil = -1;
        p.abilityCd = 20;
      } else {
        p.invisibleUntil = amongUsRuntime.clock + 12;
        p.abilityCd = 25;
      }
      amongUsRuntime.vfx.push({ kind: "vanish", x: p.pos.x, y: 1.2, z: p.pos.z, color: "#e9d5ff", expiresAt: amongUsRuntime.clock + 1.0 });
      sound.gliderDeploy();
      syncAmongUsHud();
    } else if (p.role === "tracker" && p.alive && p.abilityCd <= 0) {
      const target = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 6.5);
      if (target) {
        amongUsRuntime.trackedBotId = target.id;
        amongUsRuntime.trackedUntil = amongUsRuntime.clock + 25;
        p.abilityCd = 25;
        sound.uiClick();
        useGameStore.getState().pushFeed(`📍 Tracking ${target.colorName} for 25s!`);
        syncAmongUsHud();
      }
    } else if (p.role === "detective" && p.alive) {
      const nearBody = amongUsRuntime.bodies.find((b) => !b.dissolved && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) <= 7.5);
      if (nearBody) {
        amongUsRuntime.popup = {
          type: "forensics",
          report: {
            victimName: nearBody.colorName,
            colorHex: nearBody.colorHex,
            room: nearBody.room,
            ageSec: Math.max(1, Math.round(amongUsRuntime.clock - nearBody.diedAt)),
            killerHint: nearBody.viperAcid ? "Corrosive Viper Venom detected — Footprints lit for 10s!" : "Sharp blade strike — Glowing killer footprints lit near body!",
            visitors: nearBody.visitors.slice(-5),
          },
        };
        if (typeof document !== "undefined") document.exitPointerLock?.();
        syncAmongUsHud();
      }
    } else if (p.role === "guardian_angel" && !p.alive && p.abilityCd <= 0) {
      const friend = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 7.5);
      if (friend) {
        friend.shieldUntil = amongUsRuntime.clock + 6;
        p.abilityCd = 28;
        amongUsRuntime.vfx.push({ kind: "shield", x: friend.pos.x, y: 1.4, z: friend.pos.z, color: "#38bdf8", expiresAt: amongUsRuntime.clock + 1.2 });
        sound.consumableDone("shield");
        useGameStore.getState().pushFeed(`🪽 Shielded ${friend.colorName} for 6 seconds!`);
        syncAmongUsHud();
      }
    }
  } else if (action === "emergency") {
    if (p.team === "impostor" && p.alive) {
      amongUsRuntime.popup = amongUsRuntime.popup?.type === "sabotage" ? null : { type: "sabotage" };
      if (amongUsRuntime.popup && typeof document !== "undefined") document.exitPointerLock?.();
      syncAmongUsHud();
    }
  } else if (action === "cam_switch" && typeof extra === "number") {
    if (amongUsRuntime.popup?.type === "cameras") {
      amongUsRuntime.popup = { type: "cameras", camIdx: ((extra % amongUsRuntime.cams.length) + amongUsRuntime.cams.length) % amongUsRuntime.cams.length };
      syncAmongUsHud();
    }
  }
}

export function morphPlayerAs(targetId: number) {
  const p = amongUsRuntime.actors[0];
  if (!p || p.role !== "shapeshifter" || !p.alive) return;
  p.disguisedAsId = targetId;
  p.disguiseUntil = amongUsRuntime.clock + 25;
  p.abilityCd = 22;
  amongUsRuntime.popup = null;
  amongUsRuntime.vfx.push({ kind: "shift", x: p.pos.x, y: 1.2, z: p.pos.z, color: "#c084fc", expiresAt: amongUsRuntime.clock + 1.1 });
  sound.supplyDropSignal();
  const targ = amongUsRuntime.actors[targetId];
  if (targ) useGameStore.getState().pushFeed(`🎭 Shapeshifted into ${targ.colorName} for 25s!`);
  syncAmongUsHud();
}

export function closeAmongUsPopup() {
  amongUsRuntime.popup = null;
  syncAmongUsHud();
}

export function tickAmongUs(dt: number, playerPos: THREE.Vector3) {
  if (!amongUsRuntime.active || amongUsRuntime.winner) return;
  amongUsRuntime.clock += dt;

  // Sync human actor pos & room tracking
  const p = amongUsRuntime.actors[0];
  if (p) {
    p.pos.x = THREE.MathUtils.clamp(playerPos.x, -amongUsRuntime.halfW + 1.5, amongUsRuntime.halfW - 1.5);
    p.pos.z = THREE.MathUtils.clamp(playerPos.z, -amongUsRuntime.halfD + 1.5, amongUsRuntime.halfD - 1.5);
    playerPos.x = p.pos.x;
    playerPos.z = p.pos.z;
    p.killCd = Math.max(0, p.killCd - dt);
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.ventCd = Math.max(0, p.ventCd - dt);
    if (p.ventId !== null && p.role === "engineer") {
      p.ventStayLeft -= dt;
      if (p.ventStayLeft <= 0) {
        p.ventId = null;
        p.ventCd = 20;
      }
    }
    const pr = getAmongUsRoomAt(p.pos.x, p.pos.z).name;
    p.lastRoom = pr;
    p.roomHistory.set(pr, amongUsRuntime.clock);
  }

  // Handle Meeting Timer + AI Voting
  if (amongUsRuntime.meeting) {
    const m = amongUsRuntime.meeting;
    if (m.phase === "voting") {
      m.timer = Math.max(0, m.timer - dt);
      for (const a of amongUsRuntime.actors) {
        if (!a.alive || a.isPlayer || m.votes.has(a.id)) continue;
        const left = (m.botVoteCds.get(a.id) ?? 2) - dt;
        m.botVoteCds.set(a.id, left);
        if (left <= 0) {
          // Vote logic based on testimony/witnessing
          let voteTarget = -1; // skip
          if (a.seenKill && amongUsRuntime.clock - a.seenKill.at < 30) {
            const k = amongUsRuntime.actors.find((x) => x.alive && x.colorName.replace(" (YOU)", "") === a.seenKill!.killerColor);
            if (k) voteTarget = k.id;
          } else if (a.seenVent && amongUsRuntime.clock - a.seenVent.at < 26) {
            const v = amongUsRuntime.actors.find((x) => x.alive && x.colorName.replace(" (YOU)", "") === a.seenVent!.whoColor);
            if (v) voteTarget = v.id;
          } else if (a.team === "impostor" && Math.random() < 0.45) {
            const nonImps = amongUsRuntime.actors.filter((x) => x.alive && x.team !== "impostor");
            if (nonImps.length > 0) voteTarget = nonImps[Math.floor(Math.random() * nonImps.length)]!.id;
          } else if (Math.random() < 0.28) {
            // Look for someone blamed in chat or jester bait
            const jester = amongUsRuntime.actors.find((x) => x.alive && x.role === "jester");
            if (jester && Math.random() < 0.35) voteTarget = jester.id;
          }
          castAmongUsVote(a.id, voteTarget);
        }
      }
      if (m.timer <= 0) resolveAmongUsVotes();
    } else {
      m.resultsTimer -= dt;
      if (m.resultsTimer <= 0) {
        const ej = m.ejectedId !== null ? amongUsRuntime.actors[m.ejectedId] : null;
        amongUsRuntime.meeting = null;
        amongUsRuntime.meetingCd = 15;
        for (const a of amongUsRuntime.actors) {
          if (a.team === "impostor") a.killCd = Math.max(a.killCd, useGameStore.getState().amongUsKillCd * 0.7);
        }
        if (ej && ej.role === "jester") {
          finishAmongUsMatch("jester", "JESTER VICTORY!", `${ej.colorName} tricked the entire lobby into ejecting them!`);
          return;
        }
        checkWinConditions();
      }
    }
    amongUsRuntime.hudAccum += dt;
    if (amongUsRuntime.hudAccum >= 0.15) {
      amongUsRuntime.hudAccum = 0;
      syncAmongUsHud();
    }
    return;
  }

  amongUsRuntime.roleBannerLeft = Math.max(0, amongUsRuntime.roleBannerLeft - dt);
  amongUsRuntime.sabotageCd = Math.max(0, amongUsRuntime.sabotageCd - dt);
  amongUsRuntime.doorCd = Math.max(0, amongUsRuntime.doorCd - dt);
  amongUsRuntime.meetingCd = Math.max(0, amongUsRuntime.meetingCd - dt);

  // Update doors
  for (const door of amongUsRuntime.doors) {
    if (door.closedLeft > 0) {
      door.closedLeft = Math.max(0, door.closedLeft - dt);
      if (door.closedLeft <= 0 && door.box) {
        removeDynamicBox(door.box);
        door.box = null;
      }
    }
  }

  // Update Viper dissolving bodies & Noisemaker beacons
  for (const b of amongUsRuntime.bodies) {
    if (b.dissolved) continue;
    if (b.noisemakerLeft > 0) b.noisemakerLeft = Math.max(0, b.noisemakerLeft - dt);
    if (b.viperAcid) {
      b.dissolveLeft -= dt;
      if (b.dissolveLeft <= 0) {
        b.dissolved = true;
        b.noisemakerLeft = 0;
      }
    }
  }

  // Footprints for killer & Detective sight + expire old VFX
  amongUsRuntime.footprintAccum += dt;
  if (amongUsRuntime.footprintAccum >= 0.35) {
    amongUsRuntime.footprintAccum = 0;
    for (const a of amongUsRuntime.actors) {
      if (a.alive && a.moving && a.ventId === null && a.team === "impostor") {
        amongUsRuntime.footprints.push({ x: a.pos.x, z: a.pos.z, yaw: a.yaw, colorHex: "#ef4444", expiresAt: amongUsRuntime.clock + 11 });
      }
    }
  }
  amongUsRuntime.footprints = amongUsRuntime.footprints.filter((f) => f.expiresAt > amongUsRuntime.clock);
  amongUsRuntime.vfx = amongUsRuntime.vfx.filter((v) => v.expiresAt > amongUsRuntime.clock);

  // Sabotage timer check
  if (amongUsRuntime.sabotage) {
    const sab = amongUsRuntime.sabotage;
    if (sab.kind === "reactor" || sab.kind === "o2") {
      sab.timer -= dt;
      if (sab.timer <= 0) {
        finishAmongUsMatch("impostor", "IMPOSTORS VICTORY!", `${sab.kind === "reactor" ? "Reactor Meltdown" : "O2 Depletion"} went critical!`);
        return;
      }
    }
  }

  // Update AI Bots
  const playerTeamImp = p?.team === "impostor";
  for (const bot of amongUsRuntime.actors) {
    if (bot.isPlayer) continue;
    bot.killCd = Math.max(0, bot.killCd - dt);
    bot.abilityCd = Math.max(0, bot.abilityCd - dt);
    bot.ventCd = Math.max(0, bot.ventCd - dt);

    if (!bot.alive) {
      // Guardian Angel Ghost AI: shield Crewmates occasionally!
      if (bot.role === "guardian_angel" && bot.abilityCd <= 0) {
        const ally = amongUsRuntime.actors.find((x) => x.alive && x.team === "crewmate");
        if (ally) {
          ally.shieldUntil = amongUsRuntime.clock + 6;
          bot.abilityCd = 32;
        }
      }
      // Dead Crewmate bots slowly finish remaining ghost tasks
      if (bot.team === "crewmate" && bot.tasksDone < bot.tasksTotal && amongUsRuntime.clock >= bot.pauseUntil) {
        bot.pauseUntil = amongUsRuntime.clock + 16 + Math.random() * 10;
        bot.tasksDone++;
        checkWinConditions();
      }
      continue;
    }

    const curRoom = getAmongUsRoomAt(bot.pos.x, bot.pos.z);
    bot.lastRoom = curRoom.name;
    bot.lastRoomAt = amongUsRuntime.clock;
    bot.roomHistory.set(curRoom.name, amongUsRuntime.clock);

    // Record sightings of nearby players
    const sight = getEffectiveSightDist(bot);
    for (const other of amongUsRuntime.actors) {
      if (other.id === bot.id || !other.alive || other.ventId !== null || amongUsRuntime.clock < other.invisibleUntil) continue;
      if (Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z) <= sight * 0.7) {
        const app = getDisplayAppearance(other);
        const last = bot.recentSightings[bot.recentSightings.length - 1];
        if (!last || last.color !== app.colorName || curRoom.name !== last.room) {
          bot.recentSightings.push({ color: app.colorName, room: curRoom.name, at: amongUsRuntime.clock });
          if (bot.recentSightings.length > 5) bot.recentSightings.shift();
        }
      }
    }

    // Report dead bodies if Crewmate or Jester/sneaky Impostor
    if (bot.team === "crewmate") {
      for (const b of amongUsRuntime.bodies) {
        if (b.dissolved || b.reported) continue;
        const d = Math.hypot(b.x - bot.pos.x, b.z - bot.pos.z);
        if (d <= Math.min(14, sight)) {
          const EYE = new THREE.Vector3(bot.pos.x, 1.3, bot.pos.z);
          const T = new THREE.Vector3(b.x, 0.5, b.z);
          const dir = T.clone().sub(EYE);
          if (d < 2 || !rayBlocked(EYE, dir.normalize(), d - 0.6)) {
            startAmongUsMeeting(bot, "body", b);
            return;
          }
        }
      }
    }

    // Impostor AI Sabotage + Special Abilities + Kill Logic
    if (bot.team === "impostor") {
      if (!amongUsRuntime.sabotage && amongUsRuntime.sabotageCd <= 0 && Math.random() < dt * 0.15) {
        const sabKinds: AmongUsSabotageKind[] = ["lights", "reactor", "o2", "comms"];
        triggerSabotage(sabKinds[Math.floor(Math.random() * sabKinds.length)]!);
      }
      if (bot.role === "shapeshifter" && bot.abilityCd <= 0 && Math.random() < dt * 0.12) {
        const livingNonImps = amongUsRuntime.actors.filter((a) => a.alive && a.team !== "impostor");
        if (livingNonImps.length > 0) {
          const pick = livingNonImps[Math.floor(Math.random() * livingNonImps.length)]!;
          bot.disguisedAsId = pick.id;
          bot.disguiseUntil = amongUsRuntime.clock + 24;
          bot.abilityCd = 28;
          amongUsRuntime.vfx.push({ kind: "shift", x: bot.pos.x, y: 1.2, z: bot.pos.z, color: "#c084fc", expiresAt: amongUsRuntime.clock + 0.9 });
        }
      }
      if (bot.killCd <= 0 && bot.ventId === null) {
        const prey = amongUsRuntime.actors.find((a) => a.alive && a.team !== "impostor" && Math.hypot(a.pos.x - bot.pos.x, a.pos.z - bot.pos.z) <= 3.6);
        if (prey) {
          const witnesses = amongUsRuntime.actors.filter(
            (w) => w.alive && w.id !== bot.id && w.id !== prey.id && w.team !== "impostor" && Math.hypot(w.pos.x - bot.pos.x, w.pos.z - bot.pos.z) < (amongUsRuntime.sabotage?.kind === "lights" ? 8 : 16),
          ).length;
          if (witnesses === 0 || (prey.isPlayer && Math.random() < 0.45)) {
            attemptKillActor(bot, prey);
            if (bot.role === "phantom" && bot.abilityCd <= 0) {
              bot.invisibleUntil = amongUsRuntime.clock + 10;
              bot.abilityCd = 24;
            } else if (bot.ventCd <= 0 && Math.random() < 0.55) {
              const nearV = amongUsRuntime.vents.find((v) => Math.hypot(v.x - bot.pos.x, v.z - bot.pos.z) <= 10);
              if (nearV && nearV.links.length > 0) {
                const destV = amongUsRuntime.vents[nearV.links[Math.floor(Math.random() * nearV.links.length)]!]!;
                bot.pos.set(destV.x, 0, destV.z);
                bot.ventCd = 16;
                bot.route = [];
              }
            }
          }
        }
      }
    }

    // Destination Selection when route empty
    if (bot.route.length === 0) {
      if (amongUsRuntime.clock < bot.pauseUntil) {
        bot.moving = false;
        continue;
      }
      if (bot.doingTaskAtSpot && bot.team === "crewmate" && bot.tasksDone < bot.tasksTotal) {
        bot.doingTaskAtSpot = false;
        bot.tasksDone++;
        checkWinConditions();
      }
      // Emergency sabotage priority!
      if (amongUsRuntime.sabotage && bot.team === "crewmate" && (amongUsRuntime.sabotage.kind === "reactor" || amongUsRuntime.sabotage.kind === "o2" || Math.random() < 0.7)) {
        const sab = amongUsRuntime.sabotage;
        const station = amongUsRuntime.sabStations.find((s) => s.kind === sab.kind && ((s.slot === "a" && !sab.fixA) || (s.slot === "b" && !sab.fixB) || sab.kind === "lights" || sab.kind === "comms"));
        if (station) {
          const destRoom = amongUsRuntime.rooms.find((r) => r.name === station.room) ?? curRoom;
          bot.route = buildWaypointRoute(curRoom.id, destRoom.id, station.x, station.z);
        }
      }
      // Noisemaker siren attracts bots!
      const nmBody = amongUsRuntime.bodies.find((b) => !b.dissolved && !b.reported && b.noisemakerLeft > 0);
      if (bot.route.length === 0 && nmBody && bot.team === "crewmate") {
        const destRoom = amongUsRuntime.rooms.find((r) => r.name === nmBody.room) ?? curRoom;
        bot.route = buildWaypointRoute(curRoom.id, destRoom.id, nmBody.x, nmBody.z);
      }
      if (bot.route.length === 0) {
        const nextRoom = amongUsRuntime.rooms[Math.floor(Math.random() * amongUsRuntime.rooms.length)]!;
        const tx = THREE.MathUtils.lerp(nextRoom.x0 + 2.5, nextRoom.x1 - 2.5, Math.random());
        const tz = THREE.MathUtils.lerp(nextRoom.z0 + 2.5, nextRoom.z1 - 2.5, Math.random());
        bot.route = buildWaypointRoute(curRoom.id, nextRoom.id, tx, tz);
        bot.doingTaskAtSpot = bot.team === "crewmate";
      }
    }

    const wp = bot.route[0];
    if (wp) {
      const dx = wp.x - bot.pos.x;
      const dz = wp.z - bot.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        bot.route.shift();
        if (bot.route.length === 0) {
          bot.pauseUntil = amongUsRuntime.clock + 2.2 + Math.random() * 3.5;
          // Auto-fix sabotage when bot reaches station!
          if (amongUsRuntime.sabotage && bot.team === "crewmate") {
            const sab = amongUsRuntime.sabotage;
            const hit = amongUsRuntime.sabStations.find((s) => s.kind === sab.kind && Math.hypot(s.x - bot.pos.x, s.z - bot.pos.z) <= 4.5);
            if (hit) fixSabotageSlot(hit.slot);
          }
          if (bot.team === "crewmate" && useGameStore.getState().amongUsVisualTasks && (curRoom.name === "Medbay" || curRoom.name === "Weapons")) {
            bot.visualKind = curRoom.name === "Medbay" ? "medbay" : "weapons";
            bot.visualPulseUntil = amongUsRuntime.clock + 3.5;
          }
        }
      } else {
        bot.moving = true;
        const spd = amongUsRuntime.clock < bot.invisibleUntil ? 7.6 : 5.6;
        const step = Math.min(dist, spd * dt);
        const mx = (dx / dist) * step;
        const mz = (dz / dist) * step;
        const prevX = bot.pos.x;
        const prevZ = bot.pos.z;
        moveWithCollision(bot.pos, mx, mz, 0.45, 0);
        bot.pos.x = THREE.MathUtils.clamp(bot.pos.x, -amongUsRuntime.halfW + 1.5, amongUsRuntime.halfW - 1.5);
        bot.pos.z = THREE.MathUtils.clamp(bot.pos.z, -amongUsRuntime.halfD + 1.5, amongUsRuntime.halfD - 1.5);
        if (Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ) < step * 0.15) {
          // Blocked (e.g. closed Blast Door!) — wait slightly or pick fresh route
          bot.route.shift();
        }
        bot.yaw = Math.atan2(dx, dz);
      }
    }
  }

  // Throttle HUD sync cleanly (~10Hz)
  amongUsRuntime.hudAccum += dt;
  if (amongUsRuntime.hudAccum >= 0.1) {
    amongUsRuntime.hudAccum = 0;
    syncAmongUsHud();
  }
  void playerTeamImp;
}

export function syncAmongUsHud() {
  const p = amongUsRuntime.actors[0];
  if (!p) return;
  const st = useGameStore.getState();

  let tasksDone = 0;
  let tasksTotal = 0;
  for (const a of amongUsRuntime.actors) {
    if (a.team !== "crewmate") continue;
    if (a.isPlayer) {
      tasksTotal += amongUsRuntime.playerTasks.length;
      tasksDone += amongUsRuntime.playerTasks.filter((t) => t.done).length;
    } else {
      tasksTotal += a.tasksTotal;
      tasksDone += a.tasksDone;
    }
  }

  // Compute nearest actionable targets for prompts & buttons
  let canKillId: number | null = null;
  if (p.alive && p.team === "impostor" && p.killCd <= 0 && p.ventId === null && amongUsRuntime.clock >= p.invisibleUntil) {
    let bestD = 4.6;
    for (const a of amongUsRuntime.actors) {
      if (!a.alive || a.isPlayer || a.team === "impostor") continue;
      const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
      if (d < bestD) { bestD = d; canKillId = a.id; }
    }
  }

  let canReportBodyId: number | null = null;
  if (p.alive) {
    let bestD = 6.5;
    for (const b of amongUsRuntime.bodies) {
      if (b.dissolved || b.reported) continue;
      const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
      if (d < bestD) { bestD = d; canReportBodyId = b.id; }
    }
  }

  let canVentId: number | null = p.ventId;
  if (canVentId === null && p.alive && (p.team === "impostor" || p.role === "engineer") && p.ventCd <= 0) {
    for (const v of amongUsRuntime.vents) {
      if (Math.hypot(v.x - p.pos.x, v.z - p.pos.z) <= 4.2) { canVentId = v.id; break; }
    }
  }

  let canFixSabotageSlot: "a" | "b" | null = null;
  if (p.alive && amongUsRuntime.sabotage) {
    for (const s of amongUsRuntime.sabStations) {
      if (s.kind === amongUsRuntime.sabotage.kind && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) <= 5.2) {
        canFixSabotageSlot = s.slot;
        break;
      }
    }
  }

  const canEmergency = p.alive && Math.hypot(p.pos.x - amongUsRuntime.emergencySpot.x, p.pos.z - amongUsRuntime.emergencySpot.z) <= 5.0 && amongUsRuntime.meetingsLeft > 0 && !amongUsRuntime.sabotage && amongUsRuntime.meetingCd <= 0;
  const canAdmin = p.alive && Math.hypot(p.pos.x - amongUsRuntime.adminSpot.x, p.pos.z - amongUsRuntime.adminSpot.z) <= 5.0 && amongUsRuntime.sabotage?.kind !== "comms";
  const canCameras = p.alive && Math.hypot(p.pos.x - amongUsRuntime.camsSpot.x, p.pos.z - amongUsRuntime.camsSpot.z) <= 5.0 && amongUsRuntime.sabotage?.kind !== "comms";

  let canTaskId: number | null = null;
  if (p.ventId === null && (p.team === "crewmate" || p.role === "jester")) {
    for (const t of amongUsRuntime.playerTasks) {
      if (!t.done && Math.hypot(t.x - p.pos.x, t.z - p.pos.z) <= 5.0) { canTaskId = t.id; break; }
    }
  }

  let canTrackId: number | null = null;
  if (p.alive && p.role === "tracker" && p.abilityCd <= 0) {
    const t = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 6.5);
    if (t) canTrackId = t.id;
  }

  let canInspectBodyId: number | null = null;
  if (p.alive && p.role === "detective") {
    const b = amongUsRuntime.bodies.find((x) => !x.dissolved && Math.hypot(x.x - p.pos.x, x.z - p.pos.z) <= 7.5);
    if (b) canInspectBodyId = b.id;
  }

  let canProtectId: number | null = null;
  if (!p.alive && p.role === "guardian_angel" && p.abilityCd <= 0) {
    const f = amongUsRuntime.actors.find((a) => a.alive && !a.isPlayer && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) <= 7.5);
    if (f) canProtectId = f.id;
  }

  let nearbyPrompt: string | null = null;
  if (canFixSabotageSlot) nearbyPrompt = "[F] REPAIR SABOTAGE";
  else if (canReportBodyId !== null) nearbyPrompt = "[R] REPORT DEAD BODY";
  else if (canEmergency) nearbyPrompt = "[F] EMERGENCY MEETING";
  else if (canTaskId !== null) nearbyPrompt = `[F] TASK: ${amongUsRuntime.playerTasks.find((t) => t.id === canTaskId)?.label ?? "Task"}`;
  else if (canAdmin) nearbyPrompt = "[F] OPEN ADMIN MAP";
  else if (canCameras) nearbyPrompt = "[F] VIEW SECURITY CAMS";
  else if (canVentId !== null) nearbyPrompt = p.ventId !== null ? "[V] EXIT VENT" : "[V] ENTER VENT";

  const trackedActor = amongUsRuntime.trackedBotId !== null && amongUsRuntime.clock < amongUsRuntime.trackedUntil ? amongUsRuntime.actors[amongUsRuntime.trackedBotId] : null;
  const trackedTarget = trackedActor && trackedActor.alive
    ? {
        name: trackedActor.colorName,
        colorHex: trackedActor.colorHex,
        room: getAmongUsRoomAt(trackedActor.pos.x, trackedActor.pos.z).name,
        dist: Math.round(Math.hypot(trackedActor.pos.x - p.pos.x, trackedActor.pos.z - p.pos.z)),
        angle: Math.atan2(trackedActor.pos.x - p.pos.x, trackedActor.pos.z - p.pos.z),
        left: Math.ceil(amongUsRuntime.trackedUntil - amongUsRuntime.clock),
      }
    : null;

  const commsJammed = amongUsRuntime.sabotage?.kind === "comms";
  const adminRooms = amongUsRuntime.rooms.map((r) => ({
    name: r.name,
    count: commsJammed ? 0 : amongUsRuntime.actors.filter((a) => a.alive && a.ventId === null && getAmongUsRoomAt(a.pos.x, a.pos.z).id === r.id).length,
    hasDead: !commsJammed && amongUsRuntime.bodies.some((b) => !b.dissolved && b.room === r.name),
  }));

  const cameras = amongUsRuntime.cams.map((c) => ({
    name: c.name,
    x: c.x,
    z: c.z,
    occupants: commsJammed
      ? []
      : amongUsRuntime.actors
          .filter((a) => a.alive && a.ventId === null && amongUsRuntime.clock >= a.invisibleUntil && Math.hypot(a.pos.x - c.x, a.pos.z - c.z) <= c.radius)
          .map((a) => {
            const app = getDisplayAppearance(a);
            return { name: app.name, colorHex: app.colorHex };
          }),
  }));

  const disguiseTarget = p.disguisedAsId !== null && amongUsRuntime.clock < p.disguiseUntil ? amongUsRuntime.actors[p.disguisedAsId] : null;
  const hudState: AmongUsHudState = {
    arena: amongUsRuntime.arena,
    role: p.role,
    team: p.team,
    playerColorName: p.colorName.replace(" (YOU)", ""),
    playerColorHex: p.colorHex,
    alive: p.alive,
    roleBannerLeft: amongUsRuntime.roleBannerLeft,
    killCd: p.killCd,
    abilityCd: p.abilityCd,
    abilityActiveLeft: p.role === "phantom" ? Math.max(0, p.invisibleUntil - amongUsRuntime.clock) : p.role === "shapeshifter" && disguiseTarget ? Math.max(0, p.disguiseUntil - amongUsRuntime.clock) : 0,
    ventInside: p.ventId !== null,
    ventCd: p.ventCd,
    ventStayLeft: p.ventStayLeft,
    sabotageCd: amongUsRuntime.sabotageCd,
    doorCd: amongUsRuntime.doorCd,
    meetingsLeft: amongUsRuntime.meetingsLeft,
    meetingCd: amongUsRuntime.meetingCd,
    disguisedAs: disguiseTarget ? { name: disguiseTarget.colorName, colorName: disguiseTarget.colorName, colorHex: disguiseTarget.colorHex } : null,
    trackedTarget,
    tasks: amongUsRuntime.playerTasks.map((t) => ({ ...t })),
    globalTasksDone: tasksDone,
    globalTasksTotal: tasksTotal,
    sabotage: amongUsRuntime.sabotage ? { ...amongUsRuntime.sabotage } : null,
    lightsOut: amongUsRuntime.sabotage?.kind === "lights",
    commsJammed,
    bodies: amongUsRuntime.bodies
      .filter((b) => !b.dissolved)
      .map((b) => ({
        id: b.id,
        colorName: b.colorName,
        colorHex: b.colorHex,
        room: b.room,
        x: b.x,
        z: b.z,
        stage: !b.viperAcid ? "fresh" : b.dissolveLeft > 7.5 ? "dissolving" : "skeleton",
        dissolveLeft: b.dissolveLeft,
        noisemakerLeft: b.noisemakerLeft,
      })),
    meeting: amongUsRuntime.meeting
      ? {
          reason: amongUsRuntime.meeting.reason,
          callerName: amongUsRuntime.meeting.callerName,
          callerColorHex: amongUsRuntime.meeting.callerColorHex,
          bodyColorName: amongUsRuntime.meeting.bodyColorName,
          bodyColorHex: amongUsRuntime.meeting.bodyColorHex,
          bodyRoom: amongUsRuntime.meeting.bodyRoom,
          timer: Math.ceil(amongUsRuntime.meeting.timer),
          phase: amongUsRuntime.meeting.phase,
          chat: [...amongUsRuntime.meeting.chat],
          participants: amongUsRuntime.actors.map((a) => ({
            id: a.id,
            name: a.colorName,
            colorName: a.colorName.replace(" (YOU)", ""),
            colorHex: a.colorHex,
            alive: a.alive,
            hasVoted: amongUsRuntime.meeting!.votes.has(a.id),
            votedFor: amongUsRuntime.meeting!.phase === "results" ? (amongUsRuntime.meeting!.votes.get(a.id) ?? null) : null,
          })),
          playerVoted: amongUsRuntime.meeting.votes.get(0) ?? null,
          ejectText: amongUsRuntime.meeting.ejectText,
        }
      : null,
    popup: amongUsRuntime.popup,
    nearbyPrompt,
    canKillId,
    canReportBodyId,
    canVentId,
    canTaskId,
    canFixSabotageSlot,
    canEmergency,
    canAdmin,
    canCameras,
    canTrackId,
    canInspectBodyId,
    canProtectId,
    vitals: amongUsRuntime.actors.map((a) => ({
      id: a.id,
      name: a.colorName,
      colorName: a.colorName.replace(" (YOU)", ""),
      colorHex: a.colorHex,
      alive: a.alive,
      recentlyDead: !a.alive && amongUsRuntime.bodies.some((b) => b.victimId === a.id && !b.dissolved && amongUsRuntime.clock - b.diedAt < 14),
    })),
    adminRooms,
    cameras,
    crewAliveCount: amongUsRuntime.actors.filter((a) => a.alive && a.team === "crewmate").length,
    impostorAliveCount: amongUsRuntime.actors.filter((a) => a.alive && a.team === "impostor").length,
    winnerBanner: amongUsRuntime.winner,
  };

  useGameStore.setState({
    amongUsState: hudState,
    prompt: nearbyPrompt,
    alive: amongUsRuntime.actors.filter((a) => a.alive).length,
  });
  void st;
}
