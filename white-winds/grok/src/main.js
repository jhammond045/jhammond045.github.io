import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

import { createSky, updateSky } from "./sky.js";
import { createWater, updateWater } from "./water.js";
import { createTowers } from "./towers.js";
import {
  createBoat,
  createVillage,
  createFogField,
  updateFogField,
  createBirds,
  updateBirds,
} from "./landscape.js";
import { createMosaicHall, updateMosaicHall } from "./halls.js";
import { createGlassHall, updateGlassHall, strikeGlass } from "./halls.js";
import { stuccoTexture, fogSprite } from "./textures.js";
import { evaluate, windToneFlash, END_TIME, FADE_START } from "./timeline.js";
import { GLASS_HITS } from "./events.js";
import { clamp } from "./math.js";

const canvas = document.getElementById("view");
const music = document.getElementById("music");
const startEl = document.getElementById("start");
const fadeEl = document.getElementById("fade");
const debugEl = document.getElementById("debug");

const params = new URLSearchParams(location.search);
const startAt = Math.max(0, Number(params.get("t") || 0) || 0);
const debug = params.has("debug");
if (debug) debugEl.hidden = false;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog("#d7e3ec", 18, 150);
scene.background = new THREE.Color("#7eafd0");

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);
window.__whiteWinds = { renderer, scene, camera, music };
camera.position.set(0, 4.2, 46);

const hemi = new THREE.HemisphereLight(0xe7f3ff, 0xb7c4cc, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4de, 1.85);
sun.position.set(30, 80, -40);
sun.castShadow = false;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xb9d4ea, 0.35);
fill.position.set(-40, 20, 30);
scene.add(fill);

const sky = createSky();
scene.add(sky.mesh);

const water = createWater();
scene.add(water.mesh);

const stucco = stuccoTexture();
stucco.repeat.set(2, 6);
const towers = createTowers(stucco);
scene.add(towers.group);

const village = createVillage(stucco);
scene.add(village);

const boat = createBoat();
boat.position.set(-16, 0.05, 34);
boat.scale.setScalar(1.7);
scene.add(boat);

const fogField = createFogField(fogSprite());
scene.add(fogField);

const birds = createBirds();
scene.add(birds);

const mosaicHall = createMosaicHall();
scene.add(mosaicHall);

const glassHall = createGlassHall();
scene.add(glassHall);

const hallLight = new THREE.PointLight(0xffe2b0, 0, 50, 2);
hallLight.position.set(0, 10, -220);
scene.add(hallLight);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const vignette = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uFade: { value: 0 },
    uDark: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uFade;
    uniform float uDark;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= smoothstep(0.95, 0.35, d);
      c.rgb = mix(c.rgb, vec3(0.86, 0.90, 0.93), uFade);
      gl_FragColor = c;
    }
  `,
});
composer.addPass(vignette);

let score = null;
let running = false;
let lastGlass = -1;
let fps = 60;
let lastFrame = performance.now();

async function loadScore() {
  const res = await fetch("./src/score.json");
  score = await res.json();
}

function currentTime() {
  if (!running) return startAt;
  return Number.isFinite(music.currentTime) ? music.currentTime : startAt;
}

function applyStartSeek() {
  if (startAt > 0) {
    try {
      music.currentTime = startAt;
    } catch {
      /* metadata not ready */
    }
  }
}

async function begin() {
  applyStartSeek();
  try {
    await music.play();
    running = true;
    startEl.classList.add("hidden");
  } catch {
    startEl.classList.remove("hidden");
  }
}

startEl.addEventListener("click", () => {
  begin();
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (!running) {
      begin();
      return;
    }
    if (music.paused) music.play();
    else music.pause();
  }
});

music.addEventListener("ended", () => {
  music.pause();
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
window.addEventListener("resize", resize);

function updateWorld(state) {
  updateSky(sky, state.t, state);
  updateWater(water, state.t, camera, state);
  updateFogField(fogField, state.t, 0.35 + (1 - state.reveal) * 0.9 + state.fogStairs * 0.8);
  updateBirds(birds, state.t, state.birds);
  updateMosaicHall(mosaicHall, state.t, state.rms, state.perc);
  updateGlassHall(glassHall, state.t, state);

  const flash = windToneFlash(state.t);
  bloom.strength = 0.12 + state.eclipse * 0.16 + state.swell * 0.12 + flash * 0.14 + state.glassHit * 0.22 + state.flute * 0.1;
  renderer.toneMappingExposure = 1.18 - state.dark * 0.42 + state.lighten * 0.04 - state.glassHall * 0.12;

  if (scene.fog) {
    scene.fog.color.set(state.fogColor);
    scene.fog.near = state.fogNear;
    scene.fog.far = state.fogFar;
  }
  scene.background.set(state.fogColor);

  hemi.intensity = 0.9 - state.dark * 0.65;
  sun.intensity = 1.4 - state.dark * 1.15 + state.swell * 0.2;
  fill.intensity = 0.35 - state.dark * 0.2;
  hallLight.intensity = state.mosaic * (1.2 + state.rms);

  towers.material.emissive = towers.material.emissive || new THREE.Color(0x000000);
  towers.material.emissive.setRGB(0.15 * state.towerGlow, 0.16 * state.towerGlow, 0.18 * state.towerGlow);
  towers.group.visible = state.glassHall < 0.85 && state.mosaic < 0.9;
  village.visible = towers.group.visible;
  water.mesh.visible = state.mosaic < 0.5 && state.glassHall < 0.5;
  boat.visible = state.boat > 0.15 && water.mesh.visible;
  fogField.visible = water.mesh.visible || state.fogStairs > 0.2;

  boat.position.x = -18 + Math.sin(state.t * 0.07) * 3;
  boat.position.z = 28 + Math.cos(state.t * 0.05) * 2;
  boat.position.y = 0.08 + Math.sin(state.t * 1.3) * 0.06 + state.water * 0.04;
  boat.rotation.y = 0.4 + Math.sin(state.t * 0.07) * 0.15;
  boat.rotation.z = Math.sin(state.t * 1.1) * 0.03;
  boat.userData.sail.rotation.y = 0.2 + Math.sin(state.t * 0.4) * 0.08;

  mosaicHall.visible = state.mosaic > 0.05 || (state.t > 250 && state.t < 400);
  glassHall.visible = state.t > 390;

  camera.position.copy(state.camPos);
  camera.lookAt(state.camLook);
  camera.fov = 58 - state.dark * 6 + state.glassHall * 4;
  camera.updateProjectionMatrix();

  // glass strikes
  if (state.t >= 412) {
    for (const hit of GLASS_HITS) {
      if (hit > lastGlass && hit <= state.t) {
        strikeGlass(glassHall, 400 + (hit * 17) % 1400, 1);
        lastGlass = hit;
      }
    }
    if (state.t + 0.05 < lastGlass) lastGlass = state.t - 0.01;
  }

  fadeEl.style.opacity = String(state.fade);
  vignette.uniforms.uFade.value = state.fade * 0.35;
  music.volume = clamp(1 - state.fade);

  if (state.t >= END_TIME - 0.05 && !music.paused) {
    music.pause();
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  fps = fps * 0.9 + (1 / Math.max(dt, 1e-3)) * 0.1;

  if (!score) return;
  const t = currentTime();
  const state = evaluate(t, score, towers.towers);
  updateWorld(state);
  composer.render();

  if (debug) {
    debugEl.textContent = `t=${t.toFixed(2)}  fps=${fps.toFixed(0)}\nreveal=${state.reveal.toFixed(2)} dark=${state.dark.toFixed(2)} glass=${state.glassHall.toFixed(2)}\nrms=${state.rms.toFixed(2)} harp=${state.harp.toFixed(2)} flute=${state.flute.toFixed(2)}`;
  }
}

function onMeta() {
  applyStartSeek();
}
music.addEventListener("loadedmetadata", onMeta);

await loadScore();
applyStartSeek();
requestAnimationFrame(frame);

// Try to start immediately; fall back to the start screen if the browser blocks sound.
begin();
