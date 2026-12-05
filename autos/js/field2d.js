/*
 * field2d.js — top-down BIOBUZZ field as SVG (Pedro coordinates, inches; y up).
 * Geometry from the BIOBUZZ Competition Manual TU06, section 9:
 *   field 144 x 144 in, 24 in tiles
 *   hive frame 49.46 in (x) by 38.95 in (y) at its base, A-frames at both x ends, crossbar along x
 *   two hives 25.5 in apart (x 59.25 red, 84.75 blue), each an arm along y tipped 30 deg,
 *   cells 20 in wide, 12 in deep, from 9.42 to 21.46 in out from the pivot (fig 9-9, 9-10, 9-11)
 *   flowers on the walls (blue: x 144 at y 96, y 0 at x 96), gardens 23 x 2 in in opposite corners,
 *   loading zones 23 x 11 in on each alliance wall (fig 9-2, 9-3)
 * Drawn in the Simistry sticker style: ink outlines, pale fills, one blue accent.
 */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const S = window.AutoSim;
  const STEP_COLORS = ['#4a8fc0', '#3cb77a', '#c0a050', '#c060e0', '#c07a3a', '#5aaa88', '#c05555', '#6a7fd0', '#8a95a0', '#d08bb0'];
  const INK = '#16202b';
  const TEAM = { BLUE: '#2f6fc6', RED: '#d0454f' };
  const TEAM_SOFT = { BLUE: '#dce9f8', RED: '#f8dfe1' };

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const X = (x) => x;
  const Y = (y) => 144 - y;
  const pts = (arr) => arr.map((p) => `${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');

  let svg, gField, gHive, gPaths, gLive, robotG, armG, hopper = [], partnerG = null, pArmG = null, pHopper = [], llG, flyG, gardenBalls = [], flowerBalls = {}, cellFill = {};
  let alliance = 'BLUE', lastPhi = null;

  const tf = (p) => S.toAlliance(p, alliance);
  const tfXY = (xy) => { const p = tf([xy[0], xy[1], 0]); return [p[0], p[1]]; };

  function defs() {
    const d = el('defs', null, svg);
    d.innerHTML = `
      <pattern id="tiles" width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="#e9ecf0"/>
        <rect x="0.35" y="0.35" width="23.3" height="23.3" rx="0.5" fill="#edf0f3"/>
        <g fill="#dfe3e8">
          <path d="M9.6 0 h1 v0.7 a0.6 0.6 0 0 0 1.2 0 v-0.7 h1 v0.7 a0.6 0.6 0 0 0 1.2 0 v-0.7 h0"/>
          <path d="M0 9.6 v1 h0.7 a0.6 0.6 0 0 1 0 1.2 h-0.7 v1 h0.7 a0.6 0.6 0 0 1 0 1.2 h-0.7"/>
        </g>
        <g fill="#c9cfd6" opacity="0.5">
          <circle cx="5" cy="6" r="0.18"/><circle cx="15" cy="4" r="0.18"/><circle cx="19" cy="15" r="0.18"/>
          <circle cx="8" cy="18" r="0.18"/><circle cx="13" cy="12" r="0.18"/><circle cx="3" cy="14" r="0.18"/>
        </g>
      </pattern>
      <pattern id="honey" width="3.46" height="6" patternUnits="userSpaceOnUse">
        <path d="M1.73 0 L3.46 1 L3.46 3 L1.73 4 L0 3 L0 1 Z M1.73 4 L1.73 6" fill="none" stroke="#b08a1e" stroke-width="0.18" opacity="0.6"/>
      </pattern>
      <linearGradient id="alu" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#eef1f4"/><stop offset="0.45" stop-color="#b9c0c8"/><stop offset="0.55" stop-color="#d7dce1"/><stop offset="1" stop-color="#9aa3ad"/>
      </linearGradient>
      <linearGradient id="aluDark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#a7afb8"/><stop offset="0.5" stop-color="#7f8892"/><stop offset="1" stop-color="#9aa3ad"/>
      </linearGradient>
      <linearGradient id="anodDark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#4a4f5a"/><stop offset="0.5" stop-color="#2a2e36"/><stop offset="1" stop-color="#3a3f49"/>
      </linearGradient>
      <linearGradient id="violet" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#d9cff7"/><stop offset="0.45" stop-color="#9a83dc"/><stop offset="0.55" stop-color="#b6a5ea"/><stop offset="1" stop-color="#7a62c4"/>
      </linearGradient>
      <radialGradient id="llCone" cx="0" cy="0.5" r="1" fx="0" fy="0.5">
        <stop offset="0" stop-color="#22b8a6" stop-opacity="0.45"/><stop offset="1" stop-color="#22b8a6" stop-opacity="0.04"/>
      </radialGradient>
      <radialGradient id="llConeSeen" cx="0" cy="0.5" r="1" fx="0" fy="0.5">
        <stop offset="0" stop-color="#3cb77a" stop-opacity="0.5"/><stop offset="1" stop-color="#3cb77a" stop-opacity="0.06"/>
      </radialGradient>
      <radialGradient id="pollen" cx="35%" cy="32%" r="70%">
        <stop offset="0" stop-color="#fff6c2"/><stop offset="0.55" stop-color="#f6cf45"/><stop offset="1" stop-color="#d6a316"/>
      </radialGradient>
      <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="0.6" stdDeviation="0.7" flood-color="#16202b" flood-opacity="0.18"/>
      </filter>
      <marker id="chev" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto">
        <path d="M2 1.5 L7.5 5 L2 8.5" fill="none" stroke="context-stroke" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </marker>
      <marker id="shotHead" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto">
        <path d="M1 1 L9 5 L1 9 Z" fill="#c07a3a"/>
      </marker>`;
  }

  // ---------- field ----------
  function tube(parent, a, b, color, w) {
    el('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: INK, 'stroke-width': w + 0.5, 'stroke-linecap': 'round' }, parent);
    el('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: color, 'stroke-width': w, 'stroke-linecap': 'round' }, parent);
  }

  function text(parent, x, y, str, attrs) {
    const t = el('text', Object.assign({ x, y, 'font-family': 'Figtree Variable, system-ui', 'font-size': 2.5, fill: '#8a95a0', 'text-anchor': 'middle' }, attrs || {}), parent);
    t.textContent = str;
    return t;
  }

  function flower(parent, fx, fy, ours, wall) {
    // gold top plate (~6 in) with the 4 in opening, purple backstop on the wall side, 4 green pipes
    const g = el('g', { transform: `translate(${X(fx)} ${Y(fy)}) rotate(${wall})`, filter: 'url(#soft)' }, parent);
    const o = ours ? 1 : 0.55;
    const oct = [];
    for (let i = 0; i < 8; i++) { const a = (i * 45 + 22.5) * Math.PI / 180; oct.push(`${(3.4 * Math.cos(a)).toFixed(2)},${(3.4 * Math.sin(a)).toFixed(2)}`); }
    el('polygon', { points: oct.join(' '), fill: ours ? '#f0c768' : '#e4dccb', stroke: INK, 'stroke-width': 0.4, 'stroke-linejoin': 'round', opacity: o }, g);
    el('path', { d: 'M2.2 -3.2 Q3.9 0 2.2 3.2', fill: 'none', stroke: ours ? '#8b5cc8' : '#b9a9cf', 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: o }, g);
    for (const [px, py] of [[-2.1, -2.1], [2.1, -2.1], [2.1, 2.1], [-2.1, 2.1]]) el('circle', { cx: px, cy: py, r: 0.55, fill: ours ? '#5bb36a' : '#b7cdb9', stroke: INK, 'stroke-width': 0.25, opacity: o }, g);
    el('circle', { r: 2, fill: '#fff', stroke: INK, 'stroke-width': 0.35, opacity: o }, g);
    el('circle', { r: 1.4, fill: 'none', stroke: '#2a2f36', 'stroke-width': 0.3, opacity: 0.5 * o }, g);
  }

  function buildField() {
    gField = el('g', null, svg);
    // alliance areas outside the field (97 in wide, centred on each alliance wall)
    for (const red of [false, true]) {
      const col = red ? TEAM.RED : TEAM.BLUE;
      el('rect', { x: red ? -15.5 : 145.5, y: Y(120.5), width: 14, height: 97, rx: 2.5, fill: red ? '#fbeaec' : '#e6effa', stroke: col, 'stroke-width': 0.35, 'stroke-opacity': 0.5 }, gField);
      text(gField, red ? -8.5 : 152.5, 72, red ? 'RED ALLIANCE' : 'BLUE ALLIANCE', {
        transform: `rotate(${red ? -90 : 90} ${red ? -8.5 : 152.5} 72)`, fill: col, 'font-weight': 750, 'font-size': 2.7, 'letter-spacing': 0.5, dy: 0.9 });
    }
    // floor + wall
    el('rect', { x: -1.6, y: -1.6, width: 147.2, height: 147.2, rx: 2.2, fill: '#ffffff', stroke: INK, 'stroke-width': 0.45, filter: 'url(#soft)' }, gField);
    el('rect', { x: 0, y: 0, width: 144, height: 144, fill: 'url(#tiles)' }, gField);
    for (let i = 1; i < 6; i++) {
      el('line', { x1: i * 24, y1: 0, x2: i * 24, y2: 144, stroke: '#d3d8de', 'stroke-width': 0.22 }, gField);
      el('line', { x1: 0, y1: i * 24, x2: 144, y2: i * 24, stroke: '#d3d8de', 'stroke-width': 0.22 }, gField);
    }
    el('rect', { x: 0, y: 0, width: 72, height: 144, fill: TEAM.RED, opacity: 0.025 }, gField);
    el('rect', { x: 72, y: 0, width: 72, height: 144, fill: TEAM.BLUE, opacity: 0.03 }, gField);
    el('rect', { x: -0.8, y: -0.8, width: 145.6, height: 145.6, rx: 1.4, fill: 'none', stroke: '#c3cad3', 'stroke-width': 1.6 }, gField);
    el('rect', { x: -0.8, y: -0.8, width: 145.6, height: 145.6, rx: 1.4, fill: 'none', stroke: '#ffffff', 'stroke-width': 0.4 }, gField);
    // tile labels
    for (let i = 0; i < 6; i++) {
      text(gField, 12 + i * 24, 149.3, String(i + 1), { 'font-family': 'JetBrains Mono Variable, monospace', 'font-size': 2.1, fill: '#adb4be' });
      text(gField, -4.2, 144 - (12 + i * 24) + 0.7, 'ABCDEF'[i], { 'font-family': 'JetBrains Mono Variable, monospace', 'font-size': 2.1, fill: '#adb4be' });
    }
    text(gField, 72, 153.6, 'AUDIENCE', { 'font-weight': 700, 'letter-spacing': 0.6, 'font-size': 2.3 });
    text(gField, 72, -5.6, 'BACK WALL', { 'font-weight': 700, 'letter-spacing': 0.6, 'font-size': 2.3 });

    // loading zones: 23 x 11, tape on three sides, open to the wall
    for (const red of [false, true]) {
      const col = red ? TEAM.RED : TEAM.BLUE;
      const g = el('g', null, gField);
      const x0 = red ? 0 : 133, y0 = red ? 96.5 : 24.5, w = 11, h = 23;
      el('rect', { x: x0, y: Y(y0 + h), width: w, height: h, fill: col, opacity: 0.07 }, g);
      const inner = red ? x0 + w : x0;
      el('path', { d: `M${red ? x0 : x0 + w} ${Y(y0 + h) + 0.5} H${inner + (red ? -0.5 : 0.5)} V${Y(y0) - 0.5} H${red ? x0 : x0 + w}`, fill: 'none', stroke: col, 'stroke-width': 1, 'stroke-linejoin': 'round' }, g);
      text(g, x0 + w / 2, Y(y0 + h / 2), 'LOADING', { transform: `rotate(${red ? 90 : -90} ${x0 + w / 2} ${Y(y0 + h / 2)})`, fill: col, 'font-weight': 750, 'font-size': 2.2, 'letter-spacing': 0.5, dy: 0.8, opacity: 0.85 });
    }
    // gardens: 23 x 2 in strips of tape in opposite corners
    for (const red of [false, true]) {
      const col = red ? TEAM.RED : TEAM.BLUE;
      const gx = red ? 0 : 121, gy = red ? 0 : 142;
      el('rect', { x: gx, y: Y(gy + 2), width: 23, height: 2, rx: 0.3, fill: col, opacity: 0.9 }, gField);
      text(gField, red ? 25 : 119, Y(red ? 1 : 143) + 0.8, 'garden', { 'text-anchor': red ? 'start' : 'end', fill: col, 'font-weight': 650, 'font-size': 2.3 });
    }
    // flowers (ours bright)
    const flowers = [[141, 96, 'BLUE', 0], [96, 3, 'BLUE', 90], [3, 48, 'RED', 180], [48, 141, 'RED', -90]];
    for (const [fx, fy, team, rot] of flowers) flower(gField, fx, fy, team === alliance, rot);

    // our pollen (garden + one stack per flower) so it can disappear when collected
    gardenBalls = S.GARDEN_POLLEN.map((p) => {
      const [x, y] = tfXY(p);
      return el('circle', { cx: X(x), cy: Y(y), r: 1.4, fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.25 }, gField);
    });
    flowerBalls = {};
    for (const k of Object.keys(S.FLOWERS)) {
      const [x, y] = tfXY(S.FLOWERS[k]);
      flowerBalls[k] = el('circle', { cx: X(x), cy: Y(y), r: 1.35, fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.25 }, gField);
    }

    gHive = el('g', null, svg);
    lastPhi = null;
    drawHive(30);

    // key poses (hover for coordinates)
    const pm = el('g', null, svg);
    for (const k of Object.keys(S.POSE_LABELS)) {
      const p = tf(S.P[k]);
      const g = el('g', { transform: `translate(${X(p[0])} ${Y(p[1])})` }, pm);
      el('rect', { x: -0.8, y: -0.8, width: 1.6, height: 1.6, rx: 0.3, fill: '#fff', stroke: '#adb4be', 'stroke-width': 0.3, transform: 'rotate(45)' }, g);
      el('title', null, g).textContent = `${S.POSE_LABELS[k]}  (${p[0].toFixed(1)}, ${p[1].toFixed(1)}, ${p[2].toFixed(0)}°)`;
    }
  }

  // ---------- hive (redrawn when it tips) ----------
  function drawHive(phiOurs) {
    while (gHive.firstChild) gHive.removeChild(gHive.firstChild);
    const H = S.HIVE;
    const fx0 = 72 - H.frameW / 2, fx1 = 72 + H.frameW / 2, fy0 = 72 - H.frameD / 2, fy1 = 72 + H.frameD / 2;
    // mounting strips under the tiles (base of the frame)
    el('rect', { x: fx0, y: Y(fy1), width: H.frameW, height: H.frameD, rx: 1, fill: 'rgba(22,32,43,0.025)', stroke: '#b8c0ca', 'stroke-width': 0.35, 'stroke-dasharray': '1.2 0.9' }, gHive);
    // shadow under the hive
    el('ellipse', { cx: 72, cy: Y(72), rx: 30, ry: 22, fill: INK, opacity: 0.045 }, gHive);
    // A-frame legs: base corners up to the apex at each end of the crossbar
    const apexX = [72 - 19.3, 72 + 19.3];
    for (const [bx, ax] of [[fx0, apexX[0]], [fx1, apexX[1]]]) {
      tube(gHive, [bx, fy0], [ax, 72], '#c9ced6', 1.1);
      tube(gHive, [bx, fy1], [ax, 72], '#c9ced6', 1.1);
      tube(gHive, [bx, fy0], [bx, fy1], '#d7dbe1', 1.0);
    }
    // the hives (both alliances): cells drawn back to front by height
    // everything is built in blue coords (ours = the x 84.75 hive) and turned 180 deg for red
    const other = alliance === 'RED' ? 'BLUE' : 'RED';
    const hives = [
      { team: other, hx: H.redX, phi: -30 },          // the other alliance's hive, resting
      { team: alliance, hx: H.blueX, phi: phiOurs },
    ];
    const shapes = [];
    for (const h of hives) {
      const col = TEAM[h.team];
      for (const side of [1, -1]) {
        const c = S.cellPoints(h.hx, side, h.phi);
        const z = (c.outer[3][2] + c.inner[3][2]) / 2;
        shapes.push({ z, c, col, team: h.team, side, h });
      }
    }
    // arms + pivots first
    for (const h of hives) {
      const ends = [1, -1].map((s) => tfXY([h.hx, 72 + s * 21.46 * Math.cos(h.phi * Math.PI / 180)]));
      tube(gHive, ends[0], ends[1], '#9aa3ad', 1.3);
    }
    shapes.sort((a, b) => a.z - b.z);
    cellFill = {};
    for (const s of shapes) {
      const g = el('g', null, gHive);
      const inner = s.c.inner.map((p) => tfXY(p)), outer = s.c.outer.map((p) => tfXY(p));
      const raised = s.c.outer[3][2] > S.HIVE.pivotZ + 5;     // the up cell
      const soft = TEAM_SOFT[s.team];
      // body: hull of both faces
      const hull = hullOf([...inner, ...outer]);
      el('polygon', { points: pts(hull), fill: soft, 'fill-opacity': raised ? 0.85 : 0.6, stroke: 'none' }, g);
      // side edges
      for (let i = 0; i < 5; i++) {
        el('line', { x1: X(inner[i][0]), y1: Y(inner[i][1]), x2: X(outer[i][0]), y2: Y(outer[i][1]), stroke: s.col, 'stroke-width': 0.55, 'stroke-linecap': 'round', opacity: 0.9 }, g);
      }
      el('polygon', { points: pts(inner), fill: 'none', stroke: s.col, 'stroke-width': 0.7, 'stroke-linejoin': 'round' }, g);
      // the opening (outer face): bright when it faces up
      const open = el('polygon', { points: pts(outer), fill: raised ? '#ffffff' : soft, 'fill-opacity': raised ? 0.9 : 0.5, stroke: s.col, 'stroke-width': 0.95, 'stroke-linejoin': 'round' }, g);
      // rivets on the opening's frame
      for (let i = 0; i < 5; i++) {
        const a = outer[i], b = outer[(i + 1) % 5];
        el('circle', { cx: X((a[0] + b[0]) / 2), cy: Y((a[1] + b[1]) / 2), r: 0.22, fill: '#fff' }, g);
      }
      el('polygon', { points: pts(hull), fill: 'none', stroke: INK, 'stroke-width': 0.35, 'stroke-linejoin': 'round', opacity: 0.8 }, g);
      if (s.team === alliance) cellFill[s.side === 1 ? 'R' : 'L'] = { g, outer, open };
    }
    // crossbar + BIOBUZZ panel on top
    tube(gHive, [apexX[0], 72], [apexX[1], 72], '#b8bfc8', 1.4);
    const panel = el('g', { filter: 'url(#soft)' }, gHive);
    el('rect', { x: 72 - 9, y: Y(72) - 1.25, width: 18, height: 2.5, rx: 0.6, fill: '#f6d75a', stroke: INK, 'stroke-width': 0.35 }, panel);
    el('rect', { x: 72 - 9, y: Y(72) - 1.25, width: 18, height: 2.5, rx: 0.6, fill: 'url(#honey)' }, panel);
    text(panel, 72, Y(72) + 0.72, 'BIOBUZZ', { fill: INK, 'font-weight': 900, 'font-size': 1.9, 'font-family': 'Outfit Variable, system-ui', 'letter-spacing': 0.15 });
    for (const h of hives) {
      const p = tfXY([h.hx, 72]);
      el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 1.15, fill: '#fff', stroke: INK, 'stroke-width': 0.4 }, gHive);
      el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 0.4, fill: INK }, gHive);
    }
    lastPhi = phiOurs;
  }

  function hullOf(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }

  // ---------- robot ----------
  function robotShape(parent, opts) {
    const g = el('g', null, parent);
    const team = TEAM[alliance];
    const ally = !!opts.partner;
    if (opts.ghost) {
      el('rect', { x: -9, y: -9, width: 18, height: 18, rx: 0.5, fill: '#ffffff', 'fill-opacity': 0.55, stroke: opts.color, 'stroke-width': 0.45, 'stroke-dasharray': '1.2 0.8' }, g);
      el('rect', { x: 7.6, y: -8, width: 1.6, height: 16, rx: 0.2, fill: '#3cb77a', opacity: 0.6 }, g);
      el('rect', { x: -9.6, y: -4, width: 1.6, height: 8, rx: 0.2, fill: '#c07a3a', opacity: 0.6 }, g);
      if (opts.label) text(g, 0, 1.1, opts.label, { fill: opts.color, 'font-weight': 800, 'font-size': 3.4, 'font-family': 'Outfit Variable, system-ui' });
      return g;
    }
    // straight-edged aluminium build seen from above (front = +x)
    el('rect', { x: -10, y: -10, width: 20, height: 20, rx: 0.6, fill: INK, opacity: 0.12, transform: 'translate(0.5 0.7)' }, g);
    // bumpers
    el('rect', { x: -9.3, y: -9.3, width: 18.6, height: 18.6, rx: 0.5, fill: team, stroke: '#0f151c', 'stroke-width': 0.35 }, g);
    for (const yy of [-8.2, 8.2]) text(g, 0, yy, ally ? 'ALLY' : '30316', { fill: '#fff', 'font-weight': 800, 'font-size': 1.6, dy: 0.55, 'letter-spacing': ally ? 0.5 : 0.1 });
    // belly plate + side U-channels + cross channels (the partner's frame is black anodised with violet accents)
    el('rect', { x: -7.2, y: -7.2, width: 14.4, height: 14.4, fill: ally ? 'url(#anodDark)' : 'url(#aluDark)', stroke: '#0f151c', 'stroke-width': 0.25 }, g);
    for (const yy of [-7.35, 5.85]) {
      el('rect', { x: -8.2, y: yy, width: 16.4, height: 1.5, fill: ally ? 'url(#violet)' : 'url(#alu)', stroke: '#0f151c', 'stroke-width': 0.22 }, g);
      for (let x = -7.4; x < 8; x += 1.2) el('circle', { cx: x, cy: yy + 0.75, r: 0.22, fill: '#39414b' }, g);
    }
    for (const xx of [-8.2, 6.7]) el('rect', { x: xx, y: -5.85, width: 1.5, height: 11.7, fill: ally ? 'url(#violet)' : 'url(#alu)', stroke: '#0f151c', 'stroke-width': 0.22 }, g);
    // control + expansion hubs
    for (const yy of [-6, 0.2]) {
      el('rect', { x: -3.9, y: yy + 0.3, width: 4.6, height: 5.4, fill: '#2b3036', stroke: '#0f151c', 'stroke-width': 0.2 }, g);
      el('rect', { x: -3.5, y: yy + 2.2, width: 3.8, height: 1.4, fill: '#d3d8de', opacity: 0.85 }, g);
    }
    // transfer ramp (polycarb) down the middle
    el('rect', { x: -3, y: -3.6, width: 9, height: 7.2, fill: '#dfe9f3', 'fill-opacity': 0.55, stroke: '#7d8a99', 'stroke-width': 0.2 }, g);
    // intake: side plates, cross bar, roller
    for (const yy of [-8.1, 7.85]) el('rect', { x: 5.8, y: yy, width: 5.2, height: 0.25, fill: '#9aa3ad' }, g);
    el('rect', { x: 8.6, y: -8, width: 2.2, height: 16, fill: '#1d2228', stroke: '#0f151c', 'stroke-width': 0.2 }, g);
    for (let i = -7.2; i <= 7.2; i += 1.6) el('line', { x1: 8.7, y1: i, x2: 10.7, y2: i, stroke: '#4a525c', 'stroke-width': 0.25 }, g);
    el('rect', { x: 9.15, y: -8.1, width: 0.9, height: 16.2, fill: 'url(#alu)', opacity: 0.9 }, g);
    // shooter tower at the back: pocketed plates, flywheel, motor
    for (const yy of [-4.45, 4.2]) el('rect', { x: -8.8, y: yy, width: 7.2, height: 0.25, fill: '#c4cad1', stroke: '#0f151c', 'stroke-width': 0.12 }, g);
    el('rect', { x: -8.4, y: -3.8, width: 4, height: 7.6, fill: '#1d2228', stroke: '#0f151c', 'stroke-width': 0.2, class: 'fly' }, g);
    el('rect', { x: -8.4, y: -3.8, width: 4, height: 0.5, fill: '#c4cad1' }, g);
    el('rect', { x: -8.4, y: 3.3, width: 4, height: 0.5, fill: '#c4cad1' }, g);
    el('rect', { x: -7.3, y: 4.6, width: 1.9, height: 3.4, fill: '#1d2228' }, g);
    el('rect', { x: -7.3, y: 4.45, width: 1.9, height: 1.2, fill: '#c9a24a' }, g);
    // Limelight on top of the shooter tower, lens looking out the back (toward the hive when shooting)
    el('rect', { x: -6.9, y: -1.9, width: 2.3, height: 3.8, rx: 0.3, fill: '#1d2228', stroke: '#0f151c', 'stroke-width': 0.2 }, g);
    el('rect', { x: -6.6, y: -1.5, width: 0.35, height: 3, fill: '#22b8a6', opacity: 0.85 }, g);
    el('circle', { cx: -7.05, cy: 0, r: 0.55, fill: '#0d1720', stroke: '#22b8a6', 'stroke-width': 0.18 }, g);
    // hopper of pollen on the ramp
    const balls = [];
    for (let i = 0; i < 4; i++) {
      balls.push(el('circle', { cx: 3.8 - i * 2.4, cy: 0, r: 1.15, fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.2 }, g));
    }
    if (ally) pHopper = balls; else hopper = balls;
    return g;
  }

  const place = (g, p) => g.setAttribute('transform', `translate(${X(p[0])} ${Y(p[1])}) rotate(${-p[2]})`);
  // keep a robot's name tag level: undo the body rotation, then sit it above the robot
  const uprightTag = (g, p) => { const t = g.querySelector(':scope > .nameTag'); if (t) t.setAttribute('transform', `rotate(${p[2]})`); };

  // ---------- public ----------
  function init(container) {
    svg = el('svg', { viewBox: '-18 -9 180 166', role: 'img', 'aria-label': 'BIOBUZZ field with the auto path' });
    container.appendChild(svg);
    defs();
  }

  function render(sim, ally) {
    alliance = ally;
    while (svg.childNodes.length > 1) svg.removeChild(svg.lastChild);
    buildField();
    gPaths = el('g', null, svg);
    gLive = el('g', null, svg);

    const used = [];
    sim.steps.forEach((st, i) => {
      const col = STEP_COLORS[i % STEP_COLORS.length];
      st.color = col;
      const g = el('g', { class: 'step', 'data-i': i }, gPaths);
      const off = [0, 1.1, -1.1][i % 3];
      let best = null;
      for (const [a0, b0] of st.segs) {
        const a = tf(a0), b = tf(b0);
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
        if (L < 0.3) continue;
        const nx = (-dy / L) * off, ny = (dx / L) * off;
        const A = [a[0] + nx, a[1] + ny], B = [b[0] + nx, b[1] + ny];
        el('line', { x1: X(A[0]), y1: Y(A[1]), x2: X(B[0]), y2: Y(B[1]), stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, g);
        const ln = el('line', { x1: X(A[0]), y1: Y(A[1]), x2: X(B[0]), y2: Y(B[1]), stroke: col, 'stroke-width': 1, 'stroke-linecap': 'round' }, g);
        if (st.afterCut) ln.setAttribute('stroke-dasharray', '2 1.3');
        if (L > 9) {
          for (const m of L > 30 ? [0.33, 0.7] : [0.55]) {
            const M0 = [A[0] + dx * (m - 0.01), A[1] + dy * (m - 0.01)], M1 = [A[0] + dx * m, A[1] + dy * m];
            el('line', { x1: X(M0[0]), y1: Y(M0[1]), x2: X(M1[0]), y2: Y(M1[1]), stroke: col, 'stroke-width': 1, 'marker-end': 'url(#chev)' }, g);
          }
        }
        if (!best || L > best.L) best = { L, A, B };
      }
      for (const ev of st.events) {
        const p = tf(ev.pose);
        if (ev.label === 'feed / shoot') {
          const h = (p[2] + 180) * Math.PI / 180;
          const x0 = p[0] + 11 * Math.cos(h), y0 = p[1] + 11 * Math.sin(h);
          const x1 = p[0] + 27 * Math.cos(h), y1 = p[1] + 27 * Math.sin(h);
          el('line', { x1: X(x0), y1: Y(y0), x2: X(x1), y2: Y(y1), stroke: '#c07a3a', 'stroke-width': 0.8, 'stroke-dasharray': '1.4 1', 'stroke-linecap': 'round', 'marker-end': 'url(#shotHead)' }, g);
        } else if (ev.label === 'intake') {
          const h = p[2] * Math.PI / 180;
          const sx = p[0] + 13 * Math.cos(h), sy = p[1] + 13 * Math.sin(h);
          const sp = el('g', { transform: `translate(${X(sx)} ${Y(sy)})` }, g);
          el('path', { d: 'M0 -2.2 L0.55 -0.55 L2.2 0 L0.55 0.55 L0 2.2 L-0.55 0.55 L-2.2 0 L-0.55 -0.55 Z', fill: '#3cb77a', stroke: INK, 'stroke-width': 0.25 }, sp);
        }
      }
      if (st.endPose && st.segs.length) place(robotShape(g, { ghost: true, color: col }), tf(st.endPose));
      // number badge
      let c;
      if (best) { c = [(best.A[0] + best.B[0]) / 2, (best.A[1] + best.B[1]) / 2]; if (best.L < 12) c[0] += alliance === 'RED' ? -7 : 7; }
      else { const p = tf(st.endPose || sim.startPose); c = [p[0] + (alliance === 'RED' ? -11 : 11), p[1]]; }
      for (let k = 0; k < 14 && used.some((u) => Math.hypot(u[0] - c[0], u[1] - c[1]) < 6.2); k++) c[1] += 6.2;
      used.push(c);
      const bg = el('g', { transform: `translate(${X(c[0])} ${Y(c[1])})`, filter: 'url(#soft)' }, g);
      el('circle', { r: 2.7, fill: col, stroke: '#fff', 'stroke-width': 0.6 }, bg);
      text(bg, 0, 1, String(i + 1), { fill: '#fff', 'font-weight': 800, 'font-size': 2.9, 'font-family': 'Outfit Variable, system-ui' });
    });

    if (sim.cut) {
      const p = tf(sim.cut.pose);
      const g = el('g', { transform: `translate(${X(p[0])} ${Y(p[1])})`, filter: 'url(#soft)' }, gPaths);
      el('circle', { r: 3, fill: '#fff', stroke: INK, 'stroke-width': 0.5 }, g);
      el('path', { d: 'M-1.3 -1.3 L1.3 1.3 M1.3 -1.3 L-1.3 1.3', stroke: INK, 'stroke-width': 0.7, 'stroke-linecap': 'round' }, g);
      const lb = el('g', { transform: 'translate(3.6 -5.2)' }, g);
      el('rect', { x: 0, y: -2.4, width: 8.6, height: 3.8, rx: 1.9, fill: INK }, lb);
      text(lb, 4.3, 0.35, '27 s', { fill: '#fff', 'font-weight': 750, 'font-size': 2.3 });
    }

    // the alliance partner's path: one violet line, no badges
    if (sim.partner) {
      const g = el('g', { class: 'partnerPath', opacity: 0.85 }, gPaths);
      for (const st of sim.partner.steps) {
        for (const [a0, b0] of st.segs) {
          const a = tf(a0), b = tf(b0);
          const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
          if (L < 0.3) continue;
          el('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: '#fff', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, g);
          const ln = el('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: '#8a6fd1', 'stroke-width': 0.8, 'stroke-linecap': 'round', 'stroke-dasharray': '2.4 1.2' }, g);
          if (st.afterCut) ln.setAttribute('opacity', 0.6);
          if (L > 9) {
            const M0 = [a[0] + dx * 0.54, a[1] + dy * 0.54], M1 = [a[0] + dx * 0.55, a[1] + dy * 0.55];
            el('line', { x1: X(M0[0]), y1: Y(M0[1]), x2: X(M1[0]), y2: Y(M1[1]), stroke: '#8a6fd1', 'stroke-width': 0.8, 'marker-end': 'url(#chev)' }, g);
          }
        }
        for (const ev of st.events) {
          if (ev.label !== 'feed / shoot') continue;
          const p = tf(ev.pose), h = (p[2] + 180) * Math.PI / 180;
          const x0 = p[0] + 11 * Math.cos(h), y0 = p[1] + 11 * Math.sin(h), x1 = p[0] + 25 * Math.cos(h), y1 = p[1] + 25 * Math.sin(h);
          el('line', { x1: X(x0), y1: Y(y0), x2: X(x1), y2: Y(y1), stroke: '#8a6fd1', 'stroke-width': 0.7, 'stroke-dasharray': '1.2 1', 'stroke-linecap': 'round' }, g);
        }
      }
      place(robotShape(gPaths, { ghost: true, color: '#8a6fd1', label: 'P' }), tf(sim.partner.startPose));
    }

    // start ghost with a little flag
    const sp = tf(sim.startPose);
    place(robotShape(gPaths, { ghost: true, color: INK, label: 'S' }), sp);

    llG = el('g', null, gLive);
    flyG = el('g', null, gLive);
    partnerG = null; pArmG = null; pHopper = [];
    if (sim.partner) {
      partnerG = el('g', { filter: 'url(#soft)' }, gLive);
      const pb = robotShape(partnerG, { partner: true });
      pArmG = el('g', null, pb);
      el('rect', { x: 9.4, y: -7.1, width: 7.4, height: 1, fill: 'url(#violet)', stroke: '#0f151c', 'stroke-width': 0.22 }, pArmG);
      tag(partnerG, 'ALLY', '#8a6fd1');
    }
    robotG = el('g', { filter: 'url(#soft)' }, gLive);
    const body = robotShape(robotG, {});
    armG = el('g', null, body);
    el('rect', { x: 9.4, y: -7.1, width: 7.4, height: 1, fill: 'url(#alu)', stroke: '#0f151c', 'stroke-width': 0.22 }, armG);
    tag(robotG, '30316', TEAM[alliance]);
  }

  // a name flag that stays upright above a robot (counter-rotated in update)
  function tag(parent, str, color) {
    const g = el('g', { class: 'nameTag' }, parent);
    const w = str.length * 1.55 + 2.4;
    el('rect', { x: -w / 2, y: -15.4, width: w, height: 3.6, rx: 1.8, fill: color, stroke: '#fff', 'stroke-width': 0.4 }, g);
    text(g, 0, -12.75, str, { fill: '#fff', 'font-weight': 800, 'font-size': 2.3, 'font-family': 'Outfit Variable, system-ui', 'letter-spacing': 0.2 });
    return g;
  }

  // the Limelight's view: a wedge from the camera to the cell it is reading
  function drawLL(pose, ll, who) {
    if (!ll) return;
    const p = tf(pose);
    const h = (p[2] + 180) * Math.PI / 180;
    const ox = p[0] + 7.4 * Math.cos(h), oy = p[1] + 7.4 * Math.sin(h);
    const c = tfXY(S.CELLS[ll.side]);
    const ang = Math.atan2(c[1] - oy, c[0] - ox), L = Math.hypot(c[0] - ox, c[1] - oy) + 4, half = 0.24;
    const a1 = [ox + L * Math.cos(ang - half), oy + L * Math.sin(ang - half)], a2 = [ox + L * Math.cos(ang + half), oy + L * Math.sin(ang + half)];
    const g = el('g', null, llG);
    const col = ll.seen ? '#3cb77a' : '#22b8a6';
    el('path', { d: `M${X(ox)} ${Y(oy)} L${X(a1[0])} ${Y(a1[1])} A${L} ${L} 0 0 1 ${X(a2[0])} ${Y(a2[1])} Z`,
      fill: col, 'fill-opacity': ll.seen ? 0.2 : 0.13, stroke: col, 'stroke-width': 0.35, 'stroke-dasharray': ll.seen ? '' : '1.2 0.8', 'stroke-linejoin': 'round' }, g);
    // scan line sweeping across the wedge while it is still looking
    if (!ll.seen) {
      const k = (Math.sin(performance.now() / 260) + 1) / 2, a = ang - half + 2 * half * k;
      el('line', { x1: X(ox), y1: Y(oy), x2: X(ox + L * Math.cos(a)), y2: Y(oy + L * Math.sin(a)), stroke: col, 'stroke-width': 0.45, opacity: 0.8 }, g);
    }
    // the AprilTag cluster on the cell (4 tags), outlined while being read
    const tg = el('g', { transform: `translate(${X(c[0])} ${Y(c[1])})` }, g);
    for (const [dx, dy] of [[-2.2, -1.1], [-0.7, -1.1], [0.8, -1.1], [2.3, -1.1]]) {
      el('rect', { x: dx - 0.6, y: dy - 0.6, width: 1.2, height: 1.2, fill: ll.seen ? '#16202b' : '#ffffff', stroke: '#16202b', 'stroke-width': 0.18 }, tg);
    }
    // label
    const lx = (ox + c[0]) / 2, ly = (oy + c[1]) / 2;
    const lb = el('g', { transform: `translate(${X(lx) + 6} ${Y(ly)})` }, g);
    const msg = ll.seen ? 'TAGS SEEN' : 'LOOKING…';
    const w = msg.length * 1.45 + 3;
    el('rect', { x: 0, y: -2, width: w, height: 3.6, rx: 1.8, fill: col, stroke: '#fff', 'stroke-width': 0.35 }, lb);
    text(lb, w / 2, 0.75, msg, { fill: '#fff', 'font-weight': 800, 'font-size': 2.1, 'letter-spacing': 0.2 });
  }

  function update(st) {
    if (!robotG) return;
    if (lastPhi === null || Math.abs(st.hivePhi - lastPhi) > 0.25) drawHive(st.hivePhi);
    place(robotG, tf(st.pose));
    armG.style.display = st.flowerDown ? '' : 'none';
    hopper.forEach((b, i) => { b.style.display = i < st.balls ? '' : 'none'; });
    uprightTag(robotG, tf(st.pose));
    if (partnerG && st.partner) {
      place(partnerG, tf(st.partner.pose));
      pArmG.style.display = st.partner.flowerDown ? '' : 'none';
      pHopper.forEach((b, i) => { b.style.display = i < st.partner.balls ? '' : 'none'; });
      uprightTag(partnerG, tf(st.partner.pose));
    }
    while (llG.firstChild) llG.removeChild(llG.firstChild);
    drawLL(st.pose, st.ll, 'us');
    if (st.partner) drawLL(st.partner.pose, st.partner.ll, 'partner');
    gardenBalls.forEach((b, i) => { b.style.display = i < st.gardenLeft ? '' : 'none'; });
    for (const k in flowerBalls) flowerBalls[k].style.display = st.flowerLeft[k] > 0 ? '' : 'none';
    while (flyG.firstChild) flyG.removeChild(flyG.firstChild);
    for (const s of st.flying) {
      const p0 = tf(s.from), c = tfXY(S.CELLS[s.target]);
      const h = (p0[2] + 180) * Math.PI / 180;
      const sx = p0[0] + 10 * Math.cos(h), sy = p0[1] + 10 * Math.sin(h);
      const x = sx + (c[0] - sx) * s.f, y = sy + (c[1] - sy) * s.f;
      const r = 1.35 + Math.sin(Math.PI * s.f) * 1.2;   // bigger at the top of the arc
      el('ellipse', { cx: X(x) + 1.2 * Math.sin(Math.PI * s.f), cy: Y(y) + 2.4 * Math.sin(Math.PI * s.f), rx: 1.2, ry: 0.7, fill: INK, opacity: 0.12 }, flyG);
      el('circle', { cx: X(x), cy: Y(y), r, fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.25 }, flyG);
    }
    // nectar (3 preloaded at setup, manual 10.4) and pollen sitting in our cells
    const NEC = alliance === 'RED' ? { f: '#d9534f', s: '#8e2a27' } : { f: '#3d7fd9', s: '#1f4f94' };
    for (const w of ['R', 'L']) {
      const nn = st.nectar[w] || 0, np = st.inCell[w] || 0; if (!nn && !np) continue;
      const c = S.cellPoints(S.HIVE.blueX, w === 'R' ? 1 : -1, st.hivePhi);
      const cx = (c.outer[0][0] + c.outer[1][0]) / 2, cy = (c.outer.reduce((a, p) => a + p[1], 0) + c.inner.reduce((a, p) => a + p[1], 0)) / 10;
      const items = [...Array(nn).fill('n'), ...Array(np).fill('p')];
      items.forEach((k, i) => {
        const [x, y] = tfXY([cx - 5 + (i % 4) * 3.3, cy + (Math.floor(i / 4) - 0.5) * 2.9]);
        if (k === 'n') el('circle', { cx: X(x), cy: Y(y), r: 1.55, fill: NEC.f, stroke: NEC.s, 'stroke-width': 0.25 }, flyG);
        else el('circle', { cx: X(x), cy: Y(y), r: 1.2, fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.22 }, flyG);
      });
    }
    // a miss: it hits a downward cell (or a swinging hive) and drops away
    for (const s of st.falling) {
      const [x, y] = tfXY(S.CELLS[s.target]);
      const dir = (s.target === 'R' ? 1 : -1) * (alliance === 'RED' ? -1 : 1);
      el('circle', { cx: X(x + 3 * s.f), cy: Y(y + dir * 7 * s.f), r: 1.3 * (1 - 0.3 * s.f), fill: 'url(#pollen)', stroke: '#8a6a0c', 'stroke-width': 0.22, opacity: 1 - s.f }, flyG);
      if (s.f < 0.5) text(flyG, X(x + 5), Y(y) - 2, 'miss', { fill: '#c07a3a', 'font-weight': 750, 'font-size': 2.2 });
    }
    // a tip: the cell that swung down spills its pollen onto the tiles
    for (const sp of st.spilling) {
      const [x, y] = tfXY(S.CELLS[sp.cell]);
      const tot = sp.n + (sp.nectar || 0);
      for (let i = 0; i < tot; i++) {
        const a = (i / Math.max(1, tot)) * Math.PI * 2, isN = i < (sp.nectar || 0);
        el('circle', { cx: X(x + Math.cos(a) * 9 * sp.f), cy: Y(y + Math.sin(a) * 9 * sp.f), r: isN ? 1.55 : 1.3, fill: isN ? NEC.f : 'url(#pollen)', stroke: isN ? NEC.s : '#8a6a0c', 'stroke-width': 0.22, opacity: 1 - 0.6 * sp.f }, flyG);
      }
      text(flyG, X(x), Y(y) - 3.5, 'TIP!', { fill: '#1a6da8', 'font-weight': 850, 'font-size': 3, opacity: 1 - sp.f });
    }
    gPaths.querySelectorAll('.step').forEach((g) => {
      g.setAttribute('opacity', st.stepIndex < 0 || +g.dataset.i === st.stepIndex || st.phase === 'Done' ? 1 : 0.6);
    });
  }

  window.Field2D = { init, render, update, STEP_COLORS };
})();
