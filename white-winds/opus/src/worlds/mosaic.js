// World 3 (4:26-6:52): the Hall of the Mosaics. A white domed room with a drawing in red chalk on its plaster.
// Tiles leap out of the pool and land on the hits: borders, a city, two processions (one pair of figures per hit),
// then stars, night, moons and an eclipse. Later the dome turns over tile by tile, from night to a golden day and back.
import { THREE, G, material, depthOnly, loadBin, loadTex } from '../engine.js';
import { STUCCO } from '../glsl.js';
import { M, env, last, span, key, path, lin, clamp, lerp, smooth, contour, rng } from '../music.js';
import { getSky } from '../sky.js';
import { instanced, quadGeo, GLOW_FS, GLOW_BLEND, makeBirds } from './sea.js';

const v = x => ({ value: x }), V4 = (...a) => new THREE.Vector4(...a), V3 = (...a) => new THREE.Vector3(...a), TAU = Math.PI * 2, R = 17, SM = 41.70;
const cyl = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
const shell = (th, s, d = 0) => s < 15 ? cyl(R - d, th, s) : cyl((R - d) * Math.cos((s - 15) / R), th, 15 + (R - d) * Math.sin((s - 15) / R));   // bearing and arc length -> point on the wall or dome

// ---------------- score ----------------
export const PAIRS = [284.72, 286.92, 289.11, 289.93, 291.29, 292.38, 293.46, 294.54, 295.62, 297.24, 297.78, 299.95, 300.77, 302.11, 304.29, 305.11, 306.44, 307.0, 308.62, 309.43, 310.77, 311.84, 312.92, 314.01];
const WAVES = [336.14, 354.72, 356.89, 359.06, 361.23, 363.37, 365.55, 367.72];     // the dome turns over: day, night, day ... night
const STRONG = [336.14, 336.68, 337.78, 340.19, 341.0, 342.08, 344.5, 345.32, 346.4, 348.81, 349.62, 350.69, 353.89, 354.72, 356.89, 359.06, 361.23, 363.37, 365.55, 367.72];
function groups() {   // group number -> when its tiles land: start, spread, scatter, flash
  const g = Array.from({ length: 64 }, () => V4(1e6, 1, .1, 1)), set = (i, a, b, c = .15, f = 1) => g[i].set(a, b, c, f);
  set(5, 267.05, .7, .5); set(4, 269.1, 1.5, .5); set(3, 270.6, 1.8, .4); set(1, 272.13, 2.6, .12, 2); set(2, 274.87, 2.6, .12, 2); set(6, 277.7, 2.2, .3); set(7, 280.6, 1.4, .3);
  PAIRS.forEach((t, k) => set(10 + k, t - .42, .5, .12, 1.4)); set(40, 314.29, 1.15, .05, 4); set(41, 316.10, 1.7, .5, .8);
  for (let m = 0; m < 12; m++) set(50 + m, [318.05, 318.31, 320.49, 322.66, 324.82, 326.98][m % 6] - .3, .45, .1, 1.6); set(63, 329.0, 1.9, .1, 2); set(62, 331.2, 2.1, .2, 1.6); return g;
}
const inWave = (t, th, s) => { let n = 0; const d = clamp((SM - s) / 20.3); for (const [i, w] of WAVES.entries()) if (t > w + (i ? 4 : 4.6) * (d + waveStar(i) * (.5 + .5 * Math.cos(12 * th)))) n++; return n % 2; };
const waveStar = i => [.03, .05, .08, .11, .11, .08, .05, .03][i];

// ---------------- shaders ----------------
const LIB = /* glsl */`
#define TAU 6.2831853
const float RR = 17., SM = 41.70;
uniform vec4 uGr[64]; uniform vec4 uWave[8]; uniform vec4 uPL[2]; uniform vec3 uPC[2]; uniform vec3 uRoom, uWinC, uDome; uniform vec3 uLampI; uniform vec4 uRun[4]; uniform mat4 uShadowM; uniform sampler2DShadow tShadow;
float sunSh(vec3 p, vec3 n){ vec3 s = (uShadowM*vec4(p+n*.05+uSunDir*.04, 1.)).xyz; if(any(lessThan(s.xy, vec2(0.)))||any(greaterThan(s.xy, vec2(1.)))) return 0.; float b = texelFetch(tBlue, ivec2(gl_FragCoord.xy)&63, 0).r*6.283, h = 0.; for(int i=0;i<6;i++){ float a = b+float(i)*2.399; h += texture(tShadow, vec3(s.xy+vec2(cos(a), sin(a))*sqrt((float(i)+.5)/6.)*2.6/2048., s.z-.0011)); } return h/6.; }
// what a polished surface at p sees in direction d: the room, its ring of windows, the hanging lamps, the pool
vec3 room(vec3 p, vec3 d, float soft){
  p.xz *= min(1., 16.7/max(length(p.xz), .01)); float a = dot(d.xz, d.xz)+1e-5, b = dot(p.xz, d.xz), c = dot(p.xz, p.xz)-RR*RR, t = (-b+sqrt(max(b*b-a*c, 0.)))/a; vec3 h = p+d*t; float th = atan(h.z, h.x);
  vec3 col = mix(uRoom, uDome, smoothstep(8., 24., h.y)); col = mix(uRoom*.16+uDome*.10, col, smoothstep(-9., 3., h.y));
  float e = .05+soft*1.4; col += uWinC*smoothstep(.227-e*2., .227+e*2., -cos(th*24.))*smoothstep(11.5-soft*8., 11.7+soft*2., h.y)*smoothstep(14.1+soft*8., 13.8-soft*2., h.y)/(1.+soft*5.);
  float x = (fract(th/TAU*12.+.5)-.5)/12.*TAU*RR, y = h.y-5.6, g = .42+soft*5.; col += uLampCol*uLampI.x*exp(-(x*x+y*y)/(g*g))*(3.2/(1.+soft*40.)); return col; }
vec3 lampLight(vec3 p, vec3 n){ vec3 s = vec3(0.); for(int i=0;i<2;i++){ vec3 l = uPL[i].xyz-p; float d2 = dot(l, l); s += uPC[i]*uPL[i].w*sat(dot(n, l/sqrt(d2))*.85+.15)/(1.+d2*.055); } return s; }
vec3 lampSpec(vec3 p, vec3 r, float soft){ vec3 s = vec3(0.); for(int i=0;i<2;i++){ vec3 l = uPL[i].xyz-p; float d2 = dot(l, l); float c = sat(dot(r, l/sqrt(d2))); s += uPC[i]*uPL[i].w*(pow(c, 10.)*1.1+pow(c, mix(220., 40., soft))*7.)/(1.+d2*.035); } return s; }
`;
const ROT_FS = /* glsl */`
in vec3 vW, vN; in vec2 vU, vP; in float vL; uniform sampler2D tLM, tA, tB, tG, tI; uniform float uLM;
${STUCCO}${LIB}
const vec3 GOLD = vec3(1., .66, .22), LAPIS = vec3(.03, .07, .36), WINE = vec3(.26, .03, .035), PEARL = vec3(.86, .84, .78), LEAF = vec3(.12, .34, .10);
float radAt(float s){ return s < 15. ? RR : RR*cos(min((s-15.)/RR, 1.5705)); }
// one tile: centre in (bearing, arc length), position inside it, random number, size
void tile(float th, float s, out vec2 c, out vec2 q, out float id, out float h){
  float s0 = s > 37.1 ? 37.1 : s > 21.4 ? 21.4 : s > 20.6 ? 20.6 : s > 15.95 ? 15.95 : 0.; h = s > 37.1 ? .055 : s > 21.4 ? .0727 : s > 20.6 ? .07273 : s > 15.95 ? .054706 : .0725; float row = floor((s-s0)/h), sc = s0+(row+.5)*h, n = max(3., floor(TAU*radAt(sc)/h)), off = hash11(row*7.13+s0), x = th/TAU*n+off, k = floor(x);
  c = vec2((k+.5-off)/n*TAU, sc); q = vec2(fract(x), fract((s-s0)/h))-.5; id = hash12(vec2(row+s0*9., mod(k, n))); }
void main(){
  if(vW.y < uClip) discard;
  int id = int(vP.y+.5); vec3 n = normalize(vN), V = normalize(uCam-vW), nn = n; float r = length(vW.xz), th = atan(vW.z, vW.x); if(th < 0.) th += TAU;
  vec3 lm = vec3(.42, .3, .3);
#ifndef NOLM
  lm = texture(tLM, vU).rgb; lm *= lm*uLM;
#endif
  vec3 E = (vW.x < -17.5 ? uHorCol*1.5 : uSkyCol)*lm.r+uDome*lm.g*2.4+uLampCol*uLampI.x*lm.b; vec3 Es = vec3(0.); float nl = dot(n, uSunDir); if(nl > 0. && uSunCol.r > .004) Es = uSunCol*sunSh(vW, n);
  E += lampLight(vW, n);
  vec3 alb = vec3(.8), add = vec3(0.); float metal = 0., gloss = 0., soft = .03, occ = 1.; float bay = floor(th/TAU*12.+.5), bx = (th/TAU*12.-bay)/12.*TAU*RR;
  float fp = length(fwidth(vW))*.75;
  if(id == 5 || id == 6){
    float s = vW.y < 15. ? vW.y : 15.+RR*atan(vW.y-15., r); vec2 c, q; float rnd, h; vec3 T = normalize(vec3(-vW.z, 1e-4, vW.x)), B = cross(n, T); if(B.y < 0.) B = -B;
    vec4 tx = vec4(0.); float age = -1., fl = 1., far; vec2 uv = vec2(th/TAU, s/SM);
    if(id == 5){
      if(r > 17.06 && vW.y > 5.1 && vW.y < 8.2){       // shell niches: rows run in rings round their axis
        h = .075; float rho = min(length(vec2(bx, vW.y-5.3))/2.7, .9995), al = asin(rho)*2.7, row = floor(al/h), rc = 2.7*sin((row+.5)*h/2.7), n2 = floor(PI*rc/h)+1., a = atan(vW.y-5.3, bx)/PI*n2; vec2 e = vec2(cos((floor(a)+.5)/n2*PI), sin((floor(a)+.5)/n2*PI))*rc; c = vec2(bay/12.*TAU+e.x/RR, 5.3+e.y); q = vec2(fract(a), fract(al/h))-.5; rnd = hash12(vec2(row, floor(a)+bay*31.));
      } else { vec2 w = (texture(tStucco, vec2(th*RR, s)*.13).rg-.5)*.05; tile(th+w.x/RR, s+w.y, c, q, rnd, h); }
      far = smoothstep(.40, 1.05, fp/h); vec2 uc = vec2(c.x/TAU, c.y/SM); vec4 g = textureLod(tG, uc, 0.); vec4 gr = uGr[int(g.r*255.+.5)]; age = uT-(gr.x+g.g*gr.y+(rnd-.5)*gr.z); fl = gr.w;
      if(age > 0.){
        uc = mix(uc, uv, far); float lod = max(.7, log2(max(fp/.026, 1.))); tx = textureLod(tA, uc, lod);
        if(s > 21.3){        // which side of the tile shows
          float side = 0., ago = 1e3, d = sat((SM-c.y)/20.3), st = .5+.5*cos(c.x*12.); for(int i=0;i<8;i++){ float a = uT-uWave[i].x-uWave[i].y*(d+uWave[i].z*st)-(rnd-.5)*.22; if(a > 0.){ side = 1.-side; ago = min(ago, a); } }
          vec4 tb = textureLod(tB, uc, lod); float k = ago/.55; if(k < .5) side = 1.-side; if(side > .5) tx = tb; if(k < 1.){ q.y /= max(abs(cos(k*PI)), .05); add += tx.rgb*tx.rgb*(uDome+uRoom+uLampCol*.2)*1.6*sin(k*PI); }
          add += tx.rgb*tx.rgb*(uDome*2.+uWinC*.12)*exp(-ago*2.6)*.9; }
        for(int i=0;i<4;i++){ float b = abs(fract((c.x-uRun[i].z)/TAU+.5)-.5)*TAU*RR-uRun[i].y*(uT-uRun[i].x); add += (s > 15.2 && s < 15.95 || s > 20.6 && s < 21.4) ? tx.rgb*tx.rgb*exp(-b*b*.35)*uRun[i].w*uLampCol : vec3(0.); }
      }
    } else {           // undersides of the arches: two gold strands plaited round discs
      float w = r > 18.35 || vW.y > 10.5 ? 1.5 : 1.3; h = .075; vec2 p = vec2(vP.x, r*cos(th-bay/12.*TAU)-RR); if(vW.y > 10.5) p.y = r-RR; float n2 = floor(w/h), row = floor(p.x/h); q = vec2(fract(p.x/h), fract(p.y/w*n2))-.5; rnd = hash12(vec2(row, floor(p.y/w*n2)+bay*7.)); far = smoothstep(.40, 1.05, fp/h);
      vec2 m = mix(vec2((row+.5)*h, (floor(p.y/w*n2)+.5)/n2*w), p, far); m.y -= w*.5; float ph = m.x*PI/.75, a = abs(m.y-.40*cos(ph)), b = abs(m.y+.40*cos(ph)); vec2 e = vec2((fract(m.x/.75)-.5)*.75, m.y); float d = length(e), o = step(.5, fract(floor(m.x/.75)*.5));
      vec3 k = LAPIS; float me = 0.; if(min(a, b) < .085){ k = GOLD; me = 1.; } if(min(a, b) < .03) k = PEARL, me = 0.; if(d < .23){ k = o > .5 ? WINE : LEAF; me = 0.; } if(d < .15){ k = o > .5 ? GOLD : PEARL; me = o; } if(d < .06) k = WINE, me = 0.; if(abs(m.y) > w*.5-.15) k = WINE, me = 0.; if(abs(abs(m.y)-(w*.5-.075)) < .035 && fract(m.x/.19) < .55) k = PEARL; if(abs(abs(m.y)-(w*.5-.17)) < .03) k = GOLD, me = 1.;
      vec4 gr = uGr[4]; age = uT-(gr.x+abs(th-PI)/PI*gr.y+(rnd-.5)*gr.z+.3); tx = vec4(sqrt(k), me); }
    if(age > 0.){
      vec2 j = hash22(vec2(rnd*917., rnd*331.)); q = rot((j.x-.5)*.22)*q; float sz = (.462-.05*j.y)*smoothstep(-.02, .09, age), aa = fp/h*.8+.03; float m = smoothstep(sz+aa, sz-aa, max(abs(q.x), abs(q.y))+.10*min(abs(q.x), abs(q.y))); m = mix(m, .90, far);
      metal = step(.5, tx.a)*m; metal = mix(metal, tx.a*m, far); alb = tx.rgb*tx.rgb; alb *= mix(1., .70+.6*hash11(rnd*77.), 1.-far*.6);
      vec3 wav = texture(tStucco, vec2(th*RR, vW.y+s)*.09).rgb-.5; vec2 tilt = (hash22(vec2(rnd*511., rnd*77.))-.5)*mix(.13, .30, metal)*mix(1., .45, far)+wav.xy*.16; vec2 bev = q*smoothstep(.30, .47, max(abs(q.x), abs(q.y)))*.8*(1.-far); nn = normalize(n+T*(tilt.x+bev.x)+B*(tilt.y+bev.y));
      soft = mix(metal > .5 ? .035 : .02, .11, far); gloss = m*2.4*(1.-metal); vec3 grout = vec3(.40, .37, .33)*.42; alb = mix(grout, alb, m); occ = mix(.4, 1., m);
      add += alb*fl*exp(-age*5.)*(uSkyCol*.9+uLampCol*.35+.25)*step(0., age);
    } else {
      float cav, st; stucco(vW, n, nn, cav, st); alb = vec3(.86,.845,.81)*mix(.86, 1.05, cav); if(id == 5 && vW.y > .5){ float L = textureLod(tI, uv, max(0., log2(fp/.026))).r; alb = mix(alb, vec3(.50,.15,.08), sat(L*1.5)*(.70+.30*st)*.9); }
    }
  } else if(id == 7){       // book-matched marble
    float dp = r*cos(th-bay/12.*TAU)-RR, a = r > 17.06 ? atan(dp-1.3, bx)*2.7 : bx; vec2 p = vec2(a, vW.y); float pi = floor(p.x/1.21), px = (fract(p.x/1.21)-.5)*1.21; float mir = abs(px); vec3 w3 = vec3(mir*1.1, p.y*.55, pi*.37+bay*1.7); float n1 = textureLod(tNoise, w3*.23, 0.).r, n2 = textureLod(tNoise, w3*.8+n1*.7, 0.).r, vein = pow(1.-abs(sin((p.y*1.6+mir*1.3+n1*9.+n2*2.5)*2.2)), 5.); float kind = r > 17.06 ? mod(pi+bay, 3.) : 0.;
    alb = kind < .5 ? mix(vec3(.80,.79,.76), vec3(.36,.40,.46), vein*.85+n2*.12) : kind < 1.5 ? mix(vec3(.30,.42,.34), vec3(.70,.76,.66), vein) : mix(vec3(.52,.22,.17), vec3(.86,.70,.60), vein*.9); float ed = smoothstep(.555, .575, mir); alb = mix(alb, vec3(.84,.82,.78), ed); gloss = .8; soft = .03; nn = normalize(n+(texture(tStucco, vW.xy*.2).rgb-.5)*.012);
  } else if(id == 8){ float k = textureLod(tNoise, vW*2.3, 0.).g, k2 = textureLod(tNoise, vW*5.1, 0.).g; alb = mix(vec3(.20,.045,.065), vec3(.33,.10,.12), k)+vec3(.28,.20,.20)*smoothstep(.70, .80, k2); gloss = 1.; soft = .03;
  } else if(id == 9){       // inlaid floor
    vec2 p = vec2(bx*r/RR, r-15.45); if(r > 17.02) p.y = r-19.2; float hb = 4.4506*r/RR, e = abs(abs(p.x)-hb); vec2 pe = vec2(hb-abs(p.x), p.y); float d0 = length(p), d1 = length(pe); vec2 g2 = p*3.4; vec2 cc = fract(g2)-.5; float ck = mod(floor(g2.x)+floor(g2.y), 2.); alb = ck > .5 ? vec3(.74,.71,.64) : (cc.x+cc.y > 0. ? vec3(.42,.10,.09) : vec3(.12,.27,.19));
    float v1 = textureLod(tNoise, vW*.9, 0.).r; if(d0 < 1.28) alb = vec3(.80,.78,.72); if(d0 < 1.14) alb = fract(atan(p.y, p.x)/TAU*36.+step(1.02, d0)*.5) < .5 ? vec3(.62,.42,.12) : vec3(.45,.09,.09); if(d0 < .90) alb = vec3(.80,.78,.72); if(d0 < .80) alb = mix(vec3(.24,.05,.07), vec3(.36,.11,.12), v1);
    if(d1 < 1.02) alb = vec3(.80,.78,.72); if(d1 < .90) alb = fract(atan(pe.y, pe.x)/TAU*28.) < .5 ? vec3(.13,.28,.20) : vec3(.72,.68,.58); if(d1 < .68) alb = vec3(.80,.78,.72); if(d1 < .60) alb = mix(vec3(.08,.22,.15), vec3(.22,.38,.27), v1); if(r < 14.1) alb = vec3(.80,.78,.74);
    alb *= mix(.8, 1.05, v1); gloss = 1.1; soft = .02; nn = normalize(n+(texture(tWater, vW.xz*.11).rgb-.5)*vec3(.012, 0., .012));
  } else if(id == 4){ metal = 1.; alb = vec3(1., .70, .28); nn = normalize(n+(texture(tStucco, vW.xy*.7+vW.z).rgb-.5)*.18); soft = .09;
  } else if(id == 3){ alb = vec3(.3); add = uLampCol*uLampI.y*vL*mix(1.3, 4., pow(sat(dot(n, V)), 1.5));
  } else { float cav, st; stucco(vW, n, nn, cav, st); alb = mix(vec3(.80,.785,.76), vec3(.88,.87,.85), st)*mix(.84, 1.08, cav); alb *= 1.-.45*smoothstep(.40, -.05, vW.y+cav*.15); gloss = .25; soft = .08; if(id == 1) alb = vec3(.60,.32,.22); }
  vec3 Rv = reflect(-V, nn); float F = .035+.965*pow(1.-sat(dot(nn, V)), 5.), ndl = max(dot(nn, uSunDir), 0.); vec3 rm = room(vW, Rv, soft), sp = lampSpec(vW, Rv, soft); float sr = sat(dot(Rv, uSunDir));
  vec3 col = alb*(1.-metal)*(E+Es*ndl)+alb*vec3(1.28,1.04,.74)*metal*(rm*occ*1.05+E*.34+Es*(ndl*.35+pow(sr, 14.)*1.6)+sp)+(rm*.9+sp+Es*pow(sr, 60.)*2.)*F*gloss+add;
  oC = vec4(anaFog(col, vW), 1.);
}`;
const RY = /* glsl */`vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x*c-p.z*s, p.y, p.x*s+p.z*c); }`;
const OUT = `out vec3 vW, vN; out vec2 vU, vP; out float vL; in vec2 aP;`;
const BAY_VS = `${OUT} in vec2 iB; ${RY} void main(){ vW = ry(position, iB.x); vN = ry(normal, iB.x); vU = uv; vP = aP; vL = iB.y; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const HANG_VS = `${OUT} in vec2 iB; uniform float uLit[12]; ${RY} void main(){ float w = .035*sin(uT*.9+iB.y*2.1); vec3 p = position; p.xy = mat2(cos(w), sin(w), -sin(w), cos(w))*p.xy; vW = ry(p+vec3(17.65, 8., 0.), iB.x); vN = ry(normal, iB.x); vU = uv; vP = aP; vL = uLit[int(iB.y+.5)]; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const ARCH_VS = `${OUT} in vec4 iA; void main(){ vec3 p = position*iA.w; vW = vec3(iA.x+p.z, iA.y+p.y, -p.x); vN = vec3(normal.z, normal.y, -normal.x); vU = uv; vP = vec2(0.); vL = 1.; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;

// a tile in flight: leaps from the pool, swings round the room and settles on its place in the wall
const TILE_VS = /* glsl */`in vec4 iT, iC; out vec3 vW, vN, vC; out float vM; uniform vec4 uGr[64]; uniform vec4 uVort; ${RY}
vec3 wall(float th, float s){ float p = max(s-15., 0.)/17., r = 16.93*cos(p); return vec3(r*cos(th), min(s, 15.)+16.93*sin(p), r*sin(th)); }
mat3 aa(vec3 k, float a){ float c = cos(a), s = sin(a), d = 1.-c; return mat3(c+k.x*k.x*d, k.x*k.y*d+k.z*s, k.x*k.z*d-k.y*s, k.x*k.y*d-k.z*s, c+k.y*k.y*d, k.y*k.z*d+k.x*s, k.x*k.z*d+k.y*s, k.y*k.z*d-k.x*s, c+k.z*k.z*d); }
void main(){
  vec3 h = hash31(float(gl_InstanceID)*1.37+3.), k = normalize(hash31(float(gl_InstanceID)*2.11+9.)-.5); vec4 g = uGr[int(iT.z+.5)]; float D = 1.3+1.5*h.x, a = (uT-(g.x+iT.w*g.y))/D+1.;
  vec3 P = wall(iT.x, iT.y), N = normalize(vec3(-P.x, iT.y > 15. ? 15.-P.y : 0., -P.z)), T = vec3(-sin(iT.x), 0., cos(iT.x)), B = cross(N, T); vC = iC.rgb; vM = iC.a; vec3 p = position*.082; vec3 c; mat3 O;
  if(uVort.x > 0.){                  // the gold ones, loose in the room, wind up a column of air
    if(iC.a < .5 || h.y > uVort.x) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float u = fract(h.z+uT*.036), arm = floor(h.x*3.), y = .3+27.*u, r = (1.6+9.2*pow(u, .8)*(1.-.55*smoothstep(.72, 1., u)))*(1.+.16*(h.y-.5))+uVort.z*u*6., f = arm*2.0944-uVort.y*.95+u*8.+(pow(h.y, 1.6)-.3)*.85; c = vec3(r*cos(f), y, r*sin(f)); O = aa(k, uT*(1.+3.*h.z)+h.x*30.); p *= 1.4*smoothstep(0., .06, u)*smoothstep(1., .9, u);
  } else {
    if(a <= 0. || a >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float u = a*a*(3.-2.*a), q = h.y*6.283, r0 = sqrt(h.z)*8.; vec3 A = vec3(cos(q)*r0, -.2, sin(q)*r0), C = vec3(A.x*.5, max(P.y*.95, 5.)+2.5, A.z*.5); c = mix(mix(A, C, u), mix(C, P, u), u); c = ry(c, (1.-u)*(1.-u)*(h.x > .5 ? 1.5 : -1.5)); O = mat3(T, B, N)*aa(k, (1.-u)*(9.+8.*h.x)); }
  p *= smoothstep(.7, 4., distance(c, uCam)); vW = c+O*p; vN = O*normal; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`;
const TILE_FS = /* glsl */`in vec3 vW, vN, vC; in float vM; ${LIB} void main(){ if(vW.y < uClip || vW.y < 0.) discard; vec3 n = normalize(vN), V = normalize(uCam-vW); if(dot(n, V) < 0.) n = -n; vec3 R = reflect(-V, n), E = uSkyCol*.32+uDome*.5+uRoom*.5+lampLight(vW, n); vec3 Es = uSunCol.r > .004 ? uSunCol*sunSh(vW, n) : vec3(0.);
  vec3 rm = room(vW, R, .05); vec3 col = vM > .5 ? vC*(rm*1.15+E*.4+Es*(.35+2.5*pow(sat(dot(R, uSunDir)), 10.))+lampSpec(vW, R, .1)) : vC*(E*1.25+Es*max(dot(n, uSunDir), 0.))+rm*(.05+.6*pow(1.-sat(dot(n, V)), 5.)); oC = vec4(anaFog(col, vW), 1.); }`;

const FOG = /* glsl */`
vec2 density(vec3 p, bool detail){       // uF0: mist on the pool, fog outside, mist height, fog edge (x)
  vec3 q = p*uF1.x+uWind; float n = textureLod(tNoise, q, 0.).r; n = mix(n, textureLod(tNoise, q*.23+.37, 0.).r, .45); n = sat((n-.42)*2.1+.5); if(detail) n -= (1.-textureLod(tNoise, q*5.1+uWind*1.7, 0.).g)*uF1.y;
  float r = length(p.xz); if(p.x < -17.6) return vec2(uF0.y*(.25+1.1*n)*smoothstep(-17.6, uF0.w, p.x), 0.); if(r > 18.4) return vec2(0.); return vec2(uF0.x*exp(-max(p.y, 0.)/uF0.z)*(.3+1.3*n), uF2.x*(.55+.9*n)); }
vec3 ambient(vec3 p){ return p.x < -17.6 ? uHorCol : uGndCol; }`;

// the pool: clear water over a floor of fish-scale mosaic, with the dome mirrored in it
const POOL_FS = /* glsl */`in vec3 vW; uniform sampler2D tRefl; uniform vec4 uRing[28]; ${LIB}
vec3 floor_(vec2 p, out float gold){ float r = length(p), a = atan(p.y, p.x)/TAU, q = r/.74, k0 = floor(q); vec3 c = vec3(.03, .10, .30); gold = 0.;
  for(int i=0;i<2;i++){ float k = k0-float(i), y = q-k; vec2 e = vec2((fract(a*44.+.5*mod(k, 2.))-.5)*TAU*r/44./.74, y); float d = length(e*vec2(1.55, 1.))/1.9; if(d < 1.){ vec3 b = mix(vec3(.025,.06,.34), vec3(.07,.44,.46), sat(k/17.)); c = d > .87 ? vec3(.82,.80,.72) : d > .62 ? b : d > .36 ? b*1.7+.05 : vec3(1.,.66,.22); gold = d < .36 ? 1. : 0.; } }
  if(r < 4.1){ float s = abs(fract(a*16.)-.5)*2., s2 = abs(fract(a*16.+.5)-.5)*2.; c = vec3(.02,.05,.28); gold = 0.; if(r < 1.2+2.3*s*s*s) c = vec3(.80,.36,.10); if(r < 1.2+2.5*s2*s2*s2) { c = vec3(1.,.66,.22); gold = 1.; } if(r < 1.15) c = vec3(.82,.80,.72); if(r < .98) { c = vec3(1.,.74,.34); gold = 1.; } if(abs(r-3.95) < .13) c = vec3(.82,.80,.72); }
  return c; }
float web(vec2 p){ vec2 q = p*.20+(texture(tWater, p*.045+uT*.012).rg-.5)*.5; float a = textureLod(tNoise, vec3(q, uT*.035), 0.).r, b = textureLod(tNoise, vec3(q*1.7+.3, uT*.05+.5), 0.).r; float x = 1.-abs(a-.5)*5., y = 1.-abs(b-.5)*5.; return pow(sat(x), 5.)*1.6+pow(sat(y), 5.)*1.1; }
void main(){
  vec3 V = uCam-vW; float D = length(V); V /= D; vec2 p = vW.xz, s = (texture(tWater, p*.05+vec2(.006,.009)*uT).rg-.5)*.050+(texture(tWater, p*.19+vec2(-.016,.013)*uT).rg-.5)*.036; s *= 1./(1.+D*.03);
  for(int i=0;i<28;i++){ vec4 q = uRing[i]; float a = uT-q.z; if(a <= 0. || a > 13.) continue; vec2 e = p-q.xy; float r = length(e)+1e-3, f = 2.2*a+.2, w = .5+.20*a, g = exp(-pow((r-f*.7)/(w*1.3+f*.22), 2.)); s += e/r*cos((r-f)*(6.5/(1.+.14*a)))*g*q.w*exp(-a*.36)*.11/(1.+r*.10); }
  vec3 N = normalize(vec3(-s.x, 1., -s.y)); float cv = max(dot(N, V), .02), F = .022+.978*pow(1.-cv, 5.); vec3 T = refract(-V, N, 1./1.33); float path = 1.05/max(-T.y, .2); vec2 fp = p+T.xz*path; float me; vec3 fc = vec3(0.); float edge = smoothstep(13.5, 13.0, length(fp));
  vec2 dx = vec2(fwidth(p.x), 0.)*.4, dy = vec2(0., fwidth(p.y))*.4; float m1; fc = (floor_(fp+dx, me)+floor_(fp-dx, m1)+floor_(fp+dy, m1)+floor_(fp-dy, m1))*.25; fc *= .82+.30*hash12(floor(fp*9.))*exp(-D*.05); 
  float cw = web(fp); vec3 L = (uDome*.55+uRoom*.75+uSkyCol*.16)*(.85+.25*cw); if(uSunCol.r > .004) L += uSunCol*sunSh(vec3(p.x, .02, p.y), vec3(0,1,0))*uSunDir.y*(.35+1.5*cw);
  for(int i=0;i<2;i++){ vec3 l = uPL[i].xyz-vec3(fp.x, -1.05, fp.y); L += uPC[i]*uPL[i].w*l.y/length(l)*(.35+1.4*cw)*1.6/(1.+dot(l,l)*.045); }
  vec3 deep = fc*L*exp(-path*vec3(.34,.10,.07))*mix(.25, 1., edge)+uDome*vec3(.004,.02,.03);
  vec2 uv = gl_FragCoord.xy/uRes, off = N.xz*vec2(.5, .8)*min(1., 9./D+.12); vec3 rf = (textureLod(tRefl, uv+vec2(off.x, -abs(off.y)*.6), .3).rgb*2.+textureLod(tRefl, uv+vec2(off.x*.5, -off.y*1.4), 1.).rgb+textureLod(tRefl, uv+vec2(off.x*1.5, off.y*.4), 1.).rgb)*.25;
  vec3 col = mix(deep, rf, sat(F*1.08+.05)), R = reflect(-V, N); for(int i=0;i<2;i++){ vec3 l = normalize(uPL[i].xyz-vW); float k = sat(dot(R, l)); col += uPC[i]*uPL[i].w*(pow(k, 700.)*9.+pow(k, 60.)*.25)*(F+.05)*3.; }
  oC = vec4(anaFog(col, vW), 1.); }`;

export async function makeMosaic() {
  const [geo, seaGeo, sky, map, raw, bayT, porT, stT, arT, tA, tB, tI, tG] = await Promise.all([loadBin('assets/rotunda.bin'), loadBin('assets/sea.bin'), getSky(), fetch('assets/mosaic.json').then(r => r.json()), fetch('assets/mosaic_t.bin').then(r => r.arrayBuffer()), ...['rotunda_bay', 'rotunda_portal', 'rotunda_stairs', 'sea_arch'].map(n => loadTex(`assets/${n}.webp`, { clamp: true, aniso: 8 })), loadTex('assets/mosaic_a.webp'), loadTex('assets/mosaic_b.webp'), loadTex('assets/mosaic_l.webp'), loadTex('assets/mosaic_g.png', { nearest: true })]);
  tA.wrapT = tB.wrapT = tI.wrapT = tG.wrapT = THREE.ClampToEdgeWrapping;
  const scene = new THREE.Scene(), glow = new THREE.Scene(), rnd = rng(8), NF = G.uNF, lit = new Float32Array(12);
  const U = { uLM: v(2.2), tA: v(tA), tB: v(tB), tG: v(tG), tI: v(tI), uGr: v(groups()), uWave: v(WAVES.map((t, i) => V4(t, i ? 4 : 4.6, waveStar(i), 0))), uPL: v([V4(), V4()]), uPC: v([V3(1.0, .56, .18), V3(.22, .55, 1.25)]), uRoom: v(V3()), uWinC: v(V3()), uDome: v(V3()), uLampI: v(V3()), uRun: v(Array.from({ length: 4 }, () => V4(-99, 1, 0, 0))), uVort: v(V4()), uLit: v(lit) };
  const add = (g, mat, cast = true) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; if (cast) m.userData.depth = depthOnly(mat); scene.add(m); return m; };
  const mat = (vs, tx) => material(vs, ROT_FS, { ...U, tLM: v(tx) }, { defines: tx ? {} : { NOLM: 1 } });
  const bays = Array.from({ length: 12 }, (_, j) => j).filter(j => j !== 6).flatMap(j => [j * TAU / 12, j]);
  add(instanced(geo.bay, { iB: [2, bays] }, 11), mat(BAY_VS, bayT)); add(instanced(geo.portal, { iB: [2, [Math.PI, 6]] }, 1), mat(BAY_VS, porT)); const stairs = add(instanced(geo.stairs, { iB: [2, [Math.PI, 1]] }, 1), mat(BAY_VS, stT), false);
  add(instanced(geo.hanging, { iB: [2, Array.from({ length: 12 }, (_, j) => [j * TAU / 12, j]).flat()] }, 12), mat(HANG_VS, null), false);
  // white arches over the stairs, half lost in the fog
  const arches = add(instanced(seaGeo.arch, { iA: [4, [[-30, 2.4, .62], [-39, 6.2, .70], [-48, 10, .80], [-57, 14, .92]].flatMap(([x, y, s]) => [x, y, 0, s])] }, 4), mat(ARCH_VS, arT), false);

  // ---- tiles in flight
  const T = new Float32Array(raw), n = T.length / 8, iT = [], iC = []; for (let i = 0; i < n; i++) { iT.push(T[i * 8], T[i * 8 + 1], T[i * 8 + 2], T[i * 8 + 3]); iC.push(T[i * 8 + 4], T[i * 8 + 5], T[i * 8 + 6], T[i * 8 + 7]); }
  const box = new THREE.BoxGeometry(1, 1, .32); box.deleteAttribute('uv'); const fly = add(instanced(box, { iT: [4, iT], iC: [4, iC] }, n), material(TILE_VS, TILE_FS, U), false);

  // ---- pool
  const rings = Array.from({ length: 28 }, () => V4(0, 0, -99, 0)), poolMat = material(`out vec3 vW; void main(){ vW = vec3(position.x, 0., position.y); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`, POOL_FS, { ...U, tRefl: v(null), uRing: v(rings) }, { side: THREE.DoubleSide });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(13.45, 64), poolMat); pool.frustumCulled = false; pool.renderOrder = 50; scene.add(pool);
  const drips = []; for (const h of M.hits) if (h[0] > 264 && h[0] < 392 && h[1] > .6) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 11; drips.push([r * Math.cos(a), r * Math.sin(a), h[0], h[0] < 317 ? .8 : .45]); } for (const h of span(M.harp, 371, 392)) if (h[2] > .4) drips.push([0, 0, h[0], .5, 1]); drips.sort((a, b) => a[2] - b[2]); const dripT = drips.map(d => [d[2]]);

  // ---- white birds come off the day dome, circle, and go back up into the eclipse
  const bd = [], be = []; map.birds.forEach(([th, s], i) => { bd.push(th, s, [340.19, 341.0, 342.08, 344.5, 345.32, 346.4, 348.81, 349.62][i % 8] + (i >> 3) * .25, 0); be.push(rnd() * TAU, (rnd() < .25 ? -1 : 1) * (.36 + rnd() * .25), rnd(), 1); });
  const birds = makeBirds(seaGeo.bird, bd, be, /* glsl */`vec3 at(float t){ float a = t-iP.z, u = smoothstep(0., 4.5, a), p = max(iP.y-15., 0.)/17., o = smoothstep(365., 371., t); vec3 W = vec3(16.7*cos(p)*cos(iP.x), 15.+16.7*sin(p), 16.7*cos(p)*sin(iP.x)); float f = iP.x+iQ.y*a, r = (4.+4.5*iQ.z)*(1.-.85*o); return mix(W, vec3(r*cos(f), 9.+7.*fract(iQ.z*7.)+1.5*sin(t*.5+iQ.z*30.)+o*14., r*sin(f)), u); }`,
    /* glsl */`uniform vec3 uDome, uRoom; vec3 feather(vec3 p, vec3 n){      // still made of tiles
      vec2 q = p.xz*vec2(24., 27.); q.x += .5*mod(floor(q.y), 2.); vec2 id = floor(q), e = abs(fract(q)-.5); vec3 h = hash32(id+17.); float s = abs(p.x), px = fwidth(q.x)+fwidth(q.y), gr = mix(smoothstep(.49, .40, max(e.x, e.y)), .85, sat(px*1.6)); n = normalize(n+(h-.5)*.55);
      vec3 c = mix(vec3(.95,.94,.88), vec3(.66,.84,.95), h.x*h.x*.8); c = mix(c, vec3(.10,.34,.74), smoothstep(.70, .74, s+.10*h.y)); float g = step(.90, h.z)+step(.93, s+.05*h.y); c = mix(c, vec3(1.,.72,.26), sat(g));
      vec3 R = reflect(normalize(vW-uCam), n); return c*mix(.22, 1., gr)*(uSkyCol*.34+uDome*.35+uRoom*.35+uSunCol*(.10+.30*abs(dot(n, uSunDir))))+uSunCol*gr*pow(sat(dot(R, uSunDir)), 40.)*(.5+sat(g)*1.5); }`, { uDome: U.uDome, uRoom: U.uRoom }); scene.add(birds); birds.material.uniforms.uFlock.value.set(0, 0);

  // ---- light sprites
  const sprite = (vs, attrs, count, fs = GLOW_FS) => { const g = new THREE.Mesh(instanced(quadGeo(), attrs, count), material(`out vec2 vQ; out vec4 vC; out float vZ; ${RY} void put(vec3 p, vec3 c, float s){ vec4 q = viewMatrix*vec4(p, 1.); vZ = -q.z; q.xy += position.xy*s; vQ = position.xy; vC = vec4(c, s); gl_Position = projectionMatrix*q; if(dot(c, vec3(1.)) < 1e-4) gl_Position = vec4(2.,2.,2.,1.); }\n` + vs, fs, { ...U, uNF: NF, tDepth: G.tDepth, tShadow: G.tShadow }, GLOW_BLEND)); g.frustumCulled = false; glow.add(g); return g; };
  sprite(`in vec2 iB; uniform float uLit[12]; uniform vec3 uLampI; void main(){ put(ry(vec3(17.65, 5.75, 0.), iB.x), uLampCol*uLit[int(iB.y+.5)]*uLampI.y*.11, 2.6); }`, { iB: [2, Array.from({ length: 12 }, (_, j) => [j * TAU / 12, j]).flat()] }, 12);
  sprite(`in vec2 iB; uniform float uLit[12]; uniform vec3 uLampI; void main(){ float j = float(gl_InstanceID&7)*.7854; put(ry(vec3(17.65+.63*cos(j), 5.68, .63*sin(j)), iB.x), uLampCol*uLit[int(iB.y+.5)]*uLampI.y*.5*(.9+.1*sin(uT*5.+j*9.+iB.y)), .34); }`, { iB: [2, Array.from({ length: 96 }, (_, i) => [(i >> 3) * TAU / 12, i >> 3]).flat()] }, 96);
  sprite(`in vec4 iS; uniform vec3 uLampI; void main(){ vec3 p = vec3(-17.-(1.7+iS.x*3.1), .35+(.4+iS.x*3.1)*.4839+1.96, iS.y*2.96); put(p, uLampCol*uLampI.z*.42, 1.5); }`, { iS: [4, Array.from({ length: 26 }, (_, i) => [i >> 1, i % 2 ? 1 : -1, 0, 0]).flat()] }, 26);
  // gold dust: only seen where a sunbeam or one of the two lights catches it
  sprite(/* glsl */`uniform mat4 uShadowM; uniform highp sampler2DShadow tShadow; uniform vec4 uPL[2]; uniform vec3 uPC[2]; void main(){ vec3 h = hash31(float(gl_InstanceID)*1.7+5.); float a = h.x*6.283+uT*.02*(h.y-.5), r = sqrt(h.y)*14.; vec3 p = vec3(r*cos(a), .4+fract(h.z+uT*(.004+.006*h.x))*20., r*sin(a))+.5*sin(vec3(1.,.7,1.3)*uT*.23+h*40.); vec3 s = (uShadowM*vec4(p, 1.)).xyz; float sh = uSunCol.r > .01 ? textureLod(tShadow, vec3(s.xy, s.z-.001), 0.) : 0.; float tw = pow(.5+.5*sin(uT*(1.+2.*h.y)+h.z*60.), 6.);
    vec3 c = uSunCol*sh*(.012+.16*tw); for(int i=0;i<2;i++){ vec3 l = uPL[i].xyz-p; c += uPC[i]*uPL[i].w*(.004+.035*tw)/(.3+dot(l,l)*.25); } put(p, c, .05+.03*h.y); }`, {}, 1400);
  const NS = map.stars.length, stF = new Float32Array(NS), stars = sprite(`in vec3 iP; in float iF; void main(){ put(iP, mix(vec3(1.,.78,.42), vec3(.75,.88,1.), fract(float(gl_InstanceID)*.37)*.4)*iF, .42+.42*min(iF, 3.)); }`, { iP: [3, map.stars.flatMap(([th, s]) => shell(th, s, .25))], iF: [1, stF] }, NS, GLOW_FS.replace('float g = ', 'float g = (exp(-abs(vQ.x)*42.)*exp(-abs(vQ.y)*4.)+exp(-abs(vQ.y)*42.)*exp(-abs(vQ.x)*4.))*.9+').replace('.55+', '.22+')), sF = stars.geometry.getAttribute('iF'); sF.setUsage(THREE.DynamicDrawUsage);
  // the harp draws constellations: each note lights a star (pitch chooses the ring) and a line runs to it from the last one
  const ringOf = []; map.stars.forEach(([, s], i) => { const q = ringOf[ringOf.length - 1]; if (q && Math.abs(map.stars[q[0]][1] - s) < .05) q.push(i); else ringOf.push([i]); });
  const constel = []; { let az = .1, lastT = 0; for (const h of span(M.harp, 316.3, 391)) { if (h[2] < .45 || h[0] - lastT < .13) continue; lastT = h[0]; az += .055 + .05 * ((h[1] * 7) % 5) / 5 * ((h[1] * 3) % 2 ? 1 : -.4); const q = ringOf[clamp(Math.round((h[1] - 47) / 34 * (ringOf.length - 1)), 0, ringOf.length - 1)]; constel.push([h[0], q[Math.floor((az % 1) * q.length)], h[2]]); } }
  const lines = sprite(`in vec4 iA, iB; void main(){ vec4 a = viewMatrix*vec4(iA.xyz, 1.), b = viewMatrix*vec4(mix(iA.xyz, iB.xyz, iB.w), 1.); vec2 d = normalize(b.xy/-b.z-a.xy/-a.z+1e-5); vec4 q = mix(a, b, position.x*.5+.5); vZ = -q.z; q.xy += vec2(-d.y, d.x)*position.y*.085; vQ = vec2(position.x*.55, position.y); vC = vec4(vec3(1.,.80,.46)*iA.w, .5); gl_Position = projectionMatrix*q; if(iA.w < .002) gl_Position = vec4(2.,2.,2.,1.); }`, { iA: [4, new Float32Array(256)], iB: [4, new Float32Array(256)] }, 64), lA = lines.geometry.getAttribute('iA'), lB = lines.geometry.getAttribute('iB'); lA.setUsage(THREE.DynamicDrawUsage); lB.setUsage(THREE.DynamicDrawUsage);
  const NL = map.lamps.length, lF = new Float32Array(NL), halo = sprite(`in vec4 iP; in float iF; void main(){ put(iP.xyz, (iP.w > 0. ? vec3(1.5,.72,.24) : vec3(.45,.85,1.6))*iF, 1.15); }`, { iP: [4, map.lamps.flatMap(([th, s, , side]) => [...shell(th, s, .3), side])], iF: [1, lF] }, NL), hF = halo.geometry.getAttribute('iF'); hF.setUsage(THREE.DynamicDrawUsage);
  const NT = 60, iD = new Float32Array(NT * 2 * 4), iE = new Float32Array(NT * 2 * 4), tr = sprite('in vec4 iD, iE; void main(){ put(iD.xyz, iE.rgb, iD.w); }', { iD: [4, iD], iE: [4, iE] }, NT * 2), dD = tr.geometry.getAttribute('iD'), dE = tr.geometry.getAttribute('iE'); dD.setUsage(THREE.DynamicDrawUsage); dE.setUsage(THREE.DynamicDrawUsage);

  // the melody written in the air: a ribbon that follows each light and fades over some seconds
  const NR = 220, rib = new THREE.BufferGeometry(), rP = new THREE.BufferAttribute(new Float32Array(NR * 2 * 2 * 3), 3), rT = new THREE.BufferAttribute(new Float32Array(NR * 2 * 2 * 3), 3), rS = new THREE.BufferAttribute(new Float32Array(NR * 2 * 2 * 3), 3), rI = []; for (let k = 0; k < 2; k++) for (let i = 0; i < NR - 1; i++) { const a = (k * NR + i) * 2; rI.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } rib.setAttribute('position', rP); rib.setAttribute('aT', rT); rib.setAttribute('aS', rS); rib.setIndex(rI); for (const a of [rP, rT, rS]) a.setUsage(THREE.DynamicDrawUsage);
  const ribbon = new THREE.Mesh(rib, material(/* glsl */`in vec3 aT, aS; out vec3 vC; out float vS, vZ; uniform vec3 uPC[2]; void main(){ vec4 q = viewMatrix*vec4(position, 1.); vec3 d = mat3(viewMatrix)*aT; vec2 e = normalize(d.xy+q.xy/-q.z*d.z+1e-6); q.xy += vec2(-e.y, e.x)*aS.x*(.035+.05*aS.z); vS = aS.x; vZ = -q.z; vC = mix(uPC[int(aS.y)], vec3(dot(uPC[int(aS.y)], vec3(.33))), .25)*aS.z; gl_Position = projectionMatrix*q; }`, /* glsl */`in vec3 vC; in float vS, vZ; uniform sampler2D tDepth; uniform vec2 uNF; void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, d = uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); oC = vec4(vC*(exp(-vS*vS*22.)*1.6+exp(-vS*vS*3.5)*.30*(1.-vS*vS))*step(vZ, d), 1.); }`, { ...U, uNF: NF, tDepth: G.tDepth }, { ...GLOW_BLEND, side: THREE.DoubleSide })); ribbon.frustumCulled = false; glow.add(ribbon);

  // ---- two lights. Gold flies as high as the flute is singing, blue hops on every harp note; they circle, then leave together.
  const F0 = 370, FPS = 50, tab = { h: [[], []], a: [[], []] }; { const hv = [0, 0], h = [3, 2.2], a = [0, Math.PI], av = [0, 0]; const hn = span(M.harp, F0 - 1, 415).filter(x => x[2] > .3).map(x => [x[0], x[1]]); let fp = 66; for (let i = 0; i < 46 * FPS; i++) { const t = F0 + i / FPS, [m, am] = contour(M.flute[0], t); if (am > .04 && m > 0) fp = m; const j = last(hn, t), hp = j < 0 ? 62 : hn[j][1], hop = j < 0 ? 1 : Math.exp(-(t - hn[j][0]) * 5); const tg = [1.7 + clamp((fp - 57) / 20) * 6.6, 1.4 + clamp((hp - 52) / 26) * 6.2]; const w = [2.5, 3.3], sp = [.36 + .9 * am, .22 + 1.1 * hop + .55 * clamp((a[0] - a[1] + Math.PI) * .5, -1, 1) * smooth(378, 388, t)];
    for (let k = 0; k < 2; k++) { hv[k] += (w[k] * w[k] * (tg[k] - h[k]) - 2 * w[k] * hv[k]) / FPS; h[k] += hv[k] / FPS; av[k] += (sp[k] - av[k]) * 2.2 / FPS; a[k] += av[k] / FPS; tab.h[k].push(h[k]); tab.a[k].push(a[k]); } } }
  const look = (arr, t) => { const f = clamp((t - F0) * FPS, 0, arr.length - 1.001), i = f | 0; return lerp(arr[i], arr[i + 1], f - i); };
  const lightAt = (k, t) => { const a = look(tab.a[k], t), h = look(tab.h[k], t), r = (k ? 5.2 : 4.4) + 1.6 * Math.sin(t * .31 + k * 2), out = smooth(386, 391.5, t), go = key(t, [[388, 3], [391.5, -11], [395, -18.5], [400, -30], [407, -46], [413, -64]], lin), q = t * 1.5 + k * Math.PI, d = Math.max(0, -go - 18.3); const A = cyl(r, a, h), B = [go, 2.9 + d * .484 + .9 * Math.sin(q), 1.0 * Math.cos(q)]; return A.map((x, i) => lerp(x, B[i], out)); };

  // ---------------- camera ----------------
  const mid = t => { const m = [0, 0, 0]; for (let i = -4; i <= 4; i++) for (const k of [0, 1]) lightAt(k, clamp(t + i * .3, 371, 388)).forEach((x, j) => { m[j] += x / 18; }); return m; };
  const ah = k => Math.PI - .40 - (Math.PI - .67) * (k + .5) / 24;
  const shots = [
    { t: 0, f: t => path(t, [[265.9, [10.8, 1.35, 2.6], [-14, 10.4, -.8], 64], [273, [8.2, 2.3, 2.0], [-15, 12.2, -.6], 60], [279, [3.6, 6.8, .9], [-16.4, 16.2, 0], 50], [284.5, [-1.2, 12.6, 0], [-16.6, 18.1, 0], 43]]) },
    { t: 284.5, f: t => { const k = (t - 284.9) / 1.40, th = ah(k); return [...cyl(7.4, th + .50, 15.4), ...cyl(16.5, th + .02, 18.15), 45, 0]; } },
    // under the dome the camera looks straight up, where "up" has no meaning: there the top of the picture points away from the way we came
    { t: 299.8, f: t => { const w = smooth(314.3, 316.4, t) - smooth(336.1, 341.6, t); return [...path(t, [[299.8, cyl(8.6, TAU - ah(9) - .55, 15.0), cyl(16.6, TAU - ah(10.5), 18.1), 46], [306.4, cyl(7.0, TAU - ah(14.5) - .62, 14.2), cyl(16.6, TAU - ah(16), 18.1), 47], [311.4, cyl(5.6, TAU - ah(19.5) - 1.05, 13), cyl(16.6, TAU - ah(22), 18.0), 50], [314.3, [-5.6, 11.4, -1.0], [16.6, 18.4, 0], 52], [316.4, [-4.0, 7.6, -.5], [.3, 31, .1], 74], [321.5, [-3.6, 3.4, .2], [.2, 31, 0], 82, .22], [329, [-3.0, 11.5, 1.2], [.3, 31.6, .1], 64, .75], [336.1, [-2.2, 17.6, 1.5], [0, 31.8, 0], 52, 1.05], [341.6, [-9.4, 4.4, 4.4], [9, 16.6, -4], 66, 0], [347.5, [-10.9, 1.5, -1.2], [10, 13.4, 1.6], 64, 0]]), [-w, 1 - w, 0]]; } },
    // with the birds round the drum, then from the crown of the dome down on them and the floor of the pool
    { t: 344.5, f: t => { const a = 3.1 + (t - 344.5) * .40, u = (t - 344.5) / 6.2; return [...cyl(8.2, a, lerp(10.5, 13.5, u)), ...cyl(5.6, a + .95, lerp(13.2, 14.6, u)), 66, -.10]; } },
    { t: 350.69, f: t => { const u = (t - 350.69) / 4.03; return [lerp(3.2, 2.2, u), lerp(28.5, 25, u), .4, -.5, 0, 0, 62, .3 + .22 * u]; } },
    { t: 354.7, f: t => { const u = (t - 354.7) / 8.7, a = -2.4 + (t - 354.7) * .13; return [...cyl(9.6, a, lerp(1.2, 3.2, u)), ...cyl(4.5, a + Math.PI, lerp(15, 18.5, u)), lerp(72, 78, u), .10 * Math.sin(u * 3)]; } },
    { t: 363.37, f: t => { const u = (t - 363.37) / 7.9, a = 1.9 + (t - 363.37) * .15; return [...cyl(lerp(10.6, 9.4, u), a, lerp(24.2, 20.5, u)), ...cyl(5.5, a + Math.PI, lerp(5, 8.5, u)), lerp(70, 64, u), 0]; } },
    { t: 371.2, f: t => { const u = (t - 371.2) / 8.6, a = .85 + u * .55, m = mid(t); return [...cyl(lerp(12.2, 10.8, u), a, lerp(2.6, 1.5, u)), m[0], m[1] * .7 + 1.6, m[2], lerp(46, 40, u), 0]; } },
    { t: 379.83, f: t => { const u = (t - 379.83) / 8.6, a = 3.9 + u * .5, m = mid(t); return [...cyl(lerp(9.5, 11.4, u), a, lerp(.55, .9, u)), m[0], m[1] * .75 + .4, m[2], lerp(50, 46, u), 0]; } },
    { t: 388.4, f: t => path(t, [[388.4, [9.0, 1.7, 1.6], [-14, 5.8, -.2], 54], [393, [-3.6, 2.5, .5], [-22, 5.0, 0], 53], [396.4, [-13.4, 2.4, .1], [-27, 7.0, 0], 57], [400.5, [-22, 4.0, 0], [-34, 11.0, 0], 60], [407, [-35.5, 10.5, 0], [-47, 18.0, 0], 60], [414, [-50, 17.5, 0], [-61, 25, 0], 60], [420, [-55, 20, 0], [-66, 27.5, 0], 60]]) },
  ];

  return {
    scene, glow, name: 'mosaic', beforeReflect() { pool.visible = false; }, afterReflect() { pool.visible = true; },
    update(t, eng) {
      if (sky.parent !== scene) scene.add(sky);
      const L = eng.look; let c = 0; while (c < shots.length - 1 && t >= shots[c + 1].t) c++; const s = shots[c].f(t), dr = .0016;
      eng.setCam([s[0], s[1], s[2]], [s[3], s[4], s[5]], s[6], (s[7] ?? 0) + dr * 2 * Math.sin(t * .41), .2, 2000, s[8]); eng.cam.rotateX(dr * Math.sin(t * .53)); eng.cam.rotateY(dr * Math.sin(t * .37)); eng.cam.updateMatrixWorld();

      // ---- light: cool morning on bare plaster, dusk as the lamps come on, night, a golden day, night again, then white fog
      const day = key(t, [[266, 1], [284, .80], [300, .42], [312, .20], [316.2, .06], [335.9, .06], [337.5, .55], [342, .80], [345, .60], [354.7, .66], [367, .72], [371.6, .035], [392, .03]]);
      const warm = key(t, [[266, .25], [300, .8], [314, .9], [336, .8], [342, .85], [371, .8]]), sun = key(t, [[266, .55], [284, .8], [298, .5], [306, 0], [336.6, 0], [341, 1], [354, 1], [367, .9], [370.9, 0]]);
      const az = key(t, [[266, 2.62], [306, 2.95], [306.1, .2], [336, .55], [371, 1.45], [371.01, 3.4], [396, 3.7]], lin), el = key(t, [[266, .50], [306, .36], [336, .44], [354, .52], [371, .58], [371.01, .56]]);
      G.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); const moon = key(t, [[310, 0], [317, 1], [335.6, 1], [336.6, 0], [371, 0], [374, .9], [390, .8], [396, 0]]); G.uSunCol.value.set(5.0 * sun + .42 * moon, lerp(4.5, 3.5, warm) * sun + .66 * moon, lerp(3.8, 1.95, warm) * sun + 1.25 * moon);
      const night = 1 - smooth(.03, .5, day), out = smooth(388, 412, t);
      G.uSkyCol.value.set(lerp(.95, 1.05, warm) * day + .022, lerp(1.10, .84, warm) * day + .040, lerp(1.35, .66, warm) * day + .095); { const m = key(t, [[315.5, 0], [317, 1], [335.6, 1], [336.4, 0]]); G.uSkyCol.value.x += .04 * m; G.uSkyCol.value.y += .075 * m; G.uSkyCol.value.z += .17 * m; }
      let nl = 0; const lampOn = PAIRS.slice(6, 18), dim = key(t, [[336, 1], [340, .22], [354.7, .4], [370.5, .65], [373, .17], [388, .17], [394, .4]]); for (let j = 0; j < 12; j++) { const q = lampOn[(j * 5) % 12], a = t - q; lit[j] = a > 0 ? (1 + 2 * Math.exp(-a * 2.4)) * dim : 0; nl += a > 0 ? 1 / 12 : 0; }
      G.uLampCol.value.set(2.6, 1.30, .46); U.uLampI.value.set(nl * dim * .62, 1, key(t, [[388, .25], [396, 1], [406, 1], [412, .25]]));
      const lamp = U.uLampI.value.x, laid = smooth(268, 300, t), gold = inWaveAvg(t); const rm = [lerp(.42, .40, laid) * day + .034 + lamp * .42, lerp(.46, .25, laid) * day + .030 + lamp * .20, lerp(.52, .10, laid) * day + .040 + lamp * .06]; U.uRoom.value.set(...rm);
      U.uDome.value.set(lerp(lerp(.40, .10, smooth(314, 317, t)), .95, gold) * (day + .10), lerp(lerp(.44, .16, smooth(314, 317, t)), .66, gold) * (day + .10), lerp(lerp(.50, .52, smooth(314, 317, t)), .30, gold) * (day + .16));
      U.uWinC.value.set(G.uSkyCol.value.x * 3.4, G.uSkyCol.value.y * 3.4, G.uSkyCol.value.z * 3.8);
      const W = key(t, [[388, .10], [394, .34], [398, .72], [403, 1.1], [409, 1.5]]); G.uHorCol.value.set(.74 * W, .80 * W + .01, .90 * W + .04); G.uGndCol.value.set(U.uRoom.value.x * .5 + G.uSkyCol.value.x * .10, U.uRoom.value.y * .5 + G.uSkyCol.value.y * .10, U.uRoom.value.z * .5 + G.uSkyCol.value.z * .10);
      const sd = lerp(day, .8, out) * 1.5 + .02; sky.userData.update(t, { top: [.10 * sd, .22 * sd, .60 * sd + .02], mid: [.30 * sd, .44 * sd, .80 * sd + .03], light: Math.min(1, sd), bank: [1, 0], eclipse: null, corona: 0, glare: () => 0, cloud: [.5, .3, 1, .2], drift: [t * .004, t * .002], burst: null });

      // ---- score -> room
      const run = U.uRun.value; let q = 0; for (let i = STRONG.length - 1; i >= 0 && q < 4; i--) { const a = t - STRONG[i]; if (a < 0 || a > 6) continue; run[q++].set(STRONG[i], 11, i * 2.4, 2.6 * Math.exp(-a * .7)); } for (; q < 4; q++) run[q].set(-99, 1, 0, 0);
      const vo = key(t, [[354.3, 0], [357.5, 1], [367.7, 1], [371.2, 0]]); U.uVort.value.set(t > 354.3 && t < 371.3 ? vo : 0, (t - 354) * 1.05, key(t, [[354, 0], [367, 0], [371.2, 1.6]]), 0); fly.visible = t < 334 || U.uVort.value.x > 0;
      birds.visible = t > 340 && t < 371.2; stairs.visible = arches.visible = c === shots.length - 1 || Math.cos(Math.atan2(s[5] - s[2], s[3] - s[0]) - Math.PI) > .3;
      for (let i = 0; i < NS; i++) { const [th, st] = map.stars[i], born = 314.29 + 1.15 * ((st - 22.35) / 14.3), a = t - born; stF[i] = a > 0 ? 1.7 * Math.exp(-a * 1.8) + (t > 316 ? night * (.05 + .06 * Math.sin(t * (1 + (i % 7) * .3) + i)) : 0) : 0; }
      let nl_ = 0; if (t > 316 && t < 392) for (let i = last(constel, t + .14); i >= 0; i--) { const [tn, id, vel] = constel[i], a = t - tn; if (a > 6) break; const [th, st] = map.stars[id], up = 1 - inWave(t, th, st); if (a > 0) stF[id] += up * vel * (2.8 * Math.exp(-a * 2.2) + .75 * Math.exp(-a * .55)) * smooth(0, .03, a);
        const p = constel[i - 1]; if (p && tn - p[0] < 1.6 && nl_ < 64) { const [t2, s2] = map.stars[p[1]], o = nl_++ * 4, w = clamp((a + .14) / .14); lA.array.set([...shell(t2, s2, .25), up * vel * (.9 * Math.exp(-Math.max(a, 0) * 1.6) + .55 * Math.exp(-Math.max(a, 0) * .55))], o); lB.array.set([...shell(th, st, .25), w], o); } }
      for (; nl_ < 64; nl_++) lA.array[nl_ * 4 + 3] = 0; lA.needsUpdate = lB.needsUpdate = true;
      sF.array.set(stF); sF.needsUpdate = true;
      for (let i = 0; i < NL; i++) { const a = t - PAIRS[map.lamps[i][2]]; lF[i] = a > 0 ? (.10 + 1.1 * Math.exp(-a * 2.2)) * (.35 + .65 * (1 - day)) * key(t, [[336, 1], [341, .3], [371, .6], [392, .4]]) : 0; } hF.array.set(lF); hF.needsUpdate = true;
      const on = smooth(370.9, 372.2, t) * (1 - smooth(407, 412, t)), fa = contour(M.flute[0], t)[1], ph = env('pluck', t); for (let k = 0; k < 2; k++) { const p = lightAt(k, t), I = on * (k ? .75 + .9 * ph : .75 + 1.1 * fa) * 1.0; U.uPL.value[k].set(...p, I * (k ? 3.2 : 3.4) * lerp(1, .4, smooth(389, 393, t))); const col = U.uPC.value[k]; for (let i = 0; i < NT; i++) { const a = i ? .02 + i * .032 : 0, e = i ? lightAt(k, t - a) : p, o = (k * NT + i) * 4, j = i ? [Math.sin(i * 12.9 + k) * .10 * a, -a * a * .16 + Math.sin(i * 7.7) * .08 * a, Math.sin(i * 5.3) * .10 * a] : [0, 0, 0], g = i ? I * .42 * Math.exp(-a * 2.1) * (i % 3 ? .55 : 1.5) : I * 2.4; iD.set([e[0] + j[0], e[1] + j[1], e[2] + j[2], i ? .20 : 1.25], o); iE.set([col.x * g + (i ? 0 : g * .25), col.y * g + (i ? 0 : g * .25), col.z * g + (i ? 0 : g * .25), 0], o); } }
      ribbon.visible = on > 0; if (on > 0) { for (let k = 0; k < 2; k++) for (let i = 0; i < NR; i++) { const a = i * .036, p = lightAt(k, t - a), q = lightAt(k, t - a - .03), o = (k * NR + i) * 2, w = on * .85 * Math.exp(-a * .36) * smooth(371, 371.6, t - a) * (1 - i / NR) * (1 - .8 * smooth(388, 392, t)); for (const e of [0, 1]) { rP.setXYZ(o + e, ...p); rT.setXYZ(o + e, p[0] - q[0] + 1e-5, p[1] - q[1], p[2] - q[2]); rS.setXYZ(o + e, e * 2 - 1, k, w); } } rP.needsUpdate = rT.needsUpdate = rS.needsUpdate = true; }
      dD.array.set(iD); dE.array.set(iE); dD.needsUpdate = dE.needsUpdate = true;
      let m = 0; for (let i = last(dripT, t); i >= 0 && m < 28; i--) { const d = drips[i]; if (t - d[2] > 13) break; if (d[4]) { const p = lightAt(1, d[2]); rings[m++].set(p[0], p[2], d[2], d[3]); } else rings[m++].set(...d); } for (; m < 28; m++) rings[m].set(0, 0, -99, 0);
      poolMat.uniforms.tRefl.value = eng.t.refl.texture; L.reflect = s[0] > -16 && c !== 1 ? 0 : null;

      eng.shadow(scene, G.uSunCol.value.z > .004 ? 'm' + az.toFixed(4) : 'dark', V3(0, 13, 0), 24);
      L.fogDens = FOG; L.fogSteps = 40; L.fog = { layer: [key(t, [[266, .035], [284, .02], [336, .02], [371, .05], [392, .05]]), key(t, [[388, .030], [396, .05], [404, .085], [412, .16]]), 1.6, -24], noise: [.045, .30, 120, 0], haze: [key(t, [[266, .016], [270, .0105], [284, .009], [312, .008], [336, .006], [341, .017], [354, .016], [371, .012], [392, .010]]), 300, .45, 0], light: [key(t, [[266, .50], [336, .50], [371, .5]]), .75, G.uSunCol.value.z > .004 ? 1 : 0, 0], wind: [t * .012, -t * .010, t * .006] };
      G.uAna.value.set(.004, 200, 50, 0); G.uAnaCol.value.set(0, 0, 0, 0);
      L.exposure = key(t, [[266, .92], [284, .98], [312, 1.22], [317, 1.5], [335.5, 1.5], [338, 1.05], [342, .86], [354, .86], [369, .95], [373, 1.38], [388, 1.38], [396, 1.2], [405, 1.0]]); L.sat = 1.10; L.contrast = .22; L.bloom = key(t, [[266, .30], [270, .16], [314, .18], [336, .20], [371, .20], [373, .26], [396, .24]]); L.vig = .42;
      L.fade = t < 300 ? [1, .97, .88, 1 - smooth(266, 268.4, t)] : [.90, .94, 1, smooth(407.5, 413, t)];
      return shots[c].t;
    },
  };
  function inWaveAvg(t) { let s = 0; for (const d of [23, 26, 29, 32, 35, 39]) s += inWave(t, .13, d); return s / 6; }
}
