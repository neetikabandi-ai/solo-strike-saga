import * as THREE from "three";

/** Mottled dry-grass / dirt terrain texture drawn on a canvas. */
export function makeGroundTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#2a2d36";
  ctx.fillRect(0, 0, size, size);

  const palette = ["#23262e", "#30333d", "#262a33", "#1d2027", "#353945"];
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = palette[(Math.random() * palette.length) | 0]!;
    ctx.globalAlpha = 0.25 + Math.random() * 0.4;
    const r = 2 + Math.random() * 14;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * size,
      Math.random() * size,
      r,
      r * (0.5 + Math.random()),
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // tile seams + lane dashes
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "#15171d";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = "#d9c56b";
  for (let y = 20; y < size; y += 80) ctx.fillRect(size / 2 - 3, y, 6, 40);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Classic Level-0 Backrooms damp yellow patterned wallpaper with wooden baseboard. */
export function makeBackroomsWallTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#ddd08e";
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical striped diamond-chevron wallpaper pattern
  ctx.strokeStyle = "#c5b56c";
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  for (let x = 16; x < size; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
    for (let y = 16; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x + 7, y);
      ctx.lineTo(x, y + 9);
      ctx.lineTo(x - 7, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Subtle damp/aged spots + lower baseboard grime
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 3 === 0 ? "#b8a75e" : "#ebe0a6";
    ctx.globalAlpha = 0.08 + Math.random() * 0.12;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = "#8a7a3e";
  ctx.fillRect(0, size - 30, size, 16);

  // Brown baseboard strip
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#5c472c";
  ctx.fillRect(0, size - 14, size, 14);
  ctx.fillStyle = "#725938";
  ctx.fillRect(0, size - 16, size, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Iconic Backrooms moist office carpet tile texture. */
export function makeBackroomsCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#c9ba76";
  ctx.fillRect(0, 0, size, size);

  const fibers = ["#bfb06b", "#d4c686", "#b1a25f", "#dfd397", "#9f9050"];
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = fibers[(Math.random() * fibers.length) | 0]!;
    ctx.globalAlpha = 0.16 + Math.random() * 0.28;
    const r = 1.5 + Math.random() * 9;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * size,
      Math.random() * size,
      r,
      r * (0.5 + Math.random()),
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Commercial carpet tile grid seams
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = "#8d7e42";
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Tactile bump map for asphalt roads, concrete slabs, and urban ground. */
export function makeSurfaceBumpTexture(repeat = 24, gridLines = 4): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3200; i++) {
    const v = 95 + ((Math.random() * 75) | 0);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  ctx.strokeStyle = "#484848";
  ctx.lineWidth = 2;
  const step = size / gridLines;
  for (let i = 0; i <= gridLines; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  return tex;
}

/** Vertical fluted wallpaper + recessed baseboard bump map for Backrooms corridors. */
export function makeBackroomsWallBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#868686";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "#a8a8a8";
  ctx.lineWidth = 2;
  for (let x = 16; x < size; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  ctx.fillStyle = "#525252";
  ctx.fillRect(0, size - 16, size, 3);
  ctx.fillStyle = "#b4b4b4";
  ctx.fillRect(0, size - 13, size, 13);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Concrete wall texture with panel seams and grime. */
export function makeConcreteTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#9d9686";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? "#8b8474" : "#aaa395";
    ctx.globalAlpha = 0.2 + Math.random() * 0.35;
    ctx.fillRect(
      Math.random() * size,
      Math.random() * size,
      1 + Math.random() * 5,
      1 + Math.random() * 5
    );
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "#6f6a5d";
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (size / 4) * i);
    ctx.lineTo(size, (size / 4) * i);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Night skyscraper facade: dark glass with randomly lit windows. */
export function makeWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#07090f";
  ctx.fillRect(0, 0, w, h);
  const lit = ["#ffd9a0", "#9be7ff", "#ffffff", "#ffb3f0"];
  for (let y = 4; y < h; y += 12) {
    for (let x = 4; x < w; x += 10) {
      const on = Math.random() < 0.38;
      ctx.fillStyle = on ? lit[(Math.random() * lit.length) | 0]! : "#141a26";
      ctx.globalAlpha = on ? 0.6 + Math.random() * 0.4 : 1;
      ctx.fillRect(x, y, 6, 7);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const WAVE_COMPONENTS = [
  { kx: 2, kz: 1, amp: 0.42, phase: 0.3 },
  { kx: -1, kz: 3, amp: 0.32, phase: 1.7 },
  { kx: 4, kz: 2, amp: 0.22, phase: 2.4 },
  { kx: 3, kz: -4, amp: 0.18, phase: 0.9 },
  { kx: -5, kz: -2, amp: 0.12, phase: 3.6 },
  { kx: 6, kz: 5, amp: 0.08, phase: 4.1 },
] as const;

/** Seamless bright tropical ocean surface texture without dark patches. */
export function makeWaterColorTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tau = Math.PI * 2;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      let h = 0;
      for (const w of WAVE_COMPONENTS) {
        h += Math.sin(tau * (w.kx * u + w.kz * v) + w.phase) * w.amp;
      }
      const k = THREE.MathUtils.clamp((h + 1.1) / 2.2, 0, 1);
      const foam = Math.max(0, h - 0.65) * 0.5;
      const idx = (py * size + px) * 4;
      data[idx] = Math.round(115 + k * 55 + foam * 80);
      data[idx + 1] = Math.round(218 + k * 28 + foam * 36);
      data[idx + 2] = Math.round(244 + k * 10 + foam * 10);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Seamless tangent-space wave normal map for realistic water reflections. */
export function makeWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tau = Math.PI * 2;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      let dhdu = 0;
      let dhdv = 0;
      for (const w of WAVE_COMPONENTS) {
        const arg = tau * (w.kx * u + w.kz * v) + w.phase;
        const slope = Math.cos(arg) * w.amp * 0.4;
        dhdu += slope * w.kx;
        dhdv += slope * w.kz;
      }
      const nx = -dhdu;
      const ny = -dhdv;
      const nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (py * size + px) * 4;
      data[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(140, 140);
  tex.anisotropy = 4;
  return tex;
}
