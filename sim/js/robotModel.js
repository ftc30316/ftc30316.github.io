// Procedural model of the Evergreen Dynamics BIOBUZZ robot, following the Auto Planner robot
// (18 x 18 in straight-edged aluminium build: channel rails, pocketed plates, mecanum wheels,
// front roller intake, transfer ramp, back-mounted flywheel shooter with an adjustable hood,
// and a full-width flower picker arm on the front).
// Local frame: +x is the front (intake), +y up, z across the robot. The shooter fires out the BACK (-x).
import * as THREE from 'three';
import { RB } from './world.js';

export const ARM = { px: 11, pz: 7.4, len: 8 };   // picker pivot (local x, height) and bar length
const HOOD_PIVOT = [-8.8, 11.6], HOOD_LEN = 6;
// t: 0 stowed (bars up and back), 1 down (tip at the floor, reaching the FLOWER retrieval opening)
export function armPose(t) {
  const e = t * t * (3 - 2 * t);
  const ang = 0.6 - 1.8 * e;
  return { ang, len: ARM.len, tipX: ARM.px + ARM.len * Math.cos(ang), tipZ: ARM.pz + ARM.len * Math.sin(ang) };
}
// where a shot leaves the hood, as (distance behind the robot centre, height)
export function exitPoint(hoodDeg) {
  const a = hoodDeg * Math.PI / 180;
  return { x: -(HOOD_PIVOT[0] - HOOD_LEN * Math.cos(a)), z: HOOD_PIVOT[1] + HOOD_LEN * Math.sin(a) };
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const brushedTex = (base) => canvasTex(512, 512, (g, W, H) => {
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) { const y = Math.random() * H, l = 40 + Math.random() * 220, x = Math.random() * W; g.strokeStyle = `rgba(255,255,255,${(Math.random() * 0.10).toFixed(3)})`; g.lineWidth = 0.6 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); }
});
const channelTex = () => canvasTex(1024, 128, (g, W, H) => {
  g.fillStyle = '#c3c9d0'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(255,255,255,${(Math.random() * 0.12).toFixed(3)})`; const y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = '#2a3038'; for (let x = 24; x < W; x += 43) { g.beginPath(); g.arc(x, H / 2, 11, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W, 6); g.fillRect(0, H - 6, W, 6);
});
const plateTex = () => canvasTex(512, 512, (g, W, H) => {
  g.fillStyle = '#bfc6ce'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(255,255,255,${(Math.random() * 0.1).toFixed(3)})`; const y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = '#39414b'; for (const [x, y, w, h] of [[60, 70, 160, 140], [292, 70, 160, 140], [60, 300, 160, 140], [292, 300, 160, 140]]) g.fillRect(x, y, w, h);
  g.fillStyle = '#20262d'; for (const [x, y] of [[30, 30], [482, 30], [30, 482], [482, 482], [256, 256]]) { g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); }
});
const bumperTex = (css, label) => canvasTex(1024, 192, (g, W, H) => {
  g.fillStyle = css; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.08).toFixed(3)})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, W, 8);
  g.fillStyle = '#fff'; g.font = '800 128px Geist, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, W / 2, H / 2 + 6);
});

export function buildRobot() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const metal = (map, o) => new THREE.MeshStandardMaterial({ map, color: '#ffffff', metalness: 0.8, roughness: 0.34, ...o });
  const alu = metal(brushedTex('#c4cad1')), aluDark = metal(brushedTex('#7c858f'), { roughness: 0.4 });
  const rail = metal(channelTex()), plate = metal(plateTex());
  const blackAnod = new THREE.MeshStandardMaterial({ color: '#1d2228', metalness: 0.6, roughness: 0.42 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.85, roughness: 0.3 });
  const poly = new THREE.MeshStandardMaterial({ color: '#dfe9f3', transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const hubM = new THREE.MeshStandardMaterial({ color: '#2b3036', metalness: 0.3, roughness: 0.55 });
  const add = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true; (parent || body).add(o); return o; };
  const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (r, len, m, x, y, z, p, seg = 20) => { const o = add(new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z, p); o.rotation.x = Math.PI / 2; return o; };

  // chassis: side channels, front and back cross channels, belly plate
  for (const sz of [-1, 1]) box(16.4, 2, 1.5, rail, 0, 3.0, sz * 6.6);
  for (const sx of [-1, 1]) box(1.5, 2, 11.7, rail, sx * 7.45, 3.0, 0);
  box(14, 0.25, 11.6, aluDark, 0, 2.05, 0);

  // mecanum wheels outside the rails
  const wheels = [];
  for (const [x, z] of [[5.6, 7.9], [-5.6, 7.9], [5.6, -7.9], [-5.6, -7.9]]) {
    const spin = new THREE.Group(); spin.position.set(x, 2.05, z); body.add(spin);
    cyl(2.05, 1.5, rubber, 0, 0, 0, spin, 28);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const r = box(0.5, 0.42, 1.55, aluDark, Math.cos(a) * 2.0, Math.sin(a) * 2.0, 0, spin);
      r.rotation.set(0.6 * Math.sign(x * z), 0, a);
    }
    cyl(1.0, 1.62, alu, 0, 0, 0, spin, 6);
    wheels.push(spin);
    cyl(0.75, 4, blackAnod, x, 2.6, z * 0.55); box(1.7, 1.7, 1.4, gold, x, 2.6, z * 0.76);
  }

  // bumpers (team colour, number on the outer faces); the front is the open intake
  const signMats = [], bumperMats = [];
  const plain = new THREE.MeshStandardMaterial({ color: '#c02f3c', roughness: 0.85 }); bumperMats.push(plain);
  for (const [w, d, x, z, outer] of [[18.6, 2.2, 0, 8.2, 4], [18.6, 2.2, 0, -8.2, 5], [2.2, 14.2, -8.2, 0, 1]]) {
    const face = new THREE.MeshStandardMaterial({ roughness: 0.85 }); signMats.push(face);
    const m = box(w, 3.6, d, plain, x, 2.4, z);
    m.material = [0, 1, 2, 3, 4, 5].map(i => i === outer ? face : plain);
  }

  // electronics
  box(4.6, 1.0, 5.9, hubM, -1.6, 4.6, -3.0); box(4.6, 1.0, 5.9, hubM, -1.6, 4.6, 3.0);
  for (const sz of [-3, 3]) box(4.7, 0.12, 2.2, new THREE.MeshStandardMaterial({ color: '#d3d8de', metalness: 0.2, roughness: 0.6 }), -1.6, 5.16, sz);

  // intake (front): side plates, top bar, black roller with tubing flaps
  for (const sz of [-1, 1]) box(5.2, 4.6, 0.25, plate, 8.4, 4.4, sz * 8.0);
  box(0.9, 0.9, 16.2, alu, 9.6, 6.4, 0);
  const roller = new THREE.Group(); roller.position.set(9.6, 2.9, 0); body.add(roller);
  cyl(0.28, 16.4, alu, 0, 0, 0, roller, 6); cyl(1.05, 15.4, blackAnod, 0, 0, 0, roller, 6);
  const flapM = new THREE.MeshStandardMaterial({ color: '#3a4048', roughness: 0.8 });
  for (let k = 0; k < 6; k++) { const f = box(0.22, 3.2, 15.2, flapM, 0, 0, 0, roller); f.rotation.z = k * Math.PI / 6; }

  // transfer ramp
  box(9, 0.18, 7.2, poly, 1.4, 5.3, 0);
  for (const sz of [-1, 1]) box(9, 2.4, 0.18, poly, 1.4, 6.4, sz * 3.6);

  // shooter tower (back): pocketed plates, cross bars, flywheel, adjustable hood, motor
  for (const sz of [-1, 1]) box(7.2, 12.4, 0.25, plate, -5.2, 9.2, sz * 4.3);
  for (const [x, y] of [[-8.6, 3.4], [-8.6, 15.2], [-1.8, 15.2]]) box(0.8, 0.8, 8.8, alu, x, y, 0);
  const fly = cyl(2.0, 7.6, blackAnod, -6.4, 11.6, 0, body, 32);
  const flyLight = cyl(2.05, 0.4, new THREE.MeshStandardMaterial({ color: '#c9a24a', emissive: '#ffa500', emissiveIntensity: 0, metalness: 0.6, roughness: 0.3 }), -6.4, 11.6, 0, body, 32);
  cyl(0.85, 3.6, blackAnod, -6.4, 11.6, 6.6); box(1.9, 1.9, 1.3, gold, -6.4, 11.6, 4.95);
  const hood = new THREE.Group(); hood.position.set(HOOD_PIVOT[0], HOOD_PIVOT[1], 0); body.add(hood);
  box(HOOD_LEN, 0.2, 8.4, poly, HOOD_LEN / 2, 0, 0, hood);
  for (const sz of [-1, 1]) box(HOOD_LEN, 0.9, 0.2, alu, HOOD_LEN / 2, 0.4, sz * 4.2, hood);
  // Limelight camera on top of the tower, looking out the back
  const llBody = box(1.8, 2.4, 3.8, blackAnod, -9.6, 16.4, 0); llBody.rotation.z = -0.25;
  const lens = cyl(0.55, 0.3, new THREE.MeshStandardMaterial({ color: '#0d1720', emissive: '#0e4a44', metalness: 0.2, roughness: 0.1 }), -10.55, 16.15, 0, body, 24); lens.rotation.set(0, 0, Math.PI / 2 - 0.25);

  // flower picker: a short, FULL-WIDTH arm on the front. Two bars and a cross tube swing down from a pivot above
  // the intake until the wide hook plate at the tip reaches the floor, to pull POLLEN out of a FLOWER's bottom opening.
  for (const sz of [-1, 1]) {
    box(1.8, 2.2, 1.0, blackAnod, 10.2, 6.9, sz * 7.0);     // pivot brackets
    box(0.9, 0.9, 1.0, alu, 9.6, 6.1, sz * 7.0).rotation.z = 0;
  }
  box(1.6, 1.6, 14.8, alu, 9.9, 6.2, 0);
  const arm = new THREE.Group(); arm.position.set(ARM.px, ARM.pz, 0); body.add(arm);
  for (const sz of [-1, 1]) { box(ARM.len, 0.8, 1.0, alu, ARM.len / 2, 0, sz * 7.0, arm); box(1.4, 1.4, 1.5, gold, 0, 0, sz * 6.0, arm); }
  cyl(0.5, 15.2, alu, 0, 0, 0, arm, 14);
  const head = new THREE.Group(); head.position.set(ARM.len, 0, 0); arm.add(head);
  box(0.4, 2.8, 17.4, alu, 0, -0.6, 0, head);                 // wide hook plate
  box(0.7, 0.8, 17.4, rubber, 0.35, -1.7, 0, head);           // rubber lip
  for (const sz of [-1, 1]) box(1.6, 2.2, 0.3, aluDark, -0.7, -0.4, sz * 8.5, head);
  const inner = arm, cup = head;

  const set = (c) => {
    const css = '#' + c.toString(16).padStart(6, '0');
    plain.color.set(c);
    signMats.forEach(m => { if (m.map) m.map.dispose(); m.map = bumperTex(css, '30316'); m.needsUpdate = true; });
  };
  return {
    root, body, wheels, roller, hood, fly, flyLight, arm, inner, cup, signMats,
    setColor: set,
    update(dt, s) {
      // s: {spin: [fl,fr,bl,br] radians (increment), intake, hood (deg), arm 0..1, fly 0..1}
      for (let i = 0; i < 4; i++) this.wheels[i].rotation.z -= s.spin[i];
      this.roller.rotation.z -= (s.intake ? 18 : 0) * dt;
      this.hood.rotation.z = Math.PI - s.hood * Math.PI / 180;
      this.fly.rotation.x = Math.PI / 2; this.fly.rotation.y -= s.fly * 60 * dt;
      this.flyLight.material.emissiveIntensity = s.fly * 1.8;
      const p = armPose(s.arm);
      this.arm.rotation.z = p.ang;
      this.cup.rotation.z = -p.ang * 0.8;          // the hook plate stays roughly vertical
    },
  };
}

// anchors for held pieces along the transfer ramp (local x, height)
export const heldSlot = (i) => [[3.8, 6.8], [0.9, 6.8], [-2.0, 6.8], [-4.9, 6.8]][i] || [-4.9, 6.8];
