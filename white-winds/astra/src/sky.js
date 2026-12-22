// The solar tangent plane stays fixed as the lens tips towards the lagoon.
export const skyVert = `
varying vec3 ray;
void main(){
 ray=position;
 gl_Position=(projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.)).xyww;
}`
export const skyFrag = `
uniform sampler2D earth,moon,field;
uniform float time,night,dusk,blackout,hall;
uniform vec3 horizon,zenith;
varying vec3 ray;
#define PI 3.14159265
float n(vec2 p){return texture2D(field,p).r;}
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 stars(vec2 p,float scale){
 vec2 v=p*scale,b=floor(v),q=fract(v)-.5;
 float h=hash(b),j=hash(b+1.47);
 q+=.67*(vec2(h,j)-.5);
 float z=dot(q,q);float c=smoothstep(.89,1.,hash(b+8.));
 return mix(vec3(.43,.76,1.),vec3(1.,.82,.52),h)*(exp(-z*(210.-h*157.))*1.9+.03*exp(-z*12.))*c*(.32+.23*sin(6.*j*time+64.*h));
}
vec2 globe(vec3 s,float spin){
 return vec2(fract(atan(s.x,s.z)/6.283185+.5+spin),asin(clamp(s.y,-1.,1.))/PI+.5);
}
vec3 planet(vec2 p,vec3 c,bool land,vec3 l,float opacity){
 float r=length(p);
 vec3 rim=land?vec3(.12,.58,1.):vec3(1.,.69,.46);
 c+=rim*opacity*exp(-max(0.,r-1.)*27.)*(land?.38:.04);
 if(r<1.005){
  vec3 s=vec3(p,sqrt(max(.0,1.-r*r)));
  float f=pow(1.-s.z,3.);
  vec3 color;
  float lit=smoothstep(-.16,.74,dot(s,l));
  if(land){
   vec2 uv=globe(vec3(mat2(.91,.415,-.415,.91)*s.xy,s.z),.067+time*.0016);
   vec3 raw=texture2D(earth,uv,-.65).rgb;
   color=raw*raw*1.45;
   vec2 curl=uv*vec2(3.,1.7);
   float bands=n(curl+vec2(0.,.05*sin(uv.x*58.)));
   float clo=smoothstep(.48,.85,n(curl+bands*.068)*.74+n(curl*3.)*.3);
   color=mix(color,vec3(.93,.99,1.),clo*.91);
   color=(color+vec3(.011,.064,.154))*lit+vec3(.002,.007,.017)+color*.037;
   color+=rim*(f*1.1+.18*lit+.064)*(.156+lit);
  }else{
   float m=texture2D(moon,globe(s,.46+time*.00056),-.45).r;
   color=vec3(.98,.81,.68)*m*m*(lit*2.7+.048)+vec3(.002,.004,.01)+rim*f*(.015+lit);
  }
  c=mix(c,color,opacity*(1.-smoothstep(.997,1.002,r)));
 }
 return c;
}
void main(){
 vec3 d=normalize(ray);
 float k=max(d.y,.0);
 float high=pow(1.-exp(-2.8*k),.58);
 vec3 c=mix(horizon,zenith,high);
 if(hall>.99){gl_FragColor=vec4(vec3(.002,.007,.022)+vec3(.006,.026,.04)*exp(-abs(d.y)*6.),1.);return;}
 float space=max(night,blackout);
 vec2 a=vec2(d.x,d.y+.37*d.z)/(.37+abs(d.z));
 if(space>.02){
  vec2 v=a+vec2(.0,time*.00045);
  float milky=n(v*.089)*.83+n(v*.26)*.43;
  c+=smoothstep(.02,.166,space)*space*(vec3(.03,.062,.168)*pow(milky*.75,4.)+stars(v,97.)+stars(v,207.)*.48+stars(v,42.)*.95)*(.13+.87*smoothstep(-.03,.38,d.y));
 }
 vec3 sun=normalize(vec3(-.53,.62,-.72));

 if(time<34.){
  vec3 clearSky=c;
  vec3 cen=vec3(0.,.717356,-.696707);
  vec2 p=vec2(d.x,d.y*.696707+d.z*.717356)/max(.01,dot(d,cen))/.125;
  float r=length(p);
  if(dot(d,cen)>.1){
   float t=time-15.9;
   vec2 e=vec2(.119*t,.022*t+.028),m=vec2(-.116*t,-.021*t-.081);
   float er=1.114,mr=.686;

   float dim=max(blackout,1.-smoothstep(.18,1.34,abs(t)*.12));
   float ang=atan(p.y,p.x)/6.283185;
   float v=n(vec2(ang*2.-time*.008,r*.036+time*.0008))*.62+n(vec2(ang*10.,r*.13))*.23+n(vec2(ang*37.,r*.35-time*.006))*.15;
   float rad=abs(1.-r);
   float wind=exp(-.48*abs(time-8.4))+.63*exp(-.61*abs(time-14.))+1.18*exp(-.91*abs(time-17.4))+.46*exp(-.6*abs(time-21.));
   float dust=pow(v*1.6,3.)*exp(-rad*(2.59-wind*.65))*(1.+wind*.29);
   vec3 halo=mix(vec3(1.,.58,.22),vec3(.58,.78,1.),blackout);
   c+=halo*((.127+.45*dust)/(1.+r*r*.46)+1.5*exp(-rad*7.)+6.*exp(-rad*40.))*(1.-.78*dim);
   c+=vec3(.65,.84,1.)*dust*(.42+.54*dim);
   c+=vec3(9.,6.,3.5)*(1.-smoothstep(.995,1.005,r));
   vec3 l=normalize(vec3(-e.x*1.4,-e.y+.42,-.7));
   c=planet((p-e)/er,c,true,l,1.);
   c=planet((p-m)/mr,c,false,normalize(vec3(-m.x,-m.y-.08,-.64)),1.);
   float gap=smoothstep(-.02,.46,length(e)-er+1.);
   vec2 star=p+normalize(e)*.996;
   float ds=length(star);
   float burst=exp(-abs(length(e)-er+1.-.093)*17.)*smoothstep(-.027,.054,length(e)-er+1.);
   c+=vec3(1.,.81,.5)*burst*smoothstep(-.06,.02,length(m+normalize(e))-.69)*(.16/(ds+.005)+.69*exp(-abs(star.y)*100.-abs(star.x)*1.34));
   c+=vec3(1.,.73,.5)*gap*(.029+.16/(.36+r*r));
   c+=vec3(1.,.86,.65)*.065*exp(-.58*r)*smoothstep(19.,24.,time);
  }
  c=mix(c,clearSky,smoothstep(30.8,34.,time));
 }else{
  vec3 axis=normalize(mix(sun,vec3(-.425,.20,-1.),dusk));
  float dist=length(d-axis);
  vec3 gold=mix(vec3(1.,.81,.55),vec3(1.,.34,.09),dusk);
  c+=smoothstep(34.,52.,time)*gold*(.032/(dist*dist+.035)+6.*(1.-smoothstep(.056,.058,dist)))*(1.-night);
  vec3 md=normalize(vec3(.44,.393,-1.));
  vec2 uv=vec2(dot(d,normalize(cross(md,vec3(0,1,0)))),dot(d,normalize(cross(normalize(cross(md,vec3(0,1,0))),md))))/(.086+night*.059);
  if(dot(d,md)>.32) {
    c=planet(uv,c,false,normalize(vec3(-1.,.28,.28)),smoothstep(35.,51.,time)*.39+night*.61);
    c+=vec3(.13,.32,.57)*(.012+night)*exp(-length(uv)*1.4);
  }
 }
 if(d.y>0.){
  vec2 q=d.xz/(d.y+.08)*.048+vec2(time*.0006,0.);
  float b=n(q+vec2(.43,.24))*.66+n(q*3.+time*.0003)*.34;
  b=smoothstep(.52,.86,b)*.56;
  c=mix(c,mix(vec3(1.85,1.73,1.5),vec3(.11,.166,.31),space),b*(1.-space*.68)*(.82-.6*k));
 }
 c=mix(c,horizon,1.-smoothstep(-.21,.015,d.y));
 if(hall>0.)c=mix(c,vec3(.004,.011,.029)+vec3(.006,.026,.04)*exp(-abs(d.y)*6.),hall);
 gl_FragColor=vec4(c,1.);
}`
