import * as T from '../lib/three.module.min.js'
import {
  Draw,
  V,
  cos,
  sin,
  PI,
  tau,
  abs,
  pow,
  mix,
  tint,
  gold,
  ivory,
  copper,
  stone,
  navy,
  teal,
  snow,
  bulb,
  polar,
  rng,
  max,
  smooth,
  exp,
} from './draw.js'
import { Stage, U, look, previous, shader } from './engine.js'
import { tower, bridge, islet, column, arch, dome, cypress } from './build.js'
import { Lights, sun, warm, ice, motes } from './wind.js'
import score from './cues.js'

const tile = [1, 1, 1, 3]
function urn(d, x, y, z, r, c = gold) {
  d.lathe(
    x,
    y,
    z,
    [
      [0, r * 0.31],
      [r * 0.15, r * 0.31],
      [r * 0.22, r * 0.21],
      [r * 0.32, r * 0.34],
      [r * 0.48, r * 0.43],
      [r * 0.66, r * 0.39],
      [r * 0.82, r * 0.207],
      [r * 0.95, r * 0.244],
      [r, r * 0.32],
      [r, r * 0.18],
      [r * 0.76, r * 0.1],
    ],
    c,
    14,
  )
}
// A brass meridian with enameled markers
function wheel(r, width, index, style = 0) {
  const d = new Draw()
  d.ring(0, 0, 0, r, 0.047 * width, gold, 0, 0, 100)
  d.ring(0, 0, 0, r - 0.135 * width, 0.02 * width, bulb(0.51, index), 0, 0, 100)
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72,
      p = polar(0, 0, 0, r, a)
    const k = width * (i % 6 === 0 ? 0.44 : i % 3 === 0 ? 0.25 : 0.12)
    d.box(p.x, 0, p.z, k, 0.043 * width, 0.043 * width, i % 6 ? gold : bulb(1, index), a)
    if (i % 6 === 0)
      d.ball(p.x, 0, p.z, width * 0.1, i % 12 ? copper : gold, 0.094 * width, 0.094 * width, 6, 4, true)
  }
  return d
}
function lantern(d, x, y, z, r, tall, glow) {
  const h = tall * r
  d.lathe(
    x,
    y,
    z,
    [
      [-h * 0.17, 0],
      [0, r * 0.53],
      [r * 0.16, r * 0.97, glow],
      [r * 0.24, r * 0.97, glow],
      [h * 0.78, r],
      [h * 0.81, r * 1.27],
      [h * 0.94, 0.21 * r],
      [h * 1.16, 0],
    ],
    gold,
    8,
  )
  for (let i = 0; i < 8; i++) {
    let a = (i * tau) / 8,
      p = polar(x, y, z, r, a)
    d.line(p, V(p.x, y + h * 0.8, p.z), 0.057 * r, gold, 4)
  }
}
function crescent(d, x, y, z, r) {
  d.tube(
    (t) => V(x + r * cos((0.24 + t * 1.52) * PI), y + r * sin((0.24 + t * 1.52) * PI), z),
    (t) => 0.17 * r * pow(sin(t * PI), 0.77),
    gold,
    36,
    8,
  )
  d.ball(x + r * 0.28, y, z, 0.27 * r, bulb(1))
}
export function court() {
  const s = new Stage(V(0, 6, 0), 92, V(-0.94, 1, 0.52), 2560)
  const d = new Draw(),
    R = rng(54828),
    L = new Lights(s, 1900)
  // Concentric courses of colored stone. The central pool stays open to the water.
  d.lathe(
    0,
    0,
    0,
    [
      [-1, 6.25],
      [0.24, 6.25, gold],
      [0.41, 6.56, tile],
      [0.41, 7.38],
      [0.62, 7.38],
      [0.62, 8.42, gold],
      [0.68, 8.42, tile],
      [0.68, 15.16],
      [0.88, 15.16],
      [0.88, 15.68],
      [1.1, 15.68],
      [1.1, 16.23],
      [1.32, 16.23, tile],
      [1.32, 21.3],
      [1.48, 21.3],
      [1.48, 22.44, ivory],
      [1.74, 22.44],
      [1.74, 26.7],
      [0.02, 26.7],
    ],
    ivory,
    144,
  )
  for (let r of [6.31, 7.66, 8.8, 10.94, 13.83, 14.8, 17.4, 20.4])
    d.ring(0, r < 7 ? 0.34 : r < 8 ? 0.635 : r > 16 ? 1.345 : 0.707, 0, r, 0.045, gold)
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24,
      b = a + PI / 24,
      radius = 18.9
    const p = polar(0, 1.3, 0, radius, a),
      q = polar(0, 1.3, 0, radius * cos(PI / 24), b)
    column(d, p.x, p.y, p.z, 9.7, 0.535, snow, 2)
    arch(d, q.x, 11, q.z, radius * sin(PI / 24), 3.13, 1.09, b + PI * 0.5, ivory, true, 18)
    let u = polar(0, 1.32, 0, 17.69, a)
    urn(d, u.x, 1.32, u.z, 1.6, i % 2 ? navy : gold)
    column(d, p.x, 14, p.z, 4.42, 0.39, ivory, 1)
    let f = polar(0, 1.67, 0, 23, a)
    cypress(d, f.x, 1.67, f.z, i % 2 ? 13 : 9, 0.97, R)
    const e = polar(0, 0.41, 0, 6.75, a)
    lantern(d, e.x, 0.41, e.z, 0.195, 3, bulb(0.7, i % 3))
    for (let k = 0; k < 2; k++) {
      const u = polar(0, 0.69, 0, 12.36, a + (k * PI) / 24)
      d.ball(u.x, 0.68, u.z, 0.192, i % 2 ? gold : teal, 0.27, 0.27, 8, 5, true)
    }
  }
  for (let y of [14, 18.4])
    d.lathe(
      0,
      y,
      0,
      [
        [0, 17.71],
        [0, 20.03],
        [0.25, 20.1, gold],
        [0.35, 20.1],
        [0.56, 20.1],
        [0.56, 17.68],
        [0.32, 17.68, gold],
        [0.25, 17.68],
        [0, 17.71],
      ],
      ivory,
      72,
    )
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      p = polar(0, 0, 0, 41, a)
    d.cyl(p.x, -1, p.z, 7, 17, stone, 32)
    for (let j = 0; j < 18; j++) {
      const e = polar(p.x, 16, p.z, 6.3, (j * tau) / 18)
      column(d, e.x, 16, e.z, 6, 0.38, snow, 1)
    }
    dome(d, p.x, 22, p.z, 7, i % 2 ? teal : ivory)
  }
  s.add(d)
  const petals = []
  for (let layer = 0; layer < 3; layer++) {
    const e = new Draw(),
      n = layer ? 14 : 21
    const material = [snow, teal, snow][layer]
    for (let j = 0; j < n; j++) {
      let a = (tau * j) / n
      const fn = (u, v) => {
        let r = 0.61 + u * (4.95 - layer * 0.77),
          angle = a + (2 * v - 1) * (0.112 + 0.039 * layer) * pow(sin(PI * u), 0.7)
        let y =
          0.12 +
          u * u * (0.81 + 0.75 * layer) +
          sin(PI * u) * (0.39 + 0.26 * layer) +
          0.46 * pow(v * 2 - 1, 2) * sin(PI * u)
        return polar(0, y, 0, r, angle)
      }
      e.grid(21, 8, fn, (u, v) => tint(material, 0.37 + 0.63 * pow(u, 0.62)))
      for (let k of [0, 0.5, 1]) e.tube((u) => fn(u, k), 0.021, gold, 20, 4)
      let p = fn(1, 0.5)
      e.ball(p.x, p.y, p.z, 0.112, bulb(1, j % 3), 0.081, 0.081, 8, 4)
    }
    petals.push(s.add(e, false))
  }
  const center = new Draw()
  center.ball(0, 0, 0, 1.34, bulb(2.2, 0), 1.34, 1.34, 56, 36)
  for (let k = 0; k < 4; k++) center.ring(0, 0, 0, 1.66 + k * 0.1, 0.031, gold, 0.9, (k * PI) / 4)
  const heart = s.add(center, false)
  const circles = [0, 1, 2].map((i) => s.add(wheel(2.74 + i * 0.552, 1.1, i), false))
  const floatLights = [],
    lan = new Draw()
  lantern(lan, 0, 0, 0, 0.22, 3.88, bulb(0.94))
  const specimen = s.add(lan, false)
  for (let i = 0; i < 112; i++) {
    const child = specimen.clone()
    s.add(child, false)
    floatLights.push({ child, a: R(0, tau), r: R(5, 16.7), f: R(0, 25), scale: R(0.42, 1.3) })
  }
  const dust = motes(s, 0, 0.42, 0, 16, 23, 16, 776, 0.35)
  s.clouds(17, 102)
  s.finish()
  s.update = (t) => {
    let late = t > 300,
      v = late ? (t - 310) / 40 : (t - 154.81) / 33.1
    const amp = U.shimmer.value,
      beat = U.beat.value
    U.foggy.value = 0.36
    U.air.value = 0.007
    U.seaMist.value = 0.031
    const height = late ? 5 + 9 * smooth(0.21, 0.91, v) : 2 + 4.8 * smooth(0, 0.86, v)
    if (late) {
      let a = t * 0.213,
        r = mix(12.8, 5.81, smooth(0.3, 1, v))
      look(cos(a) * r, 3.46 + 4.06 * sin(PI * v) ** 2, sin(a) * r, 0, height + 0.51, 0, 54, 0.061 * sin(v * 6))
      U.air.value = 0.018
    } else {
      let a = 0.32 + v * 1.9,
        r = 1 + 13.06 * smooth(0.04, 0.84, v)
      look(
        r * cos(a),
        mix(46, 4.8, smooth(0, 0.86, v)) + 3 * smooth(0.78, 1, v),
        r * sin(a),
        0,
        mix(0.58, height, 0.62 + 0.38 * v),
        0,
        47 + 4 * v,
        0.055 * cos(v * PI),
      )
    }
    U.jewel.value.set(0, height, 0)
    heart.position.y = height
    heart.rotation.set(0.18 * t, 0.46 * t, 0.23 * t)
    L.put(0, height, 0, 13, warm, 2.1 + amp * 1.8)
    petals.forEach((mesh, i) => {
      let h = late ? 0.15 : mix(0.76, 0.28, v)
      mesh.position.y = h + i * 0.224 + 0.11 * sin(t + i) + 0.12 * beat
      mesh.rotation.y = (i === 1 ? -1 : 1) * t * (0.112 + i * 0.035)
      mesh.scale.y = 1 + 0.19 * sin(t * 0.92 + i) + 0.16 * U.echo.value
      let n = i === 0 ? 21 : 14
      for (let j = 0; j < n; j++) {
        let p = polar(0, 0.93 + i * 0.75, 0, 5.56 - i * 0.77, (tau * j) / n)
        mesh.updateMatrix()
        p.applyMatrix4(mesh.matrix)
        L.at(p, 2.1, sun, 0.77 + amp * 1.2)
      }
    })
    circles.forEach((m, i) => {
      m.position.y = height
      m.rotation.set((0.49 * t) / (i + 1), t * 0.21 + i * 1.027, t * 0.087 + i * 1.23)
    })
    specimen.visible = false
    for (let { child, a, r, f, scale } of floatLights) {
      child.visible = late
      if (!late) continue
      const p = polar(0, 0.78 + ((f + (t - 310) * (0.38 + 0.04 * r)) % 25), 0, r, a + 0.026 * t)
      child.position.copy(p)
      child.scale.setScalar(scale)
      L.put(p.x, p.y + 0.27 * scale, p.z, 4.1 * scale, warm, 1.56 + 0.48 * sin(3 * f + t))
    }
    for (let i = 0; i < 24; i++) {
      let a = (i * tau) / 24,
        p = polar(0, 0.97, 0, 6.75, a)
      L.at(p, 3.7, warm, 0.66 + beat * 0.83)
      for (let k = 0; k < 13; k++) {
        let f = (t * 0.53 + k / 13) % 1
        const point = polar(0, 0.6 + f * 4, 0, 6.75 - 0.9 * f, a + 0.46 * f * f)
        L.at(point, 0.61 * (1 - f), sun, (1 - f) * (0.55 + amp))
      }
    }
    dust(t, L, late ? 1.36 : 0.68)
    L.flush()
  }
  return s
}

export function cloister() {
  const s = new Stage(V(0, 8, 0), 159, V(-0.77, 0.887, -0.41))
  const d = new Draw(),
    L = new Lights(s, 1650),
    R = rng(7401)
  for (let side of [-1, 1]) {
    let x = side * 6
    d.box(side * 9.25, 0.07, 0, 8.2, 1.13, 145, stone)
    d.box(side * 9, 0.68, 0, 7.85, 0.16, 145, tile)
    d.box(side * 4.96, 0.35, 0, 0.33, 0.32, 145, gold)
    d.box(side * 4.6, 0.12, 0, 0.55, 0.31, 145, ivory)
    for (let j = 0; j <= 18; j++) {
      let z = j * 8 - 72
      column(d, x, 0.74, z, 10.26, 0.51, snow, 2)
      column(d, x * 2, 0.74, z, 10.26, 0.55, ivory, 2)
      if (j < 18) {
        for (let mult of [1, 2]) arch(d, x * mult, 11, z + 4, 4, 5.22, 1.08, PI * 0.5, ivory, true)
        cypress(d, side * 10, 0.72, z + 2.65, 9.7, 0.63, R)
      }
      urn(d, side * 5.17, 0.76, z, 1.38, navy)
      lantern(d, side * 5.17, 2.12, z, 0.19, 4, bulb(1.4, j % 3))
      d.box(side * 9, 16.46, z, 7.9, 0.65, 8.1, ivory)
      d.box(side * 9, 16.089, z, 7.96, 0.116, 8.1, gold)
      if (j % 2 === 0) {
        // Brocade strips float down from the arcade
        d.grid(
          8,
          42,
          (u, v) =>
            V(
              x * 0.893 + 0.067 * cos(tau * u),
              14.9 - v * 8.6 + 0.7 * v * v * abs(2 * u - 1),
              z + 1.66 + 2.8 * u,
            ),
          (u, v) => [
            ...(u === 0 || u === 1
              ? [1, 0.52, 0.067]
              : side === 1
                ? [0.022, 0.29, 0.445]
                : [0.89, 0.08, 0.014]),
            6,
            v * 1.35,
          ],
        )
        d.line(V(x * 0.884, 15, z), V(x * 0.884, 15, z + 5.62), 0.072)
      }
    }
    for (let j = 0; j < 6; j++) islet(d, side * 48, -78 + 31 * j, 12 + R(0, 3), R(4, 12), j * 43, 0)
  }
  for (let j = 0; j <= 9; j++) {
    let z = j * 16 - 72
    arch(d, 0, 11, z, 5.86, 7.31, 1.1, 0, ivory, true, 32)
    d.box(0, 18.32, z, 15, 0.34, 1.47, ivory)
    crescent(d, 0, 13.7, z, 1.05)
    d.line(V(0, 14.73, z), V(0, 17, z), 0.036, gold)
  }
  tower(d, 0, -112, 65, 13, 0.2, 5, 0)
  s.add(d)
  // Sunlight entering the western arches catches the suspended spray.
  const shafts = new Draw()
  for (let i = 0; i < 17; i++) {
    const z = i * 8 - 67
    shafts.grid(
      1,
      1,
      (u, v) => V(-7.8 + v * 14, 15.7 - v * 15.65, z + u * (4.4 + v * 3.8) + v * 4.6),
      (u, v) => [1, 1, 1, 0, u, v],
    )
  }
  const beamMat = shader(
    `
 attribute vec2 props;
 varying vec2 uv0;
 varying vec3 p;
 void main(){p=position;uv0=props;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    `
 uniform sampler2D field;
 uniform float time;
 varying vec2 uv0;
 varying vec3 p;
 void main(){
  float dist=length(p-cameraPosition);
  vec2 uv=uv0;
  float jitter=texture2D(field,vec2(uv.x*.23+time*.003,uv.y*.039+p.z*.008)).r;
  float ray=pow(max(.0,sin(3.14159265*uv.x)*sin(3.14159265*uv.y)),1.61);
  float strength=ray*jitter*jitter*smoothstep(1.,5.,dist)*exp(-.032*dist);
  gl_FragColor=vec4(vec3(1.,.785,.47)*strength*.66,1.);
 }
 `,
    { transparent: true, depthWrite: false, blending: T.AdditiveBlending, forceSinglePass: true },
  )
  s.add(shafts, false, beamMat)

  const stars = motes(s, 0, 1, 0, 5.2, 11.6, 77, 980, 0.385)
  s.clouds(17, 122)
  s.finish()
  s.update = (t) => {
    let v = (t - 187.94) / 39.77,
      z = 59 - v * 119
    let x = 2.1 * sin(v * 6.4)
    look(
      x,
      2.21 + 5.5 * sin(v * 4.39) ** 2 * 0.72,
      z,
      -x * 0.71,
      4.68 + 2.74 * sin(v * 10),
      z - 24,
      55,
      0.033 * sin(t * 0.38),
    )
    U.foggy.value = 0.67
    U.air.value = 0.009
    U.seaMist.value = 0.37
    stars(t, L, 1.74)
    for (let j = 0; j <= 18; j++) {
      let m = j * 8 - 72
      for (let side of [-1, 1]) {
        let dr = exp(-abs(m - z + 16) * 0.108)
        L.put(side * 5.03, 2.48, m, 4.9, warm, 0.77 + dr * (1.1 + 3.2 * U.shimmer.value))
      }
      if (j % 2 === 0) L.put(0.22, 13.7, m, 8, sun, 1.6)
    }
    let k = previous(score.treble, t)
    for (let j = 0; j < 22; j++) {
      let [time, a, f] = score.treble[k - j],
        age = t - time
      if (age > 3.44) break
      let side = (k - j) % 2 ? 1 : -1,
        X = 3.88 * side,
        Z = 59 - ((time - 187.94) * 119) / 39.77 - 13
      let v = 1 - age / 3.44
      for (let h = 0; h < 16; h++) {
        let u = max(0, age - h * 0.028)
        L.put(
          X * cos(u * 0.566),
          0.21 + u * u * 1.09 + u * 0.44,
          Z - u * 3.58 + sin(u * 2 + f * 0.003),
          h === 0 ? 2.32 : 0.55,
          h % 2 ? sun : warm,
          (1 - h / 16) * a * v * 3.6,
        )
      }
      if (j < 5) U.circles.value[j].set(X, Z, age, 1)
    }
    L.flush()
  }
  return s
}

// Tide clocks
export function crossing() {
  const s = new Stage(V(0, 10, 0), 172, V(-0.71, 0.46, -0.84)),
    d = new Draw(),
    L = new Lights(s, 2150),
    rand = rng(3367)
  const rings = [],
    start = [228.695, 233.08, 237.45, 241.87, 246.21, 250.62, 255.01]
  for (let k = 0; k < 7; k++) {
    const a = k * 2.8,
      z = 57 - 19 * k,
      r = 7.6 + sin(a) * 1.29,
      x = 1.89 * cos(a)
    for (let side of [-1, 1]) {
      let X = x + side * (r + 1.16)
      d.lathe(
        X,
        -1,
        z,
        [
          [0, 2.46],
          [1.82, 2.46],
          [2.46, 1.91, gold],
          [2.72, 1.91],
          [2.72, 1.52],
          [7.35, 1.06],
          [7.81, 1.5, gold],
          [7.98, 1.55],
          [8.28, 1.48],
          [8.28, 0],
        ],
        stone,
        8,
      )
      d.ball(X, 7.58, z, 0.94, teal, 0.94, 0.94, 18, 9)
      d.line(V(X, 7.64, z), V(X, 10.11, z), 0.083)
      d.ball(X, 9.12, z, 0.29, bulb(1))
    }
    let group = new T.Group()
    s.add(group, false)
    for (let j = 0; j < 3; j++) {
      const w = wheel(r - j * 0.45, 2.2 - j * 0.3, j)
      if (j === 1)
        for (let m = 0; m < 12; m++) {
          const a = (m * tau) / 12
          let p = polar(0, 0, 0, r - 0.836, a)
          w.ball(p.x, 0, p.z, 0.26, bulb(1, m % 3), 0.26, 0.26, 10, 5)
        }
      group.add(s.add(w, false))
    }
    rings.push({ x, z, r, group })
  }
  for (let sign of [-1, 1]) {
    for (let j = 0; j < 6; j++)
      islet(d, sign * rand(62, 93), 121 - j * 47, rand(12, 24), rand(7, 17), j * 82 + sign, 0)
    bridge(d, sign * 43, -94, 17, 12, 7, 6, PI * 0.5)
  }
  tower(d, 0, -152, 72, 15, 0.78, 5, 0)
  s.add(d)
  s.clouds(43, 157)
  s.finish()
  const dust = motes(s, 0, 0.2, 0, 21, 18, 76, 669, 0.47)
  s.update = (t) => {
    let u = (t - 227.71) / 33.29
    U.foggy.value = 0.33
    U.air.value = 0.0062
    let z = 79 - 134 * u
    look(
      1.72 * cos(u * 7.6),
      5.39 + 1.43 * sin(u * 6.94) + 1.17 * u,
      z,
      2 * sin(u * 8.4),
      7.1 + 2.76 * sin(u * 6.2),
      z - 28,
      52,
      0.051 * cos(u * 6),
    )
    let key = previous(score.bass, t)
    rings.forEach(({ group, x, z, r }, k) => {
      let dt = t - start[k],
        v = smooth(-6.6, 0.19, dt),
        height = mix(-2.9, 7.41, v)
      group.position.set(x, height, z)
      group.children.forEach((g, i) => {
        // Lock the inner rings open when passing through the middle.
        let open = smooth(-3, -0.08, dt)
        g.rotation.set(
          PI * 0.5 + (0.7 - 0.32 * i) * (1 - open) + 0.15 * sin(k + t * 0.55),
          t * (0.09 + 0.063 * i),
          0.42 * (i - 1) * cos(dt * 0.75) * (1 - open) + 0.04 * cos(dt),
        )
        g.rotation.order = 'ZXY'
      })
      for (let j = 0; j < 48; j++) {
        let a = (j * tau) / 48 + dt * 0.26
        let radius = r + 0.83 + 0.23 * cos(5 * a + dt)
        let y = height + radius * sin(a)
        if (y < 0) continue
        L.put(
          x + radius * cos(a),
          y,
          z + 0.21 * sin(a * 2),
          j % 3 ? 1.1 : 3.7,
          sun,
          (j % 3 ? 0.74 : 1.35) + 1.78 * exp(-abs(dt) * 2.82),
        )
      }
      for (let j = 0; j < 70; j++) {
        const a = j * 3.77,
          q = (t * 0.247 + j * 0.2251) % 1,
          rad = r + 2.11 * sin(j)
        let X = x + cos(a) * rad
        L.put(
          X,
          0.26 + q * (height + r),
          z + sin(a) * 1.21,
          0.76 + sin(j) * 0.52,
          warm,
          (1 - q) * v * (1.49 + U.shimmer.value),
        )
      }
    })
    for (let j = 0; j < 5; j++) {
      let [time, b] = score.bass[key - j]
      U.circles.value[j].set((j % 2 ? 1 : -1) * 6, 79 - (134 * (time - 227.71)) / 33.29 - 14, t - time, b * 1.4)
    }
    dust(t, L, 1.57)
    L.flush()
  }
  return s
}

export function stair() {
  const s = new Stage(V(0, 24, 0), 162, V(-0.41, 0.68, -0.84)),
    d = new Draw(),
    L = new Lights(s, 2010)
  const rand = rng(2619)
  const Y = (z) => 4 + max(0, 10 - z) * 0.431
  for (let j = 0; j < 280; j++) {
    const z = 86 - j * 0.66,
      h = Y(z)
    d.box(0, h - 0.363, z, 6.45, 0.73, 0.668, ivory)
    if (z < 10) {
      d.box(0, h - 0.16, z + 0.339, 6.31, 0.192, 0.023, [0.012, 0.063, 0.119, 7])
      d.box(0, h - 0.051, z + 0.353, 6.34, 0.031, 0.042, gold)
    }
    d.box(0, h - 0.034, z + 0.29, 6.51, 0.074, 0.073, gold)
    if (z < 10 || j % 5 === 0) d.box(0, h + 0.003, z, 1.73, 0.012, 0.668, [0.02, 0.187, 0.267, 0])
    for (let side of [-1, 1]) {
      d.box(2.94 * side, h + 0.015, z, 0.18, 0.024, 0.65, teal)
      if (j % 6 === 0) {
        let x = 3.11 * side
        d.box(x, h + 0.22, z, 0.69, 0.84, 0.69, stone)
        d.box(x, h + 0.73, z, 0.81, 0.23, 0.79, ivory)
        lantern(d, x, h + 0.86, z, 0.198, 3.4, bulb(0.84, j % 3))
      }
    }
  }
  d.box(0, 1, 49, 5, 5, 78, stone)
  for (let j = 0; j < 10; j++) {
    let z = 81 - 16 * j,
      y = Y(z)
    for (let side of [-1, 1]) {
      column(d, side * 6.13, y - 23, z, 33, 0.61, snow, 2)
      d.ball(6.13 * side, y + 11, z, 0.73, gold)
      if (j < 7) {
        let x = side * rand(30, 49),
          h = rand(36, 62)
        d.cyl(x, -1, z, 3, h, stone, 18)
        dome(d, x, h - 1, z, 3.3, ivory, 0)
      }
    }
    if (j % 2 === 0) arch(d, 0, y + 10, z, 6.12, 7.35, 1.52, 0, snow, true, 28)
    if (j % 2 === 1) {
      d.ring(0, y + 10, z, 6.15, 0.19, gold, PI * 0.5)
      d.ring(0, y + 10, z, 5.82, 0.046, bulb(1.07), PI * 0.5)
    }
    s.mist(rand(-20, 20), y - 5, z, 94, 24, 0.52)
  }
  for (let k = 0; k < 4; k++) {
    let x = k % 2 ? 22 : -24,
      z = k < 2 ? -42 : 45
    tower(d, x, z, k < 2 ? 54 : 49, 7, 2 + k, 4, 0)
  }
  s.add(d)
  s.clouds(34, 116, 1.55)
  s.finish()
  const dust = motes(s, 0, 5, 0, 12, 44, 87, 886, 0.55, ice),
    points = []
  for (let j = 0; j < 100; j++) points.push([rand(-15, 15), rand(-86, 86), rand(-10, 19), rand(0, tau)])
  s.update = (t) => {
    let v = (t - 349.95) / 62.8
    let z = 73 - 149 * v,
      h = Y(z)
    let light = smooth(383, 411, t)

    if (t < 380) {
      let a = (t - 349.95) / 30.05
      z = 68 - a * 53
      let x = sin(a * PI) * 2.31

      look(
        x,
        6.14 + 5.17 * (1 - a) ** 2,
        z,
        -x * 0.47,
        8.9 + sin(a * 6) * 1.12,
        z - 27,
        55 - 0.8 * a,
        0.024 * sin(PI * 2 * a),
      )
    } else {
      z = 15 - (t - 380) * 2.41
      h = Y(z)
      let x = -1.24 * sin((t - 380) * 0.267),
        stride = sin(11.56 * t)
      look(
        x,
        h + 2.14 + 0.017 * stride,
        z,
        x * 0.38,
        h + 3.98 + 4.99 * smooth(380, 386, t),
        z - 18,
        54,
        0.009 * sin(2 * t),
      )
    }
    U.foggy.value = 0.59 + 0.52 * light
    U.seaMist.value = 1.9
    U.air.value = 0.008 + light ** 4 * 0.154
    U.night.value = 1 - light
    U.horizon.value.lerp(V(1.16, 1.31, 1.47), light)
    U.skyLight.value.lerp(V(0.57, 0.627, 0.83), light)
    U.sunlight.value.lerp(V(1.48, 1.31, 1.26), light)
    U.zenith.value.lerp(V(0.24, 0.37, 0.64), light)
    const stamps = [388.42, 391.74, 396.02, 399.62, 403.55, 408.38]
    for (let j = 0; j < 46; j++) {
      let Z = 86 - j * 3.96,
        Y0 = Y(Z),
        f = 0
      for (let k of stamps) f += exp(-abs(t - k - 0.037 * (z - Z)) * 2.67)
      for (let side of [-1, 1]) {
        L.put(3.11 * side, Y0 + 1.26, Z, 4.36, warm, (0.97 + U.shimmer.value + f * 1.56) * (1 - 0.68 * light))
        for (let k = 0; k < 5; k++) {
          let dist = (t * 0.15 + k * 0.2) % 1
          L.put(
            side * (2.94 - dist * 0.86),
            Y0 + 1.18 + dist * 6,
            Z - 2 * dist,
            0.61,
            sun,
            (1 - dist) * (1.87 + f * 2),
          )
        }
      }
    }
    for (let [x, z, y, a] of points) {
      let u = t * 0.14 + a
      L.put(x + 2 * sin(u), y + Y(z) + sin(3 * u), z, 1.36 + 0.61 * cos(4 * u), ice, 1.3 + sin(u))
    }
    dust(t, L, 1.52)
    L.flush()
  }
  return s
}
