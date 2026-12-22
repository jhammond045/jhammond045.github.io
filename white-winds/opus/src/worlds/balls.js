// World 5 (9:33-12:12): the Play of the Five Balls. The crystal has burst into five glass balls, and the three towers
// of the first world juggle them: one ball lands on every half-beat. Harp runs send a ball along a ramp, one bay per note,
// upward when the melody climbs. A day goes by; at the end the balls bounce off the water and up into the night sky.
import { THREE, G, material } from '../engine.js';
import { M, last, span, windAt, env, key, path, lin, clamp, lerp, smooth, rng } from '../music.js';
import { getSea, daylight, instanced, quadGeo, ribbon, PUT, GLOW_FS, GLOW_BLEND } from './sea.js';

const v = x => ({ value: x }), TAU = Math.PI * 2, V3 = (...a) => new THREE.Vector3(...a), V4 = (...a) => new THREE.Vector4(...a);
const B = k => 573.43 + 1.1085 * k, G0 = 22;       // time of beat k; gravity (a little playful)
export const HUE = [[1.0, .52, .10], [1.0, .17, .32], [.06, .76, .90], [.50, .27, 1.0], [.20, 1.0, .48]];       // gold, rose, turquoise, violet, green

// ---- places a ball can touch: the ramps of the towers, their tops, the ring on the water. Each is a curve with one parameter.
const TW = [{ x: -39.5, z: -2, H: 104, Rb: 9.6, Rt: 2.6, N: 8, nb: 11, hand: 1, a0: -.6, y0: 4.6 }, { x: -24.5, z: -9, H: 110, Rb: 9.2, Rt: 2.6, N: 9, nb: 11, hand: 1, a0: 1.2, y0: 4.6 }, { x: 0, z: 0, H: 106.8, Rb: 15.2, Rt: 5.4, N: 8, nb: 16, hand: -1, a0: -Math.PI / 2 - .55, y0: 5.2 }];
const ramp = (k, s, off = 0) => { const T = TW[k], g = u => { const x = clamp(u, 0, T.N) / T.N; return 1.35 * x - .35 * x * x; }, R = T.Rb + (T.Rt - T.Rb) * g(s + 1) ** .86, W = R * .4 + .4, a = T.a0 + T.hand * TAU * s, r = R - W * .5 + off * W; return [T.x + r * Math.cos(a), T.y0 + T.H * g(s) + .12, T.z - r * Math.sin(a)]; };
const crown = (k, a) => { const T = TW[k], r = [1.8, 1.9, 4.4][k], y = [108.4, 116.95, 115.9][k]; return [T.x + r * Math.cos(a), y, T.z + r * Math.sin(a)]; };
const RINGC = [0, 0, 122], OPEN = [-31, 0, 118], pool = (c, a, r = 13) => [c[0] + r * Math.cos(a), 0, c[2] + r * Math.sin(a)];
const CURVE = { r0: s => ramp(0, s), r1: s => ramp(1, s), r2: s => ramp(2, s), c0: a => crown(0, a), c1: a => crown(1, a), c2: a => crown(2, a), w: a => pool(RINGC, a), o: a => pool(OPEN, a) };

// lanterns of the tower bays in colours: a texture with the time and colour of each, and a sprite for each. The planets use them too.
export function bayLamps(P) {
  if (P.bays) return P.bays; const tex = new THREE.DataTexture(new Float32Array(256 * 3 * 4), 256, 3, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; const uLamp = v(1);
  const mesh = new THREE.Mesh(instanced(quadGeo(), { iP: [4, P.lamps.flatMap(l => l.slice(0, 4))], iT: [1, P.lamps.map(l => l[4])] }, P.lamps.length), material(PUT + `in vec4 iP; in float iT; uniform highp sampler2D tLit; uniform float uLamp; void main(){ vec4 q = texelFetch(tLit, ivec2(int(iP.w*255.+.5), int(iT+.5)), 0); float a = uT-q.r; float on = a > 0. ? .7+3.*exp(-a*1.7) : 0.; on *= .9+.1*sin(uT*2.7+iP.x*9.+iP.y*5.); put(bendP(iP.xyz), q.gba*on*uLamp*.34, 1.8*(.8+.3*on)); }`, GLOW_FS, { uNF: P.NF, tDepth: G.tDepth, tLit: v(tex), uLamp }, { ...GLOW_BLEND }));
  mesh.frustumCulled = false; P.glow.add(mesh); return P.bays = { tex, uLamp, mesh };
}
export const nightBay = (k, i) => HUE[(k * 2 + Math.floor(i / 255 * TW[k].N)) % 5].map(x => .25 + .75 * x);      // colours when all of them are lit

export async function makeBalls() {
  const sea = await getSea(), P = sea.parts, { scene, glow } = sea, rnd = rng(77);
  const notes = (a, b, gap = .1) => { const o = []; for (const n of span(M.harp, a, b)) if (!o.length || n[0] - o[o.length - 1] > gap) o.push(n[0]); return o; };

  // ---------------- the score: for every ball a list of landings { t, p, c: curve, s: place on it, e: strength, w: on water, up: extra height of the leap that follows }
  const L = [[], [], [], [], []]; const land = (b, t, o) => { L[b].push({ t, e: .6, w: 0, ...o, p: o.c ? CURVE[o.c](o.s) : o.p }); };
  const run = (b, k, ts, s0, bays, lag = 0, e = .7) => { ts.forEach((t, i) => land(b, t + lag, { c: 'r' + k, s: s0 + bays * i / TW[k].nb, e })); return s0 + bays * (ts.length - 1) / TW[k].nb; };
  const juggle = (n0, n1, on, turn = 0) => { for (let n = n0; n <= n1; n++) { const b = ((n - 2) % 5 + 5) % 5, k = [2, 1, 0][(n + 1) % 3], t = B(n / 2); if (!on || on(b, t)) land(b, t, { c: 'c' + k, s: b * 1.256 + n * .7 + turn, e: n % 2 ? .55 : 1 }); } };
  // 9:33 the burst, then the towers start to juggle
  for (let b = 0; b < 5; b++) land(b, 573.43, { p: [-14 + 3 * Math.cos(b * 1.256), 136 + 2 * Math.sin(b * 2.5), 16 + 3 * Math.sin(b * 1.256)], e: b ? 0 : 2.2 });
  juggle(2, 31, (b, t) => t < (b ? 588.3 : 580.9));
  // 9:41 gold leaves the game: five bays down, then up the big tower while the melody climbs
  let q = run(0, 2, notes(581.5, 582.3), 4.32, -1); land(0, B(8.5), { c: 'r2', s: q, e: .5 }); land(0, B(9), { c: 'r2', s: q, e: .4 }); q = run(0, 2, notes(583.7, 588.5, .12), q, 1);
  for (const t of [589.33, 589.73, 590.13, 590.33]) { q += 1 / 16; land(0, t, { c: 'r2', s: q, e: .6 }); }
  // 9:51 in canon through the eleven arches, one arch per beat, then up the ten stairs with the notes and in at the door
  const stairN = notes(602.4, 605.5), LAG = .4 * 1.1085; [1, 2, 3, 4, 0].forEach((b, i) => {
    for (let j = 0; j < 11; j++) land(b, B(15 + j) + i * LAG, { p: [((i + j) % 2 ? 2.1 : -2.1), 0, 181.6 - 11.2 * j], w: 1, e: i ? .55 : .9 });
    stairN.forEach((t, j) => { if (j >= i && t > B(25) + i * LAG + .3) land(b, t, { p: [(i - 2) * 1.5, .45 + .53 * (j - i), 60.5 - 4 * (j - i)], e: .5 }); }); land(b, 605.4 + i * .19, { p: [(i - 2) * .5, 5.9, 19], e: .3 }); });
  // 10:06 call and answer: the big tower, then the second, then the first
  run(0, 2, notes(606.35, 608.6), 2.62, 1); run(0, 2, notes(608.6, 610.8), 3.12, -1); run(1, 1, notes(612.3, 615.7), 1.2, 1); run(2, 0, notes(616.7, 618.1), 1.7, 1); run(3, 2, notes(616.7, 618.1), 2.9, 1);
  // 10:19 all five run up, turn at the highest note and tumble down
  { const up = notes(619.3, 621.85), dn = notes(621.95, 625.2); for (let b = 0; b < 5; b++) { const e = run(b, 2, up, 3.3 - b * .115, 1.5, b * .06), f = run(b, 2, dn, e, -2.1, (4 - b) * .06); land(b, 625.75 + (4 - b) * .08, { c: 'r2', s: f - .3 }); } }
  // 10:26 one splash per beat; they bounce on the water until the light goes
  for (let b = 0; b < 5; b++) for (let k = 48 + b; k < 55; k++) land(b, B(k), { c: 'o', s: .5 + b * TAU / 5 + (k - 48 - b) * .10, w: 1, e: k === 48 + b ? 1.5 : .55 });
  // 10:34 up the tower with the run, whirl round the crown for the trill, and off
  { const up = notes(633.7, 636.1), tr = notes(636.4, 639.4), dn = notes(639.5, 641.1); for (let b = 0; b < 5; b++) { run(b, 2, up, 2.6 - b * .09, 3.4, b * .05); tr.forEach((t, i) => land(b, t + b * .02, { c: 'c2', s: b * TAU / 5 + 1.2 + i * .62, e: .35 })); if (b) land(b, dn[Math.min(b, dn.length - 1)] + b * .1, { c: 'c' + b % 2, s: b, e: .6 }); } }
  // 10:41 gold keeps time on the big crown while the others fly past behind it
  for (let k = 61; k < 71; k++) land(0, B(k), { c: 'c2', s: 2.2, e: .45, up: .22 }); juggle(125, 140, b => b !== 0, Math.PI);
  // 10:51 phrases answer each other from tower to tower at dusk
  run(1, 2, notes(651.2, 653.7), 2.5, 1); run(2, 1, notes(655.8, 657.7), 1.1, 1); run(3, 0, notes(658.7, 662.3), 1.4, 1); run(4, 2, notes(658.7, 662.3), 3.6, -1); run(0, 2, notes(654.7, 657.7), 3.2, 1);
  // 11:03 percussion on the water: seven sweeps, each throws a ball up in a fountain
  const SW = [[663.32, 663.90], [665.39, 666.10], [667.65, 668.30], [669.83, 670.72], [672.01, 672.69], [674.22, 675.09], [676.40, 677.08]], fount = [];
  for (let b = 0; b < 5; b++) { const ts = SW.map((x, i) => [x, i]).filter(([, i]) => i % 5 === b), a = i => -.5 + b * TAU / 5; let k = 80; const busy = t => ts.some(([[p, r]]) => t > p - .25 && t < r + 3.5); for (; B(k) < 678; k++) { const t = B(k) + ((b * 2) % 5) * .2217; if (!busy(t) && t < 677.6) land(b, t, { c: 'o', s: a(), w: 1, e: .4 }); } for (const [[p, r], i] of ts) { land(b, p, { c: 'o', s: a(), w: 1, e: .7 }); land(b, r, { c: 'o', s: a(), w: 1, e: 1.7 }); if (r + 3.6 < 677.9) land(b, r + 3.55, { c: 'o', s: a(), w: 1, e: 1.2 }); fount.push([a(), r, b]); } }
  // 11:18 the full theme: the game again, at night, with every lantern lit
  juggle(190, 205); juggle(224, 255);
  for (let b = 0; b < 5; b++) { const bt = i => 687.38 + i * .27712; for (let i = 0; i < 36; i++) land(b, bt(i) + b * .11, { c: 'r2', s: 4.9 - b * .12 - i / 16 * 1.15, e: i % 4 ? .4 : .8 }); }
  // 11:59 back on the water; every second stroke they land together and leap higher, and at the last they do not come down
  const PU = [719.5, 720.36, 721.28, 722.16, 723.07, 724.0, 724.9, 725.79, 726.7, 727.62, 728.5, 729.38, 730.29, 731.17]; for (let b = 0; b < 5; b++) { land(b, B(129.5 + b * .5), { c: 'w', s: b * TAU / 5 - .5, w: 1, e: 1.1 }); PU.forEach((t, i) => land(b, t, { c: 'w', s: b * TAU / 5 - .5 + (i + 1) * .11, w: 1, e: .5 + i * .07, up: 1 + i * .34 })); }
  for (const l of L) l.sort((a, b) => a.t - b.t);
  for (const l of L) for (let i = l.length - 1; i > 0; i--) if (l[i].t - l[i - 1].t < .045) l.splice(i, 1);
  const LT = L.map(l => l.map(e => [e.t]));
  const lead = 731.17, launch = (b, t) => { const e = L[b][L[b].length - 1], a = t - lead; return [e.p[0] * (1 + a * .10) + RINGC[0], 26 * a + 9 * a * a, RINGC[2] + (e.p[2] - RINGC[2]) * (1 + a * .10)]; };
  function at(b, t) {
    if (t >= lead) return launch(b, t);
    const l = L[b], i = clamp(last(LT[b], t), 0, l.length - 2), A = l[i], Z = l[i + 1], T = Z.t - A.t, u = clamp((t - A.t) / T); let p, h = Math.min(G0 * T * T / 8, 46) * (A.up ?? 1);
    if (A.c && A.c === Z.c) { p = CURVE[A.c](lerp(A.s, Z.s, u)); if (A.c[0] === 'r') h = Math.min(h, 2.6); } else p = [0, 1, 2].map(j => lerp(A.p[j], Z.p[j], u));
    if (T > 4.4) h = 46 + (T - 4.4) * 4; return [p[0], p[1] + h * 4 * u * (1 - u), p[2]];
  }
  const HITS = L.flatMap((l, b) => l.filter(e => e.e > 0).map(e => ({ ...e, b, at: e.p }))).sort((a, b) => a.t - b.t), HT = HITS.map(h => [h.t]);

  // ---------------- glass
  const U = { uBall: v(Array.from({ length: 5 }, () => V4())), uSpin: v(Array.from({ length: 5 }, () => new THREE.Matrix3())), uHue: v(HUE.map(h => V3(...h))), uGlow: v(0), uFlash: v(new Array(5).fill(0)), uTopC: v(V3()), uDeepC: v(V3()), tGrab: v(null), uNF: P.NF, tDepth: G.tDepth, tLit: v(null) };
  const BALL_VS = `in float iB; uniform vec4 uBall[5]; out vec3 vW; flat out int vK; void main(){ vK = int(iB+.5); vec4 b = uBall[vK]; vW = b.xyz+position*b.w*1.03; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); if(b.w <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
  const ENV = /* glsl */`uniform vec3 uTopC, uDeepC, uHue[5]; uniform float uGlow, uFlash[5]; vec3 envS(vec3 d){ float h = d.y; vec3 c = h > 0. ? mix(uHorCol, uTopC, pow(h, .55)) : mix(uHorCol, uDeepC, pow(-h, .45)); float m = sat(dot(d, uSunDir)); return c+uSunCol*(pow(m, 500.)*24.+pow(m, 10.)*.22); }`;
  const BALL_FS = /* glsl */`in vec3 vW; flat in int vK; uniform vec4 uBall[5]; uniform mat3 uSpin[5]; uniform sampler2D tGrab; uniform mat4 uVP; ${ENV} float Tg;
    vec3 behind(vec3 P, vec3 d, float D){ vec4 q = uVP*vec4(P+d*D, 1.); if(q.w < .2) return envS(d); vec2 uv = q.xy/q.w*.5+.5, e = smoothstep(vec2(-.06), vec2(.10), uv)*smoothstep(vec2(1.06), vec2(.90), uv); vec4 g = textureLod(tGrab, clamp(uv, .003, .997), .0); vec3 F = uAnaCol.rgb; g.rgb = max((g.rgb-F*(1.-g.a))/Tg+F*(1.-min(1., g.a/Tg)), 0.); return mix(envS(d), g.rgb, e.x*e.y); }
    // coloured ribbons in the glass, twisted round the axis like those of a cat's-eye marble
    vec4 marble(vec3 p){ float k = float(vK), r = length(p.xz), tw = 1.7+.5*sin(k*2.1), n = 3.+mod(k, 3.), a = atan(p.z, p.x)+p.y*tw+.25*sin(p.y*5.+k); float q = abs(sin(a*n*.5))*r*2./n, in_ = smoothstep(.80, .62, length(p*vec3(1., .92, 1.))); float w = smoothstep(.075, .030, q-.018*sin(r*17.+p.y*9.+k))*in_*smoothstep(.02, .10, r); float s = .5+.5*sin(r*21.+p.y*4.+a*n+k*3.); vec3 c = mix(uHue[vK], mix(vec3(1.), uHue[int(mod(k+1., 5.))], .45), smoothstep(.35, .8, s)); float core = exp(-dot(p, p)*16.); return vec4(c, w)+vec4(uHue[vK], 0.)*core*0.; }
    void main(){ vec4 b = uBall[vK]; vec3 d = normalize(vW-uCam), oc = uCam-b.xyz; float B = dot(oc, d), q = B*B-dot(oc, oc)+b.w*b.w; if(q < 0.) discard; vec3 P = uCam+d*(-B-sqrt(q)), n = (P-b.xyz)/b.w; Tg = max(anaT(uCam, P), .06);
      vec3 r = refract(d, n, 1./1.47); float tl = -2.*dot(r, n); mat3 S = transpose(uSpin[vK]); vec3 a = S*n, e = S*r, acc = vec3(0.); float T = 1.; float j = texelFetch(tBlue, ivec2(gl_FragCoord.xy)&63, 0).r;
      vec3 light = (uSkyCol*.55+uHorCol*.45)*.95+uSunCol*.42; float em = uGlow*(1.+2.2*uFlash[vK]);
      for(int i=0;i<18;i++){ vec3 p = a+e*tl*(float(i)+j)/18.; vec4 m = marble(p); float al = m.a*.55; acc += T*al*m.rgb*(light+em*1.25); acc += T*uHue[vK]*exp(-dot(p, p)*7.)*em*.11; T *= 1.-al; }
      vec3 Q = n+r*tl, w1 = refract(r, -Q, 1.44), w2 = refract(r, -Q, 1.47), w3 = refract(r, -Q, 1.50); if(w3 == vec3(0.)) w3 = w2; vec3 O = b.xyz+Q*b.w; vec3 bg = vec3(behind(O, w1, 60.).r, behind(O, w2, 60.).g, behind(O, w3, 60.).b);
      float c = sat(-dot(d, n)), F = .042+.958*pow(1.-c, 5.); vec3 R = reflect(d, n), rf = envS(R); vec3 col = (bg*exp(-(1.-uHue[vK])*tl*.22)*T+acc)*(1.-F)+rf*F*1.25+uHue[vK]*em*(.12+.9*pow(1.-c, 3.))*.6; float sp = pow(sat(dot(R, uSunDir)), 900.); col += uSunCol*sp*16.; oC = vec4(min(col, vec3(40.)), 1.); }`;
  const ballGeo = () => new THREE.IcosahedronGeometry(1, 4), layer = new THREE.Scene(), balls = new THREE.Mesh(instanced(ballGeo(), { iB: [1, [0, 1, 2, 3, 4]] }, 5), material(BALL_VS, BALL_FS, U)); balls.frustumCulled = false; layer.add(balls);
  const mirror = new THREE.Mesh(instanced(ballGeo(), { iB: [1, [0, 1, 2, 3, 4]] }, 5), material(BALL_VS, `in vec3 vW; flat in int vK; uniform vec4 uBall[5]; ${ENV} void main(){ if(vW.y < uClip) discard; vec3 n = normalize(vW-uBall[vK].xyz), d = normalize(vW-uCam); float c = sat(-dot(n, d)); oC = vec4(anaFog(envS(refract(d, n, .75))*.8+uHue[vK]*(uGlow*(1.+2.*uFlash[vK])*(.4+1.1*c)+.18*(uSkyCol+uSunCol)), vW), 1.); }`, U)); mirror.frustumCulled = false; scene.add(mirror);

  // ---------------- light sprites
  const SPR = PUT.replace('< 1e-4)', '< 1e-4 || p.y < -.5)');
  const own = [mirror], sprite = (vs, attrs, count, fs = GLOW_FS) => { const m = new THREE.Mesh(instanced(quadGeo(), attrs, count), material(SPR + vs, fs, U, { ...GLOW_BLEND })); m.frustumCulled = false; glow.add(m); own.push(m); return m.geometry; };
  const { tex: tLit, uLamp } = bayLamps(P), lit = tLit.image.data; own.push(P.bays.mesh);
  // eleven high notes light the finials of the eleven arches
  const pings = notes(595.8, 601.3, .15).slice(0, 11); sprite(`in vec4 iP; in vec3 iC; void main(){ float a = uT-iP.w; if(a < 0. || uT > 640.){ put(vec3(0.), vec3(0.), 0.); return; } float f = exp(-a*1.5); put(iP.xyz, iC*(.5+5.*f)*.32, 2.0+2.6*f); }`, { iP: [4, P.arches.flatMap((a, i) => [0, 19.6 * a.s, a.z, pings[Math.min(i, pings.length - 1)]])], iC: [3, P.arches.flatMap((a, i) => HUE[i % 5].map(c => .3 + c))] }, P.arches.length);
  // every landing: a star of light and a ring that runs outward
  const RINGFS = `in vec2 vQ; in vec4 vC; in float vZ; uniform sampler2D tDepth; uniform vec2 uNF; void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, d = uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)), r = length(vQ); if(r > 1.) discard; vec2 e = vQ*rot(.4); float g = exp(-r*r*22.)*1.3+(exp(-abs(e.x)*60.)*exp(-abs(e.y)*4.)+exp(-abs(e.y)*60.)*exp(-abs(e.x)*4.))*.9+.05*pow(1.-r, 2.); oC = vec4(vC.rgb*g*(1.-r)*smoothstep(-vC.a*.6, vC.a*.4, d-vZ), 1.); }`;
  sprite(`in vec4 iP; in vec4 iC; void main(){ float a = uT-iP.w; if(a < 0. || a > 1.4){ put(vec3(0.), vec3(0.), 0.); return; } put(iP.xyz+vec3(0., .3, 0.), (iC.rgb*.8+.2)*iC.a*exp(-a*6.)*2.4, 2.2+2.6*iC.a); }`, { iP: [4, HITS.flatMap(h => [...h.at, h.t])], iC: [4, HITS.flatMap(h => [...HUE[h.b], h.e])] }, HITS.length, RINGFS);
  // halo and trail of each ball
  const NT = 44, trail = ribbon(NT * 5, P.NF), tr = sprite('in vec4 iD, iE; void main(){ put(iD.xyz, iE.rgb, iD.w); }', { iD: [4, new Float32Array(20)], iE: [4, new Float32Array(20)] }, 5); glow.add(trail.mesh); own.push(trail.mesh); const tD = tr.getAttribute('iD'), tE = tr.getAttribute('iE'); tD.setUsage(THREE.DynamicDrawUsage); tE.setUsage(THREE.DynamicDrawUsage);
  // water thrown up by landings and by the seven fountains
  { const p = [], q = [], add = (x, z, t, vx, vy, vz, s, b) => { p.push(x, z, t, s); q.push(vx, vy, vz, b); };
    for (const h of HITS) if (h.w) { const n = Math.round(22 + 46 * h.e); for (let i = 0; i < n; i++) { const a = rnd() * TAU, w = (1.6 + 2.6 * rnd()) * (.6 + .5 * h.e); add(h.at[0] + Math.cos(a) * .9, h.at[2] + Math.sin(a) * .9, h.t + .05 * rnd(), Math.cos(a) * w, (4 + 6 * rnd()) * (.6 + .55 * h.e), Math.sin(a) * w, .5 + rnd(), h.b); } }
    for (const [a, t, b] of fount) { const c = pool(OPEN, a); for (let i = 0; i < 420; i++) { const u = rnd(), g = rnd() * TAU, w = rnd() ** 2 * 2.4; add(c[0] + Math.cos(g) * .5, c[2] + Math.sin(g) * .5, t + u * .55, Math.cos(g) * w, (15 + 14 * rnd()) * (1 - u * .35), Math.sin(g) * w, .7 + rnd(), b); } }
    sprite(`in vec4 iP, iQ; uniform vec3 uHue[5]; uniform float uGlow; void main(){ float a = uT-iP.z; if(a < 0. || a > 4.){ put(vec3(0.), vec3(0.), 0.); return; } vec3 c = vec3(iP.x+iQ.x*a, iQ.y*a-8.*a*a, iP.y+iQ.z*a); if(c.y < 0.) c.y = -9.; put(c, (uSkyCol*.5+uSunCol*.35)*.7+uHue[int(iQ.w+.5)]*uGlow*exp(-a*1.2)*1.6, .085*iP.w); }`, { iP: [4, p], iQ: [4, q] }, p.length / 4); }
  sea.guests.push(...own);

  // ---------------- camera
  const orbit = (c, r, a, y) => [c[0] + r * Math.cos(a), y, c[2] + r * Math.sin(a)];
  // s of a ball on a ramp, smoothed, for the shots that ride along
  const sOf = (b, t) => { let s = 0; for (let j = -6; j <= 6; j++) { const u = t + j * .09, l = L[b], i = clamp(last(LT[b], u), 0, l.length - 2), A = l[i], Z = l[i + 1]; const a = A.c === 'r2' ? A.s : Z.s, z = Z.c === 'r2' ? Z.s : A.s; s += lerp(a, z, clamp((u - A.t) / (Z.t - A.t))); } return s / 13; };
  const ride = (b, t, back, h, off, ahead, fov) => { const s = sOf(b, t), c = ramp(2, s + back, off), l = ramp(2, s + ahead); return [c[0], c[1] + h, c[2], l[0], l[1] + 1.2, l[2], fov, 0]; };
  const TURN = 583.88, shots = [
    { t: 0, f: t => path(t, [[573.43, [14, 119, 44], [-15, 126, 4], 52], [577, [10, 122, 43], [-17, 125, -3], 52], [581.4, [6, 119, 41], [-17, 122, -4], 50]]) },
    { t: 581.4, f: t => ride(0, t, t < TURN ? .115 : -.115, 2.0, .10, .04, 66) },       // first from above, then from below: a cut on the first note of the climb
    { t: 589.0, f: t => { const u = 191.6 - 11.2 * (t - 590.06 - 4 * LAG) / 1.1085, z = u > 92 ? u : 84 + 8 * Math.exp((u - 92) / 8), k = smooth(600, 605, t); return [.9 * Math.sin(t * .45), lerp(3.6, 6.6, k), z, .5 * Math.sin(t * .45 + .8), lerp(6.4, 7.6, k), z - 32, lerp(58, 46, k), 0]; } },
    { t: 606.2, f: t => path(t, [[606.2, [11, 49, 27], [-1, 53.5, 0], 56], [608.7, [3, 51, 29], [0, 54, 0], 54], [612, [-6, 48, 31], [-2, 52, 0], 54]]) },
    { t: 612.0, f: t => path(t, [[612, [-31, 24, 14], [-24.5, 29, -9], 56], [616.5, [-19, 36, 17], [-25, 37, -9], 54]]) },
    { t: 616.5, f: t => path(t, [[616.5, [-16, 34, 48], [-18, 45, -2], 54], [619.3, [-10, 40, 52], [-15, 50, -2], 54]]) },
    { t: 619.3, f: t => path(t, [[619.3, [25, 60, 24], [0, 63, 0], 60], [621.9, [14, 79, 31], [0, 77, 0], 60], [625.2, [-6, 33, 38], [0, 34, 0], 60], [626.7, [-10, 22, 42], [0, 24, 0], 60]]) },
    { t: 626.7, f: t => path(t, [[626.7, [-46, 1.7, 151], [-26, 14, 92], 54], [633.7, [-39, 2.4, 148], [-24, 19, 92], 54]]) },
    { t: 633.7, f: t => path(t, [[633.7, [26, 44, 34], [0, 50, 0], 56], [636.3, [22, 104, 24], [0, 106, 0], 56], [639.4, [10, 126, 17], [-2, 116, -1], 58], [641.4, [12, 124, 19], [-10, 112, -4], 56]]) },
    { t: 641.4, f: t => path(t, [[641.4, [1.2, 118.4, 9.4], [-4.0, 117.7, 1.4], 44], [646, [.2, 118.0, 9.2], [-4.3, 117.6, 1.0], 42], [651.1, [-1.0, 117.8, 9.0], [-4.6, 117.6, .6], 42]]) },
    { t: 651.1, f: t => { const u = (t - 651.1) / 12, a = lerp(.35, 1.55, u); return [...orbit([-18, 0, 0], lerp(66, 74, u), a, lerp(34, 58, u)), -17, lerp(48, 52, u), -2, 52, 0]; } },
    { t: 663.1, f: t => path(t, [[663.1, [-57, 2.0, 141], [-28, 9, 104], 54], [670, [-47, 2.6, 152], [-27, 14, 96], 54], [678.4, [-26, 4, 156], [-24, 19, 90], 54]]) },
    { t: 678.4, f: t => { const u = (t - 678.4) / 8.9, a = lerp(1.15, 1.75, u); return [...orbit([-20, 0, 0], lerp(82, 70, u), a, lerp(74, 98, u)), -20, lerp(88, 104, u), -3, 54, 0]; } },
    { t: 687.3, f: t => ride(0, t, .125, 2.1, .08, -.05, 74) },
    { t: 697.2, f: t => path(t, [[697.2, [-14, 7, 38], [-17, 90, -4], 66], [701, [-19, 8, 34], [-19, 98, -3], 68], [705.8, [-26, 12, 30], [-20, 104, -3], 70]]) },
    { t: 705.8, f: t => { const u = (t - 705.8) / 7.9; return [lerp(-12, -22, u), lerp(172, 158, u), lerp(14, 4, u), -19, 60, -4, lerp(48, 54, u), lerp(0, .9, u)]; } },
    { t: 713.7, f: t => path(t, [[713.7, [30, 5, 174], [-3, 26, 100], 52], [719.5, [19, 3.2, 184], [-1, 14, 112], 50], [725.4, [1.2, 2.8, 189], [0, 14, 112], 50], [731.3, [0, 2.6, 166.5], [0, 19, 112], 60]]) },
    { t: 731.17, f: t => { const a = t - lead; return [-27 + a, 2.0, 151 - a, 0, 5 + .95 * (26 * a + 9 * a * a), 122, lerp(58, 50, a / 1.6), 0]; } },
  ];

  const dirV = V3(), eul = new THREE.Euler(), m4 = new THREE.Matrix4(); let litAt = -2;
  return {
    scene, glow, name: 'balls', glass: () => [layer],
    beforeReflect() { P.water.visible = false; mirror.visible = true; }, afterReflect() { P.water.visible = true; mirror.visible = false; },
    update(t, eng) {
      if (P.sky.parent !== scene) scene.add(P.sky);
      for (const g of sea.guests) g.visible = own.includes(g); for (const g of P.own) g.visible = false; mirror.visible = false;
      const K = eng.look; let c = 0; while (c < shots.length - 1 && t >= shots[c + 1].t) c++; const s = shots[c].f(t), w = windAt(t), low = s[1] < 60 && s[4] < 100;
      const dr = .0018; eng.setCam([s[0], Math.max(.7, s[1] + (low && s[1] < 12 ? .05 * Math.sin(t * .7) : 0)), s[2]], [s[3], s[4], s[5]], s[6], (s[7] ?? 0) + dr * 3 * Math.sin(t * .41), .3, 5000); eng.cam.rotateX(dr * Math.sin(t * .53 + 1)); eng.cam.rotateY(dr * Math.sin(t * .37)); eng.cam.updateMatrixWorld();

      // ---- a day in two and a half minutes
      const day = key(t, [[573, .82], [604, .82], [612, .66], [620, .58], [634, .56], [641, .52], [651, .34], [663, .13], [678, .060], [719, .045], [733, .030]]), du = key(t, [[573, .04], [604, .08], [612, .34], [626, .60], [641, .85], [663, .95], [733, 1]]), warm = key(t, [[600, .15], [612, .75], [622, 1], [641, 1], [663, .7], [678, 0]]), sun = key(t, [[573, 1.0], [606, .98], [626, .70], [641, .50], [651, .22], [663, .06], [678, .05], [733, .05]]);
      const { top, mid, nf } = daylight(day, du, warm, sun); if (t > 663) { const m = smooth(663, 680, t); G.uSunCol.value.lerp(V3(.055, .085, .16), m); }
      const night = smooth(640, 672, t); U.uGlow.value = key(t, [[573, .22], [606, .25], [626, .5], [641, .7], [663, 1.5], [733, 1.9]]);
      U.uTopC.value.set(...nf(top)); U.uDeepC.value.set(.10 * day + .006, .20 * day + .012, .30 * day + .03).lerp(G.uHorCol.value, .55);
      P.sky.userData.update(t, { top: nf(top), mid: nf(mid), light: day, bank: [1, 1], eclipse: null, corona: 0, glare: () => 0, burst: [0, 0, 0, night], cloud: [key(t, [[573, .75], [663, .6], [700, .35]]), .45, 1, .43], drift: [w.sum * .010 + t * .0012, w.sum * .004 + t * .0006] });

      // ---- balls
      const rb = [1.7, 1.05, 1.5, 1.2, 1.2, 1.2, 1.2, 2.1, 1.3, 1.15, 1.35, 1.7, 1.8, 1.0, 1.8, 2.0, 1.8, 1.9][c];      // larger in the open, small enough for the walkways
      const flash = U.uFlash.value, A = P.balls; let vis = 0; for (let b = 0; b < 5; b++) {
        const p = at(b, t), i = last(LT[b], t); p[1] += rb; const e = i >= 0 ? L[b][i] : null, f = e && t < lead ? e.e * Math.exp(-(t - e.t) * 5) : t >= lead ? 1 : 0, first = L[b][0].t, seen = t >= first; flash[b] = f; U.uBall.value[b].set(p[0], p[1], p[2], seen ? rb : 0); vis += seen ? 1 : 0;
        eul.set(t * 1.9 + b, b * 1.3 + t * .35, t * .8 + b * .7); U.uSpin.value[b].setFromMatrix4(m4.makeRotationFromEuler(eul));
        const g = U.uGlow.value * (1 + 1.6 * f) * (seen ? 1 : 0); A.uBP.value[b].set(p[0], p[1], p[2], .055); const gi = g * (c === 1 ? .8 : c === 13 ? .22 : 2.1); A.uBC.value[b].set(HUE[b][0] * gi, HUE[b][1] * gi, HUE[b][2] * gi);
        const lum = seen ? .18 + U.uGlow.value * .62 : 0, k0 = .55 * (1 + 1.4 * f) * lum; tD.array.set([...p, 3.1 * rb], b * 4); tE.array.set([HUE[b][0] * k0, HUE[b][1] * k0, HUE[b][2] * k0, 0], b * 4);
        for (let j = 0; j < NT; j++) { const a = j * .034, q = j ? at(b, Math.max(first, t - a)) : p, k = j < NT - 1 ? .42 * Math.exp(-a * 2.6) * lum : 0; if (j) q[1] += rb; trail.buf.array.set([...q, .42 * (1 - j / NT * .75) * rb, HUE[b][0] * k, HUE[b][1] * k, HUE[b][2] * k, 0], (b * NT + j) * 8); }
      } tD.needsUpdate = tE.needsUpdate = trail.buf.needsUpdate = true;
      // a bay remembers the last ball that touched it; at night all bays are lit, from below upward
      const iH = last(HT, t); if (iH !== litAt || lit[0] === 700) { litAt = iH;      // 700: the planets have written their own colours into it
        for (let i = 0; i < 768; i++) lit.set([1e9, 1, .6, .3], i * 4); for (let i = 0; i <= iH; i++) { const h = HITS[i]; if (h.c?.[0] !== 'r') continue; const k = +h.c[1], T = TW[k], u = Math.floor(h.s * T.nb) / T.nb / T.N; for (let j = Math.floor(u * 255); j <= Math.ceil((u + 1 / T.nb / T.N) * 255); j++) if (j >= 0 && j < 256) lit.set([h.t, ...HUE[h.b]], (k * 256 + j) * 4); } }
      if (t > 676) for (let k = 0; k < 3; k++) for (let i = 0; i < 256; i++) { const o = (k * 256 + i) * 4; if (lit[o] > 1e8) { const n = 678.8 + i / 255 * 2.4 + k * .2; lit.set([n, ...nightBay(k, i)], o); if (n > t) lit[o] = 1e9 + n; else lit[o] = n; } } tLit.needsUpdate = true;
      P.uLit.value = tLit; const lk = key(t, [[573, .30], [606, .34], [626, .5], [663, .62], [680, .50], [733, .46]]) * (c === 1 ? .32 : c === 13 ? .13 : 1); G.uLampCol.value.set(2.4 * lk, 2.4 * lk, 2.4 * lk); uLamp.value = lk * 2.6;
      // full theme: harp notes run through the lit towers as pulses, pitch is height
      const hi = last(M.harp, t); for (let i = 0; i < 8; i++) { const h = M.harp[hi - i]; if (h && t > 678) P.pulses[i].set(h[0], clamp((h[1] - 44) / 42), h[2] * .8, 0); else P.pulses[i].set(-99, 0, 0, 0); }

      // ---- fog, water
      const wet = [589, 606.2, 626.7, 633.7, 663.1, 678.4, 713.7, 740], onWater = wet.some((x, i) => i % 2 === 0 && t >= x && t < wet[i + 1]);
      const [fd, ft, fk] = c === 0 || c === 8 || c === 9 ? [.050, 58, 46] : c === 1 ? [.045, 26, 18] : c === 2 ? [.012, 6, 6] : c > 2 && c < 7 ? [.050, 24, 22] : onWater ? [.026, 9, 9] : c === 12 || c === 15 ? [.045, 48, 44] : c === 14 ? [.020, 9, 8] : [.045, 20, 18];
      const wind = [w.sum * .006 + t * .0052, -t * .0011, t * .0026 + w.sum * .002];
      K.fog = onWater ? { layer: [fd, ft, fk, 1.15], noise: [.0085, .30, 9000, 0], haze: [.0002, 70, .62, key(t, [[641, 2], [663, .6]])], light: [key(t, [[606, .40], [634, .80], [663, .75]]), key(t, [[606, .54], [626, .50], [663, .60]]), 1, 3], wind }
        : { layer: [fd, ft, fk, 2.6], noise: [.0055, .30, 9000, 0], haze: [.0009, 70, .62, 8], light: [key(t, [[606, .80], [634, 1], [663, .85]]), key(t, [[606, .42], [641, .40], [663, .60]]), 1, 2], tint: [.62, .92, 1.5], wind };      // from above: deep, broken cloud, with the blue of the sky in the hollows
      K.fogSteps = 40;
      G.uAna.value.set(fd * .32 + .0012, ft * .55, Math.max(4, fk * .45), 0); const hz = G.uHorCol.value; G.uAnaCol.value.set(hz.x * .9, hz.y * .9, hz.z * .92, .22); eng.shadow(scene, 'seaB', V3(-10, 34, 52), 168);
      let n = 0; for (let i = iH; i >= 0 && n < 28; i--) { const h = HITS[i]; if (t - h.t > 9) break; if (h.w) P.rings[n++].set(h.at[0], h.at[2], h.t, .5 + h.e * .7); } for (; n < 28; n++) P.rings[n].set(0, 0, -99, 0); P.foams.forEach(f => f.set(0, 0, -99, 0));
      P.uWin.value = key(t, [[626, .2], [663, .85]]); P.waterMat.uniforms.tRefl.value = eng.t.refl.texture; P.waterMat.uniforms.uSea.value.set(.055, .30, key(t, [[573, 3], [641, 1.2], [670, .5]]), .3); P.waterMat.uniforms.uDeep.value.set(.02 * day + .003, .075 * day + .007, .15 * day + .018);
      K.reflect = low && s[1] < 30 ? 0 : null; P.water.visible = true; P.boat.position.set(-58, .05 * Math.sin(t), 96 - (t - 626) * .5); P.boat.rotation.set(.018 * Math.sin(t * .9), .9, .03 * Math.sin(t * .62)); P.boat.scale.setScalar(1.25); P.boat.visible = c === 7; P.trim(t); P.birds.visible = t < 662;

      // ---- lens
      K.exposure = key(t, [[573, .74], [606, .76], [626, .80], [641, .84], [663, 1.35], [680, 1.45], [733, 1.5]]); K.sat = 1.1; K.contrast = key(t, [[606, .50], [641, .44], [663, .26]]); K.bloom = key(t, [[573, .16], [641, .20], [670, .30], [733, .32]]); K.vig = .36;
      const burst = Math.exp(-(t - 573.43) * 1.9); K.flash = [burst * 1.4, burst * 1.35, burst * 1.3];
      const cd = V3(s[0], s[1], s[2]); if (c === 1 || c === 13) K.dof = [cd.distanceTo(dirV.copy(U.uBall.value[c === 1 ? 0 : 2])), .8, 12]; else if (c === 9) K.dof = [cd.distanceTo(dirV.copy(U.uBall.value[0])), .9, 15];
      U.tGrab.value = eng.t.grab.texture;
      return shots[c].t + (c === 1 && t >= TURN);
    },
  };
}
