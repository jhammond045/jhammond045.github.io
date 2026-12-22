// Timed events from analysis/analyze.py. Everything visual is a pure function of the music clock.
export const M = {};
export async function loadMusic() {
  const [j, b] = await Promise.all([fetch('assets/music.json').then(r => r.json()), fetch('assets/env.bin').then(r => r.arrayBuffer())]);
  Object.assign(M, j); M.bytes = new Uint8Array(b); M.idx = Object.fromEntries(j.env.names.map((n, i) => [n, i]));
  // the last gust still blows where the table ends: let it die down over three seconds
  const w = M.wind, n = w.amp.length, tail = 3 * w.fps; for (let i = 1; i <= tail; i++) { w.amp.push(w.amp[n - 1] * (1 - smooth(0, tail, i))); w.hz.push(w.hz[n - 1]); w.hz2.push(w.hz2[n - 1]); }
  // running integral of the wind so cloud drift can speed up with gusts and still be seekable
  const s = [0]; for (let i = 0; i < w.amp.length; i++) s.push(s[i] + w.amp[i] / w.fps); w.sum = s;
}
// envelope 0..1: level low mid air drums bass pluck pad voice
export function env(name, t) { const f = t * M.env.fps, n = M.env.frames, o = M.idx[name] * n; if (f < 0 || f >= n - 1) return 0; const i = f | 0, k = f - i; const a = M.bytes[o + i] * (1 - k) + M.bytes[o + i + 1] * k; return a / 255; }
// index of the last event at or before t (events start with their time)
export function last(list, t) { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m][0] <= t) a = m + 1; else b = m; } return a - 1; }
export const span = (list, t0, t1) => list.slice(last(list, t0) + 1, last(list, t1) + 1);
// sum of decaying hits
export function pulse(list, t, decay, val = e => 1, look = 6) { let s = 0; for (let i = last(list, t); i >= 0; i--) { const a = t - list[i][0]; if (a > decay * look) break; s += val(list[i]) * Math.exp(-a / decay); } return s; }
export function contour(c, t) { const f = (t - c.t0) * c.fps; const i = Math.floor(f); if (i < 0 || i >= c.midi.length - 1) return [0, 0]; const k = f - i, a = c.midi[i], b = c.midi[i + 1]; return [a && b ? a * (1 - k) + b * k : a || b, c.amp[i] * (1 - k) + c.amp[i + 1] * k]; }
export function windAt(t) { const w = M.wind, f = (t - w.t0) * w.fps; const i = Math.max(0, Math.min(w.amp.length - 1, Math.floor(f))); if (f < 0) return { amp: 0, sum: 0, hz: 1000, hz2: 500 }; return { amp: f > w.amp.length ? 0 : w.amp[i], sum: w.sum[i] + (w.sum[Math.min(i + 1, w.sum.length - 1)] - w.sum[i]) * Math.min(1, f - i), hz: w.hz[i], hz2: w.hz2[i] }; }

// ---- small maths ----
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k;
// keyframes [[t, value], ...] with smoothstep between them; value may be an array
export function key(t, K, ease = k => k * k * (3 - 2 * k)) { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; }
export const lin = k => k;
// C1 camera path through keys [t, pos, look, fov, roll]; comes to rest at both ends unless open
export function path(t, K, open = false) {
  const flat = k => [...k[1], ...k[2], k[3], k[4] ?? 0]; const n = K.length; if (n === 1) return flat(K[0]); let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++;
  const t0 = K[i][0], t1 = K[i + 1][0], h = t1 - t0, u = clamp((t - t0) / h), a = flat(K[i]), b = flat(K[i + 1]);
  const tan = j => { const c = flat(K[j]); if (j === 0 || j === n - 1) { if (!open) return c.map(() => 0); const p = flat(K[j ? j - 1 : 0]), q = flat(K[j ? j : 1]), d = K[j ? j : 1][0] - K[j ? j - 1 : 0][0]; return p.map((x, m) => (q[m] - x) / d); } const p = flat(K[j - 1]), q = flat(K[j + 1]), h0 = K[j][0] - K[j - 1][0], h1 = K[j + 1][0] - K[j][0]; return c.map((x, m) => ((x - p[m]) / h0 * h1 + (q[m] - x) / h1 * h0) / (h0 + h1)); };
  const m0 = tan(i), m1 = tan(i + 1), u2 = u * u, u3 = u2 * u; return a.map((x, m) => (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * m0[m] + (3 * u2 - 2 * u3) * b[m] + (u3 - u2) * h * m1[m]);
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
