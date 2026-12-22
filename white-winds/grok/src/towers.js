import * as THREE from "three";
import { TAU } from "./math.js";

function stuccoMaterial(map) {
  return new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0xd8d2c8,
    emissiveIntensity: 0.45,
    side: THREE.DoubleSide,
  });
}

function addInstanced(geo, mat, matrices) {
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function spiralRamp(radius0, radius1, y0, y1, turns, width, thick, mat) {
  const steps = Math.max(96, Math.floor(turns * 32));
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = THREE.MathUtils.lerp(y0, y1, t);
    const r = THREE.MathUtils.lerp(radius0, radius1, t);
    const a = t * turns * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const inner = r;
    const outer = r + width;
    positions.push(
      c * inner, y, s * inner,
      c * outer, y, s * outer,
      c * inner, y - thick, s * inner,
      c * outer, y - thick, s * outer,
      c * outer, y + 0.55, s * outer,
      c * outer, y, s * outer
    );
    uvs.push(0, t * 10, 1, t * 10, 0, t * 10, 1, t * 10, 1, t * 10, 1, t * 10);
    if (i < steps) {
      const b = i * 6;
      const n = b + 6;
      indices.push(b, b + 1, n, b + 1, n + 1, n);
      indices.push(b + 2, n + 2, b + 3, b + 3, n + 2, n + 3);
      indices.push(b + 1, b + 3, n + 1, b + 3, n + 3, n + 1);
      indices.push(b + 4, n + 4, b + 5, b + 5, n + 4, n + 5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.material.side = THREE.DoubleSide;
  return mesh;
}

export function createTower({ x, z, height, baseR, topR, turns, material }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const floors = Math.max(16, Math.round(height / 4.8));
  const cols = 8;
  const colGeo = new THREE.CylinderGeometry(0.26, 0.32, 1, 7);
  const ringGeo = new THREE.RingGeometry(0.78, 1.0, 22);
  const colM = [];
  const ringM = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < floors; i++) {
    const t = i / (floors - 1);
    const y = 1.8 + t * (height - 7);
    const r = THREE.MathUtils.lerp(baseR, topR, Math.pow(t, 0.9));
    const h = 4.4;
    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * TAU + 0.2;
      dummy.position.set(Math.cos(a) * r, y + h * 0.5, Math.sin(a) * r);
      dummy.scale.set(1.15, h, 1.15);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      colM.push(dummy.matrix.clone());
    }
    dummy.position.set(0, y + h, 0);
    dummy.scale.set(r + 1.15, r + 1.15, 1);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    ringM.push(dummy.matrix.clone());
  }

  group.add(addInstanced(colGeo, material, colM));
  const rings = addInstanced(ringGeo, material, ringM);
  rings.material = material;
  group.add(rings);
  group.add(spiralRamp(baseR + 0.35, topR + 0.45, 1.5, height - 5, turns, 1.85, 0.2, material));

  const crown = new THREE.Mesh(new THREE.TorusGeometry(topR + 0.3, 0.18, 6, 18), material);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = height - 1.6;
  group.add(crown);

  group.userData.height = height;
  group.userData.baseR = baseR;
  return group;
}

export function createTowers(stuccoMap) {
  const material = stuccoMaterial(stuccoMap);
  const group = new THREE.Group();
  const specs = [
    { x: -12.4, z: 1.6, height: 76, baseR: 6.8, topR: 2.7, turns: 6.8 },
    { x: 0.4, z: -2.8, height: 94, baseR: 7.6, topR: 2.9, turns: 8.0 },
    { x: 12.8, z: 2.4, height: 84, baseR: 7.1, topR: 2.8, turns: 7.3 },
  ];
  const towers = specs.map((s) => {
    const t = createTower({ ...s, material });
    group.add(t);
    return t;
  });

  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(22, 25, 0.9, 28), material);
  plaza.position.y = 0.1;
  group.add(plaza);

  return { group, towers, material };
}

export function spiralCamera(tower, u, outPos, outLook) {
  const h = tower.userData.height;
  const r = THREE.MathUtils.lerp(tower.userData.baseR + 2.8, 4.6, u);
  const turns = 7.4;
  const a = u * turns * TAU + 0.4;
  const y = 2.6 + u * (h - 12);
  const wp = tower.localToWorld(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  const look = tower.localToWorld(
    new THREE.Vector3(Math.cos(a + 0.48) * (r - 1.5), y + 1.8, Math.sin(a + 0.48) * (r - 1.5))
  );
  outPos.copy(wp);
  outLook.copy(look);
}
