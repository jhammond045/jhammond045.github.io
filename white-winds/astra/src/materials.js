const shared = `
uniform float time,night,dusk,hall,foggy,air,seaMist,altitude,beat,shimmer,phrase,turn,echo;
uniform sampler2D field;
uniform vec3 horizon,skyLight,sunlight,sunDir;
varying vec3 wp;
float fogAt(vec3 pos){
 float d=length(pos-cameraPosition);
 float y=max(0.,pos.y);
 float f=exp(-.059*y);
 return 1.-exp(-pow(d*air,1.76)*(.56+f*.63)-seaMist*f*f*(1.-exp(-.016*d)));
}
vec3 fog(vec3 c,vec3 p){
 float f=fogAt(p);
 vec3 v=normalize(p-cameraPosition);
 vec3 lit=horizon+sunlight*.235*pow(max(.0,dot(v,sunDir)),4.);
 vec3 hue=mix(lit,vec3(.015,.054,.11),hall);
 return mix(c,hue,f);
}
float noise(vec2 p){return texture2D(field,p).r;}
const float tau=6.2831853;
`
export const vert = `
attribute vec4 paint;
attribute vec2 props;
varying vec3 wp,vn;
varying vec4 color;
varying vec2 info;
uniform float time;
void main(){
 vec3 p=position;
 vn=mat3(modelMatrix)*normal;
 color=paint;info=props;
 if(paint.w>5.5 && paint.w<6.5){
  float t=time*1.73+position.y*.6+position.x*.62+position.z*.46;
  p+=vec3(.48*sin(t)+.17*sin(t*1.72),.06*cos(t),.31*cos(t)) * props.x;
 }
 wp=(modelMatrix*vec4(p,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}
`
export const shadows = `
uniform sampler2D shadow;
uniform mat4 shadeVP;
uniform float shadeSize;
float shadowAt(vec3 p,vec3 n){
 vec3 q=(shadeVP*vec4(p+n*.043,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(q.xy-.5),vec2(.499))))return 1.;
 vec2 f=fract(q.xy*shadeSize-.5);
 vec2 u=q.xy-f/shadeSize;
 vec2 s=vec2(1./shadeSize,0.);
 float bias=.00013;
 float z=q.z-bias;
 vec4 val=vec4(texture2D(shadow,u).x,texture2D(shadow,u+s.xy).x,texture2D(shadow,u+s.yx).x,texture2D(shadow,u+s.xx).x);
 vec4 a=smoothstep(vec4(z-.00012),vec4(z),val);
 return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
}
`
export const frag =
  shared +
  shadows +
  `
varying vec3 vn;
varying vec4 color;
varying vec2 info;
uniform vec3 jewel;
uniform float choir;
vec3 mosaic(vec2 q){
 float r=length(q),p=atan(q.y,q.x);
 float ring=floor(r*1.65),s=sin(p*16.+ring*1.57+turn);
 vec2 tile=vec2(fract(1.65*r+.13*s),fract(p*16./tau+ring*.5+turn/tau*.5));
 vec2 g=abs(tile-.5);
 float d=(g.x+g.y*1.14);
 vec3 c=mix(vec3(.014,.1,.18),vec3(.033,.39,.41),smoothstep(.28,.32,d));
 c=mix(c,vec3(.92,.74,.45),smoothstep(.48,.5,d));
 c=mix(c,vec3(.59,.19,.054),smoothstep(.57,.59,d));
 if(mod(ring,6.)==0.)c=mix(vec3(.76,.64,.35),vec3(.02,.17,.31),smoothstep(.03,.1,min(g.x,g.y)));
 if(d<.14)c=vec3(.82,.5,.19);
 c=mix(c,vec3(.95,.89,.74),smoothstep(.46,.48,max(g.x,g.y)));
 return c;
}
void main(){
 if(wp.y<-.1)discard;
 vec3 N=normalize(vn),V=normalize(cameraPosition-wp);
 if(dot(N,V)<0.)N=-N;
 float dis=distance(cameraPosition,wp);
 vec3 R=reflect(-V,N);
 float mat=color.a;
 float fre=pow(1.-abs(dot(N,V)),4.);
 vec2 uv=wp.xz+.71*wp.yx+.375*wp.zy;
 vec4 grout=texture2D(field,uv*.058);
 vec3 base=color.rgb*(.904+.167*grout.g+.168*(grout.b-.5));
 if(mat<.5|| (mat>4.5&&mat<5.5)){
   vec2 stoneUV=wp.xy*vec2(.133,.139)+wp.zy*vec2(.096,.041);
   vec3 sand=texture2D(field,stoneUV).rgb;
   vec2 pores=texture2D(field,stoneUV*.17).rg;
   base*=.968+.114*sand.g-.18*smoothstep(.53,.89,pores.r);
   N=normalize(N+.065*(sand.brg-.5)*(1.-smoothstep(8.,50.,dis)));
 }
 float gloss=.028;
 if(mat>2.5 && mat<3.5)base*=mosaic(wp.xz);
 if(mat>4.5 && mat<5.5){
   float row=(wp.y+.04)*1.31;
   float inset=abs(fract(row)-.5);
   float joint=abs(fract((wp.x+wp.z)*.546+floor(row)*.5)-.5);
   base*=1.-.138*smoothstep(.476,.50,max(inset,joint))*(1.-smoothstep(19.,55.,dis));
   base*=mix(vec3(.35,.495,.57),vec3(1.),smoothstep(.16,1.67,wp.y+.49*(grout.g-.5)));
 }
 float light=shadowAt(wp,N);
 float df=max(dot(N,sunDir),0.);
 float sparkle=pow(max(.0,dot(R,sunDir)),142.);
 vec3 ambient=skyLight*(.68+.38*N.y+.105*N.z-.05*N.x)+(.052+N.y*-.035)*sunlight*vec3(.69,.58,.41);
 float bouncing=pow(1.-smoothstep(.01,5.5,wp.y),1.6);
 ambient+=vec3(.0,.105,.142)*bouncing*(1.-night);
 vec3 c=base*(ambient+sunlight*(light*df));
 if(mat>.5 && mat<1.5){
   float refl=smoothstep(-.16,.12,R.y);
   c=base*(mix(ambient*vec3(.41,.26,.24),skyLight*1.4+sunlight*.52,refl)+sunlight*df*.43*light);
   c+=sunlight*light*(sparkle*4.8+.92*pow(max(.0,dot(R,sunDir)),10.))+fre*.3;
   c+=base*(.045+night*.085);
 }else if(mat>1.5 && mat<2.5){
   float strike=exp(-3.2*abs(info.y-phrase));
   c=base*(.38+night*.85+.48*shimmer+info.x*(.52+strike*(1.37+beat+echo)));
   c*=.57+.52*max(.0,dot(N,normalize(vec3(-.6,.91,.31))))+.36*fre;
   if(info.x>1.7){
    // A small sun behind vitreous enamel in the middle of the lotus
    vec2 cr=R.xy*.091+R.z*.057;
    float molten=noise(cr+vec2(.012*time,.01));
    float vein=noise(cr*1.65+vec2(.08*molten,.011*time));
    c=vec3(1.,.39,.049)*(.054+.64*fre+.36*df+.34*molten+.42*pow(vein,2.1));
    c+=vec3(1.,.78,.295)*(pow(vein,3.1)*1.31+fre+4.*sparkle);
    c*=.75+night*.75+shimmer*.17;
   }
 }else if(mat>6.5){
   vec2 q=vec2(abs(fract(wp.x*2.77)-.5)*2.,abs(fract((wp.y-.11)/.28446)-.5)*2.);
   float mark=1.-smoothstep(.039,.117,abs(q.x+q.y-1.));
   float chase=exp(-abs(wp.z-cameraPosition.z+mod((time-386.86)*6.2,13.))*.44);
   c+=vec3(.95,.46,.082)*(.068+.77*chase)*mark;
 }else if(mat>5.5 && mat<6.5){
   c=base*(ambient*1.27+sunlight*(abs(dot(N,sunDir))*.51+.48)*(.39+light*.61));
 }else{
   c+=sunlight*light*sparkle*(mat>2.5&&mat<3.5?.73:gloss);
   c+=skyLight*.092*fre;
   if(wp.y<5. && night<.9){
    vec2 ca=wp.xz*.094+vec2(.003*time,.069*wp.y+.005*time);
    float rip=noise(ca)+noise(ca.yx*.83-.0046*time);
    float caustic=pow(1.-clamp(abs(1.-rip)*5.,0.,1.),2.);
    c+=vec3(.092,.21,.215)*caustic*bouncing*(1.-night);
   }
   if(night>.05){
    float lam=exp(-.33*length(wp.xz-jewel.xz)-.16*abs(wp.y-jewel.y));
    c+=vec3(.85,.27,.043)*lam*base*night;
   }
 }
 gl_FragColor=vec4(fog(max(vec3(0),c),wp),1.);
}
`
export const mistVert = `
attribute vec4 seed;
uniform float time;
varying vec3 wp;
varying vec2 vUv;
varying vec4 data;
void main(){
 wp=position+vec3(3.*sin(time*.044+seed.y*43.),.28*cos(time*.112+seed.x),0.);
 vUv=uv;
 data=seed;
 vec4 p=viewMatrix*vec4(wp,1.);
 p.xy+=(uv-.5)*seed.xy;
 gl_Position=projectionMatrix*p;
}`
export const mistFrag =
  shared +
  `
uniform sampler2D fog0,fog1;
varying vec2 vUv;
varying vec4 data;
void main(){
 vec2 uv=vUv;
 uv+=vec2(.026,.018)*(texture2D(field,uv*.15+vec2(time*.004,data.y)).rg-.5);
 vec4 pack1=texture2D(fog0,uv);
 if(data.z>=2.)pack1=texture2D(fog1,uv);
 vec2 pair=mod(data.z,2.)<1.?pack1.rg:pack1.ba;
 float d=length(cameraPosition-wp);
 float clouds=step(24.,wp.y);
 float lum=pair.x;
 float a=pair.y*data.w*smoothstep(.6,6.,d)*mix(foggy,1.,clouds);
 vec3 smoke=mix(horizon*.86,skyLight+sunlight*vec3(1.36,1.27,1.1),lum);
 vec3 shade=mix(skyLight*vec3(.26,.4,.63),sunlight*1.11+skyLight,lum*lum);
 smoke=mix(smoke,shade,clouds);
 smoke=mix(smoke,horizon,.38*(1.-exp(-d*.007)));
 gl_FragColor=vec4(smoke,a);
}
`
export const seaVert = `
varying vec3 wp;
varying vec4 clip;
uniform float time;
void main(){
 wp=position;
 clip=projectionMatrix*viewMatrix*vec4(wp,1.);
 gl_Position=clip;
}
`
export const seaFrag =
  shared +
  shadows +
  `
varying vec4 clip;
uniform sampler2D mirror;
uniform vec3 boat;
uniform vec4 circles[5];
float wave(vec2 p){
 float t=time*.08;
 vec2 a=vec2(p.x*.031,p.y*.078);
 vec2 b=vec2(.034*p.x-.067*p.y,.046*p.y+.036*p.x);
 return noise(a*.37+vec2(.028,.019)*t)+.53*noise(b+vec2(-.036,.067)*t)+.205*noise(a*1.83-vec2(.16,.051)*t);
}
void main(){
 vec3 v=normalize(cameraPosition-wp);float d=length(wp-cameraPosition);
 vec2 p=wp.xz;
 float falloff=1./(1.+.021*d);
 float w=wave(p);
 float l=.046+.00075*d;
 vec2 diff=(vec2(wave(p+vec2(l,0)),wave(p+vec2(0,l)))-w)/l;
 vec2 rings=vec2(0);float foam=0.;
 for(int i=0;i<5;i++){
   vec4 pt=circles[i];
   vec2 u=p-pt.xy;
   float dist=length(u);
   float q=dist-pt.z*1.45;
   float env=exp(-abs(q)*2.-pt.z*.54)*pt.w;
   rings+=u/max(dist,.001)*sin(q*13.)*env*.53;
   foam+=max(.0,sin(q*13.))*env;
 }
 vec2 delta=p-boat.xz;
 float trail=(abs(delta.x)-.33*delta.y);
 float wake=exp(-abs(trail)*1.65-.12*abs(delta.y))*smoothstep(-.45,1.,delta.y)*exp(-.5*abs(boat.y));
 foam+=wake*(.36+texture2D(field,p*.32+time*.035).b);
 rings+=vec2(sign(delta.x),-.43)*wake;
 float amount=mix(1.,.46,hall);
 vec3 norm=normalize(vec3(-(diff.x*.32+rings.x)*amount,1.,-(diff.y*.26+rings.y)*amount));
 vec3 ref=reflect(-v,norm);
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec2 at=vec2(uv.x,1.-uv.y)+norm.xz*vec2(.078,-.158)*(.3+.98*falloff);
 vec3 refl=texture2D(mirror,clamp(at,.002,.998)).rgb;
 float f=.095+.86*pow(1.-max(0.,dot(norm,v)),3.7);
 float sun=shadowAt(wp,vec3(0,1,0));
 vec3 bottom=mix(vec3(.001,.04,.118),vec3(.014,.27,.313),.5+.46*sin(p.x*.045+w+p.y*.12));
 bottom*=mix(skyLight*.71,skyLight+sunlight*.67,sun);
 bottom+=sun*sunlight*.021*(1.-smoothstep(.0,.33,abs(w-1.)));
 vec3 c=mix(bottom,refl,.04+f*.79);
 float spec=max(0.,dot(ref,sunDir));
 c+=sunlight*sun*(4.2*pow(spec,246.)+.57*pow(spec,31.));
 c+=foam*(skyLight+sunlight*.93);
 c=mix(c,vec3(.003,.018,.03)+refl*vec3(.61,.81,.9),hall);
 gl_FragColor=vec4(mix(c,fog(c,wp),.71),1.);
}`
