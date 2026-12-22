// Renderer: sun shadows, planar reflection, HDR MSAA main pass, light-splat map, and the film-style post chain.
import * as T from '../lib/three.module.js';
import { G, M } from './mat.js';
import { COMMON, SHADOW } from './glsl.js';
import { buildSky, skySH, sunColor, e2z } from './atmos.js';
const V2 = T.Vector2, V3 = T.Vector3, V4 = T.Vector4;
const v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new V4(a, b, c, d) });
Object.assign(G, {
  uT: { value: 0 }, uCam: { value: new V3() }, uSun: { value: new V3(0, 1, 0) }, uSunC: { value: new V3(1, 1, 1) }, uSH: { value: Array.from({ length: 9 }, () => new V3()) },
  uSkyT: { value: null }, uSkyP: v4(.5, 0, 1, 1), uSkyK: { value: new V3(1, 1, 1) }, uSkyN: { value: new V3() },
  uHaze: v4(.0002, .002, 0, 0), uHazeX: { value: new V3(.75, 1, 1.35) }, uHazeC: { value: new V3(1, 1, 1) }, uHazeG: v4(.02, 8, 0, 0),
  uMem: v4(0, 0, 0, -1), uMemK: v4(4, 0, 1, 0), uWind: v4(1, 0, 1, 0),
  uShT: { value: null }, uShM: { value: [new T.Matrix4(), new T.Matrix4()] }, uShP: v4(1 / 2048, 1.6, 1, .03),
  uGlowT: { value: null }, uGlowB: v4(0, 0, .01, 0), uGlowK: v4(0, .5, 0, 0),
  uL: { value: Array.from({ length: 8 }, () => new V4()) }, uLC: { value: Array.from({ length: 8 }, () => new V3()) }, uLN: { value: 0 },
  uTA: { value: null }, uTN: { value: null }, uTS: { value: Array.from({ length: 32 }, () => new V2(1, 0)) }, uNz: { value: null },
  uRes: { value: new V2(1920, 1080) }, uNearF: { value: .3 },
});
export const E = { W: 1920, H: 1080, frame: 0, stats: {} };
const HF = T.HalfFloatType, fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new T.Scene();
const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.boundingSphere = new T.Sphere(new V3(), 1e9);
const fsMesh = new T.Mesh(tri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const FSV = 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export const pass = (frag, u = {}, o = {}) => new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 v;\n' + frag, uniforms: u, depthTest: false, depthWrite: false, ...o });
const rt = (w, h, o = {}) => new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
let R, RTs = {}, P = {}, shRT;
function fs(mat, target, scissor) { fsMesh.material = mat; if (target && scissor) { target.scissorTest = true; const h = target.height; target.scissor.set(0, Math.floor(h * scissor), target.width, Math.ceil(h * (1 - 2 * scissor))); } else if (target) target.scissorTest = false; R.setRenderTarget(target); R.render(fsScene, fsCam); }

const DEPTH = `uniform highp sampler2D tD; uniform vec4 uNF; uniform mat4 uIV; uniform vec4 uTan;
float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); } float ld(vec2 u){ return lin(textureLod(tD,u,0.).r); }
vec3 vpos(vec2 u){ ivec2 s=textureSize(tD,0),i=clamp(ivec2(floor(u*vec2(s)+.01)),ivec2(0),s-1); float z=lin(texelFetch(tD,i,0).r); return vec3(((vec2(i)+.5)/vec2(s)*2.-1.)*uTan.xy*z,-z); }`; // position and depth come from the same texel: half-size passes sample exactly between two
const cu = { tD: { value: null }, uNF: v4(.1, 1000, 0, 0), uIV: { value: new T.Matrix4() }, uTan: v4(1, 1, 0, 0) };
const tx = () => ({ value: null });

export function init(canvas) {
  R = E.R = new T.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!E.preserve });
  R.autoClear = false; R.toneMapping = T.NoToneMapping; R.outputColorSpace = T.LinearSRGBColorSpace; R.info.autoReset = false; R.setPixelRatio(1);
  const fo = m => m.defines?.FOL ? 1 : 0; R.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || fo(a.material) - fo(b.material) || (fo(a.material) ? a.z - b.z : a.material.id - b.material.id || a.z - b.z) || a.id - b.id); // solid things first, then leaves from near to far
  G.uSkyT.value = buildSky();
  shRT = new T.WebGLRenderTarget(4096, 2048, { type: T.UnsignedByteType, format: T.RedFormat, depthTexture: new T.DepthTexture(4096, 2048, T.UnsignedIntType) });
  shRT.depthTexture.compareFunction = T.LessEqualCompare; shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = T.LinearFilter; G.uShT.value = shRT.depthTexture; R.setRenderTarget(shRT); R.clear(true, true, false); R.setRenderTarget(null);
  RTs.glow = rt(384, 384, { wrapS: T.ClampToEdgeWrapping }); G.uGlowT.value = RTs.glow.texture;
  RTs.refl = rt(960, 540, { depthBuffer: true, samples: 2 });
  // ---- post materials
  P.ao = pass(`${COMMON}${DEPTH} uniform vec4 uK; void main(){ vec3 p=vpos(v); if(-p.z>uK.z){ gl_FragColor=vec4(1.); return; } vec2 px=1./vec2(textureSize(tD,0))*2.;
    vec3 a=vpos(v+vec2(px.x,0))-p,b=p-vpos(v-vec2(px.x,0)),c=vpos(v+vec2(0,px.y))-p,d=p-vpos(v-vec2(0,px.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
    float r=uK.x, rr=ign(gl_FragCoord.xy)*6.2832, o=0.; float pr=min(r/(-p.z*uTan.y)*.5,.12); for(int i=0;i<12;i++){ float f=(float(i)+.5)/12.,g=rr+f*17.6; vec2 q=vec2(cos(g)*uTan.y/uTan.x,sin(g))*f*pr; vec3 s=vpos(v+q)-p; float l=dot(s,s); o+=max(0.,dot(s,n)-.012*(-p.z)*.4)/(l+.01*r*r)*smoothstep(r*r*2.,r*r*.2,l); }
    float ao=max(0.,1.-o*uK.y*r/12.*2.2); gl_FragColor=vec4(mix(ao,1.,smoothstep(uK.z*.5,uK.z,-p.z))); }`, { ...G, ...cu, uK: v4(.6, 1, 60, 0) });
  P.vol = pass(`${COMMON}${SHADOW}${DEPTH} uniform vec4 uK; uniform vec4 uK2; uniform sampler2D uGlowT; uniform vec4 uGlowB,uGlowK; uniform vec4 uBeamP[2],uBeamD[2]; uniform vec3 uBeamC[2]; uniform sampler2D uNz; uniform mat4 uProjM[2]; uniform sampler2D uGate;
    void main(){ vec3 p=vpos(v); vec3 rd=(uIV*vec4(p,0.)).xyz; float D=length(rd); rd/=D; D=min(D,uK.x); float j=ign(gl_FragCoord.xy+5.588238*floor(mod(uT*60.,64.))); const int N=22; float ds=D/float(N); vec3 L=vec3(0.); float c=dot(rd,uSun); float g=uK.w; float ph=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796+.03; float T=1.;
      for(int i=0;i<N;i++){ float s=(float(i)+j)*ds; vec3 q=uCam+rd*s; float h=max(0.,q.y-uK2.x); float n=.55+.9*texture(uNz,q.xz*.021+vec2(uT*.006,q.y*.05)).x*texture(uNz,q.zy*.034-uT*.004).y*2.; float d=uK.y*exp(-h*uK2.y)*n;
        vec3 l=vec3(0.); if(uK.z>0.) l+=uSunC*uK.z*ph*mix(uK2.z,1.,shadow1(q));
        if(uGlowK.w>0.){ vec2 u=(q.xz-uGlowB.xy)*uGlowB.z+.5; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) l+=texture(uGlowT,u).rgb*uGlowK.w*exp(-max(0.,q.y-uGlowB.w)*uGlowK.y); }
        for(int b=0;b<2;b++){ if(uBeamP[b].w<=0.) continue; vec4 w=uProjM[b]*vec4(q,1.); if(w.w<=0.) continue; vec2 u=w.xy/w.w; float e=max(abs(u.x),abs(u.y)); float m=smoothstep(1.,.86,e); if(m<=0.) continue; vec3 gt=texture(uGate,u*.5+.5).rgb; l+=uBeamC[b]*gt*m*uBeamP[b].w/(w.w*.6+.3); }
        L+=l*d*ds*T; T*=exp(-d*ds*.35); }
      gl_FragColor=vec4(L,1.); }`, { ...G, ...cu, uK: v4(60, .02, 1, .72), uK2: v4(0, .08, 0, 0), uBeamP: { value: [new V4(), new V4()] }, uBeamD: { value: [new V4(), new V4()] }, uBeamC: { value: [new V3(), new V3()] }, uProjM: { value: [new T.Matrix4(), new T.Matrix4()] }, uGate: tx() });
  P.blur = pass(`${DEPTH} uniform sampler2D tC; uniform vec2 uDir; void main(){ float z=ld(v); vec4 s=vec4(0.); float w=0.; for(int i=-3;i<=3;i++){ vec2 u=v+uDir*float(i); float k=exp(-float(i*i)*.18)/(1.+abs(ld(u)-z)*8./max(z*.12,.02)*.12); s+=textureLod(tC,u,0.)*k; w+=k; } gl_FragColor=s/w; }`, { ...cu, tC: tx(), uDir: { value: new V2() } });
  P.comb = pass(`${DEPTH} uniform sampler2D tC,tA,tV; uniform vec2 uK; void main(){ vec3 c=texture(tC,v).rgb; if(uK.x>0.){ float a=texture(tA,v).r; c*=mix(1.,a,uK.x); } if(uK.y>0.) c+=texture(tV,v).rgb*uK.y; gl_FragColor=vec4(min(c,vec3(900.)),1.); }`, { ...cu, tC: tx(), tA: tx(), tV: tx(), uK: { value: new V2() } });
  P.mb = pass(`${DEPTH} uniform sampler2D tC; uniform mat4 uPrev; uniform float uSh; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ vec3 p=vpos(v); vec4 w=uIV*vec4(p,1.); vec4 q=uPrev*w; vec2 d=(v-(q.xy/q.w*.5+.5))*uSh; float l=length(d*vec2(1.78,1.)); d*=min(1.,.05/max(l,1e-5)); if(l<.0006){ gl_FragColor=texture(tC,v); return; } float j=ign(gl_FragCoord.xy)-.5; vec3 c=vec3(0.); for(int i=0;i<9;i++) c+=min(textureLod(tC,v+d*((float(i)+j)/8.-.5),0.).rgb,vec3(60.)); gl_FragColor=vec4(c/9.,1.); }`, { ...cu, tC: tx(), uPrev: { value: new T.Matrix4() }, uSh: { value: .5 } });
  const COC = `uniform vec4 uDof; float coc(float z){ return clamp((1.-uDof.x/z)*uDof.y,-uDof.z,uDof.z); }`; // focus, scale (px at half res), max
  P.dof = pass(`${DEPTH}${COC} uniform sampler2D tC; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ vec2 px=1./vec2(textureSize(tC,0)); float z0=ld(v),c0=abs(coc(z0)); vec3 col=min(texture(tC,v).rgb,vec3(80.)); float t=1.,mc=c0; float a=ign(gl_FragCoord.xy)*6.2832, r=.7; for(int i=0;i<44;i++){ if(r>uDof.z) break; vec2 u=v+vec2(cos(a),sin(a))*px*r; float z=ld(u); float s=abs(coc(z)); if(z>z0) s=min(s,c0*2.); float m=smoothstep(r-.6,r+.6,s); col+=mix(col/t,min(textureLod(tC,u,0.).rgb,vec3(80.)),m); mc=max(mc,m*s*step(z,z0)); t+=1.; a+=2.39996; r+=.95/r*uDof.z*uDof.z/44.*.5; } gl_FragColor=vec4(col/t,min(mc,uDof.z)); }`, { ...cu, tC: tx(), uDof: v4(5, 0, 10, 0) });
  P.dofc = pass(`uniform sampler2D tC,tB; void main(){ vec2 px=.5/vec2(textureSize(tB,0)); vec4 b=(textureLod(tB,v+px,0.)+textureLod(tB,v-px,0.)+textureLod(tB,v+vec2(px.x,-px.y),0.)+textureLod(tB,v-vec2(px.x,-px.y),0.))*.25; vec3 c=texture(tC,v).rgb; gl_FragColor=vec4(mix(c,b.rgb,smoothstep(.35,1.4,b.a)),1.); }`, { tC: tx(), tB: tx() });
  P.down = pass(`uniform sampler2D tC; uniform float uF; void main(){ vec2 p=1./vec2(textureSize(tC,0)); vec3 s=vec3(0.); float w=0.;
    #define S(x,y,k) { vec3 c=min(textureLod(tC,v+p*vec2(x,y),0.).rgb,vec3(200.)); float q=k*(uF>0.?1./(1.+max(c.r,max(c.g,c.b))):1.); s+=c*q; w+=q; }
    S(0.,0.,.125) S(-1.,-1.,.125) S(1.,-1.,.125) S(-1.,1.,.125) S(1.,1.,.125) S(-2.,0.,.0625) S(2.,0.,.0625) S(0.,2.,.0625) S(0.,-2.,.0625) S(-2.,-2.,.03125) S(2.,-2.,.03125) S(-2.,2.,.03125) S(2.,2.,.03125) gl_FragColor=vec4(s/w,1.); }`, { tC: tx(), uF: { value: 0 } });
  P.up = pass(`uniform sampler2D tC,tB; uniform float uK; void main(){ vec2 p=1./vec2(textureSize(tB,0)); vec3 s=textureLod(tB,v,0.).rgb*4.; s+=(textureLod(tB,v+vec2(p.x,0),0.).rgb+textureLod(tB,v-vec2(p.x,0),0.).rgb+textureLod(tB,v+vec2(0,p.y),0.).rgb+textureLod(tB,v-vec2(0,p.y),0.).rgb)*2.; s+=textureLod(tB,v+p,0.).rgb+textureLod(tB,v-p,0.).rgb+textureLod(tB,v+vec2(p.x,-p.y),0.).rgb+textureLod(tB,v-vec2(p.x,-p.y),0.).rgb; gl_FragColor=vec4(mix(textureLod(tC,v,0.).rgb,s/16.,uK),1.); }`, { tC: tx(), tB: tx(), uK: { value: .6 } });
  P.out = pass(`uniform sampler2D tC,tB,tO; uniform vec4 uE,uG1,uV; uniform vec3 uLift,uGain,uFade; uniform vec2 uRain; uniform float uFd,uBars,uAsp,uGr,uSeed,uBW,uOv,uIris,uHal,uCA; uniform vec2 uIrisC; 
    float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 agx(vec3 c,float con,float sa){ c=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*c; c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); vec3 a=c*c,b=a*a; c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232; float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(con)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*sa; return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*c; }
    void main(){ vec2 u=v; float bw=uBW; if(bw>0.){ vec2 d=u-.5; u=.5+d*(1.+.09*dot(d,d)*bw); vec2 g=vec2(720.,480.); u=mix(u,(floor(u*g)+.5)/g,bw*.75); u.x+=bw*(h12(vec2(floor(v.y*240.),floor(uSeed*30.)))-.5)*.0011; }
      vec2 cd=(u-.5); vec3 c; if(uCA>0.){ c.r=texture(tC,u-cd*uCA).r; c.g=texture(tC,u).g; c.b=texture(tC,u+cd*uCA).b; } else c=texture(tC,u).rgb; if(uE.z>0.){ vec2 px=1./vec2(textureSize(tC,0)); vec3 q=texture(tC,u+vec2(px.x,0.)).rgb+texture(tC,u-vec2(px.x,0.)).rgb+texture(tC,u+vec2(0.,px.y)).rgb+texture(tC,u-vec2(0.,px.y)).rgb; c=max(vec3(0.),min(c+(c-q*.25)*uE.z,c*1.6)); } vec3 b=texture(tB,u).rgb; c=mix(c,b,uE.y); c+=b*vec3(1.,.28,.08)*uHal; 
      vec2 q=(v-.5)*vec2(1.,1./uAsp*1.05); float vg=1.-uV.x*smoothstep(uV.y,uV.z,length(q)); c*=uE.x*vg; c*=uGain;
      c=agx(c,uG1.x,uG1.y); float l=dot(c,vec3(.3,.59,.11)); c+=uLift*(1.-smoothstep(0.,.6,l)); c=mix(c,vec3(1.),0.);
      if(bw>0.){ float y=smoothstep(.04,.86,l); y=pow(y,.9)*.9+.05; float sl=.92+.08*sin(v.y*480.*3.14159); vec3 m=vec3(y*sl)*vec3(.93,1.,.97)+(h12(v*vec2(720.,480.)+uSeed*91.)-.5)*.10; c=mix(c,m,bw); }
      float n=h12(gl_FragCoord.xy+fract(uSeed*7.31)*vec2(913.,517.))+h12(gl_FragCoord.xy*1.013+fract(uSeed*3.7)*vec2(319.,771.))-1.; c+=n*uGr*(.35+.65*(1.-l))*(.5+l);
      if(uRain.x>0.){ float s=0.; for(int i=0;i<4;i++){ float k=float(i),n=34.+30.*k; vec2 g=vec2((v.x*uAsp+v.y*.10)*n,0.); float r0=h12(vec2(floor(g.x),k*7.)); g.y=v.y*(1.1+.7*k)+uRain.y*(3.4+.9*k+r0)+r0*31.; vec2 f=fract(g); float r=h12(floor(g)+k*17.); s+=step(.55,r)*smoothstep(.10+.05*k,0.,abs(f.x-.5))*smoothstep(0.,.25,f.y)*smoothstep(1.,.35,f.y)*(.62-.12*k); } c=mix(c,c*.86+vec3(.30,.33,.36)*.5*s,uRain.x); }
      vec4 o=texture(tO,v); c=mix(c,o.rgb,o.a*uOv);
      c=mix(c,uFade,uFd); if(uIris<2.){ float r=length((v-uIrisC)*vec2(uAsp,1.)); c*=smoothstep(uIris,uIris*.82-.004,r); }
      float by=abs(v.y-.5); c*=smoothstep(.5-uBars+.0006,.5-uBars-.0006,by); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
    { tC: tx(), tB: tx(), tO: { value: null }, uE: v4(1, .05, 0, 0), uG1: v4(1.2, 1.15, 0, 0), uV: v4(.4, .35, .85, 0), uLift: { value: new V3() }, uGain: { value: new V3(1, 1, 1) }, uFade: { value: new V3() }, uFd: { value: 0 }, uBars: { value: 0 }, uAsp: { value: 1.78 }, uGr: { value: .04 }, uRain: { value: new V2() }, uSeed: { value: 0 }, uBW: { value: 0 }, uOv: { value: 0 }, uIris: { value: 9 }, uIrisC: { value: new V2(.5, .5) }, uHal: { value: .01 }, uCA: { value: 0 } });
  E.P = P; E.RT = RTs;
}
// the world is drawn at w*k x h*k and scaled up in the last pass, so a slow machine loses sharpness instead of frames
export function resize(w, h, k = 1) {
  R.setSize(w, h, false); E.k = k; w = Math.round(w * k); h = Math.round(h * k); E.W = w; E.H = h; for (const k of ['main', 'a', 'b', 'h1', 'h2', 'h3']) RTs[k]?.dispose(); (RTs.bloom || []).forEach(x => x.dispose());
  const dt = new T.DepthTexture(w, h, T.FloatType); RTs.main = rt(w, h, { samples: 4, depthBuffer: true, depthTexture: dt });
  RTs.a = rt(w, h); RTs.b = rt(w, h); RTs.h1 = rt(w / 2, h / 2); RTs.h2 = rt(w / 2, h / 2); RTs.h3 = rt(w / 2, h / 2);
  RTs.bloom = []; let a = w, b = h; for (let i = 0; i < 7; i++) { a = Math.ceil(a / 2); b = Math.ceil(b / 2); RTs.bloom.push(rt(a, b)); } RTs.bup = RTs.bloom.slice(0, 6).map(x => rt(x.width, x.height));
  RTs.refl.setSize(w / 2, h / 2); G.uRes.value.set(w, h);
}
// ---- sky + light for a look -------------------------------------------------------------------
const sc = [0, 0, 0], tmp = new V3(), tmpM = new T.Matrix4();
export function setSky(k) { // k: {az,el in degrees, sun, sky, tint, sunTint, night, ground, moon}
  const el = k.el, az = k.az * Math.PI / 180, e = el * Math.PI / 180, s = G.uSun.value;
  s.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az));
  sunColor(el, sc); const I = k.sun ?? 20, st = k.sunTint || [1, 1, 1], kt = k.tint || [1, 1, 1], SK = k.sky ?? 20, n = k.night || [0, 0, 0];
  if (k.moon) { const f = k.moon; sc[0] = f * .62; sc[1] = f * .78; sc[2] = f; G.uSunC.value.set(...sc); } else G.uSunC.value.set(sc[0] * I * st[0], sc[1] * I * st[1], sc[2] * I * st[2]);
  G.uSkyP.value.set(e2z(k.skyEl ?? el), k.skyAz != null ? k.skyAz * Math.PI / 180 : az, 1, k.env ?? 1); G.uSkyK.value.set(SK * kt[0], SK * kt[1], SK * kt[2]); G.uSkyN.value.set(...n);
  const q = G.uSunC.value; skySH(G.uSH.value, s, e2z(k.skyEl ?? el), SK, kt, k.ground || [.28, .24, .18], [q.x, q.y, q.z], n);
  G.uHaze.value.set(...(k.haze || [.0002, .002, 0, 0])); G.uHazeX.value.set(...(k.hazeX || [.75, 1, 1.35])); G.uHazeC.value.set(...(k.hazeC || [1, 1, 1])); G.uHazeG.value.set(...(k.hazeG || [.02, 8, 0]), 0);
  CITY.uStorm.value = k.storm || 0; CITY.uZap.value.set(...(k.zap || [0, 0, 0, 0])); const cg = k.city || [8, 0, 1, .5, .25]; CITY.uCity.value.set(cg[0], cg[1], 0, 0); CITY.uCity2.value.set(cg[2] ?? 1, cg[3] ?? .5, cg[4] ?? .25);
  if (k.amb) for (const v of G.uSH.value) v.multiplyScalar(k.amb); // interiors: scale the open-sky ambient down
}
const lc = [new T.OrthographicCamera(), new T.OrthographicCamera()], far1 = { set: null, n: 0, p: new V3(), s: new V3() };
export function shadowPass(set, cam, sh) {
  G.uShP.value.z = sh ? (sh.k ?? 1) : 0; if (!sh) return; G.uShP.value.y = sh.soft ?? 1.6; const sun = G.uSun.value; G.uShP.value.w = sh.bias ?? .02;
  const meshes = set.casters || (set.casters = (() => { const a = []; set.scene.traverse(o => { if (o.isMesh && o.material.depthTwin && o.userData.cast !== false) a.push(o); }); return a; })());
  const others = set.nocast || (set.nocast = (() => { const s = new Set(meshes), a = []; set.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && !s.has(o)) a.push(o); }); return a; })());
  for (const m of meshes) { m.userData.mm = m.material; m.material = m.material.depthTwin; if (m.userData.near) m.userData.vis = m.visible; } const vis = others.map(o => o.visible); others.forEach(o => o.visible = false);
  // the wide cascade is redrawn every third frame while the camera moves gently; cuts, seeks and stills always redraw it
  const keep = !E.still && far1.set === set && ++far1.n % 3 && cam.position.distanceTo(far1.p) < 4 && sun.distanceTo(far1.s) < .01; if (!keep) { far1.set = set; far1.n = 0; far1.p.copy(cam.position); far1.s.copy(sun); }
  shRT.scissorTest = keep; shRT.scissor.set(0, 0, 2048, 2048); shRT.viewport.set(0, 0, 4096, 2048); R.setRenderTarget(shRT); R.clear(true, true, false); shRT.scissorTest = false;
  const f = cam.getWorldDirection(tmp).clone();
  for (let i = 0; i < (keep ? 1 : 2); i++) {
    const r = i ? (sh.r1 ?? 90) : (sh.r0 ?? 18), c = lc[i], D = sh.depth ?? 160, ctr = sh.c ? new V3(...sh.c) : cam.position.clone().addScaledVector(f, r * (sh.fwd ?? .75));
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 0; c.far = D * 2; c.updateProjectionMatrix(); c.up.set(0, Math.abs(sun.y) > .98 ? 0 : 1, Math.abs(sun.y) > .98 ? 1 : 0);
    c.position.copy(ctr).addScaledVector(sun, D); c.lookAt(ctr); c.updateMatrixWorld();
    const t = 2 * r / 2048, o = ctr.clone().applyMatrix4(c.matrixWorldInverse), dx = o.x + 0, dy = o.y; { const w = new V3().applyMatrix4(c.matrixWorldInverse); const sx = Math.round(w.x / t) * t - w.x, sy = Math.round(w.y / t) * t - w.y; const xa = new V3().setFromMatrixColumn(c.matrixWorld, 0), ya = new V3().setFromMatrixColumn(c.matrixWorld, 1); c.position.addScaledVector(xa, -sx).addScaledVector(ya, -sy); c.updateMatrixWorld(); }
    G.uShM.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); shRT.viewport.set(i * 2048, 0, 2048, 2048); R.setRenderTarget(shRT); if (i && sh.one) { continue; } if (i) for (const m of meshes) if (m.userData.near) m.visible = false; R.render(set.scene, c); if (i) for (const m of meshes) if (m.userData.near) m.visible = m.userData.vis ?? true;
  }
  for (const m of meshes) m.material = m.userData.mm; others.forEach((o, i) => o.visible = vis[i]);
}
// Grass and brush thin out with distance: instances are in random order, so drawing fewer of them thins a patch evenly.
function thin(set, cam, k) {
  const L = set.lods || (set.lods = (() => { const a = []; set.scene.traverse(o => { if (!o.isInstancedMesh || !o.material.defines?.FOL || o.count < 12) return; const r = (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).radius; if (r > 4) return; a.push([o, o.count, o.userData.near ? Math.min(40, Math.max(7, r * 18)) : Math.max(45, r * 40)]); }); return a; })());
  for (const [o, n, l] of L) { const d = Math.max(0, tmp.copy(o.boundingSphere.center).distanceTo(cam.position) - o.boundingSphere.radius); o.count = Math.max(1, Math.ceil(n * Math.min(1, k * (d < l ? 1 : Math.max(.12, (l / d) ** 1.25))))); }
}
const rcam = new T.PerspectiveCamera(); export const reflM = { value: new T.Matrix4() }, reflT = { value: null };
export function reflectPass(set, cam, y, hide = []) { // planar mirror at height y
  reflT.value = RTs.refl.texture; const p = cam.position, d = cam.getWorldDirection(new V3()), up = new V3(0, 1, 0).applyQuaternion(cam.quaternion);
  rcam.position.set(p.x, 2 * y - p.y, p.z); rcam.up.set(up.x, -up.y, up.z); rcam.lookAt(p.x + d.x, 2 * y - p.y - d.y, p.z + d.z); rcam.projectionMatrix.copy(cam.projectionMatrix); rcam.updateMatrixWorld(); rcam.matrixWorldInverse.copy(rcam.matrixWorld).invert();
  reflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
  const pl = new T.Plane(new V3(0, 1, 0), -y).applyMatrix4(rcam.matrixWorldInverse), cp = new V4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = rcam.projectionMatrix, e = pm.elements, q = new V4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - .003; e[14] = cp.w;
  rcam.projectionMatrixInverse.copy(pm).invert(); const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const c0 = G.uCam.value.clone(); G.uCam.value.copy(rcam.position);
  set.mirror?.(true); R.setRenderTarget(RTs.refl); R.clear(true, true, false); R.render(set.scene, rcam); set.mirror?.(false); G.uCam.value.copy(c0); hide.forEach((o, i) => o.visible = vis[i]);
}
export function glowPass(scene, cam) { R.setRenderTarget(RTs.glow); R.setClearColor(0, 0); R.clear(true, false, false); R.render(scene, cam); }
// ---- one frame ---------------------------------------------------------------------------------
export function renderFrame(set, cam, look, prevVP) {
  R.info.reset(); const bars = look.bars || 0, sci = Math.max(0, bars - (look.dof || look.bw ? .032 : .010)); G.uCam.value.copy(cam.position); cam.updateMatrixWorld();
  G.uNearF.value = look.nearF ?? .3; if (set.glow && look.glow) set.glow(look);
  if (!look.glow) G.uGlowK.value.set(0, .5, 0, 0);
  if (look.shadow) thin(set, cam, .5); shadowPass(set, cam, look.shadow); thin(set, cam, look.thin ?? 1); E.stats.sh = R.info.render.triangles;
  if (look.reflect != null) reflectPass(set, cam, look.reflect, set.noReflect || []); E.stats.rf = R.info.render.triangles - E.stats.sh;
  const m = RTs.main; m.scissorTest = sci > 0; if (sci) m.scissor.set(0, Math.floor(E.H * sci), E.W, Math.ceil(E.H * (1 - 2 * sci))); R.setRenderTarget(m); R.setClearColor(0, 1); R.clear(true, true, false); R.render(set.scene, cam);
  cu.tD.value = m.depthTexture; cu.uNF.value.set(cam.near, cam.far, 0, 0); cu.uIV.value.copy(cam.matrixWorld); const ty = 1 / cam.projectionMatrix.elements[5], tX = 1 / cam.projectionMatrix.elements[0]; cu.uTan.value.set(tX, ty, 0, 0);
  let src = m.texture; const ao = look.ao ?? { r: .5, k: .8, d: 50 }, vol = look.vol, h = [RTs.h1, RTs.h2, RTs.h3];
  if (ao) { P.ao.uniforms.uK.value.set(ao.r, ao.k, ao.d, 0); fs(P.ao, h[0], sci); P.blur.uniforms.tC.value = h[0].texture; P.blur.uniforms.uDir.value.set(1 / h[0].width, 0); fs(P.blur, h[1], sci); P.blur.uniforms.tC.value = h[1].texture; P.blur.uniforms.uDir.value.set(0, 1 / h[0].height); fs(P.blur, h[0], sci); }
  if (vol) { const u = P.vol.uniforms; u.uK.value.set(vol.d ?? 60, vol.k ?? .02, vol.sun ?? 1, vol.g ?? .7); u.uK2.value.set(vol.y ?? 0, vol.f ?? .08, vol.a ?? 0, 0); const bm = vol.beams || []; for (let i = 0; i < 2; i++) { const b = bm[i]; if (b) { u.uBeamP.value[i].set(0, 0, 0, b.k); u.uBeamC.value[i].set(...b.c); u.uProjM.value[i].copy(b.m); } else u.uBeamP.value[i].set(0, 0, 0, 0); } if (vol.gate) u.uGate.value = vol.gate;
    fs(P.vol, h[1], sci); P.blur.uniforms.tC.value = h[1].texture; P.blur.uniforms.uDir.value.set(1 / h[1].width, 0); fs(P.blur, h[2], sci); P.blur.uniforms.tC.value = h[2].texture; P.blur.uniforms.uDir.value.set(0, 1 / h[1].height); fs(P.blur, h[1], sci); }
  if (ao || vol) { const u = P.comb.uniforms; u.tC.value = src; u.tA.value = h[0].texture; u.tV.value = h[1].texture; u.uK.value.set(ao ? (ao.m ?? .85) : 0, vol ? 1 : 0); fs(P.comb, RTs.a, sci); src = RTs.a.texture; }
  if (look.shutter && prevVP) { P.mb.uniforms.tC.value = src; P.mb.uniforms.uPrev.value.copy(prevVP); P.mb.uniforms.uSh.value = look.shutter; const d = src === RTs.a.texture ? RTs.b : RTs.a; fs(P.mb, d, sci); src = d.texture; }
  if (look.dof) { const k = E.H / 1080, u = P.dof.uniforms.uDof.value; u.set(look.dof[0], look.dof[1] * k, (look.dof[2] ?? 11) * k, 0); P.dof.uniforms.tC.value = src; fs(P.dof, h[2], sci); P.dofc.uniforms.tC.value = src; P.dofc.uniforms.tB.value = h[2].texture; const d = src === RTs.a.texture ? RTs.b : RTs.a; fs(P.dofc, d, sci); src = d.texture; }
  const B = RTs.bloom, U = RTs.bup; let s = src; for (let i = 0; i < 7; i++) { P.down.uniforms.tC.value = s; P.down.uniforms.uF.value = i ? 0 : 1; fs(P.down, B[i], 0); s = B[i].texture; } let up = B[6].texture; const bw = look.bloomW ?? .62; for (let i = 5; i >= 0; i--) { P.up.uniforms.tC.value = B[i].texture; P.up.uniforms.tB.value = up; P.up.uniforms.uK.value = bw; fs(P.up, U[i], 0); up = U[i].texture; }
  const o = P.out.uniforms, g = look.grade || {}; o.tC.value = src; o.tB.value = up; o.uE.value.set(look.exp ?? 1, look.bloom ?? .06, E.k < 1 ? .55 * (1 - E.k) / .2 : 0, 0); o.uG1.value.set(g.con ?? 1.2, g.sat ?? 1.15, 0, 0); o.uLift.value.set(...(g.lift || [0, 0, 0])); o.uGain.value.set(...(g.gain || [1, 1, 1])); const vg = g.vig || [.45, .32, .8]; o.uV.value.set(vg[0], vg[1], vg[2], 0);
  o.uFade.value.set(...(look.fadeC || [0, 0, 0])); o.uFd.value = look.fade || 0; o.uBars.value = bars; o.uAsp.value = E.W / E.H; o.uGr.value = look.grain ?? .035; o.uSeed.value = Math.floor(G.uT.value * 24) / 24 % 97; o.uBW.value = look.bw || 0; o.uRain.value.set(look.rain || 0, G.uT.value % 100); o.uOv.value = look.overlay ? (look.overlayK ?? 1) : 0; o.tO.value = look.overlay || null; o.uIris.value = look.iris ?? 9; o.uHal.value = look.hal ?? .012; o.uCA.value = look.ca ?? .0008; if (look.irisC) o.uIrisC.value.set(...look.irisC); else o.uIrisC.value.set(.5, .5);
  fs(P.out, null); E.stats.tris = R.info.render.triangles; E.stats.calls = R.info.render.calls;
}
// ---- sky dome ----------------------------------------------------------------------------------
const CITY = { uCity: v4(0, 0, 0, 0), uCity2: { value: new V3() }, uStorm: { value: 0 }, uZap: v4(0, 0, 0, 0) }; // shared by every sky: the warm glow of a lit city along the horizon, storm clouds, one bolt of lightning
export function skyMesh(o = {}) {
  const m = new T.ShaderMaterial({ depthWrite: false, depthFunc: T.LessEqualDepth, uniforms: { ...G, uInv: { value: new T.Matrix4() }, uStar: { value: 0 }, uCld: v4(.5, .3, 0, 1), uCldC: { value: new V3(1, 1, 1) }, uDisc: { value: 1 }, uMoon: v4(0, 0, 0, 0), uStarR: { value: 0 }, ...CITY },
    vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: `${COMMON} varying vec2 v; uniform mat4 uInv; uniform sampler2D uNz; uniform float uStar,uDisc,uStarR; uniform vec4 uCld,uMoon,uCity; uniform vec3 uCldC,uCity2; uniform float uStorm; uniform vec4 uZap;
    float cd(vec2 p){ float a=texture(uNz,p*.031+uCld.z*vec2(.9,.35)).x, b=texture(uNz,p*.11+uCld.z*vec2(1.7,.8)).x, c=texture(uNz,vec2(p.x*.34,p.y*.34)+uCld.z*2.6).y; float d=a*.62+b*.27+c*.14; return smoothstep(1.-uCld.x,1.-uCld.x+uCld.y,d); }
    void main(){ vec4 h=uInv*vec4(v,1.,1.); vec3 d=normalize(h.xyz/h.w-uCam); vec3 c=sky(d); 
      if(uStar>0.&&d.y>-.02){ float cr=cos(uStarR),sr=sin(uStarR); vec3 q=vec3(d.x*cr-d.y*sr,d.x*sr+d.y*cr,d.z); vec3 a=abs(q); vec2 u=a.x>a.y&&a.x>a.z?q.yz/a.x:(a.y>a.z?q.xz/a.y:q.xy/a.z); float f=a.x>a.y&&a.x>a.z?1.:(a.y>a.z?2.:3.); f+=q.x+q.y*2.+q.z*3.>0.?0.:5.; 
        vec3 s=vec3(0.); for(int k=0;k<3;k++){ float sc=k==0?26.:(k==1?64.:130.); vec2 g=u*sc,i=floor(g); vec2 r=h22(i+f*31.+float(k)*7.); float mg=h12(i*1.7+f*11.+float(k)*3.); float mb=exp(-pow((q.x*.55+q.z*.62-q.y*.3)*2.2,2.)); float th=k==0?.95:(k==1?mix(.965,.90,mb):mix(.95,.80,mb)); float on=step(th,mg)*(mg-th)/(1.-th); vec2 e=g-i-.15-r*.7; float l=exp(-dot(e,e)*(k==0?1500.:(k==1?420.:150.))); float tw=.75+.25*sin(uT*(2.+r.x*5.)+r.y*40.); on*=.35+.65*on; s+=on*l*tw*mix(vec3(1.,.80,.62),vec3(.70,.83,1.),r.y)*(k==0?5.*on:(k==1?1.5:.55)); }
        float ml=q.x*.55+q.z*.62-q.y*.3; float mw=exp(-pow(ml*3.4,2.)); if(mw>.01){ vec2 mr=vec2(dot(q,vec3(-.748,0.,.664)),dot(q,vec3(-.226,-.940,-.254))); vec2 mu=normalize(mr)*(1.+ml*1.13); float n1=fbm(mu*3.4+3.1),n2=fbm(mu*9.+9.); float dk=smoothstep(.42,.66,fbm(mu*4.6+21.)+.22*exp(-ml*ml*260.)); mw*=pow(n1,1.6)*1.5*(.6+.8*n2)*(1.-.75*dk); s+=mix(vec3(.50,.58,.85),vec3(.85,.72,.62),n2)*mw*.045; } c+=s*uStar*smoothstep(-.02,.26,d.y); }
      float sd=dot(d,uSun); if(uDisc>0.){ c+=uSunC*uDisc*(smoothstep(.99996,.99999,sd)*30.+pow(max(sd,0.),1800.)*.7+pow(max(sd,0.),160.)*.03); }
      if(uMoon.w>0.){ float md=dot(d,normalize(uMoon.xyz)); float r=smoothstep(.99990,.99992,md); vec2 mu=d.xz*160.; c=mix(c,vec3(.95,.92,.82)*uMoon.w*(.7+.5*texture(uNz,mu*.12).x),r); c+=vec3(.6,.7,.95)*uMoon.w*(pow(max(md,0.),900.)*.10+pow(max(md,0.),60.)*.008); }
      if(uCld.x>0.&&d.y>.005){ vec2 p=d.xz/(d.y+.09)*2.2; float a=cd(p); if(a>.003){ vec2 sdv=normalize(uSun.xz+1e-4)*.16; float b=cd(p+sdv)*.6+cd(p+sdv*2.2)*.4; vec3 lit=uSunC*(.055+.32*pow(max(sd,0.),6.)+.02)*exp(-b*2.4)*uCldC+sky(normalize(vec3(d.x,.45,d.z)))*1.15; float o=a*uCld.w*smoothstep(.0,.16,d.y); c=mix(c,lit,o); } }
      if(uStorm>0.){ // a low ceiling of heavy cloud, torn open along the horizon
        vec2 p=d.xz/(max(d.y,0.)+.17)*1.25, t=uCld.z*vec2(.9,.35); float n1=texture(uNz,p*.055+t).x, n2=texture(uNz,p*.15+t*1.8+n1*.10).x, n3=texture(uNz,p*.43+t*2.9+n2*.07).x; float hv=n1*.50+n2*.33+n3*.17, L=dot(sky(normalize(vec3(d.x,.6,d.z))),vec3(.3,.6,.1));
        vec3 st=mix(vec3(1.02,1.08,1.14),vec3(.16,.20,.27),smoothstep(.22,.66,hv+.30*smoothstep(0.,.6,d.y)))*L*1.25; st=mix(st,vec3(1.30,1.22,1.04)*L*1.5,exp(-max(d.y,0.)*11.)*.85);
        if(uZap.x>0.){ float az=atan(d.z,d.x)-uZap.y; az-=6.28318*floor(az/6.28318+.5); float e=asin(clamp(d.y,0.,1.)); st+=vec3(.62,.70,1.)*uZap.x*L*3.2*exp(-az*az*5.-(e-.40)*(e-.40)*7.)*(.35+1.1*smoothstep(.75,.25,hv));
          float x=az*cos(e)-((vn(vec2(e*17.,uZap.z))-.5)*.120+(vn(vec2(e*61.,uZap.z+7.))-.5)*.040+(vn(vec2(e*230.,uZap.z+13.))-.5)*.011); float up=smoothstep(.0,.40,e), top=smoothstep(.50,.40,e);
          float b=az*cos(e)-((vn(vec2(.21*17.,uZap.z))-.5)*.120+(vn(vec2(.21*61.,uZap.z+7.))-.5)*.040+(.21-e)*.75+(vn(vec2(e*70.,uZap.z+31.))-.5)*.034+(vn(vec2(e*240.,uZap.z+43.))-.5)*.010)*step(e,.2101)-step(.2101,e)*9.; // a branch leaves the trunk half way down
          st+=vec3(.86,.91,1.)*uZap.x*((exp(-abs(x)/(.0007+.0009*up))*9.+exp(-abs(x)/.016)*.30)*top+(exp(-abs(b)/.0006)*4.+exp(-abs(b)/.012)*.10)*smoothstep(.02,.12,e)); }
        c=mix(c,st,uStorm); }
      vec3 rd=d; float T=exp(-hazeOD(uCam.y,rd.y*6000.,6000.)); c=mix(hazeS(rd),c,mix(1.,T,.85-.70*uStorm)); c+=uCity2*exp(-max(d.y,0.)*uCity.x)*uCity.y;
      gl_FragColor=vec4(c,1.); }` });
  const mesh = new T.Mesh(tri, m); mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.userData.cast = false; mesh.onBeforeRender = (r, s, c) => { const e = c.projectionMatrix.elements; m.uniforms.uInv.value.copy(c.matrixWorld).multiply(tmpM.set(1 / e[0], 0, 0, e[8] / e[0], 0, 1 / e[5], 0, e[9] / e[5], 0, 0, 0, -1, 0, 0, 0, 1)); }; mesh.U = m.uniforms; return mesh;
}
