import * as THREE from "three";

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = normalize(world.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;

uniform float uTime;
uniform float uEclipse;
uniform float uDark;
uniform float uLighten;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uEarthDir;
uniform float uSunSize;
uniform float uMoonSize;
uniform float uEarthSize;
uniform float uStar;
uniform float uHaze;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.07 + 13.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;

  vec3 zenith = mix(vec3(0.12, 0.38, 0.78), vec3(0.03, 0.06, 0.14), uDark);
  vec3 horizon = mix(vec3(0.42, 0.66, 0.88), vec3(0.14, 0.18, 0.28), uDark);
  vec3 ground = mix(vec3(0.86, 0.90, 0.93), vec3(0.10, 0.12, 0.16), uDark);
  vec3 col = mix(horizon, zenith, smoothstep(-0.02, 0.72, h));
  col = mix(ground, col, smoothstep(-0.18, 0.04, h));

  float clouds = fbm(dir * 3.4 + vec3(uTime * 0.007, 0.0, uTime * 0.004));
  float cloudMask = smoothstep(0.48, 0.78, clouds) * smoothstep(-0.05, 0.25, h) * (1.0 - uDark * 0.7);
  col = mix(col, vec3(0.93, 0.96, 0.98), cloudMask * 0.35);

  float sunDot = max(dot(dir, uSunDir), 0.0);
  float moonDot = dot(dir, uMoonDir);
  float earthDot = dot(dir, uEarthDir);

  float sunDisk = smoothstep(uSunSize, uSunSize * 0.86, acos(clamp(sunDot, -1.0, 1.0)));
  float moonDisk = smoothstep(uMoonSize, uMoonSize * 0.9, acos(clamp(moonDot, -1.0, 1.0)));
  float earthAng = acos(clamp(earthDot, -1.0, 1.0));
  float earthDisk = smoothstep(uEarthSize, uEarthSize * 0.9, earthAng);

  float corona = pow(sunDot, 220.0) * 1.2 + pow(sunDot, 22.0) * 0.22 + pow(sunDot, 5.0) * 0.08;
  corona *= mix(1.0, 2.4, uEclipse) * mix(1.0, 0.15, uDark * (1.0 - uEclipse));

  vec3 sunCol = vec3(1.0, 0.93, 0.78);
  col += sunCol * corona * (1.0 - moonDisk * 0.85) * (1.0 - earthDisk * 0.7);

  vec3 sunSurface = sunCol * (0.72 + 0.12 * fbm(dir * 40.0));
  col = mix(col, sunSurface, sunDisk * (1.0 - moonDisk) * (1.0 - earthDisk));

  // Moon: charcoal disk with faint limb
  vec3 moonCol = vec3(0.07, 0.08, 0.1) + vec3(0.12) * pow(1.0 - moonDisk, 2.0);
  col = mix(col, moonCol, moonDisk);

  // Earth: blue marble with a thin atmosphere
  if (earthDisk > 0.001) {
    vec3 n = normalize(dir);
    float continents = fbm(n * 7.0 + vec3(2.0, 0.4, 1.1));
    vec3 ocean = vec3(0.12, 0.32, 0.58);
    vec3 land = vec3(0.28, 0.46, 0.30);
    vec3 ice = vec3(0.82, 0.88, 0.92);
    vec3 earthCol = mix(ocean, land, smoothstep(0.52, 0.62, continents));
    earthCol = mix(earthCol, ice, smoothstep(0.72, 0.86, abs(n.y) + continents * 0.1));
    float night = smoothstep(0.1, -0.2, dot(n, uSunDir));
    earthCol *= mix(1.0, 0.18, night);
    earthCol += vec3(0.35, 0.55, 0.9) * pow(1.0 - earthDisk, 3.0) * 0.8;
    col = mix(col, earthCol, earthDisk);
  }

  float atmosphere = pow(1.0 - earthDisk, 8.0) * smoothstep(uEarthSize * 1.35, uEarthSize, earthAng);
  col += vec3(0.4, 0.65, 1.0) * atmosphere * 0.45 * (1.0 - uDark * 0.3);

  // Stars
  vec3 starGrid = floor(dir * 420.0);
  float starNoise = hash(starGrid);
  float stars = smoothstep(0.9975, 0.9994, starNoise);
  stars *= uStar * smoothstep(0.02, 0.28, h);
  col += vec3(0.9, 0.93, 1.0) * stars * (0.55 + 0.45 * hash(starGrid + 3.1));

  // Horizon haze / white winds
  float haze = smoothstep(0.16, -0.08, h) * uHaze * 0.7;
  col = mix(col, mix(vec3(0.90, 0.94, 0.97), vec3(0.55, 0.62, 0.72), uDark), haze);

  col = mix(col, col * vec3(1.05, 1.02, 0.96), uLighten * 0.25);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSky() {
  const uniforms = {
    uTime: { value: 0 },
    uEclipse: { value: 0 },
    uDark: { value: 0 },
    uLighten: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.05, 0.78, -0.62).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.18, 0.8, -0.55).normalize() },
    uEarthDir: { value: new THREE.Vector3(0.22, 0.74, -0.62).normalize() },
    uSunSize: { value: 0.105 },
    uMoonSize: { value: 0.112 },
    uEarthSize: { value: 0.168 },
    uStar: { value: 0 },
    uHaze: { value: 0.55 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const sunBody = new THREE.Mesh(
    new THREE.SphereGeometry(18, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, fog: false })
  );
  const moonBody = new THREE.Mesh(
    new THREE.SphereGeometry(16.5, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x1a1d22, fog: false })
  );
  const earthBody = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x3d7eb5, fog: false })
  );
  const group = new THREE.Group();
  group.add(mesh, sunBody, moonBody, earthBody);
  return { mesh: group, uniforms, sunBody, moonBody, earthBody };
}

export function updateSky(sky, t, state) {
  const u = sky.uniforms;
  u.uTime.value = t;
  u.uEclipse.value = state.eclipse;
  u.uDark.value = state.dark;
  u.uLighten.value = state.lighten;
  u.uStar.value = state.stars;
  u.uHaze.value = state.haze;

  // Dual transit: moon leads, Earth follows, both cross the sun.
  const sun = new THREE.Vector3(0.01, 0.86, -0.5).normalize();
  const moonTravel = THREE.MathUtils.clamp((t - 2.0) / 34.0, 0, 1.2);
  const earthTravel = THREE.MathUtils.clamp((t - 6.0) / 36.0, 0, 1.2);
  const moon = sun.clone().add(new THREE.Vector3(-0.2 + moonTravel * 0.38, 0.02 - moonTravel * 0.015, 0.015)).normalize();
  const earth = sun.clone().add(new THREE.Vector3(-0.32 + earthTravel * 0.46, -0.04 + earthTravel * 0.025, -0.01)).normalize();
  u.uSunDir.value.copy(sun);
  u.uMoonDir.value.copy(moon);
  u.uEarthDir.value.copy(earth);

  if (sky.sunBody) {
    sky.sunBody.position.copy(sun).multiplyScalar(220);
    sky.moonBody.position.copy(moon).multiplyScalar(200);
    sky.earthBody.position.copy(earth).multiplyScalar(210);
    sky.sunBody.visible = state.dark < 0.98;
    sky.moonBody.visible = t < 50;
    sky.earthBody.visible = t < 52;
  }
}
