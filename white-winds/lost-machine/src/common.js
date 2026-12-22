// Small helpers every set uses.
import * as T from '../lib/three.module.js';
import { M, G } from './mat.js'; import { skyMesh } from './core.js'; import { rng } from './assets.js';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, V = (...a) => new T.Vector3(...a);
export function addSky(sc, cld = [.36, .4, 0, .7]) { const s = skyMesh(); s.U.uNz.value = G.uNz.value; s.U.uCld.value.set(...cld); sc.add(s); return s; }
// flat ground grid with painted layer weights; hole(x,z) removes cells
export function ground({ x0, x1, z0, z1, d = .5, h = () => 0, w, a = () => [1, 0, 0, 0], hole }) {
  const nx = Math.round((x1 - x0) / d), nz = Math.round((z1 - z0) / d), m = nx + 1, P = new Float32Array(m * (nz + 1) * 3), W = new Uint8Array(m * (nz + 1) * 4), A = new Uint8Array(m * (nz + 1) * 4), I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, q = j * m + i; P[q * 3] = x; P[q * 3 + 1] = h(x, z); P[q * 3 + 2] = z; const ww = w(x, z), aa = a(x, z); for (let e = 0; e < 4; e++) { W[q * 4 + e] = clamp(ww[e]) * 255; A[q * 4 + e] = clamp(aa[e]) * 255; } if (i < nx && j < nz && !(hole && hole(x + d / 2, z + d / 2))) I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aT', new T.BufferAttribute(W, 4, true)); g.setAttribute('aA', new T.BufferAttribute(A, 4, true)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function mesh(sc, g, m, p = [0, 0, 0], ry = 0, s = 1) { const o = new T.Mesh(g, m); o.position.set(...p); o.rotation.y = ry; o.scale.setScalar(s); sc.add(o); return o; }
// sagging wires between points, drawn as hair-thin ribbons
export function wires(sc, spans, r = .008, sag = .5) { const P = [], N = [], I = []; for (const [a, b, sg = sag] of spans) { const n = 10, k = P.length / 3; const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; for (let i = 0; i <= n; i++) { const t = i / n, y = lerp(a[1], b[1], t) - 4 * sg * t * (1 - t), x = lerp(a[0], b[0], t), z = lerp(a[2], b[2], t); for (const [ox, oy] of [[0, 1], [.87, -.5], [-.87, -.5]]) { P.push(x - dz / l * ox * r, y + oy * r, z + dx / l * ox * r); N.push(-dz / l * ox, oy, dx / l * ox); } if (i < n) for (let e = 0; e < 3; e++) { const q = k + i * 3 + e, w = k + i * 3 + (e + 1) % 3; I.push(q, w, q + 3, w, w + 3, q + 3); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('aA', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 4).fill(1), 4)); g.setAttribute('aT', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 4).fill(1), 4)); g.setIndex(I); const o = new T.Mesh(g, M({ two: true, col: [.018, .016, .015], rough: .7 })); sc.add(o); return o; }
export const scatter = (n, seed, f) => { const r = rng(seed), o = []; let c = 0; while (o.length < n && c++ < n * 12) { const it = f(r); if (it) o.push({ r: r() * 6.283, s: .7 + r() * .6, d: [r(), 0, 1, r()], ...it }); } return o; };
export const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if (zi > z !== zj > z && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

// Soft pools of light seen from above. One quad per source, drawn into a small HDR map that every surface and the haze can look up.
export class Glow {
  constructor(max, cx, cz, size, { base = 0, fall = .5, spec = .4, k = 1, vol = 0 } = {}) {
    this.n = 0; this.max = max; this.o = { cx, cz, size, base, fall, spec, k, vol }; const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); const at = n => { const a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = at('iA'); this.b = at('iB'); g.boundingSphere = new T.Sphere(V(), 1e9);
    this.m = new T.ShaderMaterial({ uniforms: { uB: G.uGlowB }, vertexShader: 'attribute vec4 iA,iB; uniform vec4 uB; varying vec2 q; varying vec3 c; void main(){ q=position.xy; c=iB.rgb; vec2 p=(iA.xy+position.xy*iA.zw-uB.xy)*uB.z*2.; gl_Position=vec4(p,0.,1.); }', fragmentShader: 'varying vec2 q; varying vec3 c; void main(){ float r=dot(q,q); if(r>1.) discard; float f=(1.-r); gl_FragColor=vec4(c*f*f*(.25+.75/(1.+9.*r)),1.); }', blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false, side: T.DoubleSide });
    this.g = g; this.scene = new T.Scene(); const me = new T.Mesh(g, this.m); me.frustumCulled = false; this.scene.add(me); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  begin() { this.n = 0; } add(x, z, r, c, k = 1, rz = r) { if (this.n >= this.max || k <= 0) return; const i = this.n++; this.a.setXYZW(i, x, z, r, rz); this.b.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, 1); }
  end(pass, k = 1, cx = this.o.cx, cz = this.o.cz) { const o = this.o; G.uGlowB.value.set(cx, cz, 1 / o.size, o.base); G.uGlowK.value.set(o.k * k, o.fall, o.spec, o.vol * k); this.g.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; pass(this.scene, this.cam); }
}

const h2 = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
export const fbm = (x, z, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * noise(x, z); x = x * 2.03 + 17.3; z = z * 2.03 + 9.1; a *= .5; } return s; };

// Strips of quads with a surface id, tint and painted occlusion; used for roads that follow a curve.
export class Build {
  constructor() { this.P = []; this.U = []; this.A = []; this.T = []; this.I = []; }
  grid(rows, L, { tint = [1, 1, 1], ao = 1, uv, flip = false, em = 0, wear = .5 } = {}) { const n = rows[0].length, k = this.P.length / 3; rows.forEach((R, i) => R.forEach((p, j) => { this.P.push(...p); const u = uv ? uv(i, j) : null; this.U.push(...(u || [0, 0])); const a = ao.length ? ao[j] : ao; this.A.push(a, L / 255, wear, u ? 0 : 1); this.T.push(...tint, em); if (i && j) { const q = k + i * n + j, a0 = q - n - 1, b = q - n, c = q - 1; flip ? this.I.push(a0, b, c, b, q, c) : this.I.push(a0, c, b, b, c, q); } })); return this; }
  geo() { const g = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.P, 3)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('aA', f(this.A, 4)); g.setAttribute('aT', f(this.T, 4)); g.setIndex(this.I); g.computeVertexNormals(); return g; }
}
// even arc-length samples along a smooth curve through the points
export function curve(pts, step = 4) { const c = new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), l = c.getLength(), n = Math.max(2, Math.round(l / step)), o = c.getSpacedPoints(n).map(p => [p.x, p.y, p.z]); o.len = l; return o; }
