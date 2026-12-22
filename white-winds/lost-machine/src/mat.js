// One surface shader for the whole world, switched by defines, plus its shadow-depth twin.
import * as T from '../lib/three.module.js';
import { COMMON, SHADOW, LIGHT } from './glsl.js';

export const G = {}; // uniforms shared by every material (filled in core.js)

const VERT = /* glsl */`
${COMMON}
attribute vec4 aA; attribute vec4 aT;
#ifdef INST
attribute vec4 iD;
#endif
uniform float uGrow, uGrowPast, uGrowW, uNearF; uniform vec4 uSway; // (amount, height ref, flutter, stiffness)
varying vec3 vP; varying vec3 vN; varying vec2 vUv; centroid varying vec4 vA; centroid varying vec4 vT; varying vec3 vO; varying vec3 vNo; flat varying vec4 vI; flat varying float vL;
VPARS
void main(){
  vec3 p=position, n=normal; mat4 M=modelMatrix; vI=vec4(.5,0.,1.,.5);
  #ifdef INST
  M=modelMatrix*instanceMatrix; vI=iD;
  #endif
  vec3 base=(M*vec4(0.,0.,0.,1.)).xyz;
  #ifdef GROW
  float gv=uGrow;
  #ifdef MEMO
  gv=mix(gv,uGrowPast,memMask(base));
  #endif
  float g=clamp((gv-vI.y)/uGrowW,0.,1.); g=1.-pow(1.-g,2.2); p*=vec3(mix(.5,1.,g),1.,mix(.5,1.,g))*g; if(g<=.001) p=vec3(0.,-1e4,0.);
  #endif
  VMID
  vec4 w=M*vec4(p,1.); vec3 N=normalize(mat3(M)*n);
  #ifdef WIND
  float hh=uSway.y>0.?clamp(p.y/uSway.y,0.,1.5):aA.g; vec2 wd=uWind.xy; float ph=dot(base.xz,wd)*.12+vI.x*3.;
  float gust=.55+.45*sin(uWind.w*.9-ph)+.35*sin(uWind.w*2.3-ph*2.1+1.3); float amp=uSway.x*uWind.z*hh*hh;
  w.xz+=wd*amp*(gust+.25*sin(uWind.w*4.1+ph*5.)); w.xz+=vec2(-wd.y,wd.x)*amp*.35*sin(uWind.w*1.7+ph*3.);
  w.y-=amp*amp*.35/max(.2,uSway.y); float fl=uSway.z*uWind.z*aA.g; w.xyz+=N*fl*sin(uWind.w*7.+dot(p,vec3(9.1,7.7,8.3))+vI.x*40.);
  #endif
  vP=w.xyz; vN=N; vUv=uv; vA=aA; vT=aT; vL=floor(aA.g*255.+.5); vO=position; vNo=normal;
  VEND
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const TILES = /* glsl */`
uniform highp sampler2DArray uTA, uTN; uniform vec2 uTS[32];  // albedo+height, normal.xy+rough+ao, (1/size m, roughness bias)
uniform sampler2D uNz;
vec4 nz(vec2 u){ return texture(uNz,u); }
void tile(float L,vec2 u,out vec4 a,out vec4 n){ int i=int(L); vec2 s=u*uTS[i].x; a=texture(uTA,vec3(s,L)); n=texture(uTN,vec3(s,L)); }
void tileG(float L,vec2 u,vec2 dx,vec2 dy,out vec4 a,out vec4 n){ float k=uTS[int(L)].x; vec2 s=u*k; float r=texture(uNz,u*.013+L*.37).x; float f=fract(r*9.); vec2 o1=vec2(sin(floor(r*9.)*vec2(3.,7.))),o2=vec2(sin((floor(r*9.)+1.)*vec2(3.,7.)));
  dx*=k; dy*=k; if(f<.33){ a=textureGrad(uTA,vec3(s+o1,L),dx,dy); n=textureGrad(uTN,vec3(s+o1,L),dx,dy); return; } if(f>.67){ a=textureGrad(uTA,vec3(s+o2,L),dx,dy); n=textureGrad(uTN,vec3(s+o2,L),dx,dy); return; }
  vec4 a1=textureGrad(uTA,vec3(s+o1,L),dx,dy),a2=textureGrad(uTA,vec3(s+o2,L),dx,dy); float m=smoothstep(.41,.59,f+clamp(.25*(a2.a-a1.a),-.08,.08)); a=mix(a1,a2,m); n=mix(textureGrad(uTN,vec3(s+o1,L),dx,dy),textureGrad(uTN,vec3(s+o2,L),dx,dy),m); }
`;

const FRAG = /* glsl */`
${COMMON}${SHADOW}${LIGHT}
varying vec3 vP; varying vec3 vN; varying vec2 vUv; centroid varying vec4 vA; centroid varying vec4 vT; varying vec3 vO; varying vec3 vNo; flat varying vec4 vI; flat varying float vL;
uniform sampler2D uMap,uNm,uArm; uniform vec3 uCol; uniform vec3 uEmi; uniform vec4 uPbr; uniform vec3 uTrans; uniform float uAge; uniform float uLit; uniform vec4 uGL; uniform vec4 uGLt; uniform float uNearF; uniform vec3 uLeafT; uniform vec4 uMisc;
${TILES}
FPARS
vec3 bump(vec3 N,vec3 tn,vec3 P,vec2 u){ vec3 q0=dFdx(P),q1=dFdy(P); vec2 s0=dFdx(u),s1=dFdy(u); vec3 q1p=cross(q1,N),q0p=cross(N,q0); vec3 t=q1p*s0.x+q0p*s1.x,b=q1p*s0.y+q0p*s1.y; float d=max(dot(t,t),dot(b,b)); float k=d==0.?0.:inversesqrt(d); return normalize(t*(tn.x*k)+b*(tn.y*k)+N*tn.z); }
void main(){
  vec3 V=normalize(uCam-vP); vec3 Ng=normalize(vN);
  #ifdef TWO
  if(!gl_FrontFacing) Ng=-Ng;
  #endif
  vec3 N=Ng; vec4 alb=vec4(uCol,1.); float rough=uPbr.x, metal=uPbr.y, ao=1.; vec3 emi=uEmi, trans=vec3(0.); float alpha=1.;
  float mem=0.;
  #ifdef MEMO
  mem=memMask(vP);
  #endif
  float age=uAge*(1.-mem);
  #ifdef MAP
  alb=texture(uMap,vUv)*vec4(uCol,1.);
  #ifdef ALPHA
  { vec2 ts=vec2(textureSize(uMap,0)); vec2 du=dFdx(vUv*ts),dv=dFdy(vUv*ts); float mip=max(0.,.5*log2(max(dot(du,du),dot(dv,dv)))); alpha=alb.a*(1.+mip*.22); alpha=(alpha-uPbr.z)/max(fwidth(alpha),1e-4)+.5; if(alpha<=.02) discard; alpha=min(alpha,1.);
  #ifdef FOL
  { float fz=abs(dot(normalize(cross(dFdx(vP),dFdy(vP))),V)); float dc=distance(vP,uCam), nr=smoothstep(3.,7.,dc); alpha*=smoothstep(mix(.02,.06,nr),mix(.12,.34,nr),fz)*smoothstep(uNearF*.55,uNearF,dc); if(alpha<=.02) discard; }
  #endif
  }
  #endif
  #endif
  #ifdef NMAP
  { vec3 t=texture(uNm,vUv).xyz*2.-1.; t.y=-t.y; t.xy*=uPbr.w; N=bump(Ng,t,vP,vUv); }
  #endif
  #ifdef ARMMAP
  { vec3 a=texture(uArm,vUv).rgb; ao*=mix(1.,a.r,.9); rough*=a.g; metal*=a.b; }
  #endif
  #ifdef AOATT
  ao*=vA.r;
  #endif
  #ifdef TILE
  { vec3 an=abs(vNo); vec2 u=vUv; if(vA.a>.5) u=an.y>an.x&&an.y>an.z?vO.xz:(an.x>an.z?vO.zy*vec2(-sign(vNo.x),1.):vO.xy*vec2(sign(vNo.z),1.));
    float gls=0.;
    if(vL<31.5){ vec4 a,n; tile(vL,u,a,n); vec3 t=vec3(n.xy*2.-1.,0.); t.z=sqrt(max(.05,1.-dot(t.xy,t.xy))); N=bump(Ng,t,vP,u); alb.rgb=a.rgb*vT.rgb; rough=clamp(n.b+uTS[int(vL)].y,.04,1.); ao*=n.a; metal=(vL==10.||vL==11.)?.55:0.; }
    else { vec4 q=nz(u*.7), q2=nz(u*3.1); alb.rgb=vT.rgb*vT.rgb; 
      if(vL<32.5){ gls=1.; float dirt=(.25+.75*smoothstep(.2,.95,q.x*.5+q2.y*.5))*(.10+.52*age); alb.rgb=mix(vec3(.018,.022,.024),vec3(.36,.31,.24),dirt*.6); rough=mix(.04,.55,dirt); N=normalize(Ng+vec3(q.x-.5,q.y-.5,q.w-.5)*.05); }
      else if(vL<33.5){ rough=.30+.25*q2.y; alb.rgb*=.88+.24*q.y; } else if(vL<34.5){ rough=.88; alb.rgb*=.82+.36*q2.y; } else if(vL<35.5){ metal=1.; rough=.32+.3*q2.y; alb.rgb*=.8+.3*q.x; }
      else if(vL<36.5){ rough=.4; alb.rgb=vT.rgb*.25+.10; } else if(vL<37.5){ rough=mix(.20,.72,age*(.55+.45*q.x)); alb.rgb*=.9+.2*q2.y; } else { rough=.9; alb.rgb*=.7+.6*q2.y; } }
    vec3 sO=vO,sN=abs(vNo);
    #ifdef WST
    sO=vP; sN=abs(Ng);
    #endif
    vec4 m1=nz(sO.xz*.021+sO.y*.017), m2=nz(vec2(dot(sO.xz,vec2(1.,.93))*.23,sO.y*.035)); 
    alb.rgb*=mix(1.,.72+.56*m1.x,.55);
    if(age>0.&&vT.a<.1&&gls<.5){ float wall=1.-smoothstep(.35,.75,abs(vNo.y)); float up=smoothstep(.6,.95,Ng.y);
      float hard=step(31.5,vL); float st=smoothstep(.60,.24,m2.z+.22*m1.y)*wall*(1.-.8*hard)*smoothstep(0.,.5,m1.x+.12); vec3 c=alb.rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(c,mix(vec3(l),c,.62)*1.06+.02,age*.75); c*=1.-age*.50*st*(1.-.4*vA.b); c=mix(c,vec3(.40,.34,.26)*(.8+.4*m1.y),hard*age*wall*.30*(.4+m1.x));
      float cav=smoothstep(.85,.35,vA.r+.35*(m1.y-.5)); c=mix(c,c*vec3(.38,.36,.24),age*.8*cav); c=mix(c,vec3(.36,.30,.22)*(.7+.6*m1.y),age*up*(.35+.5*m1.x)*uMisc.x); 
      if(vL<1.5&&wall>0.){ vec2 cu=sN.x>sN.z?sO.zy:sO.xy; vec4 m3=nz(cu*.083+.31); float cv=m3.w*.50+m3.y*.20+m1.x*.30+age*.10+(m2.y-.5)*.05, ch=smoothstep(.800,.812,cv)*wall; vec2 bk=cu/vec2(.40,.20); bk.x+=.5*mod(floor(bk.y),2.); vec2 bf=abs(fract(bk)-.5); float mo=max(smoothstep(.475,.49,bf.x),smoothstep(.45,.48,bf.y)); c*=1.-.35*age*smoothstep(.765,.80,cv)*(1.-ch)*wall; c=mix(c,vec3(.34,.315,.28)*(.75+.5*m3.y)*(1.-.45*mo),ch*min(1.,age*1.4)); } /* stucco peels off the cinder block */ alb.rgb=c; rough=mix(rough,.95,age*.6); }
    if(vT.a>.1){ float li=max(uLit,mem*uMemK.w); if(li>0.){ vec3 e=vT.rgb;
      if(vL>31.5&&vL<32.5){ vec2 q=fract(vUv); float sd=floor(vUv.x); float cw=.10+.16*h11(sd*3.1), cu=step(q.x,cw)+step(1.-cw,q.x); vec2 lp=vec2(.25+.5*h11(sd),.38+.2*h11(sd*5.3)); float lg=exp(-length((q-lp)*vec2(1.3,1.))*3.2); // a lamp and curtains behind the glass
        float rm=smoothstep(.02,.0,abs(q.y-.30-.1*h11(sd*7.)))*.0; e=mix(vT.rgb*(.14+1.7*lg)*(1.-.35*step(q.y,.22)),vT.rgb*vec3(1.,.86,.68)*(.42+.5*lg)*(.72+.28*sin(q.x*110.+sd)),min(cu,1.)); li*=.35+.65*step(.25,h11(sd*9.7)); }
      emi+=e*vT.a*vT.a*li*12.; } }
  }
  #endif
  #ifdef GROUND
  { vec2 u=vP.xz; vec2 dx=dFdx(u),dy=dFdy(u); vec4 w=vT; vec4 m=nz(u*.031),m3=nz(u*.21); w=max(vec4(0.),w+(vec4(m.x,m.y,m.w,m3.x)-.5)*uGLt*step(.004,w)); vec4 A=vec4(0.),B=vec4(0.),a,n; float s=0.,k; vec4 L=uGL;
    for(int i=0;i<4;i++){ if(w[i]<.02) continue; tileG(L[i],u,dx,dy,a,n); k=w[i]*(.25+a.a*1.2); k*=k; k*=k; A+=a*k; B+=n*k; s+=k; } A/=max(s,1e-6); B/=max(s,1e-6);
    vec3 t=vec3(B.xy*2.-1.,0.); t.xy*=uPbr.w; t.z=sqrt(max(.05,1.-dot(t.xy,t.xy))); N=normalize(vec3(Ng.x+t.x,Ng.y*t.z,Ng.z+t.y)); alb.rgb=A.rgb*uCol*(.78+.44*m.x)*mix(vec3(1.),vec3(1.06,1.,.9),m.y-.5); rough=clamp(B.b,.05,1.); ao*=B.a; }
  #endif
  #ifdef FOL
  { alb.rgb*=mix(vec3(1.),uLeafT,1.)*(.72+.56*vI.w); alb.rgb=mix(alb.rgb,alb.rgb*vec3(1.18,1.02,.62),max(0.,vI.x-.6)*.9); trans=alb.rgb*uTrans; }
  #endif
  FMID
  Surf s; s.alb=min(alb.rgb,vec3(.95)); s.N=N; s.rough=clamp(rough,.04,1.); s.metal=metal; s.ao=ao; s.emi=emi; s.trans=trans; s.amb=1.;
  vec3 c=shade(s,vP,V,Ng,gl_FragCoord.xy);
  #ifdef MEMO
  c+=vec3(1.,.62,.25)*memEdge(vP)*(.25+alb.rgb)*uMemK.w*1.4;
  #endif
  FEND
  gl_FragColor=vec4(haze(c,vP),alpha);
}`;
const DFRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D uMap; uniform vec4 uPbr;
void main(){
  #ifdef ALPHA
  if(texture(uMap,vUv).a<uPbr.z*.9) discard;
  #endif
  gl_FragColor=vec4(1.); }`;

export const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
export const flat = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;
const sub = (s, h) => s.replace('VPARS', h.vpars || '').replace('VMID', h.vmid || '').replace('VEND', h.vend || '').replace('FPARS', h.fpars || '').replace('FMID', h.fmid || '').replace('FEND', h.fend || '');
export function M(o = {}) {
  const d = {}; for (const k of (o.def || '').split(' ')) if (k) d[k] = 1;
  if (o.map) d.MAP = 1; if (o.nm) d.NMAP = 1; if (o.arm) d.ARMMAP = 1; if (o.alpha) d.ALPHA = 1; if (o.two || o.alpha) d.TWO = 1;
  const u = { ...G,
    uMap: { value: o.map || white }, uNm: { value: o.nm || flat }, uArm: { value: o.arm || white },
    uCol: { value: new T.Color(...(o.col || [1, 1, 1])) }, uEmi: { value: new T.Color(...(o.emi || [0, 0, 0])) },
    uPbr: { value: new T.Vector4(o.rough ?? 1, o.metal ?? (o.arm ? 1 : 0), o.alpha || .5, o.bump ?? 1) }, uTrans: { value: new T.Color(...(o.trans || [0, 0, 0])) },
    uGrow: o.uGrow || { value: 1 }, uGrowPast: { value: o.growPast ?? 0 }, uGrowW: { value: o.growW ?? .25 }, uSway: { value: new T.Vector4(...(o.sway || [0, 0, 0, 0])) },
    uAge: o.uAge || { value: o.age ?? 0 }, uLit: o.uLit || { value: 0 }, uGL: { value: new T.Vector4(...(o.gl || [0, 0, 0, 0])) }, uGLt: { value: new T.Vector4(...(o.glt || [.6, .6, .6, .6])) },
    uLeafT: o.uLeafT || { value: new T.Color(...(o.leaf || [1, 1, 1])) }, uMisc: { value: new T.Vector4(...(o.misc || [1, 0, 0, 0])) }, ...(o.u || {}) };
  const base = { uniforms: u, defines: d, side: d.TWO ? T.DoubleSide : (o.side ?? T.FrontSide) };
  const m = new T.ShaderMaterial({ ...base, vertexShader: sub(VERT, o), fragmentShader: sub(FRAG, o) });
  if (o.alpha) m.alphaToCoverage = true;
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset * 2; }
  m.depthTwin = new T.ShaderMaterial({ ...base, side: T.DoubleSide, vertexShader: sub(VERT, o), fragmentShader: DFRAG, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 });
  m.U = u; return m;
}
