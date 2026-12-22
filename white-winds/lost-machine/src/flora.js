// Plant and scanned-prop materials, and helpers that place every part of a model.
import { M } from './mat.js';
import { A, tex, inst, pack } from './assets.js';
let F;
// Turn a vine tuft, which faces +Z, to lie against a surface with outward normal n, a little untidily.
export const against = (n, q, spin = 1.4) => ({ r: Math.atan2(n[0], n[2]) + (q() - .5) * .7, tx: Math.asin(-n[1] / Math.hypot(...n)) + (q() - .5) * .5, tz: (q() - .5) * spin });
const SW = { palm: [.30, 22, .02, 0], tree: [.10, 10, .022, 0], shrub: [.03, 2.2, .012, 0], grass: [.10, .6, 0, 0] };
const kind = n => /^palm/.test(n) ? 'palm' : /^chap/.test(n) ? 'shrub' : 'tree';
export async function flora() {
  if (F) return F; await pack('plants'); const map = await tex('tex/leaves.webp', { wrap: false }), nm = await tex('tex/leaves_n.webp', { srgb: false, wrap: false });
  const cache = {}, bark = {}; await Promise.all(['jac', 'oakb', 'sycb', 'strb', 'twig'].map(async k => { bark[k] = [await tex(`ph/${k}_d.webp`), await tex(`ph/${k}_n.webp`, { srgb: false })]; }));
  const leafMat = (o = {}) => M({ def: 'INST FOL WIND AOATT ' + (o.defs || ''), map, nm, alpha: .42, rough: .6, bump: .8, trans: [.9, 1, .45], sway: SW.tree, ...o });
  const grassMat = (o = {}) => M({ def: 'INST FOL WIND AOATT ' + (o.defs || ''), two: true, rough: .6, trans: [.9, .85, .5], sway: SW.grass, fmid: 'alb.rgb*=vT.rgb; trans=alb.rgb*uTrans;', vmid: '{ float dn=distance(base,uCam); p*=smoothstep(uNearF*.55,uNearF,dn); }', ...o });
  const farGrass = { vmid: '{ float dn=distance(base,uCam); p*=smoothstep(7.,15.,dn); }' }; // wide blades stand in for whole tufts, so they hide near the camera
  const woodMat = (k, sway, o = {}) => k === 'palmbark' ? M({ def: 'INST TILE WIND AOATT ' + (o.defs || ''), sway, ...o }) : k === 'euc' ? M({ def: 'INST WIND ' + (o.defs || ''), sway, col: [.60, .54, .46], rough: .85, ...o }) : M({ def: 'INST WIND ' + (o.defs || ''), sway, map: bark[k][0], nm: bark[k][1], rough: .9, ...o });
  // variant: named set of overrides (growth uniforms, tint) so a set can own its plants
  const plant = (sc, n, items, cell = 0, v = {}, vk = '') => {
    const out = [], K = kind(n); for (const suf of ['', '_t', '_w', '_f', '_l', '_b']) {
      const g = A.g[n + suf]; if (!g || (v.skip || '').includes(suf || '-')) continue; const mt = g.userData.mat, far = /^grass[FG]$/.test(n), key = [mt, K, suf, vk, far].join('|');
      const m = cache[key] ||= mt === 'leaves' ? leafMat({ sway: K === 'tree' && !suf ? [.10, 1.2, .01, 0] : SW[K], ...(suf === '_f' ? { rough: .5, trans: [.65, .75, .32] } : suf === '_b' ? { trans: [.75, .55, .95], rough: .7, leaf: [1.35, 1.25, 1.12] } : {}), ...v }) : mt === 'grass' ? grassMat(far ? { ...v, ...farGrass } : v) : woodMat(mt, SW[K], v.uGrow ? { defs: v.defs, uGrow: v.uGrow, growW: v.growW, growPast: v.growPast } : {});
      const o = inst(g, m, items, cell); if (mt === 'grass') o.children.forEach(c => c.userData.near = true); sc.add(o); out.push(o);
    } return out;
  };
  return F = { plant, leafMat, grassMat, woodMat, cache, map, nm };
}
// ---- scanned props: name -> parts name, name.1, name.2 … each with its own maps
const pm = {};
const NOMAP = new Set(['baseball_01_m', 'boombox_speakers_n', 'wall_clock_glass_d', 'wall_clock_glass_n', 'exterior_aircon_unit_rusted_02_d']); // these models come without that map
export async function propTex(names, o = {}) { // preload maps for these props
  const need = new Set(); for (const n of names) for (const g of parts(n)) need.add(g.userData.mat);
  await Promise.all([...need].map(async k => { if (pm[k]) return; pm[k] = {}; const t = (s, srgb) => NOMAP.has(`${k}_${s}`) ? null : tex(`ph/${k}_${s}.webp`, { srgb }); const [d, n, m] = await Promise.all([t('d', true), t('n', false), t('m', false)]); pm[k] = { map: d, nm: n, arm: m }; }));
}
export const parts = n => { const r = []; if (A.g[n]) r.push(A.g[n]); if (!/\.\d+$/.test(n)) for (let i = 1; A.g[`${n}.${i}`]; i++) r.push(A.g[`${n}.${i}`]); return r; };
const mc = {};
export function prop(sc, n, items, cell = 0, o = {}, vk = '') { const out = []; for (const g of parts(n)) { const k = g.userData.mat, m = mc[k + vk] ||= M({ def: 'INST ' + (o.defs || ''), ...pm[k], ...o }); const x = inst(g, m, items, cell); sc.add(x); out.push(x); } return out; }
export const propMaps = k => pm[k];
