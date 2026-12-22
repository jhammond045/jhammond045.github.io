// Sky: single-scattering atmosphere (Rayleigh + Mie haze + ozone) with a cheap multiple-scattering term,
// solved once at load into a 3D table (relative azimuth, view elevation, sun elevation).
import * as T from '../lib/three.module.js';
const R0 = 6360, RT = 6440, HR = 8, HM = 1.25;
const bR = [5.802e-3, 13.558e-3, 33.1e-3], bM = 7.5e-3, aM = 2.2e-3, bO = [.65e-3, 1.881e-3, .085e-3];
const NX = 48, NY = 64, NZ = 72, E0 = -16, E1 = 90; // sun elevation range in degrees (sqrt spaced around 0)
const z2e = z => { const s = z * 2 - 1; return s < 0 ? -E0 * -(s * s) : E1 * s * s; };
export const e2z = e => e < 0 ? .5 - .5 * Math.sqrt(Math.min(1, e / E0)) : .5 + .5 * Math.sqrt(Math.min(1, e / E1));
const TW = 96, TH = 32; let Tlut;
function depthTo(h, mu, o) { // optical depth to space from altitude h, cos zenith mu
  const r = R0 + h, b = r * mu, c = r * r - RT * RT, L = -b + Math.sqrt(Math.max(0, b * b - c));
  const N = 32; o[0] = o[1] = o[2] = 0; let hit = false;
  for (let i = 0; i < N; i++) {
    const u = (i + .5) / N, s = L * u * u, ds = L * 2 * u / N, rr = Math.sqrt(r * r + s * s + 2 * r * mu * s), a = rr - R0;
    if (a < 0) { hit = true; break; }
    const dr = Math.exp(-a / HR) * ds, dm = Math.exp(-a / HM) * ds, dz = Math.max(0, 1 - Math.abs(a - 25) / 15) * ds;
    for (let k = 0; k < 3; k++) o[k] += bR[k] * dr + (bM + aM) * dm + bO[k] * dz;
  }
  if (hit) o[0] = o[1] = o[2] = 1e3;
}
function buildT() {
  Tlut = new Float32Array(TW * TH * 3); const o = [0, 0, 0];
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
    const h = 80 * (j / (TH - 1)) ** 2, m = -.35 + 1.35 * i / (TW - 1); depthTo(h, m, o);
    for (let k = 0; k < 3; k++) Tlut[(j * TW + i) * 3 + k] = Math.exp(-o[k]);
  }
}
function trans(h, mu, o) {
  const x = Math.min(TW - 1.001, Math.max(0, (mu + .35) / 1.35 * (TW - 1))), y = Math.min(TH - 1.001, Math.sqrt(Math.max(0, h) / 80) * (TH - 1));
  const i = x | 0, j = y | 0, fx = x - i, fy = y - j, a = (j * TW + i) * 3, b = a + 3, c = a + TW * 3, d = c + 3;
  for (let k = 0; k < 3; k++) o[k] = (Tlut[a + k] * (1 - fx) + Tlut[b + k] * fx) * (1 - fy) + (Tlut[c + k] * (1 - fx) + Tlut[d + k] * fx) * fy;
}
const el2v = e => .5 + .5 * Math.sign(e) * Math.sqrt(Math.abs(e) / 90), v2el = v => { const s = v * 2 - 1; return Math.sign(s) * s * s * 90; };
let table;
export function buildSky() {
  buildT(); table = new Float32Array(NX * NY * NZ * 4); const tr = [0, 0, 0], rad = Math.PI / 180, g = .76;
  for (let z = 0; z < NZ; z++) {
    const se = z2e(z / (NZ - 1)) * rad, sy = Math.sin(se), sx = Math.cos(se);
    for (let y = 0; y < NY; y++) {
      const ve = Math.max(v2el(y / (NY - 1)), .02) * rad, dy = Math.sin(ve), dh = Math.cos(ve);
      const r = R0 + .15, b = r * dy, L = -b + Math.sqrt(b * b - (r * r - RT * RT));
      for (let x = 0; x < NX; x++) {
        const az = Math.PI * x / (NX - 1), cs = sx * dh * Math.cos(az) + sy * dy;
        const pR = .0596831 * (1 + cs * cs), pM = .1193662 * (1 - g * g) * (1 + cs * cs) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * cs, 1.5));
        const N = 26; let o0 = 0, o1 = 0, o2 = 0, c0 = 0, c1 = 0, c2 = 0;
        for (let i = 0; i < N; i++) {
          const u = (i + .5) / N, s = L * u * u, ds = L * 2 * u / N, rr = Math.sqrt(r * r + s * s + 2 * r * dy * s), h = rr - R0;
          const eR = Math.exp(-h / HR), eM = Math.exp(-h / HM), eO = Math.max(0, 1 - Math.abs(h - 25) / 15);
          const k0 = bR[0] * eR + (bM + aM) * eM + bO[0] * eO, k1 = bR[1] * eR + (bM + aM) * eM + bO[1] * eO, k2 = bR[2] * eR + (bM + aM) * eM + bO[2] * eO;
          const t0 = Math.exp(-o0 - k0 * ds * .5), t1 = Math.exp(-o1 - k1 * ds * .5), t2 = Math.exp(-o2 - k2 * ds * .5);
          // local up at the sample changes the sun angle: matters at twilight
          const px = dh * Math.cos(az) * s, pz = dh * Math.sin(az) * s, py = r + dy * s, mu = (px * sx + py * sy) / rr;
          trans(h, mu, tr);
          const ms = .055 * Math.max(0, Math.min(1, (se / rad + 9) / 20)); // isotropic multiple scattering
          c0 += t0 * ds * (tr[0] * (bR[0] * eR * pR + bM * eM * pM) + ms * (tr[0] * .7 + .3 * tr[1]) * (bR[0] * eR + bM * eM));
          c1 += t1 * ds * (tr[1] * (bR[1] * eR * pR + bM * eM * pM) + ms * (tr[1]) * (bR[1] * eR + bM * eM));
          c2 += t2 * ds * (tr[2] * (bR[2] * eR * pR + bM * eM * pM) + ms * (tr[2] * .7 + .3 * tr[1]) * (bR[2] * eR + bM * eM));
          o0 += k0 * ds; o1 += k1 * ds; o2 += k2 * ds;
        }
        const q = (z * NY * NX + y * NX + x) * 4; table[q] = c0; table[q + 1] = c1; table[q + 2] = c2; table[q + 3] = 1;
      }
    }
  }
  const half = new Uint16Array(table.length); for (let i = 0; i < half.length; i++) half[i] = T.DataUtils.toHalfFloat(table[i]);
  const tex = new T.Data3DTexture(half, NX, NY, NZ); tex.type = T.HalfFloatType; tex.format = T.RGBAFormat;
  tex.minFilter = tex.magFilter = T.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; return tex;
}
export function skyAt(out, dx, dy, dz, sun, z) { // radiance per unit sun irradiance
  const e = Math.asin(Math.max(-1, Math.min(1, dy))) * 180 / Math.PI, v = el2v(Math.max(e, 0)) * (NY - 1);
  const lh = Math.hypot(dx, dz) * Math.hypot(sun.x, sun.z) + 1e-9, az = Math.acos(Math.max(-1, Math.min(1, (dx * sun.x + dz * sun.z) / lh))) / Math.PI * (NX - 1);
  const Z = Math.min(NZ - 1.001, z * (NZ - 1)), i = Math.min(NX - 2, az | 0), j = Math.min(NY - 2, v | 0), k = Z | 0, fx = az - i, fy = v - j, fz = Z - k;
  out[0] = out[1] = out[2] = 0;
  for (let c = 0; c < 8; c++) {
    const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz), q = ((k + (c >> 2)) * NY * NX + (j + (c >> 1 & 1)) * NX + i + (c & 1)) * 4;
    out[0] += table[q] * w; out[1] += table[q + 1] * w; out[2] += table[q + 2] * w;
  }
}
export function sunColor(elev, out) { trans(.15, Math.sin(elev * Math.PI / 180), out); const f = Math.max(0, Math.min(1, (elev + .8) / 1.6)); out[0] *= f; out[1] *= f; out[2] *= f; return out; }
const dirs = []; { const n = 180; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); } }
// L2 spherical harmonics of the sky plus a bounced-light ground, ready for irradiance/pi lookups
export function skySH(sh, sun, z, E, tint, ground, sunC, extra) {
  for (const v of sh) v.set(0, 0, 0); const s = [0, 0, 0]; let ir = 0, ig = 0, ib = 0; const L = [];
  for (const d of dirs) if (d[1] > 0) { skyAt(s, d[0], d[1], d[2], sun, z); const c = [s[0] * E * tint[0] + extra[0], s[1] * E * tint[1] + extra[1], s[2] * E * tint[2] + extra[2]]; L.push(c); ir += c[0] * d[1]; ig += c[1] * d[1]; ib += c[2] * d[1]; } else L.push(null);
  const w = 4 * Math.PI / dirs.length, ndl = Math.max(0, sun.y), gr = [(ir * w + sunC[0] * ndl) / Math.PI * ground[0], (ig * w + sunC[1] * ndl) / Math.PI * ground[1], (ib * w + sunC[2] * ndl) / Math.PI * ground[2]];
  dirs.forEach((d, i) => {
    const c = L[i] || gr, [x, y, zz] = d, B = [.282095, .488603 * y, .488603 * zz, .488603 * x, 1.092548 * x * y, 1.092548 * y * zz, .315392 * (3 * zz * zz - 1), 1.092548 * x * zz, .546274 * (x * x - y * y)];
    for (let k = 0; k < 9; k++) { sh[k].x += c[0] * B[k] * w; sh[k].y += c[1] * B[k] * w; sh[k].z += c[2] * B[k] * w; }
  });
  const A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25]; for (let k = 0; k < 9; k++) sh[k].multiplyScalar(A[k]); // irradiance / pi
}
