// Loading: mesh packs, textures, the tiled-surface arrays; and instancing helpers.
import * as T from '../lib/three.module.js';
import { G } from './mat.js';
export const A = { g: {}, t: {} }; export const load = { done: 0, total: 0 };
const base = new URL('../assets/', import.meta.url).href;
export async function get(u, kind = 'arrayBuffer') { load.total++; const r = await fetch(base + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); const b = await r[kind](); load.done++; return b; }
export async function pack(p) {
  const [j, b] = await Promise.all([get(p + '.json', 'json'), get(p + '.bin')]); const out = {};
  for (const o of j.objs) {
    const g = new T.BufferGeometry(), n = o.nv;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(b, o.pos, n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(b, o.nrm, n * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(b, o.uv, n * 2), 2));
    if (o.aA != null) g.setAttribute('aA', new T.BufferAttribute(new Uint8Array(b, o.aA, n * 4), 4, true)); if (o.aT != null) g.setAttribute('aT', new T.BufferAttribute(new Uint8Array(b, o.aT, n * 4), 4, true));
    g.setIndex(new T.BufferAttribute(o.i32 ? new Uint32Array(b, o.idx, o.ni) : new Uint16Array(b, o.idx, o.ni), 1));
    g.boundingBox = new T.Box3(new T.Vector3(...o.min), new T.Vector3(...o.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere()); g.userData = o; out[o.name] = g; A.g[o.name] = g;
  }
  return out;
}
export async function bmp(u) { return createImageBitmap(await get(u, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
export async function tex(name, { srgb = true, wrap = true, mip = true, aniso = 8 } = {}) {
  if (A.t[name]) return A.t[name]; const t = A.t[name] = new T.Texture(await bmp(name)); t.flipY = false; t.premultiplyAlpha = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
export async function tiles(R) { // 32 surfaces in two texture arrays, uploaded layer by layer so nothing waits on a 250 MB buffer
  const list = await get('tiles/tiles.json', 'json'), gl = R.getContext(), S = 1024, n = list.length;
  const mk = srgb => { const t = new T.DataArrayTexture(null, S, S, n); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true; R.initTexture(t); return t; };
  const a = mk(true), b = mk(false), h = t => R.properties.get(t).__webglTexture;
  await Promise.all(list.flatMap((_, i) => [['a', a], ['n', b]].map(async ([k, t]) => { const im = await bmp(`tiles/${k}${String(i).padStart(2, '0')}.webp`); gl.bindTexture(gl.TEXTURE_2D_ARRAY, h(t)); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); })));
  for (const t of [a, b]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, h(t)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } R.resetState();
  G.uTA.value = a; G.uTN.value = b; list.forEach((l, i) => G.uTS.value[i].set(1 / l[1], l[2])); G.uNz.value = await tex('tiles/noise.png', { srgb: false, aniso: 4 });
}
// ---- instancing: items = {p:[x,y,z], r:yaw, s:scale|[x,y,z], d:[seed,birth,_,tint], n:up vector, tx,tz tilt}, split into cells so culling works
const q = new T.Quaternion(), q2 = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), e = new T.Euler(), v = new T.Vector3(), sv = new T.Vector3();
export function inst(geo, mat, items, cell = 0) {
  const grp = new T.Group(); if (!items.length) return grp; const cells = new Map();
  for (const it of items) { const k = cell ? Math.floor(it.p[0] / cell) + ',' + Math.floor(it.p[2] / cell) : ''; (cells.get(k) || cells.set(k, []).get(k)).push(it); }
  for (const L of cells.values()) {
    const g = new T.BufferGeometry(); // same vertex buffers, own instance data
    for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; g.userData = geo.userData;
    const m = new T.InstancedMesh(g, mat, L.length), d = new Float32Array(L.length * 4), M = new T.Matrix4();
    L.forEach((it, i) => { e.set(it.tx || 0, it.r || 0, it.tz || 0, 'YXZ'); q.setFromEuler(e); if (it.n) { q2.setFromUnitVectors(Y, v.set(...it.n).normalize()); q.premultiply(q2); } const s = it.s ?? 1; M.compose(v.set(...it.p), q, typeof s === 'number' ? sv.set(s, s, s) : sv.set(...s)); m.setMatrixAt(i, M); d.set(it.d || [Math.random(), 0, 1, .5], i * 4); });
    g.setAttribute('iD', new T.InstancedBufferAttribute(d, 4)); m.computeBoundingSphere(); m.boundingSphere.radius *= 1.05; grp.add(m);
  }
  return grp;
}
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
