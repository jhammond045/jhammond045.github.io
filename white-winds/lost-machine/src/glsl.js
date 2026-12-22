// Shared GLSL: noise, sky lookup, haze, shadows, lighting.
export const COMMON = /* glsl */`
#define PI 3.14159265
uniform float uT; uniform vec3 uCam;
uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSH[9];
uniform highp sampler3D uSkyT; uniform vec4 uSkyP; uniform vec3 uSkyK; uniform vec3 uSkyN;   // P: (sunSliceZ, sunAz, horizonDim, envMix)
uniform vec4 uHaze; uniform vec3 uHazeX; uniform vec3 uHazeC; uniform vec4 uHazeG;             // (density, falloff, y0, start) extinction tint glow
uniform vec4 uMem; uniform vec4 uMemK;                                                        // memory wave: centre+radius, (softness, strength, noise, night)
uniform vec4 uWind;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float sat(float x){ return clamp(x,0.,1.); }
vec3 sky(vec3 d){
  float e=asin(clamp(d.y,0.,1.))/(PI*.5), v=.5+.5*sqrt(e);
  float lh=length(d.xz)+1e-5, a=acos(clamp(dot(d.xz/lh,vec2(cos(uSkyP.y),sin(uSkyP.y))),-1.,1.))/PI;
  vec3 c=texture(uSkyT,vec3(a*(47./48.)+.5/48.,v*(63./64.)+.5/64.,uSkyP.x*(71./72.)+.5/72.)).rgb*uSkyK+uSkyN*(1.-.6*sqrt(max(d.y,0.)));
  return c;
}
vec3 shIrr(vec3 n){ return max(vec3(0.),uSH[0]*.282095+.488603*(uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)
  +1.092548*(uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[7]*n.x*n.z)+uSH[6]*.315392*(3.*n.z*n.z-1.)+uSH[8]*.546274*(n.x*n.x-n.y*n.y)); }
float hazeOD(float y0,float dy,float d){ float k=uHaze.y, t=k*dy; float i=abs(t)>1e-3?(1.-exp(-clamp(t,-30.,30.)))/t:1.-.5*t; return uHaze.x*exp(-k*(y0-uHaze.z))*max(0.,d-uHaze.w)*i; }
vec3 hazeS(vec3 rd){ vec3 h=normalize(vec3(rd.x,max(rd.y,.015),rd.z)); float c=max(dot(rd,uSun),0.); return sky(h)*uHazeC+uSunC*(uHazeG.x*pow(c,uHazeG.y)+uHazeG.z); }
vec3 haze(vec3 col,vec3 P){ vec3 v=P-uCam; float d=length(v); vec3 rd=v/max(d,1e-4); vec3 T=exp(-hazeOD(uCam.y,v.y,d)*uHazeX); return col*T+hazeS(rd)*(1.-T); }
float memMask(vec3 P){ if(uMemK.y<=0.) return 0.; float d=distance(P,uMem.xyz)+(vn(P.xz*.35)+vn(P.xz*1.3+P.y)*.5-.75)*uMemK.z; return uMemK.y*smoothstep(uMem.w+uMemK.x*.5,uMem.w-uMemK.x*.5,d); }
float memEdge(vec3 P){ if(uMemK.y<=0.) return 0.; float d=distance(P,uMem.xyz)+(vn(P.xz*.35)+vn(P.xz*1.3+P.y)*.5-.75)*uMemK.z-uMem.w; return uMemK.y*exp(-d*d/(uMemK.x*uMemK.x*.12+.001)); }
`;
export const SHADOW = /* glsl */`
uniform highp sampler2DShadow uShT; uniform mat4 uShM[2]; uniform vec4 uShP;  // (texel, softness, strength, bias scale)
const vec2 VD[12]=vec2[12](vec2(.2887,0.),vec2(-.3687,.3378),vec2(.0564,-.6429),vec2(.4648,.6066),vec2(-.8532,-.1506),vec2(.8107,-.5157),vec2(-.2716,1.0043)*.96,vec2(-.4950,-.9766)*.92,vec2(1.1156,.2977)*.85,vec2(-1.1743,.6158)*.74,vec2(.5203,-1.3044)*.7,vec2(.5254,1.4006)*.66);
float shCas(int i,vec3 P,float rot,int n){ vec4 q=uShM[i]*vec4(P,1.); vec3 s=q.xyz*.5+.5; if(s.x<.004||s.x>.996||s.y<.004||s.y>.996) return -1.; if(s.z>=1.) return 1.;
  float cs=cos(rot),sn=sin(rot),r=uShP.y*uShP.x*(i==0?1.:.45),a=0.; mat2 m=mat2(cs,sn,-sn,cs);
  for(int k=0;k<n;k++){ vec2 o=m*VD[k]*r; vec2 uv=clamp(s.xy+o,.002,.998); a+=texture(uShT,vec3((uv.x+float(i))*.5,uv.y,s.z)); } return a/float(n); }
#ifdef FOL
#define SHN 5
#else
#define SHN 12
#endif
float shadow(vec3 P,vec3 N,vec2 fc){ if(uShP.z<=0.) return 1.; float b=uShP.w*(1.6-sat(dot(N,uSun))); float rot=ign(fc)*6.2832; float s=shCas(0,P+N*b,rot,SHN); if(s<0.) s=shCas(1,P+N*b*3.,rot,SHN/2); if(s<0.) s=1.; return mix(1.,s,uShP.z); }
float shadow1(vec3 P){ if(uShP.z<=0.) return 1.; float s=shCas(0,P,0.,1); if(s<0.) s=shCas(1,P,0.,1); if(s<0.) s=1.; return mix(1.,s,uShP.z); }
`;
export const LIGHT = /* glsl */`
uniform sampler2D uGlowT; uniform vec4 uGlowB; uniform vec4 uGlowK;              // light-splat map: centre xz, 1/size, base height ; (strength, height falloff, spec, -)
uniform vec4 uL[8]; uniform vec3 uLC[8]; uniform int uLN;
vec3 envBRDF(vec3 F0,float r,float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 AB=vec2(-1.04,1.04)*a+q.zw; return F0*AB.x+AB.y; }
float D_V(float nh,float nl,float nv,float r){ float a=max(r*r,.0025),a2=a*a,d=nh*nh*(a2-1.)+1.; float k=a*.5; return a2/(PI*d*d)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
struct Surf{ vec3 alb; vec3 N; float rough; float metal; float ao; vec3 emi; vec3 trans; float amb; };
vec3 envSpec(vec3 R,float r){ vec3 s=mix(sky(normalize(vec3(R.x,abs(R.y)+.02,R.z))),shIrr(R),smoothstep(.05,.75,r)); vec3 g=shIrr(vec3(R.x*.3,-1.,R.z*.3)); return mix(g,s,smoothstep(-.12-r*.3,.1+r*.3,R.y)); }
vec3 glowAt(vec3 P,vec3 N){ if(uGlowK.x<=0.) return vec3(0.); vec2 uv=(P.xz-uGlowB.xy)*uGlowB.z+.5; if(uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.) return vec3(0.);
  vec2 ed=min(uv,1.-uv); vec3 g=texture(uGlowT,uv).rgb*smoothstep(0.,.10,min(ed.x,ed.y)); float e=.012; vec3 l=vec3(.33); float gx=dot(texture(uGlowT,uv+vec2(e,0)).rgb-texture(uGlowT,uv-vec2(e,0)).rgb,l), gz=dot(texture(uGlowT,uv+vec2(0,e)).rgb-texture(uGlowT,uv-vec2(0,e)).rgb,l);
  vec2 G=vec2(gx,gz)/(dot(g,l)+.02); float h=max(0.,P.y-uGlowB.w); vec3 L=normalize(vec3(G.x*2.,.9-h*.5,G.y*2.)); return g*uGlowK.x*exp(-h*uGlowK.y)*(.35+.65*max(0.,dot(N,L)*.7+.3)); }
vec3 shade(Surf s,vec3 P,vec3 V,vec3 Ng,vec2 fc){
  vec3 F0=mix(vec3(.04),s.alb,s.metal), dif=s.alb*(1.-s.metal); float nv=max(dot(s.N,V),.001);
  float sh=shadow(P,Ng,fc); vec3 L=uSun,H=normalize(L+V); float nl=dot(s.N,L);
  vec3 c=vec3(0.); float gl=1.;
  #ifdef NOGLINT
  gl=0.;
  #endif
  if(nl>0.){ vec3 F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.); c+=(dif/PI+gl*F*D_V(max(dot(s.N,H),0.),nl,nv,s.rough))*uSunC*nl*sh; }
  if(s.trans.x+s.trans.y+s.trans.z>0.){ float bk=max(0.,-nl*.6+.4), vl=pow(max(0.,dot(-V,L)),3.); c+=s.trans*uSunC*sh*(bk*.28+vl*.55)/PI*2.; }
  c+=dif*shIrr(s.N)*s.ao*s.amb; if(s.trans.x>0.) c+=s.trans*shIrr(-s.N)*s.ao*s.amb*.5;
  vec3 R=reflect(-V,s.N); float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao)*s.amb; 
  #ifdef FOL
  c+=shIrr(R)*.05*so*uSkyP.w;
  #else
  c+=envSpec(R,s.rough)*envBRDF(F0,s.rough,nv)*so*uSkyP.w;
  #endif
 
  vec3 g=glowAt(P,s.N); c+=(dif/PI*3.+F0*uGlowK.z*(1.-s.rough))*g*s.ao;
  for(int i=0;i<8;i++){ if(i>=uLN) break; vec3 d=uL[i].xyz-P; float q=dot(d,d); float at=1./(q+.15); float w=sat(1.-q*q/(uL[i].w*uL[i].w*uL[i].w*uL[i].w)); at*=w*w; if(at<=0.) continue; vec3 l=normalize(d),h=normalize(l+V); float n=max(0.,dot(s.N,l)*.85+.15);
    c+=(dif/PI+gl*(F0+(1.-F0)*pow(1.-max(dot(h,V),0.),5.))*D_V(max(dot(s.N,h),0.),max(n,.01),nv,max(s.rough,.12)))*uLC[i]*n*at*mix(1.,s.ao,.6); if(s.trans.x>0.) c+=s.trans*uLC[i]*at*.12; }
  return c+s.emi;
}
`;
