// Shader code shared by every scene.
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
#define sat(x) clamp(x, 0., 1.)
uniform float uT; uniform vec2 uRes; uniform vec3 uCam;
uniform vec3 uSunDir, uSunCol, uSkyCol, uHorCol, uGndCol, uLampCol;
uniform sampler3D tNoise; uniform sampler2D tBlue, tStucco, tWater;
uniform vec4 uAna;      // analytic fog: density, top, falloff height, on/off
uniform vec4 uAnaCol;   // rgb, sun glow amount
float hash11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 hash32(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
vec3 hash31(float p){ vec3 q = fract(vec3(p)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; mat2 m = mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s += a*vnoise(p); p = m*p; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }
float hg(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
// cheap height fog for reflections, sprites and glass; the raymarched pass handles the main view
float anaT(vec3 a, vec3 b){ float L = length(b-a), s = 0.; for(int i=0;i<5;i++){ float y = mix(a.y, b.y, (float(i)+.5)/5.); s += exp(-max(y-uAna.y, 0.)/uAna.z); } return exp(-uAna.x*L*s/5.); }
// a flat world rolled up into a ball: distance from the centre of the plane becomes distance along the ground. uPl = centre and radius of the ball, radius 0 = flat
uniform vec4 uPl; uniform vec3 uTerm;
vec3 bendP(vec3 p){ if(uPl.w <= 0.) return p; vec2 d = p.xz-uPl.xz; float r = length(d)+1e-5, a = r/uPl.w, R = uPl.w+p.y; d *= sin(a)*R/r; return uPl.xyz+vec3(d.x, cos(a)*R, d.y); }
vec3 bendN(vec3 p, vec3 n){ if(uPl.w <= 0.) return n; vec2 d = p.xz-uPl.xz; float r = length(d)+1e-5, a = r/uPl.w; d /= r; return vec3(d.x*cos(a), -sin(a), d.y*cos(a))*dot(n.xz, d)+vec3(-d.y, 0., d.x)*dot(n.xz, vec2(-d.y, d.x))+vec3(d.x*sin(a), cos(a), d.y*sin(a))*n.y; }
vec3 flatP(vec3 p){ if(uPl.w <= 0. || uPl.w > 2e4) return p; vec3 o = p-uPl.xyz; float l = length(o.xz)+1e-5, r = atan(l, o.y)*uPl.w/l; return vec3(uPl.x+o.x*r, length(o)-uPl.w, uPl.z+o.z*r); }      // undoes bendP
float altitude(vec3 p){ return uPl.w > 0. ? length(p-uPl.xyz)-uPl.w : p.y; }
// does the sun (direction uTerm) reach p, or is the ball in the way? warm light in a narrow band at the edge of the shadow
vec3 sunVis(vec3 p){ if(uPl.w <= 0.) return vec3(1.); vec3 o = p-uPl.xyz; float b = dot(o, uTerm), l = dot(o, o), m = b > 0. ? sqrt(l)/uPl.w-1.+b/uPl.w : sqrt(max(l-b*b, 0.))/uPl.w-1.; return mix(vec3(1., .60, .46), vec3(1.), smoothstep(-.03, .10, m))*smoothstep(-.05, .09, m); }
vec3 anaFog(vec3 col, vec3 p){ if(uAna.w < .5) return col; float T = anaT(uCam, p); vec3 d = normalize(p-uCam); vec3 f = uAnaCol.rgb+uSunCol*uAnaCol.w*pow(sat(dot(d, uSunDir)*.5+.5), 6.); return mix(f, col, T); }
`;

// Stucco detail: triplanar normal, cavity and staining from one RGBA texture. p and n are given at rest, so the grain stays on parts that move; at is where they are now.
export const STUCCO = /* glsl */`
void stucco(vec3 p, vec3 n, vec3 at, out vec3 nn, out float cav, out float stain){
  vec3 w = pow(abs(n), vec3(6.)); w /= w.x+w.y+w.z;
  vec4 x = texture(tStucco, p.zy*.31), y = texture(tStucco, p.xz*.31), z = texture(tStucco, p.xy*.31);
  vec4 x2 = texture(tStucco, p.zy*.047+.3), y2 = texture(tStucco, p.xz*.047+.3), z2 = texture(tStucco, p.xy*.047+.3);
  vec2 a = x.rg-.5+(x2.rg-.5)*.6, b = y.rg-.5+(y2.rg-.5)*.6, c = z.rg-.5+(z2.rg-.5)*.6;
  vec3 g = vec3(0., a.y, a.x)*w.x+vec3(b.x, 0., b.y)*w.y+vec3(c.x, c.y, 0.)*w.z;
  float far = 1./(1.+dot(at-uCam, at-uCam)*.0009);
  nn = normalize(n+g*.34*far); cav = mix(.5, x.b*w.x+y.b*w.y+z.b*w.z, far); stain = x2.a*w.x+y2.a*w.y+z2.a*w.z;
}
void stucco(vec3 p, vec3 n, out vec3 nn, out float cav, out float stain){ stucco(p, n, p, nn, cav, stain); }
`;

export const FSQ = /* glsl */`out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }`;
