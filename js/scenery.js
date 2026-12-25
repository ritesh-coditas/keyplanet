// Sky, stars, atmosphere, clouds, rider and particles.
import * as THREE from 'three';
import { RADIUS } from './planet.js';

const vertex = `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vDir;
  void main() {
    vec4 world = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-world.xyz);
    vDir = normalize(position);
    gl_Position = projectionMatrix * world;
  }`;

export function makeSky(scene) {
  const uniforms = { life: { value: 0 }, space: { value: 0 }, night: { value: 0 }, danger: { value: 0 } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, vertexShader: vertex,
      fragmentShader: `
        uniform float life;
        uniform float space;
        uniform float night;
        uniform float danger;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 1.6 + 0.45, 0.0, 1.0);
          vec3 asleep = mix(vec3(0.085, 0.07, 0.11), vec3(0.018, 0.014, 0.038), h);
          vec3 awake = mix(vec3(0.95, 0.42, 0.28), vec3(0.04, 0.13, 0.45), smoothstep(0.0, 0.75, h));
          vec3 color = mix(asleep, awake, life);
          vec3 dark = mix(vec3(0.09, 0.06, 0.2), vec3(0.006, 0.012, 0.06), h);
          color = mix(color, dark, night);
          vec3 doomed = mix(vec3(0.55, 0.05, 0.02), vec3(0.05, 0.0, 0.03), h);
          color = mix(color, doomed, danger * 0.85);
          color = mix(color, vec3(0.008, 0.008, 0.03), space * 0.85);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(dome);

  const positions = new Float32Array(1400 * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < 1400; i++) v.randomDirection().multiplyScalar(140 + Math.random() * 100).toArray(positions, i * 3);
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)),
    new THREE.PointsMaterial({ size: 0.7, color: '#ffffff', transparent: true, opacity: 0.6 }),
  );
  scene.add(stars);

  const glow = { life: uniforms.life };
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS * 1.2, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: glow, side: THREE.BackSide, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexShader: vertex,
      fragmentShader: `
        uniform float life;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float rim = pow(clamp(-dot(vNormal, vView) * 1.8, 0.0, 1.0), 2.2);
          vec3 color = mix(vec3(0.3, 0.25, 0.45), vec3(0.25, 0.65, 1.0), life);
          gl_FragColor = vec4(color, rim * (0.25 + life * 0.45));
        }`,
    }),
  );
  scene.add(atmosphere);

  return { uniforms, stars, atmosphere };
}

export function makeClouds(scene) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0, flatShading: true });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const mesh = new THREE.Mesh(puff, material);
      mesh.position.set((j - 1.5) * 0.55, Math.random() * 0.2, Math.random() * 0.3);
      mesh.scale.setScalar(0.3 + Math.random() * 0.35);
      mesh.scale.y *= 0.65;
      cloud.add(mesh);
    }
    // Kept off the road so they never cover the keys.
    const side = i % 2 ? 1 : -1;
    const x = side * (0.45 + Math.random() * 0.5);
    const around = Math.random() * Math.PI * 2;
    const rest = Math.sqrt(1 - x * x);
    cloud.position.set(x, rest * Math.cos(around), rest * Math.sin(around)).multiplyScalar(RADIUS + 3 + Math.random() * 1.5);
    cloud.lookAt(0, 0, 0);
    cloud.rotateX(-Math.PI / 2);
    group.add(cloud);
  }
  scene.add(group);
  return { group, material };
}

export function makeRider() {
  const rider = new THREE.Group();
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  const dark = mat('#241c3d');
  const red = mat('#ff5964');
  const skin = mat('#ffcfa8');
  const yellow = mat('#ffd76a');

  const add = (geometry, material, x, y, z, parent = rider) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 8);
  // Stretch a unit cylinder between two points.
  const stretch = (mesh, a, b, radius) => {
    const span = new THREE.Vector3().subVectors(b, a);
    mesh.position.copy(a).addScaledVector(span, 0.5);
    mesh.scale.set(radius, span.length(), radius);
    mesh.quaternion.setFromUnitVectors(up, span.normalize());
  };
  const bar = (a, b, material, radius) => stretch(add(rod, material, 0, 0, 0), a, b, radius);
  const p = (x, y, z) => new THREE.Vector3(x, y, z);

  // The bicycle faces -z.
  const wheels = [-0.52, 0.52].map((z) => {
    const wheel = new THREE.Group();
    wheel.position.set(0, 0.33, z);
    rider.add(wheel);
    add(new THREE.TorusGeometry(0.29, 0.06, 10, 28), dark, 0, 0, 0, wheel).rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      add(new THREE.BoxGeometry(0.02, 0.54, 0.025), yellow, 0, 0, 0, wheel).rotation.x = (i * Math.PI) / 4;
    }
    return wheel;
  });

  const hub = { back: p(0, 0.33, 0.52), front: p(0, 0.33, -0.52) };
  const crank = p(0, 0.34, 0.04);
  const seat = p(0, 0.74, 0.18);
  const neck = p(0, 0.78, -0.34);
  [[hub.back, crank], [crank, seat], [hub.back, seat], [crank, neck], [seat, neck], [neck, hub.front]]
    .forEach(([a, b]) => bar(a, b, red, 0.035));
  bar(neck, p(0, 0.92, -0.36), red, 0.03);
  bar(p(-0.22, 0.92, -0.36), p(0.22, 0.92, -0.36), dark, 0.03);
  add(new THREE.BoxGeometry(0.16, 0.07, 0.24), dark, 0, 0.77, 0.19);

  const hip = p(0, 0.86, 0.17);
  const chest = p(0, 1.26, -0.08);
  bar(hip, chest, yellow, 0.14);
  add(new THREE.SphereGeometry(0.15, 16, 12), yellow, chest.x, chest.y, chest.z);
  [-1, 1].forEach((side) => bar(p(side * 0.15, 1.22, -0.07), p(side * 0.2, 0.94, -0.35), skin, 0.045));
  add(new THREE.SphereGeometry(0.18, 20, 16), skin, 0, 1.52, -0.14);
  add(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 1.56, -0.13);
  add(new THREE.BoxGeometry(0.28, 0.3, 0.17), mat('#3d7bff'), 0, 1.13, 0.16).rotation.x = -0.55;

  const legs = [-1, 1].map((side) => ({
    side,
    thigh: add(rod, dark, 0, 0, 0),
    shin: add(rod, dark, 0, 0, 0),
    foot: add(new THREE.BoxGeometry(0.11, 0.07, 0.18), red, 0, 0, 0),
  }));

  // Wings unfold on a long clean streak.
  const wingShape = new THREE.Shape()
    .moveTo(0, 0).quadraticCurveTo(0.5, 0.55, 1.15, 0.5).quadraticCurveTo(0.95, 0.25, 0.8, 0.18)
    .quadraticCurveTo(0.8, 0.05, 0.55, -0.02).quadraticCurveTo(0.45, -0.16, 0, -0.14);
  const wingGeometry = new THREE.ShapeGeometry(wingShape);
  const feathers = new THREE.MeshStandardMaterial({
    color: '#ffffff', emissive: '#9fd8ff', emissiveIntensity: 0.45, side: THREE.DoubleSide,
  });
  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.12, 1.08, 0.14);
    add(wingGeometry, feathers, 0, 0, 0, pivot).scale.x = side;
    pivot.visible = false;
    rider.add(pivot);
    return { side, pivot };
  });
  rider.userData.flap = (amount, time) => {
    wings.forEach(({ side, pivot }) => {
      pivot.visible = amount > 0.02;
      pivot.scale.setScalar(amount);
      pivot.rotation.set(0, side * -0.25, side * Math.sin(time * 11) * 0.55);
    });
  };

  let turn = 0;
  rider.userData.pedal = (distance) => {
    turn -= distance / 0.33;
    wheels.forEach((wheel) => { wheel.rotation.x = turn; });
    legs.forEach(({ side, thigh, shin, foot }) => {
      const angle = turn * 0.7 + (side > 0 ? Math.PI : 0);
      const pedal = p(side * 0.13, 0.34 + Math.sin(angle) * 0.14, 0.04 + Math.cos(angle) * 0.14);
      const top = p(side * 0.11, 0.86, 0.17);
      const knee = top.clone().add(pedal).multiplyScalar(0.5).add(p(0, 0.08, -0.2));
      stretch(thigh, top, knee, 0.07);
      stretch(shin, knee, pedal, 0.055);
      foot.position.copy(pedal);
    });
  };
  rider.userData.pedal(0);
  return rider;
}

export function makeParticles(scene) {
  const COUNT = 600;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const velocity = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const life = new Float32Array(COUNT);
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(positions, 3))
    .setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.14, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  positions.fill(9999);
  scene.add(points);

  let cursor = 0;
  return {
    // One drifting mote, used for the rainbow trail.
    trail(origin, color) {
      const i = cursor++ % COUNT;
      origin.toArray(positions, i * 3);
      new THREE.Color(color).toArray(colors, i * 3);
      velocity[i].set((Math.random() - 0.5) * 0.3, 2.3, 2.6);
      life[i] = 0.55;
    },
    burst(origin, color, amount = 16) {
      const c = new THREE.Color(color).multiplyScalar(1.8);
      for (let n = 0; n < amount; n++) {
        const i = cursor++ % COUNT;
        origin.toArray(positions, i * 3);
        c.toArray(colors, i * 3);
        velocity[i].set((Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 4);
        life[i] = 0.5 + Math.random() * 0.5;
      }
    },
    update(dt) {
      for (let i = 0; i < COUNT; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        velocity[i].y -= 7 * dt;
        positions[i * 3] += velocity[i].x * dt;
        positions[i * 3 + 1] += velocity[i].y * dt;
        positions[i * 3 + 2] += velocity[i].z * dt;
        if (life[i] <= 0) positions[i * 3 + 1] = 9999;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}
