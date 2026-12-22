import * as THREE from "three";
import { TAU, hash } from "./math.js";
import { terracottaTexture } from "./textures.js";

export function createBoat(stucco) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.55, metalness: 0.04 });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12, 0, TAU, 0, Math.PI / 2), hullMat);
  hull.scale.set(3.4, 0.7, 1.2);
  hull.rotation.x = Math.PI;
  hull.position.y = 0.15;
  g.add(hull);

  const deck = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), hullMat);
  deck.rotation.x = -Math.PI / 2;
  deck.scale.set(2.5, 1, 1);
  deck.position.y = 0.16;
  g.add(deck);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.2, 6), hullMat);
  mast.position.y = 3.2;
  g.add(mast);

  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), sailMat);
  sail.position.set(0.2, 3.3, 0);
  sail.rotation.y = 0.2;
  g.add(sail);

  const sail2 = sail.clone();
  sail2.scale.set(0.7, 0.7, 1);
  sail2.position.set(-1.1, 2.6, 0.1);
  g.add(sail2);

  g.userData.sail = sail;
  return g;
}

export function createVillage(stuccoMap) {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({
    color: 0xf1ece3,
    map: stuccoMap,
    roughness: 0.88,
  });
  const terra = new THREE.MeshStandardMaterial({
    map: terracottaTexture(),
    roughness: 0.9,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc46a48, roughness: 0.8 });

  for (let i = 0; i < 28; i++) {
    const a = hash(i * 3.1) * TAU;
    const r = 48 + hash(i * 7.7) * 70;
    const w = 3 + hash(i * 2.2) * 5;
    const d = 3 + hash(i * 4.4) * 4;
    const h = 2.4 + hash(i * 5.5) * 4.5;
    const mat = hash(i * 9.1) > 0.55 ? terra : white;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(Math.cos(a) * r, h * 0.5 - 0.2, Math.sin(a) * r);
    b.rotation.y = hash(i) * TAU;
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
    if (hash(i * 1.7) > 0.4) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.4, 4), roofMat);
      roof.position.copy(b.position);
      roof.position.y = h + 0.4;
      roof.rotation.y = b.rotation.y + Math.PI / 4;
      group.add(roof);
    }
  }

  // distant low islands
  const islandMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.95 });
  for (let i = 0; i < 6; i++) {
    const island = new THREE.Mesh(new THREE.SphereGeometry(10 + hash(i) * 8, 12, 8), islandMat);
    island.scale.y = 0.18;
    const a = hash(i + 20) * TAU;
    island.position.set(Math.cos(a) * (120 + i * 18), -0.6, Math.sin(a) * (120 + i * 18));
    group.add(island);
  }
  return group;
}

export function createFogField(sprite) {
  const group = new THREE.Group();
  const mat = new THREE.SpriteMaterial({
    map: sprite,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    fog: false,
  });
  const sprites = [];
  for (let i = 0; i < 48; i++) {
    const s = new THREE.Sprite(mat.clone());
    const a = hash(i * 1.3) * TAU;
    const r = 8 + hash(i * 2.8) * 90;
    s.position.set(Math.cos(a) * r, 0.6 + hash(i * 4.1) * 4.5, Math.sin(a) * r);
    const sc = 18 + hash(i * 6.6) * 32;
    s.scale.set(sc, sc * 0.55, 1);
    s.material.opacity = 0.18 + hash(i * 8.2) * 0.35;
    group.add(s);
    sprites.push(s);
  }
  group.userData.sprites = sprites;
  return group;
}

export function updateFogField(field, t, density) {
  const sprites = field.userData.sprites;
  for (let i = 0; i < sprites.length; i++) {
    const s = sprites[i];
    s.position.x += Math.sin(t * 0.07 + i) * 0.01;
    s.position.z += Math.cos(t * 0.05 + i * 0.7) * 0.01;
    s.material.opacity = (0.12 + (i % 7) * 0.03) * density;
  }
}

export function createBirds() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xf4f7fa });
  const birds = [];
  for (let i = 0; i < 11; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 5), mat);
    body.rotation.z = Math.PI / 2;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.16), mat);
    wingL.position.x = -0.1;
    const wingR = wingL.clone();
    wingR.position.x = 0.1;
    b.add(body, wingL, wingR);
    b.userData = { wingL, wingR, phase: hash(i) * TAU, radius: 18 + i * 2.4, speed: 0.12 + hash(i + 3) * 0.08, y: 16 + i * 1.3 };
    group.add(b);
    birds.push(b);
  }
  group.userData.birds = birds;
  return group;
}

export function updateBirds(group, t, show) {
  group.visible = show > 0.05;
  for (const b of group.userData.birds) {
    const u = b.userData;
    const a = t * u.speed + u.phase;
    b.position.set(Math.cos(a) * u.radius, u.y + Math.sin(t * 0.7 + u.phase) * 0.6, Math.sin(a) * u.radius);
    b.rotation.y = -a;
    const flap = Math.sin(t * 8 + u.phase) * 0.5;
    u.wingL.rotation.z = flap;
    u.wingR.rotation.z = -flap;
  }
}
