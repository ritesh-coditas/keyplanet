// The planet: sleeping keycap terrain, the typing road, and everything that grows.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FINGERS, fingerOf } from './typing.js';

export const RADIUS = 12;
export const LAP = 100;                 // road keys around the planet
export const STEP = (Math.PI * 2) / LAP;
export const LEAD = 2.2;                // how many keys ahead of the rider the next key sits

const DEG = Math.PI / 180;
// Band across the planet for each finger: left hand left of the road, right hand right.
const BANDS = [
  [-80, -58], [-58, -41], [-41, -24], [-24, -5],
  [5, 24], [24, 41], [41, 58], [58, 80],
].map(([from, to]) => [from * DEG, to * DEG]);
const GROUND = ['#eef6ff', '#e8883a', '#3f8cf0', '#2f9e55', '#93cf48', '#d9a679', '#f2cd75', '#a678e0'];

// psi = angle away from the road, phi = angle along the road.
function direction(psi, phi) {
  return new THREE.Vector3(Math.sin(psi), Math.cos(psi) * Math.cos(phi), Math.cos(psi) * Math.sin(phi));
}

function surfaceQuaternion(psi, phi) {
  const up = direction(psi, phi);
  const forward = new THREE.Vector3(0, -Math.sin(phi), Math.cos(phi));
  const right = new THREE.Vector3().crossVectors(up, forward).normalize();
  const basis = new THREE.Matrix4().makeBasis(right, up, forward);
  return new THREE.Quaternion().setFromRotationMatrix(basis);
}

// ---------- low poly props ----------
function part(geometry, color, x = 0, y = 0, z = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

const cylinder = (top, bottom, height, sides = 6) => new THREE.CylinderGeometry(top, bottom, height, sides);
const cone = (radius, height, sides = 7) => new THREE.ConeGeometry(radius, height, sides);
const ball = (radius, detail = 0) => new THREE.IcosahedronGeometry(radius, detail);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function propGeometries() {
  return [
    // snowy pine
    [part(cylinder(0.06, 0.08, 0.3), '#7a5236', 0, 0.15), part(cone(0.34, 0.6), '#3f8f7a', 0, 0.55),
      part(cone(0.26, 0.45), '#cfeaf2', 0, 0.86)],
    // autumn tree
    [part(cylinder(0.06, 0.09, 0.45), '#6d4530', 0, 0.22), part(ball(0.34), '#ff7f32', 0, 0.7),
      part(ball(0.22), '#ffb13b', 0.2, 0.55, 0.1)],
    // sailboat
    [part(box(0.42, 0.12, 0.2), '#f4e3c1', 0, 0.08), part(cylinder(0.015, 0.015, 0.55), '#6d4530', 0, 0.4),
      part(cone(0.18, 0.44, 3), '#ffffff', 0.04, 0.45)],
    // palm
    [part(cylinder(0.05, 0.09, 0.8), '#9a6b3f', 0, 0.4), part(cone(0.42, 0.16, 6), '#1f8f4c', 0, 0.86),
      part(cone(0.3, 0.16, 5), '#46c26a', 0, 0.98), part(ball(0.07), '#8a5a2b', 0.08, 0.76)],
    // flowers
    [-0.16, 0.02, 0.18].flatMap((x, i) => [
      part(cylinder(0.012, 0.012, 0.2, 4), '#3d8b3d', x, 0.1, (i - 1) * 0.14),
      part(ball(0.075), ['#ff6fae', '#fff36b', '#ffffff'][i], x, 0.23, (i - 1) * 0.14),
    ]),
    // house
    [part(box(0.42, 0.34, 0.36), '#fff1da', 0, 0.17), part(cone(0.38, 0.28, 4).rotateY(Math.PI / 4), '#e0524f', 0, 0.48),
      part(box(0.1, 0.16, 0.02), '#7a4b32', 0, 0.09, 0.19), part(box(0.07, 0.18, 0.07), '#b9685a', 0.12, 0.52)],
    // cactus
    [part(cylinder(0.09, 0.1, 0.7), '#4fa45c', 0, 0.35), part(cylinder(0.05, 0.05, 0.24), '#4fa45c', 0.17, 0.5),
      part(box(0.14, 0.08, 0.08), '#4fa45c', 0.1, 0.4), part(ball(0.06), '#ff6fae', 0, 0.74)],
    // crystal
    [part(cone(0.14, 0.75, 5), '#d7a6ff', 0, 0.38), part(cone(0.1, 0.45, 5), '#8ff0ff', 0.17, 0.22),
      part(cone(0.08, 0.34, 5), '#ff9ee5', -0.15, 0.17)],
  ].map((parts) => mergeGeometries(parts));
}

const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export class Planet {
  constructor(scene) {
    this.spin = new THREE.Group();      // slow turn seen from space
    this.group = new THREE.Group();     // rolls under the bicycle
    this.spin.add(this.group);
    scene.add(this.spin);
    this.time = 0;

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(RADIUS - 0.28, 5),
      new THREE.MeshStandardMaterial({ color: '#4a4458', roughness: 1 }),
    );
    this.group.add(core);
    this.core = core;

    this.buildTiles();
    this.buildProps();
    this.buildRoad();
  }

  buildTiles() {
    const tiles = [];
    for (let row = -24; row <= 24; row++) {
      const psi = row * 3.65 * DEG;
      if (Math.abs(psi) < 4.5 * DEG) continue;
      const count = Math.max(1, Math.round((Math.PI * 2 * RADIUS * Math.cos(psi)) / 0.76));
      for (let i = 0; i < count; i++) {
        const phi = ((i + (row % 2) * 0.5) / count) * Math.PI * 2;
        tiles.push({
          psi, phi,
          dir: direction(psi, phi),
          quat: surfaceQuaternion(psi, phi),
          finger: BANDS.findIndex(([a, b]) => psi >= a && psi < b),
          dead: new THREE.Color().setHSL(0.72, 0.08, 0.4 + Math.random() * 0.1),
          target: new THREE.Color(),
          lift: 0, alive: false, t: 0,
        });
      }
    }
    this.tiles = tiles;
    this.tileMesh = new THREE.InstancedMesh(
      new RoundedBoxGeometry(0.66, 0.34, 0.66, 1, 0.08),
      new THREE.MeshStandardMaterial({ roughness: 0.75 }),
      tiles.length,
    );
    this.tileMesh.receiveShadow = true;
    this.tileMesh.frustumCulled = false;
    this.group.add(this.tileMesh);
    this.active = new Set();
    tiles.forEach((tile, i) => this.writeTile(i, 0, tile.dead));
  }

  writeTile(i, lift, color) {
    const tile = this.tiles[i];
    const position = tile.dir.clone().multiplyScalar(RADIUS - 0.14 + lift);
    const matrix = new THREE.Matrix4().compose(position, tile.quat, new THREE.Vector3(1, 1, 1));
    this.tileMesh.setMatrixAt(i, matrix);
    this.tileMesh.setColorAt(i, color);
    this.tileMesh.instanceMatrix.needsUpdate = true;
    this.tileMesh.instanceColor.needsUpdate = true;
  }

  buildProps() {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true });
    this.props = propGeometries().map((geometry, f) => {
      const glow = f === 7 ? material.clone() : material;
      if (f === 7) { glow.emissive.set('#7a3cc0'); glow.emissiveIntensity = 0.5; }
      const mesh = new THREE.InstancedMesh(geometry, glow, 420);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, items: [] };
    });
  }

  plant(f, tile, delay) {
    const { mesh, items } = this.props[f];
    if (items.length >= 420) return;
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    items.push({
      position: tile.dir.clone().multiplyScalar(RADIUS + 0.06),
      quat: tile.quat.clone().multiply(turn),
      scale: 0.7 + Math.random() * 0.55,
      born: this.time + delay,
      done: false,
    });
    mesh.count = items.length;
    mesh.setMatrixAt(items.length - 1, new THREE.Matrix4().makeScale(0, 0, 0));
    mesh.instanceMatrix.needsUpdate = true;
  }

  wake(i, delay, plantChance) {
    const tile = this.tiles[i];
    if (tile.alive) return;
    tile.alive = true;
    const f = tile.finger;
    tile.target.set(f < 0 ? '#2f74d8' : GROUND[f]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.09);
    tile.lift = f < 0 || f === 2 ? -0.07 : Math.random() * 0.12;
    tile.t = -delay;
    this.active.add(i);
    if (f >= 0 && Math.random() < plantChance) this.plant(f, tile, delay + 0.15);
  }

  // Called for every correct letter. A clean hit grows a whole patch; a slip only a sprout.
  bloom(finger, slot, clean) {
    const phi = -(slot + LEAD) * STEP;
    const reach = clean ? STEP * 4.5 : STEP * 1.5;
    this.tiles.forEach((tile, i) => {
      if (tile.finger !== finger) return;
      const gap = Math.abs(Math.atan2(Math.sin(tile.phi - phi), Math.cos(tile.phi - phi)));
      if (gap > reach || Math.random() < (gap / reach) * 0.55) return;
      this.wake(i, gap * 0.9 + Math.random() * 0.1, clean ? 0.13 : 0.04);
    });
  }

  // End of lap: each finger floods its band as far as its accuracy earned.
  flood(accuracyByFinger) {
    this.tiles.forEach((tile, i) => {
      const f = tile.finger;
      const share = f < 0 ? 1 : accuracyByFinger[f] ** 4;
      if (Math.random() > share) return;
      this.wake(i, 0.4 + Math.random() * 2.2, 0.05);
    });
  }

  buildRoad() {
    const cap = new RoundedBoxGeometry(1.1, 0.34, 0.66, 3, 0.1);
    const face = new THREE.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI / 2);
    this.labels = new Map();
    this.road = [];
    for (let slot = 0; slot < LAP; slot++) {
      const phi = -(slot + LEAD) * STEP;
      const material = new THREE.MeshStandardMaterial({ color: '#d8d4e6', roughness: 0.5 });
      const mesh = new THREE.Mesh(cap, material);
      mesh.receiveShadow = true;
      const label = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      label.position.y = 0.175;
      mesh.add(label);
      mesh.rotation.x = phi;
      this.group.add(mesh);
      this.road.push({ mesh, label, phi, press: 0, shake: 0, state: 'waiting', finger: -1 });
    }
  }

  labelTexture(char) {
    if (!this.labels.has(char)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const g = canvas.getContext('2d');
      g.fillStyle = '#241c3d';
      g.font = '700 92px Fredoka, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (char === ' ') g.fillRect(34, 78, 60, 10);
      else g.fillText(char.toUpperCase(), 64, 68);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      this.labels.set(char, texture);
    }
    return this.labels.get(char);
  }

  // Label one road key; an empty char leaves it blank.
  setRoadKey(slot, char) {
    const key = this.road[slot];
    key.finger = fingerOf(char);
    key.state = 'waiting';
    key.press = 0;
    key.label.visible = Boolean(char);
    if (char) {
      key.label.material.map = this.labelTexture(char);
      key.label.material.needsUpdate = true;
    }
    const base = new THREE.Color(key.finger < 0 ? '#bdb8d0' : FINGERS[key.finger].color);
    key.mesh.material.color.copy(base).lerp(new THREE.Color('#ffffff'), 0.55);
    key.mesh.material.emissive.set('#000000');
  }

  pressKey(slot) {
    const key = this.road[slot];
    key.state = 'typed';
    key.mesh.material.color.set(key.finger < 0 ? '#8f89a8' : FINGERS[key.finger].color);
    key.mesh.material.emissive.set('#000000');
  }

  slip(slot) {
    this.road[slot].shake = 0.3;
  }

  // Wake the planet instantly, used to restore a saved ride.
  settle() {
    this.time += 10;
    this.update(10, -1);
  }

  reset() {
    this.active.clear();
    this.tiles.forEach((tile, i) => { tile.alive = false; this.writeTile(i, 0, tile.dead); });
    this.props.forEach((prop) => { prop.items.length = 0; prop.mesh.count = 0; });
  }

  update(dt, nextSlot) {
    this.time += dt;
    const color = new THREE.Color();
    for (const i of this.active) {
      const tile = this.tiles[i];
      tile.t += dt;
      if (tile.t < 0) continue;
      const k = Math.min(1, tile.t / 0.55);
      color.copy(tile.dead).lerp(tile.target, k);
      this.writeTile(i, tile.lift * k + Math.sin(k * Math.PI) * 0.35, color);
      if (k === 1) this.active.delete(i);
    }

    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    for (const { mesh, items } of this.props) {
      let changed = false;
      items.forEach((item, i) => {
        if (item.done || this.time < item.born) return;
        const k = Math.min(1, (this.time - item.born) / 0.6);
        scale.setScalar(Math.max(0, easeOutBack(k)) * item.scale);
        mesh.setMatrixAt(i, matrix.compose(item.position, item.quat, scale));
        item.done = k === 1;
        changed = true;
      });
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }

    this.road.forEach((key, slot) => {
      const isNext = slot === nextSlot;
      const pressTarget = key.state === 'typed' ? -0.16 : isNext ? 0.24 + Math.sin(this.time * 6) * 0.06 : 0;
      key.press += (pressTarget - key.press) * Math.min(1, dt * 14);
      // The key to hit swells and takes its finger's full colour.
      const size = key.mesh.scale.x + ((isNext ? 1.28 : 1) - key.mesh.scale.x) * Math.min(1, dt * 12);
      key.mesh.scale.set(size, 1, size);
      key.shake = Math.max(0, key.shake - dt);
      const up = direction(0, key.phi).multiplyScalar(RADIUS - 0.04 + key.press);
      up.x += Math.sin(key.shake * 90) * key.shake * 0.5;
      key.mesh.position.copy(up);
      if (key.state === 'waiting') {
        const material = key.mesh.material;
        if (key.shake > 0) material.emissive.set('#ff2b2b');
        else if (isNext) {
          material.emissive.set(key.finger < 0 ? '#ffd76a' : FINGERS[key.finger].color)
            .multiplyScalar(0.42 + Math.sin(this.time * 6) * 0.18);
        }
        else material.emissive.set('#000000');
      }
    });
  }
}
