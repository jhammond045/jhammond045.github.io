// World 2 (1:54-4:26): the Hall of the Stairs. A shaft 52 m wide and 140 m high, seen from inside.
// Two spiral stairs hang folded against the wall; every drum figure slams a few more treads into place.
// Two processions, gold and blue, climb them one hop per harp note and meet on the bridge at the top.
import { THREE, G, material, depthOnly, loadBin, loadTex } from '../engine.js';
import { STUCCO } from '../glsl.js';
import { M, env, last, span, key, path, lin, clamp, lerp, smooth, rng } from '../music.js';
import { getSky } from '../sky.js';
import { instanced, quadGeo, GLOW_FS, GLOW_BLEND, WATER_FS, makeBirds } from './sea.js';

const v = x => ({ value: x }), V4 = (...a) => new THREE.Vector4(...a);
const R = 26, H = 14, NB = 24, RINGS = 10, Y0 = 1, TOP = Y0 + H * RINGS, DA = .02553, RISE = .35, N = 400, TAU = Math.PI * 2;
const ang = (s, i) => s * Math.PI + i * DA, hgt = i => Y0 + RISE * (i + 1), cyl = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];

// ---------------- score: which sound does what ----------------
export function hallScore() {
  const H_ = M.hits, near = (t, w = .14) => { let b = t, d = w; for (const h of H_) if (Math.abs(h[0] - t) < d) { d = Math.abs(h[0] - t); b = h[0]; } return b; };
  const triples = [], pairs = []; for (let n = 0; n < 14; n++) { const b = 122.36 + 4.478 * n; triples.push(near(b), near(b + .52), near(b + 1.08)); pairs.push([near(b + 2.2), near(b + 2.77)]); }
  const strong = (a, b, th, gap) => { const o = []; for (const h of H_) if (h[0] >= a && h[0] < b && h[1] >= th && (!o.length || h[0] - o[o.length - 1] > gap)) o.push(h[0]); return o; };
  const bass = strong(183, 194.5, .55, .5), kicks = strong(195, 231, .72, .5), rolls = [232.065, 236.413, 240.749, 245.079], bridge = strong(232, 249, .6, .5), theme = strong(249.2, 263, .7, .6);
  // leader's climb: a target speed, sampled at each harp note, so every note is one move
  const F = t => 2 + (Math.min(t, 252) - 133) * 3.277, U = t => clamp((t - 252) / 11.4);      // step index, then share of the bridge crossed
  const notes = []; for (const h of span(M.harp, 132.9, 264.6)) if (!notes.length || h[0] - notes[notes.length - 1] > .13) notes.push(h[0]);
  const at = (f, t) => { const i = last(notes.map(x => [x]), t); return i; };
  const idx = notes.map(x => [x]);
  const climb = (f, t) => { const i = last(idx, t); if (i < 0) return f(notes[0] - .4); const a = i ? f(notes[i - 1]) : f(notes[0] - .4), b = f(notes[i]), next = notes[i + 1] ?? notes[i] + 1; return lerp(a, b, smooth(0, clamp((next - notes[i]) * .95, .16, .85), t - notes[i])); };
  // treads: each hit lays enough of them to stay ten ahead of the leaders
  const hits = [...triples, ...bass, ...kicks, ...bridge].sort((a, b) => a - b), land = new Float32Array(N); let b0 = 0;
  hits.forEach((t, k) => { const to = k === hits.length - 1 ? N : Math.min(N, Math.round(Math.max(F(Math.max(133, hits[k + 1])) + 11, (k + 1) * 2.6))); for (let i = b0; i < to; i++) land[i] = t + (i - b0) * .055 - (to - b0 - 1) * .0275; b0 = Math.max(b0, to); });
  const pass = new Float32Array(N + 4); { let j = 0; for (let t = 132; t < 253; t += .02) { const p = climb(F, t); while (j < N + 4 && p >= j) pass[j++] = t; } while (j < N + 4) pass[j++] = 252; }
  return { triples, pairs, bass, kicks, rolls, theme, hits, land, pass, lead: t => climb(F, t), cross: t => climb(U, t) };
}

export const ROT = /* glsl */`vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x*c-p.z*s, p.y, p.x*s+p.z*c); }`;
const FRAG_LIGHT = /* glsl */`
uniform mat4 uShadowM; uniform sampler2DShadow tShadow; uniform vec4 uBounce; uniform vec4 uPL[4]; uniform vec3 uPC[4]; uniform vec2 uFront; uniform vec3 uGold, uBlue; uniform vec2 uDeep;
float sunSh(vec3 p, vec3 n){ vec3 s = (uShadowM*vec4(p+n*.12+uSunDir*.05, 1.)).xyz; if(any(lessThan(s.xy, vec2(0.)))||any(greaterThan(s.xy, vec2(1.)))) return 1.; float b = texelFetch(tBlue, ivec2(gl_FragCoord.xy)&63, 0).r*6.283, h = 0.; for(int i=0;i<5;i++){ float a = b+float(i)*2.399; h += texture(tShadow, vec3(s.xy+vec2(cos(a), sin(a))*sqrt((float(i)+.5)/5.)*1.5/2048., s.z-.0007)); } return h/5.; }
float open_(float y){ return mix(uDeep.x, 1., exp(-max(${TOP}.-y, 0.)/uDeep.y)); }
vec3 lightAt(vec3 p, vec3 n, vec3 ng, vec2 ao){
  vec3 E = uSkyCol*open_(p.y)*ao.x+uGndCol*mix(.55, 1., open_(p.y))*ao.y;
  vec3 L = uBounce.xyz-p; float d2 = dot(L, L); E += uSunCol*uBounce.w*sat(dot(n, L/sqrt(d2))*.75+.25)*900./(d2+900.)*(ao.x+ao.y)*.5;
  float nl = dot(n, uSunDir); if(nl > 0. && uSunCol.r > .002) E += uSunCol*nl*smoothstep(0., .18, dot(ng, uSunDir))*sunSh(p, ng);
  for(int i=0;i<4;i++){ vec3 l = uPL[i].xyz-p; float e2 = dot(l, l); E += uPC[i]*uPL[i].w*sat(dot(n, l/sqrt(e2))*.8+.2)/(1.+e2*.22)*(.3+.7*ao.x); }
  return E;
}
// lamps along the two spirals wash the wall behind them, as far up as the processions have come
vec3 wash(vec3 p){ float a = atan(p.z, p.x); vec3 s = vec3(0.); const float T = 6.2831853/${DA}; for(int k=0;k<2;k++){ float i0 = mod(a-float(k)*PI, 6.2831853)/${DA}; float ib = (p.y-${Y0}.)/${RISE}; float m = floor((ib-i0)/T+.5); float i = i0+max(m, 0.)*T; float dy = p.y-(${Y0}.+${RISE}*i+1.4); float f = k == 0 ? uFront.x : uFront.y; float r = length(p.xz)-20.5; s += (k == 0 ? uGold : uBlue)*exp(-dy*dy/(9.+r*r*.6))*smoothstep(f+1., f-6., i)*1.6/(1.+r*r*.035); } return s; }
`;
export const HALL_FS = /* glsl */`
in vec3 vW, vN, vLamp; in vec2 vU, vP; flat in float vR; uniform sampler2D tLM; uniform float uLM;      // vR: how far this part has turned
${ROT}${STUCCO}${FRAG_LIGHT}
#ifdef INLAY
uniform float uMeet; const vec2 AX = vec2(${Math.cos(DA * N)}, ${Math.sin(DA * N)}); const float TAU = 6.2831853;
vec3 tess(vec2 p, float s){ float r = length(p)/s, k = floor(r), n = max(floor(TAU*(k+.5)), 3.), a = atan(p.y, p.x)/TAU*n+.37*k; vec2 id = vec2(k, mod(floor(a), n)), f = abs(fract(vec2(r, a))-.5); float w = min(fwidth(r), .3); return vec3(hash12(id+7.3), hash12(id*1.7+31.), smoothstep(.45-w, .45+w, max(f.x, f.y))); }      // tiles in rows around p: two random numbers and the joint
#endif
void main(){
  if(vW.y < uClip) discard;
  vec3 lm = vec3(.85, .7, 0.);
#ifndef NOLM
  lm = texture(tLM, vU).rgb; lm *= lm*uLM;
#endif
  vec3 n = normalize(vN), nn; float cav, st; stucco(ry(vW, -vR), ry(n, -vR), vW, nn, cav, st); nn = ry(nn, vR); int id = int(vP.y+.5);
  vec3 alb = mix(vec3(.80,.785,.76), vec3(.88,.875,.865), st)*mix(.84, 1.08, cav); alb = mix(alb, vec3(.76,.62,.52), smoothstep(.70, .92, st)*.5);
  if(id == 1) alb = mix(vec3(.55,.25,.16), vec3(.70,.40,.28), st)*mix(.75, 1.15, cav);
  if(id == 2) alb = vec3(.035,.04,.06);
  if(id == 4) alb = vec3(.62,.42,.16);
  vec3 em = vec3(0.);
#ifdef INLAY      // the round platform: two linked rings in gold and blue glass tiles (vLamp: where each piece will lie). Every step of the leaders fills them further with light
  vec2 q = vec2(dot(vLamp.xz, AX), dot(vLamp.xz, vec2(-AX.y, AX.x))); float r = length(q), aw = fwidth(r)*1.2;
  nn = normalize(mix(n, nn, .3));
  if(r < 3.47 && n.y > .5){
    vec2 cg = q-vec2(.86, 0.), cb = q+vec2(.86, 0.); float dg = abs(length(cg)-1.36)-.20, db = abs(length(cb)-1.36)-.20, mg = smoothstep(aw, -aw, dg), mb = smoothstep(aw, -aw, db); if(q.y > 0.) mb *= smoothstep(.03, .06, dg); else mg *= smoothstep(.03, .06, db);
    vec3 t0 = tess(q, .125), t1 = tess(mg > .5 ? cg : cb, .10); float m = max(mg, mb); vec3 tl = m > .5 ? t1 : t0; float dia = abs(fract(atan(q.y, q.x)*40./TAU)-.5)*2., e = abs(r-3.02)/.21, bd = smoothstep(1.+aw*5., 1.-aw*5., e);
    alb = mix(vec3(.80,.79,.76), vec3(.62,.72,.84), step(.72, tl.x))*(.80+.28*tl.y); alb = mix(alb, mix(vec3(.05,.12,.44), vec3(.78,.50,.15), smoothstep(.12, -.12, e+dia-.95))*(.7+.5*tl.y), bd);
    alb = mix(alb, vec3(.80,.52,.17)*(.65+.55*tl.y), mg); alb = mix(alb, vec3(.05,.17,.60)*(.6+.7*tl.y), mb); alb *= 1.-.55*tl.z;
    float lg = smoothstep(.12, -.12, abs(atan(cg.y, cg.x))/PI-uMeet*1.14), lb = smoothstep(.12, -.12, abs(atan(cb.y, -cb.x))/PI-uMeet*1.14); em = (uGold*mg*lg+uBlue*mb*lb)*(.35+.5*tl.y)*(1.-.7*tl.z)+(uGold*exp(-max(dg, 0.)*5.)*lg*(1.-mg)+uBlue*exp(-max(db, 0.)*5.)*lb*(1.-mb))*.10;
  }
#endif
  float wet = smoothstep(1.3, 0., vW.y+cav*.5); alb *= 1.-.45*wet;
  float cs = clamp((nn.y*.4+.8)/(n.y*.4+.8), .6, 1.4);
  vec3 col = alb*(lightAt(vW, nn, n, lm.rg*cs)+vLamp*lm.b)+em;
#ifdef WASH
  col += alb*wash(vW)*(.35+.65*lm.g);
#endif
  if(id == 3) col = vLamp*mix(.8, 2.2, pow(sat(dot(n, normalize(uCam-vW))), 1.5))+alb*.05;
  if(id == 2) col += vLamp*.05;
  oC = vec4(anaFog(col, vW), 1.);
}`;
const RINGU = /* glsl */`uniform float uRing[12]; uniform vec4 uOn[12];
vec3 lampOf(vec4 iB){ int k = int(iB.y+.5); float b = uT-(uOn[k].x+fract(iB.x/6.2832)*.55), f = uT-uOn[k].y; float on = b > 0. ? 1.+3.*exp(-b*2.2) : 0.; if(f > 0. && b > 0.) on += 1.8*exp(-f*1.4); return uLampCol*on*(.92+.08*sin(uT*2.3+iB.w*40.)); }`;
const OUT = `out vec3 vW, vN, vLamp; out vec2 vU, vP; flat out float vR; in vec2 aP;`;
const BAY_VS = `${OUT} in vec4 iB; ${ROT}${RINGU} void main(){ vR = uRing[int(iB.y+.5)]; float a = iB.x+vR; vW = ry(position, a); vW.y += iB.z; vN = ry(normal, a); vU = uv; vP = aP; vLamp = lampOf(iB); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
// a tread hangs from its outer edge until its note, then swings up and knocks home
const FLIP = /* glsl */`float swing(float a){ if(a < -.5) return 1.5708; if(a < 0.){ float k = (a+.5)/.5; return 1.5708*(1.-k*k*k); } return .06*exp(-a*7.)*abs(sin(a*19.)); }
vec3 flip(vec3 p, float f, bool dir){ vec2 o = dir ? vec2(0.) : vec2(24.2, -.30); vec2 d = p.xy-o; float c = cos(f), s = sin(f); return vec3(o+vec2(d.x*c-d.y*s, d.x*s+d.y*c), p.z); }`;
const STEP_VS = `${OUT} in vec4 iS; uniform vec2 uFront; uniform vec3 uGold, uBlue; uniform vec3 uOff; ${ROT}${FLIP} void main(){ vR = 0.; float s = step(1000., iS.w), i = iS.w-1000.*s; float f = swing(uT-iS.z); vW = ry(flip(position+uOff, f, false), iS.x); vW.y += iS.y; vN = ry(flip(normal, f, true), iS.x); vU = uv; vP = aP; float fr = s < .5 ? uFront.x : uFront.y; vLamp = (s < .5 ? uGold : uBlue)*smoothstep(fr+.5, fr-1.5, i)*(1.+2.*exp(-max(fr-i, 0.)*.25)); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const BAND_VS = `${OUT} in vec4 iS; uniform vec2 uFront; uniform vec3 uGold, uBlue; ${ROT} void main(){ vR = 0.; float s = step(1000., iS.w), i = iS.w-1000.*s; vW = ry(position, iS.x); vW.y += iS.y; vN = ry(normal, iS.x); vU = uv; vP = aP; float fr = s < .5 ? uFront.x : uFront.y; vLamp = (s < .5 ? uGold : uBlue)*smoothstep(fr+4., fr-4., i); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const FLIGHT_VS = `${OUT} in vec4 iF; uniform vec4 uFl[8]; ${ROT} void main(){ vec4 u = uFl[int(iF.z+.5)]; vR = u.x; float a = iF.x+vR; vW = ry(position, a); vW.y += iF.y+u.z; vN = ry(normal, a); vU = uv; vP = aP; vLamp = uLampCol*u.y; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const SLAB_VS = `${OUT} in vec4 iS; ${ROT} void main(){ vR = 0.; float a = uT-iS.z; float k = a < -1.5 ? 0. : a < 0. ? 1.-pow(-a/1.5, 2.6) : 1.; float d = a < 0. ? 1.-k : .012*exp(-a*7.)*abs(sin(a*19.)); vec3 p = ry(position, (1.-k)*2.4)+vec3(iS.x, 0., 0.); vW = ry(p, iS.y); vW.y += ${TOP}.+iS.w-26.*d; vN = ry(ry(normal, (1.-k)*2.4), iS.y); vU = uv; vP = aP; vLamp = ry(position+vec3(iS.x, 0., 0.), iS.y); gl_Position = a < -1.5 ? vec4(2.,2.,2.,1.) : projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const LANT_VS = `${OUT} in vec4 iB; uniform vec3 uDown; ${ROT}${RINGU} void main(){ vR = 0.; float a = iB.x+uRing[int(iB.y+.5)]; vec3 D = normalize(uDown+.03*vec3(sin(uT*1.1+iB.w*30.), 0., cos(uT*.9+iB.w*50.))); vec3 X = normalize(cross(D, vec3(.31, .2, .93))), Z = cross(D, X); vec3 h = ry(vec3(26.47, 8.75, 0.), a); h.y += iB.z; vW = h-D*position.y+X*position.x+Z*position.z; vN = -D*normal.y+X*normal.x+Z*normal.z; vU = uv; vP = aP; vLamp = lampOf(iB); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const WALK_VS = `out vec3 vW, vN, vL; out vec2 vP; out vec2 vK; in vec2 aP; in vec4 iW; in vec4 iV; ${ROT} void main(){ vec3 p = position; float sw = sin(uT*2.6+iV.y*40.)*.5+.5; p.x += .035*p.y*sin(iV.z*6.283)*.6; p.z += .02*(1.85-p.y)*(sw-.5); vL = p; vW = ry(p*iV.w, iW.w)+iW.xyz; vN = ry(normal, iW.w); vP = aP; vK = iV.xy; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const WALK_FS = /* glsl */`in vec3 vW, vN, vL; in vec2 vP; in vec2 vK; ${FRAG_LIGHT}
void main(){ if(vW.y < uClip) discard; vec3 n = normalize(vN); int id = int(vP.y+.5); vec3 lc = vK.x < .5 ? uGold : uBlue;
  vec3 alb = vK.x < .5 ? mix(vec3(.50,.13,.06), vec3(.72,.33,.12), vK.y) : mix(vec3(.05,.09,.30), vec3(.14,.24,.52), vK.y); alb *= .8+.3*texture(tStucco, vL.xy*1.4).b; if(id == 2) alb = vec3(.02); if(id == 4) alb = vec3(.45,.30,.12);
  vec3 col = alb*lightAt(vW, n, n, vec2(.5+.5*n.y+.2, .6)*mix(.45, 1., sat(vL.y*.9))); vec3 l = vec3(.05, 1.89, .72)-vL; float d2 = dot(l, l); float f = max(0., sat(1.2-.6*length(vL.xz))); vec3 nl = vN; col += alb*lc*2.2/(.12+d2)*sat(.55+.45*vL.z*2.)*.5;
  if(id == 3) col = lc*9.; oC = vec4(anaFog(col, vW), 1.); }`;

const HALL_FOG = /* glsl */`
vec2 density(vec3 p, bool detail){          // uF0: mist on the pool, drifting wisps, mist height, outside density
  float r = length(p.xz); if(r > 33.) return vec2(0., uF0.w*smoothstep(128., 70., p.y)); if(p.y > 175.) return vec2(0.);
  vec3 q = p*uF1.x+uWind; float n = textureLod(tNoise, q, 0.).r; n = mix(n, textureLod(tNoise, q*.23+.37, 0.).r, .45); n = sat((n-.42)*2.1+.5); if(detail) n -= (1.-textureLod(tNoise, q*5.1+uWind*1.7, 0.).g)*uF1.y;
  float low = uF0.x*exp(-max(p.y, 0.)/uF0.z)*(.35+1.2*n), wisp = uF0.y*sat(n*2.1-.75); return vec2(low+wisp*smoothstep(172., 140., p.y), uF2.x*(.5+n)*smoothstep(176., 135., p.y)); }
vec3 ambient(vec3 p){ if(length(p.xz) > 33.) return uHorCol*1.4; return uSkyCol*(uF1.w+(1.-uF1.w)*exp(-max(${TOP}.-p.y, 0.)/60.)); }`;

export async function makeHall() {
  const names = ['bay0', 'bay1', 'bay2', 'crown', 'step', 'band', 'base', 'flight'];
  const [geo, seaGeo, sky, ...tex] = await Promise.all([loadBin('assets/hall.bin'), loadBin('assets/sea.bin'), getSky(), ...names.map(n => loadTex(`assets/hall_${n}.webp`, { clamp: true, aniso: 8 }))]);
  const T = Object.fromEntries(names.map((n, i) => [n, tex[i]])), S = hallScore(), rnd = rng(5);
  const scene = new THREE.Scene(), glow = new THREE.Scene(), ringA = new Float32Array(12), on = Array.from({ length: 12 }, () => V4(1e9, 1e9, 0, 0)), fl = Array.from({ length: 8 }, () => V4());
  const U = { uLM: v(2.2), uRing: v(ringA), uOn: v(on), uFl: v(fl), uBounce: v(V4()), uPL: v([V4(), V4(), V4(), V4()]), uPC: v([0, 0, 0, 0].map(() => new THREE.Vector3())), uFront: v(new THREE.Vector2(-9, -9)), uGold: v(new THREE.Vector3()), uBlue: v(new THREE.Vector3()), uDown: v(new THREE.Vector3(0, -1, 0)), uDeep: v(new THREE.Vector2(.1, 60)), uMeet: v(0) };
  const add = (g, mat, cast = true) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; if (cast) m.userData.depth = depthOnly(mat); scene.add(m); return m; };
  const mat = (vs, tx, defines = {}, extra = {}) => material(vs, HALL_FS, { ...U, tLM: v(tx), ...extra }, { defines: tx ? defines : { ...defines, NOLM: 1 } });

  // ---- storeys: windows, statues and doors alternate and shift by one bay per storey
  const bays = [[], [], []], all = []; for (let k = 0; k < RINGS; k++) for (let j = 0; j < NB; j++) { const q = (j + k) % 4, b = [j * TAU / NB, k, Y0 + k * H, rnd()]; bays[q === 0 ? 2 : q === 2 ? 0 : 1].push(...b); all.push(...b); }
  const crown = []; for (let j = 0; j < NB; j++) crown.push(j * TAU / NB, 10, TOP, rnd());
  for (let i = 0; i < 3; i++) add(instanced(geo['bay' + i], { iB: [4, bays[i]] }, bays[i].length / 4), mat(BAY_VS, T['bay' + i], { WASH: 1 }));
  add(instanced(geo.crown, { iB: [4, crown] }, NB), mat(BAY_VS, T.crown)); add(instanced(geo.base, { iB: [4, crown.map((x, i) => i % 4 === 1 ? 11 : i % 4 === 2 ? Y0 : x)] }, NB), mat(BAY_VS, T.base, { WASH: 1 }));
  add(instanced(geo.lantern, { iB: [4, all] }, all.length / 4), mat(LANT_VS, null), false);

  // ---- the double spiral
  const st = [], ps = [], bn = []; for (const s of [0, 1]) { for (let i = 0; i < N; i++) { const q = [ang(s, i), hgt(i), S.land[i], i + 1000 * s]; st.push(...q); if (i % 4 === 1) ps.push(...q); } for (let m = 0; m < N / 10; m++) bn.push(ang(s, 10 * m + 4.5), hgt(10 * m + 4.5), 0, 10 * m + 4.5 + 1000 * s); }
  add(instanced(geo.step, { iS: [4, st] }, st.length / 4), mat(STEP_VS, T.step, {}, { uOff: v(new THREE.Vector3()) })); add(instanced(geo.post, { iS: [4, ps] }, ps.length / 4), mat(STEP_VS, null, {}, { uOff: v(new THREE.Vector3(20.6, 0, 0)) }), false);
  add(instanced(geo.band, { iS: [4, bn] }, bn.length / 4), mat(BAND_VS, T.band));

  // ---- eight bridge stairs from one spiral to the other; they swing round on the kicks and lock
  const FL = Array.from({ length: 8 }, (_, k) => { const i = 84 + 38 * k, s = k % 2; return { i, a: ang(s, i) - 1.06, y: hgt(i), off: [2.75, 1.55, .78].map(x => x * (k % 3 === 1 ? -1 : 1)) }; });
  add(instanced(geo.flight, { iF: [4, FL.flatMap((f, k) => [f.a, f.y, k, 0])] }, 8), mat(FLIGHT_VS, T.flight));
  const lampsF = []; FL.forEach((f, k) => { for (let i = 0; i < 60; i += 10) for (const sg of [-1, 1]) { const x = -17.35 + .5 + i * 33.7 / 59; lampsF.push([k, 9.73 - sg * 2.27, clamp((x + 14.95) / 29.9) * 14 + 1.75, -x]); } });

  // ---- the bridge across the top, laid block by block
  const EA = ang(0, N), sl = [], wd = []; const camber = r => 1.5 * (1 - (r / 19.6) ** 2), th = [248.93, 249.474, 250.339, 252.545, 253.915, 254.75, 256.968];
  for (const s of [0, 1]) for (let j = 0; j < 15; j++) { const r = Math.max(3.75, 19.55 - 1.15 * j), k = Math.min(j >> 1, 6); sl.push(r, EA + s * Math.PI, th[k] + (j - 2 * k) * .09, camber(r)); } for (let j = 0; j < 12; j++) wd.push(0, EA + (j + .5) * TAU / 12, (j % 2 ? 259.151 : 258.332) + (j >> 1) * .05, 1.5);
  add(instanced(geo.slab, { iS: [4, sl] }, 30), mat(SLAB_VS, null)); add(instanced(geo.wedge, { iS: [4, wd] }, 12), mat(SLAB_VS, null, { INLAY: 1 }));

  // ---- processions
  const NW = 13, iW = new Float32Array(NW * 2 * 4), iV = []; for (let k = 0; k < NW * 2; k++) iV.push(k < NW ? 0 : 1, rnd(), rnd(), 1.04 + rnd() * .12);
  const wg = instanced(geo.walker, { iW: [4, iW], iV: [4, iV] }, NW * 2); wg.getAttribute('iW').setUsage(THREE.DynamicDrawUsage); const iWa = wg.getAttribute('iW'); add(wg, material(WALK_VS, WALK_FS, U));
  // where walker j of procession s stands: [x, y, z, heading]
  const walker = (s, j, t) => { const p = S.lead(t - j * .05) - j * 3.4, u = S.cross(t - j * .05) * 16.2 - Math.max(0, j * 1.9 - (S.lead(t) >= 391 ? 99 : 0)); const cr = S.cross(t - j * .05) * 18.4 - j * 1.9; const top = 391.5;
    if (p < top && cr <= 0) { const i = Math.max(-6, p), f = i - Math.floor(i); return [...cyl(22.1 + .25 * Math.sin(j * 2.4), ang(s, i), Y0 + RISE * (Math.floor(i) + 1 + smooth(.25, .85, f)) + .10 * Math.sin(Math.PI * f)), ang(s, i)]; }
    const a = ang(s, top), turn_ = smooth(-1.5, 1.5, cr), r = 21.6 - Math.max(0, cr), e = EA + s * Math.PI, yy = r < 19.9 ? TOP + camber(Math.max(r, 0)) : TOP; const A = cyl(22.1, a, 0), B = cyl(r, e, 0), k = smooth(-1.2, 1.2, cr); return [lerp(A[0], B[0], k), yy, lerp(A[2], B[2], k), lerp(a, e + Math.PI / 2, turn_)]; };

  // ---- pool, birds
  const rings = Array.from({ length: 28 }, () => V4(0, 0, -99, 0)); const poolMat = material(`out vec3 vW; void main(){ vW = vec3(position.x, 0., position.y); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`, WATER_FS, { tRefl: v(null), uRing: v(rings), uFoam: v(Array.from({ length: 12 }, () => V4(0, 0, -99, 0))), uSea: v(V4(.05, .3, 1, .5)), uDeep: v(new THREE.Vector3(.01, .03, .06)) }, { side: THREE.DoubleSide });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(25, 64), poolMat); pool.frustumCulled = false; pool.renderOrder = 50; scene.add(pool);
  const drips = []; for (const [i, t] of [114.479, 115.617, 116.185, 118.949, 120.086, 120.69].entries()) drips.push([4 * Math.cos(i * 2.4) * (1 + i * .3), 4 * Math.sin(i * 2.4) * (1 + i * .3), t, 1.2]);
  for (let i = 0; i < 30; i++) drips.push([...[Math.cos(ang(0, i)), Math.sin(ang(0, i))].map(x => x * 20), S.land[i], .5], [...[Math.cos(ang(1, i)), Math.sin(ang(1, i))].map(x => x * 20), S.land[i], .5]); for (const h of span(M.harp, 160, 200)) drips.push([rnd() * 30 - 15, rnd() * 30 - 15, h[0], .35]); drips.sort((a, b) => a[2] - b[2]); const dripT = drips.map(d => [d[2]]);
  const bd = [], be = []; for (let i = 0; i < 46; i++) { bd.push(0, 0, 6 + rnd() * 10, 40 + rnd() * 84); be.push(rnd() * TAU, (rnd() < .3 ? -1 : 1) * (.28 + rnd() * .22), rnd(), .55 + rnd() * .3); } const birds = makeBirds(seaGeo.bird, bd, be); scene.add(birds); birds.material.uniforms.uFlock.value.set(400, 0);

  // ---- lights as sprites: hanging lanterns, lamp posts, and everything that moves
  const NF = G.uNF, sprite = (vs, attrs, n, extra = {}) => { const g = new THREE.Mesh(instanced(quadGeo(), attrs, n), material(`out vec2 vQ; out vec4 vC; out float vZ; ${ROT} void put(vec3 p, vec3 c, float s){ vec4 q = viewMatrix*vec4(p, 1.); vZ = -q.z; q.xy += position.xy*s; vQ = position.xy; vC = vec4(c*anaT(uCam, p), s); gl_Position = projectionMatrix*q; if(dot(c, vec3(1.)) < 1e-4) gl_Position = vec4(2.,2.,2.,1.); }\n` + vs, GLOW_FS, { ...U, uNF: NF, tDepth: G.tDepth, ...extra }, GLOW_BLEND)); g.frustumCulled = false; glow.add(g); return g; };
  sprite(`in vec4 iB; uniform vec3 uDown; ${RINGU} void main(){ float a = iB.x+uRing[int(iB.y+.5)]; vec3 h = ry(vec3(26.47, 8.75, 0.), a); h.y += iB.z; put(h+uDown*3.0, lampOf(iB)*.30, 1.9); }`, { iB: [4, all] }, all.length / 4);
  sprite(`in vec4 iS; uniform vec2 uFront; uniform vec3 uGold, uBlue; void main(){ float s = step(1000., iS.w), i = iS.w-1000.*s; float fr = s < .5 ? uFront.x : uFront.y; float on = smoothstep(fr+.5, fr-1.5, i)*(1.+2.5*exp(-max(fr-i, 0.)*.25)); vec3 p = ry(vec3(20.6, 1.45, 0.), iS.x); p.y += iS.y; put(p, (s < .5 ? uGold : uBlue)*on*.32, 1.25); }`, { iS: [4, ps] }, ps.length / 4);
  const ND = NW * 2 + lampsF.length, iD = new Float32Array(ND * 4), iC = new Float32Array(ND * 4), dyn = sprite(`in vec4 iD, iC; void main(){ put(iD.xyz, iC.rgb, iD.w); }`, { iD: [4, iD], iC: [4, iC] }, ND); const dD = dyn.geometry.getAttribute('iD'), dC = dyn.geometry.getAttribute('iC'); dD.setUsage(THREE.DynamicDrawUsage); dC.setUsage(THREE.DynamicDrawUsage);
  // stone dust: a puff where each tread knocks home, drifting down
  const du = []; for (const s of [0, 1]) for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) du.push(ang(s, i) + (rnd() - .5) * .04, hgt(i) - .4, S.land[i] + rnd() * .1, rnd());
  sprite(`in vec4 iS; void main(){ float a = uT-iS.z; vec3 p = ry(vec3(24.-2.6*iS.w-a*.5, 0., 0.), iS.x); p.y += iS.y-1.1*a-.5*a*a; float g = a > 0. && a < 2.2 ? exp(-a*1.7)*smoothstep(0., .08, a) : 0.; put(p, (uSkyCol*.05+uSunCol*.05+uLampCol*.012)*g, .35+a*(.7+iS.w)); }`, { iS: [4, du] }, du.length / 4);

  // ---------------- camera ----------------
  const lead = t => { const p = S.lead(t); return [ang(0, p), Y0 + RISE * (p + 1)]; }, smoothLead = t => { let a = 0, y = 0; for (let k = -3; k <= 3; k++) { const q = lead(t + k * .35); a += q[0] / 7; y += q[1] / 7; } return [a, y]; };
  const shots = [
    { t: 0, f: t => path(t, [[114.3, cyl(9, -2.2, 1.7), cyl(9, .9, 60), 66], [121.6, cyl(9.5, -2.1, 1.8), cyl(16, .8, 38), 62], [127.5, cyl(11, -1.95, 2.3), cyl(22, .75, 13), 52], [133, cyl(12, -1.8, 2.7), cyl(22, .55, 9), 48]]) },
    { t: 133.0, f: t => { const [a, y] = smoothLead(t), u = (t - 133) / 16; const p = cyl(lerp(15.5, 13.5, u), a + lerp(.52, .40, u), y + lerp(1.2, 3.6, u)), l = cyl(21.6, a + .03, y + 1.1); return [...p, ...l, lerp(38, 42, u), 0]; } },
    { t: 149.0, f: t => path(t, [[149, cyl(31.0, 3.665, 31), cyl(10, 3.665 + Math.PI, 28), 54], [158, cyl(26.5, 3.665, 31.2), cyl(12, 3.665 + Math.PI, 30), 58], [167.2, cyl(21.5, 3.64, 33.5), cyl(16, 3.665 + Math.PI, 36), 62]]) },
    { t: 167.1, f: t => { const u = (t - 167.1) / 16.2; return [...cyl(2.4, 1 + u * .5, 2.2 + u * 5), ...cyl(1.2, 1, 141), lerp(80, 68, u), -.25 + u * .9, [0, 0, 1]]; } },
    { t: 183.3, f: t => { const u = (t - 183.3) / 21, a = .4 + u * 2.4; return [...cyl(6 - u * 2, a + Math.PI, lerp(12, 52, u * u * (3 - 2 * u))), ...cyl(22, a, lerp(24, 60, u)), lerp(62, 60, u), 0]; } },
    { t: 204.2, f: t => { const u = (t - 204.2) / 13.2, a = 2.2 + u * 1.2; return [...cyl(5.5, a, lerp(96, 88, u)), ...cyl(14, a + Math.PI, lerp(58, 64, u)), 66, 0]; } },
    { t: 217.4, f: t => { const [a, y] = smoothLead(t), u = (t - 217.4) / 14.6; return [...cyl(lerp(6, 4.5, u), a + 2.7, y + lerp(-7, 1, u)), ...cyl(21, a, y + lerp(5, 1, u)), lerp(52, 60, u), 0]; } },
    { t: 232.0, f: t => { let r = 0; S.rolls.forEach((q, i) => { const a = clamp((t - q) / 2.1); r += Math.PI / 2 * (1 - (1 - a) ** 3 * (1 + 3 * a) * 1) * 1; }); const fall = smooth(248.35, 249.4, t); const [a, y] = smoothLead(232 + (t - 232) * .8), u = (t - 232) / 17.5; return [...cyl(17, a + 1.35 + u * .2, y - 6 - fall * 26), ...cyl(17, a + 1.35 + Math.PI + u * .5, y - 8 + 4 * Math.sin(r) - fall * 26), lerp(66, 74, u), r]; } },
    { t: 249.45, f: t => path(t, [[249.45, cyl(13, EA - 1.9, 119), cyl(16, EA - .5 - Math.PI, 143), 64], [256.5, cyl(13, EA - 1.55, 142.5), cyl(3, EA + 1.6, 144.3), 60], [262.3, cyl(12.6, EA - 1.3, 146.6), cyl(0, 0, 144.3), 44], [266, cyl(8.8, EA - 1.15, 145.6), cyl(0, 0, 144.6), 36]]) },
  ];
  const rollAt = t => { let r = 0; S.rolls.forEach(q => { const a = t - q; if (a > 0) r += Math.PI / 2 * (1 - Math.exp(-a * .9) * Math.cos(a * 2.1)); }); return r; };

  return {
    scene, glow, name: 'hall', dbg: { FL, fl }, beforeReflect() { pool.visible = false; }, afterReflect() { pool.visible = true; },
    update(t, eng) {
      if (sky.parent !== scene) scene.add(sky);
      const L = eng.look; let c = 0; while (c < shots.length - 1 && t >= shots[c + 1].t) c++; const s = shots[c].f(t), dr = .0014;
      eng.setCam([s[0], s[1], s[2]], [s[3], s[4], s[5]], s[6], (s[7] ?? 0) + dr * 2 * Math.sin(t * .41), .3, 5000, s[8]); eng.cam.rotateX(dr * Math.sin(t * .53)); eng.cam.rotateY(dr * Math.sin(t * .37)); eng.cam.updateMatrixWorld();

      // ---- light: black, then one storey of lanterns per drum; day falls in from the crown on the cymbal at 2:15
      const day = key(t, [[114.3, 0], [122, .035], [134.8, .07], [136.4, .30], [149.2, .32], [150.6, .42], [176, .46], [183, .50], [204, .50], [217, .46], [232, .52], [249, .56], [263, .62]]);
      const sun = key(t, [[135.1, 0], [136.5, 1], [148.9, .85], [149.9, 1.3], [153, .95], [158.3, .95], [159.3, 1.45], [163, 1.05], [175.9, 1.05], [177.2, 1.5], [181, 1.1], [232, 1.15], [249, 1.05], [254, .72], [264, .68]]);
      const az = key(t, [[133, 3.3], [149, 3.9], [149.01, 2.62], [167.1, 3.05], [183.3, 3.4], [204, 4.2], [217.4, 4.7], [217.41, 4.55], [232, 5.0], [232.01, 3.75], [249.4, 4.25], [249.41, 4.3], [266, 4.7]], lin), el = key(t, [[135, 1.2], [183, 1.2], [217, 1.14], [249, 1.08], [266, .95]]);
      G.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); G.uSunCol.value.set(3.1 * sun, 2.62 * sun, 1.98 * sun);
      G.uSkyCol.value.set(.62 * day + .004, .86 * day + .006, 1.30 * day + .016); G.uGndCol.value.set(.40 * day + .003, .50 * day + .004, .72 * day + .010); G.uHorCol.value.set(.62 * day + .01, .76 * day + .012, 1.05 * day + .03);
      G.uLampCol.value.set(2.6, 1.32, .50).multiplyScalar(key(t, [[122, 1.05], [137, .8], [195, .62], [249, .7], [264, .5]])); U.uGold.value.set(3.0, 1.55, .52); U.uBlue.value.set(.55, 1.45, 3.2);
      U.uBounce.value.set(-Math.cos(az) * 23, key(t, [[135, 74], [266, 84]]), -Math.sin(az) * 23, .34); U.uDeep.value.set(.10, 58);
      const sd = day * 1.7; sky.userData.update(t, { top: [.070 * sd, .20 * sd, .66 * sd], mid: [.20 * sd, .40 * sd, .90 * sd], light: Math.min(1, sd), bank: [1, 1], eclipse: null, corona: 0, glare: () => 0, cloud: [.8, .35, 1, .2], drift: [t * .004, t * .002], burst: null });

      // ---- score -> structure
      const drums = [114.479, 115.617, 116.185, 118.949, 120.086, 120.69], ro = [0, 2, 3, 4, 6, 8, 10]; for (let k = 0; k < 11; k++) { let q = 0; while (q < 5 && k >= ro[q + 1]) q++; on[k].set(drums[q] + (k - ro[q]) * .16, 1e9, 0, 0); } on[10].x = 1e9;
      ringA.fill(0); const bay = TAU / NB, turnE = (a, d) => { const k = clamp(a / d); return k < 1 ? k * k * (3 - 2 * k) : 1 + .010 * Math.exp(-(a - d) * 6) * Math.sin((a - d) * 34); };
      S.pairs.forEach(([a, b], n) => { const k = 9 - n % 5, k2 = 9 - (n + 2) % 5; ringA[k] += bay * turnE(t - a, b - a); ringA[k2] -= bay * turnE(t - a, b - a); if (t > b) { on[k].y = b; on[k2].y = b; } });
      S.bass.forEach((q, n) => { const k = 6 + n % 4; ringA[k] += (n % 2 ? -1 : 1) * bay * 2 * turnE(t - q, 1.0); if (t > q) on[k].y = q; });
      FL.forEach((f, k) => { let a = f.off[0], l = 0; for (let m = 0; m < 3; m++) { const q = S.kicks[k + 8 * m]; if (q === undefined) continue; const e = t - q; if (e > 0) { a = lerp(m ? f.off[m] : f.off[0], f.off[m + 1] ?? 0, 1 - Math.exp(-e * 3.4) * (1 + 3.4 * e * .55)); l = m === 2 ? 1 + 2.5 * Math.exp(-e * 1.5) : .35 + .8 * Math.exp(-e * 2.5); } } if (t < 195) a = f.off[0] + .05 * Math.sin(t * .1 + k) * smooth(195, 190, t); fl[k].set(a, l, 0, 0); });
      const roll = rollAt(t), vd = new THREE.Vector3(); eng.cam.getWorldDirection(vd); U.uDown.value.set(0, -1, 0); if (roll > 1e-3 && t < 249.4) U.uDown.value.applyAxisAngle(vd, -roll); else if (t >= 249.4 && t < 256) U.uDown.value.set(.5 * Math.exp(-(t - 249.4) * .7) * Math.sin((t - 249.4) * 2.6), -1, .3 * Math.exp(-(t - 249.4) * .7) * Math.cos((t - 249.4) * 2.6)).normalize();

      // ---- processions and moving lamps
      const vis = smooth(132.5, 132.9, t), breathe = 1 + .5 * env('pluck', t); const gc = U.uGold.value, bc = U.uBlue.value; { const f = lerp(-9, S.lead(t), vis); U.uFront.value.set(f, f); }
      for (let k = 0; k < NW * 2; k++) { const w = k < NW ? 0 : 1, j = k % NW, p = walker(w, j, t); iWa.array.set(p, k * 4); const a = p[3], lx = .05 * 1.1, lz = .72 * 1.1, q = [p[0] + lx * Math.cos(a) - lz * Math.sin(a), p[1] + 1.89 * 1.1, p[2] + lx * Math.sin(a) + lz * Math.cos(a)]; const col = w ? bc : gc, I = vis * (j ? .34 : .75) * breathe; dD.array.set([...q, j ? 1.5 : 2.6], k * 4); dC.array.set([col.x * I, col.y * I, col.z * I, 0], k * 4); if (j === 0 || j === 5) { const n = w * 2 + (j ? 1 : 0); U.uPL.value[n].set(...q, vis * (j ? .8 : 1.5)); U.uPC.value[n].copy(col); } }
      lampsF.forEach(([k, x, y, z], i) => { const a = FL[k].a + fl[k].x, o = (NW * 2 + i) * 4, I = fl[k].y * .30, lc = G.uLampCol.value; dD.array.set([x * Math.cos(a) - z * Math.sin(a), y + FL[k].y, x * Math.sin(a) + z * Math.cos(a), 1.7], o); dC.array.set([lc.x * I, lc.y * I, lc.z * I, 0], o); });
      iWa.needsUpdate = dD.needsUpdate = dC.needsUpdate = true;
      let n = 0; for (let i = last(dripT, t); i >= 0 && n < 28; i--) { if (t - drips[i][2] > 14) break; rings[n++].set(...drips[i]); } for (; n < 28; n++) rings[n].set(0, 0, -99, 0);
      birds.visible = t > 136; pool.visible = true; poolMat.uniforms.tRefl.value = eng.t.refl.texture; poolMat.uniforms.uDeep.value.set(.012 * day + .001, .045 * day + .002, .08 * day + .005); L.reflect = s[1] < 40 && c !== 6 ? 0 : null;

      eng.shadow(scene, sun > 0 ? 'h' + Math.floor(t * 30) : 'dark', new THREE.Vector3(0, 82, 0), 96);
      L.fogDens = HALL_FOG; L.fogSteps = 44; L.fog = { layer: [key(t, [[114, .05], [136, .035], [183, .03], [249, .03]]), key(t, [[122, 0], [136, .012], [200, .010], [249, .008], [262, .012]]), 7, .012], noise: [.021, .35, 190, key(t, [[114, .10], [136, .12]])], haze: [key(t, [[114, .0022], [135, .0030], [137, .0058], [165, .0050], [168, .0030], [195, .0040], [249, .0036], [264, .0040]]), 300, .34, 0], light: [key(t, [[135, 1.3], [167, 1.3], [167.2, .40], [183, .45], [184, .9], [204, .7], [217, .42], [232, .34], [250, .22]]), .55, sun > 0 ? 1 : 0, 0], wind: [t * .0021, -t * .0060, t * .0012] };
      G.uAna.value.set(.004, 200, 50, 0); G.uAnaCol.value.set(G.uSkyCol.value.x * .16, G.uSkyCol.value.y * .16, G.uSkyCol.value.z * .16, 0);

      const meet = smooth(262.8, 265.9, t); U.uMeet.value = smooth(.58, 1, S.cross(t));
      L.exposure = key(t, [[114.3, 1.5], [134.9, 1.45], [136.6, 1.05], [195, 1.0], [249, 1.0], [254, .92], [262, .86]]); L.sat = 1.1; L.contrast = .24; L.bloom = key(t, [[114, .26], [136, .20], [249, .18], [262.8, .22], [265.8, .6]]); L.vig = .42; L.flash = [meet * meet * .9, meet * meet * .82, meet * meet * .62];
      L.fade = t > 200 ? [1, .97, .88, smooth(264.9, 266, t)] : [0, 0, 0, key(t, [[114.3, 1], [114.6, 0]])]; if (c === 1) L.dof = [new THREE.Vector3(s[0], s[1], s[2]).distanceTo(new THREE.Vector3(...walker(0, 0, t))), 1.1, 15]; if (c === 2 && t < 158) L.dof = [55, .075 * smooth(158, 156.5, t), 15];
      return shots[c].t;
    },
  };
}
