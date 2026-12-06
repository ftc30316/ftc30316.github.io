// Visual world: field, walls, hives, flowers, game pieces. Pure rendering, no game rules here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { H, HIVE, FLOWER, ZONES, PIECE, COLORS } from './config.js';

const css = n => '#' + n.toString(16).padStart(6, '0');
export const RB = (w, h, d, r = 0.4) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
// sim (x, y, z) -> three position
export const P3 = (x, y, z) => new THREE.Vector3(x, z, -y);

export function makeRenderer(canvas, quality) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : 1.25));
  r.shadowMap.enabled = quality !== 'low';
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

// ---------- textures ----------
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  return t;
}

function holesTexture(base = '#30363f') {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.65)';
    for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 3;
    for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); }
  }, { repeat: [2, 2] });
}
export const holesTex = holesTexture;


const BASE = new URL('../models/biobuzz/', import.meta.url).href;
const SEAMS = [-70.585, -47.409, -23.907, -0.405, 23.097, 46.599, 70.585];   // measured tile seams (CAD)

function floorTexture(myColor) {
  const S = 2048, k = S / (2 * H);
  const px = x => (x + H) * k, py = y => (H - y) * k;
  return canvasTex(S, S, (g) => {
    const grad = g.createLinearGradient(0, 0, S, S); grad.addColorStop(0, '#7a818c'); grad.addColorStop(1, '#6d747f');
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S), d = img.data;
    for (let p = 0; p < d.length; p += 4) { const n = (Math.random() - .5) * 14; d[p] += n; d[p + 1] += n; d[p + 2] += n; }
    g.putImageData(img, 0, 0);
    for (const v of SEAMS) {
      g.fillStyle = 'rgba(20,24,30,.55)'; g.fillRect(px(v) - 2.2, 0, 4.4, S); g.fillRect(0, py(v) - 2.2, S, 4.4);
      g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(px(v) + 2.2, 0, 2.4, S); g.fillRect(0, py(v) + 2.2, S, 2.4);
    }
    const zone = ([x0, y0, x1, y1], c) => { g.fillStyle = c; g.fillRect(px(x0), py(y1), (x1 - x0) * k, (y1 - y0) * k); };
    zone(ZONES.loading, myColor + '40'); zone(ZONES.garden, 'rgba(70,190,110,.38)'); zone(ZONES.oppGarden, 'rgba(70,190,110,.38)');
    g.font = `600 ${3.2 * k}px "Geist Mono", ui-monospace, monospace`; g.textBaseline = 'top';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      g.fillStyle = 'rgba(255,255,255,.17)';
      g.fillText('ABCDEF'[i] + (j + 1), px(SEAMS[i]) + 2.5 * k, py(SEAMS[j + 1]) + 2.5 * k);
    }
  });
}

// ---------- scene ----------
export async function buildScene(renderer, quality) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9eef5);
  scene.fog = new THREE.Fog(0xe9eef5, 300, 700);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd8e6, 0.75));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.2);
  sun.position.set(-70, 170, 90);
  sun.castShadow = quality !== 'low';
  const sz = quality === 'high' ? 4096 : 2048;
  sun.shadow.mapSize.set(sz, sz);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 20, far: 420 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35; sun.shadow.radius = 3;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xc9d8ff, 0.5); fill.position.set(110, 80, -60); scene.add(fill);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xdde3ec, roughness: 0.95, metalness: 0 }));
  ground.position.y = -0.6; ground.receiveShadow = true; scene.add(ground);

  const world = { scene, sun, floorMat: null, hives: [], flowers: [], quality };
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const [field, elements] = await Promise.all([
    loader.loadAsync(BASE + (quality === 'low' ? 'field-low.glb' : 'field.glb')),
    loader.loadAsync(BASE + 'elements.glb').catch(() => null),
  ]);
  buildField(world, field.scene);
  prepElements(elements && elements.scene);
  return world;
}

// glTF node names lose '/', the original name is in userData.name
const findNode = (root, name) => { let hit = null; root.traverse(o => { if (!hit && (o.userData?.name === name || o.name === name)) hit = o; }); return hit; };

const CLEAR_TINT = 0x7d8b96, BLUE_TINT = 0x007be1;
function surface(mesh, finish, hex, where) {
  const color = new THREE.Color(hex);
  let m;
  if (finish === 'glass' || (finish === 'plastic' && hex === 0xe6e6e6 && where === 'tray')) {
    const wall = finish === 'glass';
    m = new THREE.MeshStandardMaterial({ color: CLEAR_TINT, transparent: true, opacity: wall ? 0.1 : 0.16, roughness: 0.18, metalness: 0, depthWrite: false, side: THREE.FrontSide, envMapIntensity: 0.4 });
    mesh.renderOrder = wall ? 10 : 5; mesh.castShadow = false;
  } else {
    if (finish === 'plastic' && hex === 0x0000ff) color.setHex(BLUE_TINT);
    const metal = finish === 'metal';
    m = new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.42 : finish === 'plastic' ? 0.5 : 0.85, metalness: metal ? 0.7 : 0.02, side: THREE.DoubleSide, flatShading: true });
    mesh.castShadow = finish !== 'tape' && finish !== 'decal'; mesh.receiveShadow = true;
  }
  mesh.material = m;
}

function styleField(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const mat = o.material; const nm = (Array.isArray(mat) ? mat[0] : mat).name || '';
    const [finish, hx] = nm.split('#'); const hex = parseInt(hx || '808080', 16);
    // which top-level part is this mesh under?
    let p = o, where = '';
    while (p && p !== root) { const n = p.userData?.name || p.name; if (/^hive_(red|blue)\/tray/.test(n)) where = 'tray'; if (/^walls/.test(n)) where = 'walls'; p = p.parent; }
    o.geometry.computeVertexNormals?.();
    surface(o, finish, hex, where);
  });
}

function buildField(world, glb) {
  const { scene } = world;
  // the CAD is in the sim frame (inches, z up); the wrapper turns it into three's y-up
  const field = new THREE.Group(); field.rotation.x = -Math.PI / 2; field.add(glb);
  const flip = new THREE.Group(); flip.add(field); scene.add(flip);   // flip: 180 degrees when the player is blue
  world.flip = flip;
  styleField(glb);
  const tiles = findNode(glb, 'tiles'); if (tiles) tiles.visible = false;
  const stations = findNode(glb, 'stations'); if (stations) stations.visible = false;
  glb.updateMatrixWorld(true);

  // floor with measured tile seams
  world.floorMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * H, 2 * H).rotateX(-Math.PI / 2), world.floorMat);
  floor.position.y = 0.003; floor.receiveShadow = true; scene.add(floor); world.floorMesh = floor;

  // hives: tray re-parented under a pivot group so it can see-saw about x
  const pivots = { red: [-12.75, 0, 43.9497], blue: [12.75, 0, 43.9497] };
  world.hiveByAlliance = {};
  for (const a of ['red', 'blue']) {
    const tray = findNode(glb, `hive_${a}/tray`); if (!tray) continue;
    const pg = new THREE.Group(); pg.position.set(...pivots[a]); tray.parent.add(pg); pg.updateMatrixWorld(true); pg.attach(tray);
    const tc = new THREE.Group(); tc.rotation.x = Math.PI / 2; pg.add(tc);   // tray-local three axes for the pieces
    world.hiveByAlliance[a] = { pg, tc };
  }
  // flowers: lamp ring on the top plate shows when NECTAR may enter
  world.flowers = FLOWER.spots.map(([x, y]) => {
    const g = new THREE.Group(); g.position.set(x, 0, -y); scene.add(g);
    const lamp = new THREE.Mesh(new THREE.TorusGeometry(FLOWER.openR + 1.05, 0.22, 8, 40), new THREE.MeshStandardMaterial({ color: 0x9aa3af }));
    lamp.rotation.x = Math.PI / 2; lamp.position.y = FLOWER.topZ + 0.35; g.add(lamp);
    return { group: g, x, y, setOpen(o) { lamp.material.color.set(o ? 0x35e08a : 0x9aa3af); lamp.material.emissive.set(o ? 0x1fc06a : 0x000000); lamp.material.emissiveIntensity = o ? 1.6 : 0; } };
  });
}

// attach the two hives to alliance colours: `mine` is the player's colour (layout is always red-left)
export function applyColors(world, alliance) {
  const blue = alliance === 'blue';
  world.myColor = blue ? COLORS.blue : COLORS.red; world.oppColor = blue ? COLORS.red : COLORS.blue;
  world.flip.rotation.y = blue ? Math.PI : 0;
  const mineKey = blue ? 'blue' : 'red', oppKey = blue ? 'red' : 'blue';
  const mk = (key, s) => { const h = world.hiveByAlliance[key]; return { beam: h.pg, contents: h.tc, s, angle: 0, targetAngle: 0 }; };
  const prev = world.hives;
  world.hives = [mk(mineKey, blue ? -1 : 1), mk(oppKey, blue ? -1 : 1)].map((h, i) => {
    h.cells = [-1, 1].map(e => {
      const g = new THREE.Group(); h.contents.add(g);
      g.position.set(0, HIVE.cellFloorW, -(h.s * e * (HIVE.cellNear + HIVE.cellFar) / 2));
      return { e, contents: g };
    });
    if (prev[i]) { h.angle = prev[i].angle; h.targetAngle = prev[i].targetAngle; h.beam.rotation.x = h.angle * h.s; }
    return h;
  });
  if (world.floorMat.map) world.floorMat.map.dispose();
  world.floorMat.map = floorTexture(css(world.myColor)); world.floorMat.needsUpdate = true;
}

// ---------- game pieces ----------
let pollenGeo = null, nectarGeo = null;
function prepElements(root) {
  if (!root) return;
  root.traverse(o => { if (o.isMesh) { o.geometry.computeVertexNormals?.(); const n = (o.userData?.name || o.name || '').toLowerCase(); if (n.includes('pollen')) pollenGeo = o.geometry; if (n.includes('nectar')) nectarGeo = o.geometry; } });
}
const pollenMat = new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.55, metalness: 0.02, emissive: 0x6a4300, emissiveIntensity: 0.18, side: THREE.DoubleSide, flatShading: true });
let _nectarMats = {};
export function makePieceMesh(kind, color) {
  if (kind === 'pollen') {
    const m = new THREE.Mesh(pollenGeo || new THREE.SphereGeometry(PIECE.pollen.r, 24, 18), pollenMat);
    m.castShadow = true; return m;
  }
  if (!_nectarMats[color]) _nectarMats[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0, emissive: color, emissiveIntensity: 0.15, side: THREE.DoubleSide, flatShading: true });
  const m = new THREE.Mesh(nectarGeo || new THREE.SphereGeometry(PIECE.nectar.r, 28, 20), _nectarMats[color]);
  m.castShadow = true; return m;
}
export function setNectarColor() { _nectarMats = {}; }
