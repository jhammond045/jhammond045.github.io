import {
  V,
  cos,
  sin,
  PI,
  tau,
  pow,
  mix,
  tint,
  gold,
  ivory,
  cream,
  stone,
  navy,
  teal,
  copper,
  ink,
  snow,
  bulb,
  polar,
  rng,
  min,
  max,
  floor,
} from './draw.js'

export function column(d, x, y, z, h, r, c = ivory, detail = 1) {
  const band = tint(c, 0.87),
    e = 0.19 * r
  if (detail === 0) {
    d.lathe(
      x,
      y,
      z,
      [
        [0, r],
        [h, 0.9 * r],
      ],
      c,
      8,
    )
    return
  }
  let profile = [
    [0, r * 1.39, band],
    [e * 2, r * 1.39],
    [e * 3, r],
    [h - 3 * e, 0.89 * r],
    [h - 2 * e, r * 1.38, band],
    [h, r * 1.38],
  ]
  if (detail > 1)
    profile = [
      [0, r * 1.55, band],
      [e * 1.3, r * 1.55],
      [e * 1.3, r * 1.33, gold],
      [e * 2, r * 1.33],
      [e * 3, r * 1.12],
      [e * 4, r],
      [h - 7 * e, r * 0.87, gold],
      [h - 6.2 * e, r * 0.95],
      [h - 5.6 * e, r],
      [h - 3 * e, r * 1.48, band],
      [h - 2 * e, r * 1.55, gold],
      [h - 1.5 * e, r * 1.47],
      [h, r * 1.47],
    ]
  d.lathe(x, y, z, profile, c, detail > 1 ? 16 : 10)
}
export function arch(d, x, y, z, r, top, depth, angle = 0, c = ivory, ornate = false, n = 20) {
  function point(u, v, w) {
    return V(x + u * cos(angle) - w * sin(angle), y + v, z + u * sin(angle) + w * cos(angle))
  }
  function at(a, w, k = 1) {
    return point(cos(a) * r * k, sin(a) * r * k, w)
  }
  const lip = depth * 0.5
  for (let i = 0; i < n; i++) {
    const a = (i * PI) / n,
      b = ((i + 1) * PI) / n
    for (let side of [-1, 1]) {
      const l = at(a, side * lip),
        k = at(b, side * lip)
      d.quad(l, k, point(r * cos(b), top, side * lip), point(r * cos(a), top, side * lip), c)
      if (ornate) {
        d.quad(
          at(a, side * (lip + 0.015)),
          at(b, side * (lip + 0.015)),
          at(b, side * (lip + 0.015), 1.09),
          at(a, side * (lip + 0.015), 1.09),
          i % 2 ? gold : cream,
        )
        d.quad(
          at(a, side * (lip + 0.02), 1.085),
          at(b, side * (lip + 0.02), 1.085),
          at(b, side * (lip + 0.02), 1.12),
          at(a, side * (lip + 0.02), 1.12),
          navy,
        )
      }
    }
    d.quad(at(a, -lip), at(b, -lip), at(b, lip), at(a, lip), tint(c, 0.83))
  }
  d.quad(point(-r, top, -lip), point(r, top, -lip), point(r, top, lip), point(-r, top, lip), c)
}
export function bridge(d, x, z, n, spacing, h, y, ang = 0, detail = false) {
  const point = (i, k = 0) => [
    x + i * spacing * cos(ang) - k * sin(ang),
    z + i * spacing * sin(ang) + k * cos(ang),
  ]
  for (let i = 0; i <= n; i++) {
    const [a, b] = point(i),
      [u, v] = point(i + 0.5),
      w = spacing * 0.18,
      y0 = y - h
    d.box(a, y0 + h * 0.5, b, w, h, w * 1.29, stone, ang)
    d.box(a, y0 + h - 0.12, b, w * 1.21, 0.43, w * 1.5, ivory, ang)
    if (i < n) arch(d, u, y, v, spacing * 0.5, spacing * 0.63, w * 1.21, ang, ivory, detail, 12)
  }
  const [a, b] = point(n * 0.5)
  d.box(a, y + spacing * 0.65, b, n * spacing + 0.4, spacing * 0.065, spacing * 0.28, ivory, ang)
  d.box(a, y + spacing * 0.699, b, n * spacing + 0.47, 0.23, spacing * 0.296, gold, ang)
}
export function dome(d, x, y, z, r, c = teal, detail = 1) {
  const p = []
  for (let j = 0; j < 12; j++) {
    let a = (j / 11) * PI * 0.5
    p.push([sin(a) * r, cos(a) * r, c])
  }
  d.lathe(x, y, z, p, c, detail ? 36 : 16)
  if (detail)
    for (let i = 0; i < 16; i++)
      d.tube(
        (t) => polar(x, y + r * sin(t * PI * 0.5), z, r * cos(t * PI * 0.5), (tau * i) / 16),
        r * 0.016,
        gold,
        12,
        5,
      )
  d.lathe(
    x,
    y,
    z,
    [
      [0, 1.02 * r],
      [r * 0.043, 1.02 * r],
      [0.065 * r, r],
    ],
    gold,
    28,
  )
  d.cyl(x, y + r, z, 0.035 * r, r * 0.33, gold, 10, 0.004)
  d.ball(x, y + r * 1.13, z, r * 0.065, gold, r * 0.065, r * 0.065, 8, 5)
}
export function cypress(d, x, y, z, h, R, rand) {
  let a = rand(-0.038, 0.038),
    b = rand(-0.025, 0.025)
  d.cyl(x, y, z, 0.113 * R, h * 0.22, ink, 5)
  let color = [rand(0.018, 0.095), rand(0.088, 0.19), rand(0.055, 0.1), 0]
  const radius = (v) => R * pow(max(0.001, sin(PI * v)), 0.41) * (1.34 - 0.91 * v)
  d.grid(
    12,
    15,
    (u, v) =>
      polar(x + h * a * v, y + h * (0.074 + 0.93 * v), z + b * h * v, radius(v) * rand(0.68, 1.39), tau * u),
    () => tint(color, rand(0.77, 1.46)),
    true,
  )
}
export function islet(d, x, z, r, y, seed, detail = 1) {
  const rand = rng(seed)
  const color = [0.5, 0.43, 0.339, 0]
  d.cyl(x, -2, z, r, y + 2, stone, 28, r * 0.77)
  for (let j = 0; j < 23; j++) {
    const p = polar(x, 0, z, r * 0.85, (tau * j) / 23)
    let w = rand(0.102, 0.227) * r,
      h = rand(0.2, 0.96) * y
    d.grid(
      8,
      4,
      (u, v) =>
        polar(p.x + 0.23 * w * sin(j), -0.63 + v * h, p.z, w * rand(0.65, 1.24) * (1 - 0.48 * v * v), u * tau),
      () => tint(color, rand(0.69, 1.01)),
      true,
    )
  }
  d.lathe(
    x,
    y,
    z,
    [
      [-0.35, r * 0.82],
      [0, r * 0.84],
      [0.13, r * 0.82],
      [0.13, 0],
    ],
    cream,
    48,
  )
  for (let i = 0; i < 12 * detail; i++) {
    let p = polar(x, y, z, rand(0.21, 0.69) * r, (tau * i) / 12)
    cypress(d, p.x, y, p.z, rand(0.31, 0.72) * r, r * rand(0.024, 0.06), rand)
  }
  d.cyl(x, y, z, r * 0.343, r * 0.305, ivory, 26)
  d.lathe(
    x,
    y,
    z,
    [
      [0.3 * r, 0.364 * r],
      [0.35 * r, 0.364 * r],
      [0.35 * r, 0],
    ],
    ivory,
    28,
  )
  for (let j = 0; j < 14; j++) {
    const p = polar(x, y, z, r * 0.312, (tau * j) / 14)
    column(d, p.x, y + r * 0.35, p.z, r * 0.31, r * 0.026, ivory, 0)
  }
  dome(d, x, y + r * 0.66, z, r * 0.36, rand() > 0.4 ? ivory : teal, detail)
}
export function tower(d, x, z, h, r, phase, turns = 4.6, detail = 1) {
  const base = 0.116 * h,
    H = h * 0.798,
    pitch = H / turns,
    a0 = phase,
    sweep = tau * turns
  const R = (t) => r * (1.02 - 0.68 * t),
    P = (t, offset = 0, dy = 0) => polar(x, base + H * t + dy, z, R(t) + offset, a0 + t * sweep)
  const n = floor(turns * (detail ? 76 : 40))
  d.lathe(
    x,
    0,
    z,
    [
      [-2, 0],
      [-2, r * 1.26],
      [base * 0.39, r * 1.25, stone],
      [base * 0.55, r * 1.15],
      [base * 0.6, r * 1.15, gold],
      [base * 0.63, r * 1.16],
      [base * 0.935, r * 1.16],
      [base * 0.95, r * 1.22],
      [base, r * 1.22],
      [base, 0],
    ],
    ivory,
    64,
  )
  // Slender central stairwell and its inset openings
  const core = r * 0.305
  d.lathe(
    x,
    base,
    z,
    [
      [0, core * 1.3],
      [0.72 * H, core * 0.8],
      [H, core * 0.57],
    ],
    stone,
    32,
  )
  for (let j = 0; j < turns * 2; j++) {
    const Y = base + j * pitch * 0.5,
      r0 = core * (1.31 - (j / (turns * 2)) * 0.73)
    for (let i = 0; i < 9; i++) {
      let a = (i * tau) / 9,
        q = polar(x, Y, z, r0, a)
      d.box(
        q.x,
        q.y + 0.24 * pitch,
        q.z,
        0.21,
        pitch * 0.32,
        r * 0.051,
        i % 3 === 1 ? bulb(0.46, j % 3) : navy,
        a,
      )
    }
  }
  // The floors are one continuous helicoid with a rolled edge, capstone and thin gold reveal
  const w = r * 0.108
  const strip = (u, v, dy, dy2, c) => d.grid(n, 1, (t, k) => P(t, mix(u, v, k), mix(dy, dy2, k)), c)
  strip(-r * 0.27, w, 0, 0, snow)
  strip(-r * 0.27, w, -w * 0.57, -w * 0.57, cream)
  strip(w, w, 0, -w * 0.57, ivory)
  strip(-r * 0.27, -r * 0.27, 0, -w * 0.57, ivory)
  strip(w * 1.026, w * 1.026, -w * 0.41, -w * 0.53, gold)
  strip(w * 0.91, w * 0.91, 0, w * 0.51, snow)
  strip(w * 0.75, w * 0.75, 0, w * 0.51, ivory)
  strip(w * 0.91, w * 0.75, w * 0.51, w * 0.51, snow)
  if (detail) d.tube((t) => P(t, w * 0.83, w * 0.514), w * 0.049, gold, n, 5)
  const step = 1 / (turns * 15)
  for (let j = 0; j < turns * 15; j++) {
    const t = j * step,
      tt = min(t + 1 / turns, 1),
      a = P(t)
    const off = (0.68 * r) / turns
    let end = base + H * tt
    if (t + 1 / turns > 1) end = h
    const rad = r * (0.03 - 0.012 * t)
    column(d, a.x, a.y, a.z, max(0.1, end - a.y - 0.57), rad, snow, detail && j % 3 === 0 ? 2 : 1)
    const aa = a0 + t * sweep
    if (j % 3 === 0 && detail) {
      const pt = P(t, -r * 0.185)
      d.line(pt, V(pt.x, end, pt.z), 0.036, gold, 5)
      d.ball(pt.x, a.y + 0.82, pt.z, 0.174, bulb(0.89, (j / 3) % 3), 0.137, 0.137, 8, 5)
    }
    // a thin inward lintel carries the springing ramp
    d.box(
      a.x - cos(aa) * off * 0.46,
      end - 0.65,
      a.z - sin(aa) * off * 0.46,
      off * 1.21,
      0.27,
      rad * 2.08,
      ivory,
      aa,
    )
    if (t < 0.218) column(d, a.x, base, a.z, max(0.05, a.y - base), rad, ivory, 0)
  }
  const top = R(1)
  d.lathe(
    x,
    h,
    z,
    [
      [-0.55, top * 1.56],
      [-0.38, top * 1.61, gold],
      [-0.25, top * 1.61],
      [0, top * 1.63],
      [0, 0.57 * top],
      [-0.55, 0.57 * top],
    ],
    snow,
    48,
  )
  d.cyl(x, base + H, z, top * 0.63, h - H - base - 0.19, ink, 40)
  // An inlaid wind rose, echoing the embroidery of the sail
  d.cyl(x, h - 0.12, z, top * 1.511, 0.148, navy, 80)
  for (let i = 0; i < 36; i++) {
    let a = (tau * i) / 36
    const pt = (q, R, dy = 0) => polar(x, h + 0.055 + dy, z, top * R, a + (q * PI) / 36)
    let inner = i % 3 === 0 ? 0.27 : 0.45
    d.tri(pt(0, inner), pt(-1, 0.91), pt(0, 1.141), i % 3 ? snow : gold)
    d.tri(pt(0, inner), pt(0, 1.141), pt(1, 0.91), i % 3 ? teal : copper)
    d.tri(pt(-1, 0.91), pt(0, 1.141), pt(-1, 1.2), cream)
    d.tri(pt(1, 0.91), pt(0, 1.141), pt(1, 1.2), ivory)
    const p = pt(0, 1.324)
    d.box(p.x, p.y, p.z, 0.61, 0.061, 0.045, i % 3 === 0 ? snow : gold, a)
    const q = pt(0, 0.27)
    d.ball(q.x, q.y, q.z, 0.059, bulb(0.57, i % 3), 0.057, 0.057, 6, 4)
  }
  for (let R of [0.21, 0.38, 1.205, 1.44]) d.ring(x, h + 0.073, z, R * top, 0.032, gold)
  d.cyl(x, h + 0.086, z, 0.64, 0.08, teal, 27)

  d.ring(x, h + 0.12, z, top * 1.57, 0.076, gold)
  for (let j = 0; j < 9; j++) {
    const p = polar(x, h, z, top * 1.29, (tau * j) / 9)
    d.cyl(p.x, h, p.z, 0.074, 1.46, gold, 6, 0.02)
    d.ball(p.x, h + 1.46, p.z, 0.129, bulb(0.91, j % 3), 0.129, 0.129, 6, 4)
  }
  d.cyl(x, h, z, 0.073, r * 0.83, gold, 8, 0.018)
  d.ring(x, h + r * 0.47, z, r * 0.206, 0.052, gold, PI * 0.5, phase, 36)
  d.ball(x, h + r * 0.47, z, r * 0.053, bulb(1.2), r * 0.053, r * 0.053)
}
