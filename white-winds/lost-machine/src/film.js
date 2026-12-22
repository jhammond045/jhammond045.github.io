// The edit. Every shot is a function of the time in the recording and of nothing else, so any moment can be drawn on its own.
import * as T from '../lib/three.module.js';
import { E, renderFrame, setSky } from './core.js'; import { G } from './mat.js'; import * as AS from './assets.js';
import { clamp, ss } from './common.js'; import { shots, SETS } from './shots.js'; import { osd } from './osd.js';
const S = {}, MOD = {}, cam = new T.PerspectiveCamera(50, 16 / 9, .05, 20000), cam0 = new T.PerspectiveCamera(50, 16 / 9, .05, 20000), VP = new T.Matrix4(), V = new T.Vector3(), Q = new T.Quaternion(), Z = new T.Vector3(0, 0, 1);
export let SHOTS = [];
export const find = t => { let i = SHOTS.length - 1; while (i > 0 && SHOTS[i].t0 > t) i--; return i; };

export async function load(step = () => {}) {
  await AS.tiles(E.R); step('light', 0); let n = 0;
  for (const k of SETS) { MOD[k] = await import(`./sets/${k}.js`); S[k] = await MOD[k].build(AS); step(k, ++n / SETS.length); await new Promise(r => setTimeout(r, 0)); }
  SHOTS = shots(S, MOD); return S;
}
function place(c, a, asp) { // a = [x,y,z, tx,ty,tz, fov, roll]
  c.position.set(a[0], a[1], a[2]); c.up.set(0, 1, 0); c.lookAt(a[3], a[4], a[5]); if (a[7]) c.quaternion.multiply(Q.setFromAxisAngle(Z, a[7])); c.fov = a[6]; c.aspect = asp; }
let last = null;
// draws the picture that belongs to time t; `more` changes the look (start screen only)
export function draw(t, more = null, asp = E.W / E.H) {
  const i = find(t), s = SHOTS[i], set = S[s.set], u = clamp((t - s.t0) / (s.t1 - s.t0)), look = s.look(t, u), a = s.cam(t, u); if (more) Object.assign(look, more(look)); if (look.osd) look.overlay = osd(look.osd); G.uT.value = t; G.uWind.value.set(.8, .6, look.wind ?? .12, t);
  if (last !== s.set) { G.uMem.value.set(0, 0, 0, -1); last = s.set; }
  place(cam, a, asp); cam.near = look.near || .08; cam.far = look.far || 20000; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const tb = Math.max(s.t0, t - 1 / 60);
  let sh = 0; if (t > s.t0 && look.shutter !== 0) { place(cam0, s.cam(tb, clamp((tb - s.t0) / (s.t1 - s.t0))), asp); cam0.near = cam.near; cam0.far = cam.far; cam0.updateProjectionMatrix(); cam0.updateMatrixWorld(); cam0.matrixWorldInverse.copy(cam0.matrixWorld).invert(); VP.multiplyMatrices(cam0.projectionMatrix, cam0.matrixWorldInverse); const mv = cam.position.distanceTo(cam0.position), an = cam.quaternion.angleTo(cam0.quaternion); if (an * 57.3 / cam.fov > .0012 || mv > .01) sh = look.shutter ?? .7; }
  look.shutter = sh; if (look.sky) setSky(look.sky); set.update?.(t, cam, look); const L8 = look.lights || []; G.uLN.value = L8.length; L8.forEach((l, i) => { G.uL.value[i].set(...l.p, l.r); G.uLC.value[i].set(...l.c); }); renderFrame(set, cam, look, sh ? VP : null); return { i, s, look };
}
// every place is drawn a few times before the film begins, so that no shader or texture has to be prepared while it plays
export async function warm(step) { for (const [i, s] of SHOTS.entries()) { for (const f of [.02, .5, .98]) draw(s.t0 + (s.t1 - s.t0) * f); if (i % 4 === 3) { step(i / SHOTS.length); await new Promise(r => setTimeout(r, 0)); } } last = null; }
// picture behind the start screen: the first shot through a half-open iris, moving with the wind; or the frame at which the film was asked to begin
export function start(clock, from) { const k = ss(0, 1.6, clock - (start.at ??= clock)); draw(from || 9, l => from ? { exp: (l.exp || 1) * .35, fade: Math.max(l.fade || 0, 1 - k) } : { exp: .125, iris: .56 + .012 * Math.sin(clock * .9), fade: 1 - k, dof: [1.02 + .16 * Math.sin(clock * .23), 11, 12], shutter: 0 }); G.uT.value = clock; }
export const sets = S;
