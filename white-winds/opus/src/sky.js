// Sky dome with the double eclipse: sun, corona, moon, Earth, stars, wind-blown cloud.
import { THREE, G, material, loadTex } from './engine.js';
import { path, clamp, smooth, windAt } from './music.js';

export const SUN = new THREE.Vector3(-.6486, .7314, -.2108).normalize();
const RS = 3.4, RM = 3.15, RE = 5.6;                       // apparent radii in degrees
// positions along / across the line the two bodies travel. Solved so the sun is fully covered from 21.0 s
// and the first bead of light escapes at 25.2 s, the instant of the great chord.
const K = [[0, [-6.55, 9.0, 0], [0, 0, 0], 0], [12, [-4.1, 6.0, 0], [0, 0, 0], 0], [21, [-1.6, 3.4, 0], [0, 0, 0], 0], [25.2, [1.76, -3.32, 0], [0, 0, 0], 0], [33, [5.6, -10.5, 0], [0, 0, 0], 0], [60, [13, -24, 0], [0, 0, 0], 0]];
const PM = .35, PE = -.5;
const NS = 12000, S = []; for (let i = 0; i < NS; i++) { const r = RS * Math.sqrt((i + .5) / NS), a = i * 2.399963; S.push([r * Math.cos(a), r * Math.sin(a)]); }
export function eclipse(t, K_ = K) {
  const [am, ae] = path(t, K_, true); const b = [[0, 0, 0], [0, 0, 0]];
  for (const [a, p] of S) { if ((a - am) ** 2 + (p - PM) ** 2 < RM * RM || (a - ae) ** 2 + (p - PE) ** 2 < RE * RE) continue; const s = b[p > 0 ? 0 : 1]; s[0]++; s[1] += a; s[2] += p; }
  const e = b.map(([n, x, y]) => [n ? x / n : 0, n ? y / n : 0, n / S.length]);
  return { am, ae, frac: e[0][2] + e[1][2], beads: e };
}

export const STARS = /* glsl */`float stars(vec3 d, float s, float th){ vec3 a = abs(d); vec2 uv; float f; if(a.x>a.y&&a.x>a.z){ uv = d.yz/a.x; f = 1.+step(0.,d.x); } else if(a.y>a.z){ uv = d.xz/a.y; f = 3.+step(0.,d.y); } else { uv = d.xy/a.z; f = 5.+step(0.,d.z); }
  uv *= s; vec2 id = floor(uv); vec2 h = hash22(id+f*71.); float m = hash12(id*1.7+f*13.); vec2 q = fract(uv)-.2-.6*h; float r = length(q)*(1920./uRes.x+.0); float tw = .75+.25*sin(uT*(2.+4.*h.x)+h.y*40.); float b = step(th, m)*pow((m-th)/(1.-th), 3.); return b*tw*smoothstep(.055, .0, r)*3.; }`;
// clouds of coloured gas along the milky way, as seen from the planets
export const NEBULA = /* glsl */`vec3 nebula(vec3 d, float k_){ vec3 q = d*.42+vec3(.13, .31, .72); float w = textureLod(tNoise, q*.8, 0.).r, a = textureLod(tNoise, q*1.1+(w-.5)*.30, 0.).r, b = textureLod(tNoise, q*2.7+(a-.5)*.25, 0.).g, c = textureLod(tNoise, q*7.3+(b-.5)*.12, 0.).g;
  float m = dot(d, vec3(.33, .77, -.55)), band = exp(-m*m*7.), g = smoothstep(.40, .80, a*.55+b*.28+c*.17+band*.16); vec3 k = mix(vec3(.05, .11, .46), vec3(.40, .17, .58), smoothstep(.38, .62, w)); k = mix(k, vec3(.10, .44, .62), smoothstep(.52, .72, textureLod(tNoise, q*1.7+.4, 0.).g)*.7);
  float lane = smoothstep(.50, .72, textureLod(tNoise, q*1.9+vec3(.5, .1, .2)+(b-.5)*.2, 0.).r)*band; return (vec3(.008, .013, .040)+vec3(.010, .015, .052)*band+(k*g*g*(.18+.55*band)+vec3(.9, .72, .82)*pow(g, 5.)*band*.16)*k_)*(1.-.72*lane*k_); }`;
export const DOME_VS = `out vec3 vD; void main(){ vec4 p = viewMatrix*vec4(position*1000.+cameraPosition, 1.); vD = position; gl_Position = (projectionMatrix*p).xyww; gl_Position.z = gl_Position.w*.9999999; }`;
const fs = /* glsl */`
in vec3 vD; uniform sampler2D tMoon, tEarth; uniform vec3 uTop, uMid; uniform vec4 uBody; uniform vec4 uBead0, uBead1; uniform vec4 uEcl; uniform vec4 uCloud; uniform vec2 uDrift; uniform vec4 uBurst; uniform vec2 uBank;
// uBody: moon (a,p), earth (a,p); uEcl: light level, sun visible, corona, bodies on; uBurst.z: how much of the nebula shows at night, w hides the sun; uCloud: amount, wisp streaks, brightness, seed
const float RS = ${RS.toFixed(2)}, RM = ${RM.toFixed(2)}, RE = ${RE.toFixed(2)};
float N(vec3 p){ return textureLod(tNoise, p, 0.).r; } float N2(vec3 p){ return textureLod(tNoise, p, 0.).g; }
vec3 sph(vec2 q, float spin, float tilt){ vec3 n = vec3(q, sqrt(max(0., 1.-dot(q,q)))); n.xy *= rot(tilt); n.xz *= rot(spin); return n; }
vec2 ll(vec3 n){ return vec2(atan(n.x, n.z)/(2.*PI)+.5, asin(clamp(n.y,-1.,1.))/PI+.5); }
${STARS}
${NEBULA}
void main(){
  vec3 d = normalize(vD); if(d.y < -.02 && uClip > -1e8) discard;
  float light = uEcl.x; float h = max(d.y, 0.); float mu = dot(d, uSunDir);
  vec3 bg = mix(uTop, uMid, pow(1.-h, 1.6)); bg = mix(bg, uHorCol, pow(1.-h, 7.));
  // tangent plane around the sun, in degrees, x along the bodies' line of travel
  vec3 R = normalize(cross(vec3(0,1,0), uSunDir)*-1.), U = cross(R, uSunDir)*-1.; vec2 p = mu > .2 ? vec2(dot(d,R), dot(d,U))/mu*57.29578 : vec2(999.); p = rot(.5236)*p;
  float r = length(p);
  // aureole: strong close to the sun, broad warmth further out, scaled by how much sun is showing
  vec3 au = uSunCol*(.016*exp(-r*.07)+.055*exp(-r*.25)+.16*exp(-max(r-RS,0.)*1.2)*(1.-uBurst.w))*mix(.02, 1., sqrt(uEcl.y));
  // clouds on a dome, lit from the sun side. hz: there are none below the horizon
  vec2 c2 = d.xz/(h+.16); vec3 q = vec3(c2*.055+uDrift, uCloud.w+uT*.0009); float lowf = N(q); vec3 q2 = vec3(c2*.17+uDrift*2.2+lowf*.16, .3+uT*.0013); float mid = N(q2);
  vec2 wd = normalize(vec2(.83,.55)); vec2 st = vec2(dot(c2, wd)*.045+uDrift.x*3.1, dot(c2, vec2(-wd.y, wd.x))*.33+mid*.10); float wisp = N(vec3(st, .7))*.65+N2(vec3(st*2.7+.1, .2))*.35;
  float hz = smoothstep(-.03, .03, d.y), cov = smoothstep(.40, .74, lowf*.72+mid*.42)*uCloud.x*hz; float sun2 = N(q+vec3(uSunDir.xz*.012, 0.)); float lit = sat(.62+(lowf-sun2)*5.);
  float wc = smoothstep(.46, .80, wisp)*uCloud.y*smoothstep(.0, .3, h);
  // cumulus banks standing on the horizon
  float az = atan(d.x, -d.z); vec3 bq = vec3(az*.42+uDrift.x*.35, h*.85, .13+uT*.0006); float b1 = N(bq), b2 = N2(vec3(az*1.05+uDrift.x*.5, h*2.3, .4)), b3 = N2(vec3(az*2.9+uDrift.x*.6, h*6.1, .6)); float tall = .035+.30*pow(N(vec3(az*.19+.31, .2, .77)), 2.2)*uBank.x;
  float body = tall+(b1-.42)*.16+(b2-.5)*.085+(b3-.5)*.030; float bk = smoothstep(-.004, .030, body-h)*uBank.y*hz; vec3 sl = normalize(vec3(uSunDir.x, 0., uSunDir.z)); float side = sat(dot(normalize(vec3(d.x,0.,d.z)), sl)*.5+.5);
  float b2s = N2(vec3((az-.045)*1.05+uDrift.x*.5, (h+.035)*2.3, .4)), b1s = N(vec3((az-.07)*.42+uDrift.x*.35, (h+.05)*.85, .13+uT*.0006)); float bl = sat(.50+(b1-b1s)*3.6+(b2-b2s)*2.4+(b3-.5)*.5); vec3 bcol = mix(uMid*.80+uHorCol*.12, uHorCol*.62+uSunCol*.24*(.6+.8*side), bl); bcol = mix(bcol, uHorCol, smoothstep(.10, -.01, h)*.8);
  float dens = sat(cov+wc*.8); vec3 cc = mix(uHorCol*.95, vec3(1.)*dot(uHorCol, vec3(.4)), .35)*mix(.72, 1.25, lit)*uCloud.z+uSunCol*light*(.05*exp(-r*.05)+.16*exp(-r*.16))*mix(.05, 1., uEcl.y);
  vec3 dark = vec3(0.); float night = pow(1.-sat(light), 5.);
  // what lies behind the air: stars, corona, sun
  vec3 sp = vec3(0.);
  if(night > .002){ float s = stars(d, 40., .55)*1.6+stars(d+.31, 96., .62)*.8; float mw = smoothstep(.45, .8, N(d*.9+.2))*smoothstep(.5, .0, abs(dot(d, normalize(vec3(.5,.35,.8))))); vec3 tint = mix(vec3(1.,.82,.66), vec3(.7,.84,1.), hash12(floor(d.xz*90.))); sp += (s*tint+mw*vec3(.010,.013,.026)*(.5+N2(d*3.)))*night*1.6; if(uBurst.z > 0.) sp += nebula(d, 1.)*uBurst.z*night; }
  if(r < 60. && uEcl.w > .5){
    float a = atan(p.y, p.x); float x = r/RS;
    if(uEcl.z > .001){   // corona: fine rays, long equatorial streamers, a pink rim of chromosphere
      vec3 dir = vec3(cos(a), sin(a), 0.); float f1 = N(vec3(dir.xy*.55, r*.010-uT*.004)); float f2 = N2(vec3(dir.xy*1.6, r*.012-uT*.006)); float ray = pow(sat(f1*.75+f2*.45), 2.2);
      float eq = .6+.9*pow(abs(cos(a+.35)), 3.)+.35*pow(abs(cos(a*2.-.8)), 6.); float k = max(x-.93, .02);
      float co = .55*exp(-k*5.5)+(.42*ray*exp(-k*1.05/eq)+.10*exp(-k*.55/eq)*(.35+ray*1.4)); sp += co*mix(vec3(1.,.95,.90), vec3(.62,.76,1.), sat(k*.75))*1.25*uEcl.z;
      sp += vec3(1.,.22,.30)*exp(-abs(x-1.015)*60.)*uEcl.z*(.35+1.5*pow(f2, 3.));
    }
    float sun = smoothstep(RS+.05, RS-.05, r); float mus = sqrt(max(0., 1.-x*x)); vec3 S = uSunCol/max(uSunCol.r, .001)*vec3(1.,.95,.88)*mix(vec3(.9,.55,.35), vec3(1.), mus)*30.*sun*(1.-uBurst.w); sp += S;
    // Earth behind the moon: night side, city lights, thin burning air
    vec2 qe = (p-uBody.zw)/RE; float re = length(qe); float edge = fwidth(re)*1.2; float inE = smoothstep(1.+edge, 1.-edge, re);
    if(re < 1.6){
      vec3 n = sph(rot(-.5236)*qe, 2.05+uT*.010, .32); vec3 tx = texture(tEarth, ll(n)).rgb; float cl = smoothstep(.45, .75, N(n*.42+vec3(uT*.0006,0,0))*.7+N2(n*1.3)*.4); float lm = sqrt(max(0.,1.-re*re));
      vec3 ground = mix(vec3(.006,.013,.032), vec3(.022,.026,.024)*(.4+tx.r*1.5), tx.g)+vec3(.035,.042,.055)*cl; ground *= .35+.65*lm; ground += vec3(1.5,.86,.36)*pow(tx.b, 1.35)*(1.-cl*.85)*.55*lm;
      ground += vec3(.05,.11,.26)*pow(1.-lm, 3.)*.7;
      sp = mix(sp, ground*smoothstep(.0, 1., night)*1.2, inE);
      vec2 toS = normalize(-uBody.zw+1e-4); float side = sat(dot(normalize(qe+1e-5), toS)*.5+.5); float near = exp(-max(abs(length(uBody.zw)-RE), 0.)*.12); float ring = exp(-abs(re-1.004)*130.)*.8+exp(-max(re-1.,0.)*34.)*step(1.,re)*.35+exp(-max(1.-re,0.)*22.)*step(re,1.)*.18;
      vec3 rc = mix(vec3(1.,.38,.12), vec3(.42,.72,1.), smoothstep(.996, 1.03, re)); sp += rc*ring*pow(side, 2.2)*2.6*(.10+.9*night)*(.35+.65*near);
    }
    vec2 qm = (p-uBody.xy)/RM; float rm = length(qm);
    if(rm < 1.05){ vec3 n = sph(rot(-.5236)*qm, 1.45, -.2); vec2 u = ll(n); vec3 tx = textureGrad(tMoon, u, vec2(dFdx(qm.x)*.17,0.), vec2(0.,dFdy(qm.y)*.34)).rgb; float lm = sqrt(max(0.,1.-rm*rm)); vec3 g = vec3(.040,.050,.075)*pow(tx.r*1.25, 1.7)*(.45+.55*lm)*(.2+night); float e2 = fwidth(rm)*1.2; sp = mix(sp, g, smoothstep(1.+e2, 1.-e2, rm)); }
    // against the bright sky the unlit discs show as a slightly deeper blue
    float inM = smoothstep(1.02, .98, rm); float shade = max(inE, inM); bg *= 1.-.17*shade*(1.-night); au *= 1.-.55*shade;
    float rim = exp(-abs(re-1.)*70.)*.10+exp(-abs(rm-1.)*50.)*.10; bg += uSunCol*rim*uEcl.y*light*exp(-r*.10);
    // beads and diamond: star-shaped glare where the last light leaks out
    vec3 gl = vec3(0.); for(int i=0;i<2;i++){ vec4 b = i==0 ? uBead0 : uBead1; if(b.w < 1e-5) continue; vec2 e = p-b.xy; float l = length(e); float an = atan(e.y, e.x); float spk = pow(abs(cos(an*3.+.4)), 90.)+pow(abs(cos(an*3.+1.1)), 160.)*.6; float w = b.w; gl += (.9*exp(-l*l*3.)+.30/(1.+l*l*3.)+.0035/(1.+l*l*.010)+spk*.24*exp(-l*.32))*w; }
    sp += gl*uSunCol/max(uSunCol.r,.001)*vec3(1.,.96,.9)*6.;
    // the chord: a ring of light runs outward across the sky
    if(uBurst.x > 0.){ float x = (r-uBurst.y)/(1.2+uBurst.y*.10); sp += uBurst.x*(exp(-x*x)*.62*mix(vec3(1.35,.92,.42), vec3(.24,.50,1.), smoothstep(-.8, .6, x))+.34*exp(-x*x*22.)); }
  }
  vec3 col = sp*exp(-dens*2.4)*mix(1., .92, light)+bg+au; col = mix(col, cc, dens*mix(.0, .86, sat(light*1.2+.02))); col = mix(col, bcol, bk*(1.-.0*dens)); 
  oC = vec4(anaFog(col, uCam+d*3000.), 1.);
}`;

let shared; export const getSky = () => shared ??= makeSky();       // one dome, handed from world to world
async function makeSky() {
  const [moon, earth] = await Promise.all([loadTex('assets/moon.jpg'), loadTex('assets/earth.jpg')]);
  const V4 = () => ({ value: new THREE.Vector4() });
  const u = { tMoon: { value: moon }, tEarth: { value: earth }, uTop: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uBody: V4(), uBead0: V4(), uBead1: V4(), uEcl: V4(), uCloud: V4(), uDrift: { value: new THREE.Vector2() }, uBank: { value: new THREE.Vector2(1, 0) }, uBurst: V4() };
  const mat = material(DOME_VS, fs, u, { side: THREE.BackSide, depthWrite: false });
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), mat); m.frustumCulled = false; m.renderOrder = 100;
  m.userData.u = u;
  m.userData.update = (t, o) => {
    u.uTop.value.set(...o.top); u.uMid.value.set(...o.mid); u.uCloud.value.set(...o.cloud); u.uDrift.value.set(...o.drift); u.uBank.value.set(...(o.bank ?? [1, 0]));
    if (o.eclipse) { const e = o.eclipse; u.uBody.value.set(e.am, PM, e.ae, PE); u.uBead0.value.set(e.beads[0][0], e.beads[0][1], 0, o.glare(e.beads[0][2])); u.uBead1.value.set(e.beads[1][0], e.beads[1][1], 0, o.glare(e.beads[1][2])); u.uEcl.value.set(o.light, e.frac, o.corona, 1); } else u.uEcl.value.set(o.light, 1, 0, 0);
    u.uBurst.value.set(...(o.burst ?? [0, 0, 0, 0]));
  };
  return m;
}
