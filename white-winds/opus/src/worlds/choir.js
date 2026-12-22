// World 7 (13:25-14:36): Canopy Choir. Night on the sea of fog. Every voice that comes in grows a tree of light beside the
// white boat's way to the towers, until the crowns close to a vault. Each tree has a pitch and lights when the choir sings
// near it. With the second great phrase the lights let go and rise, day breaks, and they gather round the sun as a rose
// window, one ring per voice, while the moon and the Earth close over it again, as at the beginning.
import { THREE, G, material, FOG_DEFAULT_DENSITY } from '../engine.js';
import { STUCCO } from '../glsl.js';
import { M, env, key, path, windAt, clamp, lerp, smooth, rng } from '../music.js';
import { SUN, eclipse } from '../sky.js';
import { getSea, daylight, instanced, quadGeo, PUT, GLOW_FS, GLOW_BLEND } from './sea.js';
import { HUE, bayLamps, nightBay } from './balls.js';

const v = x => ({ value: x }), TAU = Math.PI * 2, V3 = (...a) => new THREE.Vector3(...a), V4 = (...a) => new THREE.Vector4(...a);
const T = { grow: 805.35, above: 815.2, trunk: 821.6, nave: 827.9, lift: 843.2 };

// ---------------- the avenue: two rows of seven trees that lead to the towers. u = distance from the towers, w = to the right
const C = [-14, 0], A = [.643, .766], B = [.766, -.643], U0 = 256, DU = 26, W0 = 20.5;
const at = (u, w, y) => [C[0] + u * A[0] + w * B[0], y, C[1] + u * A[1] + w * B[1]];
const BIRTH = [806.4, 807.4, 809.7, 810.3, 811.8, 812.4, 815.2, 818.8, 819.2, 821.6, 822.7, 824.8, 827.9, 829.0], NT = BIRTH.length;
const treeU = k => U0 - DU * (k >> 1), treeW = k => k & 1 ? W0 : -W0, turn = k => k * 2.1, size = k => .96 + .08 * ((k * 7) % 5) / 4;
const TRUNK = 30, LEN = 66;       // length along the wood from the water to the first fork, and to the last twig

// one tree as three things: tubes of wood, leaves, and the places where its lights hang. Five strands stand in the water, wind
// round each other up to the neck and part there; every limb then forks six times
function growTree() {
  const r = rng(812), wood = { c: [], n: [], a: [], ix: [] }, leaf = { c: [], d: [], k: [], ix: [] }, lamps = [], NS = 24;
  const EL = [0, .98, .80, .62, .46, .34, .26, .18], OUT = [0, 0, .40, .27, .23, .20, .19, .20], L = [TRUNK, 10.4, 7.6, 5.9, 4.6, 3.6, 2.7, 2.1], RAD = [1.0, .74, .55, .38, .26, .175, .12, .080], SIDES = [12, 12, 7, 6, 5, 4, 3, 3], SEG = [NS, 7, 4, 4, 3, 3, 2, 2], LEAVES = [0, 0, 0, 0, 7, 10, 14, 19];
  // p: points, rad: radius at each, s: length along the wood at each, lvl: number of forks so far, axis: the middle of the trunk, to tell inside from outside
  const tube = (p, rad, s, lvl, axis) => { const n = p.length, m = SIDES[lvl(0)], base = wood.c.length / 4; let X = V3(1, .2, .1); for (let i = 0; i < n; i++) { const d = p[Math.min(i + 1, n - 1)].clone().sub(p[Math.max(i - 1, 0)]).normalize(); X.addScaledVector(d, -X.dot(d)).normalize(); const Y = d.clone().cross(X), o = axis?.[i] ? p[i].clone().sub(axis[i]).setY(0).normalize() : null; for (let j = 0; j <= m; j++) { const a = j / m * TAU, N = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)); wood.c.push(p[i].x, p[i].y, p[i].z, s[i]); wood.n.push(N.x, N.y, N.z, rad(i)); wood.a.push(a, lvl(i), o ? N.dot(o) : 1); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) { const q = base + i * (m + 1) + j, w = q + m + 1; wood.ix.push(q, q + 1, w, q + 1, w + 1, w); } };
  // radius along a limb, f = 0 at its fork; the last step of each tube shrinks inside the limbs that go on from there
  const thick = (l, f) => lerp(RAD[l], RAD[l + 1] ?? .04, Math.max(0, f)) * (1 + .12 * Math.exp(-Math.abs(f) * 6));
  const walk = (pts, S, az, el, lvl) => { const n = SEG[lvl], len = L[lvl] * (.9 + .2 * r()); let q = pts[pts.length - 1]; for (let i = 0; i < n; i++) { el = lerp(el, EL[lvl], .5); az += (r() - .5) * .10; q = q.clone().add(V3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(len / n)); pts.push(q); S.push(S[S.length - 1] + len / n); } return [az, el]; };
  const fork = (pts, S, az, el, lvl) => { const q = pts[pts.length - 1], s = S[S.length - 1], n = SEG[lvl];
    if (lvl > 3) lamps.push([q.x, q.y - .2, q.z, s]);
    for (let i = 0, nl = LEAVES[lvl]; i < nl; i++) { const f = (i + r()) / nl, m = pts.length - 1 - n, j = Math.min(n - 1, Math.floor(f * n)), a = pts[m + j].clone().lerp(pts[m + j + 1], f * n - j), th = az + (r() - .5) * 3.4, e = -.35 + 1.2 * r(), sz = .36 + .44 * r(), seed = r(), b = leaf.c.length / 4, d = [Math.cos(th) * Math.cos(e), Math.sin(e), Math.sin(th) * Math.cos(e)]; for (const [x, y] of [[0, 0], [.42, -.30], [.42, .30], [1, 0]]) { leaf.c.push(a.x, a.y, a.z, lerp(S[m + j], S[m + j + 1], f * n - j)); leaf.d.push(...d, seed); leaf.k.push(x * sz, y * sz); } leaf.ix.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    if (lvl < 7) for (const g of [-1, 1]) { const m = pts.length - 2, p = [pts[m], q], t = [S[m], s], l = lvl + 1, [a, e] = walk(p, t, az + g * OUT[l] * (.85 + .3 * r()), el, l), k = p.length - 1; tube(p, i => i === k ? .02 : thick(l, (i - 1) / (k - 1)), t, () => l); fork(p, t, a, e, l); } };
  for (let k = 0; k < 5; k++) { const pts = [], S = [], ax = []; let a = 0; for (let i = 0; i <= NS; i++) { const y = -4 + (TRUNK + 4) * i / NS, u = Math.max(0, y) / TRUNK, x = .9 * Math.sin(u * 3.4), z = .8 * Math.sin(u * 2.6 + .7) - .5, rho = .98 + 3.3 * Math.exp(-Math.max(0, y + 1) / 2.7) + .55 * Math.exp((y - TRUNK) / 2.4); a = k * TAU / 5 + 1.15 * TAU * u + .16 * Math.sin(y * .45 + k * 2); ax.push(V3(x, y, z)); pts.push(V3(x + rho * Math.cos(a), y, z + rho * Math.sin(a))); S.push(y); }
    const [az, el] = walk(pts, S, a + .35, 1.3, 1); tube(pts, i => i < NS ? 1.02 - .2 * i / NS + .5 * Math.exp(-i / 3) : i === NS + 7 ? .02 : lerp(.82, RAD[2] * 1.12, (i - NS) / 6), S, i => clamp((i - NS) / 6), ax); fork(pts, S, az, el, 1); }
  const geo = (o, names) => { const g = new THREE.InstancedBufferGeometry(); for (const [k, n, size] of names) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(o[k]), size)); g.setIndex(o.ix); return g; };
  return { wood: geo(wood, [['c', 'aC', 4], ['n', 'aN', 4], ['a', 'aA', 3]]), leaf: geo(leaf, [['c', 'aC', 4], ['d', 'aD', 4], ['k', 'aK', 2]]), lamps };
}

// ---------------- shaders ----------------
const F0 = 800, FPS = 25, FN = 1950, ROWS = 16;
const TREE = /* glsl */`uniform sampler2D tE; uniform float uLift;
// how loud tree number row sang, lag seconds ago; row 14 is the whole choir
float sung(float row, float lag){ return textureLod(tE, vec2((uT-lag-${F0}.)*${FPS}./${FN}., (row+.5)/${ROWS}.), 0.).r; }
float front(float a){ return a <= 0. ? -8. : ${LEN}.*(1.-pow(1.-min(a/8.5, 1.), 2.3))*1.03-7.*exp(-a*3.); }
// folded like a closed umbrella while it grows, then open; swaying a little
vec3 place(vec3 c, vec4 iT, vec4 iB, float S){ float k = mix(.34, 1., smoothstep(${TRUNK}.-4., ${LEN}., S)), r = length(c.xz); if(c.y > ${TRUNK}.-6.){ float b = smoothstep(${TRUNK}.-6., ${TRUNK}., c.y); c.y += (1.-k)*r*.9*b; c.xz *= mix(1., k, b); } c.xz += vec2(sin(uT*.6+iB.w*6.+c.y*.03), cos(uT*.47+iB.w*9.))*c.y*c.y*.00022; float a = cos(iT.z), s = sin(iT.z); return vec3(iT.x+a*c.x-s*c.z, 0., iT.y+s*c.x+a*c.z)*vec3(1., 0., 1.)+vec3(0., c.y, 0.); }
const vec3 HUES[5] = vec3[5](vec3(1., .60, .18), vec3(1., .26, .42), vec3(.14, .80, .95), vec3(.56, .34, 1.), vec3(.30, 1., .55));
`;
const WOOD_VS = /* glsl */`in vec4 aC, aN; in vec3 aA; in vec4 iT, iB; out vec3 vW, vN; out vec4 vS; out float vIn; flat out vec4 vB; ${TREE}
void main(){ float S = front(uT-iB.x), s = aC.w; vec3 c = aC.xyz; float a = cos(iT.z), z = sin(iT.z), r = aN.w*smoothstep(0., 9., S-s+1.)*(.6+.4*smoothstep(0., 30., S-s)); vec3 n = vec3(a*aN.x-z*aN.z, aN.y, z*aN.x+a*aN.z); vW = place(c, iT, iB, S)*vec3(1., iT.w, 1.)+n*r*iT.w; vN = n; vS = vec4(s, aA.xy, S); vIn = aA.z; vB = iB; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const WOOD_FS = /* glsl */`in vec3 vW, vN; in vec4 vS; in float vIn; flat in vec4 vB; ${TREE}${STUCCO}
void main(){ float s = vS.x, lvl = vS.z; if(vW.y < uClip || s > vS.w) discard; vec3 n = normalize(vN), V = normalize(uCam-vW), hue = HUES[int(vB.y+.5)]; float cav = .5, st = .5, inner = smoothstep(.25, -.80, vIn);
  if(lvl < 2.5){ vec3 nn; stucco(vec3(vW.x*2.3, vW.y*.8, vW.z*2.3), n, nn, cav, st); vec3 tg = normalize(cross(vec3(0., 1., 0.), n)+1e-4); float gr = vS.y*7.+s*.5+cav*5.; float bark = sat(1.-lvl); n = normalize(nn+tg*.30*cos(gr)*bark); cav = mix(cav, cav*.6+.4*(.5+.5*sin(gr)), bark); }
  float e = sung(vB.z, (${LEN}.-s)/30.), all = sung(14., (${LEN}.-s)/30.), age = uT-vB.x, up = smoothstep(0., ${TRUNK}., s), rim = pow(1.-sat(dot(n, V)), 3.);
  vec3 alb = mix(vec3(.74, .71, .70), vec3(.95, .94, .93), st)*mix(.55, 1.12, cav), amb = mix(uGndCol, mix(uHorCol, uSkyCol, .55), n.y*.5+.5);
  float sh = mix(.30, 1., smoothstep(${LEN}.-26., ${LEN}., s)), ao = mix(1., .22, inner); vec3 col = alb*ao*(amb*mix(.55, 1., sh)+uSunCol*(max(dot(n, uSunDir), 0.)*sh*.9+.10));
  // light from the crown falls on the shoulders of the wood, light from the water comes up from below
  vec3 glow = mix(hue, vec3(1., .92, .84), .30)*uLift; col += alb*ao*glow*((.10+e*.70+all*.16)*mix(.35, 1.25, up)*sat(.42+.75*n.y)+(.16+e*.35)*exp(-max(s, 0.)*.16)*sat(.6-.5*n.y))+hue*rim*uLift*(.05+e*.30);
  // light wells up between the strands of the trunk, and runs in a thread along each limb where the voice passes
  float fl = .72+.28*textureLod(tNoise, vec3(vW.x*.05, vW.y*.045+uT*.12, vW.z*.05), 0.).r*2., q = abs(fract((vS.y-s*.42)/6.2831853+.5)-.5)*2., th = exp(-q*q*46.)*smoothstep(.5, 1., lvl)*step(lvl, 3.5); col += mix(hue, vec3(1., .95, .88), .22)*uLift*(inner*inner*(.55+e*3.4+all*.7)*fl+th*(.10+e*2.6+all*.4));
  // the growing tip glows
  col += mix(hue, vec3(1., .95, .85), .5)*(exp(-(vS.w-s)*.30)*3.6*smoothstep(9., 5., age)+exp(-age*.7)*.22);
  oC = vec4(anaFog(col, vW), 1.); }`;
const LEAF_VS = /* glsl */`in vec4 aC, aD; in vec2 aK; in vec4 iT, iB; out vec3 vW, vN; out vec4 vL; flat out vec4 vB; ${TREE}
void main(){ float S = front(uT-iB.x), s = aC.w, g = smoothstep(0., 5., S-s); vec3 c = place(aC.xyz, iT, iB, S)*vec3(1., iT.w, 1.); g *= smoothstep(2., 11., distance(c, uCam)); float a = iT.z+sin(uT*1.3+aD.w*50.)*.25, ca = cos(a), sa = sin(a); vec3 d = normalize(vec3(ca*aD.x-sa*aD.z, aD.y+.16*sin(uT*1.9+aD.w*90.), sa*aD.x+ca*aD.z)), t = normalize(cross(d, vec3(.05, 1., .02))), n = cross(t, d); vW = c+(d*aK.x+t*aK.y+n*abs(aK.y)*.45)*g*iT.w*1.25; vN = normalize(n-t*sign(aK.y)*.5); vL = vec4(s, aD.w, aK.x, g); vB = iB; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const LEAF_FS = /* glsl */`in vec3 vW, vN; in vec4 vL; flat in vec4 vB; ${TREE}
void main(){ if(vW.y < uClip || vL.w < .02) discard; vec3 n = normalize(vN), hue = HUES[int(vB.y+.5)]; float h = vL.y, lag = h*.35, e = sung(vB.z, lag), all = sung(14., lag); vec3 alb = mix(hue*hue, vec3(.95, .93, .90), .20+.25*h), amb = mix(uGndCol, mix(uHorCol, uSkyCol, .55), n.y*.5+.5); float d = dot(n, uSunDir);
  vec3 col = alb*(amb*.85+uSunCol*(max(d, 0.)*.55+max(-d, 0.)*.45+.10)); float pick = smoothstep(.55, 1., fract(h*7.3)); col += mix(hue, vec3(1., .94, .84), .12+.35*pick)*uLift*(.10+e*(.55+2.2*pick)+all*(.12+.9*pick*step(.6, fract(h*13.7)))+1.6*exp(-(uT-vB.x-6.)*(uT-vB.x-6.)*.35))*(.55+.45*vL.z);
  oC = vec4(anaFog(col, vW), 1.); }`;
// the lights: they hang in the crowns, let go one after another, and find their place in the rose window round the sun
const LIGHT_VS = /* glsl */`in vec4 iP, iQ, iR, iC; uniform mat3 uRose; uniform vec2 uTurn; ${TREE}
void main(){ float row = iQ.x, born = iQ.y, h = iQ.z, a = uT-iQ.w; vec3 p = iP.xyz; float near = smoothstep(0., 4., front(uT-born)-iP.w), age = uT-born;
  p.xz += vec2(sin(uT*.6+h*6.), cos(uT*.5+h*9.))*.5; float e = sung(row, h*.3), all = sung(14., h*.25), b = uLift*near*(.16+e*2.6+all*.7*step(.5, fract(h*5.1))), s = .85;
  if(a > 0.){ p += vec3(sin(uT*.7+h*40.)*1.6*sat(a*.2), a*2.2+a*a*.30, cos(uT*.61+h*71.)*1.6*sat(a*.2)); float k = clamp((uT-iR.w+8.5)/8.5, 0., 1.); k = k*k*(3.-2.*k); float q = iR.y+(iR.z > .5 ? uTurn.y : uTurn.x); vec3 to = uCam+uRose*vec3(sin(iR.x)*cos(q), sin(iR.x)*sin(q), cos(iR.x))*800.; p = mix(p, to, k*k*k*k*k); s = mix(s, 3.7, k*k*k);
    float there = uT-iR.w, last = iC.w-uT; b = mix(b+.9*exp(-a*1.2)+.22, (there > 0. ? .42+2.4*exp(-there*1.6)+all*1.5+sung(14., iR.x*3.)*.8 : .5)*smoothstep(-.2, 1.4, last)*(.85+.15*sin(uT*3.+h*60.)), smoothstep(.5, .95, k)); }
  put(p, iC.rgb*b, s*(.9+.4*h)); }`;

// between the lights the window fills with coloured glass, pane by pane as the voices come in. r, a: degrees from the sun, angle round it
const PANE_VS = `out vec3 vW; uniform mat3 uRose; void main(){ vW = uCam+uRose*vec3(position.xy*420., 800.); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const PANE_FS = /* glsl */`in vec3 vW; uniform mat3 uRose; uniform vec2 uTurn; ${TREE}
float glass(vec2 p, float id){ float a = textureLod(tNoise, vec3(p*.075, id*.371), 0.).r, b = textureLod(tNoise, vec3(p*.31, id*.173+uT*.01), 0.).g; return (.30+2.8*a*b)*(.70+.65*hash11(id*3.1+1.)); }
float pane(float t0, float t1, float r){ float a = uT-t0, w = sung(14., .2+r*.05); return a <= 0. ? 0. : smoothstep(0., .5, a)*(.16+1.1*exp(-a*1.1)+w*1.5)*smoothstep(0., 1.6, t1-uT); }
void main(){ vec3 d = normalize(vW-uCam)*uRose; float r = degrees(acos(clamp(d.z, -1., 1.))), a = atan(d.y, d.x); vec3 c = vec3(0.); if(r > 28.) discard;
  float a0 = a-uTurn.x, a1 = a-uTurn.y; const float S5 = .6283185, S20 = .3141593;
  { float i = floor(a0/S5+.5), b = a0-i*S5, x = r*cos(b)-8.5, y = r*sin(b), k = x/6.4; if(k > 0. && k < 1.){ float w = 2.15*sin(PI*pow(k, .8)); c += mix(vec3(1., .10, .26), vec3(1., .42, .16), k)*smoothstep(0., .22, w-abs(y))*(1.-.55*smoothstep(.10, .0, abs(abs(y)-w*.45)-.01))*(1.-.6*smoothstep(.09, .0, abs(y)))*glass(vec2(x, y), i+sign(y)*.3)*(.6+.7*k)*pane(859.6, 875., r); } }
  { float i = floor(a1/S5), b = a1-(i+.5)*S5; vec2 q = vec2(r*cos(b)-18.7, r*sin(b)); float l = length(q); c += (l < 1.05 ? vec3(1., .56, .14)*1.3 : vec3(.03, .50, .85))*smoothstep(2.25, 2.0, l)*(.25+.75*smoothstep(.0, .12, abs(l-1.05)))*glass(q, i+20.)*pane(861.9, 873.6, r);
    i = floor(a1/S5+.5); b = a1-i*S5; q = vec2(r*cos(b)-18.7, r*sin(b)); q = abs(q); if(q.y > q.x) q = q.yx; l = length(q-vec2(.72, 0.)); c += vec3(1., .30, .42)*smoothstep(.58, .42, l)*glass(q, i+40.)*pane(862.5, 873.4, r); }
  { float i = floor(a0/S20), b = a0-(i+.5)*S20; vec2 q = vec2(r*cos(b)-24.2, r*sin(b)); float l = length(q); c += mix(vec3(.30, .10, 1.), vec3(.75, .20, 1.), hash11(i+7.))*smoothstep(1.75, 1.5, l)*glass(q, i+60.)*pane(864., 871.4, r); }
  // the ground between the panes: deep blue, with thin leading
  float lead = smoothstep(.0, .10, abs(fract((r > 21.9 ? a0 : a1)/S20*.5+.5)-.5)*r*.6283-.05), band = r < 15.7 ? smoothstep(7.6, 7.9, r)*pane(860.4, 874.4, r) : r < 21.9 ? pane(863.3, 872.6, r) : smoothstep(26.6, 26.4, r)*pane(865.2, 870.4, r); c += vec3(.02, .05, .30)*band*lead*glass(vec2(a*9., r), 3.)*(1.-sat(max(c.r, max(c.g, c.b))*9.));
  oC = vec4(c*uLift*mix(.95, .60, r/28.), 1.); }`;

// the fog between the trees is lit by the nearest four of them. Seen from above, the noise is bent a little, or its repetition would show in the distance
const WARM = new THREE.Vector3(1, .86, .92);
const FOG = /* glsl */`uniform vec4 uAv; uniform vec2 uAx; uniform vec3 uTL[${NT}]; uniform float uAbove;
${FOG_DEFAULT_DENSITY.slice(0, FOG_DEFAULT_DENSITY.indexOf('vec3 ambient')).replace('q += uWind;', 'if(uAbove > .5) q.xz += .42*sin(q.zx*vec2(1.3, 1.1)+vec2(0., 2.))+.18*sin(q.xz*vec2(2.9, 2.3)+1.); q += uWind;')}
vec3 ambient(vec3 p){ vec3 a = mix(uGndCol, uSkyCol, sat(.5+.5*(p.y-uF0.y+uF0.z)/uF0.z))*uAmb; vec2 q = p.xz-uAv.xy; float f = (uAv.z-dot(q, uAx))/uAv.w, w = q.x*uAx.y-q.y*uAx.x; float dw = abs(w)-${W0}; if(f < -2. || f > 9. || abs(dw) > 34.) return a; int side = w > 0. ? 1 : 0;
  for(int i=0;i<2;i++){ float k = floor(f)+float(i); if(k < 0. || k > 6.) continue; float du = (f-k)*uAv.w; float d2 = du*du+dw*dw; a += uTL[int(k)*2+side]*mix(exp(-d2*.0065), .62*exp(-d2*.0016)/(1.+d2*.012), uAbove); } return a; }`;

export async function makeChoir() {
  const sea = await getSea(), P = sea.parts, { scene, glow } = sea, rnd = rng(876), bays = bayLamps(P), own = [];

  // ---------------- how loud each tree sings: the choir's melody spread over fourteen pitches, with a slow decay
  const E = new Uint8Array(FN * ROWS), H = M.choir, NOTE = k => 48 + 2.35 * k;
  for (let k = 0; k < NT; k++) { let e = 0; for (let f = 0; f < FN; f++) { const m = H.midi[f] ?? 0, a = m ? Math.sqrt(H.amp[f]) * Math.exp(-(((m - NOTE(k)) / 3.1) ** 2)) : 0; e = Math.max(e * .966, e + (a - e) * .30); E[k * FN + f] = clamp(e) * 255; } }
  { let e = 0; for (let f = 0; f < FN; f++) { const t = F0 + f / FPS, a = clamp(env('level', t) * 1.25) ** 1.2; e = Math.max(e * .955, e + (a - e) * .4); E[14 * FN + f] = clamp(e) * 255; } }
  const tE = new THREE.DataTexture(E, FN, ROWS, THREE.RedFormat, THREE.UnsignedByteType); tE.minFilter = tE.magFilter = THREE.LinearFilter; tE.unpackAlignment = 1; tE.needsUpdate = true;
  const sung = (k, t) => { const f = clamp((t - F0) * FPS, 0, FN - 2), i = Math.floor(f); return lerp(E[k * FN + i], E[k * FN + i + 1], f - i) / 255; };

  const U = { uNF: P.NF, tDepth: G.tDepth, tE: v(tE), uLift: v(1), uRose: v(new THREE.Matrix3()), uTurn: v(new THREE.Vector2()) };
  const tree = growTree(), iT = [], iB = []; for (let k = 0; k < NT; k++) { const p = at(treeU(k), treeW(k), 0); iT.push(p[0], p[2], turn(k), size(k)); iB.push(BIRTH[k], k % 5, k, rnd()); }
  for (const [g, vs, fs] of [[tree.wood, WOOD_VS, WOOD_FS], [tree.leaf, LEAF_VS, LEAF_FS]]) {
    g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(iT), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(iB), 4)); g.instanceCount = NT;
    const m = new THREE.Mesh(g, material(vs, fs, U, { side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m); own.push(m);
  }

  // ---------------- the rose window: [angle from the sun, angle round it, turns with, colour, time it is complete, time it goes out]
  const D = Math.PI / 180, W = [1, .90, .74], hue = (k, m) => HUE[k].map((x, i) => lerp(x, W[i], m)), rose = [];
  const ring = (deg, n, w, c, t0, t1) => { for (let i = 0; i < n; i++) rose.push([deg * D, i / n * TAU, w, c, t0, t1]); };
  const local = (deg, phi, x, y, w, c, t0, t1) => { const r = Math.hypot(deg + x, y); rose.push([r * D, phi + Math.atan2(y, deg + x), w, c, t0, t1]); };       // x outward, y sideways, in degrees
  ring(7.6, 110, 0, hue(0, .35), 858.1, 876);
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) for (let j = 0; j < 25; j++) { const k = (j + .5) / 25; local(8.5, i * TAU / 10, 6.4 * k, s * 2.15 * Math.sin(Math.PI * k ** .8), 0, hue(1, .22), 859.4 + .5 * k, 875 + .4 * (1 - k)); }
  ring(15.7, 210, 0, hue(0, .4), 860.2, 874.4);
  for (let i = 0; i < 10; i++) { const a = (i + .5) * TAU / 10; for (let j = 0; j < 38; j++) local(18.7, a, 2.25 * Math.cos(j / 38 * TAU), 2.25 * Math.sin(j / 38 * TAU), 1, hue(2, .2), 861.75, 873.6); for (let j = 0; j < 15; j++) local(18.7, a, 1.05 * Math.cos(j / 15 * TAU), 1.05 * Math.sin(j / 15 * TAU), 1, hue(0, .3), 862.2, 873.4); for (let j = 0; j < 32; j++) { const m = Math.floor(j / 8) * TAU / 4, q = m + (j % 8 - 3.5) / 8 * TAU * .72; local(18.7, i * TAU / 10, .72 * Math.cos(m) + .58 * Math.cos(q), .72 * Math.sin(m) + .58 * Math.sin(q), 1, hue(1, .5), 862.4, 873.4); } }
  ring(21.9, 300, 1, hue(0, .4), 863.15, 872.6);
  for (let i = 0; i < 20; i++) for (let j = 0; j < 25; j++) local(24.2, (i + .5) * TAU / 20, 1.75 * Math.cos(j / 25 * TAU), 1.75 * Math.sin(j / 25 * TAU), 0, hue(3, .22), 863.8, 871.4);
  ring(26.6, 340, 1, hue(0, .45), 865.1, 870.4); ring(27.5, 360, 0, hue(4, .3), 865.5, 869.6);
  for (let i = 0; i < 40; i++) for (let j = 0; j < 13; j++) local(28.8, i * TAU / 40, j * 1.05 + .3 * (i % 2), 0, 1, hue(i % 5, .3), 866.1 + j * .05, 868.6 - j * .1);

  // each of them starts as a light in a crown, or as one that drifts over the water
  const iP = [], iQ = [], iR = [], iC = [], order = rose.map((_, i) => i).sort(() => rnd() - .5), NL = rose.length, hang = [];
  for (let k = 0; k < NT; k++) for (const [x, y, z, s] of tree.lamps) if (rnd() < .55) { const a = turn(k), c = Math.cos(a), d = Math.sin(a), p = at(treeU(k), treeW(k), 0); hang.push([p[0] + c * x - d * z, y * size(k), p[2] + d * x + c * z, s, k]); }
  hang.sort(() => rnd() - .5);
  order.forEach((o, i) => {
    const [th, ph, w, c, t0, t1] = rose[o], h = i < hang.length * .999 ? hang[i] : null, seed = rnd();
    if (h) { iP.push(h[0], h[1], h[2], h[3]); iQ.push(h[4], BIRTH[h[4]], seed, T.lift + .1 + 2.2 * seed + 6.4 * rnd() ** 1.6); } else { const u = 40 + 260 * rnd(), q = (rnd() - .5) * 190, p = at(u, q, .5 + 5 * rnd() * rnd()); iP.push(p[0], p[1], p[2], -9); iQ.push(14, 806 + 20 * rnd(), seed, T.lift + 1 + 9 * rnd()); }
    iR.push(th, ph, w, t0); iC.push(...c, t1);
  });
  for (const [s, extra] of [[glow, 0], [scene, 1]]) {      // once as soft sprites, once for the mirror in the water
    const m = new THREE.Mesh(instanced(quadGeo(), { iP: [4, iP], iQ: [4, iQ], iR: [4, iR], iC: [4, iC] }, NL), material(PUT + LIGHT_VS, extra ? `in vec2 vQ; in vec4 vC; in float vZ; void main(){ float r = dot(vQ, vQ); if(r > 1.) discard; oC = vec4(vC.rgb*(exp(-r*5.)*.55+exp(-r*38.)*1.6)*(1.-r), 1.); }` : GLOW_FS, U, { ...GLOW_BLEND })); m.frustumCulled = false; s.add(m); own.push(m); if (extra) { m.renderOrder = 110; U.mirror = m; }
  }
  const lantern = v(V4()); { const m = new THREE.Mesh(instanced(quadGeo(), {}, 1), material(PUT + 'uniform vec4 uAt; void main(){ put(uAt.xyz, vec3(1., .72, .38)*uAt.w*1.5, 1.5); }', GLOW_FS, { ...U, uAt: lantern }, { ...GLOW_BLEND })); m.frustumCulled = false; glow.add(m); own.push(m); }
  { const m = new THREE.Mesh(quadGeo(), material(PANE_VS, PANE_FS, U, { ...GLOW_BLEND, side: THREE.DoubleSide })); m.frustumCulled = false; glow.add(m); own.push(m); U.panes = m; }
  const { mirror, panes } = U; delete U.mirror; delete U.panes; sea.guests.push(...own);

  // ---------------- camera ----------------
  const boatU = t => key(t, [[805, 262], [828, 214], [843, 158], [876, 120]], k => k), SUNEL = Math.asin(SUN.y) / D, SUNAZ = Math.atan2(SUN.x * B[0] + SUN.z * B[1], -(SUN.x * A[0] + SUN.z * A[1])) / D;
  const shots = [
    { t: 0, f: t => path(t, [[805.35, at(292, 3.0, 2.3), at(150, -2, 30), 52], [808, at(289, 2.6, 2.4), at(170, -5, 34), 54], [811.5, at(283, 1.5, 2.8), at(150, 0, 36), 58], [815.2, at(275, 0, 3.4), at(130, 0, 34), 60]], true) },
    { t: T.above, f: t => path(t, [[815.2, at(112, -70, 74), at(212, 8, 24), 52], [821.6, at(96, -46, 88), at(190, 8, 18), 54]], true) },
    { t: T.trunk, f: t => path(t, [[821.6, at(163, 5.5, 1.6), at(152, 20, 3), 66], [823, at(162.5, 5, 1.7), at(152, 20, 17), 68], [825, at(161.5, 4, 2.0), at(150, 17, 36), 70], [827.9, at(160, 3, 2.6), at(144, 9, 48), 72]], true) },
    // down the nave while the eye goes up into the vault, through the gap between four crowns into the morning, and on to the sun
    { t: T.nave, f: t => { const k0 = [0, 0, 0], p = path(t, [[827.9, at(240, 0, 3), k0, 60], [833, at(226, 0, 4.2), k0, 62], [838, at(208, .3, 5.6), k0, 66], [843.2, at(192, 0, 7), k0, 70], [847.6, at(191, 0, 21), k0, 64], [851, at(190, 0, 56), k0, 55], [855, at(188, 0, 73), k0, 54], [860, at(186, 0, 86), k0, 57], [876, at(182, 0, 124), k0, 60]], true);
      const [az, el] = path(t, [[827.9, [0, 9, 0], k0, 0], [833, [0, 17, 0], k0, 0], [838, [0, 42, 0], k0, 0], [842.6, [0, 79, 0], k0, 0], [845.6, [0, 74, 0], k0, 0], [850, [0, 15, 0], k0, 0], [853.4, [0, 2, 0], k0, 0], [857, [0, 2, 0], k0, 0]]).map((x, i) => i < 2 ? lerp(x, [SUNAZ, SUNEL][i], smooth(854.4, 862.8, t)) : x);
      const c = Math.cos(el * D), x = Math.sin(az * D) * c, z = Math.cos(az * D) * c; return [p[0], p[1], p[2], p[0] - z * A[0] + x * B[0], p[1] + Math.sin(el * D), p[2] - z * A[1] + x * B[1], p[6], lerp(0, -.16, smooth(858, 876, t))]; } },
  ];
  { const X = V3(0, 1, 0).cross(SUN).normalize(), Y = SUN.clone().cross(X); U.uRose.value.set(X.x, Y.x, SUN.x, X.y, Y.y, SUN.y, X.z, Y.z, SUN.z); }
  const K2 = [[840, [-9, 13, 0], [0, 0, 0], 0], [854, [-5.4, 7.8, 0], [0, 0, 0], 0], [861.7, [-1.6, 3.4, 0], [0, 0, 0], 0], [876, [.2, -.3, 0], [0, 0, 0], 0]];
  const fogU = { uAv: v(V4(C[0], C[1], U0, DU)), uAx: v(new THREE.Vector2(...A)), uTL: v(Array.from({ length: NT }, () => V3())), uAbove: v(0) };

  return {
    scene, glow, name: 'choir', beforeReflect() { P.water.visible = false; mirror.visible = true; }, afterReflect() { P.water.visible = true; mirror.visible = false; },
    update(t, eng) {
      if (P.sky.parent !== scene) scene.add(P.sky);
      for (const g of sea.guests) g.visible = own.includes(g); for (const g of P.own) g.visible = false; mirror.visible = false; bays.mesh.visible = true;
      const K = eng.look, w = windAt(t); let c = 0; while (c < shots.length - 1 && t >= shots[c + 1].t) c++; const s = shots[c].f(t);
      const dr = .0016; eng.setCam([s[0], Math.max(.8, s[1]), s[2]], [s[3], s[4], s[5]], s[6], (s[7] ?? 0) + dr * 3 * Math.sin(t * .41), .3, 5000); eng.cam.rotateX(dr * Math.sin(t * .53 + 1)); eng.cam.rotateY(dr * Math.sin(t * .37)); eng.cam.updateMatrixWorld();

      // ---- night, a short morning, and the eclipse
      const day = key(t, [[805, .040], [843.2, .034], [847, .13], [851, .40], [855, .56], [857.5, .54], [860, .30], [861.7, .04], [864, .018], [876, .014]]), du = key(t, [[805, 1], [847, 1], [853, .30], [858, .25], [861.7, 1]]), warm = key(t, [[843, .8], [850, .40], [856, .1]]), sun = key(t, [[845.5, 0], [851, .42], [855.5, .85], [858, .75], [861.6, 0]]);
      const { top, mid, nf } = daylight(day, du, warm, sun), night = 1 - smooth(845, 852, t), e = t > 843 ? eclipse(t, K2) : null; { const n = 1 - smooth(843, 848, t); G.uSunCol.value.lerp(V3(.05, .08, .16), n); }
      P.sky.userData.update(t, { top: nf(top), mid: nf(mid), light: day, bank: [1, smooth(847, 852, t) * (1 - smooth(859, 861, t))], eclipse: e, corona: smooth(860.6, 862, t) * (1 - smooth(872.5, 875.6, t)), glare: f => f <= 0 ? 0 : Math.min(1.5, .55 * Math.pow(f, .28)) * smooth(846, 852, t), cloud: [key(t, [[805, .08], [846, .08], [852, .75], [857, .5], [862, .05]]), .45, 1, .27], drift: [w.sum * .010 + t * .0012, w.sum * .004 + t * .0006], burst: [0, 0, key(t, [[805, .55], [858, .55], [862, .30], [870, .30], [875, 0]]), 1 - smooth(846, 851, t)] });

      // ---- the towers keep their lanterns until the morning
      const lamps = .9 * night + .12; G.uLampCol.value.setScalar(lamps); bays.uLamp.value = lamps * .9; P.uLit.value = bays.tex; P.uWin.value = .85 * night; { const d = bays.tex.image.data; if (d[0] !== 700) { for (let k = 0; k < 3; k++) for (let i = 0; i < 256; i++) d.set([700, ...nightBay(k, i)], (k * 256 + i) * 4); bays.tex.needsUpdate = true; } } for (const p of P.pulses) p.set(-99, 0, 0, 0);

      // ---- trees
      U.uLift.value = key(t, [[805, 1], [841, 1], [843.2, .7], [843.45, 2.3], [846.5, 1.25], [853, .42], [861, .5], [876, .45]]); U.uTurn.value.set(.018 * (t - 860), -.026 * (t - 860));
      fogU.uTL.value.forEach((x, k) => { const a = t - BIRTH[k], g = a > 0 ? (.045 + .32 * sung(k, t) + .06 * sung(14, t) + .60 * Math.exp(-a * .55) * smooth(0, .25, a)) * night * (c === 1 ? 3.8 : 1) : 0; x.set(...HUE[k % 5]).lerp(WARM, c === 1 ? .22 : 0).multiplyScalar(g); }); fogU.uAbove.value = c === 1 ? 1 : 0;

      // ---- water, boat, fog
      const wind = [w.sum * .006 + t * .0046, -t * .0011, t * .0024 + w.sum * .002], [fd, ft, fk, hz] = t < T.above ? [lerp(.050, .018, smooth(805.3, 808.5, t)), 5.5, 5.5, lerp(.012, .0011, smooth(805.3, 808.6, t))] : c === 1 ? [.050, 26, 24, .0006] : c === 2 ? [.016, 4.6, 4.6, .0010] : [lerp(.016, .060, smooth(846, 851, t)), lerp(4.6, 46, smooth(846, 852, t)), lerp(4.6, 44, smooth(846, 852, t)), lerp(.0010, .00035, smooth(847, 851, t))];
      K.fog = { layer: [fd, ft, fk, c === 1 ? 2.6 : lerp(1.35, 2.7, smooth(846, 851, t))], noise: [c === 1 ? .0060 : c > 2 && t > 846 ? .0050 : .0105, .30, 9000, 0], haze: [hz, 60, .62, c === 1 ? 6 : lerp(.5, 8, smooth(847, 851, t))], light: [c === 1 ? 2.6 : lerp(.7, 1, smooth(847, 851, t)), key(t, [[805.3, .5], [808.5, .9], [846, .9], [851, .42]]) * (c === 1 ? .8 : 1), 1, 3], tint: [.62, .92, 1.5].map(x => lerp(1, x, smooth(847, 851, t))), wind }; K.fogSteps = 40; K.fogDens = FOG; K.fogU = fogU;
      eng.shadow(scene, 'seaB', V3(-10, 34, 52), 168); G.uAna.value.set(fd * .32 + .0010, ft * .55, Math.max(4, fk * .45), 0); { const h = G.uHorCol.value; G.uAnaCol.value.set(h.x * .9, h.y * .9, h.z * .92, .22); }
      let n = 0; for (let k = 0; k < NT; k++) { const a = t - BIRTH[k]; if (a > 0 && a < 15) { const p = at(treeU(k), treeW(k), 0); P.rings[n++].set(p[0], p[2], BIRTH[k] - .1, 1.6); if (n < 28) P.rings[n++].set(p[0], p[2], BIRTH[k] + .9, 1.0); } }
      const bu = boatU(t), bp = at(bu, 0, 0); for (let i = 0; i < 6 && n < 28; i++) { const q = Math.floor(t / 1.9) - i, a = q * 1.9, z = at(boatU(a), 0, 0); P.rings[n++].set(z[0], z[2], a, .45); } for (; n < 28; n++) P.rings[n].set(0, 0, -99, 0); P.foams.forEach(f => f.set(0, 0, -99, 0));
      P.waterMat.uniforms.tRefl.value = eng.t.refl.texture; P.waterMat.uniforms.uSea.value.set(.045, .26, 1.2, .2); P.waterMat.uniforms.uDeep.value.set(.02 * day + .003, .075 * day + .008, .15 * day + .020);
      K.reflect = t < 851 ? 0 : null; P.water.visible = true; P.boat.visible = true; P.trim(t); P.boat.scale.setScalar(1.3); P.boat.position.set(bp[0], .05 * Math.sin(t), bp[2]); P.boat.rotation.set(.014 * Math.sin(t * .9), Math.atan2(A[0], A[1]) + .02 * Math.sin(t * .3), .025 * Math.sin(t * .62)); P.birds.visible = t > 849 && t < 861; panes.visible = t > 859;
      { const L = P.balls, k0 = clamp(Math.floor((U0 - bu) / DU), 0, 5) * 2; L.uBP.value[0].set(bp[0] - A[0] * -2.6, 4.2, bp[2] - A[1] * -2.6, .10); L.uBC.value[0].set(2.6, 1.7, .85).multiplyScalar(night); lantern.value.set(bp[0], 9.4, bp[2], night); for (let i = 1; i < 5; i++) { const k = k0 + i - 1, p = at(treeU(k), treeW(k), 9), g = night * smooth(0, 3, t - BIRTH[k]) * (.5 + 2.6 * sung(k, t)); L.uBP.value[i].set(...p, .012); L.uBC.value[i].set(...HUE[k % 5]).multiplyScalar(g * 2.2); } }

      // ---- lens
      K.exposure = key(t, [[805, 1.45], [843, 1.45], [848, 1.2], [852, .84], [858, .88], [862, 1.35], [876, 1.35]]); K.sat = 1.1; K.contrast = key(t, [[847, .26], [851, .38], [858, .36], [862, .26]]); K.bloom = key(t, [[805, .32], [846, .32], [851, .12], [858, .14], [863, .34]]); K.vig = .36;
      if (t < 806) { const f = Math.exp(-(t - 805.35) * 4) * .06; K.flash = [f, f, f * 1.4]; }
      if (t > 846 && t < 853) K.dof = [48, .7 * smooth(846, 848, t) * smooth(852, 850.7, t), 12];
      return shots[c].t;
    },
  };
}
