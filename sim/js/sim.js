// Game rules + physics for BIOBUZZ driver practice. Rendering hooks come in through `world`.
import * as THREE from 'three';
import { H, GRAV, PIECE, MATCH, SCORE, HIVE, FLOWER, ZONES, ROBOT, COLORS, TIP_POLLEN, START } from './config.js';
import { makePieceMesh } from './world.js';
import { armPose, exitPoint, heldSlot } from './robotModel.js';

const DT = 1 / 120;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sim {
  constructor(world, robotModel, onEvent) {
    this.world = world; this.scene = world.scene; this.model = robotModel; this.emit = onEvent || (() => { });
    this.pieces = []; this.acc = 0;
    this.reset({ mode: 'match', refill: true });
  }

  // ---------------------------------------------------------------- setup
  reset(opts) {
    this.opts = { ...this.opts, ...opts };
    for (const p of this.pieces) p.mesh.parent?.remove(p.mesh);
    this.pieces = [];
    const o = this.opts;
    this.mode = o.mode;                         // 'match' | 'teleop' | 'free'
    this.phase = 'ready';                       // ready | countdown | auto | transition | teleop | settle | ended | free
    this.t = 0; this.clock = 0; this.elapsed = 0; this.playTime = 0; this.countdown = 3; this.floodT = 0;
    this.robot = { x: START.x, y: START.y, th: START.th, vx: 0, vy: 0, w: 0, held: [], hood: 75, power: 210, arm: 0, armGoal: 0, shootCd: 0, intake: false, spin: [0, 0, 0, 0], fly: 0, touching: false };
    this.stats = { shots: 0, made: 0, tips: 0, tipsAuto: 0, tipsTele: 0, flowerPlaced: 0, cellPieces: 0, intaked: 0, dist: 0, events: [] };
    this.frozen = null; this.autoResult = { leave: 0, park: 0 };
    this.tokens = 0; this.nectarOut = 0; this.refillT = 0; this.flowersOpen = false; this.nectarFlood = false;
    this.settleT = 0; this.final = null;

    // hives
    const mk = (mine) => {
      const cx = mine ? HIVE.cx : -HIVE.cx;
      const upE = mine ? -1 : 1;
      const h = { mine, cx, ends: [-1, 1].map(e => ({ e, up: e === upE, items: [], weight: 0 })) };
      return h;
    };
    this.hives = [mk(true), mk(false)];
    this.world.hives.forEach((wh, i) => { wh.angle = this.hives[i].ends.find(e => e.up).e * HIVE.tilt; wh.beam.rotation.x = wh.angle * wh.s; wh.targetAngle = wh.angle; });
    for (const h of this.hives) { const up = h.ends.find(e => e.up); for (let i = 0; i < 3; i++) this.putInCell(h, up, this.spawn('nectar', 0, 0, 0, 'cell')); }

    // flowers
    this.flowers = this.world.flowers.map(wf => ({ w: wf, x: wf.x, y: wf.y, stack: [] }));
    for (const f of this.flowers) { for (let i = 0; i < 4; i++) this.putInFlower(f, this.spawn('pollen', 0, 0, 0, 'flower'), true); f.w.setOpen(this.mode === 'free'); }
    // gardens: 4 POLLEN in a line from the corner, along the audience wall (red) / rear wall (blue)
    for (let i = 0; i < 4; i++) {
      this.spawn('pollen', -H + 1.4 + i * 2.8, -H + 1.4, 1.4, 'floor');
      this.spawn('pollen', H - 1.4 - i * 2.8, H - 1.4, 1.4, 'floor');
    }
    // preload 4 pollen
    for (let i = 0; i < 4; i++) { const p = this.spawn('pollen', 0, 0, 0, 'held'); this.robot.held.push(p); }
    // alliance-area nectar waiting for the human player
    this.queue = []; for (let i = 0; i < 5; i++) { const p = this.spawn('nectar', 0, 0, 0, 'queue'); p.mesh.visible = false; this.queue.push(p); }
    this.syncModel(0);
  }

  spawn(kind, x, y, z, state) {
    const r = PIECE[kind].r;
    const mesh = makePieceMesh(kind, this.world.myColor || COLORS.red);
    this.scene.add(mesh);
    const p = { kind, r, w: PIECE[kind].w, x, y, z: Math.max(z, r), vx: 0, vy: 0, vz: 0, state, mesh, shot: false, id: Math.random() };
    mesh.position.set(p.x, p.z, -p.y);
    this.pieces.push(p); return p;
  }
  recolor() { for (const p of this.pieces) if (p.kind === 'nectar') p.mesh.material = makePieceMesh('nectar', this.world.myColor).material; }

  // ---------------------------------------------------------------- control
  begin() {
    if (this.phase !== 'ready') return;
    if (this.mode === 'free') { this.phase = 'free'; this.emit({ type: 'phase', phase: 'free' }); return; }
    this.phase = 'countdown'; this.t = 0; this.emit({ type: 'phase', phase: 'countdown' });
  }
  get locked() { return this.phase === 'ready' || this.phase === 'countdown' || this.phase === 'transition' || this.phase === 'settle' || this.phase === 'ended'; }
  get timeLeft() {
    if (this.phase === 'auto') return MATCH.auto - this.t;
    if (this.phase === 'transition') return MATCH.transition - this.t;
    if (this.phase === 'teleop') return MATCH.teleop - this.t;
    if (this.phase === 'countdown') return this.countdown - this.t;
    if (this.phase === 'settle' || this.phase === 'ended') return 0;
    if (this.mode === 'teleop') return MATCH.teleop; return MATCH.auto;
  }
  adjustPower(d) { const s = ROBOT.shooter; this.robot.power = clamp(this.robot.power + d, s.minPower, s.maxPower); }
  adjustHood(d) { const s = ROBOT.shooter; this.robot.hood = clamp(this.robot.hood + d, s.minHood, s.maxHood); }

  // ---------------------------------------------------------------- main step
  update(dtFrame, inp) {
    this.acc += Math.min(dtFrame, 0.1);
    while (this.acc >= DT) { this.acc -= DT; this.step(DT, inp); }
    this.syncModel(dtFrame);
    this.animateHives(dtFrame);
  }

  step(dt, inp) {
    this.elapsed += dt;
    if (this.phase === 'auto' || this.phase === 'transition' || this.phase === 'teleop' || this.phase === 'free') this.playTime += dt;
    this.stepPhase(dt);
    const lock = this.locked;
    const i = lock ? { mx: 0, my: 0, rot: 0, intake: false, shoot: false, arm: false, slow: false, field: inp.field } : inp;
    this.stepRobot(dt, i);
    this.stepPieces(dt, i);
    this.stepRules(dt);
  }

  stepPhase(dt) {
    const ph = this.phase;
    if (ph === 'countdown') {
      const before = Math.ceil(this.countdown - this.t); this.t += dt;
      const after = Math.ceil(this.countdown - this.t);
      if (after !== before && after > 0) this.emit({ type: 'beep', n: after });
      if (this.t >= this.countdown) { this.phase = this.mode === 'match' ? 'auto' : 'teleop'; this.t = 0; this.emit({ type: 'phase', phase: this.phase }); this.emit({ type: 'go' }); }
    } else if (ph === 'auto') {
      this.t += dt;
      if (this.t >= MATCH.auto) {
        this.autoResult.leave = this.leftStart() ? SCORE.leave : 0;
        this.autoResult.park = this.inLoading() ? SCORE.autoPark : 0;
        this.phase = 'transition'; this.t = 0; this.emit({ type: 'phase', phase: 'transition' });
        this.emit({ type: 'toast', msg: `AUTO over: LEAVE +${this.autoResult.leave}, PARK +${this.autoResult.park}`, tone: 'info' });
      }
    } else if (ph === 'transition') {
      this.t += dt;
      if (this.t >= MATCH.transition) { this.phase = 'teleop'; this.t = 0; this.emit({ type: 'phase', phase: 'teleop' }); this.emit({ type: 'go' }); }
    } else if (ph === 'teleop') {
      this.t += dt;
      const left = MATCH.teleop - this.t;
      if (!this.flowersOpen && left <= MATCH.flowersOpenAt) this.openFlowers();
      if (left <= 10 && Math.ceil(left) !== this._lastTick) { this._lastTick = Math.ceil(left); if (left > 0) this.emit({ type: 'tick', n: this._lastTick }); }
      if (this.t >= MATCH.teleop) { this.phase = 'settle'; this.settleT = 0; this.emit({ type: 'phase', phase: 'settle' }); this.emit({ type: 'buzzer' }); }
    } else if (ph === 'settle') {
      this.settleT += dt;
      const moving = this.pieces.some(p => (p.state === 'air' || p.state === 'floor') && (Math.hypot(p.vx, p.vy, p.vz) > 1.5 || p.z > p.r + 0.3));
      if (this.settleT > 6 || (this.settleT > 1.2 && !moving)) this.finish();
    }
    if (this.mode === 'free' && this.phase === 'free' && !this.flowersOpen) this.openFlowers();
  }

  openFlowers() {
    this.flowersOpen = true; this.flowers.forEach(f => f.w.setOpen(true));
    this.emit({ type: 'toast', msg: 'FLOWERS are open: NECTAR is released', tone: 'good' });
    this.releaseAllNectar();
  }

  finish() {
    this.final = this.computeScore(true);
    this.frozen = this.final;
    this.phase = 'ended'; this.emit({ type: 'phase', phase: 'ended' });
    this.emit({ type: 'finished', result: this.summary() });
  }
  endFree() { this.final = this.computeScore(true); return this.summary(); }

  summary() {
    const s = this.stats, sc = this.final || this.computeScore(true);
    const ev = s.events; let cyc = 0;
    if (ev.length > 1) cyc = (ev[ev.length - 1] - ev[0]) / (ev.length - 1);
    return {
      kind: this.mode === 'free' ? 'free' : 'match', mode: this.mode, seconds: Math.round(this.playTime),
      score: sc.total, breakdown: sc, tips: s.tips, flowerPieces: sc.flowerCount, gardenPieces: sc.gardenCount, cellPieces: sc.cellCount,
      shots: s.shots, made: s.made, cycle: cyc, intaked: s.intaked, dist: Math.round(s.dist / 12),
    };
  }

  // ---------------------------------------------------------------- robot
  obb(r = this.robot) {
    const c = Math.cos(r.th), s = Math.sin(r.th), hl = ROBOT.L / 2, hw = ROBOT.W / 2;
    return [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([lx, ly]) => [r.x + lx * c - ly * s, r.y + lx * s + ly * c]);
  }

  stepRobot(dt, i) {
    const r = this.robot, M = ROBOT;
    const f = [Math.cos(r.th), Math.sin(r.th)], rt = [Math.sin(r.th), -Math.cos(r.th)];
    const sp = M.maxSpeed * (i.slow ? M.slowFactor : 1);
    let tx, ty;
    if (i.field) { tx = i.mx * sp; ty = i.my * sp; }
    else { tx = (f[0] * i.my + rt[0] * i.mx) * sp; ty = (f[1] * i.my + rt[1] * i.mx) * sp; }
    // heavier arm / carried pieces slow acceleration a touch
    const accel = M.accel * (1 - 0.03 * r.held.length) * (i.slow ? 0.8 : 1);
    let dvx = tx - r.vx, dvy = ty - r.vy; const dv = Math.hypot(dvx, dvy), maxdv = accel * dt * (dv > 0 && (tx * tx + ty * ty < r.vx * r.vx + r.vy * r.vy) ? 1.5 : 1);
    if (dv > maxdv) { dvx *= maxdv / dv; dvy *= maxdv / dv; }
    r.vx += dvx; r.vy += dvy;
    const tw = -i.rot * M.maxTurn * (i.slow ? 0.55 : 1);
    const dw = clamp(tw - r.w, -M.turnAccel * dt, M.turnAccel * dt); r.w += dw;
    const ox = r.x, oy = r.y;
    r.x += r.vx * dt; r.y += r.vy * dt; r.th += r.w * dt;
    this.collideRobot();
    this.stats.dist += Math.hypot(r.x - ox, r.y - oy);
    // wheel visuals
    const vf = r.vx * f[0] + r.vy * f[1], vs = r.vx * rt[0] + r.vy * rt[1], k = 9 * r.w;
    const sp4 = [vf + vs - k, vf - vs + k, vf - vs - k, vf + vs + k];
    for (let n = 0; n < 4; n++) r.spin[n] += sp4[n] * dt / 1.9;
    // mechanisms
    r.intake = !this.locked && r.arm < 0.5;          // the roller is always running
    r.armGoal = i.arm ? 1 : 0;
    r.arm += clamp(r.armGoal - r.arm, -dt * 3.4, dt * 3.4);
    r.pickCd = Math.max(0, (r.pickCd || 0) - dt);
    if (r.arm > 0.92 && r.pickCd <= 0 && r.held.length < ROBOT.carry) this.pickFromFlower();
    r.fly += ((i.shoot || i.arm ? 1 : 0) * 0.0 + (this.hasShooterWork() ? 1 : 0) - r.fly) * Math.min(1, dt * 6);
    r.shootCd -= dt;
    if (i.shoot && r.shootCd <= 0 && r.held.length > 0) this.fire();
  }
  // the picker's hook plate is down: pull the bottom POLLEN out of a FLOWER's retrieval opening
  pickFromFlower() {
    const r = this.robot, a = armPose(1), c = Math.cos(r.th), s = Math.sin(r.th);
    const tx = r.x + a.tipX * c, ty = r.y + a.tipX * s;
    for (const f of this.flowers) {
      if (Math.hypot(tx - f.x, ty - f.y) > 4.5) continue;
      const i = f.stack.findIndex(q => q.kind === 'pollen');     // NECTAR is too big to come out
      if (i < 0) continue;
      const [p] = f.stack.splice(i, 1);
      f.w.group.remove(p.mesh); this.scene.add(p.mesh);
      p.state = 'held'; p.shot = false; r.held.push(p); this.stats.intaked++; r.pickCd = 0.45;
      this.stackTop(f); f.stack.forEach(q => q.mesh.position.set(0, q._z, 0));
      this.emit({ type: 'intake' }); this.emit({ type: 'toast', msg: 'Picked POLLEN from the FLOWER', tone: 'info' });
      return;
    }
  }
  hasShooterWork() { return this.robot.held.length > 0 && this.phase !== 'ready'; }

  collideRobot() {
    const r = this.robot;
    // walls
    for (let pass = 0; pass < 2; pass++) {
      const pts = this.obb();
      let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
      for (const [x, y] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
      if (minx < -H) { r.x += -H - minx; if (r.vx < 0) r.vx *= -0.05; }
      if (maxx > H) { r.x -= maxx - H; if (r.vx > 0) r.vx *= -0.05; }
      if (miny < -H) { r.y += -H - miny; if (r.vy < 0) r.vy *= -0.05; }
      if (maxy > H) { r.y -= maxy - H; if (r.vy > 0) r.vy *= -0.05; }
    }
    // hive feet and flowers
    for (const box of this.feet()) this.pushOutAABB(box);
    for (const b of this.flowerBoxes()) this.pushOutAABB(b);
    // starting-wall contact for LEAVE
    const pts = this.obb(); let miny = Infinity; for (const [, y] of pts) miny = Math.min(miny, y);
    r.touchingStartWall = miny < -H + 0.35;
  }

  feet() {
    if (this._feet) return this._feet;
    const out = [];
    for (const sx of [-1, 1]) {
      out.push({ x0: sx > 0 ? HIVE.footX[0] : -HIVE.footX[1], x1: sx > 0 ? HIVE.footX[1] : -HIVE.footX[0], y0: -HIVE.footY, y1: HIVE.footY });
      for (const e of [-1, 1]) out.push({ x0: sx > 0 ? HIVE.legX[0] : -HIVE.legX[1], x1: sx > 0 ? HIVE.legX[1] : -HIVE.legX[0], y0: e > 0 ? HIVE.legY[0] : -HIVE.legY[1], y1: e > 0 ? HIVE.legY[1] : -HIVE.legY[0] });
    }
    return (this._feet = out);
  }
  // the flower foot (5.95 x 5.01 in) the robot meets on the tile, against its wall
  flowerBoxes() {
    if (this._fb) return this._fb;
    return (this._fb = FLOWER.spots.map(([x, y], i) => {
      const [nx, ny] = FLOWER.mouth[i], along = FLOWER.footAlong / 2, deep = FLOWER.footDeep;
      const wx = x - nx * FLOWER.boreD, wy = y - ny * FLOWER.boreD;      // wall face point
      const ex = wx + nx * deep, ey = wy + ny * deep;
      const ax = ny !== 0 ? along : 0, ay = nx !== 0 ? along : 0;
      return { x0: Math.min(wx, ex) - ax, x1: Math.max(wx, ex) + ax, y0: Math.min(wy, ey) - ay, y1: Math.max(wy, ey) + ay };
    }));
  }

  pushOutAABB(b) {
    const r = this.robot, c = Math.cos(r.th), s = Math.sin(r.th);
    const pts = this.obb();
    const axes = [[1, 0], [0, 1], [c, s], [-s, c]];
    const bc = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
    let best = Infinity, bx = 0, by = 0;
    for (const [ax, ay] of axes) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of pts) { const d = x * ax + y * ay; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, y] of bc) { const d = x * ax + y * ay; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      const ov = Math.min(a1, b1) - Math.max(a0, b0);
      if (ov <= 0) return;
      if (ov < best) { best = ov; const dir = ((a0 + a1) / 2 < (b0 + b1) / 2) ? -1 : 1; bx = ax * dir; by = ay * dir; }
    }
    r.x += bx * best; r.y += by * best;
    const vn = r.vx * bx + r.vy * by; if (vn < 0) { r.vx -= vn * bx * 1.05; r.vy -= vn * by * 1.05; }
  }
  pushOutCircle(cx, cy, R) {
    const r = this.robot, c = Math.cos(r.th), s = Math.sin(r.th);
    const dx = cx - r.x, dy = cy - r.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const hl = ROBOT.L / 2, hw = ROBOT.W / 2;
    const qx = clamp(lx, -hl, hl), qy = clamp(ly, -hw, hw);
    const ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey);
    if (d >= R) return;
    let nx, ny, pen;
    if (d > 1e-6) { nx = ex / d; ny = ey / d; pen = R - d; }
    else { nx = 1; ny = 0; pen = R; }
    // world normal pointing from robot to circle
    const wx = nx * c - ny * s, wy = nx * s + ny * c;
    r.x -= wx * pen; r.y -= wy * pen;
    const vn = r.vx * wx + r.vy * wy; if (vn > 0) { r.vx -= vn * wx * 1.05; r.vy -= vn * wy * 1.05; }
  }

  leftStart() { return !this.robot.touchingStartWall; }
  inLoading() {
    const pts = this.obb(), z = ZONES.loading;
    // any part of the robot inside the zone (check corners, centre and edge midpoints)
    const samples = [...pts, [this.robot.x, this.robot.y]];
    for (let i = 0; i < 4; i++) samples.push([(pts[i][0] + pts[(i + 1) % 4][0]) / 2, (pts[i][1] + pts[(i + 1) % 4][1]) / 2]);
    return samples.some(([x, y]) => x >= z[0] && x <= z[2] && y >= z[1] && y <= z[3]);
  }

  // ---------------------------------------------------------------- shooting
  fire() {
    const r = this.robot, sh = ROBOT.shooter;
    const p = r.held.shift(); if (!p) return;
    const c = Math.cos(r.th), s = Math.sin(r.th);
    let lx, lz, speed, ang, dir = 1;
    {                     // the shooter fires out the BACK of the robot
      const e = exitPoint(r.hood); lx = e.x; lz = e.z + 0.5; speed = r.power; ang = r.hood * Math.PI / 180; dir = -1;
      r.shootCd = 0.22;
    }
    p.x = r.x + dir * lx * c; p.y = r.y + dir * lx * s; p.z = Math.max(lz, ROBOT.H + p.r + 0.6);
    const vh = speed * Math.cos(ang), vz = speed * Math.sin(ang);
    p.vx = dir * vh * c + r.vx; p.vy = dir * vh * s + r.vy; p.vz = vz;
    p.state = 'air'; p.shot = true; this.stats.shots++;
    this.emit({ type: 'shoot', arm: false });
  }

  // ---------------------------------------------------------------- pieces
  stepPieces(dt, inp) {
    const r = this.robot;
    for (const p of this.pieces) {
      if (p.state !== 'air' && p.state !== 'floor') continue;
      const ox = p.x, oy = p.y, oz = p.z;
      if (p.z > p.r + 0.02 || p.vz > 0) p.vz -= GRAV * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      let grounded = false;
      if (p.z <= p.r) {
        p.z = p.r;
        if (p.vz < -35) { p.vz = -p.vz * 0.42; p.vx *= 0.9; p.vy *= 0.9; } else { p.vz = 0; grounded = true; }
      }
      if (grounded) {
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 0) { const ns = Math.max(0, sp - (14 + sp * 0.9) * dt); p.vx *= ns / sp; p.vy *= ns / sp; if (ns < 0.6) { p.vx = 0; p.vy = 0; } }
        if (p.shot) { p.shot = false; }
        p.state = 'floor';
      } else p.state = 'air';
      // walls
      if (p.x < -H + p.r) { p.x = -H + p.r; p.vx = Math.abs(p.vx) * 0.55; }
      if (p.x > H - p.r) { p.x = H - p.r; p.vx = -Math.abs(p.vx) * 0.55; }
      if (p.y < -H + p.r) { p.y = -H + p.r; p.vy = Math.abs(p.vy) * 0.55; }
      if (p.y > H - p.r) { p.y = H - p.r; p.vy = -Math.abs(p.vy) * 0.55; }
      // intake or robot body
      if (this.touchRobot(p, r, inp)) continue;
      // structures
      if (this.hitFlower(p, ox, oy, oz)) continue;
      if (this.hitHive(p, ox, oy, oz)) continue;
      for (const b of this.feet()) {
        if (p.z > 46) break;
        const qx = clamp(p.x, b.x0, b.x1), qy = clamp(p.y, b.y0, b.y1), dx = p.x - qx, dy = p.y - qy, d = Math.hypot(dx, dy);
        if (d < p.r) { const n = d > 1e-6 ? [dx / d, dy / d] : [1, 0]; p.x += n[0] * (p.r - d); p.y += n[1] * (p.r - d); const vn = p.vx * n[0] + p.vy * n[1]; if (vn < 0) { p.vx -= 1.5 * vn * n[0]; p.vy -= 1.5 * vn * n[1]; } }
      }
    }
    // piece vs piece
    const live = this.pieces.filter(p => p.state === 'air' || p.state === 'floor');
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      const A = live[a], B = live[b];
      const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, R = A.r + B.r;
      if (Math.abs(dx) > R || Math.abs(dy) > R || Math.abs(dz) > R) continue;
      const d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-6) continue;
      const n = [dx / d, dy / d, dz / d], pen = (R - d) / 2;
      A.x -= n[0] * pen; A.y -= n[1] * pen; A.z = Math.max(A.r, A.z - n[2] * pen);
      B.x += n[0] * pen; B.y += n[1] * pen; B.z = Math.max(B.r, B.z + n[2] * pen);
      const rv = (B.vx - A.vx) * n[0] + (B.vy - A.vy) * n[1] + (B.vz - A.vz) * n[2];
      if (rv < 0) { const j = -(1 + 0.55) * rv / 2; A.vx -= j * n[0]; A.vy -= j * n[1]; A.vz -= j * n[2]; B.vx += j * n[0]; B.vy += j * n[1]; B.vz += j * n[2]; }
    }
  }

  touchRobot(p, r, inp) {
    const c = Math.cos(r.th), s = Math.sin(r.th), hl = ROBOT.L / 2, hw = ROBOT.W / 2;
    const dx = p.x - r.x, dy = p.y - r.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    // intake mouth
    if (r.intake && r.held.length < ROBOT.carry && p.z < 5.2 && lx > hl - 1.5 && lx < hl + ROBOT.intake.depth && Math.abs(ly) < ROBOT.intake.halfW) {
      this.capture(p); return true;
    }
    if (p.z > ROBOT.H + p.r) return false;
    const qx = clamp(lx, -hl, hl), qy = clamp(ly, -hw, hw), ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey);
    if (d >= p.r) return false;
    let nx, ny, pen;
    if (d > 1e-6) { nx = ex / d; ny = ey / d; pen = p.r - d; } else { nx = lx > 0 ? 1 : -1; ny = 0; pen = p.r + hl - Math.abs(lx); }
    const wx = nx * c - ny * s, wy = nx * s + ny * c;
    p.x += wx * pen; p.y += wy * pen;
    const vrx = p.vx - r.vx - (-r.w * dy), vry = p.vy - r.vy - (r.w * dx);
    const vn = vrx * wx + vry * wy;
    if (vn < 0) { p.vx -= (1.35) * vn * wx; p.vy -= (1.35) * vn * wy; }
    // a pushed piece should at least move with the robot
    const rs = r.vx * wx + r.vy * wy; if (rs > 0) { const pv = p.vx * wx + p.vy * wy; if (pv < rs) { p.vx += (rs - pv) * wx; p.vy += (rs - pv) * wy; } }
    return false;
  }

  capture(p) {
    p.state = 'held'; p.vx = p.vy = p.vz = 0; p.shot = false;
    this.robot.held.push(p); this.stats.intaked++;
    this.emit({ type: 'intake' });
  }

  flowerFull(f) { const t = this.stackTop(f); return t >= FLOWER.topZ; }
  stackTop(f) {
    let top = FLOWER.floorZ;
    for (const q of f.stack) { const seat = q.kind === 'pollen' ? top : Math.max(top, FLOWER.midZ); q._z = seat + q.r; top = seat + 2 * q.r; }
    return top;
  }
  hitFlower(p, ox, oy, oz) {
    for (const f of this.flowers) {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
      if (d > FLOWER.openR + 3 || p.z > FLOWER.topZ + p.r + 3) continue;
      const crossing = oz - p.r > FLOWER.topZ - 0.5 && p.z - p.r <= FLOWER.topZ + 0.2 && p.vz < 0;
      if (crossing && d < FLOWER.openR + 1.2 - p.r * 0.3) {
        if (this.flowerFull(f)) { p.vz = 60; p.vx += dx * 3; p.vy += dy * 3; return false; }
        this.putInFlower(f, p, false); return true;
      }
      // the top plate and backstop are solid around the opening
      if (p.z - p.r < FLOWER.topZ + 1.2 && p.z + p.r > FLOWER.topZ - 1.2 && d < FLOWER.openR + 2.4 && d > 0.01 && !crossing) {
        const n = [dx / d, dy / d], need = FLOWER.openR + 2.4 + p.r * 0.2;
        if (d < need) { p.x = f.x + n[0] * need; p.y = f.y + n[1] * need; const vn = p.vx * n[0] + p.vy * n[1]; if (vn < 0) { p.vx -= 1.4 * vn * n[0]; p.vy -= 1.4 * vn * n[1]; } }
      }
    }
    return false;
  }

  putInFlower(f, p, silent) {
    f.stack.push(p); p.state = 'flower'; p.vx = p.vy = p.vz = 0;
    f.w.group.add(p.mesh);
    this.stackTop(f);
    f.stack.forEach(q => q.mesh.position.set(0, q._z, 0));
    if (!silent) {
      this.stats.flowerPlaced++; this.markScored(p);
      this.emit({ type: 'flower', pts: SCORE.flowerPiece, nectar: p.kind === 'nectar' });
    }
    return p;
  }

  hitHive(p, ox, oy, oz) {
    for (const h of this.hives) {
      for (const end of h.ends) {
        const e = end.e;
        const dx = p.x - h.cx;
        if (Math.abs(dx) > HIVE.cellW / 2 + 1) continue;
        if (end.up) {
          // the up CELL mouth leans inward going up: s > 0 is outside the mouth plane
          const sOf = (y, z) => e * y + HIVE.mouthSlope * (z - HIVE.upZ[0]) - HIVE.mouthY;
          const s0 = sOf(oy, oz), s1 = sOf(p.y, p.z);
          if (s0 > 0 && s1 <= 0 && p.z >= HIVE.upZ[0] - 0.5 && p.z <= HIVE.upZ[1] + p.r * 0.4) {
            if (h.mine && Math.abs(dx) < HIVE.cellW / 2 - p.r * 0.35) { this.putInCell(h, end, p, true); return true; }
            if (!h.mine && Math.abs(dx) < HIVE.cellW / 2 - p.r * 0.35) { this.putInCell(h, end, p, false); return true; }
          }
        }
        // solid skins / underside / the other CELL: bounce back off the mouth plane
        if (oy * e > HIVE.plateY && p.y * e <= HIVE.plateY && p.z > HIVE.downZ[0] - p.r && p.z < HIVE.upZ[1] + 1) {
          p.y = e * (HIVE.plateY + p.r); p.vy = -p.vy * 0.28; p.vx *= 0.8; p.vz *= 0.8; return false;
        }
      }
    }
    return false;
  }

  putInCell(h, end, p, fromPlay = false) {
    p.state = 'cell'; p.vx = p.vy = p.vz = 0;
    end.items.push(p); end.weight += p.w;
    const wh = this.world.hives[h.mine ? 0 : 1], cell = wh.cells.find(c => c.e === end.e);
    cell.contents.add(p.mesh);
    const n = end.items.length - 1;
    p.mesh.position.set(rnd(-7, 7), p.r + Math.floor(n / 6) * 3.0, rnd(-3.2, 3.2));
    if (fromPlay && h.mine) {
      this.stats.cellPieces++; this.markScored(p);
      this.emit({ type: 'cell', weight: end.weight });
      if (this.willTip(end)) this.tip(h, end);
    }
  }

  willTip(end) {
    let po = 0, ne = 0; for (const q of end.items) q.kind === 'pollen' ? po++ : ne++;
    return po >= TIP_POLLEN[Math.min(ne, TIP_POLLEN.length - 1)];
  }

  markScored(p) {
    if (p.shot) { this.stats.made++; p.shot = false; }
    this.stats.events.push(this.elapsed);
  }

  tip(h, end) {
    const other = h.ends.find(e => e !== end);
    // old up cell dumps its contents on the floor beside the hive end
    for (const p of end.items) {
      this.scene.attach(p.mesh);
      p.state = 'air'; p.x = h.cx + rnd(-6, 6); p.y = end.e * (HIVE.plateY + 3); p.z = 50 + rnd(0, 4);
      p.vx = rnd(-14, 14); p.vy = end.e * rnd(14, 45); p.vz = rnd(0, 25); p.mesh.position.set(p.x, p.z, -p.y);
    }
    end.items = []; end.weight = 0; end.up = false; other.up = true;
    const wh = this.world.hives[h.mine ? 0 : 1]; wh.targetAngle = other.e * HIVE.tilt;
    if (h.mine) {
      this.stats.tips++; this.phase === 'auto' || (this.phase === 'transition') ? this.stats.tipsAuto++ : this.stats.tipsTele++;
      this.tokens++;
      this.emit({ type: 'tip', pts: SCORE.tip });
    }
  }

  animateHives(dt) {
    for (const wh of this.world.hives) {
      const d = wh.targetAngle - wh.angle;
      wh.angle += clamp(d, -dt * 1.3, dt * 1.3);
      wh.beam.rotation.x = wh.angle * wh.s;
    }
  }

  // ---------------------------------------------------------------- rules
  stepRules(dt) {
    const playing = this.phase === 'auto' || this.phase === 'teleop' || this.phase === 'free' || this.phase === 'transition';
    // human player feeds NECTAR: one per tip
    if (this.tokens > 0 && this.queue.length && (this.mode === 'free' || this.flowersOpen || this.phase === 'auto' || this.phase === 'teleop' || this.phase === 'transition')) {
      this.tokens--; this.releaseNectar();
    }
    if (this.nectarFlood && this.queue.length) { this.floodT += dt; if (this.floodT > 0.4) { this.floodT = 0; this.releaseNectar(); } }
    // practice assist: refill loose POLLEN at the loading zone
    if (this.opts.refill && playing) {
      this.refillT += dt;
      if (this.refillT > 3.2) {
        this.refillT = 0;
        const loose = this.pieces.filter(p => p.kind === 'pollen' && (p.state === 'floor' || p.state === 'air')).length;
        if (loose < 4) { const lz = ZONES.loading; const p = this.spawn('pollen', lz[0] + 3, rnd(lz[1] + 3, lz[3] - 3), 4, 'air'); p.vx = rnd(30, 52); p.vy = rnd(-14, 14); p.vz = 25; this.emit({ type: 'refill' }); }
      }
    }
    // anything that rolled out of play (should not happen) gets cleaned
  }
  releaseNectar() {
    const p = this.queue.shift(); if (!p) return;
    const lz = ZONES.loading; p.mesh.visible = true; p.state = 'air'; p.x = lz[0] + 2.2; p.y = rnd(lz[1] + 4, lz[3] - 4); p.z = 6; p.vx = rnd(30, 50); p.vy = rnd(-12, 12); p.vz = 25;
    this.nectarOut++; this.emit({ type: 'nectar' });
  }
  releaseAllNectar() { this.nectarFlood = true; this.floodT = 0; }

  // ---------------------------------------------------------------- scoring
  gardenCount() {
    const z = ZONES.garden; let n = 0;
    for (const p of this.pieces) {
      if (p.state !== 'floor') continue;
      const qx = clamp(p.x, z[0], z[2]), qy = clamp(p.y, z[1], z[3]);
      if (Math.hypot(p.x - qx, p.y - qy) < p.r) n++;
    }
    return n;
  }
  computeScore(final = false) {
    const mineHive = this.hives[0], up = mineHive.ends.find(e => e.up);
    const tipsAuto = this.stats.tipsAuto, tipsTele = this.stats.tipsTele;
    const cellCount = up.items.length;
    let flowerCount = 0, flowerPts = 0, bonus = 0, owned = 0;
    for (const f of this.flowers) {
      this.stackTop(f);
      const vol = f.stack.filter(q => q._z + q.r > FLOWER.midZ && q._z - q.r < FLOWER.topZ);
      if (!vol.some(q => q.kind === 'nectar')) continue;
      owned++; flowerCount += vol.length; flowerPts += vol.length * SCORE.flowerPiece; bonus += SCORE.nectarBonus;
    }
    const gardenCount = this.gardenCount();
    const leave = this.autoResult.leave, autoPark = this.autoResult.park;
    const inAuto = this.phase === 'auto' || this.phase === 'ready' || this.phase === 'countdown';
    const lv = inAuto && this.mode === 'match' ? 0 : leave;
    const park = (this.phase === 'teleop' || this.phase === 'settle' || this.phase === 'ended' || this.phase === 'free') && this.inLoading() ? SCORE.park : 0;
    const rows = [
      { label: 'LEAVE', pts: lv, phase: 'auto' },
      { label: 'AUTO PARK', pts: autoPark, phase: 'auto' },
      { label: `HIVE TIPS (${tipsAuto + tipsTele})`, pts: (tipsAuto + tipsTele) * SCORE.tip, phase: 'both' },
      { label: `CELL pieces (${cellCount})`, pts: cellCount * SCORE.cellPiece, phase: 'end' },
      { label: `FLOWERS (${flowerCount}, ${owned} owned)`, pts: flowerPts, phase: 'end' },
      { label: 'NECTAR bonus', pts: bonus, phase: 'end' },
      { label: `GARDEN (${gardenCount})`, pts: gardenCount * SCORE.garden, phase: 'end' },
      { label: 'PARK', pts: park, phase: 'end' },
    ];
    return { rows, total: rows.reduce((a, r) => a + r.pts, 0), cellCount, flowerCount, gardenCount, tips: tipsAuto + tipsTele, tipsAuto, tipsTele };
  }

  // ---------------------------------------------------------------- view sync
  syncModel(dt) {
    const r = this.robot;
    const g = this.model.root;
    g.position.set(r.x, 0, -r.y); g.rotation.y = r.th;
    this.model.update(dt, { spin: r.spin.map((v, i) => { const d = v - (r._ps ? r._ps[i] : v); return d; }), intake: r.intake, hood: r.hood, arm: r.arm, fly: r.fly });
    r._ps = r.spin.slice();
    const c = Math.cos(r.th), s = Math.sin(r.th);
    r.held.forEach((p, i) => {
      const [lx, lz] = heldSlot(i);
      p.x = r.x + lx * c; p.y = r.y + lx * s; p.z = lz; p.mesh.position.set(p.x, lz, -p.y);
    });
    for (const p of this.pieces) {
      if (p.state === 'air' || p.state === 'floor') { p.mesh.position.set(p.x, p.z, -p.y); }
    }
  }

  // ---------------------------------------------------------------- shot preview
  previewShot() {
    const r = this.robot, pts = [], c = Math.cos(r.th), s = Math.sin(r.th);
    let lx, lz, speed, ang, dir = 1;
    { const e = exitPoint(r.hood); lx = e.x; lz = e.z + 0.5; speed = r.power; ang = r.hood * Math.PI / 180; dir = -1; }
    let x = r.x + dir * lx * c, y = r.y + dir * lx * s, z = lz;
    const vh = speed * Math.cos(ang); let vx = dir * vh * c + r.vx, vy = dir * vh * s + r.vy, vz = speed * Math.sin(ang);
    const R = 1.5; let result = 'miss';
    for (let i = 0; i < 420; i++) {
      const dt = 1 / 90, ox = x, oy = y, oz = z;
      vz -= GRAV * dt; x += vx * dt; y += vy * dt; z += vz * dt;
      pts.push(new THREE.Vector3(x, z, -y));
      if (z <= R) break;
      if (Math.abs(x) > H || Math.abs(y) > H) break;
      let done = false;
      for (const f of this.flowers) {
        if (oz > FLOWER.topZ + 0.3 && z <= FLOWER.topZ + 0.5 && Math.hypot(x - f.x, y - f.y) < FLOWER.openR + 0.6 - R * 0.35) { result = 'flower'; done = true; }
      }
      for (const h of this.hives) for (const end of h.ends) {
        if (Math.abs(x - h.cx) > HIVE.cellW / 2 + 1) continue;
        const sOf = (yy, zz) => end.e * yy + HIVE.mouthSlope * (zz - HIVE.upZ[0]) - HIVE.mouthY;
        if (end.up && sOf(oy, oz) > 0 && sOf(y, z) <= 0 && z >= HIVE.upZ[0] - 0.5 && z <= HIVE.upZ[1] + 0.6 && Math.abs(x - h.cx) < HIVE.cellW / 2 - R * 0.35) { result = h.mine ? 'cell' : 'blocked'; done = true; }
        else if (oy * end.e > HIVE.plateY && y * end.e <= HIVE.plateY && z > HIVE.downZ[0] && z < HIVE.upZ[1]) { result = 'blocked'; done = true; }
      }
      if (done) break;
    }
    return { pts, result };
  }
}
