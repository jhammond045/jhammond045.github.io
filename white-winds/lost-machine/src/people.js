// People of light: baked figures drawn as additive points, one draw call per clip, any number of instances.
import * as T from '../lib/three.module.js';
import { G } from './mat.js'; import { get } from './assets.js'; import { COMMON } from './glsl.js'; import { ss } from './common.js';
let C;
export async function loadPeople() {
  if (C) return C; const [js, b] = await Promise.all([get('people.json', 'json'), get('people.bin')]); C = {};
  for (const c of js) { // frames x points into an integer texture: width = 1024, rows = ceil(n/1024) per frame
    const W = 1024, rows = Math.ceil(c.n / W), H = rows * c.f, d = new Uint16Array(W * H * 4), s = new Uint16Array(b, c.o, c.n * c.f * 4); for (let f = 0; f < c.f; f++) d.set(s.subarray(f * c.n * 4, (f + 1) * c.n * 4), f * rows * W * 4);
    const t = new T.DataTexture(d, W, H, T.RGBAIntegerFormat, T.UnsignedShortType); t.internalFormat = 'RGBA16UI'; t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; c.tex = t; c.rows = rows; c.col = new Uint8Array(b, c.co, c.n * 4); C[c.name] = c;
  } return C;
}
const VS = /* glsl */`
${COMMON}
uniform highp usampler2D uVat; uniform vec3 uLo,uSz; uniform vec4 uCl; uniform float uPx,uKeep; uniform vec4 uFx; uniform vec3 uTint,uFill; uniform float uNearC;  // uCl: frames, rows, fps, loop ; uFx: (reveal, dissolve, sparkle, gain)
attribute vec4 aC; attribute vec4 iP; attribute vec4 iQ; attribute vec4 iR;   // iP: xyz yaw ; iQ: phase, scale, on, brightness ; iR: tint.rgb, seed
varying vec3 vC; varying float vR;
vec3 oct(float w){ float x=mod(w,256.)/127.5-1.,y=floor(w/256.)/127.5-1.; vec3 n=vec3(x,y,1.-abs(x)-abs(y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*sign(n.xy); return normalize(n); }
vec4 fr(int f){ int i=gl_VertexID; return vec4(texelFetch(uVat,ivec2(i%1024,i/1024+f*int(uCl.y)),0)); }
void main(){
  float seed=h11(float(gl_VertexID)*1.37+iR.w*17.), s2=h11(float(gl_VertexID)*3.11+iR.w*7.); float tt=iQ.x; float f=uCl.w>.5?mod(tt*uCl.z,uCl.x):clamp(tt*uCl.z,0.,uCl.x-1.001); int f0=int(f),f1=uCl.w>.5?int(mod(float(f0)+1.,uCl.x)):min(f0+1,int(uCl.x)-1); vec4 a=fr(f0),b=fr(f1);
  vec3 p=uLo+mix(a.xyz,b.xyz,fract(f))/65535.*uSz; vec3 n=oct(a.w); float cs=cos(iP.w),sn=sin(iP.w); mat3 R=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs); p=R*(p*iQ.y); n=R*n; vec3 w=p+iP.xyz; 
  VMID
  float on=iQ.z*uKeepF(seed); 
  // assemble from drifting dust: each point falls into place at its own moment
  float k=clamp(on*1.6-seed*.6,0.,1.); k=k*k*(3.-2.*k); vec3 dr=vec3(s2-.5,seed-.2,h11(seed*91.)-.5); w+=dr*(1.-k)*(1.2+.8*s2)+vec3(uWind.x,0.,uWind.y)*(1.-k)*.5; 
  float ds=uFx.y; if(ds>0.){ float q=clamp(ds*1.8-seed*.8,0.,1.); w+=(dr*vec3(1.6,2.2,1.6)+vec3(0.,.8,0.))*q*q*1.5; k*=1.-q; }
  vec3 V=uCam-w; float d=length(V); V/=d; float nv=dot(n,V); float rim=pow(1.-clamp(abs(nv),0.,1.),1.6); float face=smoothstep(-.25,.25,nv); 
  float scan=.72+.5*smoothstep(.93,1.,sin((p.y*9.-uT*2.1+iR.w*6.)))+.28*sin(p.y*140.+uT*9.); float tw=.65+.7*step(.93,fract(seed*7.+uT*(.6+seed)))*uFx.z;
  vec3 c=mix(uTint,aC.rgb*aC.rgb*1.9+.06,.42)*iR.rgb; c=mix(c,vec3(dot(c,vec3(.33))),.08); vC=c*(face*(.26+1.3*rim)+.05)*scan*tw*k*iQ.w*uFx.w; 
  float big=step(s2,uFill.x); float px=uPx*(.75+.5*seed)*(1.+(1.-k)*.6)*mix(1.,uFill.y,big); vC*=mix(1.,mix(min(uFill.z,.07),uFill.z,smoothstep(4.,12.,d)),big); float sz=px/d; float mn=1.15; vC*=min(1.,sz*sz/(mn*mn)); gl_PointSize=clamp(sz,mn,48.); vR=0.;
  float T=exp(-hazeOD(uCam.y,w.y-uCam.y,d)); vC*=T*smoothstep(uNearC,uNearC*2.4,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(k<=.002||iQ.w<=0.) gl_Position=vec4(2.,2.,2.,1.);
}`;
const FS = `varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(vC*(1.-r)*(1.-r*.4)*1.3,1.); }`;
// a crowd: items [{clip, p:[x,y,z], yaw, phase, s, seed, tint}], grouped into one draw per clip. update(fn) may rewrite any instance each frame.
export class Crowd {
  constructor(scene, items, o = {}) {
    this.by = {}; this.items = items; this.g = new T.Group(); scene.add(this.g); this.g.userData.cast = false; items.forEach((it, i) => { it.i = i; (this.by[it.clip] ||= []).push(it); }); this.u = { uFx: { value: new T.Vector4(1, 0, 1, o.gain ?? 1) }, uTint: { value: new T.Color(...(o.tint || [1.0, .62, .26])) }, uPx: { value: o.px || 7 }, uKeep: { value: o.keep || 1 }, uFill: { value: new T.Vector3(...(o.fill || [.22, 4.5, .07])) }, uNearC: { value: o.near ?? .8 } }; this.gain = o.gain ?? 1; // nobody walks through the lens: figures fade out just before it
    for (const [n, L] of Object.entries(this.by)) {
      const c = C[n]; if (!c) throw new Error('no clip ' + n); const g = new T.InstancedBufferGeometry(), N = Math.floor(c.n * (o.keep || 1)); const ca = new T.BufferAttribute(c.col, 4, true); g.setAttribute('position', ca); g.setAttribute('aC', ca); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9); g.setDrawRange(0, N); g.instanceCount = L.length; const at = k => { const a = new T.InstancedBufferAttribute(new Float32Array(L.length * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }; const P = at('iP'), Q = at('iQ'), Rr = at('iR');
      const m = new T.ShaderMaterial({ uniforms: { ...G, ...this.u, uVat: { value: c.tex }, uLo: { value: new T.Vector3(...c.lo) }, uSz: { value: new T.Vector3(...c.sz) }, uCl: { value: new T.Vector4(c.f, c.rows, c.fps, c.loop) } }, vertexShader: VS.replace('VMID', o.vmid || '').replace('uKeepF(seed)', '1.'), fragmentShader: FS, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true, depthWrite: false });
      const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 960; pts.userData.cast = false; pts.userData.n = N; this.g.add(pts); L.forEach((it, i) => { it.a = [P, Q, Rr, i]; const r = it.tint || [1, 1, 1]; Rr.setXYZW(i, r[0], r[1], r[2], it.seed ?? i * .618 % 1); }); L.at = [P, Q, Rr];
    }
  }
  set(it, x, y, z, yaw, phase, on = 1, k = 1) { const [P, Q, , i] = it.a; P.setXYZW(i, x, y, z, yaw); Q.setXYZW(i, phase, it.s || 1, on, k); }
  detail(k) { for (const g of this.g.children) g.geometry.setDrawRange(0, Math.floor(g.userData.n * k)); this.u.uFx.value.w = this.gain / k; } // draw only a share of the points, each one brighter
  flush() { for (const L of Object.values(this.by)) { L.at[0].needsUpdate = L.at[1].needsUpdate = true; } }
}
export const clip = n => C[n];

// The walkers again, very small: eight of them drawn once from the baked figures into a sheet of 16 steps x 8 sides, for the thousands in the distance.
export const SMALL = ['w_a', 'm_a', 'w_b', 'c_a', 'm_b', 'w_c', 'm_d', 'c_b'], CELL = 2.08; let SH; // a cell is CELL metres high and half as wide
export function sheet(tint = [1, .62, .26]) {
  if (SH) return SH; const cw = 64, ch = 128, W = 4096, H = 2048, out = new Uint8Array(W * H * 4), a = new Float32Array(cw * ch * 3), pm = ch / CELL, el = .16, ce = Math.cos(el), se = Math.sin(el), R = 1.9;
  SMALL.forEach((nm, ci) => { const c = C[nm], d = c.tex.image.data, ox = ci % 4 * 1024, oy = (ci >> 2) * 1024;
    for (let s = 0; s < 16; s++) { const f0 = Math.round(s / 16 * c.f) * c.rows * 4096; for (let v = 0; v < 8; v++) { a.fill(0); const an = v * Math.PI / 4, sa = Math.sin(an), ca = Math.cos(an);
      for (let i = 0; i < c.n; i++) { const o = f0 + i * 4, w = d[o + 3]; let nx = w % 256 / 127.5 - 1, ny = Math.floor(w / 256) / 127.5 - 1; const nz = 1 - Math.abs(nx) - Math.abs(ny); if (nz < 0) { const q = nx; nx = (1 - Math.abs(ny)) * Math.sign(q); ny = (1 - Math.abs(q)) * Math.sign(ny); } const nv = (nx * sa * ce + ny * se + nz * ca * ce) / Math.hypot(nx, ny, nz); if (nv < -.2) continue;
        const b = ss(-.25, .25, nv) * (.26 + 1.3 * Math.pow(1 - Math.abs(nv), 1.6)), x = c.lo[0] + d[o] / 65535 * c.sz[0], y = c.lo[1] + d[o + 1] / 65535 * c.sz[1] - .98, z = c.lo[2] + d[o + 2] / 65535 * c.sz[2], px = (x * ca - z * sa) * pm + cw / 2, py = ch / 2 - (y * ce - (x * sa + z * ca) * se) * pm;
        for (let Y = Math.max(1, Math.ceil(py - R)); Y <= Math.min(ch - 2, py + R); Y++) for (let X = Math.max(1, Math.ceil(px - R)); X <= Math.min(cw - 2, px + R); X++) { const k = 1 - ((X - px) ** 2 + (Y - py) ** 2) / (R * R); if (k > 0) for (let j = 0; j < 3; j++) a[(Y * cw + X) * 3 + j] += b * k * k * (tint[j] * .58 + ((c.col[i * 4 + j] / 255) ** 2 * 1.9 + .06) * .42); } }
      for (let Y = 0; Y < ch; Y++) for (let X = 0; X < cw; X++) for (let j = 0; j < 3; j++) out[((oy + v * ch + Y) * W + ox + s * cw + X) * 4 + j] = 255 * Math.sqrt(1 - Math.exp(-a[(Y * cw + X) * 3 + j] * .42)); } } });
  SH = new T.DataTexture(out, W, H, T.RGBAFormat); SH.minFilter = T.LinearMipmapLinearFilter; SH.magFilter = T.LinearFilter; SH.generateMipmaps = true; SH.needsUpdate = true; return SH;
}
export const hue = q => { const h = q(); return h < .62 ? [1, .92 + .2 * q(), .85 + .4 * q()] : h < .80 ? [1, .74, 1.05] : h < .92 ? [.62, 1.15, 2.9] : [.80, 1.45, 1.6]; }; // most people are amber, some rose, a few blue or green
// Thousands of people in the distance, one sprite each, turned to the side the camera sees. phase counts walking cycles.
export class Far {
  constructor(scene, max, { gain = 1.6, near = 30, fall = .0009 } = {}) {
    const g = this.g = new T.BufferGeometry(), at = (k, n) => { const a = new T.BufferAttribute(new Float32Array(max * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = [at('position', 3), at('aW', 4), at('aT', 3)]; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9); g.setDrawRange(0, 0); this.u = { ...G, uSh: { value: sheet() }, uN: { value: new T.Vector3(near, fall, gain) } };
    this.pts = new T.Points(g, new T.ShaderMaterial({ uniforms: this.u, vertexShader: `${COMMON} uniform vec2 uRes; uniform vec3 uN; attribute vec4 aW; attribute vec3 aT; varying vec3 vC; varying vec4 vA; // aW: who, yaw, cycles walked, size
      void main(){ vec3 w=position+vec3(0.,.98*aW.w,0.), c=uCam-w; float d=length(c), h=${CELL.toFixed(2)}*aW.w*uRes.y*projectionMatrix[1][1]*.5/d, mn=3.; vC=aT*uN.z*smoothstep(uN.x*.8,uN.x*1.1,d)*min(1.,h*h/(mn*mn))*exp(-d*uN.y);
        vA=vec4(aW.x,fract((atan(c.x,c.z)-aW.y)/6.2831853+2.)*8.,fract(aW.z)*16.,log2(128./max(h,mn))); gl_PointSize=clamp(h,mn,260.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(vC.r+vC.g+vC.b<.003) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `uniform sampler2D uSh; varying vec3 vC; varying vec4 vA; vec3 cell(vec2 p,float s,float v){ float o=floor(vA.x+.5); vec3 c=textureLod(uSh,(vec2(mod(o,4.),floor(o/4.))*1024.+vec2((floor(s)+p.x)*64.,(floor(v)+p.y)*128.))/vec2(4096.,2048.),clamp(vA.w,0.,4.)).rgb; return c*c; }
      void main(){ vec2 p=vec2((gl_PointCoord.x-.5)*2.+.5,gl_PointCoord.y); if(p.x<.03||p.x>.97) discard; float s0=floor(vA.z+.01),s1=mod(s0+1.,16.),v0=min(floor(vA.y),7.),v1=mod(v0+1.,8.),fs=smoothstep(.15,.85,fract(vA.z)),fv=smoothstep(.3,.7,fract(vA.y)); gl_FragColor=vec4(vC*mix(mix(cell(p,s0,v0),cell(p,s1,v0),fs),mix(cell(p,s0,v1),cell(p,s1,v1),fs),fv),1.); }`, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true, depthWrite: false })); this.pts.frustumCulled = false; this.pts.renderOrder = 955; this.pts.userData.cast = false; scene.add(this.pts);
  }
  set(i, x, y, z, who, yaw, phase, s, c, on) { const [P, W, C] = this.a; P.setXYZ(i, x, y, z); W.setXYZW(i, who, yaw, phase, s); C.setXYZ(i, c[0] * on, c[1] * on, c[2] * on); }
  flush(n) { this.g.setDrawRange(0, n); for (const a of this.a) a.needsUpdate = true; }
}

// Somebody who is only ever seen as a shadow: small sun-facing cards on a baked figure, drawn into the shadow map and nowhere else.
export function shadowFigure(scene, name, size = .036) {
  const c = C[name], g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); const id = new Float32Array(c.n); for (let i = 0; i < c.n; i++) id[i] = i; g.setAttribute('iN', new T.InstancedBufferAttribute(id, 1)); g.instanceCount = c.n; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
  const u = { uVat: { value: c.tex }, uLo: { value: new T.Vector3(...c.lo) }, uSz: { value: new T.Vector3(...c.sz) }, uCl: { value: new T.Vector4(c.f, c.rows, c.fps, 0) }, uAt: { value: new T.Vector4() }, uPh: { value: new T.Vector3(0, 1, size) } };
  const none = new T.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.); discard; }' });
  none.depthTwin = new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3, vertexShader: `attribute float iN; uniform highp usampler2D uVat; uniform vec3 uLo,uSz,uPh; uniform vec4 uCl,uAt; vec3 fr(int f){ int i=int(iN); return vec3(texelFetch(uVat,ivec2(i%1024,i/1024+f*int(uCl.y)),0).xyz); }
    void main(){ float f=clamp(uPh.x*uCl.z,0.,uCl.x-1.001); int f0=int(f); vec3 p=uLo+mix(fr(f0),fr(min(f0+1,int(uCl.x)-1)),fract(f))/65535.*uSz; float cs=cos(uAt.w),sn=sin(uAt.w); p=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs)*(p*uPh.y)+uAt.xyz; vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*uPh.z*uPh.y; gl_Position=projectionMatrix*mv; }`, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' });
  const m = new T.Mesh(g, none); m.frustumCulled = false; scene.add(m); return { mesh: m, set(x, y, z, yaw, t, s = 1) { u.uAt.value.set(x, y, z, yaw); u.uPh.value.set(t, s, size); } };
}
