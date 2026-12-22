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
  gold,
  copper,
  ivory,
  cream,
  navy,
  snow,
  bulb,
  polar,
  max,
  smooth,
  path,
  clamp,
  exp,
} from './draw.js'
import { Stage, U, look, previous } from './engine.js'
import { tower, bridge, islet } from './build.js'
import { Lights, sun, warm, flock, motes } from './wind.js'
import score from './cues.js'
export function whiteBoat() {
  const d = new Draw()
  const curve = (s, v, side) =>
    V(
      side * 1.27 * pow(max(0.0, sin(s * PI)), 0.66) * (0.23 + v * 0.78),
      -0.42 + 0.98 * v + pow(abs(s * 2 - 1), 4) * (0.61 + v * 0.79),
      -5.6 + s * 11.2,
    )
  for (let side of [-1, 1]) {
    d.grid(44, 9, (s, v) => curve(s, v, side), ivory)
    d.grid(44, 1, (s, v) => curve(s, 0.5 + v * 0.21, side).add(V(side * 0.014, 0, 0)), navy)
    for (let k of [0.54, 0.72, 1]) d.tube((s) => curve(s, k, side), k === 1 ? 0.068 : 0.026, gold, 42)
    for (let j = 0; j < 17; j++) {
      const p = curve(0.12 + (0.76 * j) / 16, 0.86, side)
      d.ball(p.x, p.y, p.z, 0.066, j % 2 ? copper : bulb(0.55), 0.07, 0.07, 6, 4)
    }
  }
  d.grid(38, 1, (s, v) => curve(s, 1, v * 2 - 1), cream)
  d.grid(38, 1, (s, v) => curve(s, 0, v * 2 - 1), navy)
  d.tube((s) => curve(s, 0, 0), 0.084, gold, 48, 5)
  d.cyl(0, 0.48, 0, 0.108, 11.95, gold, 12, 0.05)
  d.cyl(0, 0.54, 2.8, 0.07, 6.5, copper, 8, 0.03)
  for (let side of [-1, 1]) {
    const y = side === 1 ? 11.94 : 9.45
    const fn = (u, v) => {
      const l = (1 - v) * u
      return V(
        (0.35 + side * 2.34) * l + sin(u * PI) * (1 - v) * 1.36,
        1.48 + v * (y - 1.48) + l * l * 1.17,
        l * (side === 1 ? -5.25 : 4.78) - sin(v * PI) * u * 0.75,
      )
    }
    d.grid(24, 30, fn, (u, v) => [1, 0.939, 0.757, 6, u * (1 - v) * 0.66])
    for (let q of [0.05, 0.09, 0.947])
      d.grid(1, 24, (u, v) => fn(q + u * 0.014, v).add(V(0.012, 0, 0)), [0.97, 0.505, 0.119, 6, q * 0.39])
    // Follow the camber of the sail with a double sun stitched into the cloth
    for (let layer of [-1, 1]) {
      const pos = (a, k) =>
        fn(0.53 + 0.229 * k * cos(a), 0.347 + 0.111 * k * sin(a)).add(V(layer * 0.039, 0, 0))
      const stitch = (u, v) => [
        0.76,
        0.295,
        0.046,
        6,
        (0.53 + 0.229 * cos(tau * u)) * (0.653 - 0.111 * sin(tau * u)) * 0.66,
      ]
      for (let rad of [0.83, 0.955]) d.grid(64, 1, (u, v) => pos(u * tau, rad + v * 0.029), stitch)
      d.grid(50, 1, (u, v) => pos(u * tau, 0.386 + v * 0.13 + 0.083 * sin(u * tau * 12)), stitch)
      d.grid(40, 1, (u, v) => pos(u * tau, v * 0.202), stitch)
      for (let k = 0; k < 11; k++)
        d.grid(
          20,
          1,
          (u, v) => fn((k + 0.5) * 0.09 + v * 0.002, u).add(V(layer * 0.018, 0, 0)),
          (u, v) => [0.817, 0.674, 0.46, 6, (k + 0.5) * 0.09 * (1 - u) * 0.66],
        )
    }
    d.tube((s) => fn(s, 0), 0.049, gold, 25)
    d.line(V(0, y, 0), V(0, 2, side * 5.6), 0.018, snow)
  }
  d.ring(0, 12.42, 0, 0.374, 0.038, gold, PI * 0.5)
  d.ball(0, 12.42, 0, 0.21, bulb(1.32))
  d.grid(
    36,
    4,
    (u, v) => V(-u * 4.75, 11.75 + v * 0.6 * (1 - u) - u * 0.21 + u * 0.29 * sin(u * 6.7), 7 * u),
    (u, v) => [1, 0.16, 0.027, 6, 2.2 * u],
  )
  for (let side of [-1, 1])
    d.tube(
      (s) => V(side * 0.25 * sin(s * PI), 1.82 + 2.31 * s, -5.46 - sin(s * PI) * 0.63),
      (t) => 0.17 * (1 - t) + 0.014,
      gold,
    )
  return d
}
export function lagoon() {
  const stage = new Stage(V(0, 18, 2), 141, V(-0.82, 1, 0.41), 3072)
  const d = new Draw()
  tower(d, 13, -8, 56, 10.6, -0.65, 4.5)
  tower(d, -13, -31, 62, 10.7, 1.73, 5)
  tower(d, -33, -4, 45, 8.4, 2.2, 4.3)
  bridge(d, -125, -61, 21, 12, 8, 7, 0.031)
  bridge(d, -33, -4, 3, 11, 10, 9, -0.945)
  bridge(d, 13, -8, 4, 12, 8, 7, -1.09)
  bridge(d, 18, -9, 5, 11, 6, 5, 0.47)
  for (const [x, z, r, y] of [
    [-71, -9, 17, 9],
    [63, 20, 19, 8],
    [47, -27, 21, 9],
    [-67, 63, 18, 9],
    [-51, 28, 14, 7],
    [82, 70, 18, 6],
    [-86, -75, 22, 11],
    [14, -105, 22, 9],
    [99, -48, 32, 12],
  ]) {
    islet(d, x, z, r, y, x * 17, 1)
  }
  // A ceremonial channel lined with alternating flame cups
  for (let side of [-1, 1])
    for (let i = 0; i < 8; i++) {
      let x = side * (12 + 0.17 * i * i) - 4,
        z = 3 + i * 11,
        h = i % 3 === 2 ? 5.65 : 2.1
      d.lathe(
        x,
        -0.25,
        z,
        [
          [0, 1.27],
          [0.92, 0.89],
          [1.2, 0.92],
          [1.34, 0.63, gold],
          [1.52, 0.59],
          [h, 0.45],
          [h + 0.28, 0.78, gold],
          [h + 0.4, 0.78],
          [h + 0.4, 0],
        ],
        ivory,
        18,
      )
      d.ball(x, h + 0.45, z, 0.4, bulb(0.52, i % 3), 0.34, 0.34, 10, 7)
      if (i % 3 === 2) {
        d.ring(x, h + 0.5, z, 0.95, 0.035, gold, PI * 0.5)
        d.cyl(x, h, z, 0.044, 2.1, gold, 8, 0.012)
      }
    }
  stage.add(d)
  stage.clouds(23, 108)
  for (const [x, y, z, w, h, a] of [
    [-29, 13, 9, 92, 32, 0.94],
    [26, 6, 12, 85, 24, 1],
    [0, 2, 28, 88, 13, 0.61],
    [-14, 17, -19, 81, 24, 0.86],
    [24, 10, 45, 96, 28, 0.62],
    [-36, 5, 62, 79, 18, 0.63],
    [37, 2, 67, 89, 13, 0.52],
    [16, 3, 86, 90, 28, 0.53],
    [78, 27, -134, 123, 43, 0.8],
    [-122, 61, -108, 139, 72, 0.98],
  ])
    stage.mist(x, y, z, w, h, a)
  stage.finish()
  const L = new Lights(stage, 1440),
    birds = flock(stage),
    dust = motes(stage, 0, 2, 11, 36, 43, 56, 376, 0.48)
  const boat = stage.add(whiteBoat(), false)
  const water = score.wash.map((a) => [a])
  stage.update = (t) => {
    U.foggy.value = 1.1 - 1.024 * smooth(34, 57, t) + 0.075 * smooth(112, 155, t)
    U.seaMist.value = 0.132 + 2.2 * (1 - smooth(33, 55, t))
    const bp = (s) => V(-4 + 4 * sin(0.06 * s + 0.11), 0.092 + 0.081 * sin(s * 1.7), 66 - (s - 42) * 0.84)
    const flight = (u) => V(-4 + 6 * sin(u * 6), 0.04 + 74 * smooth(0.015, 1.15, u), 70 - 85 * u)
    const g = t < 261 ? bp(t) : flight(clamp((t - 261) / 52))
    boat.position.copy(g)
    boat.rotation.set(0.018 * sin(t * 1.43), -0.31 + 0.12 * cos(t * 0.06), 0.034 * cos(t * 1.14))
    U.boat.value.copy(g)
    const i = previous(water, t)
    for (let k = 0; k < 4 && k <= i; k++) {
      let j = i - k,
        start = water[j][0],
        p = bp(start)
      U.circles.value[k].set(
        p.x + (j % 2 === 0 ? -1 : 1) * (1.45 + sin(j) * 0.6),
        p.z + 3 + 3 * cos(j * 1.74),
        t - start,
        1.15,
      )
    }
    if (t > 27) {
      dust(t, L, 0.65)
      birds(t, L, bp)
      L.put(g.x, g.y + 12.4, g.z, 3.6, sun, 1.45 + 2.6 * U.shimmer.value)
      for (let side of [-1, 1])
        for (let k = 0; k < 8; k++) {
          let x = side * (12 + 0.17 * k * k) - 4,
            z = 3 + k * 11,
            h = k % 3 === 2 ? 5.65 : 2.1
          L.put(x, h + 0.78, z, 4, warm, 0.48 + 1.65 * U.shimmer.value)
        }
      for (let k = 0; k < 3; k++) {
        const [x, z, h, r, a, rev] = [
          [13, -8, 56, 10.6, -0.65, 4.5],
          [-13, -31, 62, 10.7, 1.73, 5],
          [-33, -4, 45, 8.4, 2.2, 4.3],
        ][k]
        L.put(x, h + 0.47 * r, z, 12, sun, 1.24 + 0.61 * sin(2 * t + k))
        if (t > 114 && t < 161)
          for (let j = 0; j < 121; j++) {
            let v = j / 120,
              p = polar(x, h * (0.116 + 0.798 * v) + 1, z, r * (1.17 - 0.68 * v), a + tau * v * rev)
            let phase = (t - 122.3) / 4.482 - j / 120
            let f = exp(-Math.abs(phase - Math.round(phase)) * 23)
            L.at(p, 1.5 + 3 * f, warm, (0.24 + f * 2.1) * smooth(114, 122, t) * (1 + U.echo.value * 0.5))
          }
      }
      if (t > 261)
        for (let j = 1; j < 156; j++) {
          const a = j * 0.058,
            b = t - a,
            v = clamp((b - 261) / 52),
            h = flight(v).y
          for (let s of [-1, 1])
            L.put(
              -4 + 6 * sin(v * 6) + s * (1 + 0.25 * a * sin(0.7 * t + j * 0.1)),
              h + 0.26 + sin(0.12 * j) * 0.3,
              70 - 85 * v + 3.4,
              0.35 + 0.56 * sin(j) ** 2,
              sun,
              1.67 * (1 - j / 156) * smooth(266, 282, t),
            )
        }
    }
    L.flush()
    if (t < 114.435) {
      const [x, y, z, tx, ty, tz, fov] = path(
        [
          [0, 8, 26, 124, 8, 26, 0, 38],
          [12, 8, 26, 124, 8, 26, 0, 33],
          [23, 9, 25.5, 123, 9, 25.5, 0, 38],
          [29, 9, 24.8, 119, 7, 51, 0, 41],
          [36, 8, 22, 112, -7, 31, 0, 39],
          [43, 6, 13.2, 103, -7, 22, 3, 41],
          [51, 2, 4, 91, -5, 8, 39, 41],
          [59, 3, 1.57, 79, -5, 5.66, 49, 40],
          [65, 3.8, 1.32, 68, -6.6, 6.09, 44, 43],
          [74, 8, 3.87, 55, -7, 6.1, 38, 44],
          [80, 8, 6.31, 47, -6, 6.58, 31, 45],
          [87, 3, 9.05, 42, -8.4, 6.37, 24, 48],
          [94, -6, 8.73, 39, -4, 6.65, 16, 49],
          [101, -13.4, 5.9, 23, -1, 7.36, 7, 49],
          [108, -9, 4.8, 12, 6, 19, -7, 53],
          [114.435, -6.29, 12, 2.58, 9.16, 23.4, -9.1, 52],
        ],
        t,
      )
      const s = smooth(22.5, 33, t),
        e = 0.8 - 0.059 * (1 - smooth(0.8, 13.5, t)) + 0.003 * cos(t * 0.169)
      look(
        x,
        y,
        z,
        mix(x, tx, s),
        mix(y + 118 * sin(e), ty, s),
        mix(z - 118 * cos(e), tz, s),
        fov,
        0.014 * sin(t * 0.113),
      )
      stage.solid.visible = t > 23
      boat.visible = t > 26
      if (t < 27) U.foggy.value = 0
    } else if (t < 261) {
      // Ascend the spiral beside the colonnade
      stage.solid.visible = true
      boat.visible = true
      const u = (t - 114.435) / 40.37,
        a = 2.64 + 3.25 * u,
        over = smooth(0.62, 1, u),
        r = 22 + 4 * u - 24 * over
      look(
        13 + cos(a) * r,
        12 + 53 * u + 5 * over,
        -8 + sin(a) * r,
        13 + cos(a + 0.78) * 4 * (1 - over),
        mix(23.4 + 20 * u, 56, over),
        -8 + sin(a + 0.78) * 4 * (1 - over),
        52 - u * 6,
        -0.039 * sin(PI * u),
      )
    } else {
      stage.solid.visible = true
      boat.visible = true
      const u = clamp((t - 261) / 52)
      const y = g.y
      U.foggy.value = 0.21
      U.air.value = 0.005
      const { z, x } = g
      boat.rotation.y = -0.14 + u * 0.34
      U.boat.value.copy(boat.position)
      let a = -1.18 + 2.28 * u
      look(x + 29 * sin(a), y + 4 + 6 * sin(u * 7), z + 29 * cos(a), x, y + 8.1, z - 2, 43, -0.035 * sin(u * 6))
    }
  }
  return stage
}
