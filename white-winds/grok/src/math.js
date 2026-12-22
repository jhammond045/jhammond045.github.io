export const TAU = Math.PI * 2;

export function clamp(x, a = 0, b = 1) {
  return Math.max(a, Math.min(b, x));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function smoother(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function invLerp(a, b, v) {
  return (v - a) / (b - a);
}

export function mix3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function pulse(t, at, width = 0.18) {
  const d = Math.abs(t - at);
  if (d > width) return 0;
  const u = 1 - d / width;
  return u * u;
}

export function envelope(t, start, attack, hold, release) {
  if (t < start) return 0;
  const a = start + attack;
  const h = a + hold;
  const r = h + release;
  if (t < a) return smoother(start, a, t);
  if (t < h) return 1;
  if (t < r) return 1 - smoother(h, r, t);
  return 0;
}

export function sampleScore(score, key, t) {
  const arr = score[key];
  const x = t * score.hz;
  const i = Math.floor(x);
  const f = x - i;
  const a = arr[Math.max(0, Math.min(arr.length - 1, i))];
  const b = arr[Math.max(0, Math.min(arr.length - 1, i + 1))];
  return a + (b - a) * f;
}

export function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
