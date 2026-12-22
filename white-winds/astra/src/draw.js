import * as T from '../lib/three.module.min.js'
export const { sin, cos, sqrt, PI, abs, pow, max, min, floor, exp } = Math,
  tau = PI * 2
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const mix = (a, b, k) => a + (b - a) * k,
  clamp = (v, l = 0, h = 1) => min(h, max(l, v))
export function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function rng(seed) {
  return (l = 0, h = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return mix(l, h, seed / 4294967296)
  }
}
export function path(points, t) {
  let end = points.findIndex((p) => p[0] > t)
  if (end === 0) return points[0].slice(1)
  if (end < 0) return points.at(-1).slice(1)
  const p = points[max(0, end - 2)],
    a = points[end - 1],
    b = points[end],
    q = points[min(end + 1, points.length - 1)]
  const dt = b[0] - a[0],
    k = (t - a[0]) / dt
  return a
    .map((v, i) => {
      let l = ((b[i] - p[i]) / (b[0] - p[0])) * dt,
        r = ((q[i] - a[i]) / (q[0] - a[0])) * dt
      return mix(v, b[i], k * k * (3 - 2 * k)) + k * (1 - k) * ((1 - k) * l - k * r)
    })
    .slice(1)
}
export const ivory = [0.94, 0.882, 0.765, 0],
  snow = [1, 0.977, 0.91, 0],
  cream = [0.75, 0.662, 0.535, 0],
  gold = [0.97, 0.61, 0.192, 1],
  copper = [0.64, 0.247, 0.079, 1],
  navy = [0.025, 0.13, 0.22, 0],
  teal = [0.035, 0.43, 0.49, 0],
  ink = [0.009, 0.034, 0.071, 0],
  stone = [0.87, 0.787, 0.641, 5],
  wine = [0.64, 0.063, 0.029, 0],
  silk = [1, 0.94, 0.79, 6, 1],
  saffron = [1, 0.135, 0.023, 6, 1]
export const tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k, ...c.slice(3)]
export const bulb = (k = 1, m = 0, c = [1, 0.464, 0.086]) => [...c, 2, k, m]
export const polar = (x, y, z, r, a) => V(x + r * cos(a), y, z + r * sin(a))
const U = V(0, 1, 0)
export class Draw {
  constructor() {
    this.arr = []
    this.ind = []
  }
  point(p, n, c) {
    this.arr.push(p.x, p.y, p.z, n.x, n.y, n.z, c[0], c[1], c[2], c[3] || 0, c[4] || 0, c[5] || 0)
  }
  quad(a, b, c, d, m, m2 = m) {
    let i = this.arr.length / 12,
      n = V().subVectors(b, a).cross(V().subVectors(d, a)).normalize()
    this.point(a, n, m)
    this.point(b, n, m)
    this.point(c, n, m2)
    this.point(d, n, m2)
    this.ind.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a, b, c, m) {
    let i = this.arr.length / 12,
      n = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize()
    this.point(a, n, m)
    this.point(b, n, m)
    this.point(c, n, m)
    this.ind.push(i, i + 1, i + 2)
  }
  box(x, y, z, w, h, d, m = ivory, angle = 0) {
    const p = (u, v, k) =>
      V(
        x + (u * w * cos(angle) - k * d * sin(angle)) * 0.5,
        y + v * h * 0.5,
        z + (u * w * sin(angle) + k * d * cos(angle)) * 0.5,
      )
    let a = p(-1, -1, -1),
      b = p(1, -1, -1),
      c = p(1, -1, 1),
      e = p(-1, -1, 1),
      A = p(-1, 1, -1),
      B = p(1, 1, -1),
      C = p(1, 1, 1),
      E = p(-1, 1, 1)
    this.quad(a, b, B, A, m)
    this.quad(b, c, C, B, m)
    this.quad(c, e, E, C, m)
    this.quad(e, a, A, E, m)
    this.quad(a, b, c, e, m)
    this.quad(A, B, C, E, m)
  }
  grid(n, h, fn, paint, flat = false) {
    const off = this.arr.length / 12,
      rows = []
    for (let j = 0; j <= h; j++) {
      const row = []
      for (let i = 0; i <= n; i++) row.push(fn(i / n, j / h))
      rows.push(row)
    }
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= n; i++) {
        const m = typeof paint === 'function' ? paint(i / n, j / h) : paint
        if (flat) {
          if (i * j) this.quad(rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1], m)
        } else {
          const normal = V()
            .subVectors(rows[j][min(n, i + 1)], rows[j][max(0, i - 1)])
            .cross(V().subVectors(rows[min(h, j + 1)][i], rows[max(0, j - 1)][i]))
            .normalize()
          this.point(rows[j][i], normal, m)
          if (i * j) {
            const id = off + i + j * (n + 1)
            this.ind.push(id - n - 2, id - n - 1, id, id, id - 1, id - n - 2)
          }
        }
      }
  }
  // Profile entries [height,radius,paint of band above]
  lathe(x, y, z, profile, m = ivory, n = 32, start = 0, arc = tau) {
    const cs = Array.from({ length: n + 1 }, (_, i) => cos(start + (arc * i) / n)),
      ss = cs.map((_, i) => sin(start + (arc * i) / n))
    for (let j = 1; j < profile.length; j++) {
      const [b, r, paint] = profile[j - 1],
        [t, R] = profile[j],
        base = this.arr.length / 12
      for (let k = 0; k <= n; k++) {
        const normal = V(cs[k] * (t - b), r - R, ss[k] * (t - b)).normalize()
        this.point(V(x + r * cs[k], y + b, z + r * ss[k]), normal, paint || m)
        this.point(V(x + R * cs[k], y + t, z + R * ss[k]), normal, paint || m)
        if (k) {
          const i = base + 2 * k
          this.ind.push(i - 2, i - 1, i, i, i - 1, i + 1)
        }
      }
    }
  }
  cyl(x, y, z, r, h, m = ivory, n = 18, top = r) {
    this.lathe(
      x,
      y,
      z,
      [
        [0, 0],
        [0, r],
        [h, top],
        [h, 0],
      ],
      m,
      n,
    )
  }
  ball(x, y, z, r, m = ivory, w = r, d = r, n = 16, h = 10, flat = false) {
    this.grid(
      n,
      h,
      (u, v) => V(x + w * sin(PI * v) * cos(tau * u), y - r * cos(PI * v), z + d * sin(PI * v) * sin(tau * u)),
      m,
      flat,
    )
  }
  tube(fn, r, m = gold, n = 32, k = 6) {
    let dir, side, up
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        pt = fn(s),
        radius = typeof r === 'function' ? r(s) : r
      dir = fn(min(1, s + 0.0001))
        .sub(fn(max(0, s - 0.0001)))
        .normalize()
      if (!side)
        side = V()
          .crossVectors(dir, abs(dir.y) > 0.99 ? V(1, 0, 0) : U)
          .normalize()
      up = V().crossVectors(side, dir).normalize()
      side = V().crossVectors(dir, up)
      const off = this.arr.length / 12
      for (let j = 0; j < k; j++) {
        const a = (tau * j) / k,
          b = side.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a))
        this.point(pt.clone().addScaledVector(b, radius), b, m)
        if (i) {
          const l = off + j,
            f = off + ((j + 1) % k)
          this.ind.push(l - k, f - k, l, l, f - k, f)
        }
      }
    }
  }
  line(a, b, r, m = gold, k = 6) {
    this.tube((s) => a.clone().lerp(b, s), r, m, 1, k)
  }
  ring(x, y, z, r, w, m = gold, tilt = 0, yaw = 0, n = 72) {
    this.tube(
      (u) => {
        let a = tau * u
        return V(
          x + r * cos(a) * cos(yaw) - r * sin(a) * cos(tilt) * sin(yaw),
          y + r * sin(a) * sin(tilt),
          z + r * cos(a) * sin(yaw) + r * sin(a) * cos(tilt) * cos(yaw),
        )
      },
      w,
      m,
      n,
    )
  }
  mesh(material) {
    const g = new T.BufferGeometry(),
      b = new T.InterleavedBuffer(new Float32Array(this.arr), 12)
    for (const [key, n, offset] of [
      ['position', 3, 0],
      ['normal', 3, 3],
      ['paint', 4, 6],
      ['props', 2, 10],
    ])
      g.setAttribute(key, new T.InterleavedBufferAttribute(b, n, offset))
    g.setIndex(this.ind)
    this.arr.length = 0
    this.ind.length = 0
    return new T.Mesh(g, material)
  }
}
