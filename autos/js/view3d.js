/*
 * view3d.js — three.js view of the same simulation, light theme.
 * Axes: three x = field x - 72, three y = height, three z = 72 - field y. Inches.
 * Hive built from the manual (TU06 fig 9-7 to 9-11): A-frame 49.46 x 38.95 at the base, pivots 43.95 in up,
 * hives 25.5 in apart, arms tipped 30 deg, pentagon cells 20 wide / 7.61 walls / 14 peak / 12 deep,
 * 9.42 to 21.46 in from the pivot, AprilTag cluster under each cell.
 * Flowers from fig 9-12: bottom ring, square extrusion, 4 green pipes, gold top plate at 21.5 in, purple backstop.
 */
(function () {
  'use strict';
  const S = window.AutoSim;
  let T = null;
  let renderer, scene, camera, container, world, robot, parts = {}, partnerRobot = null, pparts = {}, hives = {}, shotsGroup, dyn, gardenMeshes = [], flowerMeshes = {};
  let alliance = 'BLUE', sim = null, lastState = null, built = false, active = false;
  const cam = { theta: 0.1, phi: 0.92, r: 225, target: null, mode: 'driver' };
  const TEAM = { BLUE: '#2f6fc6', RED: '#d0454f' };

  const V = (x, y, z) => new T.Vector3(x - 72, z || 0, 72 - y);
  const truePt = (p) => S.toAlliance(p, alliance);                      // blue-frame sim point -> field
  const trueXY = (xy) => { const p = truePt([xy[0], xy[1], 0]); return [p[0], p[1]]; };

  const M = {};
  function mats() {
    const std = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.05 }, o || {}));
    M.alu = std('#c9cfd6', { metalness: 0.65, roughness: 0.32 });
    M.aluDark = std('#8c96a2', { metalness: 0.6, roughness: 0.35 });
    M.ink = std('#16202b', { roughness: 0.6 });
    M.white = std('#f7f9fb');
    M.poly = new T.MeshPhysicalMaterial({ color: '#eaf3ff', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, side: T.DoubleSide, depthWrite: false });
    M.pollen = std('#f4c940', { roughness: 0.45, emissive: '#2a1e00' });
    M.green = std('#5bb36a');
    M.gold = std('#e8bd55', { metalness: 0.35, roughness: 0.35 });
    M.purple = std('#8b5cc8');
    M.black = std('#262b33', { roughness: 0.7 });
    M.pink = std('#e98cb6');
    M.orange = std('#e8a364');
    M.robotGreen = std('#3cb77a', { roughness: 0.5 });
    M.team = { BLUE: std('#1d5cb8', { roughness: 0.4, metalness: 0.15 }), RED: std('#c02f3c', { roughness: 0.4, metalness: 0.15 }) };
    M.cellPanel = {
      BLUE: new T.MeshPhysicalMaterial({ color: '#b9d2f2', transparent: true, opacity: 0.38, roughness: 0.15, side: T.DoubleSide, depthWrite: false }),
      RED: new T.MeshPhysicalMaterial({ color: '#f2c2c7', transparent: true, opacity: 0.38, roughness: 0.15, side: T.DoubleSide, depthWrite: false }),
    };
    M.pollenGeo = new T.SphereGeometry(1.4, 18, 14);
    M.nectarGeo = new T.SphereGeometry(1.8, 20, 16);
    M.nectar = { BLUE: std('#3d7fd9', { roughness: 0.4 }), RED: std('#d9534f', { roughness: 0.4 }) };
  }

  function mesh(geo, mat, parent, shadow) {
    const m = new T.Mesh(geo, mat);
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    (parent || world).add(m);
    return m;
  }
  function box(w, h, d, mat, x, y, z, parent) { const m = mesh(new T.BoxGeometry(w, h, d), mat, parent); m.position.set(x || 0, y || 0, z || 0); return m; }
  // a tube between two three-space points
  function rod(a, b, r, mat, parent) {
    const dir = new T.Vector3().subVectors(b, a); const L = dir.length();
    const m = mesh(new T.CylinderGeometry(r, r, L, 14), mat, parent);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.anisotropy = 8; t.encoding = T.sRGBEncoding;
    return t;
  }

  function tileTexture() {
    return canvasTex(1024, 1024, (g, W) => {
      const s = W / 6;
      g.fillStyle = '#cdd3db'; g.fillRect(0, 0, W, W);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        const x = i * s, y = j * s;
        const grd = g.createLinearGradient(x, y, x + s, y + s);
        grd.addColorStop(0, '#e3e7ec'); grd.addColorStop(1, '#dce1e7');
        g.fillStyle = grd; g.fillRect(x + 1.5, y + 1.5, s - 3, s - 3);
        g.fillStyle = 'rgba(120,130,145,0.10)';
        for (let k = 0; k < 140; k++) g.fillRect(x + Math.random() * s, y + Math.random() * s, 1.3, 1.3);
        // interlocking tabs along the seams
        g.fillStyle = '#d3d8df';
        for (let k = 1; k < 6; k++) { g.fillRect(x + k * s / 6 - 5, y, 10, 4); g.fillRect(x, y + k * s / 6 - 5, 4, 10); }
      }
    });
  }

  function aprilTex(seed) {
    return canvasTex(64, 64, (g) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#111'; g.fillRect(6, 6, 52, 52);
      let r = seed * 9301 + 49297;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        r = (r * 9301 + 49297) % 233280;
        g.fillStyle = r / 233280 > 0.5 ? '#fff' : '#111';
        g.fillRect(14 + i * 6, 14 + j * 6, 6, 6);
      }
    });
  }

  function labelSprite(text, color, scale) {
    const t = canvasTex(512, 96, (g) => {
      g.font = '700 52px "Figtree Variable", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = color; g.fillText(text, 256, 50);
    });
    const sp = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    sp.scale.set(40 * (scale || 1), 7.5 * (scale || 1), 1);
    return sp;
  }

  // ---------- static field (true field coordinates) ----------
  function buildField() {
    // floor around the field
    const ground = mesh(new T.CircleGeometry(420, 64), new T.MeshStandardMaterial({ color: '#f1f3f6', roughness: 1 }), world);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.4;
    const grid = new T.GridHelper(600, 50, '#dfe4ea', '#e7ebf0'); grid.position.y = -0.35; world.add(grid);
    // tiles
    const tiles = mesh(new T.PlaneGeometry(144, 144), new T.MeshStandardMaterial({ map: tileTexture(), roughness: 0.92 }), world);
    tiles.rotation.x = -Math.PI / 2; tiles.castShadow = false;
    // alliance areas (97 x 54 outside each alliance wall)
    for (const red of [false, true]) {
      const pad = mesh(new T.PlaneGeometry(54, 97), new T.MeshStandardMaterial({ color: red ? '#f6d9dc' : '#d9e6f7', roughness: 1 }), world);
      pad.rotation.x = -Math.PI / 2; pad.position.set(red ? -72 - 29 : 72 + 29, -0.3, 0); pad.castShadow = false;
      const lab = labelSprite(red ? 'RED ALLIANCE' : 'BLUE ALLIANCE', red ? TEAM.RED : TEAM.BLUE, 1.1);
      lab.position.set(red ? -100 : 100, 6, 0); world.add(lab);
    }
    const aud = labelSprite('AUDIENCE', '#8a95a0'); aud.position.set(0, 4, 88); world.add(aud);
    // perimeter: clear panels, aluminium rails, posts
    const H = 12;
    for (const [x, z, w, d] of [[0, 72.6, 146, 1.2], [0, -72.6, 146, 1.2], [72.6, 0, 1.2, 146], [-72.6, 0, 1.2, 146]]) {
      const p = box(w, H, d, M.poly, x, H / 2, z); p.castShadow = false;
      box(w + 0.6, 1.2, d + 0.6, M.alu, x, H, z);
      box(w + 0.6, 1.6, d + 0.6, M.aluDark, x, 0.8, z);
    }
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) {
      box(1.6, H + 1, 1.6, M.alu, -72.6 + i * 24.2, H / 2, s * 72.6);
      box(1.6, H + 1, 1.6, M.alu, s * 72.6, H / 2, -72.6 + i * 24.2);
    }
    // tape
    const tapeM = (c) => new T.MeshBasicMaterial({ color: c });
    const strip = (x0, y0, x1, y1, color) => {
      const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      const m = new T.Mesh(new T.PlaneGeometry(w, h), tapeM(color)); m.rotation.x = -Math.PI / 2;
      const v = V((x0 + x1) / 2, (y0 + y1) / 2); m.position.set(v.x, 0.06, v.z); world.add(m);
    };
    // loading zones (tape on the three field-facing sides)
    strip(133, 24.5, 134, 47.5, TEAM.BLUE); strip(133, 24.5, 144, 25.5, TEAM.BLUE); strip(133, 46.5, 144, 47.5, TEAM.BLUE);
    strip(10, 96.5, 11, 119.5, TEAM.RED); strip(0, 96.5, 11, 97.5, TEAM.RED); strip(0, 118.5, 11, 119.5, TEAM.RED);
    // gardens (two 1 in strips = 23 x 2 in)
    strip(121, 142, 144, 144, TEAM.BLUE); strip(0, 0, 23, 2, TEAM.RED);
    // flowers
    for (const [x, y, rot, team] of [[141, 96, 0, 'BLUE'], [96, 3, -Math.PI / 2, 'BLUE'], [3, 48, Math.PI, 'RED'], [48, 141, Math.PI / 2, 'RED']]) buildFlower(x, y, rot);
    buildFrame();
  }

  function buildFlower(x, y, rot) {
    const g = new T.Group(); const v = V(x, y); g.position.copy(v); g.rotation.y = rot; world.add(g);
    // local +x points at the wall
    const ring = (r1, r2, h, yy, mat) => {
      const shape = new T.Shape(); shape.absarc(0, 0, r2, 0, Math.PI * 2, false);
      const hole = new T.Path(); hole.absarc(0, 0, r1, 0, Math.PI * 2, true); shape.holes.push(hole);
      const m = mesh(new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 28 }), mat, g);
      m.rotation.x = -Math.PI / 2; m.position.y = yy; return m;
    };
    ring(1.4, 2.6, 0.43, 0, M.black);                          // bottom ring, 2.79 in hole
    box(1.2, 6, 1.2, M.aluDark, 2.3, 3.4, 0, g);               // square extrusion on the wall side (retrieval opening 3.55 tall)
    ring(2.1, 3.0, 0.8, 4.0, M.black);                         // middle ring
    for (const [px, pz] of [[1.9, 1.9], [-1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]]) {
      const p = mesh(new T.CylinderGeometry(0.42, 0.42, 16.7, 12), M.green, g); p.position.set(px, 4.8 + 8.35, pz);
    }
    // gold top plate: an octagon with the 4 in opening, at 21.5 in
    const oct = new T.Shape();
    for (let i = 0; i < 8; i++) { const a = (i * 45 + 22.5) * Math.PI / 180; const px = 3.6 * Math.cos(a), pz = 3.6 * Math.sin(a); i ? oct.lineTo(px, pz) : oct.moveTo(px, pz); }
    const h = new T.Path(); h.absarc(0, 0, 2, 0, Math.PI * 2, true); oct.holes.push(h);
    const plate = mesh(new T.ExtrudeGeometry(oct, { depth: 0.6, bevelEnabled: false, curveSegments: 24 }), M.gold, g);
    plate.rotation.x = -Math.PI / 2; plate.position.y = 21.5;
    // purple backstop (1.25 in tall) on the wall side
    const bs = mesh(new T.CylinderGeometry(3.2, 3.2, 1.25, 20, 1, true, -Math.PI / 3, (2 * Math.PI) / 3), M.purple, g);
    bs.material = M.purple; bs.position.set(0, 22.7, 0); bs.rotation.y = Math.PI / 2;
  }

  function buildFrame() {
    const H = S.HIVE;
    const bx = H.frameW / 2, by = H.frameD / 2, apexX = 19.3, apexZ = H.pivotZ + 1.6;
    // base strips (under the tiles, drawn flush)
    for (const sx of [-1, 1]) box(2, 0.3, H.frameD, M.aluDark, sx * bx, 0.15, 0);
    for (const sz of [-1, 1]) box(H.frameW, 0.3, 1.6, M.aluDark, 0, 0.15, sz * by);
    for (const sx of [-1, 1]) {
      const apex = new T.Vector3(sx * apexX, apexZ, 0);
      rod(new T.Vector3(sx * bx, 0.3, by), apex, 0.9, M.alu);
      rod(new T.Vector3(sx * bx, 0.3, -by), apex, 0.9, M.alu);
      rod(new T.Vector3(sx * bx, 6, by * 0.86), new T.Vector3(sx * bx, 6, -by * 0.86), 0.55, M.alu);   // lower cross-brace
      box(3.6, 3.6, 3.6, M.aluDark, sx * apexX, apexZ, 0);
    }
    rod(new T.Vector3(-apexX, apexZ, 0), new T.Vector3(apexX, apexZ, 0), 1.1, M.alu);
    // BIOBUZZ panel under the crossbar, both faces
    const tex = canvasTex(1024, 192, (g, W, Hh) => {
      g.fillStyle = '#f6d75a'; g.fillRect(0, 0, W, Hh);
      g.strokeStyle = 'rgba(160,120,20,0.45)'; g.lineWidth = 3;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 22; c++) {
        const cx = c * 50 + (r % 2) * 25, cy = r * 38;
        g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(cx + 22 * Math.cos(a), cy + 22 * Math.sin(a)); } g.closePath(); g.stroke();
      }
      g.fillStyle = '#16202b'; g.font = '900 120px "Outfit Variable", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('BIOBUZZ', W / 2, Hh / 2 + 6);
    });
    const pm = new T.MeshStandardMaterial({ map: tex, roughness: 0.6, side: T.DoubleSide });
    const panel = mesh(new T.PlaneGeometry(30, 5.6), pm);
    panel.position.set(0, apexZ - 4.2, 0);
    // flower pots for pivots (the hives hang off these)
    for (const hx of [H.redX, H.blueX]) box(2.4, 3, 6, M.aluDark, hx - 72, H.pivotZ, 0);
  }

  // ---------- hives ----------
  function buildHive(team, hxTrue) {
    const H = S.HIVE;
    const g = new T.Group(); g.position.set(hxTrue - 72, H.pivotZ, 0); world.add(g);
    const frameM = M.team[team], panelM = M.cellPanel[team];
    // arm + damper
    box(2.2, 1.6, 2 * H.cellFar - 1, M.aluDark, 0, -2.4, 0, g);
    rod(new T.Vector3(0, -1.6, 3), new T.Vector3(0, -3.4, 8.5), 0.55, M.ink, g);
    const cells = {};
    // local z = -(field y - 72): the +y cell sits at negative local z
    for (const side of [1, -1]) {
      const cg = new T.Group(); g.add(cg);
      const zIn = -side * H.cellNear, zOut = -side * H.cellFar;
      const prof = [[-10, -1.4], [10, -1.4], [10, 6.2], [0, 12.6], [-10, 6.2]];
      const P = (i, zz) => new T.Vector3(prof[i][0], prof[i][1], zz);
      // tube frame on both faces + the five long edges
      for (let i = 0; i < 5; i++) {
        rod(P(i, zOut), P((i + 1) % 5, zOut), 0.6, frameM, cg);
        rod(P(i, zIn), P((i + 1) % 5, zIn), 0.5, frameM, cg);
        rod(P(i, zIn), P(i, zOut), 0.45, frameM, cg);
      }
      // polycarbonate: back face + four side faces (the outer face is the opening)
      const back = new T.Shape(prof.map(([u, v]) => new T.Vector2(u, v)));
      const bm = mesh(new T.ShapeGeometry(back), panelM, cg, false); bm.position.z = zIn;
      for (let i = 0; i < 5; i++) {
        const a = prof[i], b = prof[(i + 1) % 5];
        const geo = new T.BufferGeometry().setFromPoints([
          new T.Vector3(a[0], a[1], zIn), new T.Vector3(b[0], b[1], zIn), new T.Vector3(b[0], b[1], zOut),
          new T.Vector3(a[0], a[1], zIn), new T.Vector3(b[0], b[1], zOut), new T.Vector3(a[0], a[1], zOut)]);
        geo.computeVertexNormals();
        mesh(geo, panelM, cg, false);
      }
      // AprilTag cluster under the cell (4 tags)
      for (let k = 0; k < 4; k++) {
        const tag = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), new T.MeshBasicMaterial({ map: aprilTex(k + side * 7 + (team === 'RED' ? 30 : 0)) }));
        tag.rotation.x = Math.PI / 2; tag.position.set(-6.3 + k * 4.2, -1.65, (zIn + zOut) / 2); cg.add(tag);
      }
      // bottom bracket to the arm
      box(4, 1.2, 3, M.aluDark, 0, -1.9, -side * (H.cellNear + 1.5), cg);
      const fill = new T.Group(); cg.add(fill);
      cells[side === 1 ? 'R' : 'L'] = { group: cg, fill, n: -1, zOut };
    }
    return { group: g, cells, angle: 0, target: 0 };
  }

  // ---------- robot (18 x 18 in) ----------
  // ---------- robot (18 x 18 in): straight-edged aluminium build, no face ----------
  function brushedTex(base, streak) {
    return canvasTex(512, 512, (g, W, H) => {
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 1400; i++) {
        const y = Math.random() * H, l = 40 + Math.random() * 220, x = Math.random() * W;
        g.strokeStyle = `rgba(${streak},${(Math.random() * 0.10).toFixed(3)})`;
        g.lineWidth = 0.6 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke();
      }
    });
  }
  // channel rail texture: brushed aluminium with a row of dark mounting holes
  function channelTex() {
    return canvasTex(1024, 128, (g, W, H) => {
      g.fillStyle = '#c3c9d0'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(255,255,255,${(Math.random() * 0.12).toFixed(3)})`; const y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#2a3038';
      for (let x = 24; x < W; x += 43) { g.beginPath(); g.arc(x, H / 2, 11, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W, 6); g.fillRect(0, H - 6, W, 6);
    });
  }
  // side plate with rectangular lightening pockets
  function plateTex() {
    return canvasTex(512, 512, (g, W, H) => {
      g.fillStyle = '#bfc6ce'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(255,255,255,${(Math.random() * 0.1).toFixed(3)})`; const y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#39414b';
      for (const [x, y, w, h] of [[60, 70, 160, 140], [292, 70, 160, 140], [60, 300, 160, 140], [292, 300, 160, 140]]) g.fillRect(x, y, w, h);
      g.fillStyle = '#20262d';
      for (const [x, y] of [[30, 30], [482, 30], [30, 482], [482, 482], [256, 256]]) { g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); }
    });
  }
  function bumperFaceTex(team, label) {
    return canvasTex(1024, 192, (g, W, H) => {
      g.fillStyle = team === 'RED' ? '#a82632' : '#1b4f9e'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.08).toFixed(3)})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, W, 8);
      g.fillStyle = '#ffffff'; g.font = '800 128px "Figtree Variable", "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label || '30316', W / 2, H / 2 + 6);
    });
  }

  function buildRobot(ally) {
    const R = new T.Group(); world.add(R);
    const P = ally ? pparts : parts;
    const body = new T.Group(); R.add(body); P.body = body;
    const env = parts.env;
    const metal = (map, o) => new T.MeshStandardMaterial(Object.assign({ map, color: '#ffffff', metalness: 0.85, roughness: 0.32, envMap: env, envMapIntensity: 1.1 }, o || {}));
    const alu = metal(brushedTex('#c4cad1', '255,255,255'));
    const aluDark = metal(brushedTex('#7c858f', '255,255,255'), { roughness: 0.38 });
    const rail = ally ? metal(channelTex(), { color: '#a993ec', metalness: 0.7 }) : metal(channelTex());
    const plate = ally ? metal(plateTex(), { color: '#5a5f6a', roughness: 0.45 }) : metal(plateTex());
    const blackAnod = new T.MeshStandardMaterial({ color: '#1d2228', metalness: 0.6, roughness: 0.42, envMap: env });
    const rubber = new T.MeshStandardMaterial({ color: '#15181c', roughness: 0.9 });
    const gold = new T.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.9, roughness: 0.3, envMap: env });
    const poly = new T.MeshPhysicalMaterial({ color: '#dfe9f3', transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0, envMap: env, side: T.DoubleSide, depthWrite: false });
    const hubM = new T.MeshStandardMaterial({ color: '#2b3036', metalness: 0.3, roughness: 0.55, envMap: env });
    // local +x = front (intake), y up, z = left/right
    // chassis: two side U-channels, front and back cross channels, a belly plate
    for (const sz of [-1, 1]) box(16.4, 2, 1.5, rail, 0, 3.0, sz * 6.6, body);
    for (const sx of [-1, 1]) box(1.5, 2, 11.7, rail, sx * 7.45, 3.0, 0, body);
    box(14, 0.25, 11.6, aluDark, 0, 2.05, 0, body);
    // mecanum wheels outside the rails, motors inside
    for (const [x, z] of [[5.6, 7.9], [-5.6, 7.9], [5.6, -7.9], [-5.6, -7.9]]) {
      const w = mesh(new T.CylinderGeometry(2.05, 2.05, 1.5, 28), rubber, body); w.rotation.x = Math.PI / 2; w.position.set(x, 2.05, z);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const r = box(0.5, 0.42, 1.55, aluDark, x + Math.cos(a) * 2.0, 2.05 + Math.sin(a) * 2.0, z, body);
        r.rotation.set(0.6 * Math.sign(x * z), 0, a);
      }
      const hub = mesh(new T.CylinderGeometry(1.0, 1.0, 1.62, 6), alu, body); hub.rotation.x = Math.PI / 2; hub.position.set(x, 2.05, z);
      const mot = mesh(new T.CylinderGeometry(0.75, 0.75, 4, 20), blackAnod, body); mot.rotation.x = Math.PI / 2; mot.position.set(x, 2.6, z * 0.55);
      box(1.7, 1.7, 1.4, gold, x, 2.6, z * 0.76, body);
    }
    // bumpers: straight team-coloured blocks, numbers on the outer faces
    const face = { BLUE: new T.MeshStandardMaterial({ map: bumperFaceTex('BLUE', ally ? 'ALLY' : '30316'), roughness: 0.85 }), RED: new T.MeshStandardMaterial({ map: bumperFaceTex('RED', ally ? 'ALLY' : '30316'), roughness: 0.85 }) };
    const plain = { BLUE: new T.MeshStandardMaterial({ color: '#1b4f9e', roughness: 0.85 }), RED: new T.MeshStandardMaterial({ color: '#a82632', roughness: 0.85 }) };
    P.bumpers = [];
    P.bumperSet = (team) => P.bumpers.forEach(({ m, outer }) => {
      m.material = [0, 1, 2, 3, 4, 5].map((i) => (i === outer ? face[team] : plain[team]));
    });
    // [w, d, x, z, outer face index] (box faces: +x, -x, +y, -y, +z, -z)
    for (const [w, d, x, z, outer] of [[18.6, 2.2, 0, 8.2, 4], [18.6, 2.2, 0, -8.2, 5], [2.2, 14.2, -8.2, 0, 1]]) {
      const m = box(w, 3.6, d, plain.BLUE, x, 2.4, z, body); P.bumpers.push({ m, outer });
    }
    P.bumperSet('BLUE');
    // electronics: control hub + expansion hub stacked on standoffs
    box(4.6, 1.0, 5.9, hubM, -1.6, 4.6, -3.0, body);
    box(4.6, 1.0, 5.9, hubM, -1.6, 4.6, 3.0, body);
    for (const sz of [-3, 3]) box(4.7, 0.12, 2.2, new T.MeshStandardMaterial({ color: '#d3d8de', metalness: 0.2, roughness: 0.6 }), -1.6, 5.16, sz, body);
    // intake (front): two side plates, a top cross bar, black roller with surgical-tubing flaps
    for (const sz of [-1, 1]) {
      const p = box(5.2, 4.6, 0.25, plate, 8.4, 4.4, sz * 8.0, body);
      p.material = plate;
    }
    box(0.9, 0.9, 16.2, alu, 9.6, 6.4, 0, body);
    const roller = new T.Group(); roller.position.set(9.6, 2.9, 0); body.add(roller); P.roller = roller;
    const shaft = mesh(new T.CylinderGeometry(0.28, 0.28, 16.4, 6), alu, roller); shaft.rotation.x = Math.PI / 2;
    const drum = mesh(new T.CylinderGeometry(1.05, 1.05, 15.4, 6), blackAnod, roller); drum.rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const f = box(0.22, 3.2, 15.2, new T.MeshStandardMaterial({ color: '#3a4048', roughness: 0.8 }), 0, 0, 0, roller); f.rotation.z = (k * Math.PI) / 6; }
    // transfer ramp: polycarbonate floor and walls carrying pollen back to the shooter
    box(9, 0.18, 7.2, poly, 1.4, 5.3, 0, body);
    for (const sz of [-1, 1]) box(9, 2.4, 0.18, poly, 1.4, 6.4, sz * 3.6, body);
    P.hopper = [];
    for (let i = 0; i < 4; i++) { const b = mesh(M.pollenGeo, M.pollen, body); b.position.set(3.8 - i * 2.9, 6.8, 0); P.hopper.push(b); }
    // shooter tower (back): two pocketed side plates, flywheel, angled polycarb hood, motor + gearbox
    for (const sz of [-1, 1]) box(7.2, 12.4, 0.25, plate, -5.2, 9.2, sz * 4.3, body);
    for (const [x, y] of [[-8.6, 3.4], [-8.6, 15.2], [-1.8, 15.2]]) box(0.8, 0.8, 8.8, alu, x, y, 0, body);
    const fw = mesh(new T.CylinderGeometry(2.0, 2.0, 7.6, 32), blackAnod, body); fw.rotation.x = Math.PI / 2; fw.position.set(-6.4, 11.6, 0); P.flywheel = fw;
    const fwRim = mesh(new T.CylinderGeometry(2.05, 2.05, 0.4, 32), alu, body); fwRim.rotation.x = Math.PI / 2; fwRim.position.set(-6.4, 11.6, 0); P.flywheelRim = fwRim;
    for (const [w, h, x, y, rz] of [[6.4, 0.18, -4.2, 14.4, -0.35], [5, 0.18, -8.9, 13.6, 0.55]]) {
      const hp = box(w, h, 8.2, poly, x, y, 0, body); hp.rotation.z = rz;
    }
    const sm = mesh(new T.CylinderGeometry(0.85, 0.85, 3.6, 20), blackAnod, body); sm.rotation.x = Math.PI / 2; sm.position.set(-6.4, 11.6, 6.6);
    box(1.9, 1.9, 1.3, gold, -6.4, 11.6, 4.95, body);
    // Limelight on top of the shooter tower, looking out the back (the shooting side) toward the hive
    const llBody = box(1.8, 2.4, 3.8, blackAnod, -9.6, 16.4, 0, body);
    llBody.rotation.z = -0.25;
    const lens = mesh(new T.CylinderGeometry(0.55, 0.55, 0.3, 24), new T.MeshStandardMaterial({ color: '#0d1720', metalness: 0.2, roughness: 0.1, emissive: '#0e4a44' }), body);
    lens.rotation.z = Math.PI / 2 - 0.25; lens.position.set(-10.55, 16.15, 0);
    for (const sz of [-1.25, 1.25]) { const led = mesh(new T.BoxGeometry(0.14, 0.4, 0.7), new T.MeshBasicMaterial({ color: '#7ff0df' }), body); led.position.set(-10.5, 15.4, sz); }
    box(0.6, 1.6, 0.6, alu, -9.0, 15.0, 1.3, body);
    box(0.6, 1.6, 0.6, alu, -9.0, 15.0, -1.3, body);
    P.llLens = new T.Vector3(-10.7, 16.1, 0);
    // flower arm (front left, pivots down): straight aluminium bar with a bracket
    const arm = new T.Group(); arm.position.set(8.0, 7.6, -6.6); body.add(arm); P.arm = arm;
    box(7.6, 0.7, 1.0, alu, 3.8, 0, 0, arm);
    box(1.0, 1.4, 1.2, aluDark, 7.4, -0.6, 0, arm);
    box(1.4, 1.4, 1.4, blackAnod, 8.0, 7.6, -6.6, body);
    // a thin footprint outline on the floor
    const ring = new T.Mesh(new T.RingGeometry(12.7, 13.1, 4, 1), new T.MeshBasicMaterial({ color: '#5a6472', transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.rotation.z = Math.PI / 4; ring.position.y = 0.1; R.add(ring);
    if (ally) {
      // a violet beacon so the partner is easy to tell apart from above
      const bea = mesh(new T.CylinderGeometry(1.1, 1.1, 1.2, 20), new T.MeshStandardMaterial({ color: '#8a6fd1', emissive: '#4b3394', roughness: 0.4 }), body);
      bea.position.set(2.5, 8.3, 4.6);
    }
    // the Limelight's view cone (hidden until it is looking)
    const coneGeo = new T.ConeGeometry(1, 1, 40, 1, true); coneGeo.translate(0, -0.5, 0);
    P.llMat = new T.MeshBasicMaterial({ color: '#22b8a6', transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false });
    P.llCone = new T.Mesh(coneGeo, P.llMat); P.llCone.visible = false; world.add(P.llCone);
    const edgeGeo = new T.EdgesGeometry(new T.ConeGeometry(1, 1, 8, 1, true).translate(0, -0.5, 0));
    P.llEdge = new T.LineSegments(edgeGeo, new T.LineBasicMaterial({ color: '#22b8a6', transparent: true, opacity: 0.9 })); P.llEdge.visible = false; world.add(P.llEdge);
    return R;
  }

  // a soft studio environment so the metal has something to reflect
  function makeEnv() {
    const pm = new T.PMREMGenerator(renderer);
    const es = new T.Scene();
    const tex = canvasTex(64, 512, (g, W, H) => {
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.45, '#e6ecf3'); grd.addColorStop(0.55, '#9aa6b4'); grd.addColorStop(1, '#5d6976');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
    });
    es.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.MeshBasicMaterial({ map: tex, side: T.BackSide })));
    for (const [x, y, z] of [[30, 25, 0], [-25, 30, 20], [0, 35, -30]]) {
      const l = new T.Mesh(new T.PlaneGeometry(22, 8), new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }));
      l.position.set(x, y, z); l.lookAt(0, 0, 0); es.add(l);
    }
    const rt = pm.fromScene(es, 0.02);
    parts.env = rt.texture;
  }

  // ---------- dynamic per-sim things ----------
  function buildDynamic() {
    if (dyn) world.remove(dyn);
    dyn = new T.Group(); world.add(dyn);
    gardenMeshes = S.GARDEN_POLLEN.map((p) => {
      const [x, y] = trueXY(p); const m = mesh(M.pollenGeo, M.pollen, dyn); m.position.copy(V(x, y, 1.4)); return m;
    });
    flowerMeshes = {};
    for (const k of Object.keys(S.FLOWERS)) {
      const [x, y] = trueXY(S.FLOWERS[k]);
      flowerMeshes[k] = [0, 1, 2, 3].map((i) => { const m = mesh(M.pollenGeo, M.pollen, dyn); m.position.copy(V(x, y, 1.8 + i * 2.75)); return m; });
    }
    // path ribbons on the floor
    sim.steps.forEach((st) => {
      const pts = [];
      st.segs.forEach(([a, b], i) => { const A = truePt(a), B = truePt(b); if (i === 0) pts.push(V(A[0], A[1], 0.25)); pts.push(V(B[0], B[1], 0.25)); });
      if (pts.length < 2) return;
      const geo = new T.BufferGeometry().setFromPoints(pts);
      const mat = st.afterCut ? new T.LineDashedMaterial({ color: st.color, dashSize: 3, gapSize: 2 }) : new T.LineBasicMaterial({ color: st.color });
      const ln = new T.Line(geo, mat); if (st.afterCut) ln.computeLineDistances(); dyn.add(ln);
      for (const p of pts) { const d = new T.Mesh(new T.CircleGeometry(0.9, 16), new T.MeshBasicMaterial({ color: st.color })); d.rotation.x = -Math.PI / 2; d.position.copy(p).setY(0.27); dyn.add(d); }
    });
    if (sim.partner) {
      const pts = [];
      sim.partner.steps.forEach((st) => st.segs.forEach(([a, b]) => { const A = truePt(a), B = truePt(b); if (!pts.length) pts.push(V(A[0], A[1], 0.25)); pts.push(V(B[0], B[1], 0.25)); }));
      if (pts.length > 1) {
        const ln = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: '#8a6fd1', dashSize: 2.5, gapSize: 1.5 }));
        ln.computeLineDistances(); dyn.add(ln);
      }
    }
    partnerRobot.visible = !!sim.partner;
    parts.bumperSet(alliance);
    pparts.bumperSet(alliance);
    for (const h of Object.values(hives)) for (const c of Object.values(h.cells)) c.n = -1;
  }

  function cellTargetTrue(which, phiBlue) {
    const c = S.cellPoints(S.HIVE.blueX, which === 'R' ? 1 : -1, phiBlue);
    const p = truePt([c.target[0], c.target[1], 0]);
    return V(p[0], p[1], c.target[2]);
  }

  // point a robot's Limelight cone from its lens at the cell it is reading
  function aimCone(P, R, ll, phi) {
    if (!ll || !R || !R.visible) { P.llCone.visible = false; P.llEdge.visible = false; return; }
    R.updateMatrixWorld();
    const from = R.localToWorld(P.llLens.clone());
    const to = cellTargetTrue(ll.side, phi).add(new T.Vector3(0, -6, 0));   // the tag cluster under the cell
    const dir = to.clone().sub(from); const L = dir.length() + 3;
    for (const m of [P.llCone, P.llEdge]) {
      m.visible = true;
      m.position.copy(from);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), dir.clone().normalize());
      m.scale.set(L * 0.2, L, L * 0.2);
    }
    const col = ll.seen ? '#3cb77a' : '#22b8a6';
    P.llMat.color.set(col); P.llEdge.material.color.set(col);
    P.llSeen = ll.seen;
  }

  function update(st) {
    lastState = st;
    if (!built || !active) return;
    const p = truePt(st.pose);
    robot.position.copy(V(p[0], p[1], 0));
    robot.rotation.y = p[2] * Math.PI / 180;
    parts.hopper.forEach((b, i) => { b.visible = i < st.balls; });
    parts.arm.rotation.z = st.flowerDown ? -1.2 : 0.35;
    if (st.partner) {
      const q = truePt(st.partner.pose);
      partnerRobot.position.copy(V(q[0], q[1], 0));
      partnerRobot.rotation.y = q[2] * Math.PI / 180;
      pparts.hopper.forEach((b, i) => { b.visible = i < st.partner.balls; });
      pparts.arm.rotation.z = st.partner.flowerDown ? -1.2 : 0.35;
    }
    aimCone(parts, robot, st.ll, st.hivePhi);
    aimCone(pparts, partnerRobot, st.partner && st.partner.ll, st.hivePhi);
    gardenMeshes.forEach((m, i) => { m.visible = i < st.gardenLeft; });
    for (const k in flowerMeshes) flowerMeshes[k].forEach((m, i) => { m.visible = i < st.flowerLeft[k]; });
    // our hive (true frame): blue-frame phi maps to -phi on red
    const ours = alliance === 'RED' ? hives.RED : hives.BLUE;
    const other = alliance === 'RED' ? hives.BLUE : hives.RED;
    const phiTrue = alliance === 'RED' ? -st.hivePhi : st.hivePhi;
    ours.group.rotation.x = phiTrue * Math.PI / 180;
    other.group.rotation.x = (alliance === 'RED' ? 30 : -30) * Math.PI / 180;
    // pollen in flight (arc from the shooter to the cell opening)
    while (shotsGroup.children.length) shotsGroup.remove(shotsGroup.children[0]);
    for (const s of st.flying) {
      const p0 = truePt(s.from); const h = (p0[2] + 180) * Math.PI / 180;
      const start = V(p0[0] + 7 * Math.cos(h), p0[1] + 7 * Math.sin(h), 13);
      const end = cellTargetTrue(s.target, st.hivePhi);
      const pos = start.clone().lerp(end, s.f); pos.y += Math.sin(Math.PI * s.f) * 22;
      const m = new T.Mesh(M.pollenGeo, M.pollen); m.castShadow = true; m.position.copy(pos); shotsGroup.add(m);
    }
    // pollen that missed: hit a downward cell (or a swinging hive) and drops to the tiles
    for (const s of st.falling) {
      const from = cellTargetTrue(s.target, st.hivePhi);
      const pos = from.clone(); pos.x += s.f * 4; pos.y = Math.max(1.4, from.y - 60 * s.f * s.f);
      const m = new T.Mesh(M.pollenGeo, M.pollen); m.position.copy(pos); shotsGroup.add(m);
    }
    // pollen spilling out of the cell that just swung down
    for (const sp of st.spilling) {
      const from = cellTargetTrue(sp.cell, st.hivePhi);
      const tot = sp.n + (sp.nectar || 0);
      for (let i = 0; i < tot; i++) {
        const isN = i < (sp.nectar || 0);
        const pos = from.clone(); pos.x += (i - (tot - 1) / 2) * 3 * (0.4 + sp.f); pos.z += (i % 2 ? 2 : -2) * sp.f;
        pos.y = Math.max(isN ? 1.8 : 1.4, from.y - 55 * sp.f * sp.f);
        const m = new T.Mesh(isN ? M.nectarGeo : M.pollenGeo, isN ? M.nectar[alliance] : M.pollen); m.position.copy(pos); shotsGroup.add(m);
      }
    }
    // pollen resting in our cells (from the tip model in sim.js)
    const scored = st.inCell;
    for (const w of ['R', 'L']) {
      // on red, the blue-frame R cell is the true -y cell, which this hive calls L
      const c = ours.cells[alliance === 'RED' ? (w === 'R' ? 'L' : 'R') : w];
      const nn = (st.nectar && st.nectar[w]) || 0, np = Math.min(scored[w], 12);
      const n = nn * 100 + np + (alliance === 'RED' ? 0.5 : 0);
      if (c.n !== n) {
        while (c.fill.children.length) c.fill.remove(c.fill.children[0]);
        const sgn = Math.sign(c.zOut);
        // nectar sits against the back wall in a line (manual 10.4), pollen piles in front of it
        for (let i = 0; i < nn; i++) {
          const m = new T.Mesh(M.nectarGeo, M.nectar[alliance]);
          m.position.set(-5 + i * 4, 0.6, c.zOut - sgn * 2.2);
          c.fill.add(m);
        }
        for (let i = 0; i < np; i++) {
          const m = new T.Mesh(M.pollenGeo, M.pollen);
          m.position.set(-6.5 + (i % 5) * 3.1, 0.2 + Math.floor(i / 5) * 2.6 + (nn ? 0.4 : 0), c.zOut - sgn * (nn ? 6.5 + (i % 2) * 2.5 : 3 + (i % 2) * 4));
          c.fill.add(m);
        }
        c.n = n;
      }
    }
  }

  function frame(time) {
    if (!active) return;
    requestAnimationFrame(frame);
    const st = lastState;
    if (st) {
      parts.flywheel.rotation.y += st.flywheel ? 0.5 : 0;
      parts.flywheelRim.rotation.y = parts.flywheel.rotation.y;
      parts.roller.rotation.z -= st.intake ? 0.3 : 0;
      if (st.partner) {
        pparts.flywheel.rotation.y += st.partner.flywheel ? 0.5 : 0;
        pparts.flywheelRim.rotation.y = pparts.flywheel.rotation.y;
        pparts.roller.rotation.z -= st.partner.intake ? 0.3 : 0;
      }
      const pulse = 0.2 + 0.14 * (Math.sin(time / 180) + 1) / 2;
      for (const P of [parts, pparts]) if (P.llMat) P.llMat.opacity = P.llSeen ? 0.32 : pulse;
    }
    let target = new T.Vector3(0, cam.ty == null ? 20 : cam.ty, 0);
    if (cam.mode === 'follow' && robot) {
      target = robot.position.clone().setY(8);
      // swing round behind the robot (its shooter side), looking where the intake points
      const want = Math.PI - robot.rotation.y;
      let d = ((want - cam.theta) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (!cam.dragging) cam.theta += d * 0.06;
    }
    cam.target = cam.target ? cam.target.lerp(target, 0.1) : target;
    const r = cam.mode === 'follow' ? Math.min(cam.r, 110) : cam.r;
    camera.position.set(cam.target.x + r * Math.sin(cam.phi) * Math.cos(cam.theta), cam.target.y + r * Math.cos(cam.phi), cam.target.z + r * Math.sin(cam.phi) * Math.sin(cam.theta));
    camera.lookAt(cam.target);
    renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function setCam(mode) {
    cam.mode = mode;
    const blue = alliance !== 'RED';
    if (mode === 'driver') { cam.theta = blue ? 0.08 : Math.PI + 0.08; cam.phi = 0.92; cam.r = 225; }
    if (mode === 'audience') { cam.theta = Math.PI / 2; cam.phi = 1.0; cam.r = 230; }
    if (mode === 'top') { cam.theta = Math.PI / 2; cam.phi = 0.001; cam.r = 235; }
    if (mode === 'follow') { cam.phi = 1.05; cam.r = 70; }
    container.querySelectorAll('.camBar button').forEach((b) => b.classList.toggle('on', b.dataset.cam === mode));
  }

  function init() {
    T = window.THREE;
    if (!T) { container.insertAdjacentHTML('beforeend', '<p style="padding:20px">three.js did not load (vendor/three.min.js).</p>'); return; }
    renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    container.appendChild(renderer.domElement);
    camera = new T.PerspectiveCamera(40, 1, 1, 3000);
    scene = new T.Scene();
    scene.background = new T.Color('#f4f6f9');
    scene.fog = new T.Fog('#f4f6f9', 420, 900);
    scene.add(new T.HemisphereLight('#ffffff', '#cfd6df', 0.85));
    const sun = new T.DirectionalLight('#ffffff', 0.85);
    sun.position.set(70, 200, 90); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 10, far: 500 });
    scene.add(sun);
    const fill = new T.DirectionalLight('#dbe8ff', 0.3); fill.position.set(-120, 80, -60); scene.add(fill);
    world = new T.Group(); scene.add(world);
    mats();
    makeEnv();
    buildField();
    hives.RED = buildHive('RED', S.HIVE.redX);
    hives.BLUE = buildHive('BLUE', S.HIVE.blueX);
    robot = buildRobot(false);
    partnerRobot = buildRobot(true);
    shotsGroup = new T.Group(); world.add(shotsGroup);
    built = true;

    let drag = null;
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cam.dragging = true; dom.setPointerCapture(e.pointerId); });
    dom.addEventListener('pointermove', (e) => {
      if (!drag) return;
      cam.theta += (e.clientX - drag.x) * 0.008;
      cam.phi = Math.max(0.001, Math.min(1.45, cam.phi - (e.clientY - drag.y) * 0.006));
      drag = { x: e.clientX, y: e.clientY };
      if (cam.mode !== 'follow' && cam.mode !== 'free') setCam('free');
    });
    dom.addEventListener('pointerup', () => { drag = null; cam.dragging = false; });
    dom.addEventListener('wheel', (e) => { e.preventDefault(); cam.r = Math.max(40, Math.min(480, cam.r * (1 + e.deltaY * 0.001))); }, { passive: false });
    container.querySelectorAll('.camBar button').forEach((b) => b.addEventListener('click', () => setCam(b.dataset.cam)));
    window.addEventListener('resize', resize);
    setCam('driver');
  }

  function render(s, ally) {
    const allyChanged = ally !== alliance;
    sim = s; alliance = ally;
    if (!built) return;
    buildDynamic();
    if (allyChanged && cam.mode === 'driver') setCam('driver');
  }

  function setActive(on) {
    if (on && !built) init();
    active = on && built;
    if (active) {
      resize();
      if (sim) buildDynamic();
      if (lastState) update(lastState);
      requestAnimationFrame(frame);
    }
  }

  window.View3D = {
    attach(el) { container = el; },
    render, update, setActive, cam,
  };
})();
