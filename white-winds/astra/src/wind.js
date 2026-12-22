import * as T from '../lib/three.module.min.js'
import { Draw, V, cos, sin, PI, gold, cream, snow, rng, max, smooth, clamp, exp } from './draw.js'
import { shader, U, previous } from './engine.js'
import { vert, frag } from './materials.js'
import score from './cues.js'
export const warm = [1, 0.407, 0.06],
  sun = [1, 0.707, 0.27],
  ice = [0.21, 0.57, 1],
  rose = [1, 0.11, 0.22],
  mint = [0.086, 1, 0.87]
const flareMat = shader(
  `
attribute vec4 hue;
attribute float intensity;
varying vec4 light;
varying vec2 p;
void main(){
 vec4 mv=viewMatrix*vec4(position,1.);
 float r=hue.w;
 mv.xy+=(uv-.5)*r;
 p=uv*2.-1.;
 light=vec4(hue.rgb,intensity*smoothstep(.28,1.7,-mv.z));
 gl_Position=projectionMatrix*mv;
}`,
  `
varying vec4 light;
varying vec2 p;
void main(){
 float d=length(p);
 float k=1.-smoothstep(.54,1.,d);
 vec2 q=abs(p);
 float ray=(exp(-q.x*126.-q.y*5.)+exp(-q.y*247.-q.x*3.))*.37;
 float f=(exp(-d*5.)*.19+exp(-d*22.)*.98+exp(-d*d*1304.)*4.+ray)*k;
 gl_FragColor=vec4((light.rgb+exp(-d*d*965.)*.52)*light.a*f,1.);
}`,
  { blending: T.AdditiveBlending, depthWrite: false, transparent: true, side: T.FrontSide },
)
export class Lights {
  constructor(stage, n = 1100) {
    this.p = new Float32Array(n * 4 * 3)
    this.c = new Float32Array(n * 4 * 4)
    this.a = new Float32Array(n * 4)
    const uv = [],
      idx = []
    for (let j = 0; j < n; j++) {
      let k = j * 4
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
      uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('hue', new T.BufferAttribute(this.c, 4).setUsage(T.DynamicDrawUsage))
    g.setAttribute('intensity', new T.BufferAttribute(this.a, 1).setUsage(T.DynamicDrawUsage))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    const mesh = new T.Mesh(g, flareMat)
    mesh.frustumCulled = false
    mesh.renderOrder = 7
    stage.add(mesh, false)
    this.g = g
    this.n = 0
    this.max = n
  }
  put(x, y, z, r, c = sun, intensity = 1) {
    if (this.n >= this.max || intensity < 0.003 || r <= 0) return
    let j = this.n * 4
    this.n++
    for (let i = j; i < j + 4; i++) {
      this.p[i * 3] = x
      this.p[i * 3 + 1] = y
      this.p[i * 3 + 2] = z
      this.c[i * 4] = c[0]
      this.c[i * 4 + 1] = c[1]
      this.c[i * 4 + 2] = c[2]
      this.c[i * 4 + 3] = r
      this.a[i] = intensity
    }
  }
  at(v, ...props) {
    this.put(v.x, v.y, v.z, ...props)
  }
  flush() {
    this.g.setDrawRange(0, this.n * 6)
    for (const k of ['position', 'hue', 'intensity']) this.g.attributes[k].needsUpdate = true
    this.n = 0
  }
}
export function motes(stage, x, y, z, w, h, l, n, size, tone = sun) {
  const r = rng(726),
    list = []
  for (let i = 0; i < n; i++) list.push([r(-w, w), r(0, h), r(-l, l), r(0, 53), r(0.4, 1.5)])
  return (t, light, amount = 1) => {
    for (const [a, b, c, p, k] of list) {
      let f = 0.5 + 0.5 * sin(p + t * k)
      light.put(
        x + a + sin(0.38 * t + p) * 2,
        y + b + sin(0.6 * t + p * 0.35) * 0.61,
        z + c + 0.7 * cos(0.58 * t + p),
        size * k * (0.53 + f * 0.75),
        tone,
        amount * f * f,
      )
    }
  }
}
const feathers = shader(
  vert.replace(
    'vec3 p=position;',
    `
 vec3 p=position;
 float spread=abs(p.x);
 float phase=(time*3.92+modelMatrix[3].z*.46+modelMatrix[3].y*.23);
 float sweep=.65*sin(phase-spread*.73)+.175;
 p.y+=sin(sweep)*spread;
 p.x*=cos(sweep);
`,
  ),
  frag,
)
function swift() {
  const d = new Draw()
  const pearl = [1, 0.89, 0.58, 2, 0.35, -1]
  d.ball(0, 0, 0, 0.086, pearl, 0.115, 0.514, 10, 5)
  for (let sign of [-1, 1]) {
    d.grid(
      10,
      3,
      (u, v) =>
        V(
          sign * u * 1.2,
          0.12 * sin(u * PI) - 0.09 * v * v,
          -0.31 - 0.37 * sin(PI * u) + 0.65 * u + 0.46 * (1 - 0.91 * u * u) * v,
        ),
      (u, v) => (u > 0.83 ? gold : v > 0.96 ? cream : snow),
    )
    for (let j = 0; j < 5; j++) {
      let k = 0.59 + j * 0.078
      d.tri(
        V(sign * k * 1.2, 0.027, k * 0.52 - 0.31),
        V(sign * (k + 0.095) * 1.2, 0.024, k * 0.51 - 0.26),
        V(sign * (k + 0.18) * 1.2, -0.07, k * 0.55 - 0.008),
        snow,
      )
    }
    d.tri(V(sign * 0.02, 0, 0.11), V(sign * 0.104, 0, 0.134), V(sign * 0.295, 0.064, 0.95), pearl)
  }
  d.line(V(0, 0.04, -0.35), V(0, 0, -0.64), 0.034, gold)
  return d.mesh(feathers)
}
export function flock(stage) {
  const first = swift(),
    birds = []
  for (let i = 0; i < 32; i++) {
    let obj = first.clone()
    birds.push(obj)
    stage.add(obj, false)
  }
  const launches = score.harp.map(([t, amp, f], i) => [t, amp, f, i])
  return (t, L, bp) => {
    for (let b of birds) b.visible = false
    if (t >= 65 - 0.08 && t < 149) {
      let i = previous(launches, t)
      for (let j = 0; j < 32 && j <= i; j++) {
        let [start, amp, hz, id] = launches[i - j],
          dt = t - start
        if (dt > 19) break
        const center = bp(start),
          sign = cos(start * 1.12) > 0 ? 1 : -1
        let h = clamp(Math.log2(hz / 154) / 3),
          ag = 0.22 + 0.085 * sin(id * 2.4)
        const pt = (s) => {
          const phi = ag * s
          return V(
            center.x + sign * (5.3 + 1.42 * s + 1.73 * sin(s * 0.73 + start)),
            0.32 + (0.62 + h * 1.11) * s + 1.27 * (1 - exp(-s * 2.27)) + sin(s * 1.38 + start) * 0.38,
            center.z + 1.87 * cos(start * 0.42) + 3.7 - 1.69 * s - 0.32 * sin(phi) * s,
          )
        }
        const v = pt(dt),
          obj = birds[j]
        obj.visible = true
        obj.position.copy(v)
        obj.lookAt(pt(dt - 0.031))
        obj.rotateZ(0.27 * sin(dt + start))
        obj.scale.setScalar((0.49 + 0.19 * amp) * smooth(0, 0.38, dt) * (1 - smooth(13, 18.99, dt)))
        L.at(v, 3.56, sign === 1 ? sun : warm, exp(-dt * 0.63) * 5.7)
        for (let k = 0; k < 14; k++) {
          let age = k * 0.073,
            point = pt(max(0, dt - age))
          L.put(
            point.x,
            point.y - 0.16 * age,
            point.z,
            0.62 + sin(id + k) * 0.21,
            sun,
            (1 - age) * 2.23 * exp(-dt * 0.19),
          )
        }
      }
    } else if (t > 261) {
      const u = smooth(263, 302, t),
        p = U.boat.value
      birds.forEach((obj, i) => {
        let a = i * 4.63 + t * (0.126 + 0.027 * cos(i)),
          r = 8.9 + 2 * sin(i * 5) + i * 0.392
        obj.visible = true
        obj.position.set(
          p.x + cos(a) * r,
          p.y + 4.1 + sin(a * 1.72 + i) * 3.6 + i * 0.369,
          p.z + sin(a) * r - 3,
        )
        obj.rotation.set(0.04, -a + PI, 0.14 * sin(a))
        obj.scale.setScalar((0.54 + sin(i) * 0.13) * smooth(262, 268 + i * 0.57, t))
        L.at(obj.position, 2.45, sun, (0.29 + 0.83 * u) * (0.74 + 0.26 * sin(t * 2 + i)))
      })
    }
  }
}
