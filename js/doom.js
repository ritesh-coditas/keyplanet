// The end of the world: meteor, shockwave, shatter, black hole.
import * as THREE from 'three';
import { RADIUS } from './planet.js';
import * as audio from './audio.js';

const IMPACT = 1.8;      // seconds until the meteor lands
const HOLE = 4.6;        // black hole opens
const IMPLODE = 7.4;
const END = 8.4;

const rand = (a, b) => a + Math.random() * (b - a);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
});

export function makeDoom(scene, planet, rider, particles) {
  const flashLayer = document.getElementById('flash');
  const impactWorld = new THREE.Vector3(0.35, 0.72, 0.6).normalize();
  const start = impactWorld.clone().multiplyScalar(RADIUS * 3.4).add(new THREE.Vector3(14, 6, 0));

  // meteor with a tail of fire
  const meteor = new THREE.Group();
  meteor.add(new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 1),
    new THREE.MeshStandardMaterial({ color: '#4a2b25', emissive: '#ff5a1f', emissiveIntensity: 0.55, flatShading: true }),
  ));
  const flames = Array.from({ length: 14 }, (_, i) => {
    const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6 - i * 0.16, 1), glow(i < 5 ? '#ffd166' : '#ff4d1f', 0.34 - i * 0.02));
    meteor.add(flame);
    return flame;
  });

  const lava = new THREE.Mesh(new THREE.IcosahedronGeometry(RADIUS * 0.6, 4),
    new THREE.MeshBasicMaterial({ color: '#ff6a1f', transparent: true }));

  const rings = ['#fff1c9', '#ff7a3d', '#9f6bff'].map((color) => new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 120), glow(color)));

  const hole = new THREE.Group();
  hole.add(new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 24), new THREE.MeshBasicMaterial({ color: '#000000' })));
  const disks = [['#ffb13b', 3.4, 0.45], ['#ff4d8d', 4.4, 0.3], ['#7a5cff', 5.6, 0.22]].map(([color, radius, tube]) => {
    const disk = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 90), glow(color, 0.8));
    disk.scale.z = 0.15;
    hole.add(disk);
    return disk;
  });

  const extras = [meteor, lava, hole, ...rings];
  extras.forEach((object) => { object.visible = false; scene.add(object); });

  let time = -1;
  let pieces = [];
  let landed = false;
  let imploded = false;
  const axis = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const riderVelocity = new THREE.Vector3();

  function flash(strength) {
    flashLayer.style.transition = 'none';
    flashLayer.style.opacity = calm ? strength * 0.3 : strength;
    void flashLayer.offsetWidth;
    flashLayer.style.transition = 'opacity 1.1s ease-out';
    flashLayer.style.opacity = 0;
  }

  // Every loose thing on the planet becomes a piece of debris.
  function gather(impact) {
    const piece = (position, quaternion, scale, apply) => {
      const away = position.clone().normalize();
      return {
        position: position.clone(), quaternion: quaternion.clone(), scale, apply,
        home: position.clone(), out: away,
        velocity: away.clone().multiplyScalar(rand(3, 11)).add(new THREE.Vector3().randomDirection().multiplyScalar(2.5)),
        spin: new THREE.Vector3().randomDirection(),
        speed: rand(1, 7),
        delay: position.distanceTo(impact) * 0.03,      // the break ripples out from the hit
        shrink: 1,
      };
    };
    const list = [];
    planet.tiles.forEach((tile, i) => {
      const position = tile.dir.clone().multiplyScalar(RADIUS - 0.14 + (tile.alive ? tile.lift : 0));
      list.push(piece(position, tile.quat, 1, (p, s) => {
        planet.tileMesh.setMatrixAt(i, matrix.compose(p.position, p.quaternion, size.setScalar(s)));
      }));
    });
    planet.props.forEach(({ mesh, items }) => {
      items.forEach((item, i) => {
        list.push(piece(item.position, item.quat, item.scale, (p, s) => {
          mesh.setMatrixAt(i, matrix.compose(p.position, p.quaternion, size.setScalar(s)));
        }));
      });
    });
    planet.road.forEach((key) => {
      list.push(piece(key.mesh.position, key.mesh.quaternion, 1, (p, s) => {
        key.mesh.position.copy(p.position);
        key.mesh.quaternion.copy(p.quaternion);
        key.mesh.scale.setScalar(s);
      }));
    });
    return list;
  }

  function moveDebris(dt, camera) {
    // Spiral around the line of sight so the swirl faces the player.
    planet.group.worldToLocal(axis.copy(camera.position)).normalize();
    const since = time - IMPACT;
    const slow = since < 0.7 ? 0.3 : 1;
    const pull = Math.max(0, time - HOLE);
    for (const p of pieces) {
      if (since < 0) {
        const shake = Math.sin(time * 45 + p.delay * 90) * 0.09 * (time / IMPACT) ** 2;
        p.position.copy(p.home).addScaledVector(p.out, shake);
      } else if (since > p.delay) {
        const step = dt * slow;
        if (pull > 0) {
          const radius = p.position.length();
          p.position.applyAxisAngle(axis, step * (1.4 + 18 / (radius + 2)) * Math.min(1, pull));
          p.position.multiplyScalar(Math.exp(-step * pull * 0.9));
          p.velocity.multiplyScalar(Math.exp(-step * 3));
          p.shrink = Math.min(p.shrink, Math.max(0, (p.position.length() - 1.6) / 5));
        }
        p.position.addScaledVector(p.velocity, step);
        p.velocity.multiplyScalar(1 - step * 0.3);
        p.quaternion.premultiply(turn.setFromAxisAngle(p.spin, p.speed * step));
      }
      p.apply(p, p.scale * p.shrink);
    }
    planet.tileMesh.instanceMatrix.needsUpdate = true;
    planet.props.forEach(({ mesh }) => { mesh.instanceMatrix.needsUpdate = true; });
  }

  function hit(camera) {
    landed = true;
    meteor.visible = false;
    planet.core.visible = false;
    lava.visible = true;
    rings.forEach((ring) => { ring.visible = true; });
    flash(0.95);
    audio.boom();
    riderVelocity.copy(camera.position).sub(rider.position).normalize().multiplyScalar(7).add(new THREE.Vector3(-4, 3, 0));
    const spot = impactWorld.clone().multiplyScalar(RADIUS);
    ['#ffd166', '#ff7a3d', '#ffffff', '#ff4d8d'].forEach((color) => particles.burst(spot, color, 90));
  }

  return {
    begin() {
      time = 0;
      landed = false;
      imploded = false;
      planet.spin.updateMatrixWorld(true);
      pieces = gather(planet.group.worldToLocal(impactWorld.clone().multiplyScalar(RADIUS)));
      meteor.visible = true;
      meteor.position.copy(start);
      audio.rumble(IMPACT);
    },

    // Returns how hard to shake the camera and whether the show is over.
    update(dt, camera) {
      if (time < 0) return { shake: 0, done: true };
      time += dt;

      if (time < IMPACT) {
        const k = (time / IMPACT) ** 2;
        meteor.position.copy(start).lerp(impactWorld.clone().multiplyScalar(RADIUS), k);
        meteor.rotation.x += dt * 3;
        meteor.rotation.y += dt * 2;
        const back = start.clone().normalize();
        flames.forEach((flame, i) => {
          flame.position.copy(back).multiplyScalar(i * 0.85);
          flame.position.add(new THREE.Vector3().randomDirection().multiplyScalar(i * 0.05));
          flame.position.applyQuaternion(meteor.quaternion.clone().invert());
        });
      } else if (!landed) hit(camera);

      moveDebris(dt, camera);

      if (landed) {
        const since = time - IMPACT;
        lava.scale.setScalar(1 + Math.sin(since * 14) * 0.04 + Math.min(since, 1.5) * 0.18 - Math.max(0, time - HOLE) * 0.45);
        lava.material.opacity = Math.max(0, 1 - Math.max(0, since - 0.6) * 0.6);
        lava.visible = lava.material.opacity > 0 && lava.scale.x > 0;
        rings.forEach((ring, i) => {
          const age = since - i * 0.22;
          ring.visible = age > 0 && age < 2.4;
          ring.position.set(0, 0, 0);
          ring.lookAt(camera.position);
          ring.rotateX(i * 0.5);
          ring.scale.setScalar(Math.max(0.1, age * 17));
          ring.material.opacity = Math.max(0, 1 - age / 2.4);
        });
        riderVelocity.y -= dt * 0.8;
        rider.position.addScaledVector(riderVelocity, dt * 0.55);
        rider.rotation.x += dt * 5;
        rider.rotation.z += dt * 3.5;
      }

      if (time > HOLE) {
        if (!hole.visible && !imploded) {
          hole.visible = true;
          audio.whoosh(IMPLODE - HOLE);
        }
        const grow = Math.min(1, (time - HOLE) / 1.2);
        const collapse = Math.max(0, 1 - Math.max(0, time - IMPLODE) / 0.35);
        hole.scale.setScalar(grow * collapse);
        hole.lookAt(camera.position);
        disks.forEach((disk, i) => {
          disk.rotation.set(1.15, 0, time * (4 - i));
        });
        rider.scale.setScalar(collapse);
      }

      if (time > IMPLODE + 0.3 && !imploded) {
        imploded = true;
        hole.visible = false;
        flash(0.8);
        audio.boom();
        const centre = new THREE.Vector3();
        ['#ffd166', '#ff4d8d', '#7a5cff', '#ffffff'].forEach((color) => particles.burst(centre, color, 100));
        planet.spin.visible = false;
      }

      const shake = time < IMPACT ? (time / IMPACT) * 0.5
        : Math.max(time > HOLE && !imploded ? 0.22 : 0, 1.5 - (time - IMPACT)) + (imploded ? Math.max(0, 1 - (time - IMPLODE)) : 0);
      return { shake: calm ? shake * 0.12 : shake, done: time >= END };
    },

    reset() {
      time = -1;
      pieces = [];
      extras.forEach((object) => { object.visible = false; });
      flashLayer.style.opacity = 0;
      planet.spin.visible = true;
      planet.core.visible = true;
      planet.road.forEach((key) => {
        key.mesh.rotation.set(key.phi, 0, 0);
        key.mesh.scale.setScalar(1);
      });
      rider.position.set(0, RADIUS + 0.12, 0);
      rider.rotation.set(0, 0, 0);
      rider.scale.setScalar(1);
    },
  };
}
