import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEFAULT_SETTINGS, COLORS, ROBOT } from './config.js';
import { Store, Settings } from './store.js';
import { Controls } from './controls.js';
import { makeRenderer, buildScene, applyColors } from './world.js';
import { buildRobot } from './robotModel.js';
import { Sim } from './sim.js';
import { createUI } from './ui.js';
import { Sound } from './sound.js';

const settings = Settings.load(DEFAULT_SETTINGS);
if (settings.camV !== 2) { settings.camera = 'driver'; settings.camV = 2; Settings.save(settings); }
const canvas = document.getElementById('view');
const renderer = makeRenderer(canvas, settings.quality);
const world = await buildScene(renderer, settings.quality);
applyColors(world, settings.alliance);
const model = buildRobot();
model.setColor(world.myColor);
world.scene.add(model.root);

const camera = new THREE.PerspectiveCamera(48, 1, 1, 1600);
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI * 0.49; orbit.minDistance = 20; orbit.maxDistance = 420; orbit.enabled = false;
const controls = new Controls(settings);
const sound = new Sound(() => settings.sound);

// shot preview line
const MAXPTS = 440;
const lineGeo = new THREE.BufferGeometry();
const linePos = new THREE.BufferAttribute(new Float32Array(MAXPTS * 3), 3);
lineGeo.setAttribute('position', linePos); lineGeo.setDrawRange(0, 0);
const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
const aimLine = new THREE.Line(lineGeo, lineMat); aimLine.frustumCulled = false; aimLine.visible = false; world.scene.add(aimLine);
const aimDot = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); aimDot.visible = false; world.scene.add(aimDot);

let state = 'menu';            // menu | play | pause | results
let member = null;
let camMode = settings.camera;
let paused = false;
let aimInfo = null;

const sim = new Sim(world, model, onSimEvent);
const camPos = new THREE.Vector3(0, 80, 140), camLook = new THREE.Vector3(0, 6, 0);
let camYaw = Math.PI / 2;

const ui = createUI({
  settings, controls,
  saveSettings: () => Settings.save(settings),
  previewAlliance() { applyAlliance(); },
  settingChanged(k) {
    if (k === 'camera') { camMode = settings.camera; setCam(camMode); }
    if (k === 'sound') sound.enable();
  },
  start: ({ member: id }) => startSession(id),
  resume: () => resume(), restart: () => restart(), quit: () => quitToMenu(), endFree: () => endFree(),
});

function applyAlliance() {
  applyColors(world, settings.alliance);
  model.setColor(world.myColor); sim.recolor();
}

function startSession(id) {
  sound.enable();
  member = id ? Store.get(id) : null; if (id) Store.setLast(id);
  member && (member.id = id);
  applyAlliance();
  sim.reset({ mode: settings.mode, refill: settings.refill });
  state = 'play'; paused = false;
  setCam(settings.camera || 'driver');
  camMode = settings.camera;
  ui.show(null);
  sim.begin();
  snapCamera();
}
function restart() { startSession(member ? member.id : ui.menuMember()); }
function resume() { paused = false; state = 'play'; ui.show(null); }
function quitToMenu() {
  if (sim.mode === 'free' && state !== 'results' && sim.playTime > 20) logSession(sim.endFree());
  state = 'menu'; paused = false; ui.show('menu'); sim.reset({ mode: settings.mode, refill: settings.refill }); setCam('menu');
}
function endFree() {
  const res = sim.endFree(); state = 'results';
  const logged = logSession(res);
  ui.showResults(res, member, logged);
}
function logSession(res) {
  if (!member || !member.id) return false;
  if (res.seconds < 15 && res.kind === 'free') return false;
  const { kind, mode, seconds, score, tips, flowerPieces, gardenPieces, shots, made, cycle } = res;
  Store.addSession(member.id, { kind, mode, seconds, score, tips, flowerPieces, gardenPieces, shots, made, cycle, alliance: settings.alliance });
  return true;
}

function onSimEvent(e) {
  switch (e.type) {
    case 'toast': ui.toast(e.msg, e.tone); break;
    case 'tip': ui.toast('HIVE TIP!', 'big', e.pts); sound.tip(); break;
    case 'flower': ui.toast(e.nectar ? 'NECTAR in a FLOWER' : 'POLLEN in a FLOWER', 'good', e.pts); sound.score(); break;
    case 'cell': ui.toast('Into the HIVE CELL', 'good'); sound.score(); break;
    case 'shoot': sound.shoot(e.arm); break;
    case 'intake': sound.intake(); break;
    case 'nectar': ui.toast('Human player fed in NECTAR', 'info'); sound.pop(); break;
    case 'beep': ui.bigText(String(e.n), 'count'); sound.beep(660, 0.12); break;
    case 'go': ui.bigText('GO', 'go'); sound.beep(990, 0.35); break;
    case 'tick': sound.beep(520, 0.06); break;
    case 'buzzer': ui.bigText('TIME', 'go'); sound.buzzer(); break;
    case 'phase':
      if (e.phase === 'transition') ui.bigText('Transition', 'trans');
      if (e.phase === 'free') ui.bigText('Free practice', 'trans');
      break;
    case 'finished': {
      state = 'results';
      const logged = logSession(e.result);
      ui.showResults(e.result, member, logged);
      break;
    }
  }
}

// ---------- camera ----------
function setCam(m) {
  camMode = m; orbit.enabled = m === 'free' || m === 'menu';
  if (m === 'free') { orbit.target.set(0, 4, 0); camera.position.set(-70, 80, 120); }
  if (m === 'menu') { orbit.enabled = false; }
}
function snapCamera() { camYaw = sim.robot.th + Math.PI; updateCamera(1, true); }
const camList = ['driver', 'top', 'chase', 'free'];
function cycleCam() { const i = (camList.indexOf(camMode) + 1) % camList.length; setCam(camList[i]); ui.toast('Camera: ' + { chase: 'follow robot', driver: 'full field', top: 'top down', free: 'free orbit (drag to look)' }[camList[i]], 'info'); }

const tmp = new THREE.Vector3();
function updateCamera(dt, snap = false) {
  const r = sim.robot, k = snap ? 1 : 1 - Math.exp(-dt * 5);
  let wantPos, wantLook;
  const wantOffset = state === 'menu' && innerWidth > 900 ? -Math.min(520, innerWidth) / 2 : 0;
  if (camera.view?.offsetX !== wantOffset && !(wantOffset === 0 && !camera.view)) {
    if (wantOffset) {
      const { clientWidth: width, clientHeight: height } = canvas;
      camera.setViewOffset(width, height, wantOffset, 0, width, height);
    } else {
      camera.clearViewOffset();
    }
  }
  if (state === 'menu' || state === 'results') {
    const t = performance.now() / 1000 * 0.07;
    wantPos = new THREE.Vector3(Math.cos(t) * 215, 150, Math.sin(t) * 215); wantLook = new THREE.Vector3(30, 0, 0);
    camPos.lerp(wantPos, snap ? 1 : 1 - Math.exp(-dt * 1.2)); camLook.lerp(wantLook, 0.08);
    camera.position.copy(camPos); camera.lookAt(camLook); return;
  }
  if (camMode === 'free') { orbit.update(); return; }
  const rp = new THREE.Vector3(r.x, 0, -r.y);
  const vh = camera.fov * Math.PI / 360, hh = Math.atan(Math.tan(vh) * camera.aspect), lim = Math.tan(Math.min(vh, hh));
  const panelShift = innerWidth > 900 ? 0 : 0;
  if (camMode === 'chase') {
    let d = r.th + Math.PI - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (snap ? 1 : 1 - Math.exp(-dt * 3.2));
    const fx = Math.cos(camYaw), fz = -Math.sin(camYaw);
    wantPos = new THREE.Vector3(rp.x - fx * 92, 78, rp.z - fz * 92);
    wantLook = new THREE.Vector3(rp.x + fx * 34, 4, rp.z + fz * 34);
  } else if (camMode === 'driver') {
    // the whole field, from the audience side, always fitted to the window
    const D = Math.max(160, 90 / lim), el = 56 * Math.PI / 180;
    wantLook = new THREE.Vector3(0, 0, 2);
    wantPos = new THREE.Vector3(0, Math.sin(el) * D, Math.cos(el) * D + 2);
  } else {
    const D = 74 / lim;
    wantPos = new THREE.Vector3(0, D, 10); wantLook = new THREE.Vector3(0, 0, 0);
  }
  camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  if (camera.view?.enabled) camera.setViewOffset(w, h, camera.view.offsetX, 0, w, h);
  camera.fov = w / h < 1 ? 70 : 48; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
addEventListener('blur', () => { if (state === 'play') pause(); });

function pause() { if (state !== 'play') return; state = 'pause'; paused = true; ui.show('pause'); }

// ---------- loop ----------
let last = performance.now();
const inp = { mx: 0, my: 0, rot: 0, intake: false, shoot: false, arm: false, slow: false, field: false };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  controls.update();
  if (state === 'play' || state === 'pause') {
    if (controls.pressed('pause')) { if (state === 'play') pause(); else resume(); }
  }
  if (state === 'play') {
    if (controls.pressed('camera')) cycleCam();
    if (controls.pressed('aim')) { settings.aim = !settings.aim; Settings.save(settings); }
    if (controls.pressed('driveMode')) { settings.driveMode = settings.driveMode === 'field' ? 'robot' : 'field'; Settings.save(settings); ui.toast(settings.driveMode === 'field' ? 'Field-centric drive' : 'Robot-centric drive', 'info'); }
    if (controls.pressed('restart')) { restart(); }
    if (controls.down('powerUp')) sim.adjustPower(110 * dt);
    if (controls.down('powerDown')) sim.adjustPower(-110 * dt);
    if (controls.down('hoodUp')) sim.adjustHood(35 * dt);
    if (controls.down('hoodDown')) sim.adjustHood(-35 * dt);
    inp.mx = controls.axes.x; inp.my = controls.axes.y; inp.rot = controls.axes.r;
    inp.intake = true; inp.shoot = controls.down('shoot'); inp.arm = controls.down('arm'); inp.slow = controls.down('slow');
    inp.field = settings.driveMode === 'field';
    sim.update(dt, inp);
  } else if (state === 'results') {
    sim.update(dt, { ...inp, mx: 0, my: 0, rot: 0, intake: false, shoot: false, arm: false });
  } else if (state === 'menu') {
    sim.update(dt, { ...inp, mx: 0, my: 0, rot: 0, intake: false, shoot: false, arm: false });
  }
  updateCamera(dt);

  // shot preview
  let aim = null;
  if (state === 'play' && settings.aim && !sim.locked && sim.robot.held.length) {
    aim = sim.previewShot();
    const n = Math.min(aim.pts.length, MAXPTS);
    for (let i = 0; i < n; i++) linePos.setXYZ(i, aim.pts[i].x, aim.pts[i].y, aim.pts[i].z);
    linePos.needsUpdate = true; lineGeo.setDrawRange(0, n);
    const col = aim.result === 'cell' || aim.result === 'flower' ? 0x1fd18b : aim.result === 'blocked' ? 0xff8a3d : 0xffffff;
    lineMat.color.setHex(col); aimDot.material.color.setHex(col);
    aimLine.visible = true; const end = aim.pts[aim.pts.length - 1]; if (end) { aimDot.position.copy(end); aimDot.visible = true; }
  } else { aimLine.visible = false; aimDot.visible = false; }

  if (state === 'play' || state === 'pause') ui.updateHUD(sim, aim);
  renderer.render(world.scene, camera);
}
ui.show('menu'); setCam('menu'); snapCamera();
requestAnimationFrame(frame);

// small debug hook for automated checks
window.__sim = { sim, state: () => state, ui, settings, controls, world, camera, renderer, startSession, setCam };
