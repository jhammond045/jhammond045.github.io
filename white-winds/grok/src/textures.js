import * as THREE from "three";

function canvas(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")];
}

function noise2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function fbm(x, y) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 5; i++) {
    v += a * noise2(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return v;
}

export function stuccoTexture() {
  const [c, ctx] = canvas(512);
  const img = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = fbm(x / 48, y / 48);
      const n2 = fbm(x / 11, y / 11);
      const v = 228 + n * 22 + n2 * 8;
      const i = (y * 512 + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v - 2;
      img.data[i + 2] = v - 8;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function terracottaTexture() {
  const [c, ctx] = canvas(256);
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n = fbm(x / 22, y / 22);
      const i = (y * 256 + x) * 4;
      img.data[i] = 168 + n * 40;
      img.data[i + 1] = 92 + n * 24;
      img.data[i + 2] = 62 + n * 16;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mosaicTexture() {
  const [c, ctx] = canvas(1024);
  ctx.fillStyle = "#d9c7a4";
  ctx.fillRect(0, 0, 1024, 1024);
  const palette = ["#c45c3e", "#2f6f8f", "#e8d7b0", "#1f4d6b", "#d8a15a", "#f2efe6", "#7a3e4a", "#3d7a62"];
  const tile = 32;
  for (let y = 0; y < 1024; y += tile) {
    for (let x = 0; x < 1024; x += tile) {
      const h = noise2(x * 0.13, y * 0.17);
      ctx.fillStyle = palette[Math.floor(h * palette.length)];
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      if (h > 0.72) {
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.beginPath();
        ctx.arc(x + tile / 2, y + tile / 2, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function waterNormal() {
  const [c, ctx] = canvas(256);
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n = fbm(x / 18, y / 18);
      const nx = fbm(x / 18 + 0.2, y / 18) - n;
      const ny = fbm(x / 18, y / 18 + 0.2) - n;
      const i = (y * 256 + x) * 4;
      img.data[i] = 128 + nx * 180;
      img.data[i + 1] = 128 + ny * 180;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function fogSprite() {
  const [c, ctx] = canvas(256);
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,0.55)");
  g.addColorStop(0.45, "rgba(236,244,250,0.22)");
  g.addColorStop(1, "rgba(220,232,240,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
