// Magic words: each one puts something in the sky.
// Everything hangs off the camera, so it always lands on screen.
import * as THREE from 'three';

export const ICONS = {
  sun: '☀️', moon: '🌙', stars: '🌠', rain: '🌧️', rainbow: '🌈', snow: '❄️', birds: '🐦',
  whale: '🐋', balloon: '🎈', kite: '🪁', butterflies: '🦋', rocket: '🚀', fireworks: '🎆',
};

const DEPTH = 12;
const TAN = Math.tan(THREE.MathUtils.degToRad(25));
const RAINBOW = ['#ff5964', '#ff9a4d', '#ffd166', '#35c46a', '#4d8dff', '#c58bff'];
const rand = (a, b) => a + Math.random() * (b - a);
const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide });
const light = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

const ball = (radius, material, x, y, z) => mesh(new THREE.SphereGeometry(radius, 24, 18), material, x, y, z);

function triangle(a, b, c) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b, c].map((p) => new THREE.Vector3(...p)));
  g.computeVertexNormals();
  return g;
}

function points(count, size, color) {
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const object = new THREE.Points(geometry, new THREE.PointsMaterial({
    size, color, transparent: true, depthWrite: false,
  }));
  object.frustumCulled = false;
  return object;
}

export function makeWonders(camera) {
  const stage = new THREE.Group();
  camera.add(stage);
  let live = [];
  const sky = { night: 0 };

  // u and v run -1..1 across the screen.
  const at = (u, v, depth = DEPTH) => new THREE.Vector3(u * depth * TAN * camera.aspect, v * depth * TAN, -depth);

  function add(name, object, life, update) {
    stage.add(object);
    const item = { name, object, life, age: 0, update };
    live.push(item);
    return item;
  }

  function remove(item) {
    stage.remove(item.object);
    item.object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  const drop = (name) => {
    live.filter((item) => item.name === name).forEach(remove);
    live = live.filter((item) => item.name !== name);
  };

  // Grow in, hold, shrink away.
  const envelope = (age, life) => Math.min(1, age / 0.6, Math.max(0, life - age) / 0.6);

  function burst(position, color, count = 70, speed = 3) {
    const cloud = points(count, 0.13, color);
    const velocity = Array.from({ length: count }, () => new THREE.Vector3().randomDirection().multiplyScalar(speed * rand(0.5, 1)));
    cloud.position.copy(position);
    add('spark', cloud, 1.6, (item, dt) => {
      const array = cloud.geometry.attributes.position.array;
      velocity.forEach((v, i) => {
        v.y -= 1.8 * dt;
        v.multiplyScalar(1 - dt * 1.2);
        array[i * 3] += v.x * dt;
        array[i * 3 + 1] += v.y * dt;
        array[i * 3 + 2] += v.z * dt;
      });
      cloud.geometry.attributes.position.needsUpdate = true;
      cloud.material.opacity = 1 - item.age / item.life;
    });
  }

  function fall(name, color, size, speed, sway, life) {
    const cloud = points(220, size, color);
    const array = cloud.geometry.attributes.position.array;
    for (let i = 0; i < 220; i++) at(rand(-1, 1), rand(-0.2, 2), rand(8, 12)).toArray(array, i * 3);
    add(name, cloud, life, (item, dt) => {
      for (let i = 0; i < 220; i++) {
        array[i * 3] += Math.sin(item.age * 2 + i) * sway * dt;
        array[i * 3 + 1] -= speed * dt;
        if (array[i * 3 + 1] < -2) array[i * 3 + 1] += 9;
      }
      cloud.geometry.attributes.position.needsUpdate = true;
      cloud.material.opacity = envelope(item.age, life);
    });
  }

  const makers = {
    sun() {
      drop('moon');
      drop('sun');
      sky.night = 0;
      const group = new THREE.Group();
      group.add(ball(0.75, light('#ffd23f')));
      const rays = new THREE.Group();
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const ray = mesh(new THREE.ConeGeometry(0.13, 0.55, 5), light('#ffb13b'), Math.cos(angle) * 1.15, Math.sin(angle) * 1.15);
        ray.rotation.z = angle - Math.PI / 2;
        rays.add(ray);
      }
      group.add(rays);
      add('sun', group, Infinity, (item, dt) => {
        group.position.copy(at(0.5, 0.68));
        group.scale.setScalar(Math.min(1, item.age / 0.8));
        rays.rotation.z += dt * 0.4;
      });
    },
    moon() {
      drop('sun');
      drop('moon');
      sky.night = 1;
      const group = new THREE.Group();
      group.add(ball(0.7, light('#f4f1ff')));
      [[-0.25, 0.2, 0.15], [0.25, -0.15, 0.11], [0.05, -0.38, 0.08]].forEach(([x, y, r]) => {
        group.add(ball(r, light('#cfc8ea'), x, y, 0.62));
      });
      add('moon', group, Infinity, (item) => {
        group.position.copy(at(-0.12, 0.7));
        group.scale.setScalar(Math.min(1, item.age / 0.8));
      });
    },
    stars() {
      sky.night = 1;
      for (let i = 0; i < 9; i++) {
        const streak = mesh(new THREE.CylinderGeometry(0.035, 0.001, 1.6, 5), light('#fff6c9'));
        streak.rotation.z = -1.05;
        const from = at(rand(-1.1, 0.5), rand(0.7, 1.2));
        const delay = i * 0.3;
        add('stars', streak, delay + 1.3, (item) => {
          const t = item.age - delay;
          streak.visible = t > 0;
          streak.position.set(from.x + t * 6, from.y - t * 3.4, from.z);
        });
      }
    },
    rain() {
      fall('rain', '#bfe2ff', 0.09, 8, 0, 6);
    },
    snow() {
      fall('snow', '#ffffff', 0.14, 1.2, 0.7, 9);
    },
    rainbow() {
      const group = new THREE.Group();
      const arcs = RAINBOW.map((color, i) => {
        const arc = mesh(new THREE.TorusGeometry(4.6 - i * 0.2, 0.1, 8, 90, Math.PI),
          new THREE.MeshBasicMaterial({ color, transparent: true }));
        group.add(arc);
        return arc;
      });
      add('rainbow', group, 11, (item) => {
        group.position.copy(at(0, 0.1, 12.5));
        const drawn = Math.min(1, item.age / 1.6);
        arcs.forEach((arc) => {
          arc.geometry.setDrawRange(0, Math.floor((arc.geometry.index.count * drawn) / 48) * 48);
          arc.material.opacity = Math.min(0.9, (item.life - item.age) / 2);
        });
      });
    },
    birds() {
      for (let i = 0; i < 7; i++) {
        const bird = new THREE.Group();
        const wings = [-1, 1].map((side) => {
          const wing = mesh(triangle([0, 0, -0.12], [side * 0.55, 0, 0.05], [0, 0, 0.14]), light('#241c3d'));
          bird.add(wing);
          return [side, wing];
        });
        const rank = Math.ceil(i / 2);
        const side = i % 2 ? 1 : -1;
        bird.rotation.x = 0.5;
        add('birds', bird, 7, (item) => {
          bird.position.copy(at(-1.3 + item.age * 0.4 - rank * 0.09, 0.62 + side * rank * 0.07 + Math.sin(item.age * 2 + i) * 0.02));
          wings.forEach(([s, wing]) => { wing.rotation.z = s * Math.sin(item.age * 9 + i) * 0.6; });
        });
      }
    },
    whale() {
      const whale = new THREE.Group();
      const skin = paint('#3f6fd1');
      const body = ball(1, skin);
      body.scale.set(1.7, 0.85, 0.85);
      const belly = ball(0.95, paint('#dbe9ff'), -0.12, -0.14, 0.06);
      belly.scale.set(1.6, 0.72, 0.85);
      const tail = new THREE.Group();
      tail.position.x = 1.5;
      tail.add(mesh(new THREE.ConeGeometry(0.36, 1.1, 10).rotateZ(-Math.PI / 2), skin, 0.35));
      [-1, 1].forEach((s) => tail.add(mesh(triangle([0.7, 0, 0], [1.45, s * 0.65, 0], [1.2, 0, 0]), skin)));
      whale.add(body, belly, tail, ball(0.13, light('#ffffff'), -1.05, 0.18, 0.7), ball(0.07, light('#16102b'), -1.08, 0.18, 0.81));
      let spouted = false;
      add('whale', whale, 10, (item) => {
        const t = item.age / item.life;
        whale.position.copy(at(1.45 - t * 2.9, 0.38 + Math.sin(t * Math.PI) * 0.32, 12.5));
        whale.rotation.z = (t - 0.5) * 0.45;
        tail.rotation.z = Math.sin(item.age * 3) * 0.35;
        if (!spouted && t > 0.45) {
          spouted = true;
          burst(whale.position.clone().add(new THREE.Vector3(-0.8, 1, 0)), '#d8f1ff', 60, 2);
        }
      });
    },
    balloon() {
      ['#ff5964', '#ffd166', '#4d8dff'].forEach((color, i) => {
        const balloon = new THREE.Group();
        const skin = ball(0.6, paint(color));
        skin.scale.y = 1.2;
        balloon.add(skin, mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), paint('#8a5a2b'), 0, -1.15));
        [-0.11, 0.11].forEach((x) => balloon.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 4), light('#241c3d'), x, -0.85)));
        const u = [0.62, -0.55, 0.28][i];
        add('balloon', balloon, 11, (item) => {
          balloon.position.copy(at(u + Math.sin(item.age + i) * 0.04, -0.05 + item.age * (0.1 + i * 0.012), 11.5 + i * 0.3));
          balloon.scale.setScalar(envelope(item.age, item.life) * 0.85);
        });
      });
    },
    kite() {
      drop('kite');
      const kite = new THREE.Group();
      kite.add(
        mesh(triangle([0, 0.7, 0], [-0.45, 0.15, 0], [0, 0.15, 0]), light('#ff5964')),
        mesh(triangle([0, 0.7, 0], [0.45, 0.15, 0], [0, 0.15, 0]), light('#ffd166')),
        mesh(triangle([0, -0.55, 0], [-0.45, 0.15, 0], [0, 0.15, 0]), light('#4d8dff')),
        mesh(triangle([0, -0.55, 0], [0.45, 0.15, 0], [0, 0.15, 0]), light('#35c46a')),
      );
      const bows = Array.from({ length: 6 }, (_, i) => {
        const bow = mesh(new THREE.OctahedronGeometry(0.09), light(RAINBOW[i]));
        bow.scale.x = 1.8;
        kite.add(bow);
        return bow;
      });
      const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({ color: '#ffffff' }));
      const group = new THREE.Group();
      group.add(kite, string);
      add('kite', group, 10, (item) => {
        kite.position.copy(at(0.45 + Math.sin(item.age * 1.3) * 0.08, 0.5 + Math.sin(item.age * 2.1) * 0.06, 11));
        kite.rotation.z = Math.sin(item.age * 1.7) * 0.25 - 0.2;
        kite.scale.setScalar(envelope(item.age, item.life));
        bows.forEach((bow, i) => bow.position.set(Math.sin(item.age * 5 - i) * 0.12, -0.8 - i * 0.24, 0));
        const points = string.geometry.attributes.position;
        points.setXYZ(0, ...at(0.02, 0.05, 11).toArray());
        points.setXYZ(1, kite.position.x, kite.position.y, kite.position.z);
        points.needsUpdate = true;
      });
    },
    butterflies() {
      for (let i = 0; i < 16; i++) {
        const butterfly = new THREE.Group();
        const color = RAINBOW[i % RAINBOW.length];
        const wings = [-1, 1].map((side) => {
          const wing = mesh(triangle([0, 0, 0], [side * 0.22, 0.17, 0], [side * 0.18, -0.13, 0]), light(color));
          butterfly.add(wing);
          return [side, wing];
        });
        const u = rand(-0.5, 0.5);
        const v = rand(-0.05, 0.55);
        const speed = rand(0.8, 1.6);
        add('butterflies', butterfly, 9, (item) => {
          const t = item.age * speed + i;
          butterfly.position.copy(at(u + Math.sin(t) * 0.14, v + Math.sin(t * 1.7) * 0.1, 9));
          butterfly.scale.setScalar(envelope(item.age, item.life));
          wings.forEach(([s, wing]) => { wing.rotation.y = s * Math.abs(Math.sin(item.age * 12 + i)) * 1.2; });
        });
      }
    },
    rocket() {
      const rocket = new THREE.Group();
      rocket.add(
        mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 16), paint('#f4f1ff')),
        mesh(new THREE.ConeGeometry(0.28, 0.55, 16), paint('#ff5964'), 0, 0.82),
        ball(0.12, light('#4d8dff'), 0, 0.15, 0.26),
      );
      [-1, 1].forEach((s) => rocket.add(mesh(triangle([s * 0.28, -0.1, 0], [s * 0.6, -0.7, 0], [s * 0.28, -0.55, 0]), paint('#ff5964'))));
      const flame = mesh(new THREE.ConeGeometry(0.2, 0.8, 12).rotateX(Math.PI), light('#ffb13b'), 0, -0.95);
      rocket.add(flame);
      let smoke = 0;
      add('rocket', rocket, 5, (item, dt) => {
        rocket.position.copy(at(-0.45 + item.age * 0.03, 0.28 + item.age * 0.08 + item.age * item.age * 0.025, 9));
        rocket.rotation.z = -0.06;
        flame.scale.y = rand(0.7, 1.4);
        smoke += dt;
        if (smoke > 0.12) {
          smoke = 0;
          burst(rocket.position.clone().add(new THREE.Vector3(0, -1.2, 0)), '#ffd9a0', 10, 0.8);
        }
      });
    },
    fireworks() {
      sky.night = 1;
      for (let i = 0; i < 8; i++) {
        const holder = new THREE.Group();
        const delay = i * 0.38;
        let fired = false;
        add('fuse', holder, delay + 0.1, (item) => {
          if (fired || item.age < delay) return;
          fired = true;
          burst(at(rand(-0.6, 0.6), rand(0.4, 0.8)), RAINBOW[i % RAINBOW.length], 90, 4);
        });
      }
    },
  };

  return {
    sky,
    cast(name) { makers[name]?.(); },
    update(dt) {
      // Updaters may add sparks, so walk a copy.
      for (const item of [...live]) {
        item.age += dt;
        if (item.age < item.life) item.update(item, dt);
      }
      live.filter((item) => item.age >= item.life).forEach(remove);
      live = live.filter((item) => item.age < item.life);
    },
    clear() {
      live.forEach(remove);
      live = [];
      sky.night = 0;
    },
  };
}
