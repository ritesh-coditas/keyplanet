// Game state, input, camera and HUD.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Planet, RADIUS, LAP, STEP, LEAD } from './planet.js';
import { makeSky, makeClouds, makeRider, makeParticles } from './scenery.js';
import { FINGERS, fingerOf, magicOf, makeLapText } from './typing.js';
import { makeWonders, ICONS } from './wonders.js';
import * as audio from './audio.js';
import { makeDoom } from './doom.js';
import { makeTargets, describe } from './targets.js';

const $ = (id) => document.getElementById(id);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 700);

const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.5, 0.85);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const ambient = new THREE.HemisphereLight('#cfd6ff', '#3a2d4f', 1.1);
const sun = new THREE.DirectionalLight('#fff0d6', 1.9);
sun.position.set(9, RADIUS + 14, 7);
sun.target.position.set(0, RADIUS, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 50 });
sun.shadow.bias = -0.0008;
scene.add(ambient, sun, sun.target);

// ---------- world ----------
await document.fonts.load('700 92px Fredoka').catch(() => {});
const planet = new Planet(scene);
const sky = makeSky(scene);
const clouds = makeClouds(scene);
const particles = makeParticles(scene);
const rider = makeRider();
rider.position.set(0, RADIUS + 0.12, 0);
scene.add(rider);
scene.add(camera);
const wonders = makeWonders(camera);

const FLY_AT = 20;            // clean keys in a row before the wings open
const AHEAD = LAP - 20;       // road keys labelled in front of the rider
let flight = 0;               // 0 on the ground, 1 flying

const GRACE = 15;             // letters before the targets start counting
const FUSE = 8;               // seconds below target before the planet goes
const apocalypse = makeDoom(scene, planet, rider, particles);
let peril = 0;                // 0 safe, 1 boom
let alarmIn = 0;
let shake = 0;
let verdict = null;           // how the doomed lap went

// ---------- state ----------
const freshStats = () => ({
  hits: FINGERS.map(() => 0),
  misses: FINGERS.map(() => 0),
  good: 0, bad: 0, combo: 0, best: 0, typedInLap: 0, time: 0, chapter: 0, found: [],
});

let phase = 'title';          // title | riding | finale | doom | destroyed
let mode = 'story';           // story | home
let hints = true;
let stats = freshStats();
let text = '';
let progress = 0;             // letters typed on this planet, all laps
let shown = 0;                // smoothed progress that drives the roll
let slipped = false;          // the current letter was missed at least once
let lastKeyAt = 0;
let log = [];                 // [finger, slot, clean] per letter, replayed after a reload

const slotNow = () => progress % LAP;
const charNow = () => text[stats.typedInLap];

function labelAhead() {
  for (let k = 0; k < AHEAD; k++) planet.setRoadKey((progress + k) % LAP, text[stats.typedInLap + k] ?? '');
}

function newLap() {
  text = makeLapText(mode, stats.chapter, stats);
  stats.typedInLap = 0;
  stats.time = 0;
  stats.good = 0;
  stats.bad = 0;
  stats.found = [];
  lastKeyAt = 0;
  peril = 0;
  labelAhead();
}

function newPlanet() {
  apocalypse.reset();
  planet.reset();
  wonders.clear();
  stats = freshStats();
  progress = 0;
  shown = 0;
  log = [];
  for (let slot = 0; slot < LAP; slot++) planet.setRoadKey(slot, '');
  newLap();
}

function start() {
  phase = 'riding';
  slipped = false;
  $('title').hidden = true;
  $('finale').hidden = true;
  $('destroyed').hidden = true;
  $('hud').hidden = false;
  document.activeElement?.blur();
  renderHud();
}

function ride(chosen) {
  mode = chosen;
  hints = $('want-hints').checked;
  newPlanet();
  start();
}

// ---------- targets and doom ----------
// Speed right now, counting the time since the last key.
function liveWpm() {
  const idle = lastKeyAt ? (performance.now() - lastKeyAt) / 1000 : 0;
  const seconds = stats.time + idle;
  return seconds > 1 ? Math.round(stats.typedInLap / 5 / (seconds / 60)) : 0;
}

const slow = (speed) => targets.wpm > 0 && speed < targets.wpm;
const sloppy = () => targets.acc > 0 && percent() < targets.acc;

function watchTargets(dt) {
  const counting = targets.on && lastKeyAt && stats.typedInLap >= GRACE && !$('settings').open;
  const speed = targets.wpm ? liveWpm() : wpm();
  const failing = counting && (slow(speed) || sloppy());
  peril = Math.min(1, Math.max(0, peril + (failing ? dt / FUSE : -dt / 3)));
  if (failing) {
    alarmIn -= dt;
    if (alarmIn <= 0) {
      audio.alarm();
      alarmIn = 1.3 - peril;
    }
  }

  $('wpm').textContent = speed;
  $('wpm-box').className = targets.wpm ? (counting && slow(speed) ? 'low' : 'ok') : '';
  $('acc-box').className = targets.acc ? (counting && sloppy() ? 'low' : 'ok') : '';
  $('wpm-goal').textContent = targets.wpm ? `goal ${targets.wpm}` : 'wpm';
  $('acc-goal').textContent = targets.acc ? `goal ${targets.acc}` : 'accuracy';
  $('stability').hidden = !targets.on;
  $('stability').classList.toggle('low', failing);
  $('stab-fill').style.width = `${(1 - peril) * 100}%`;
  $('stab-note').textContent = !counting
    ? `Targets start after ${GRACE} letters`
    : failing
      ? `${slow(speed) ? 'Too slow!' : 'Too many slips!'} ${Math.ceil((1 - peril) * FUSE)}s left`
      : 'On target';

  if (peril >= 1) destroy(speed);
}

function destroy(speed) {
  verdict = { wpm: speed, acc: percent() };
  targets.remember(verdict.wpm, verdict.acc);
  phase = 'doom';
  $('hud').hidden = true;
  wonders.clear();
  apocalypse.begin();
}

function showDestroyed() {
  phase = 'destroyed';
  const rows = [
    ['Speed', verdict.wpm, targets.wpm, ' wpm', Math.max(targets.wpm * 1.4, verdict.wpm, 1)],
    ['Accuracy', verdict.acc, targets.acc, '%', 100],
  ].filter(([, , goal]) => goal);
  $('d-why').textContent = `You needed ${describe(targets)}.`;
  $('d-bars').innerHTML = rows.map(([label, got, goal, unit, scale]) => `
    <div class="meter ${got < goal ? 'low' : 'ok'}">
      <p><span>${label}</span><b>${got}${unit}</b></p>
      <div><i style="width:${(got / scale) * 100}%"></i><s style="left:${(goal / scale) * 100}%"></s></div>
    </div>`).join('');
  $('destroyed').hidden = false;
  $('rebuild').focus();
}

function finish() {
  // The last word still has to be on target.
  if (slow(wpm()) || sloppy()) return destroy(wpm());
  targets.remember(wpm(), percent());
  peril = 0;
  phase = 'finale';
  audio.fanfare();
  wonders.cast('fireworks');
  // Fingers that never had a turn don't count against the planet.
  const accuracy = stats.hits.map((hits, f) => (hits + stats.misses[f] ? hits / (hits + stats.misses[f]) : 1));
  planet.flood(accuracy);
  showFinale(accuracy);
}

function showFinale(accuracy) {
  $('hud').hidden = true;
  $('finale').hidden = false;
  $('f-wpm').textContent = wpm();
  $('f-acc').textContent = percent();
  $('f-combo').textContent = stats.best;
  $('f-fingers').innerHTML = FINGERS.map((finger, i) => `
    <div class="finger" style="--c:${finger.color}" title="${finger.name}: ${finger.biome}">
      <div><i style="height:${stats.hits[i] ? Math.round(accuracy[i] * 100) : 0}%"></i></div>${finger.home}
    </div>`).join('');
  const worst = accuracy.reduce((w, value, i) => (value < accuracy[w] ? i : w), 0);
  const keys = [...FINGERS[worst].keys].join(' ').toUpperCase();
  $('f-goal').textContent = targets.on ? `🎯 Targets met: ${describe(targets)}` : '';
  $('f-tip').textContent = accuracy[worst] < 1
    ? `Your ${FINGERS[worst].biome} is patchiest: practise your ${FINGERS[worst].name} (${keys}).`
    : 'Every finger hit clean. Beautiful riding.';
  $('f-found').textContent = stats.found.length
    ? `Wonders you woke: ${stats.found.map((name) => ICONS[name]).join(' ')}`
    : '';
  $('again').textContent = mode === 'story' ? 'Next chapter' : 'Ride another lap';
}

const wpm = () => (stats.time > 1 ? Math.round(stats.typedInLap / 5 / (stats.time / 60)) : 0);
const percent = () => (stats.good + stats.bad ? Math.round((stats.good / (stats.good + stats.bad)) * 100) : 100);

const targets = makeTargets(() => {
  peril = 0;
});

// ---------- HUD ----------
const ROWS = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'];
$('keyboard').innerHTML = ROWS.map((row, r) => `<div class="kb-row" style="margin-left:${r * 14}px">${
  [...row].map((char) => {
    const f = fingerOf(char);
    return f < 0
      ? `<div class="kb-key">${char}</div>`
      : `<div class="kb-key home" data-char="${char}" style="--c:${FINGERS[f].color}">${char}</div>`;
  }).join('')
}</div>`).join('') + '<div class="kb-key kb-space home" data-char=" " style="--c:#ffffff"></div>';

function renderPrompt(bad = false) {
  const index = stats.typedInLap;
  const from = Math.max(0, index - 8);
  // Mark the letters that belong to a magic word.
  const magic = new Set();
  for (const match of text.matchAll(/[a-z]+/g)) {
    if (!magicOf(match[0], mode)) continue;
    for (let i = 0; i < match[0].length; i++) magic.add(match.index + i);
  }
  $('prompt').innerHTML = [...text.slice(from, index + 34)].map((char, i) => {
    const at = from + i;
    const cls = [magic.has(at) && 'magic', at < index && 'done', at === index && 'now', at === index && bad && 'bad']
      .filter(Boolean).join(' ');
    const visible = char === ' ' ? (at === index ? '␣' : '&nbsp;') : char;
    return `<span class="${cls}">${visible}</span>`;
  }).join('');
}

function renderHud(bad = false) {
  renderPrompt(bad);
  const char = charNow();
  const finger = FINGERS[fingerOf(char)];
  $('keyboard').hidden = !hints;
  $('finger-tip').textContent = !hints ? '' : finger
    ? `${finger.name} → ${char.toUpperCase()}  ·  grows the ${finger.biome}`
    : 'thumb → SPACE';
  document.querySelectorAll('.kb-key.home').forEach((key) => key.classList.toggle('next', key.dataset.char === char));
  if (!targets.wpm) $('wpm').textContent = wpm();
  $('acc').textContent = percent();
  $('combo').textContent = stats.combo;
  $('flying').hidden = stats.combo < FLY_AT;
  $('lap-fill').style.width = `${(stats.typedInLap / text.length) * 100}%`;
  $('toggle-mode').textContent = hints ? 'Hints on' : 'Hints off';
  $('toggle-sound').textContent = audio.sound.muted ? 'Sound off' : 'Sound on';
}

function announce(name, word) {
  const banner = $('banner');
  banner.textContent = `${ICONS[name]} ${word}!`;
  banner.classList.remove('show');
  void banner.offsetWidth;    // restart the animation
  banner.classList.add('show');
}

// A magic word is complete when its last letter lands.
function castIfMagic(index) {
  if (!/[a-z]/.test(text[index]) || /[a-z]/.test(text[index + 1] ?? '')) return;
  const word = text.slice(0, index + 1).match(/[a-z]+$/)[0];
  const name = magicOf(word, mode);
  if (!name) return;
  wonders.cast(name);
  announce(name, word);
  audio.chime(7);
  if (!stats.found.includes(name)) stats.found.push(name);
}

// ---------- input ----------
function type(char) {
  const slot = slotNow();
  const index = stats.typedInLap;
  const expected = text[index];
  const f = fingerOf(expected);

  if (char !== expected) {
    stats.bad++;
    stats.combo = 0;
    if (f >= 0 && !slipped) stats.misses[f]++;
    slipped = true;
    planet.slip(slot);
    audio.error();
    renderHud(true);
    return;
  }

  const now = performance.now();
  // Long pauses don't count against speed.
  // With a speed target on, every second counts.
  const gap = (now - lastKeyAt) / 1000;
  if (lastKeyAt) stats.time += targets.wpm ? gap : Math.min(3, gap);
  lastKeyAt = now;

  stats.good++;
  stats.typedInLap++;
  stats.combo++;
  stats.best = Math.max(stats.best, stats.combo);
  planet.pressKey(slot);
  audio.click(expected === ' ');

  if (f >= 0) {
    if (!slipped) stats.hits[f]++;
    planet.bloom(f, slot, !slipped);
    log.push([f, slot, !slipped]);
    const spot = new THREE.Vector3(0, RADIUS + 0.4, -LEAD * RADIUS * STEP);
    particles.burst(spot, FINGERS[f].color, slipped ? 6 : 18);
  }
  const done = stats.typedInLap === text.length;
  if (expected === ' ' || done) audio.chime(Math.floor(stats.combo / 6));
  castIfMagic(index);

  slipped = false;
  progress++;
  // Label one more key far ahead, out of sight round the back.
  planet.setRoadKey((progress + AHEAD - 1) % LAP, text[stats.typedInLap + AHEAD - 1] ?? '');
  if (done) {
    stats.chapter++;
    finish();
  } else renderHud();
}

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || $('settings').open) return;
  if (event.target.tagName === 'BUTTON' && (event.key === 'Enter' || event.key === ' ')) return;
  if (phase === 'title' && event.key === 'Enter') ride('story');
  if (phase !== 'riding' || event.key.length !== 1) return;
  event.preventDefault();
  if (!event.repeat) type(event.key.toLowerCase());
});

$('start-story').onclick = () => ride('story');
$('start-home').onclick = () => ride('home');
$('again').onclick = () => { newLap(); start(); };
$('fresh').onclick = () => { newPlanet(); start(); };
$('restart').onclick = () => { newPlanet(); start(); };
const openSettings = () => {
  lastKeyAt = 0;              // time spent choosing is free
  $('settings').showModal();
};
$('open-settings').onclick = openSettings;
$('danger-button').onclick = (event) => { event.currentTarget.blur(); openSettings(); };
$('change-danger').onclick = openSettings;
$('close-settings').onclick = () => $('settings').close();
$('rebuild').onclick = () => { newPlanet(); start(); };
$('go-peaceful').onclick = () => { targets.set(0, 0); newPlanet(); start(); };
// Leaving the tab pauses the clock.
document.addEventListener('visibilitychange', () => { lastKeyAt = 0; });
window.addEventListener('blur', () => { lastKeyAt = 0; });
$('toggle-mode').onclick = (event) => { hints = !hints; event.currentTarget.blur(); renderHud(); };
$('toggle-sound').onclick = (event) => {
  audio.sound.muted = !audio.sound.muted;
  event.currentTarget.blur();
  renderHud();
};

// ---------- camera and loop ----------
function resize() {
  const { innerWidth: width, innerHeight: height } = window;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);
}
window.addEventListener('resize', resize);
resize();

const eye = new THREE.Vector3(0, 16, 52);
const look = new THREE.Vector3();

function cameraGoal() {
  const wide = window.innerWidth > 720;
  const far = Math.max(1, 1.35 / camera.aspect);
  if (phase === 'riding') {
    const narrow = Math.max(1, 1 / camera.aspect);
    return [
      // Over the right shoulder, so the rider never hides the next key.
      new THREE.Vector3(3.9 * narrow, RADIUS + 5.4 * narrow, 4.8 * narrow),
      new THREE.Vector3(0, RADIUS - 1.25, -1.9),
    ];
  }
  // From space, the planet sits beside the card; the disaster plays centre stage.
  const shift = !wide || phase === 'doom' || phase === 'destroyed' ? 0 : phase === 'title' ? -9 : 9;
  return [new THREE.Vector3(shift, 12, 40 * far), new THREE.Vector3(shift, 0, 0)];
}

const moonlight = new THREE.Color('#8fa4ff');
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const elapsed = clock.getDelta();
  const dt = Math.min(elapsed, 0.05);
  const riding = phase === 'riding';

  const [eyeGoal, lookGoal] = cameraGoal();
  const ease = 1 - Math.exp(-dt * 2.4);
  eye.lerp(eyeGoal, ease);
  look.lerp(lookGoal, ease);
  camera.position.copy(eye);
  camera.lookAt(look);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.rotation.z += (Math.random() - 0.5) * shake * 0.03;
  }

  const previous = shown;
  shown += (progress - shown) * (1 - Math.exp(-dt * 7));
  planet.group.rotation.x = shown * STEP;
  const ending = phase === 'doom' || phase === 'destroyed';
  if (ending) { /* the planet holds still while it breaks */ } else if (riding) planet.spin.rotation.y += (Math.round(planet.spin.rotation.y / (Math.PI * 2)) * Math.PI * 2 - planet.spin.rotation.y) * Math.min(1, dt * 4);
  else planet.spin.rotation.y += dt * 0.14;

  if (riding) watchTargets(Math.min(elapsed, 0.5));
  else shake = 0;
  if (riding && phase === 'riding') shake = peril * peril * 0.35;

  const distance = (shown - previous) * STEP * RADIUS;
  rider.userData.pedal(distance);
  if (!ending) rider.rotation.z = Math.sin(clock.elapsedTime * 9) * Math.min(0.07, distance) + (slipped ? Math.sin(clock.elapsedTime * 30) * 0.04 : 0);
  rider.visible = riding || phase === 'finale' || ending;

  flight += ((riding && stats.combo >= FLY_AT ? 1 : 0) - flight) * (1 - Math.exp(-dt * 3));
  const hover = Math.sin(clock.elapsedTime * 3) * 0.12;
  if (!ending) {
    rider.position.y = RADIUS + 0.12 + flight * (0.75 + hover);
    rider.rotation.x = flight * 0.12;
  }
  rider.userData.flap(flight, clock.elapsedTime);
  if (flight > 0.5) {
    for (let i = 0; i < 6; i++) {
      const spot = new THREE.Vector3((i - 2.5) * 0.06, rider.position.y + 0.55 - i * 0.05, 0.7);
      particles.trail(spot, ['#ff5964', '#ff9a4d', '#ffd166', '#35c46a', '#4d8dff', '#c58bff'][i]);
    }
  }

  wonders.update(dt);
  const night = sky.uniforms.night;
  night.value += (wonders.sky.night - night.value) * (1 - Math.exp(-dt * 1.5));
  sun.intensity = 1.9 - night.value * 1.1;
  sun.color.set('#fff0d6').lerp(moonlight, night.value);
  ambient.intensity = 1.1 - night.value * 0.3;

  if (ending) {
    const show = apocalypse.update(dt, camera);
    shake = show.shake;
    if (show.done && phase === 'doom') showDestroyed();
  } else planet.update(dt, riding ? slotNow() : -1);
  particles.update(dt);

  const red = sky.uniforms.danger;
  const redGoal = phase === 'doom' ? 1 : phase === 'destroyed' ? 0.3 : peril;
  red.value += (redGoal - red.value) * (1 - Math.exp(-dt * 4));
  sky.atmosphere.visible = !ending;
  $('vignette').style.opacity = riding ? peril : 0;

  // The sky warms up as the ground wakes.
  const life = Math.min(1, planet.tiles.filter((t) => t.alive).length / (planet.tiles.length * 0.6));
  sky.uniforms.life.value += (life - sky.uniforms.life.value) * ease;
  sky.uniforms.space.value += ((riding ? 0 : 1) - sky.uniforms.space.value) * ease;
  sky.stars.material.opacity = 0.75 - sky.uniforms.life.value * 0.6 + sky.uniforms.space.value * 0.5 + night.value * 0.7;
  sky.stars.rotation.y += dt * 0.004;
  clouds.material.opacity = ending ? 0 : sky.uniforms.life.value * 0.85;
  clouds.group.rotation.x = planet.group.rotation.x * 0.85 + clock.elapsedTime * 0.012;

  composer.render();
});

// ---------- keep the ride across page reloads ----------
function boot(saved) {
  newPlanet();
  // A blown-up planet stays blown up: start fresh.
  if (saved?.v === 2 && saved.phase !== 'doom' && saved.phase !== 'destroyed') {
    ({ stats, text, progress, log, hints, mode } = saved);
    audio.sound.muted = saved.muted;
    shown = progress;
    log.forEach(([f, slot, clean]) => planet.bloom(f, slot, clean));
    planet.settle();
    // A finished lap gets fresh text on the awake planet.
    if (saved.phase === 'finale') newLap();
    else labelAhead();
  }
  $('loading').hidden = true;
  if (saved?.v === 2 && saved.phase === 'riding') start();
  else $('title').hidden = false;
}

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ v: 2, phase, mode, stats, text, progress, log, hints, muted: audio.sound.muted }));
if (hot?.ready) hot.ready(boot);
else boot(hot?.data);
