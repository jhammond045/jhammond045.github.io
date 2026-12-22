import * as T from '../lib/three.module.min.js'
import { Draw, V, cos, sin, PI, tau, abs, pow, gold, bulb, polar, rng, max, smooth, path, exp } from './draw.js'
import { Stage, U, look, shader, previous } from './engine.js'
import { Lights, sun, ice, mint, motes } from './wind.js'
import score from './cues.js'
const colorways = [
  [0.31, 0.71, 1],
  [0.27, 0.95, 0.894],
  [0.58, 0.43, 1],
  [0.99, 0.49, 0.181],
  [1, 0.273, 0.48],
]
const prismVert = `
attribute vec4 paint;
attribute vec2 props;
varying vec3 P,N;
varying vec2 uvw;
varying vec4 hue;
uniform float time;
uniform vec4 notes[6];
void main(){
 vec3 swing=position;
 if(paint.a>.5&&paint.a<1.5){
   float force=0.;
   for(int i=0;i<6;i++){
     vec3 off=position-notes[i].xyz;
     force+=notes[i].w/(1.+dot(off,off)*.12);
   }
   swing.x+=sin(position.z*.861+time*3.)*min(1.,force)*.236*(1.-smoothstep(6.,17.,position.y));
 }
 P=(modelMatrix*vec4(swing,1.)).xyz;
 N=normalize(mat3(modelMatrix)*normal);
 uvw=props;
 hue=paint;
 gl_Position=projectionMatrix*(modelViewMatrix*vec4(swing,1.));
}`
const prismFrag = `
uniform sampler2D field;
uniform float time,beat,shimmer,choir,turn;
uniform vec3 jewel;
uniform vec4 notes[6];
varying vec3 P,N;
varying vec2 uvw;
varying vec4 hue;
float line(float x,float w){return exp(-abs(x)*w);}
vec3 spec(float wave){return .55+.45*cos(vec3(1.,2.,3.)*2.094+wave);}
float windows(float x){
 float p=abs(fract(x)-.5);
 return smoothstep(.47,.5,p)+.18*smoothstep(.39,.45,p);
}
vec3 scene(vec3 d,vec3 p){
 vec2 uv=vec2(atan(d.x,d.z)*.15915,d.y*.31)+p.zx*.0013;
 float moving=time*.012;
 vec2 n=texture2D(field,uv*1.38+moving*.27).rg;
 float h=uv.y+.025*sin(uv.x*47.+moving)+.054*(n.g-.5);
 float lower=line(h+.12,9.);
 float stripe=windows(uv.x*22.+.18*n.r);
 float rainbow=windows(uv.x*8.3+n.g*.17+moving);
 vec3 c=vec3(.013,.044,.124)*(.63+.63*n.r);
 c+=vec3(.14,.42,.61)*lower*(.31+.69*n.r);
 c+=vec3(.344,.77,1.)*(line(h-.12,144.)+line(h+.163,94.)*.88+line(h-.226,26.)*.29);
 c+=vec3(.45,.74,1.)*stripe*(.042+.91*line(h-.06,9.));
 c+=spec(uv.x*46.+time*.27)*rainbow*(.15+.45*n.r);
 c+=vec3(.94,.523,.239)*line(h+.019,205.);
 c+=vec3(.61,.777,1.)*pow(max(dot(d,normalize(vec3(-.55,.43,.32))),0.),157.)*2.8;
 return c;
}
void main(){
 vec3 v=normalize(cameraPosition-P),n=normalize(N);
 if(dot(n,v)<0.)n=-n;
 float fres=pow(1.-abs(dot(n,v)),3.7);
 vec3 ref=reflect(-v,n),trans=refract(-v,n,.672);
 vec2 sides=min(uvw,1.-uvw);
 float edge=1.-smoothstep(.0,.022,min(sides.x,sides.y));
 float band=sin(P.y*1.15+time*.63+P.x*.38)+.73*sin(P.x*.49-P.z*.77+time*.22);
 vec3 spectral=spec(4.3*ref.y+6.*trans.z+band+time*.11);
 float depth=length(P-cameraPosition);
 vec3 reflected=scene(ref,P),through=scene(normalize(trans+n.yzx*.52),P);
 vec3 c=mix(through*hue.rgb,reflected,.18+.77*fres);
 float glow=0.;
 for(int i=0;i<6;i++){
  vec3 delta=notes[i].xyz-P;
  float f=notes[i].w/(1.+dot(delta,delta)*.061);
  glow+=f;
  c+=f*pow(abs(dot(ref,normalize(delta))),22.)*vec3(.71,.914,1.)*3.5;
 }
 float vault=smoothstep(472.,515.,time);
 float dist=length(P-jewel);
 float caustic=pow(.5+.5*sin(8.5*uvw.x+5.*uvw.y+P.y*.74+band),9.);
 vec3 ice=vec3(.235,.74,1.);
 c=c*(.149+fres*.644+caustic*.23);
 c+=(ice*.46+spectral*.31)*edge*(.11+.14*caustic+.42*fres);
 c+=mix(ice,spectral,vault*.63)*(.019*caustic+.063*fres+glow*(.29+.7*edge+.41*caustic));
 c+=hue.rgb*pow(1.-abs(dot(n,v)),8.)*.11;
 c+=spectral*(.04+.1*shimmer)*vault*caustic;
 if(hue.a>1.5){
  c+=ice*(.045+choir*.082+.37*edge);
  c+=spectral*(1.55*caustic+.067)*(.49+shimmer);
  c+=.47*reflected;
  // Multiple thin internal facets catch light at different angles.
  float cut=abs(2.*fract(uvw.x+uvw.y*.71)-1.);
  vec3 prism=spec(14.*cut+P.y*.63+time*.28);
  c+=prism*pow(.5+.5*sin(cut*15.1+band),12.)*.34;
  c*=.59+.49*smoothstep(.04,.17,cut);
  c+=fres*.66;
 }else if(hue.a>.5)c+=hue.rgb*.083;
 float mist=1.-exp(-.000376*depth*depth);
 c=mix(c,vec3(.003,.016,.05)+vec3(.018,.068,.116)*exp(-.089*P.y),mist);
 c+=ice*exp(-.33*dist)*.18;
 gl_FragColor=vec4(c,1.);
}`
const sphereVert = prismVert
const sphereFrag = `
uniform float time,shimmer,choir,beat;
uniform sampler2D field;
varying vec3 P,N;
varying vec2 uvw;
varying vec4 hue;
void main(){
 vec3 v=normalize(cameraPosition-P),n=normalize(N);
 float d=clamp(abs(dot(n,v)),0.,1.);
 float fres=pow(1.-d,2.8);
 vec3 r=reflect(-v,n);
 vec2 q=r.xy*.143+.04*r.z;
 vec3 a=texture2D(field,q+.015*time).rgb;
 float t=texture2D(field,q*1.83+a.xy*.15).r;
 float w=pow(abs(sin(t*7.+r.y*3.+time*.41)),4.);
 float b=pow(max(.0,dot(r,normalize(vec3(-.31,.416,.73)))),83.);
 float rim=pow(1.-abs(sin(d*8.7)),6.);
 vec3 color=hue.rgb*(.075+.93*fres+.12*rim+.28*w+.58*pow(d,6.));
 color+=vec3(.83,.882,1.)*(b*1.84+smoothstep(.3,.56,r.y)*.136+pow(fres,3.)*1.1);
 color+=hue.rgb*pow(max(.0,dot(r,vec3(.0,-.8,.6))),7.)*.94;
 color+=hue.rgb*shimmer*.2;
 gl_FragColor=vec4(color,1.);
}`
const beams = shader(
  `
attribute vec4 paint;
attribute vec2 props;
varying vec4 tint;
varying vec2 vUv;
varying vec3 p;
void main(){
 tint=paint;vUv=props;p=position;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`,
  `
varying vec4 tint;
varying vec2 vUv;
varying vec3 p;
uniform sampler2D field;
uniform float time,choir;
void main(){
 float d=length(cameraPosition-p);
 float k=sin(3.14159*vUv.x)*sin(3.14159*vUv.y);
 float f=texture2D(field,vec2(.37*vUv.x+time*.002,.028*vUv.y+tint.a)).r;
 gl_FragColor=vec4(tint.rgb*k*k*f*(.23+choir*.086)*smoothstep(0.,4.,d)*exp(-d*.018),1.);
}`,
  { transparent: true, depthWrite: false, blending: T.AdditiveBlending, forceSinglePass: true },
)
// Light refracted out of the five bodies forms a rotating caustic high on the vault.
const ribbon = shader(
  `
varying vec2 st;
uniform float time;
void main(){
 st=uv;
 float a=uv.x*6.2831853+time*.084;
 float s=sin(5.*a-time*.44)*.5+.5;
 float r=13.35+1.32*sin(a*3.+time*.19)+.46*sin(a*11.+uv.y);
 float y=4.2+s*6.1+uv.y*18.+1.64*sin(3.*a+time*.48);
 vec3 p=vec3(cos(a)*r,y,sin(a)*r);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`,
  `
varying vec2 st;
uniform float time,beat,shimmer,choir;
uniform sampler2D field;
void main(){
 float ang=st.x*6.2831853;
 float fold=st.y+.083*sin(ang*5.+time*.73)+.042*sin(ang*11.+time);
 float n=texture2D(field,vec2(st.x*10.-time*.053,fold*.094)).r;
 float m=texture2D(field,vec2(st.x*2.+time*.015,fold*.09)).r;
 vec3 hue=.54+.46*cos(vec3(0.,2.094,4.189)+ang*3.+fold*3.-time*.42);
 float line=exp(-abs(fold-.217)*14.)+.39*exp(-abs(fold-.32)*9.);
 float k=sin(3.14159*st.y)*pow(n*.86+m*.68,3.)*(.15+line);
 float gain=smoothstep(472.,509.,time)*(.32+.16*beat+.19*shimmer);
 gl_FragColor=vec4(k*gain*(hue*hue+vec3(.09,.15,.25)),1.);
}`,
  { transparent: true, depthWrite: false, blending: T.AdditiveBlending, forceSinglePass: true },
)
function face(d, a, b, c, e, col) {
  const i = d.arr.length / 12
  const n = V().subVectors(b, a).cross(V().subVectors(e, a)).normalize()
  d.point(a, n, [...col, 0, 0])
  d.point(b, n, [...col, 1, 0])
  d.point(c, n, [...col, 1, 1])
  d.point(e, n, [...col, 0, 1])
  d.ind.push(i, i + 1, i + 2, i, i + 2, i + 3)
}
function shard(d, x, y, z, h, r, col, dx = 0, dz = 0, sides = 6, type = 0) {
  const profile =
    type === 1
      ? [
          [0, 0.68],
          [0.015, 1],
          [0.97, 1],
          [1, 0.41],
        ]
      : type === 2
        ? [
            [0, 0.03],
            [0.27, 0.97],
            [0.74, 1],
            [1, 0.012],
          ]
        : [
            [0, 0.75],
            [0.14, 1],
            [0.76, 0.8],
            [1, 0.013],
          ]
  for (let k = 0; k < sides; k++) {
    const angle = (i) => (tau * i) / sides + x * 0.416 + z * 0.41
    function at(i, j) {
      const [v, w] = profile[j]
      const a = angle(i) + v * 0.051
      return V(x + r * w * cos(a) + v * dx, y + h * v, z + r * w * sin(a) + v * dz)
    }
    for (let j = 0; j < profile.length - 1; j++)
      face(d, at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1), col)
  }
}
export function glass() {
  const s = new Stage(V(0, 10, 30), 118, V(1, 1, 1), 128)
  const notes = Array.from({ length: 6 }, () => new T.Vector4())
  U.notes = { value: notes }
  const prism = shader(prismVert, prismFrag),
    gem = shader(sphereVert, sphereFrag)
  const r = rng(4603),
    d = new Draw(),
    wires = new Draw(),
    haze = new Draw()
  const L = new Lights(s, 3700)
  const points = [],
    columns = []
  const color = (i, m = 0) => [...colorways[i], m]
  function cluster(x, z, height, down, k) {
    const y = down ? 29 : -1,
      sign = down ? -1 : 1,
      c = color(k)
    for (let j = 0; j < 6; j++) {
      let f = j === 0 ? 1 : r(0.24, 0.88),
        p = polar(x, y, z, j === 0 ? 0 : r(0.33, 2.34), j * 2.417)
      let dx = r(-1, 1) * 2,
        dz = r(-2.1, 2.1)
      shard(d, p.x, y, p.z, sign * height * f, f * r(0.48, 1.48), c, dx, dz, 6, 0)
      let tip = V(p.x + dx, y + sign * height * f, p.z + dz)
      points.push([tip, k, r(0, tau)])
      if (j === 0) columns.push(tip)
    }
  }
  for (let side of [-1, 1]) {
    for (let j = 0; j < 24; j++) {
      let z = 96 - j * 3.44,
        x = side * r(9.7, 15.7),
        k = j % 3
      cluster(x, z, r(4.71, 16), false, k)
      cluster(x, z, r(12, 24), true, k)
      const chimeLength = r(8.3, 19.5)
      // Suspended fluted chimes, long bevelled panes and their fine wires
      for (let i = 0; i < 8; i++) {
        let X = side * (6.31 + 0.36 * i),
          Z = z + i * 0.27,
          F = 14.57 + 0.031 * chimeLength + 0.91 * i - 0.12 * i * i + 0.92 * sin(i + z) + sin(z) * 2.75
        let y = F - r(1.6, 9.86)
        shard(d, X, y, Z, F - y, i === 0 ? 0.28 : r(0.049, 0.16), color(k, 1), 0, 0, 8, 1)
        wires.line(V(X, F, Z), V(X, 28, Z), 0.012, gold, 3)
        if (i % 3 === 0) points.push([V(X, y, Z), k, r(0, tau)])
      }
      if (j % 3 === 0) {
        let X = side * 7.43
        face(d, V(X, 20, z), V(X + 0.26, 20, z - 2.02), V(X + 0.26, 3, z - 2.02), V(X, 3, z), color(1, 1))
        face(haze, V(-side * 8, 0, z), V(side * 6, 0, z), V(side * 13, 30, z), V(side * 8, 30, z), [
          0.25,
          0.62,
          1,
          r(0, 10),
        ])
      }
    }
  }
  for (let i = 0; i < 46; i++) {
    let a = (tau * i) / 46,
      p = polar(0, 0, 0, r(23, 29), a)
    if (abs(p.x) < 12 && p.z > 0) continue
    cluster(p.x, p.z, r(6, 23), false, i % 3)
    cluster(p.x, p.z, r(10, 24), true, i % 3)
    let q = polar(0, 0, 0, 19.4, a)
    for (let j = -1; j <= 1; j++) {
      let X = q.x + j * 0.38,
        Z = q.z + j * 0.42,
        b = 5.3 + 2 * sin(6 * a + j)
      shard(d, X, b, Z, 24 - b, 0.227, color(i % 3, 1), 0, 0, 8, 1)
    }
    if (i % 3 === 0)
      face(
        haze,
        V(q.x - 9, 0, q.z + 2),
        V(q.x + 9, 0, q.z + 2),
        V(q.x * 0.37 + 2, 30, q.z * 0.56),
        V(q.x * 0.37 - 2, 30, q.z * 0.56),
        [0.421, 0.64, 1, r(0, 10)],
      )
  }
  // Crystal organ crown around the dais
  for (let i = 0; i < 84; i++) {
    let a = (tau * i) / 84,
      R = 8.2 + 0.86 * sin(i * 0.83)
    let p = polar(0, 0, 0, R, a),
      h = 1.61 + 2.36 * pow(abs(sin(5 * a)), 2)
    shard(d, p.x, -0.6, p.z, h, 0.4, color(i % 3), 0.56 * cos(a), 0.56 * sin(a))
    let q = polar(0, 29, 0, 13.46, a),
      l = 8.84 + 3.43 * cos(a * 5)
    shard(d, q.x, 29, q.z, -l, 0.45, color(i % 3), -0.64 * cos(a), -0.64 * sin(a))
  }
  // Five strings of faceted teardrops across the vaulted ceiling
  for (let j = 0; j < 8; j++) {
    let z = 89 - j * 10.4,
      y = 13.57 + sin(j) * 1.43
    wires.tube((u) => V(24 * u - 12, y + cos(u * tau) * 2, z), 0.021, gold, 42, 4)
    for (let k = 0; k < 33; k++) {
      let x = (24 * k) / 32 - 12,
        b = y + cos((k * tau) / 32) * 2
      shard(d, x, b, z, -r(0.51, 2.27), 0.174, color(k % 3, 1), 0, 0, 5, 2)
    }
  }
  // Seed early depth rejection for the overlapping panes.
  const body = s.add(d, false, prism)
  const shell = new T.Mesh(
    body.geometry,
    shader(prismVert, 'void main(){gl_FragColor=vec4(0.);}', { colorWrite: false }),
  )
  shell.renderOrder = -50
  s.add(shell, false)
  s.add(wires, false)
  s.add(haze, false, beams)
  const crown = new Draw()
  shard(crown, 0, -4.2, 0, 8.4, 1.76, color(0, 2), 0, 0, 7, 2)
  for (let j = 0; j < 5; j++) {
    const p = polar(0, 0, 0, 2.07, (tau * j) / 5)
    shard(crown, p.x, -1.68, p.z, 3.36, 0.32, color(j, 2), 0, 0, 6, 2)
  }
  const crystal = s.add(crown, false, prism)
  const worlds = [],
    wheels = []
  for (let i = 0; i < 5; i++) {
    let e = new Draw(),
      g = new Draw()
    e.ball(0, 0, 0, 1.12, colorways[i], 1.12, 1.12, 56, 30)
    g.ring(0, 0, 0, 1.34, 0.023, bulb(0.31, i, colorways[i]), 0.51, (PI / 5) * i)
    g.ring(0, 0, 0, 1.48, 0.012, gold, 0.51, (PI / 5) * i)
    let sphere = s.add(e, false, gem)
    sphere.add(s.add(g, false))
    worlds.push(sphere)
    let b = new Draw()
    b.ring(0, 0, 0, 4.35 + i * 0.342, 0.023, gold)
    b.ring(0, 0, 0, 4.57 + i * 0.342, 0.012, bulb(0.26, i, colorways[i]))
    for (let j = 0; j < 18; j++) {
      let p = polar(0, 0, 0, 4.35 + i * 0.342, (tau * j) / 18)
      b.ball(p.x, 0, p.z, 0.083, bulb(0.36, j % 3, colorways[i]), 0.086, 0.086, 6, 4, true)
    }
    wheels.push(s.add(b, false))
  }
  const aurora = s.add(new T.Mesh(new T.PlaneGeometry(2, 2, 220, 12), ribbon), false)
  aurora.frustumCulled = false
  aurora.renderOrder = 4
  const dust = motes(s, 0, 0.6, 26, 18, 21, 61, 942, 0.344, ice)
  const entrances = [435.32, 439.535, 447.255, 452.115, 456.775]
  const center = (t) => V(0, 8.11 + 1.31 * sin(0.258 * t) + 3.1 * smooth(474, 509, t), 0)
  function orbit(i, t) {
    let a = (tau * i) / 5 + t * 0.129 + smooth(473, 499, t) * 3.77 + smooth(495, 538, t) * 4.71
    let f = smooth(475, 513, t),
      b = smooth(519, 537, t),
      r = 6.27 + 0.49 * cos(2 * t + i) + 1.65 * f - 5.58 * b
    let y = 4.22 * sin(a) * (1 - f) + f * 2.19 * sin(2 * a + 0.32 * t)
    return center(t).add(V(cos(a) * r, y, sin(a) * r * (0.347 + 0.64 * f)))
  }
  s.update = (t) => {
    aurora.visible = t > 472
    U.hall.value = 1
    U.foggy.value = 0.21
    U.air.value = 0.019
    const build = smooth(471, 500, t)
    U.echo.value = 0
    U.phrase.value = -10
    const flute = previous(score.melody, t),
      chime = previous(score.glass, t)
    const P = center(t)
    U.jewel.value.copy(P)
    const [x, y, z, ax, ay, az, fov, roll] = path(
      [
        [412, 0, 3.2, 89, 0, 6, 59, 50, 0],
        [423, -1.9, 3.91, 71, -0.92, 8.4, 49, 54, 0.018],
        [435, 2.2, 5.48, 50, -1.6, 7.61, 27, 50, -0.017],
        [447, -1.6, 2.46, 33, 0, 7, 0, 43, 0.021],
        [461, 1.1, 6.23, 19, 0, 8.6, 0, 51, 0],
        [472, 9.1, 8.12, 14, 0, 8.8, 0, 54, 0.052],
        [480, 16.6, 11.76, 1, 0, 8.71, 0, 59, 0],
        [490, 7.5, 8.24, -15, 0, 9.11, 0, 59, -0.061],
        [499, -14.3, 5.71, -11.41, 0, 10.31, 0, 58, 0],
        [510, -11.9, 14.46, 11.84, 0, 11, 0, 62, 0.031],
        [520, 6.4, 23.32, 10.3, 0, 11.2, 0, 64, 0.12],
        [529, 16.2, 14, 0, 0, 11.4, 0, 56, 0.05],
        [540, 10, 9.4, -12, 0, 10.8, 0, 41, 0],
      ],
      t,
    )
    look(x, y, z, ax, ay, az, fov, roll)
    let blend = smooth(423, 450, t)
    crystal.rotation.set(0.19 * sin(t * 0.24), t * 0.28, 0.073 * sin(t * 0.52))
    crystal.position.copy(P)
    crystal.scale.setScalar((0.65 + 0.35 * blend) * (1 + 0.043 * U.choir.value))
    L.at(P, 18, mint, (0.32 + U.choir.value * 0.74 + build) * blend)
    for (let j = 0; j < 6; j++) {
      let arr = j % 2 === 0 ? score.glass : score.melody,
        index = (j % 2 === 0 ? chime : flute) - Math.floor(j / 2)
      if (index < 0) {
        notes[j].set(0, 0, 0, 0)
        continue
      }
      let [when, b, f] = arr[index],
        age = t - when
      const Z = 89 - (when - 412) * 1.63
      let p =
        t < 449
          ? V((index % 2 === 0 ? 1 : -1) * 6.41, 4.4 + (f % 10), Z - 10 - (index % 7))
          : orbit(index % 5, t)
      let gain = age > 5 ? 0 : exp(-age * 0.86) * b * (j % 2 === 0 ? 1.27 : 1.76)
      notes[j].set(p.x, p.y, p.z, gain)
      L.at(p, 9.6, j % 2 ? sun : ice, gain * 3.1)
    }
    for (let [p, k, a] of points) {
      let f = 0.5 + 0.5 * sin(t * 0.88 + a)
      let range = p.distanceToSquared(P)
      L.at(
        p,
        1.16 + f * 2.77,
        colorways[k],
        f * f * f * (0.63 + U.shimmer.value) * (range > 1700 && z < 22 ? 0.15 : 0.86),
      )
    }
    for (let j = 0; j < 34; j++) {
      const index = chime - j
      if (index < 0) break
      let [time, b, f] = score.glass[index],
        age = t - time
      if (age > 6) break
      let p = columns[(index * 37 + f) % columns.length]
      let r = exp(-age * 0.58)
      L.at(p, 8, ice, b * r * 4.55)
      for (let k = 0; k < 13; k++)
        L.put(
          p.x + age * sin(0.32 * k),
          p.y - age * age * 0.66 + age * cos(k),
          p.z + age * cos(1.57 * k),
          0.54,
          ice,
          r * 1.8,
        )
    }
    for (let i = 0; i < 5; i++) {
      let orb = worlds[i],
        ring = wheels[i],
        age = t - entrances[i]
      let f = smooth(-0.11, 1.84, age),
        c = colorways[i]
      orb.position.copy(orbit(i, t))
      orb.position.y -= pow(1 - f, 2) * 5.6
      let last = score.melody[flute - ((flute - i + 50) % 5)]
      const energy = last ? exp(-max(t - last[0], 0) * 1.38) * last[1] : 0
      orb.scale.setScalar(0.01 + f * (0.84 + i * 0.049 + 0.094 * energy))
      orb.rotation.set(t * 0.27 + i, t * 0.42, t * 0.13 + i * 1.82)
      ring.position.copy(P)
      ring.rotation.set(sin(t * 0.18 + i) * 0.96, t * 0.12 + i, t * 0.19 + i * 1.03)
      ring.scale.setScalar(0.004 + f * 0.88 + 0.19 * build)
      L.at(orb.position, 10.7, c, (1.48 + energy * 2.1) * f)
      for (let k = 0; k < 67; k++) {
        let u = k / 67,
          q = orbit(i, t - u * 2.16)
        L.put(
          q.x + 0.16 * sin(k),
          q.y + 0.12 * cos(k * 1.37),
          q.z,
          0.71 + 0.27 * sin(k * 2.2),
          c,
          (1 - u) * 2.54 * f * (0.26 + 0.74 * build + energy),
        )
      }
      let a = (tau * i) / 5 + t * 0.41
      U.circles.value[i].set(6.74 * cos(a), 6.74 * sin(a), 0.4 + 1.3 * U.beat.value, 1.21)
    }
    for (let k = 0; k < 371; k++) {
      const i = k % 5,
        a = t * 0.137 + k * 2.871
      let v = (k * 0.38191 + t * 0.086) % 1,
        r = 7.78 + 2.25 * sin(v * PI) + sin(k) * 2.7
      L.at(
        polar(0, 22 * v, 0, r, a + sin(t * 0.18 + v * 3.33)),
        0.63 + sin(k) * 0.34,
        colorways[i],
        build * (0.24 + 1.6 * sin(v * PI) ** 2),
      )
    }
    dust(t, L, 1.27)
    L.flush()
  }
  return s
}
