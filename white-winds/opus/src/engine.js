// Renderer: HDR scene (4x MSAA) -> raymarched fog (half res, temporal) -> glows -> depth of field -> bloom -> grade.
import * as THREE from '../vendor/three.module.js';
import { COMMON, FSQ } from './glsl.js';
export { THREE };

THREE.ColorManagement.enabled = false;
const v = (value) => ({ value });
// uniforms every material shares by reference
export const G = {
  uT: v(0), uRes: v(new THREE.Vector2(1, 1)), uCam: v(new THREE.Vector3()),
  uSunDir: v(new THREE.Vector3(0, 1, 0)), uSunCol: v(new THREE.Vector3(1, 1, 1)), uSkyCol: v(new THREE.Vector3(1, 1, 1)), uHorCol: v(new THREE.Vector3(1, 1, 1)),
  uGndCol: v(new THREE.Vector3()), uLampCol: v(new THREE.Vector3(1, .6, .3)),
  tNoise: v(null), tBlue: v(null), tStucco: v(null), tWater: v(null), uAna: v(new THREE.Vector4()), uAnaCol: v(new THREE.Vector4()),
  uInvVP: v(new THREE.Matrix4()), uVP: v(new THREE.Matrix4()), uPrevVP: v(new THREE.Matrix4()), uFrame: v(0), uClip: v(-1e9), uNF: v(new THREE.Vector2(.3, 5000)),
  tDepth: v(null), tShadow: v(null), uShadowM: v(new THREE.Matrix4()), uPl: v(new THREE.Vector4(0, 0, 0, 0)), uTerm: v(new THREE.Vector3(0, 1, 0)),
};

export function material(vs, fs, uniforms = {}, opts = {}) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: COMMON + 'uniform float uClip;\n' + vs, fragmentShader: COMMON + 'layout(location=0) out vec4 oC;\nuniform float uClip;\n' + fs, uniforms: { ...G, ...uniforms }, ...opts });
  return m;
}
export function pass(fs, uniforms = {}, opts = {}) {
  const { outs = 'layout(location=0) out vec4 oC;\n', ...o } = opts;
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FSQ, fragmentShader: COMMON + outs + 'in vec2 vUv;\n' + fs, uniforms: { ...G, ...uniforms }, depthTest: false, depthWrite: false, ...o });
}
const depthFrag = 'void main(){}';
// same vertex shader, no colour: used for the sun's shadow map
export function depthOnly(mat, defines = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: mat.vertexShader, fragmentShader: 'precision highp float; out vec4 o; void main(){ o = vec4(1.); }', uniforms: mat.uniforms, defines: { ...mat.defines, ...defines }, side: THREE.DoubleSide });
}

// ---- assets ----
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };   // worlds share files
export const loadBin = url => once(url, () => readBin(url));
export const loadTex = (url, o = {}) => once(url, () => readTex(url, o));
async function readBin(url) {
  const buf = await (await fetch(url)).arrayBuffer(); const n = new Uint32Array(buf, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); const base = 4 + n; const out = {};
  for (const [name, r] of Object.entries(head)) {
    const g = new THREE.BufferGeometry();
    for (const [k, d] of Object.entries(r)) {
      if (k === 'bounds') continue;
      const [off, len, type, size] = d;
      if (k === 'index') g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, base + off, len), 1));
      else g.setAttribute(k, type === 'i8n' ? new THREE.BufferAttribute(new Int8Array(buf, base + off, len), size, true) : new THREE.BufferAttribute(new Float32Array(buf, base + off, len), size));
    }
    const [a, b] = r.bounds; g.boundingBox = new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    out[name] = g;
  }
  return out;
}
async function readTex(url, o) {
  const img = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: o.flip === false ? 'none' : 'flipY' });
  const t = new THREE.Texture(img); t.flipY = false; t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.minFilter = o.nearest ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; t.magFilter = o.nearest ? THREE.NearestFilter : THREE.LinearFilter; t.generateMipmaps = !o.nearest; t.anisotropy = o.nearest ? 1 : (o.aniso ?? 8); t.needsUpdate = true;
  return t;
}
export async function loadCommon() {
  const [n, blue, stucco, water] = await Promise.all([fetch('assets/noise3d.bin').then(r => r.arrayBuffer()), loadTex('assets/blue.png', { nearest: true }), loadTex('assets/stucco.png'), loadTex('assets/water.png')]);
  const t = new THREE.Data3DTexture(new Uint8Array(n), 128, 128, 128); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  G.tNoise.value = t; G.tBlue.value = blue; G.tStucco.value = stucco; G.tWater.value = water;
}

// ---- fog raymarch ----
const FOG_LIB = /* glsl */`
uniform mat4 uInvVP, uVP, uPrevVP, uShadowM; uniform float uFrame; uniform sampler2D tDepth; uniform sampler2DShadow tShadow;
uniform vec4 uF0;   // density, top height, thickness, erosion
uniform vec4 uF1;   // noise scale, detail amount, far distance, floor height
uniform vec4 uF2;   // haze density (uniform), haze falloff height, sun phase g, self shadow
uniform vec4 uF3;   // sun scatter, ambient scatter, shadow on, near clearing radius
uniform vec3 uWind, uAmb;   // uAmb: tint of the light from the sky
vec3 worldAt(vec2 uv, float z){ vec4 p = uInvVP*vec4(uv*2.-1., z*2.-1., 1.); return p.xyz/p.w; }
`;
export const FOG_DEFAULT_DENSITY = /* glsl */`
vec2 density(vec3 p, bool detail){          // x: cloud layer, y: thin haze
  float haze = uF2.x*exp(-max(p.y-uF1.w, 0.)/uF2.y);
  float b = sat((uF0.y-p.y)/uF0.z);
  if(b <= 0.) return vec2(0., haze);
  vec3 q = p*uF1.x; q.y *= 1.5; q += uWind;
  float n = textureLod(tNoise, q, 0.).r; n = mix(n, textureLod(tNoise, q*.23+.37, 0.).r, .45); n = sat((n-.42)*2.1+.5);
  if(detail) n -= (1.-textureLod(tNoise, q*5.1+uWind*1.7, 0.).g)*uF1.y;
  float d = sat(b*(1.+uF0.w)-(1.-n)*uF0.w*1.35);
  return vec2(d*uF0.x, haze);
}
vec3 ambient(vec3 p){ return mix(uGndCol, uSkyCol, sat(.5+.5*(p.y-uF0.y+uF0.z)/uF0.z))*uAmb; }`;
// a density function may bring its own march limits (BOUNDS), sun visibility (SUNVIS) and step spread (STEPK)
const fogFrag = (dens, steps) => FOG_LIB + dens + /* glsl */`
#ifndef SUNVIS
#define SUNVIS(p) 1.
#endif
#ifndef STEPK
#define STEPK 3.2
#define DETAIL 260.
#endif
float shadowAt(vec3 p){ if(uF3.z < .5) return 1.; vec3 s = (uShadowM*vec4(p, 1.)).xyz; if(any(lessThan(s, vec3(0.)))||any(greaterThan(s, vec3(1.)))) return 1.; return texture(tShadow, vec3(s.xy, s.z-.0012)); }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px*2, 0).r;
  vec3 far = worldAt(vUv, z); vec3 rd = far-uCam; float D = length(rd); rd /= D; D = min(D, uF1.z);
  float bn = fract(texelFetch(tBlue, px&63, 0).r+uFrame*.61803399);
  // clip the march to the slab that holds the cloud layer, haze is integrated along with it
  float t0 = .4+uF3.w, t1 = D;
#ifdef BOUNDS
  bounds(rd, t0, t1);
#else
  float slabTop = max(uF0.y, uF1.w+uF2.y*3.);
  if(uCam.y > slabTop){ if(rd.y >= -1e-4) t1 = 0.; else t0 = max(t0, (slabTop-uCam.y)/rd.y); } else if(rd.y > 1e-4) t1 = min(t1, (slabTop-uCam.y)/rd.y);
#endif
  float mu = dot(rd, uSunDir); float ph = mix(hg(mu, uF2.z), hg(mu, -.18), .35)*4.*PI;
  vec3 acc = vec3(0.); float T = 1., wd = 0., ws = 1e-5;
  if(t1 > t0){
    float k = STEPK; const int N = ${steps}; float pt = t0;
    for(int i=0;i<N;i++){
      float u = (float(i)+bn)/float(N); float t = t0+(t1-t0)*(exp(k*u)-1.)/(exp(k)-1.); float u2 = (float(i)+1.)/float(N); float te = t0+(t1-t0)*(exp(k*u2)-1.)/(exp(k)-1.);
      float dt = te-pt; pt = te; vec3 p = uCam+rd*t; vec2 d = density(p, t < DETAIL); float s = d.x+d.y;
      if(s > 1e-5){
        float ex = exp(-s*dt);
        float od = 0.; if(uF2.w > 0. && d.x > 1e-4){ od = density(p+uSunDir*7., false).x*9.+density(p+uSunDir*22., false).x*20.+density(p+uSunDir*55., false).x*40.; }
        float sh = shadowAt(p); float sun = (exp(-od*uF2.w)+.32*exp(-od*uF2.w*.22))*sh;
        vec3 L = uSunCol*sun*ph*uF3.x*SUNVIS(p)+ambient(p)*uF3.y;
        float a = T*(1.-ex); acc += a*L; wd += a*t; ws += a; T *= ex; if(T < .012){ T = 0.; break; }
      }
    }
  }
  oC = vec4(acc, T); oD = vec4(wd/ws, 0., 0., 1.);
}`;

const TAA = FOG_LIB + /* glsl */`
uniform sampler2D tCur, tDist, tHist; uniform float uBlend;
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(tCur, px, 0); vec4 lo = c, hi = c, m = vec4(0.);
  ivec2 mx = textureSize(tCur, 0)-1;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 s = texelFetch(tCur, clamp(px+ivec2(x,y), ivec2(0), mx), 0); lo = min(lo, s); hi = max(hi, s); m += s; }
  m /= 9.; float d = max(texelFetch(tDist, px, 0).r, 1.); vec3 rd = normalize(worldAt(vUv, .5)-uCam);
  vec4 q = uPrevVP*vec4(uCam+rd*d, 1.); vec2 uv = q.xy/q.w*.5+.5; float b = uBlend;
  if(any(lessThan(uv, vec2(0.)))||any(greaterThan(uv, vec2(1.)))) b = 0.;
  // something moved out of the way or in front: the old value belongs to another depth, so start again from the blurred new one
  vec4 h = texture(tHist, uv); float k = b > 0. ? 1.-smoothstep(.15, .45, abs(h.a-m.a)) : 0.; b *= k;
  vec4 e = (hi-lo)*.35+.004; h = clamp(h, lo-e, hi+e);
  oC = mix(mix(c, m, mix(.9, .35, k)), h, b);
}`;

const COMPOSITE = FOG_LIB + /* glsl */`
uniform sampler2D tScene, tFog; uniform float uFogOn;
float lin(float z){ return 1./max(1e-6, 1.-z); }
void main(){
  vec3 c = texture(tScene, vUv).rgb;
  if(uFogOn > .5){
    float z0 = lin(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r); ivec2 hs = textureSize(tFog, 0); vec2 p = vUv*vec2(hs)-.5; ivec2 b = ivec2(floor(p)); vec2 f = fract(p); vec4 s = vec4(0.); float w = 0.;
    for(int y=0;y<2;y++) for(int x=0;x<2;x++){ ivec2 q = clamp(b+ivec2(x,y), ivec2(0), hs-1); float zz = lin(texelFetch(tDepth, q*2, 0).r); float k = (x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.002; k *= 1./(.004+abs(zz-z0)/z0); s += texelFetch(tFog, q, 0)*k; w += k; }
    s /= w; c = c*s.a+s.rgb;
  }
  oC = vec4(c, 1.);
}`;

// what lies behind glass: the scene so far with distance fog baked in, and in alpha how much of it the fog lets through
const GRAB = FOG_LIB + /* glsl */`uniform sampler2D tSrc; void main(){ float z = texture(tDepth, vUv).r; vec3 c = min(texture(tSrc, vUv).rgb, vec3(40.)); float T = z > .9999999 ? 0. : anaT(uCam, worldAt(vUv, z)); oC = vec4(mix(uAnaCol.rgb, c, T), T); }`;

const DOWN = /* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 o){ return min(texture(tSrc, vUv+o*uPx).rgb, vec3(60.)); }
void main(){ vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
 if(uFirst > .5){ vec3 g0=(j+k+l+m)*.25,g1=(a+b+d+e)*.25,g2=(b+c+e+f)*.25,g3=(d+e+g+h)*.25,g4=(e+f+h+i)*.25; float w0=.5/(1.+max(g0.r,max(g0.g,g0.b))),w1=.125/(1.+max(g1.r,max(g1.g,g1.b))),w2=.125/(1.+max(g2.r,max(g2.g,g2.b))),w3=.125/(1.+max(g3.r,max(g3.g,g3.b))),w4=.125/(1.+max(g4.r,max(g4.g,g4.b))); oC=vec4((g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4),1.); }
 else oC = vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125, 1.); }`;
const UP = /* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uAmt;
void main(){ vec3 c = vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w = float((2-abs(x))*(2-abs(y)))/16.; c += texture(tSrc, vUv+vec2(x,y)*uPx*1.4).rgb*w; } oC = vec4(c*uAmt, 1.); }`;

// depth of field: half-res golden-angle gather, circle of confusion from depth
const DOF = /* glsl */`uniform sampler2D tSrc, tDepth; uniform vec4 uDof; uniform vec2 uNF; uniform float uFrame;   // uDof: focus, aperture, max radius (px at 1080p)
float lin(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
float coc(vec2 uv){ float d = lin(texture(tDepth, uv).r); return clamp((d-uDof.x)/d*uDof.y, -1., 1.); }
void main(){ vec2 px = vec2(uRes.y/uRes.x, 1.)*uDof.z/1080.; float c0 = coc(vUv); vec3 acc = min(texture(tSrc, vUv).rgb, vec3(40.)); float w = 1., mc = abs(c0); float r0 = texelFetch(tBlue, ivec2(gl_FragCoord.xy)&63, 0).r*6.283;
 for(int i=0;i<28;i++){ float r = sqrt((float(i)+.5)/28.), a = float(i)*2.39996+r0; vec2 o = vec2(cos(a), sin(a))*r; vec2 uv = vUv+o*px; float c = coc(uv); vec3 s = min(texture(tSrc, uv).rgb, vec3(40.)); float reach = c < 0. ? abs(c) : min(abs(c), max(abs(c0), 0.)+.02); float k = smoothstep(r-.12, r+.02, reach); acc += s*k; w += k; mc = max(mc, k*(c < 0. ? abs(c) : 0.)); }
 oC = vec4(acc/w, sat(mc*2.2)); }`;
const DOFMIX = /* glsl */`uniform sampler2D tSrc, tBlur; uniform float uOn; void main(){ vec3 c = texture(tSrc, vUv).rgb; if(uOn > .5){ vec4 b = texture(tBlur, vUv); c = mix(c, b.rgb, smoothstep(.06, .5, b.a)); } oC = vec4(c, 1.); }`;

const FINAL = /* glsl */`uniform sampler2D tSrc, tBloom; uniform vec4 uGrade; uniform vec3 uLift, uGain; uniform vec4 uFade; uniform float uBloom, uVig, uCA, uFrame, uGrain; uniform vec3 uFlash;
// Stephen Hill's fit of the ACES curve, blended a little toward a per-channel shoulder so skies keep their blue
vec3 film(vec3 v){ const mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
 vec3 a = A*v; a = (a*(a+.0245786)-.000090537)/(a*(.983729*a+.4329510)+.238081); a = clamp(B*a, 0., 1.); vec3 b = 1.-exp(-v*1.25); return mix(a, b, .35); }
void main(){
  vec2 q = vUv-.5; float r2 = dot(q, q); vec2 ca = q*r2*uCA; vec3 c = vec3(texture(tSrc, vUv+ca).r, texture(tSrc, vUv).g, texture(tSrc, vUv-ca).b);
  vec3 b = texture(tBloom, vUv).rgb; c = mix(c, b, uBloom)+uFlash;
  c *= uGrade.x; c *= 1.-uVig*smoothstep(.08, .62, r2); c = max(mix(vec3(dot(c, vec3(.2126,.7152,.0722))), c, 1.18), 0.);
  c = film(c*.95); c = mix(1.055*pow(max(c, 0.), vec3(1./2.4))-.055, c*12.92, step(c, vec3(.0031308)));
  float l = dot(c, vec3(.2126,.7152,.0722)); c = max(vec3(0.), mix(vec3(l), c, uGrade.y)); c = mix(c, c*c*(3.-2.*c), uGrade.z)+uGrade.w; c = c*uGain+uLift*(1.-c);
  c = mix(c, uFade.rgb, uFade.a);
  float n = texelFetch(tBlue, ivec2(gl_FragCoord.xy+vec2(uFrame*17., uFrame*29.))&63, 0).r; float g2 = hash12(gl_FragCoord.xy+fract(uT)*917.);
  c += (n-.5)/255.+(g2-.5)*uGrain*(1.-.6*l);
  oC = vec4(c, 1.);
}`;

export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.setPixelRatio(1);
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null); this.tri.frustumCulled = false;
    this.fsScene = new THREE.Scene(); this.fsScene.add(this.tri); this.fsCam = new THREE.Camera();
    this.cam = new THREE.PerspectiveCamera(40, 16 / 9, .3, 5000); this.mirror = this.cam.clone(); this.frame = 0; this.scale = 1; this.hist = false;
    const F = this.F = { uF0: v(new THREE.Vector4()), uF1: v(new THREE.Vector4()), uF2: v(new THREE.Vector4()), uF3: v(new THREE.Vector4()), uWind: v(new THREE.Vector3()), uAmb: v(new THREE.Vector3()) };
    this.fogMats = new Map(); this.fogLib = F;
    this.m = {
      taa: pass(TAA, { ...F, tCur: v(null), tDist: v(null), tHist: v(null), uBlend: v(.9) }), comp: pass(COMPOSITE, { ...F, tScene: v(null), tFog: v(null), uFogOn: v(1) }),
      down: pass(DOWN, { tSrc: v(null), uPx: v(new THREE.Vector2()), uFirst: v(0) }), up: pass(UP, { tSrc: v(null), uPx: v(new THREE.Vector2()), uAmt: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
      dof: pass(DOF, { tSrc: v(null), uDof: v(new THREE.Vector4(10, 0, 18, 0)) }), dofmix: pass(DOFMIX, { tSrc: v(null), tBlur: v(null), uOn: v(0) }),
      grab: pass(GRAB, { ...F, tSrc: v(null) }), plain: pass('void main(){ oC = vec4(mix(uHorCol, uSkyCol, .5), 1.); }'),
      fin: pass(FINAL, { tSrc: v(null), tBloom: v(null), uGrade: v(new THREE.Vector4(1, 1.1, 1.08, 0)), uLift: v(new THREE.Vector3()), uGain: v(new THREE.Vector3(1, 1, 1)), uFade: v(new THREE.Vector4()), uBloom: v(.12), uVig: v(.35), uCA: v(.006), uGrain: v(.028), uFlash: v(new THREE.Vector3()) }),
    };
    this.look = this.defaultLook();
    const sm = this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.UnsignedByteType }); sm.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType); sm.depthTexture.compareFunction = THREE.LessEqualCompare; sm.depthTexture.minFilter = sm.depthTexture.magFilter = THREE.LinearFilter;
    G.tShadow.value = sm.depthTexture; this.shadowCam = new THREE.OrthographicCamera(); this.shadowKey = null;
    r.setRenderTarget(sm); r.clear(true, true, false); r.setRenderTarget(null);      // worlds that never cast shadows still sample it
  }
  // everything a world can set per frame
  defaultLook() { return { exposure: 1, sat: 1.1, contrast: .15, bright: 0, lift: [0, 0, 0], gain: [1, 1, 1], fade: [0, 0, 0, 0], bloom: .1, vig: .35, ca: .008, grain: .03, flash: [0, 0, 0], dof: null, fog: null, fogDens: null, fogU: null, fogSteps: 40, reflect: null, taa: .9 }; }
  resize(cssW, cssH, dpr) {
    const px = Math.min(1, Math.sqrt(1920 * 1080 / (cssW * cssH * dpr * dpr))) * dpr * this.scale; const w = Math.max(2, Math.round(cssW * px / 2) * 2), h = Math.max(2, Math.round(cssH * px / 2) * 2);
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.r.setSize(w, h, false); G.uRes.value.set(w, h); this.cam.aspect = w / h;
    for (const t of Object.values(this.t ?? {})) (Array.isArray(t) ? t : [t]).forEach(x => x.dispose());
    const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    const hw = w >> 1, hh = h >> 1; const t = this.t = {};
    t.scene = hdr(w, h, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    t.grab = hdr(hw, hh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    t.refl = hdr(hw, hh, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    t.fog = hdr(hw, hh, { count: 2 }); t.fogH = [hdr(hw, hh), hdr(hw, hh)]; t.a = hdr(w, h); t.b = hdr(w, h); t.dof = hdr(hw, hh);
    t.bl = []; for (let i = 0, a = hw, b = hh; i < 7 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) t.bl.push(hdr(a, b));
    G.tDepth.value = t.scene.depthTexture; this.hist = false;
  }
  fs(mat, target, clear = false) { this.tri.material = mat; this.r.setRenderTarget(target); if (clear) this.r.clear(true, false, false); this.r.render(this.fsScene, this.fsCam); }
  fogMat(dens, steps, extra) { const k = dens + steps; if (!this.fogMats.has(k)) this.fogMats.set(k, pass(fogFrag(dens, steps), { ...this.F, uShadowM: G.uShadowM, ...extra }, { outs: 'layout(location=0) out vec4 oC; layout(location=1) out vec4 oD;\n' })); return this.fogMats.get(k); }
  // sun shadow map; redrawn only when key changes (pass a changing key for moving casters)
  shadow(scene, key, center, radius, size = null) {
    if (key === this.shadowKey) return; this.shadowKey = key; const c = this.shadowCam, d = G.uSunDir.value; c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 1; c.far = radius * 4; c.position.copy(center).addScaledVector(d, radius * 2); c.up.set(0, 1, 0); if (Math.abs(d.y) > .98) c.up.set(0, 0, 1); c.lookAt(center); c.updateProjectionMatrix(); c.updateMatrixWorld();
    G.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const swap = []; scene.traverseVisible(o => { if (!o.isMesh) return; swap.push([o, o.material, o.visible]); if (o.userData.depth) o.material = o.userData.depth; else o.visible = false; });
    const keep = G.tShadow.value; G.tShadow.value = null; this.r.setRenderTarget(this.shadowRT); this.r.clear(true, true, false); this.r.render(scene, c); for (const [o, m, vis] of swap) { o.material = m; o.visible = vis; } G.tShadow.value = keep;
  }
  setCam(pos, look, fov, roll = 0, near = .3, far = 5000, up = [0, 1, 0]) {
    const c = this.cam; c.position.set(...pos); c.up.set(...up); c.lookAt(...look); c.rotateZ(roll); c.fov = fov; c.near = near; c.far = far; G.uNF.value.set(near, far); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  render(world, cut) {
    const { r, t, m, cam } = this, L = this.look; if (cut) this.hist = false; r.info.reset(); G.uFrame.value = this.frame++ % 64;
    G.uCam.value.copy(cam.position); G.uPrevVP.value.copy(G.uVP.value); G.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); G.uInvVP.value.copy(G.uVP.value).invert(); if (!this.hist) G.uPrevVP.value.copy(G.uVP.value);
    // mirror image for water: camera reflected in the plane y = h, clipped below it
    if (L.reflect !== null && cam.position.y > L.reflect) {
      const c = this.mirror, h = L.reflect; c.copy(cam); const M = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * h, 0, 0, 1, 0, 0, 0, 0, 1); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.matrixWorld.multiplyMatrices(M, cam.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      const w = G.uAna.value.w; G.uAna.value.w = 1; G.uClip.value = h - .35; world.beforeReflect?.(); G.uCam.value.set(cam.position.x, 2 * h - cam.position.y, cam.position.z);
      // the mirrored view flips triangle winding, so cull the other face for this one pass
      const gl = r.getContext(); r.setRenderTarget(t.refl); r.clear(true, true, false); gl.cullFace(gl.FRONT); r.render(world.scene, c); gl.cullFace(gl.BACK); world.afterReflect?.(); G.uAna.value.w = w; G.uClip.value = -1e9; G.uCam.value.copy(cam.position);
    } else this.fs(m.plain, t.refl);      // seen from high up, water mirrors plain sky and not whatever was drawn last
    r.setRenderTarget(t.scene); r.setClearColor(0, 1); r.clear(true, true, false); r.render(world.scene, cam);
    if (world.glass) {      // refracting objects, far to near in layers: each layer sees everything behind it
      for (const layer of world.glass(cam)) { m.grab.uniforms.tSrc.value = t.scene.texture; this.fs(m.grab, t.grab); if (world.grabGlow) r.render(world.grabGlow, cam); r.setRenderTarget(t.scene); r.render(layer, cam); }
    }
    let fogTex = null;
    if (L.fog) {
      const F = this.F, f = L.fog; F.uF0.value.set(...f.layer); F.uF1.value.set(...f.noise); F.uF2.value.set(...f.haze); F.uF3.value.set(...f.light); F.uWind.value.set(...f.wind); F.uAmb.value.set(...f.tint ?? [1, 1, 1]);
      this.fs(this.fogMat(L.fogDens ?? FOG_DEFAULT_DENSITY, L.fogSteps, L.fogU), t.fog); const [h0, h1] = t.fogH; const u = m.taa.uniforms; u.tCur.value = t.fog.textures[0]; u.tDist.value = t.fog.textures[1]; u.tHist.value = h0.texture; u.uBlend.value = this.hist ? L.taa : 0; this.fs(m.taa, h1); t.fogH = [h1, h0]; fogTex = h1.texture; this.hist = true;
    }
    m.comp.uniforms.tScene.value = t.scene.texture; m.comp.uniforms.tFog.value = fogTex; m.comp.uniforms.uFogOn.value = fogTex ? 1 : 0; this.fs(m.comp, t.a);
    if (world.glow) { r.setRenderTarget(t.a); r.render(world.glow, cam); }       // additive sprites, soft-tested against depth in their shaders
    let src = t.a;
    if (L.dof) { const u = m.dof.uniforms; u.tSrc.value = src.texture; u.uDof.value.set(L.dof[0], L.dof[1], L.dof[2] ?? 18, 0); this.fs(m.dof, t.dof); m.dofmix.uniforms.tSrc.value = src.texture; m.dofmix.uniforms.tBlur.value = t.dof.texture; m.dofmix.uniforms.uOn.value = 1; this.fs(m.dofmix, t.b); src = t.b; }
    let prev = src; t.bl.forEach((x, i) => { const u = m.down.uniforms; u.tSrc.value = prev.texture; u.uPx.value.set(1 / prev.width, 1 / prev.height); u.uFirst.value = i ? 0 : 1; this.fs(m.down, x); prev = x; });
    for (let i = t.bl.length - 1; i > 0; i--) { const u = m.up.uniforms; u.tSrc.value = t.bl[i].texture; u.uPx.value.set(1 / t.bl[i].width, 1 / t.bl[i].height); u.uAmt.value = 1; this.fs(m.up, t.bl[i - 1]); }
    const u = m.fin.uniforms; u.tSrc.value = src.texture; u.tBloom.value = t.bl[0].texture; u.uBloom.value = L.bloom / t.bl.length; u.uGrade.value.set(L.exposure, L.sat, L.contrast, L.bright); u.uLift.value.set(...L.lift); u.uGain.value.set(...L.gain); u.uFade.value.set(...L.fade); u.uVig.value = L.vig; u.uCA.value = L.ca; u.uGrain.value = L.grain; u.uFlash.value.set(...L.flash);
    this.fs(m.fin, null);
  }
}
