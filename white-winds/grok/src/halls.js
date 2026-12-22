import * as THREE from "three";
import { TAU, hash } from "./math.js";
import { mosaicTexture } from "./textures.js";

export function createMosaicHall() {
  const group = new THREE.Group();
  group.position.set(0, 0, -220);

  const mosaic = mosaicTexture();
  mosaic.repeat.set(8, 8);
  const floorMat = new THREE.MeshStandardMaterial({ map: mosaic, roughness: 0.55, metalness: 0.08 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe7dcc8, roughness: 0.84 });
  const mosaicWall = new THREE.MeshStandardMaterial({ map: mosaic, roughness: 0.6 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 110), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(70, 110), wallMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 16;
  group.add(ceil);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 16, 110), mosaicWall);
    wall.position.set(side * 22, 8, 0);
    group.add(wall);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(44, 16, 1.2), mosaicWall);
  back.position.set(0, 8, -55);
  group.add(back);
  const front = new THREE.Mesh(new THREE.BoxGeometry(44, 16, 1.2), wallMat);
  front.position.set(0, 8, 55);
  group.add(front);

  const tiles = [];
  const tileGeo = new THREE.BoxGeometry(1.5, 0.08, 1.5);
  for (let i = 0; i < 80; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(hash(i) * 0.15 + 0.05, 0.45, 0.55),
      roughness: 0.4,
      emissive: 0x000000,
    });
    const tile = new THREE.Mesh(tileGeo, mat);
    const col = i % 8;
    const row = Math.floor(i / 8);
    tile.position.set((col - 3.5) * 2.1, 0.06, -40 + row * 8);
    group.add(tile);
    tiles.push(tile);
  }

  const stairMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.8 });
  const stairs = [];
  for (let i = 0; i < 36; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(8, 0.28, 1.15), stairMat);
    step.position.set(0, 0.2 + i * 0.28, 48 - i * 1.15);
    step.receiveShadow = true;
    group.add(step);
    stairs.push(step);
  }

  const colMat = wallMat;
  for (let i = 0; i < 14; i++) {
    const z = -40 + i * 7;
    for (const x of [-12, 12]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 16, 10), colMat);
      col.position.set(x, 8, z);
      group.add(col);
    }
  }

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b0,
    emissive: 0xffc978,
    emissiveIntensity: 0.4,
  });
  const lamps = [];
  for (let i = 0; i < 10; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampMat.clone());
    lamp.position.set((i % 2 === 0 ? -8 : 8), 12.5, -36 + i * 8);
    group.add(lamp);
    lamps.push(lamp);
  }

  group.userData = { tiles, stairs, lamps };
  return group;
}

export function updateMosaicHall(hall, t, energy, beat) {
  const { tiles, lamps } = hall.userData;
  for (let i = 0; i < tiles.length; i++) {
    const wave = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.35);
    const on = beat > 0.45 && (i + Math.floor(t * 3)) % 5 === 0;
    tiles[i].material.emissive.setRGB(on ? 0.45 : wave * 0.08 * energy, on ? 0.28 : 0.04, on ? 0.12 : 0.02);
    tiles[i].position.y = 0.06 + (on ? 0.08 : 0) + wave * 0.02 * energy;
  }
  for (let i = 0; i < lamps.length; i++) {
    lamps[i].material.emissiveIntensity = 0.25 + energy * 0.8 + (beat > 0.5 && i % 2 === Math.floor(t) % 2 ? 0.6 : 0);
  }
}

function glassMaterial(hue) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(hue, 0.16, 0.88),
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.78,
    emissive: new THREE.Color().setHSL(hue, 0.5, 0.35),
    emissiveIntensity: 0.22,
  });
}

export function createGlassHall() {
  const group = new THREE.Group();
  group.position.set(180, 0, 40);

  const stone = new THREE.MeshStandardMaterial({ color: 0x6d7d88, roughness: 0.35, metalness: 0.15 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 40), stone);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const cavern = new THREE.Mesh(
    new THREE.SphereGeometry(52, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x4d5d6a, roughness: 0.95, side: THREE.BackSide })
  );
  cavern.position.y = 10;
  cavern.scale.y = 0.55;
  group.add(cavern);

  const crystals = [];
  const dummyGeoStal = new THREE.ConeGeometry(0.55, 1, 7);
  for (let i = 0; i < 110; i++) {
    const h = 2.2 + hash(i * 1.7) * 7;
    const mesh = new THREE.Mesh(dummyGeoStal, glassMaterial(0.52 + hash(i) * 0.12));
    const a = hash(i * 2.2) * TAU;
    const r = 4 + hash(i * 3.3) * 34;
    const hanging = hash(i * 4.4) > 0.48;
    mesh.scale.set(0.6 + hash(i) * 0.8, h, 0.6 + hash(i + 2) * 0.8);
    if (hanging) {
      mesh.position.set(Math.cos(a) * r, 18 - h * 0.5, Math.sin(a) * r);
      mesh.rotation.x = Math.PI;
    } else {
      mesh.position.set(Math.cos(a) * r, h * 0.5, Math.sin(a) * r);
    }
    mesh.userData = { hanging, baseY: mesh.position.y, phase: hash(i * 8) * TAU, pitch: 200 + hash(i) * 1600 };
    group.add(mesh);
    crystals.push(mesh);
  }

  const panels = [];
  for (let i = 0; i < 16; i++) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 7 + hash(i) * 5, 1.6 + hash(i + 3) * 1.4),
      glassMaterial(0.55 + hash(i + 9) * 0.1)
    );
    const a = (i / 16) * TAU;
    panel.position.set(Math.cos(a) * 16, 10, Math.sin(a) * 16);
    panel.rotation.y = -a;
    panel.userData = { phase: i * 0.4, baseY: 10 };
    group.add(panel);
    panels.push(panel);
  }

  const tubes = [];
  for (let i = 0; i < 12; i++) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 8 + hash(i) * 6, 8, 1, true),
      glassMaterial(0.5 + hash(i + 4) * 0.15)
    );
    tube.position.set((hash(i) - 0.5) * 20, 9, (hash(i + 1) - 0.5) * 20);
    tube.userData = { phase: hash(i * 5) * TAU };
    group.add(tube);
    tubes.push(tube);
  }

  const lights = [];
  for (let i = 0; i < 5; i++) {
    const light = new THREE.PointLight(0xaad4ff, 0.0, 40, 2);
    light.position.set(Math.cos(i) * 22, 6 + i, Math.sin(i * 1.7) * 22);
    group.add(light);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xcfe8ff })
    );
    orb.position.copy(light.position);
    group.add(orb);
    lights.push({ light, orb });
  }

  // fog stair leading in
  const stairMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.75 });
  for (let i = 0; i < 28; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 1.05), stairMat);
    step.position.set(0, i * 0.22, 52 - i * 1.05);
    group.add(step);
  }

  group.userData = { crystals, panels, tubes, lights };
  return group;
}

export function strikeGlass(hall, pitch, strength) {
  const { crystals } = hall.userData;
  let best = crystals[0];
  let bestD = 1e9;
  for (const c of crystals) {
    const d = Math.abs(c.userData.pitch - pitch);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  best.userData.flash = Math.min(1.8, (best.userData.flash || 0) + 0.7 + strength * 0.4);
}

export function updateGlassHall(hall, t, state) {
  const { crystals, panels, tubes, lights } = hall.userData;
  const awaken = state.flute;
  for (const c of crystals) {
    c.userData.flash = (c.userData.flash || 0) * 0.92;
    const flash = c.userData.flash || 0;
    c.material.emissiveIntensity = 0.04 + flash * 1.4 + awaken * 0.25;
    const sway = Math.sin(t * 0.7 + c.userData.phase) * (0.02 + awaken * 0.08);
    c.rotation.z = sway;
    c.position.y = c.userData.baseY + Math.sin(t * 0.9 + c.userData.phase) * awaken * 0.15;
  }
  for (const p of panels) {
    p.rotation.z = Math.sin(t * 0.5 + p.userData.phase) * (0.03 + awaken * 0.12);
    p.material.emissiveIntensity = 0.05 + awaken * 0.3 + state.glass * 0.4;
  }
  for (const tube of tubes) {
    tube.rotation.z = Math.sin(t * 0.8 + tube.userData.phase) * awaken * 0.1;
    tube.material.emissiveIntensity = 0.04 + state.glass * 0.5;
  }
  for (let i = 0; i < lights.length; i++) {
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.6 + i));
    lights[i].light.intensity = (0.2 + awaken * 2.4) * pulse;
    lights[i].orb.scale.setScalar(0.8 + awaken * 0.6 * pulse);
  }
}
