export const keys = new Set<string>();
/** Keys pressed since the last frame (consumed by the player each frame). */
export const pressed = new Set<string>();
export const look = { yaw: 0, pitch: -0.12 };
export const mouse = { firing: false, aiming: false, clicked: false };
export const pointer = { locked: false };
export const wheelZoom = { delta: 0 };

let onMenuKey: (() => void) | null = null;
let onPauseKey: (() => void) | null = null;
let onUnlockDrop: (() => void) | null = null;

export function setMenuKeyHandler(fn: (() => void) | null) {
  onMenuKey = fn;
}

export function setPauseHandlers(onKey: (() => void) | null, onDrop: (() => void) | null) {
  onPauseKey = onKey;
  onUnlockDrop = onDrop;
}

export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const noHover = window.matchMedia?.("(hover: none)")?.matches ?? false;
  const smallTouch = ("ontouchstart" in window || (navigator.maxTouchPoints ?? 0) > 0) && window.innerWidth <= 1024;
  return coarse || noHover || smallTouch;
}

/** Triggers a one-shot key press from on-screen mobile buttons. */
export function tapKey(code: string) {
  if (code === "KeyM") {
    onMenuKey?.();
    return;
  }
  if (code === "KeyP" || code === "Escape") {
    onPauseKey?.();
    return;
  }
  pressed.add(code);
}

/** Holds or releases a key from on-screen mobile controls. */
export function holdKey(code: string, down: boolean) {
  if (down) {
    if (!keys.has(code)) pressed.add(code);
    keys.add(code);
  } else {
    keys.delete(code);
  }
}

/** Maps normalized joystick axes (-1..1) onto WASD keys without dropping keyboard input. */
const joyActive = new Set<string>();
export function setVirtualMove(nx: number, ny: number) {
  const want = new Set<string>();
  if (ny < -0.22) want.add("KeyW");
  if (ny > 0.22) want.add("KeyS");
  if (nx < -0.22) want.add("KeyA");
  if (nx > 0.22) want.add("KeyD");
  for (const k of joyActive) {
    if (!want.has(k)) keys.delete(k);
  }
  joyActive.clear();
  for (const k of want) {
    joyActive.add(k);
    keys.add(k);
  }
}

export function setVirtualFire(down: boolean) {
  mouse.firing = down;
  if (down) mouse.clicked = true;
}

export function setVirtualAim(down: boolean) {
  mouse.aiming = down;
}

const PREVENT = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]);

function isTypingTarget(e: KeyboardEvent): boolean {
  const t = (e.target ?? document.activeElement) as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
}

export function installInput(el: HTMLElement) {
  const onDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e)) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) onPauseKey?.();
    keys.add(e.code);
  };
  const onUp = (e: KeyboardEvent) => {
    if (isTypingTarget(e)) return;
    keys.delete(e.code);
  };
  const onBlur = () => {
    keys.clear();
    joyActive.clear();
    mouse.firing = false;
    mouse.aiming = false;
  };
  const onMouseDown = (e: MouseEvent) => {
    if (!pointer.locked) {
      if (!isTouchDevice() && (e.target as HTMLElement | null)?.tagName === "CANVAS") {
        void Promise.resolve(el.requestPointerLock()).catch(() => {});
      }
      return;
    }
    if (e.button === 0) {
      mouse.firing = true;
      mouse.clicked = true;
    }
    if (e.button === 2) mouse.aiming = true;
  };
  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) mouse.firing = false;
    if (e.button === 2) mouse.aiming = false;
  };
  const onWheel = (e: WheelEvent) => {
    if (!pointer.locked) return;
    if (Math.abs(e.deltaY) > 0) wheelZoom.delta += Math.sign(e.deltaY);
  };
  const onMove = (e: MouseEvent) => {
    if (!pointer.locked) return;
    const sens = mouse.aiming ? 0.0011 : 0.0022;
    look.yaw -= e.movementX * sens;
    look.pitch -= e.movementY * sens;
    look.pitch = Math.max(-1.45, Math.min(1.35, look.pitch));
  };
  const onLockChange = () => {
    pointer.locked = document.pointerLockElement === el;
    if (!pointer.locked) {
      mouse.firing = false;
      mouse.aiming = false;
      keys.clear();
      joyActive.clear();
      onUnlockDrop?.();
    }
  };
  const onContext = (e: Event) => e.preventDefault();

  // Multi-touch canvas drag for mobile look / camera aim
  let lookTouchId: number | null = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  const onTouchStart = (e: TouchEvent) => {
    if (lookTouchId !== null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      const target = t.target as HTMLElement | null;
      if (target && target.tagName === "CANVAS") {
        lookTouchId = t.identifier;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        break;
      }
    }
  };
  const onTouchMove = (e: TouchEvent) => {
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      if (t.identifier === lookTouchId) {
        if (e.cancelable) e.preventDefault();
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        const sens = mouse.aiming ? 0.003 : 0.0055;
        look.yaw -= dx * sens;
        look.pitch -= dy * sens;
        look.pitch = Math.max(-1.45, Math.min(1.35, look.pitch));
        break;
      }
    }
  };
  const endLookTouch = (e: TouchEvent) => {
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i]!.identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  };

  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", onBlur);
  el.addEventListener("mousedown", onMouseDown);
  el.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("mouseup", onMouseUp);
  document.addEventListener("mousemove", onMove);
  document.addEventListener("pointerlockchange", onLockChange);
  el.addEventListener("contextmenu", onContext);
  el.addEventListener("touchstart", onTouchStart, { passive: true });
  el.addEventListener("touchmove", onTouchMove, { passive: false });
  el.addEventListener("touchend", endLookTouch, { passive: true });
  el.addEventListener("touchcancel", endLookTouch, { passive: true });

  return () => {
    window.removeEventListener("keydown", onDown);
    window.removeEventListener("keyup", onUp);
    window.removeEventListener("blur", onBlur);
    el.removeEventListener("mousedown", onMouseDown);
    el.removeEventListener("wheel", onWheel);
    window.removeEventListener("mouseup", onMouseUp);
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("pointerlockchange", onLockChange);
    el.removeEventListener("contextmenu", onContext);
    el.removeEventListener("touchstart", onTouchStart);
    el.removeEventListener("touchmove", onTouchMove);
    el.removeEventListener("touchend", endLookTouch);
    el.removeEventListener("touchcancel", endLookTouch);
  };
}
