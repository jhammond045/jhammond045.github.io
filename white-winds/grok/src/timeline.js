import * as THREE from "three";
import { clamp, lerp, smoother, sampleScore, pulse, envelope } from "./math.js";
import {
  END_TIME,
  FADE_START,
  HARP_CLIMBS,
  WATER_LAPS,
  WIND_TONES,
  SWELLS,
  GLASS_HITS,
  FLUTE_START,
  TRACK2,
  TRACK3,
  MOSAIC_SHIFT,
  TRACK2_OUTRO,
} from "./events.js";
import { spiralCamera } from "./towers.js";

const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

function keyLerp(t, keys) {
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1];
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t < t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const u = smoother(a.t, b.t, t);
  return {
    px: lerp(a.px, b.px, u),
    py: lerp(a.py, b.py, u),
    pz: lerp(a.pz, b.pz, u),
    lx: lerp(a.lx, b.lx, u),
    ly: lerp(a.ly, b.ly, u),
    lz: lerp(a.lz, b.lz, u),
  };
}

const LANDSCAPE_KEYS = [
  { t: 0, px: 26.0, py: 5.0, pz: 18, lx: 4.0, ly: 78, lz: -42 },
  { t: 10, px: 26.5, py: 5.1, pz: 18, lx: 3.0, ly: 80, lz: -44 },
  { t: 25, px: 25.5, py: 5.2, pz: 18, lx: 2.0, ly: 82, lz: -44 },
  { t: 33, px: 24.0, py: 5.4, pz: 20, lx: 2.0, ly: 70, lz: -30 },
  { t: 42, px: 16.0, py: 5.2, pz: 36, lx: 1.0, ly: 42, lz: -8 },
  { t: 52, px: -3.0, py: 5.4, pz: 54, lx: 0.4, ly: 26, lz: -2 },
  { t: 64, px: 4.0, py: 6.2, pz: 62, lx: 0.6, ly: 18, lz: -2 },
  { t: 78, px: 14.0, py: 6.4, pz: 56, lx: 1.4, ly: 20, lz: -2 },
  { t: 92, px: 20.0, py: 3.8, pz: 42, lx: 2.0, ly: 26, lz: -3 },
  { t: 108, px: 8.0, py: 3.6, pz: 30, lx: 0.8, ly: 14, lz: -2 },
];

export function evaluate(t, score, towers) {
  t = clamp(t, 0, END_TIME);
  const rms = sampleScore(score, "rms", t);
  const bass = sampleScore(score, "bass", t);
  const harp = sampleScore(score, "harp", t);
  const air = sampleScore(score, "air", t);
  const glassBand = sampleScore(score, "glass", t);
  const onset = sampleScore(score, "onset", t);
  const perc = sampleScore(score, "perc", t);

  const eclipse = smoother(4.2, 24.5, t) * (1 - smoother(30, 46, t));
  const dark = smoother(16, 26.2, t) * (1 - smoother(29, 48, t));
  const lighten = smoother(30, 52, t);
  const stars = smoother(18, 26, t) * (1 - smoother(32, 46, t));
  const wind = smoother(4.3, 8, t) * (1 - smoother(24, 30, t)) + rms * 0.15;

  let water = 0;
  for (const lap of WATER_LAPS) water += pulse(t, lap, 0.55);
  water = clamp(water + (t > 48 && t < 78 ? 0.25 + air * 0.3 : 0));

  let climb = 0;
  for (const c of HARP_CLIMBS) {
    if (t >= c.notes[0] - 0.05 && t <= c.notes[c.notes.length - 1] + 0.8) {
      climb = clamp((t - c.notes[0]) / (c.notes[c.notes.length - 1] - c.notes[0] + 0.001));
    }
  }

  let swell = 0;
  for (const s of SWELLS) swell = Math.max(swell, pulse(t, s, 1.8));

  let glassHit = 0;
  for (const g of GLASS_HITS) glassHit = Math.max(glassHit, pulse(t, g, 0.22));

  const flute = smoother(FLUTE_START, FLUTE_START + 8, t);
  const reveal = smoother(46, 70, t);
  const landscape = 1 - smoother(TRACK3 - 8, TRACK3 + 10, t);
  const stairs = smoother(TRACK2, TRACK2 + 10, t) * (1 - smoother(MOSAIC_SHIFT - 6, MOSAIC_SHIFT + 4, t));
  const mosaic = smoother(MOSAIC_SHIFT, MOSAIC_SHIFT + 8, t) * (1 - smoother(TRACK2_OUTRO, TRACK3 - 4, t));
  const fogStairs = smoother(TRACK2_OUTRO, TRACK3, t) * (1 - smoother(TRACK3 + 8, TRACK3 + 22, t));
  const glassHall = smoother(TRACK3 + 10, TRACK3 + 26, t);
  const haze = lerp(0.7, 0.25, reveal) + fogStairs * 0.7 + glassHall * 0.15;
  const fade = smoother(FADE_START, END_TIME, t);

  let fogNear = lerp(70, 90, reveal) - fogStairs * 20;
  let fogFar = lerp(280, 360, reveal) - dark * 18 - fogStairs * 40;
  let fogColor = dark > 0.4 ? "#6d7c8c" : "#d5e2eb";
  if (mosaic > 0.4) {
    fogNear = 50;
    fogFar = 140;
    fogColor = "#cfc6b6";
  }
  if (glassHall > 0.35) {
    fogNear = 8;
    fogFar = 42;
    fogColor = "#7f93a3";
  }

  // Camera
  if (t < TRACK2) {
    const k = keyLerp(t, LANDSCAPE_KEYS);
    camPos.set(k.px, k.py, k.pz);
    camLook.set(k.lx, k.ly, k.lz);
  } else if (t < MOSAIC_SHIFT) {
    const u = smoother(TRACK2, MOSAIC_SHIFT, t);
    spiralCamera(towers[1], u, camPos, camLook);
    camPos.y += 1.3;
  } else if (t < TRACK2_OUTRO) {
    const u = smoother(MOSAIC_SHIFT, TRACK2_OUTRO, t);
    camPos.set(lerp(-1.2, 1.2, u), 1.7 + Math.sin(u * 8) * 0.08, lerp(-168, -255, u));
    camLook.set(0, 2.6, camPos.z - 16);
  } else if (t < TRACK3 + 22) {
    const u = smoother(TRACK2_OUTRO, TRACK3 + 22, t);
    camPos.set(180, lerp(1.4, 3.2, u), lerp(96, 58, u));
    camLook.set(180, lerp(2.2, 8, u), lerp(80, 40, u));
  } else {
    const u = smoother(TRACK3 + 22, END_TIME, t);
    const a = u * 1.4 + t * 0.015;
    camPos.set(180 + Math.cos(a) * 14, 4.2 + Math.sin(t * 0.2) * 0.3, 40 + Math.sin(a) * 14);
    camLook.set(180, 8 + flute * 2, 40);
  }

  // gentle handheld
  camPos.x += Math.sin(t * 0.23) * 0.08;
  camPos.y += Math.sin(t * 0.31) * 0.05;

  return {
    t,
    rms,
    bass,
    harp,
    air,
    glass: glassBand,
    onset,
    perc,
    eclipse,
    dark,
    lighten,
    stars,
    wind,
    water,
    climb,
    swell,
    glassHit,
    flute,
    reveal,
    landscape,
    stairs,
    mosaic,
    fogStairs,
    glassHall,
    haze,
    fade,
    fogNear,
    fogFar,
    fogColor,
    camPos: camPos.clone(),
    camLook: camLook.clone(),
    boat: reveal,
    birds: reveal * landscape,
    towerGlow: climb * 0.8 + swell * 0.5 + harp * 0.2,
  };
}

export function windToneFlash(t) {
  let v = 0;
  for (const w of WIND_TONES) v = Math.max(v, pulse(t, w, 0.4));
  return v;
}

export { END_TIME, FADE_START };
