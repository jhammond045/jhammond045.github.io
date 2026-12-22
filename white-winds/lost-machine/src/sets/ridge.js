// Mount Lee, behind the hillside letters, the basin beyond. Dawn in the first verse, every light in the city at the chorus.
import * as T from '../../lib/three.module.js';
import { M, G } from '../mat.js'; import { skyMesh } from '../core.js'; import { flora } from '../flora.js'; import { la, H, polar, groundMat, buildings, lights, traffic, cityU } from '../la.js';
const WORD = 'HOLLYWOOD', LX = [-60.5, -47, -34.2, -22.6, -11, 3, 17.4, 30.4, 43.4], Z0 = 2;
export const letterY = i => Math.min(H(LX[i] - 4, Z0), H(LX[i] + 4, Z0)) + .6;
export async function build(AS) {
  await Promise.all([la(), flora(), AS.pack('letters'), AS.pack('rocks')]); const F = await flora(), { A, inst, rng } = AS, sc = new T.Scene(), r = rng(8);
  const g = polar({ c: [0, -60], r0: 1, k: 1.035, seg: 560, w: (x, z, y) => { const e = Math.sin(x * .13) * Math.cos(z * .11) * .5 + .5, s = Math.abs(H(x + 3, z) - H(x - 3, z)) / 6; return [.35 + s, .75 * e + .15, s * .5, .12]; } }); const gm = new T.Mesh(g, groundMat()); gm.userData.cast = false; sc.add(gm);
  const B = buildings(); B.traverse(o => o.userData.cast = false); sc.add(B); const Li = lights(), Tr = traffic(); sc.add(Li, Tr);
  const lit = { value: 0 }, age = { value: .75 }, lm = M({ def: 'TILE AOATT', uAge: age, u: { uFl: lit }, fpars: 'uniform float uFl;', fmid: 'emi+=alb.rgb*uFl*step(vL,12.5)*step(11.5,vL)*(.55+.45*smoothstep(0.,13.,vO.y))*vec3(1.,.93,.80);' }); const L = []; // letters: some down, all back in memory
  [...WORD].forEach((c, i) => { const o = new T.Mesh(A.g['L_' + c], lm); o.position.set(LX[i], letterY(i), Z0); o.base = o.position.clone(); sc.add(o); L.push(o); });
  const mast = new T.Mesh(A.g.mast, lm); mast.position.set(92, H(92, -88), -88); sc.add(mast);
  const put = (n, k, R, f = {}, v = {}, vk = '', cell = 40, zc = -40) => { const it = []; let c = 0; while (it.length < k && c++ < k * 8) { const a = r() * 6.283, q = Math.pow(r(), f.p || .7) * R, x = Math.cos(a) * q * 1.4 + (f.x || 0), z = zc + Math.sin(a) * q; if (f.ok && !f.ok(x, z)) continue; it.push({ p: [x, H(x, z) - .04, z], r: r() * 6.28, s: (f.s || 1) * (.65 + r() * .7), d: [r(), 0, 1, r()], n: f.n ? undefined : undefined }); } return F.plant(sc, n, it, cell, v, vk); };
  const path = (x, z) => Math.abs(z + 52 - Math.sin(x * .05) * 3) < 2.0; const gold = { leaf: [1.0, .76, .38] }, off = (x, z) => !path(x, z) && Math.hypot(x, z + 60) > 1.6;
  put('grassA', 1500, 15, { ok: off, p: .7 }, gold, 'g', 8, -58); put('grassC', 1100, 20, { ok: off, p: .7 }, gold, 'g', 8, -56); put('grassF', 7000, 120, { ok: off, p: .6, s: 1.5 }, gold, 'g', 30, -30);
  ['chapA', 'chapB', 'chapC', 'chapD'].forEach((n, i) => { put(n, 5, 30, { ok: (x, z) => off(x, z) && Math.hypot(x, z + 60) > 7, p: .8 }, {}, '', 0, -56); put(n, 200, 190, { ok: (x, z) => off(x, z) && !(Math.abs(x) < 75 && Math.abs(z - 4) < 10 && r() < .8) && Math.hypot(x, z + 56) > 24, p: .55, s: 1.1 }, { skip: '_w' }, 'far', 60, 0); });
  put('poppy', 420, 16, { ok: off, p: .8 }, {}, '', 9, -56); put('lupine', 160, 14, { ok: off, p: .8 }, {}, '', 9, -56); put('palmDlo', 16, 340, { s: .8 }, {}, '', 0, 160);
  const s = skyMesh(); s.U.uNz.value = G.uNz.value; s.U.uCld.value.set(.36, .4, 0, .6); sc.add(s);
  return { scene: sc, H, L, lit, age, sky: s, Li, Tr, update(t, cam, look) { const m = look.mem || 0; // fallen letters stand up again with the memory
      const fall = { 0: [0, 0, .16, 0], 2: [-1.18, .06, .1, -2.2], 4: [1.35, .1, -.3, -1.6], 6: [-.32, -.05, .22, -1.2] }; L.forEach((o, i) => { const f = fall[i]; if (!f) return; const k = 1 - m; o.rotation.set(f[0] * k, f[1] * k, f[2] * k); o.position.y = o.base.y + f[3] * k; }); lit.value = (look.sign || 0); age.value = .75 * (1 - m); cityU.uCityW.value.set(...(look.city || [0, 0, 0, 0])); cityU.uCityO.value.set(0, 0, 0); s.U.uStar.value = look.star || 0; } };
}
export const look = t => t < 100 ? { sky: { az: 12, el: 5.5, sun: 22, sky: 20, haze: [.00016, .0036, 90, 60], hazeG: [.035, 9, .0] }, shadow: { r0: 26, r1: 170, depth: 400 }, exp: 1.05, bloom: .08, ao: { r: 1.2, k: .8, d: 200 } }
  : { sky: { az: 200, el: -9, sun: 22, sky: 20, moon: .05, night: [.006, .010, .022], haze: [.00007, .0036, 90, 60] }, shadow: null, exp: 1.5, bloom: .10, ao: null, mem: 1, sign: 1, star: .5, city: [26000, 1.1, 1, 1] };
