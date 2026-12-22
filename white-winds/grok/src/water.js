import * as THREE from "three";

const VERT = /* glsl */ `
uniform float uTime;
uniform float uAmp;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vWave;

void gerstner(inout vec3 p, inout vec3 n, vec2 dir, float steep, float waveLen, float speed) {
  float k = 6.2831853 / waveLen;
  float c = sqrt(9.8 / k) * speed;
  vec2 d = normalize(dir);
  float f = k * (dot(d, p.xz) - c * uTime);
  float a = steep / k * uAmp;
  p.x += d.x * a * cos(f);
  p.z += d.y * a * cos(f);
  p.y += a * sin(f);
  n.x -= d.x * steep * cos(f);
  n.z -= d.y * steep * cos(f);
  n.y -= steep * sin(f);
}

void main() {
  vec3 p = position;
  vec3 n = vec3(0.0, 1.0, 0.0);
  gerstner(p, n, vec2(1.0, 0.25), 0.18, 18.0, 0.55);
  gerstner(p, n, vec2(-0.4, 1.0), 0.12, 11.0, 0.7);
  gerstner(p, n, vec2(0.7, -0.6), 0.08, 6.5, 0.9);
  gerstner(p, n, vec2(-0.2, -1.0), 0.05, 3.4, 1.1);
  vWave = p.y;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normalize(n));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vWave;
uniform vec3 uCamera;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uDark;
uniform float uRipple;
uniform float uTime;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(uCamera - vWorld);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 sky = mix(vec3(0.55, 0.74, 0.88), vec3(0.12, 0.16, 0.24), uDark);
  vec3 water = mix(uDeep, uShallow, clamp(vWave * 1.8 + 0.45, 0.0, 1.0));
  vec3 col = mix(water, sky, 0.06 + fres * 0.22);

  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 90.0);
  col += vec3(1.0, 0.95, 0.85) * spec * (0.55 + uRipple * 0.4) * (1.0 - uDark * 0.7);

  float sparkle = pow(max(dot(N, H), 0.0), 220.0);
  col += sparkle * 0.8;

  float dist = length(uCamera - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createWater() {
  const uniforms = {
    uTime: { value: 0 },
    uAmp: { value: 0.55 },
    uCamera: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0.05, 0.8, -0.6).normalize() },
    uDeep: { value: new THREE.Color("#0a2c4a") },
    uShallow: { value: new THREE.Color("#1f5f7c") },
    uFogColor: { value: new THREE.Color("#d7e3ec") },
    uFogNear: { value: 18 },
    uFogFar: { value: 160 },
    uDark: { value: 0 },
    uRipple: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 96, 96), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.receiveShadow = true;
  return { mesh, uniforms };
}

export function updateWater(water, t, camera, state) {
  water.uniforms.uTime.value = t;
  water.uniforms.uCamera.value.copy(camera.position);
  water.uniforms.uDark.value = state.dark;
  water.uniforms.uRipple.value = state.water;
  water.uniforms.uAmp.value = 0.35 + state.water * 0.55 + state.wind * 0.2;
  water.uniforms.uFogColor.value.set(state.fogColor);
  water.uniforms.uFogNear.value = Math.max(80, state.fogNear + 50);
  water.uniforms.uFogFar.value = state.fogFar + 120;
}
