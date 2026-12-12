import * as THREE from "three";

/** Seamless ocean swells and fine ripples; all maps are generated locally. */
export function makeOceanTextures() {
  const size = 512;
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  const waves = [
    { x: 3, y: 2, amplitude: 0.6, phase: 0.3 },
    { x: -2, y: 5, amplitude: 0.3, phase: 1.7 },
    { x: 9, y: 7, amplitude: 0.12, phase: 2.4 },
    { x: -15, y: 11, amplitude: 0.055, phase: 0.8 },
    { x: 27, y: 19, amplitude: 0.025, phase: 3.1 },
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2;
      const v = y / size * Math.PI * 2;
      let height = 0;
      let dx = 0;
      let dy = 0;
      for (const wave of waves) {
        const phase = wave.x * u + wave.y * v + wave.phase;
        height += Math.sin(phase) * wave.amplitude;
        dx += Math.cos(phase) * wave.amplitude * wave.x * 0.18;
        dy += Math.cos(phase) * wave.amplitude * wave.y * 0.18;
      }
      const i = (y * size + x) * 4;
      const crest = Math.max(0, height - 0.55) * 0.65;
      const tint = height * 5;
      color[i] = 24 + tint + crest * 40;
      color[i + 1] = 103 + tint + crest * 55;
      color[i + 2] = 127 + tint + crest * 50;
      color[i + 3] = 255;
      const length = Math.hypot(dx, dy, 1);
      normal[i] = (0.5 - dx / length * 0.5) * 255;
      normal[i + 1] = (0.5 - dy / length * 0.5) * 255;
      normal[i + 2] = (0.5 + 1 / length * 0.5) * 255;
      normal[i + 3] = 255;
      const r = 150 + crest * 70;
      roughness[i] = roughness[i + 1] = roughness[i + 2] = r;
      roughness[i + 3] = 255;
    }
  }
  const makeMap = (data: Uint8Array) => {
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(180, 180);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };
  const albedo = makeMap(color);
  albedo.colorSpace = THREE.SRGBColorSpace;
  return { albedo, normal: makeMap(normal), roughness: makeMap(roughness) };
}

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
