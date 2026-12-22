// World 1 (0:00-1:54): double eclipse, fog sea, three towers, the white boat, arches and stairs that rise from the water.
import { THREE, G, material, depthOnly, loadBin, loadTex } from '../engine.js';
import { STUCCO } from '../glsl.js';
import { M, env, last, span, pulse, windAt, key, path, lin, clamp, lerp, smooth, rng } from '../music.js';
import { getSky, eclipse, SUN } from '../sky.js';

const v = x => ({ value: x });
export function instanced(geo, attrs, count) { const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index); for (const [k, [size, arr]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(arr), size)); g.instanceCount = count; return g; }
export const quadGeo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export const STATIC_VS = /* glsl */`in vec2 aP; out vec3 vW, vN; out vec2 vU, vP; flat out float vR; void main(){ vec3 p = (modelMatrix*vec4(position, 1.)).xyz; vR = 0.; vW = bendP(p); vN = bendN(p, mat3(modelMatrix)*normal); vU = uv; vP = aP; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
// shared lighting: R sky, G sun, B lamps, square-root encoded lightmap
export const WALL_FS = /* glsl */`
in vec3 vW, vN; in vec2 vU, vP; flat in float vR; uniform sampler2D tLM; uniform float uLM;      // vR: how far it still has to rise
#ifdef LIT
uniform sampler2D tLit; uniform float uTower; uniform vec4 uPulse[8];
#endif
uniform vec4 uBP[5]; uniform vec3 uBC[5];     // glass balls: place and reach, light
uniform float uWin; uniform vec4 uWet;
#ifdef OBJ
uniform mat4 modelMatrix;
#endif
${STUCCO}
void main(){
  if(vW.y < uClip) discard;
  vec3 lm = texture(tLM, vU).rgb; lm *= lm*uLM; vec3 n = normalize(vN), nn; float cav, st; int id = int(vP.y+.5);
#ifdef OBJ
  mat3 M = mat3(modelMatrix); stucco((vW-modelMatrix[3].xyz)*M, n*M, vW, nn, cav, st); nn = M*nn;
#else
  stucco(flatP(vW)+vec3(0., vR, 0.), n, vW, nn, cav, st);
#endif
  vec3 alb = mix(vec3(.80,.785,.76), vec3(.88,.875,.865), st)*mix(.86, 1.07, cav); alb = mix(alb, vec3(.74,.60,.50), smoothstep(.70, .92, st)*.55);
  if(id == 1) alb = mix(vec3(.60,.27,.17), vec3(.74,.42,.29), st)*mix(.75, 1.15, cav);
  if(id == 2) alb = vec3(.05,.055,.075);
  float wet = smoothstep(uWet.x, 0., altitude(vW)+cav*.8); alb *= 1.-.45*wet;
  float d0 = dot(n, uSunDir), d1 = dot(nn, uSunDir); float sunB = lm.g*mix(1., clamp((max(d1, 0.)+.25)/(max(d0, 0.)+.25), .35, 1.8), smoothstep(0., .25, d0)), skyB = lm.r*clamp((nn.y*.4+.75)/(n.y*.4+.75), .6, 1.4);
  vec3 amb = mix(uGndCol, mix(uHorCol, uSkyCol, .55), n.y*.5+.5); vec3 sv = sunVis(vW); vec3 col = alb*(amb*skyB+uSunCol*sunB*sv);
  vec3 V = normalize(uCam-vW); vec3 H = normalize(V+uSunDir); col += uSunCol*sv*lm.g*wet*pow(sat(dot(nn, H)), 40.)*.5;
#ifdef LIT
  vec4 li = textureLod(tLit, vec2(vP.x, (uTower+.5)/3.), 0.); float a = uT-li.r; float on = a > 0. ? .85+2.4*exp(-a*1.5) : 0.; on *= .93+.07*sin(uT*3.1+vP.x*170.);
  for(int i=0;i<8;i++){ float b = uT-uPulse[i].x; if(b > 0. && b < 6.) on += uPulse[i].z*exp(-b*1.1)*exp(-pow((vP.x-uPulse[i].y)*13., 2.)); }
  col += alb*uLampCol*li.gba*lm.b*on;
#endif
  if(uBP[0].w > 0.) for(int i=0;i<5;i++){ vec3 l = uBP[i].xyz-vW; float d2 = dot(l, l); if(d2 < 900.) col += alb*uBC[i]*sat(dot(nn, l)/sqrt(d2)*.75+.25)/(1.+d2*uBP[i].w); }
  if(id == 2 && vP.x < uWin) col += uLampCol*(.5+.5*sin(vP.x*91.))*.55*smoothstep(uWin, uWin-.04, vP.x);
  if(id == 3) col += uLampCol*mix(1.3, 4., pow(sat(dot(n, V)), 1.5));
  oC = vec4(anaFog(col, vW), 1.);
}`;

const RISE = /* glsl */`float rise(float a){ if(a <= -.35) return 0.; a = (a+.35)/2.6; if(a >= 1.) return 1.; float b = 1.-a; return 1.-b*b*b*(1.+2.2*a*0.)-.0+.035*sin(a*PI)*a*2.; }`;
const INST_VS = /* glsl */`in vec2 aP; in vec4 iP; in vec4 iR; out vec3 vW, vN; out vec2 vU, vP; flat out float vR; ${RISE}
void main(){ vec3 p = position*iP.w; float k = rise(uT-iR.x); p += iP.xyz; vR = iR.y*(1.-k); p.y -= vR; vW = bendP(p); vN = bendN(p, normal); vU = uv; vP = aP; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;

export const WATER_FS = /* glsl */`
in vec3 vW; uniform sampler2D tRefl; uniform vec4 uRing[28]; uniform vec4 uFoam[12]; uniform vec4 uSea;  // uSea: chop, ring gain, glitter, mirror softness
uniform vec3 uDeep;
vec2 wn(vec2 p){ float t = uT; vec2 a = texture(tWater, p*.021+vec2(.004,.007)*t).rg-.5, b = texture(tWater, p*.083+vec2(-.013,.011)*t).rg-.5, c = texture(tWater, p.yx*.31+vec2(.03,-.022)*t).rg-.5; return a*1.1+b*.8+c*.45; }
void main(){
  vec3 V = uCam-vW; float D = length(V); V /= D; vec2 p = vW.xz; float nearK = 1./(1.+D*.018);
  vec2 s = wn(p)*uSea.x*mix(.22, 1., nearK); float foam = 0.;
  for(int i=0;i<28;i++){ vec4 q = uRing[i]; float a = uT-q.z; if(a <= 0. || a > 16. || q.w <= 0.) continue; vec2 e = p-q.xy; float r = length(e)+1e-3; float f = 2.6*a+.4; float w = .9+.22*a; float g = exp(-pow((r-f*.62)/(w*1.5+f*.30), 2.)); float ph = (r-f)*(5.2/(1.+.16*a)); float am = q.w*g*exp(-a*.28)/(1.+r*.06); s += e/r*cos(ph)*am*uSea.y; foam += am*smoothstep(.75, 1., sin(ph))*.4*exp(-a*1.2); }
  float fo = 0.; for(int i=0;i<12;i++){ vec4 q = uFoam[i]; float a = uT-q.z; if(a <= 0. || a > 9.) continue; float x = abs(p.x-q.x)-6.2; float r = length(vec2(x, p.y-q.y)); float w = q.w*exp(-a*.55); fo += w*smoothstep(3.4+a*.9, .6, r)*.9; }
  vec3 N = normalize(vec3(-s.x, 1., -s.y)); float cosv = max(dot(N, V), .02); float F = .02+.98*pow(1.-cosv, 5.); 
  vec2 uv = gl_FragCoord.xy/uRes; vec2 off = vec2(N.x, N.z)*vec2(.55, .9)*min(1., 9./D+.10); float lod = uSea.w+min(2.5, length(s)*3.);
  vec3 rf = (textureLod(tRefl, vec2(uv.x, uv.y)+vec2(off.x, -abs(off.y)*.6), lod).rgb*2.+textureLod(tRefl, uv+vec2(off.x*.5, -off.y*1.5), lod+.6).rgb+textureLod(tRefl, uv+vec2(off.x*1.6, off.y*.4), lod+.6).rgb)*.25;
  vec3 deep = uDeep*(.55+.45*N.y); vec3 col = mix(deep, rf, sat(F*1.05+.10));
  vec3 H = normalize(V+uSunDir); float gl = pow(sat(dot(N, H)), 260.)*uSea.z; col += uSunCol*gl;
  float fn = texture(tWater, p*.45+uT*.02).b*.6+texture(tWater, p*1.3-uT*.03).b*.4; float fm = smoothstep(.62, .30, fn-fo*.35)*sat(fo)+foam*smoothstep(.45,.7,fn); col = mix(col, (uSkyCol*.8+uSunCol*.45)*.9, sat(fm)*.85);
  col = mix(col, uHorCol*.96, smoothstep(300., 1500., D));
  oC = vec4(anaFog(col, vW), 1.);
}`;

// soft light sprites, tested against scene depth so they glow around columns instead of cutting off
export const GLOW_FS = /* glsl */`in vec2 vQ; in vec4 vC; in float vZ; uniform sampler2D tDepth; uniform vec2 uNF; void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r; float d = uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); float vis = smoothstep(-vC.a, vC.a*.6, d-vZ); float r = dot(vQ, vQ); if(r > 1.) discard; float g = exp(-r*5.)*.55+exp(-r*38.)*1.6; oC = vec4(vC.rgb*g*(1.-r)*vis, 1.); }`;
export const PUT = `out vec2 vQ; out vec4 vC; out float vZ; void put(vec3 p, vec3 c, float s){ vec4 q = viewMatrix*vec4(p, 1.); vZ = -q.z; q.xy += position.xy*s; vQ = position.xy; vC = vec4(c*anaT(uCam, p), s); gl_Position = projectionMatrix*q; if(dot(c, vec3(1.)) < 1e-4) gl_Position = vec4(2., 2., 2., 1.); }\n`;
// a glowing line through points that change every frame; eight numbers a point: x y z width, r g b -
export function ribbon(n, NF) {
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array((n + 1) * 8), 8), g = instanced(quadGeo(), {}, n); buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iCa', 'iB', 'iCb'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  const m = new THREE.Mesh(g, material(`in vec4 iA, iB, iCa, iCb; out vec4 vC; out float vE, vZ; void main(){ vec4 a = viewMatrix*vec4(iA.xyz, 1.), b = viewMatrix*vec4(iB.xyz, 1.); vec2 d = b.xy/b.z-a.xy/a.z; d = length(d) < 1e-7 ? vec2(1., 0.) : -normalize(d); float k = position.x*.5+.5; vec4 q = mix(a, b, k); float w = mix(iA.w, iB.w, k); q.xy += vec2(-d.y, d.x)*position.y*w; vZ = -q.z; vE = position.y; vC = vec4(mix(iCa.rgb, iCb.rgb, k)*anaT(uCam, mix(iA.xyz, iB.xyz, k))*smoothstep(3., 18., vZ/max(w, 1e-4)), w); gl_Position = projectionMatrix*q; if(max(a.z, b.z) > -.6 || dot(iCa.rgb+iCb.rgb, vec3(1.)) < 1e-4) gl_Position = vec4(2., 2., 2., 1.); }`,
    `in vec4 vC; in float vE, vZ; uniform sampler2D tDepth; uniform vec2 uNF; void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, d = uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)), e = vE*vE; oC = vec4(vC.rgb*(exp(-e*5.)*.35*(1.-e)+exp(-e*60.))*smoothstep(-vC.a, vC.a*.6, d-vZ), 1.); }`, { uNF: NF, tDepth: G.tDepth }, { ...GLOW_BLEND, side: THREE.DoubleSide })); m.frustumCulled = false; return { mesh: m, buf };
}
export const GLOW_BLEND = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

// white birds circling: iP = centre x, z, radius, height; iQ = phase, speed, seed, size
const BIRD_PATH = /* glsl */`vec3 at(float t){ float a = iQ.x+iQ.y*t*(1.+.15*sin(iQ.z*40.)); float r = iP.z*(1.+.25*sin(t*.11+iQ.z*20.)); float s = smoothstep(0., 9., t-uFlock.x-iQ.z*2.5); return vec3(iP.x+cos(a)*r*(1.+s*1.2), iP.w+sin(t*.23+iQ.z*30.)*7.-(1.-s)*(18.+20.*iQ.z)+s*16., iP.y+sin(a)*r*(1.+s*1.4)); }`;
const FEATHER = /* glsl */`vec3 feather(vec3 p, vec3 n){ return mix(vec3(.93), vec3(.24,.26,.31), smoothstep(.76, .95, abs(p.x)))*(mix(uHorCol,uSkyCol,.5)*.9+uSunCol*(.35+.55*abs(dot(n,uSunDir)))); }`;
export function makeBirds(geo, bd, be, at = BIRD_PATH, feather = FEATHER, extra = {}) {
  const mat = material(/* glsl */`in vec2 aP; in vec4 iP, iQ; out vec3 vN, vW, vB; uniform vec2 uFlock; ${at}
    void main(){ vec3 c = at(uT), b = at(uT-.25), d = at(uT+.25), f = normalize(d-b), r = normalize(cross(f, vec3(0., 9.8, 0.)+(d-2.*c+b)*40.)), u = cross(r, f);      // they bank into the turn
      float ph = uT*(7.+3.*iQ.z)+iQ.x*7., gl = smoothstep(-.2, .5, sin(uT*.6+iQ.z*50.)), fl = sin(ph)*mix(.10, .62, gl), s = abs(aP.x), sz = iQ.w*1.7*smoothstep(.8, 4., distance(bendP(c), uCam)); vec3 p = position; p.y += s*s*fl*.75-s*.02;
      vB = position; vN = normalize(u+r*sign(aP.x)*-fl*.8); vW = bendP(c+(r*p.x+u*p.y+f*p.z)*sz); vN = bendN(c, vN); gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    /* glsl */`in vec3 vN, vW, vB; uniform vec2 uFlock; ${feather} void main(){ if(vW.y < uClip) discard; oC = vec4(anaFog(feather(vB, normalize(vN))*(1.-uFlock.y), vW), 1.); }`, { uFlock: v(new THREE.Vector2(87, 0)), ...extra }, { side: THREE.DoubleSide });
  const n = bd.length / 4, m = new THREE.Mesh(instanced(geo, { iP: [4, bd], iQ: [4, be] }, n), mat); m.frustumCulled = false; return m;
}

// sky, horizon and ground colours for a brightness (day), a shift toward dusk, a warmth and strength of the sun
export function daylight(day, du, warm, sun) {
  G.uSunDir.value.copy(SUN); G.uSunCol.value.set(2.75 * sun, lerp(2.45, 1.95, warm) * sun, lerp(2.10, 1.15, warm) * sun);
  const mixv = (a, b, k) => a.map((x, i) => lerp(x, b[i], k)), mul = (a, k) => a.map(x => x * k), floor = [.006, .009, .026], nf = x => x.map((q, i) => q + floor[i]);
  const top = mul(mixv([.085, .24, .74], [.075, .12, .44], du), day), mid = mul(mixv([.23, .44, .92], [.24, .25, .66], du), day), hor = mul(mixv([.66, .76, 1.0], [.74, .60, .84], du * .8), day * 1.02);
  G.uSkyCol.value.set(...nf(mul(mixv([.62, .82, 1.22], [.42, .46, .94], du), day))); G.uHorCol.value.set(...nf(hor)); G.uGndCol.value.set(...nf(mul(mixv([.54, .62, .86], [.36, .35, .64], du), day)));
  return { top, mid, nf };
}

let shared; export const getSea = () => shared ??= makeSea();      // the towers return later, so the world is built once
async function makeSea() {
  const T0 = performance.now(); const [geo, lamps, l1, l2, l3, lt, la, ls, lb, sky] = await Promise.all([loadBin('assets/sea.bin'), fetch('assets/sea_lamps.json').then(r => r.json()), ...['t1', 't2', 't3', 'town', 'arch', 'stair', 'boat'].map(n => loadTex(`assets/sea_${n}.webp`, { clamp: true, aniso: 8 })), getSky()]);
  const scene = new THREE.Scene(), glow = new THREE.Scene(); 
  const NF = G.uNF, uWet = v(new THREE.Vector4(1.6, 0, 0, 0)), uWin = v(0);

  // ---- the three harp climbs: pitch is height on the tower. tLit holds, per bay, the moment its lantern catches.
  const clean = (a, b, gap = .1) => { const o = []; for (const n of span(M.harp, a, b)) { if (n[1] < 48) continue; if (!o.length || n[0] - o[o.length - 1][0] > gap) o.push(n); else if (n[1] > o[o.length - 1][1]) o[o.length - 1] = [o[o.length - 1][0], n[1], Math.max(n[2], o[o.length - 1][2]), n[3], n[4]]; } return o; };
  const climbs = [clean(64.9, 70), clean(71.3, 77.5), clean(78, 85.5)]; const lo = 50, hi = [85, 78, 86];
  const lit = new Float32Array(256 * 3 * 4); const hOf = (p, k) => clamp((p - lo) / (hi[k] - lo));
  climbs.forEach((c, k) => { for (let i = 0; i < 256; i++) { const u = i / 255; let t = c[c.length - 1][0] + 1.2 * u; let prev = 0; for (const n of c) { const h = hOf(n[1], k); if (h + .02 >= u) { t = n[0] + .5 * clamp((u - prev) / Math.max(.05, h - prev)); break; } prev = Math.max(prev, h); } lit.set([t, 1, 1, 1], (k * 256 + i) * 4); } });
  const tLit = new THREE.DataTexture(lit, 256, 3, THREE.RGBAFormat, THREE.FloatType); tLit.minFilter = tLit.magFilter = THREE.NearestFilter; tLit.needsUpdate = true;
  const uLit = v(tLit), balls = { uBP: v(Array.from({ length: 5 }, () => new THREE.Vector4())), uBC: v(Array.from({ length: 5 }, () => new THREE.Vector3())) };
  const pulses = Array.from({ length: 8 }, () => new THREE.Vector4(-99, 0, 0, 0));
  const wall = (tex, scale, lit = null) => material(STATIC_VS, WALL_FS, { tLM: v(tex), uLM: v(scale), uWin, uWet, ...balls, ...(lit !== null ? { tLit: uLit, uTower: v(lit), uPulse: v(pulses) } : {}) }, lit !== null ? { defines: { LIT: 1 } } : {});
  const LM = 2.2;
  const add = (g, mat, ro = 0) => { const m = new THREE.Mesh(g, mat); m.userData.depth = depthOnly(mat); m.renderOrder = ro; m.frustumCulled = false; scene.add(m); return m; };
  add(geo.t1, wall(l1, LM, 0)); add(geo.t2, wall(l2, LM, 1)); add(geo.t3, wall(l3, LM, 2)); add(geo.town, wall(lt, LM));

  // ---- 1:27 arches, one per climbing note; 1:39 stairs, one block per climbing note
  const pick = (a, b, n, gap) => { let o = []; for (const e of span(M.harp, a, b)) if (e[1] >= 50 && (!o.length || e[0] - o[o.length - 1][0] > gap)) o.push(e); while (o.length > n) { let k = 1; for (let i = 1; i < o.length; i++) if (o[i][2] < o[k][2]) k = i; o.splice(k, 1); } return o; };
  const arches = pick(87.9, 94.2, 11, .17).map((e, i) => ({ t: e[0], x: 0, z: 176 - i * 11.2, s: .92 + i * .028 }));
  const steps = pick(99.8, 104.6, 10, .16).map((e, i) => ({ t: e[0], z: 60.5 - i * 4, y: .45 + i * .53 })); while (steps.length < 10) steps.push({ t: 103.2 + steps.length * .1, z: 60.5 - steps.length * 4, y: .45 + steps.length * .53 });
  const inst = (g, list, tex, f) => { const m = material(INST_VS, WALL_FS, { tLM: v(tex), uLM: v(LM), uWin, uWet, ...balls }); return add(instanced(g, { iP: [4, list.flatMap(f.p)], iR: [4, list.flatMap(f.r)] }, list.length), m); };
  inst(geo.arch, arches, la, { p: a => [a.x, 0, a.z, a.s], r: a => [a.t, 23, 0, 0] });
  const stairMesh = inst(geo.stair, steps, ls, { p: a => [0, a.y, a.z, 1], r: a => [a.t, 9.5, 0, 0] });
  // lanterns on the stair plinths and arch crowns join the glow sprites below

  // ---- water
  const rings = Array.from({ length: 28 }, () => new THREE.Vector4(0, 0, -99, 0)), foams = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0));
  const waterMat = material(`out vec3 vW; void main(){ vW = vec3(position.x+cameraPosition.x, 0., position.y+cameraPosition.z); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`, WATER_FS, { tRefl: v(null), uRing: v(rings), uFoam: v(foams), uSea: v(new THREE.Vector4(.16, 1, 1, 0)), uDeep: v(new THREE.Vector3(.02, .06, .13)) }, { side: THREE.DoubleSide });
  const water = new THREE.Mesh(new THREE.CircleGeometry(3500, 64), waterMat); water.frustumCulled = false; water.renderOrder = 50; scene.add(water);

  // ---- the white boat
  const boat = new THREE.Group(); scene.add(boat); const hullMat = material(STATIC_VS, WALL_FS.replace('float wet = smoothstep(uWet.x, 0., altitude(vW)+cav*.8);', 'float wet = 0.; if(id == 2) alb = vec3(.36,.22,.13); id = id == 2 ? 0 : id;'), { tLM: v(lb), uLM: v(LM), uWin: v(-1), uWet, uPl: v(new THREE.Vector4(0, 0, 0, 0)), ...balls }, { side: THREE.DoubleSide, defines: { OBJ: 1 } });
  const hull = new THREE.Mesh(geo.boat, hullMat); hull.userData.depth = depthOnly(hullMat); hull.frustumCulled = false; boat.add(hull);
  const sailMat = material(/* glsl */`in vec2 aP; uniform vec4 uWindS; out vec3 vW, vN; out vec2 vU; out float vB; vec3 disp(vec3 p, float k){ float b = k*uWindS.x+.05*k*sin(uT*1.7+p.y*1.4+p.z*.9)*uWindS.y; return p+vec3(b*1.25, 0., -.15*b); }
    void main(){ vec3 p = disp(position, aP.x); float e = .06; vec3 q1 = disp(position+vec3(0,e,0), aP.x), q2 = disp(position+vec3(0,0,e), aP.x); vec3 n = normalize(vec3(1., -(uWindS.x*1.1)*cos((position.y-3.)*.55)*.45, (uWindS.x*1.1)*cos((position.z+.2)*.55)*.45)); vW = (modelMatrix*vec4(p,1.)).xyz; vN = mat3(modelMatrix)*n; vU = position.zy; vB = aP.x; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    /* glsl */`in vec3 vW, vN; in vec2 vU; in float vB; uniform vec4 uBP[5]; uniform vec3 uBC[5]; void main(){ if(vW.y < uClip) discard; vec3 n = normalize(vN); vec3 V = normalize(uCam-vW); if(dot(n,V) < 0.) n = -n; float sd = dot(n, uSunDir); vec3 alb = vec3(.90,.89,.87); float w = texture(tStucco, vU*.9).b; alb *= .93+.10*w; float seam = smoothstep(.03, .0, abs(fract(vU.y*1.15+vU.x*.12)-.5)*.5-.0); alb *= 1.-.13*seam;
      vec2 c = vU-vec2(-.95, 3.35); float r1 = abs(length(c-vec2(-.22,.0))-.62), r2 = abs(length(c-vec2(.30,-.05))-.44); float ink = smoothstep(.055,.03,min(r1,r2)); alb = mix(alb, vec3(.16,.30,.62), ink*.85);
      vec3 col = alb*(mix(uHorCol, uSkyCol, n.y*.5+.5)*.80+uSunCol*(max(sd,0.)*.9+max(-sd,0.)*.55));
      if(uBP[0].w > 0.) for(int i=0;i<5;i++){ vec3 l = uBP[i].xyz-vW; float d2 = dot(l, l); if(d2 < 900.) col += alb*uBC[i]*(.3+.7*abs(dot(n, l))/sqrt(d2))/(1.+d2*uBP[i].w); }
      oC = vec4(anaFog(col, vW),1.); }`, { uWindS: v(new THREE.Vector4(.5, .5, 0, 0)), ...balls }, { side: THREE.DoubleSide });
  const sail = new THREE.Mesh(geo.sail, sailMat); sail.frustumCulled = false; sail.userData.depth = depthOnly(sailMat); const rig = new THREE.Group(); boat.add(rig); rig.add(sail); rig.position.z = -.2; sail.position.z = .2; const spar = new THREE.Mesh(geo.spar, hullMat); spar.position.z = .2; spar.frustumCulled = false; rig.add(spar);
  const trim = t => { rig.rotation.y = key(t, [[72, -.95], [84, -1.05], [96, -1.2]]); sailMat.uniforms.uWindS.value.set(.75 + .2 * Math.sin(t * .4) + .25 * env('level', t), .8, 0, 0); };      // angle and belly of the sail
  const boatPath = [[40, [66, 0, 142], [0, 0, 0], 0], [50, [38, 0, 160], [0, 0, 0], 0], [58, [21, 0, 168], [0, 0, 0], 0], [66, [8, 0, 168], [0, 0, 0], 0], [72, [-1, 0, 163], [0, 0, 0], 0], [84, [4, 0, 199], [0, 0, 0], 0], [88, [3.0, 0, 191], [0, 0, 0], 0], [96, [.4, 0, 172], [0, 0, 0], 0], [114, [0, 0, 122], [0, 0, 0], 0]];
  const boatAt = t => path(t, boatPath, true);

  // ---- birds: white, circling the towers; startled up by the bass at 1:27
  const R = rng(11), NB = 90; const bd = [], be = []; for (let i = 0; i < 34; i++) { bd.push(-62 + R() * 16, 150 + R() * 24, 18 + R() * 34, 108 + R() * 62); be.push(R() * 6.283, .13 + R() * .08, R(), .7 + R() * .4); } for (let i = 0; i < NB; i++) { const k = i % 3; const c = [[-39.5, -2], [-24.5, -9], [0, 0]][k]; bd.push(c[0], c[1], 14 + R() * 34, 30 + R() * 86); be.push(R() * 6.283, (R() < .5 ? -1 : 1) * (.10 + R() * .10), R(), .8 + R() * .5); }
  const birds = makeBirds(geo.bird, bd, be); scene.add(birds);

  // ---- glow sprites: tower lanterns, stair lanterns, arch finials
  const gp = [], gq = []; for (const [x, y, z, u, t] of lamps) { const i = Math.round(u * 255); gp.push(x, y, z, t === 2 ? 2.5 : 1.7); gq.push(lit[(t * 256 + i) * 4], u, t, 1); }
  for (const s of steps) for (const sg of [-1, 1]) { gp.push(sg * 6.55, s.y + 2.75, s.z, 2.2); gq.push(s.t + .25, -1, 3, 1.3); }
  for (const a of arches) { gp.push(0, 19.6 * a.s, a.z, 2.6); gq.push(a.t + .5, -1, 3, 1.1); }
  const glowMat = material(/* glsl */`in vec4 iP, iQ; out vec2 vQ; out vec4 vC; out float vZ; uniform vec4 uPulse[8]; ${RISE}
    void main(){ float a = uT-iQ.x; float on = a > 0. ? .8+3.*exp(-a*1.6) : 0.; if(iQ.y >= 0.) for(int i=0;i<8;i++){ float b = uT-uPulse[i].x; if(b > 0. && b < 6.) on += 1.6*uPulse[i].z*exp(-b*1.1)*exp(-pow((iQ.y-uPulse[i].y)*13., 2.)); }
      on *= .9+.1*sin(uT*2.7+iP.x*9.+iP.y*5.); vec3 p = iP.xyz; if(iQ.y < 0.) p.y -= (iQ.z > 2.5 ? 23. : 0.)*(1.-rise(a+.4)); bool under = p.y < 0.; p = bendP(p); vec4 q = viewMatrix*vec4(p,1.); vZ = -q.z; float s = iP.w*(.8+.35*on); q.xy += position.xy*s; vQ = position.xy; float T = anaT(uCam, p); vC = vec4(uLampCol*on*.30*iQ.w*T, s); gl_Position = projectionMatrix*q; if(on <= 0. || under) gl_Position = vec4(2.,2.,2.,1.); }`, GLOW_FS, { uPulse: v(pulses), uNF: NF, tDepth: G.tDepth }, GLOW_BLEND);
  const glows = new THREE.Mesh(instanced(quadGeo(), { iP: [4, gp], iQ: [4, gq] }, gp.length / 4), glowMat); glows.frustumCulled = false; glow.add(glows);

  // ---- water pouring off the arches and stairs as they come up
  const dp = [], dq = []; for (const a of arches) for (let i = 0; i < 300; i++) { const th = R() * Math.PI, rr = 6.6 * a.s, side = R() < .55; const x = side ? Math.sign(R() - .5) * (6.2 + R() - .5) * a.s : Math.cos(th) * rr, y = side ? 2 + R() * 9 : (10.5 + Math.sin(th) * 6.6) * a.s; dp.push(x, y, a.z + (R() * 2 - 1) * 1.1, .5 + R()); dq.push(a.t + R() * R() * 3.4, R() * 2 - 1, R(), 23); }
  for (const s of steps) for (let i = 0; i < 70; i++) { dp.push((R() * 2 - 1) * 7, s.y, s.z + (R() * 2 - 1) * 2, .4 + R() * .6); dq.push(s.t + R() * R() * 2, R() * 2 - 1, R(), 9.5); }
  const dropMat = material(/* glsl */`in vec4 iP, iQ; out vec2 vQ; out vec4 vC; out float vZ; ${RISE} uniform float uT0;
    void main(){ float a = uT-iQ.x; vec3 p = iP.xyz; float life = 1.9; float k = fract(a/life)*life; float n = floor(a/life); bool ok = a > 0. && n < 3.; float ts = uT-k; float src = iP.y-iQ.w*(1.-rise(ts-(iQ.x-0.)+.6)); p.y = src-4.9*k*k; p.x += iQ.y*.5*k; vec4 q = viewMatrix*vec4(p,1.); vZ = -q.z; float sz = .030*iP.w; float len = sz+min(.9, 9.8*k*.05); vec4 q2 = viewMatrix*vec4(p+vec3(0,len*(position.y),0),1.); q2.x += position.x*sz; vQ = position.xy; vC = vec4((uSkyCol*.5+uSunCol*.30)*.8*exp(-n*.9), .4); gl_Position = projectionMatrix*q2; if(!ok || p.y < 0. || src < 0.) gl_Position = vec4(2.,2.,2.,1.); }`, GLOW_FS, { uNF: NF, tDepth: G.tDepth }, GLOW_BLEND);
  const drops = new THREE.Mesh(instanced(quadGeo(), { iP: [4, dp], iQ: [4, dq] }, dp.length / 4), dropMat); drops.frustumCulled = false; glow.add(drops);

  // every ripple in track 1: [x, z, time, strength]
  const ripples = M.water.map(([t, s], i) => { const b = boatAt(t); return [b[0] + (i % 2 ? 1.2 : -1.6), b[2] - 5.5, t, s * .85, t]; });
  for (const a of arches) ripples.push([-6.2, a.z, a.t - .2, .9], [6.2, a.z, a.t - .2, .9]);
  for (const s of steps) ripples.push([(s.z % 8) - 2, s.z + 2, s.t - .2, .8]);
  ripples.sort((a, b) => a[2] - b[2]); const rippleT = ripples.map(r => [r[2]]);

  // ---------------- camera ----------------
  const sunLook = (p, d) => [p[0] + SUN.x * d, p[1] + SUN.y * d, p[2] + SUN.z * d];
  const P0 = [-20, 46, 262]; const L0 = sunLook(P0, 330);
  const cams = [
    { t: 0, k: [[0, P0, L0, 30], [21, P0, L0, 26.5], [26.6, P0, L0, 29], [35, P0, [-60, 165, 20], 35], [43, [44, 52, 256], [-14, 57, 0], 35], [52, [27, 23, 236], [-12, 43, 0], 38], [60, [10, 5.2, 222], [-10, 34, 0], 41], [66, [1, 2.7, 213], [-12, 37, 0], 43], [71.2, [-6, 2.5, 200], [-15, 42, 0], 45]] },
    { t: 71.2, k: [[71.2, [-9, 7, 74], [-29, 43, 2], 52], [78.0, [-15, 14, 60], [-28, 58, -4], 50]] },
    { t: 78.0, k: [[78, [25, 14, 47], [-3, 34, 0], 50], [81, [36, 44, 34], [-4, 56, 0], 48], [84, [34, 86, 40], [-6, 82, 0], 46], [87, [20, 126, 62], [-10, 92, 0], 46]] },
    { t: 87.0, k: [[87, [2.6, 2.6, 206], [0, 11, 100], 44], [93, [1.4, 3.6, 197], [0, 12.5, 90], 44], [97, [.6, 7.0, 187], [0, 12.6, 78], 45], [99.8, [0, 11.8, 175], [0, 11.4, 60], 46], [102, [0, 11.7, 152], [0, 11.2, 34], 48], [104.6, [0, 9.2, 119], [0, 13, 10], 50], [107, [0, 7.6, 88], [0, 15, 0], 52], [111, [0, 9.0, 42], [0, 13.2, -20], 52], [114.6, [0, 9.4, 12], [0, 11, -30], 52]] },
  ];

  const world = {
    scene, glow, name: 'sea', guests: [], parts: { glow, sky, water, waterMat, rings, foams, pulses, boat, trim, birds, uWin, uLit, tLit, balls, lamps, arches, steps, NF, own: [glows, drops] },
    beforeReflect() { water.visible = false; }, afterReflect() { water.visible = true; },
    update(t, eng) {
      if (sky.parent !== scene) scene.add(sky);
      for (const g of world.guests) g.visible = false; for (const g of world.parts.own) g.visible = true; uLit.value = tLit; balls.uBP.value[0].w = 0;
      const L = eng.look; let c = 0; while (c < cams.length - 1 && t >= cams[c + 1].t) c++;
      const s = path(t, cams[c].k); const w = windAt(t);
      const bob = .5 * Math.sin(t * .7) + .3 * Math.sin(t * 1.13 + 1); const low = smooth(14, 3, s[1]); s[1] += bob * .10 * low;
      // hand-held drift, a little more in the wind
      const dr = .0016 * (1 + w.amp * 1.5); eng.setCam([s[0], s[1], s[2]], [s[3], s[4], s[5]], s[6], (s[7] ?? 0) + dr * 3 * Math.sin(t * .41) + low * .006 * Math.sin(t * .63), .3, 5000);
      eng.cam.rotateX(dr * Math.sin(t * .53 + 1)); eng.cam.rotateY(dr * Math.sin(t * .37)); eng.cam.updateMatrixWorld();

      // ---- light: covered sun, chord, blue hour for the lanterns, full sun with the bass at 1:27
      const e = eclipse(t); const chord = t >= 25.2 ? Math.exp(-(t - 25.2) * .9) : 0;
      const day = key(t, [[0, 1], [9, .86], [16, .42], [21, .035], [25.15, .02], [25.9, .10], [31, .46], [42, .74], [58, .66], [66, .46], [86.6, .42], [90, .70], [99, .70], [107, .70], [114, .6]]);
      const warm = key(t, [[25, 0], [30, .9], [42, .25], [60, .36], [86, .6], [92, .28], [114, .4]]);
      const sun = key(t, [[0, 1], [16, .42], [21, 0], [25.2, 0], [26, .20], [34, .42], [42, .62], [62, .34], [86.6, .26], [89.5, 1.05], [114, 1]]);
      const du = key(t, [[0, .1], [21, 1], [31, .8], [42, .2], [58, .45], [66, .72], [86, .75], [90, .06], [114, .1]]);
      const { top, mid, nf } = daylight(day, du, warm, sun);
      const lampUp = smooth(64, 67, t); const lk = lampUp * (t > 78 && t < 87 ? .72 : .88); G.uLampCol.value.set(2.9 * lk, 1.55 * lk, .62 * lk);
      sky.userData.update(t, { top: nf(top), mid: nf(mid), light: day, bank: [1, smooth(27, 36, t)], eclipse: t < 44 ? e : null, corona: (1 - smooth(.02, .5, day)) * (1 + .35 * smooth(19, 21.5, t) * smooth(25, 22, t)), glare: f => f <= 0 ? 0 : Math.min(1.6, .55 * Math.pow(f, .28) + 1.8 * chord * smooth(29, 26.2, t)) * Math.min(1, f / .0005) * (1 - .5 * smooth(28, 40, t)),
        cloud: [key(t, [[0, .55], [20, .35], [27, .8], [31, 1.25], [38, 1.0], [45, .75], [87, .8], [92, .6]]), key(t, [[4, .15], [5.5, .5], [25, .9], [30, 1.5], [38, 1.1], [60, .3], [114, .4]]) * (.55 + .6 * w.amp), key(t, [[26, 1], [31, 1.45], [40, 1.15], [48, 1]]), .11], drift: [w.sum * .010 + t * .0012, w.sum * .004 + t * .0006],
        burst: t > 25.2 && t < 34 ? [Math.exp(-(t - 25.2) * .62) * 1.1, 2 + (t - 25.2) * 9 * (1 + (t - 25.2) * .22), 0, 0] : null });

      // ---- fog: a high sea of cloud that sinks to a skin of mist over the water
      const top_ = key(t, [[0, 30], [26, 34], [32, 64], [37, 60], [42, 44], [47, 33], [54, 20], [64, 10.5], [86.5, 9.5], [92, 8], [104, 9], [110, 16], [114.4, 30]]); const thick = key(t, [[27, 60], [44, 48], [54, 26], [64, 9.5], [104, 8], [114, 26]]);
      const dens = key(t, [[0, .05], [27, .012], [35, .014], [41, .05], [52, .060], [64, .052], [71, .052], [87, .046], [92, .026], [104, .022], [110, .05], [114.4, .16]]); const near = c === 0 ? key(t, [[53, 0], [61, 34]]) : key(t, [[71, 5], [106, 4], [113, 0]]);
      const windOff = [w.sum * .006 + t * .0042, -t * .0011, t * .0021 + w.sum * .002];
      L.fog = { layer: [dens, top_, thick, key(t, [[0, .9], [27, 1.9], [36, 1.8], [43, 2.5], [54, 2.5], [64, 1.25], [114, .8]])], noise: [key(t, [[0, .0052], [44, .0055], [54, .0055], [64, .0115], [114, .012]]), .30, 9000, 0], haze: [key(t, [[25, .00010], [30, .0003], [35, .0024], [44, .0003], [50, .0003], [64, .0002], [86.9, .0002], [87, .0005], [92, .0001], [107, .0001], [114, .003]]), 70, .62, key(t, [[36, .55], [43, 8], [54, 8], [64, .55]])], light: [key(t, [[0, .5], [30, .85], [37, .85], [43, 1], [54, 1], [64, .36], [86.9, .36], [87, .80], [92, .50], [114, .4]]), t > 78 && t < 87 ? key(t, [[78, .62], [85, 1.25]]) : key(t, [[0, .7], [44, .42], [54, .42], [62, .57], [86.9, .57], [87, .52], [114, .5]]), 1, near], tint: [.62, .92, 1.5].map(x => lerp(1, x, smooth(37, 43, t) * smooth(114, 107, t))), wind: windOff };
      if (c === 2) Object.assign(L.fog, { layer: [.050, 32, 28, 2.6], noise: [.0052, .30, 9000, 0], haze: [.0005, 70, .62, 8], light: [1.2, .62, 1, near], tint: [.62, .92, 1.5] });      // above the clouds
      if (t < 22 && s[4] > 200) L.fogSteps = 24; else L.fogSteps = 48;
      G.uAna.value.set(dens * .32 + .0012, top_ * .55, Math.max(4, thick * .45), 0); const hz = G.uHorCol.value; G.uAnaCol.value.set(hz.x * .9, hz.y * .9, hz.z * .92, .22);
      eng.shadow(scene, t < 86.8 ? 'sea' : t < 108 ? 's' + Math.floor(t * 20) : 'seaB', new THREE.Vector3(-10, 34, 52), 168);

      // ---- music -> water, lanterns, windows
      let n = 0; const i1 = last(rippleT, t); for (let i = i1; i >= 0 && n < 28; i--) { if (t - ripples[i][2] > 16) break; rings[n++].set(...ripples[i].slice(0, 4)); } for (; n < 28; n++) rings[n].set(0, 0, -99, 0);
      arches.forEach((a, i) => foams[i].set(0, a.z, a.t - .25, 1)); foams[11].set(0, 40, 100, 0);
      const hi_ = last(M.harp, t); for (let i = 0; i < 8; i++) { const h = M.harp[hi_ - i]; if (h && h[0] > 64) pulses[i].set(h[0], clamp((h[1] - 48) / 38), h[2] * 1.3, 0); else pulses[i].set(-99, 0, 0, 0); }
      uWin.value = key(t, [[65, -.05], [87, .55], [110, .6]], lin);
      waterMat.uniforms.tRefl.value = eng.t.refl.texture; waterMat.uniforms.uSea.value.set(key(t, [[40, .06], [64, .045], [87, .055], [92, .075], [114, .06]]), .30, key(t, [[60, .4], [86, .3], [90, 3.], [114, 3.]]), .4); waterMat.uniforms.uDeep.value.set(.02 * day + .004, .075 * day + .008, .15 * day + .02);
      L.reflect = s[1] < 60 && s[4] < 150 ? 0 : null; water.visible = t > 26;
      const b = boatAt(t), b2 = boatAt(t + .2); boat.position.set(b[0], .02 + .05 * Math.sin(t * 1.1), b[2]); const lap = pulse(M.water, t, .9, e => e[1]); boat.rotation.set(.018 * Math.sin(t * .9) + .012 * lap, Math.atan2(b[0] - b2[0], b[2] - b2[2]), .035 * Math.sin(t * .62) + .04 * lap * Math.sin((t % 10) * 5)); boat.scale.setScalar(1.25); boat.visible = t > 38; trim(t);
      birds.visible = t > 28;

      // ---- lens
      L.exposure = key(t, [[0, .92], [16, 1.0], [21, 1.5], [25.1, 1.6], [25.5, 1.2], [34, .95], [43, .74], [57, .80], [66, 1.02], [78, 1.02], [86.8, 1.05], [90, .74], [108, .74], [114, .88]]); L.sat = key(t, [[25, 1.08], [27, 1.34], [32, 1.26], [38, 1.08]]); L.contrast = key(t, [[25, .22], [26.5, .44], [32, .40], [36, .30], [42, .54], [58, .44], [68, .46], [78, .46], [86.8, .22], [90, .55], [108, .55], [114, .30]]); L.bloom = key(t, [[0, .16], [21, .26], [26, .30], [40, .16], [64, .2], [90, .15]]); L.flash = [chord * .003, chord * .007, chord * .026];
      L.vig = .34; L.fade = [0, 0, 0, key(t, [[111.6, 0], [114.3, 1]])];
      return cams[c].t;     // shot id: a change means a cut
    },
  };
  return world;
}
