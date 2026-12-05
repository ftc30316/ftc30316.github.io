/*
 * sim.js — a line-by-line JavaScript copy of the 30316 auto, plus a simple model of the alliance partner.
 *
 * Source of truth (read, not changed), as of commit 356a188 "competition ready auto for league meet 2" (2026-11-20):
 *   biobuzz2.0/TeamCode/.../autos/CompetitionAuto.java
 *   biobuzz2.0/TeamCode/.../autos/routine/AutoRoutine.java, Phase.java, PhaseList.java
 *   biobuzz2.0/TeamCode/.../robot/PoseManager.java
 *
 * Everything is simulated in BLUE alliance coordinates (Pedro, inches, 0..144,
 * heading in degrees, heading = direction the INTAKE (front) points; the shooter fires out the back).
 * Red is the same path rotated 180 deg, exactly like PoseManager.getAdjustedAlliancePose.
 *
 * Commands are built when a phase starts, using the pose at that moment, the same way
 * CompetitionAuto builds Ivy commands with follower.pose() at goToNextPhase().
 *
 * The Limelight: seesHiveTags() is true when the camera can read a cell's AprilTag cluster (on the cell's
 * bottom face). From a check pose that happens once the cell on that side has swung UP, so here
 * "tags seen at the right check pose" = "the right cell is up and has finished swinging".
 *
 * The partner is NOT our code. It is modelled with our own routine from the other start side
 * (left: START_LEFT_TWO_TIP = wait for the left cell to come up, shoot, flower, shoot, park), so both
 * robots and the hive can be played together. Times are ESTIMATES: drive speed comes from Pedro tuning.
 */
(function () {
  'use strict';

  // ---------- timing constants copied from CompetitionAuto.java ----------
  const JAVA = {
    spin_up_seconds: 0.0,          // waitUntil(flywheelTimer >= spin_up_seconds)
    shoot_settle_ms: 500,          // shootSequence(): waitMs(500)
    gate_open_ms: 500,             // gateOpen(), waitMs(gate_open_ms)
    feed_seconds: 2.0,             // planner: all 4 launch in 2 s (Leo). CompetitionAuto.java still has feed_seconds = 3.5
    flower_wait_seconds: 1.8,      // jitter() while sitting in the flower
    park_reserve_seconds: 3.0,
    garden_wait_ms: 500,           // waitMs(500) at the end of collectGardenPollen*
    garden_from_left_speed: 0.5,   // maxPathSpeed.at(0.5) on the slow pass along the garden
    tipped_wait_ms: 500,           // shootWhenTipped(): waitMs(500) before reading tags
    tipped3_wait_ms: 1000,         // shootWhenTipped3Auto(): waitMs(1000) after deciding
    tipped_cutoff_seconds: 20,     // waitUntil(seesHiveTags() || timer >= 20)
    hive_check_wait_seconds: 0.5,  // checkHiveState(): let the Limelight settle
    hive_check_seconds: 1.5,       // checkHiveState(RIGHT): how long to look for tags
    auto_seconds: 30,
  };

  // ---------- assumed drive model (not in the Java, tune to match the robot) ----------
  const SPEED = {
    inchesPerSec: 60,
    degPerSec: 360,
    perPathOverhead: 0.15,
  };

  // ---------- PoseManager.java (blue, right side as written) ----------
  const P = {
    startRight: [79, 132.5, 90],
    startLeft: [79, 11.5, 270],            // getAdjustedSidePose: (x, 144 - y, -h)
    shootR: [84, 119, 90],
    shootL: [84, 23, 270],
    parkL: [132, 25, 180],
    parkR: [131, 50, 180],
    gardenLineUp: [133, 118, 90],
    gardenEnd: [133, 129, 90],
    gardenFromLeftStart: [115, 134.5, 0],
    gardenFromLeftEnd: [129, 134.5, 0],
    flowerLineUp: [114.5, 95.5, 0],
    flower: [125.7, 95.5, 0],
    flowerLineUp2: [95.5, 32, 270],
    flower2: [95.5, 15.5, 270],
    laneFlower: [112, 108, 0],
    lanePark: [112, 108, 180],
    laneShoot: [112, 108, 90],
    leftLane: [106, 20, 270],
    crossBottom: [110, 32, 90],
    crossTop: [110, 108, 90],
    crossTopToPark: [110, 108, 180],
    crossBottomToPark: [110, 32, 180],
    underHive: [82, 30, 90],
    underHiveTop: [82, 105, 90],
    underHiveBottom: [82, 36, 90],
    checkRight: [84, 119, 90],             // getHiveCheckPose(RIGHT)
    checkLeft: [84, 23, 270],              // getHiveCheckPose(LEFT)
  };

  const POSE_LABELS = {
    startRight: 'Start (right)', startLeft: 'Start (left)',
    shootR: 'Shoot right / hive check', shootL: 'Shoot left / hive check',
    parkL: 'Park left', parkR: 'Park right',
    gardenFromLeftStart: 'Garden pass start', gardenFromLeftEnd: 'Garden pass end',
    flowerLineUp: 'Flower R line-up', flower: 'Flower R',
    flowerLineUp2: 'Flower L line-up', flower2: 'Flower L',
    laneFlower: 'Right lane', leftLane: 'Left lane',
    crossBottom: 'Cross bottom', crossTop: 'Cross top',
    underHive: 'Under hive', underHiveTop: 'Under hive top', underHiveBottom: 'Under hive bottom',
  };

  // ---------- Phase.java ----------
  const PH = {
    START: 'Start', MOVE_OTHER_SIDE: 'MoveOtherSide',
    CHECK_HIVE_STATE: 'CheckHiveState', CHECK_HIVE_LEFT: 'CheckHiveStateLeft', CHECK_HIVE_RIGHT: 'CheckHiveStateRight',
    GARDEN_STRAIGHT: 'CollectGardenPollenStraight', GARDEN_FROM_LEFT: 'CollectGardenPollenFromLeft',
    FLOWER_RIGHT: 'CollectFlowerPollenRight', FLOWER_LEFT: 'CollectFlowerPollenLeft',
    SHOOT_LEFT: 'ShootLeft', SHOOT_RIGHT: 'ShootRight',
    SHOOT_RIGHT_TIPPED: 'ShootRightWhenTipped', SHOOT_RIGHT_TIPPED3: 'ShootRightWhenTipped3',
    SHOOT_UNDER_HIVE: 'ShootUnderHive', PARK_LEFT: 'ParkLeft', PARK_RIGHT: 'ParkRight', DONE: 'Done',
  };

  // ---------- AutoRoutine.java (same order as AutoRoutine.values()) ----------
  const ROUTINES = [
    ['FULL_TWO_TIP', [PH.SHOOT_RIGHT, PH.GARDEN_FROM_LEFT, PH.SHOOT_RIGHT_TIPPED, PH.FLOWER_LEFT, PH.SHOOT_LEFT, PH.PARK_LEFT],
      'Shoot right, garden, look at the hive: right cell up shoots right, else under the hive to shoot left. Then the left flower, shoot left, park left.'],
    ['THREE_TIP_RIGHT', [PH.SHOOT_RIGHT, PH.FLOWER_RIGHT, PH.SHOOT_RIGHT_TIPPED3, PH.GARDEN_FROM_LEFT, PH.PARK_RIGHT],
      'Shoot right, grab the right flower, then wait with the Limelight for the partner to tip the hive back. Tipped by 20 s: shoot right, garden, park right.'],
    ['START_RIGHT_TWO_TIP', [PH.CHECK_HIVE_STATE, PH.SHOOT_RIGHT, PH.GARDEN_FROM_LEFT, PH.SHOOT_RIGHT, PH.FLOWER_RIGHT, PH.PARK_RIGHT],
      'Check the hive, shoot right, garden, shoot right, grab the right flower, park right.'],
    ['START_LEFT_TWO_TIP', [PH.SHOOT_LEFT, PH.FLOWER_LEFT, PH.SHOOT_LEFT, PH.PARK_LEFT],
      'Start left: wait for the tip, shoot, grab the left flower, shoot, park left.'],
    ['GARDEN_ONLY', [PH.SHOOT_RIGHT, PH.GARDEN_FROM_LEFT, PH.SHOOT_RIGHT, PH.PARK_RIGHT],
      'Start right: shoot, garden, shoot right, park right.'],
    ['FLOWER_ONLY_RIGHT', [PH.SHOOT_RIGHT, PH.FLOWER_RIGHT, PH.SHOOT_RIGHT, PH.PARK_RIGHT],
      'Start right: shoot, grab the right flower, shoot right, park right.'],
    ['JUST_PARK_LEFT', [PH.PARK_LEFT], 'Park on the left side.'],
    ['JUST_PARK_RIGHT', [PH.PARK_RIGHT], 'Park on the right side.'],
  ];

  const PHASE_NAMES = {
    ShootRight: 'Shoot from the right spot',
    ShootLeft: 'Shoot from the left spot',
    CollectGardenPollenStraight: 'Collect garden pollen',
    CollectGardenPollenFromLeft: 'Collect garden pollen (slow pass)',
    CollectFlowerPollenRight: 'Collect right-side flower',
    CollectFlowerPollenLeft: 'Collect left-side flower',
    ShootRightWhenTipped: 'Look at the hive, pick a side',
    ShootRightWhenTipped3: 'Limelight: wait for the partner tip',
    CheckHiveState: 'Limelight: check the hive',
    CheckHiveStateLeft: 'Limelight: check the hive (left)',
    CheckHiveStateRight: 'Limelight: check the hive (right)',
    ShootUnderHive: 'Under the hive, shoot left, come back',
    MoveOtherSide: 'Move to the other side',
    Start: 'Start',
    ParkLeft: 'Park (left)',
    ParkRight: 'Park (right)',
  };

  // ---------- PhaseList.java ----------
  class PhaseList {
    constructor(phases) { this.phases = phases.slice(); this.index = -1; }
    next() { this.index++; return this.current(); }
    current() {
      if (this.index < 0) return PH.START;
      if (this.index >= this.phases.length) return PH.DONE;
      return this.phases[this.index];
    }
    skip(phase) {
      for (let i = this.phases.length - 1; i >= 0; i--) if (this.phases[i] === phase) this.phases.splice(i, 1);
      for (let i = this.phases.length - 1; i > 0; i--) {
        if (this.phases[i] === PH.SHOOT_LEFT && this.phases[i - 1] === PH.SHOOT_LEFT) this.phases.splice(i, 1);
      }
      return this;
    }
    contains(p) { return this.phases.includes(p); }
    switchToRightSide() {
      for (let i = Math.max(this.index + 1, 0); i < this.phases.length; i++) {
        if (this.phases[i] === PH.SHOOT_LEFT) this.phases[i] = PH.SHOOT_RIGHT;
        else if (this.phases[i] === PH.FLOWER_LEFT) this.phases[i] = PH.FLOWER_RIGHT;
      }
      return this;
    }
    switchToLeftSide() {
      for (let i = Math.max(this.index + 1, 0); i < this.phases.length; i++) {
        if (this.phases[i] === PH.SHOOT_RIGHT) this.phases[i] = PH.SHOOT_LEFT;
        else if (this.phases[i] === PH.FLOWER_RIGHT) this.phases[i] = PH.FLOWER_LEFT;
      }
      return this;
    }
    addNext(p) { this.phases.splice(Math.max(this.index + 1, 0), 0, p); return this; }
    toString() { return this.phases.join(' -> '); }
  }

  // ---------- geometry helpers ----------
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const norm = (h) => ((h % 360) + 360) % 360;
  const dTurn = (a, b) => { const d = norm(b - a); return d > 180 ? d - 360 : d; }; // signed shortest
  const segTime = (a, b, slow) =>
    SPEED.perPathOverhead + Math.max(dist(a, b) / (SPEED.inchesPerSec * (slow || 1)), Math.abs(dTurn(a[2], b[2])) / SPEED.degPerSec);
  const lerpPose = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, norm(a[2] + dTurn(a[2], b[2]) * f)];

  // the hive as the Limelight sees it: which cell is up (and done swinging) at time t
  const TIP_SECONDS = 0.9;
  function hiveOracle(flips) {
    const settled = flips.map((f) => ({ t: f.t < 0 ? -1 : f.t + TIP_SECONDS, up: f.up }));
    return {
      upAt(t) { let up = settled[0].up; for (const f of settled) { if (f.t <= t) up = f.up; else break; } return up; },
      // earliest time >= t that `side` is up and settled (Infinity if never)
      nextUp(side, t) {
        if (this.upAt(t) === side) return t;
        for (const f of settled) if (f.t > t && f.up === side) return f.t;
        return Infinity;
      },
    };
  }

  /*
   * Action kinds inside a phase command:
   *   {k:'seg', from: pose|null, to: pose, slow}   follow(line) — from null means follower.pose() at build time
   *   {k:'wait', s, label}                          waitMs
   *   {k:'spin'}                                    waitUntil(flywheelTimer >= spin_up_seconds)
   *   {k:'feed'}                                    feed() + waitMs(feed_seconds)
   *   {k:'flywheel'}                                startFlywheel()
   *   {k:'look', side, until, label}                waitUntil(seesHiveTags() || timeout): Limelight looking at `side`
   *   {k:'call', fn}                                instant(...)
   *   {k:'flower', down: bool}                      flowerDown()/flowerUp()
   *   {k:'intake', s, src}                          the jitter() hold while sitting in the flower
   */
  function simulate(opts) {
    const routineName = opts.routine;
    const side = opts.side;                 // 'LEFT' | 'RIGHT'
    const startDelay = opts.startDelay || 0;
    const tagWait = opts.tagWait == null ? 8 : opts.tagWait;
    const hive = opts.hive || hiveOracle([{ t: -1, up: 'R' }]);

    const def = ROUTINES.find((r) => r[0] === routineName);
    const phases = new PhaseList(def[1]);
    // planner what-if, not in AutoRoutine.java: shoot again after the garden pass
    if (opts.extraShoot && routineName === 'THREE_TIP_RIGHT') {
      const gi = phases.phases.indexOf(PH.GARDEN_FROM_LEFT);
      if (gi >= 0) phases.phases.splice(gi + 1, 0, PH.SHOOT_RIGHT);
    }
    const startPose = side === 'RIGHT' ? P.startRight : P.startLeft;
    const cutoff = JAVA.auto_seconds - JAVA.park_reserve_seconds;

    let pose = startPose.slice();
    let t = 0;
    let flywheelOn = false;
    let flyT0 = 0;
    let done = false;
    const steps = [];      // one per phase that ran
    const timeline = [];   // flat list for animation
    const notes = [];
    const looks = [];      // Limelight windows: {t0, t1, side, seenAt}
    let cut = null;

    const d = (p) => dist(pose, p);
    const moveTo = (to) => [{ k: 'seg', from: null, to }];
    const line = (a, b, slow) => [{ k: 'seg', from: a, to: b, slow }];

    // ---- builders mirroring CompetitionAuto.java ----
    function driveToShoot(shootPose) {
      if (d(shootPose) < 1.0) return [];
      const onRight = d(P.shootR) < d(P.shootL);
      if (shootPose === P.shootL && onRight) return underHiveToLeft();
      if (shootPose === P.shootR && !onRight) return underHiveToRight();
      if (shootPose === P.shootR && d(P.flowerLineUp) < 3) {
        return [...moveTo(P.laneShoot), ...line(P.laneShoot, shootPose)];
      }
      return moveTo(shootPose);
    }
    function underHiveToRight() {
      return [...moveTo(P.underHive), ...line(P.underHive, P.underHiveBottom),
        ...line(P.underHiveBottom, P.underHiveTop), ...line(P.underHiveTop, P.shootR)];
    }
    function underHiveToLeft() {
      let top;
      if (d(P.gardenEnd) < 3) top = moveTo(P.underHiveTop);
      else top = [...driveToShoot(P.shootR), ...line(P.shootR, P.underHiveTop)];
      return [...top, ...line(P.underHiveTop, P.underHiveBottom),
        ...line(P.underHiveBottom, P.underHive), ...line(P.underHive, P.shootL)];
    }
    function shootSequence(target) {
      return [{ k: 'wait', s: JAVA.shoot_settle_ms / 1000, label: 'settle' },
        { k: 'wait', s: JAVA.gate_open_ms / 1000, label: 'open gate' },
        { k: 'feed', target }];
    }
    function shoot(shootPose) {
      return [{ k: 'flywheel' }, ...driveToShoot(shootPose), { k: 'spin' }, ...shootSequence(shootPose === P.shootR ? 'R' : 'L')];
    }
    function collectGardenStraight() {
      return [...moveTo(P.gardenLineUp), { k: 'seg', from: P.gardenLineUp, to: P.gardenEnd, collect: 'garden' },
        { k: 'wait', s: JAVA.garden_wait_ms / 1000, label: 'intake' }];
    }
    function collectGardenFromLeft() {
      return [...moveTo(P.gardenFromLeftStart),
        { k: 'seg', from: P.gardenFromLeftStart, to: P.gardenFromLeftEnd, collect: 'garden', slow: JAVA.garden_from_left_speed },
        { k: 'wait', s: JAVA.garden_wait_ms / 1000, label: 'intake' }];
    }
    function collectFlowerRight() {
      let getToLane = moveTo(P.laneFlower);
      if (d(P.shootL) < d(P.shootR)) getToLane = [...underHiveToRight(), ...line(P.shootR, P.laneFlower)];
      return [...getToLane, ...line(P.laneFlower, P.flowerLineUp), { k: 'flower', down: true },
        ...line(P.flowerLineUp, P.flower), { k: 'intake', s: JAVA.flower_wait_seconds, src: 'flowerR' },
        ...line(P.flower, P.flowerLineUp), { k: 'flower', down: false }];
    }
    function collectFlowerLeft() {
      let getTo = moveTo(P.flowerLineUp2);
      if (d(P.shootR) < d(P.shootL)) getTo = [...underHiveToLeft(), ...line(P.shootL, P.flowerLineUp2)];
      return [...getTo, { k: 'flower', down: true }, ...line(P.flowerLineUp2, P.flower2),
        { k: 'intake', s: JAVA.flower_wait_seconds, src: 'flowerL' },
        ...line(P.flower2, P.flowerLineUp2), { k: 'flower', down: false }];
    }
    function parkRight() {
      const park = P.parkR;
      if (d(P.shootL) < d(P.shootR)) {
        return [{ k: 'flower', down: false }, ...moveTo(P.crossBottom), ...line(P.crossBottom, P.crossTop), ...line(P.crossTop, park)];
      }
      if (d(P.flower) < 6) return [...moveTo(P.flowerLineUp), { k: 'flower', down: false }, ...line(P.flowerLineUp, park)];
      if (d(P.flowerLineUp) < 3) return [{ k: 'flower', down: false }, ...moveTo(park)];
      return [{ k: 'flower', down: false }, ...moveTo(P.lanePark), ...line(P.lanePark, park)];
    }
    function parkLeft() {
      const park = P.parkL;
      if (d(P.shootR) < d(P.shootL)) {
        return [{ k: 'flower', down: false }, ...moveTo(P.crossTopToPark), ...line(P.crossTopToPark, P.crossBottomToPark),
          ...line(P.crossBottomToPark, park)];
      }
      if (d(P.flower2) < 6) {
        return [...moveTo(P.flowerLineUp2), { k: 'flower', down: false }, ...line(P.flowerLineUp2, P.leftLane), ...line(P.leftLane, park)];
      }
      if (d(startPose) < 3) return [...moveTo(P.shootL), ...line(P.shootL, P.leftLane), ...line(P.leftLane, park)];
      return [{ k: 'flower', down: false }, ...moveTo(P.leftLane), ...line(P.leftLane, park)];
    }
    function moveOtherSide() {
      if (d(P.shootR) < d(P.shootL)) {
        return [...moveTo(P.crossTop), ...line(P.crossTop, P.crossBottom), ...line(P.crossBottom, P.shootL)];
      }
      return [...moveTo(P.shootL), ...line(P.shootL, P.crossBottom), ...line(P.crossBottom, P.crossTop), ...line(P.crossTop, P.shootR)];
    }
    // shootWhenTipped(): look once from the right check pose, then pick the side to shoot
    function shootWhenTipped() {
      return [...moveTo(P.checkRight), { k: 'look', side: 'R', until: () => t + JAVA.tipped_wait_ms / 1000, label: 'Limelight: read tags', fixed: true },
        { k: 'call', fn: (seen) => {
          if (seen) { phases.addNext(PH.SHOOT_RIGHT); notes.push(`At ${t.toFixed(1)} s the Limelight sees the right cell's tags, so a ShootRight is added next.`); }
          else { phases.addNext(PH.SHOOT_LEFT); notes.push(`At ${t.toFixed(1)} s there are no right-cell tags, so a ShootLeft (under the hive) is added next.`); }
        } }];
    }
    // shootWhenTipped3Auto(): park at the right check pose and wait for the partner to tip the hive back
    function shootWhenTipped3() {
      return [{ k: 'flywheel' }, ...moveTo(P.checkRight), { k: 'look', side: 'R', until: () => JAVA.tipped_cutoff_seconds, label: 'Limelight: wait for tags' },
        { k: 'call', fn: () => {
          if (t < JAVA.tipped_cutoff_seconds) {
            phases.addNext(PH.SHOOT_RIGHT);
            notes.push(`The Limelight sees the right cell's tags at ${t.toFixed(1)} s (before 20 s), so a ShootRight is added next.`);
          } else {
            phases.addNext(PH.SHOOT_UNDER_HIVE);
            notes.push('No tags by 20 s, so ShootUnderHive is added next (under the hive, shoot left, come back).');
          }
        } },
        { k: 'wait', s: JAVA.tipped3_wait_ms / 1000, label: 'let the hive settle' }];
    }
    function closestHiveCheckSide() { return d(P.checkRight) < d(P.checkLeft) ? 'RIGHT' : 'LEFT'; }
    function checkHiveState(cside) {
      const checkPose = cside === 'LEFT' ? P.checkLeft : P.checkRight;
      const maxWait = cside === 'LEFT' ? tagWait : JAVA.hive_check_seconds;
      const drive = cside === 'LEFT' ? [...moveTo(P.shootL), ...line(P.shootL, checkPose)] : moveTo(checkPose);
      const cell = cside === 'LEFT' ? 'L' : 'R';
      return [...drive, { k: 'wait', s: JAVA.hive_check_wait_seconds, label: 'Limelight settles' },
        { k: 'look', side: cell, until: () => t + maxWait, label: 'Limelight: check the hive' },
        { k: 'call', fn: (seen) => {
          if (seen) { notes.push(`Hive check: the ${cside.toLowerCase()} cell is up, so the routine stays as it is.`); return; }
          if (cside === 'LEFT') phases.switchToRightSide(); else phases.switchToLeftSide();
          phases.addNext(PH.MOVE_OTHER_SIDE);
          notes.push(`Hive check: no ${cside.toLowerCase()}-cell tags, so the routine switches sides and adds MoveOtherSide.`);
        } }];
    }
    function shootUnderHive() {
      return [{ k: 'flywheel' }, ...underHiveToLeft(), { k: 'spin' }, ...shootSequence('L'),
        ...line(P.shootL, P.underHive), ...line(P.underHive, P.underHiveBottom),
        ...line(P.underHiveBottom, P.underHiveTop), ...line(P.underHiveTop, P.shootR)];
    }
    function build(phase) {
      switch (phase) {
        case PH.SHOOT_RIGHT: return shoot(P.shootR);
        case PH.SHOOT_LEFT: return shoot(P.shootL);
        case PH.GARDEN_STRAIGHT: return collectGardenStraight();
        case PH.GARDEN_FROM_LEFT: return collectGardenFromLeft();
        case PH.FLOWER_LEFT: return collectFlowerLeft();
        case PH.FLOWER_RIGHT: return collectFlowerRight();
        case PH.CHECK_HIVE_STATE: return checkHiveState(closestHiveCheckSide());
        case PH.CHECK_HIVE_LEFT: return checkHiveState('LEFT');
        case PH.CHECK_HIVE_RIGHT: return checkHiveState('RIGHT');
        case PH.SHOOT_RIGHT_TIPPED: return shootWhenTipped();
        case PH.SHOOT_RIGHT_TIPPED3: return shootWhenTipped3();
        case PH.SHOOT_UNDER_HIVE: return shootUnderHive();
        case PH.MOVE_OTHER_SIDE: return moveOtherSide();
        case PH.PARK_LEFT: return parkLeft();
        case PH.PARK_RIGHT: return parkRight();
      }
      return [];
    }

    function startFlywheel() {
      if (!flywheelOn) { flywheelOn = true; flyT0 = t; timeline.push({ type: 'flywheel', t0: t, on: true }); }
    }

    // run one phase command; returns false if the 27 s cutoff stopped it
    function runCmd(phase, cmd, allowCut) {
      const step = { phase, segs: [], events: [], t0: t, startPose: pose.slice() };
      steps.push(step);
      const buildPose = pose.slice();
      let lastSeen = false;
      for (const act of cmd) {
        if (act.k === 'seg') {
          const a = act.from || buildPose;
          const b = act.to;
          const dt = segTime(a, b, act.slow);
          if (allowCut && t + dt > cutoff) {
            const f = Math.max(0, Math.min(1, (cutoff - t) / dt));
            const mid = lerpPose(a, b, f);
            step.segs.push([a, mid]);
            timeline.push({ type: 'drive', t0: t, t1: cutoff, a, b: mid, phase });
            return doCut(step, mid);
          }
          step.segs.push([a, b]);
          timeline.push({ type: 'drive', t0: t, t1: t + dt, a, b, phase, collect: act.collect });
          t += dt;
          pose = b.slice();
        } else if (act.k === 'flywheel') {
          startFlywheel();
        } else if (act.k === 'flower') {
          timeline.push({ type: 'flower', t0: t, down: act.down });
        } else if (act.k === 'call') {
          act.fn(lastSeen);
        } else {
          let dt = 0, label = '', extra = {};
          if (act.k === 'wait') { dt = act.s; label = act.label; }
          else if (act.k === 'intake') { dt = act.s; label = 'intake'; }
          else if (act.k === 'feed') { dt = JAVA.feed_seconds; label = 'feed / shoot'; }
          else if (act.k === 'spin') { dt = Math.max(0, JAVA.spin_up_seconds - (t - flyT0)); label = 'spin up'; }
          else if (act.k === 'look') {
            const until = act.until();
            let seenAt;
            if (act.fixed) {                          // waitMs, then one read
              dt = Math.max(0, until - t);
              seenAt = hive.upAt(until) === act.side ? until : null;
            } else {                                  // waitUntil(tags || timeout)
              const s = hive.nextUp(act.side, t);
              seenAt = s <= until ? s : null;
              dt = Math.max(0, (seenAt != null ? seenAt : until) - t);
            }
            lastSeen = seenAt != null;
            label = act.label;
            extra = { side: act.side, seenAt };
            looks.push({ t0: t, t1: t + dt, side: act.side, seenAt, phase });
          }
          if (allowCut && t + dt > cutoff) {
            step.events.push({ label, pose: pose.slice(), t0: t, t1: cutoff, cut: true });
            timeline.push({ type: act.k, t0: t, t1: cutoff, pose: pose.slice(), phase, cut: true, target: act.target, src: act.src, label, ...extra });
            return doCut(step, pose);
          }
          if (dt > 0 || act.k === 'feed' || act.k === 'look') {
            step.events.push({ label, pose: pose.slice(), t0: t, t1: t + dt, ...extra });
            timeline.push({ type: act.k, t0: t, t1: t + dt, pose: pose.slice(), phase, target: act.target, src: act.src, label, ...extra });
          }
          t += dt;
        }
      }
      step.t1 = t;
      step.endPose = pose.slice();
      return true;
    }

    function doCut(step, at) {
      step.t1 = cutoff;
      step.cut = true;
      step.endPose = at.slice();
      t = cutoff;
      pose = at.slice();
      cut = { pose: at.slice(), t: cutoff, phase: step.phase };
      timeline.push({ type: 'cutoff', t0: cutoff });
      const park = phases.contains(PH.PARK_LEFT) ? PH.PARK_LEFT : phases.contains(PH.PARK_RIGHT) ? PH.PARK_RIGHT : null;
      if (park) { runCmd(park, build(park), false); steps[steps.length - 1].afterCut = true; }
      done = true;
      return false;
    }

    // ---- Start phase (start() + loop() in CompetitionAuto) ----
    // start(): flywheel on right away and the intake running, whatever the start delay
    startFlywheel();
    timeline.push({ type: 'intakeOn', t0: 0 });
    const needsTip = side === 'LEFT' && phases.contains(PH.SHOOT_LEFT) && !phases.contains(PH.CHECK_HIVE_LEFT);
    if (startDelay > 0) {
      timeline.push({ type: 'wait', t0: 0, t1: startDelay, pose: pose.slice(), phase: 'Start', label: 'start delay' });
      steps.push({ phase: 'Start', segs: [], events: [{ label: 'start delay', pose: pose.slice(), t0: 0, t1: startDelay }],
        t0: 0, t1: startDelay, startPose: pose.slice(), endPose: pose.slice() });
    }
    t = startDelay;
    if (needsTip) {
      // a LEFT start that shoots left waits at the wall until the Limelight sees a tag (the left cell up)
      const s = hive.nextUp('L', t);
      const seen = s - t <= tagWait;
      const seenAt = seen ? s : null;
      const t1 = seen ? s : t + tagWait;
      const label = 'Limelight: wait for the tip';
      steps.push({ phase: 'Start', segs: [], events: [{ label, pose: pose.slice(), t0: t, t1, side: 'L', seenAt }],
        t0: t, t1, startPose: pose.slice(), endPose: pose.slice(), waitTip: true });
      timeline.push({ type: 'look', t0: t, t1, pose: pose.slice(), phase: 'Start', label, side: 'L', seenAt });
      looks.push({ t0: t, t1, side: 'L', seenAt, phase: 'Start' });
      t = t1;
      if (!seen) {
        phases.switchToRightSide();
        notes.push(`No tag seen in ${tagWait} s: the rest of the routine switches to the right side.`);
        runCmd(PH.MOVE_OTHER_SIDE, moveOtherSide(), true);
      } else if (seenAt > startDelay + 0.05) {
        notes.push(`Waits at the start until ${seenAt.toFixed(1)} s, when the left cell is up and its tags show.`);
      }
    }

    while (!done) {
      const ph = phases.next();
      if (ph === PH.DONE) break;
      const isPark = ph === PH.PARK_LEFT || ph === PH.PARK_RIGHT;
      const ok = runCmd(ph, build(ph), !isPark);
      if (!ok || isPark) break;
    }

    return {
      routine: routineName, side, startPose, steps, timeline, notes, cut, looks,
      endTime: t, finalPhases: phases.phases.slice(), needsTip,
      originalPhases: def[1].slice(), description: def[2], extraShoot: !!(opts.extraShoot && routineName === 'THREE_TIP_RIGHT'),
    };
  }

  // ---------- alliance transform (PoseManager.getAdjustedAlliancePose) ----------
  function toAlliance(p, alliance) {
    if (alliance !== 'RED') return p.slice();
    return [144 - p[0], 144 - p[1], norm(p[2] + 180)];
  }

  // ---------- world state for the animation (visual only, not in the Java) ----------
  // Blue hive (manual fig 9-9 / 9-10): pivot at x 84.75 (hives 25.5 in apart), y 72, 43.95 in up.
  // Each cell runs 9.42..21.46 in along an arm tipped 30 deg, so its opening sits about 15.8 in
  // either side of the pivot in plan view. R = the cell toward y 144 (the right-start side).
  const HIVE = { blueX: 84.75, redX: 59.25, pivotY: 72, pivotZ: 43.95, tilt: 30, cellNear: 9.42, cellFar: 21.46,
    cellWidth: 20, cellWall: 7.61, cellPeak: 14, frameW: 49.46, frameD: 38.95 };
  const CELLS = { R: [84.75, 87.8], L: [84.75, 56.2] };     // shot targets (opening of each blue cell)

  // 3D points of one cell, blue coords (x, y, z up), for a hive rolled phi degrees about the x axis
  // (phi > 0 lifts the +y end). side = +1 for the R cell (toward y 144), -1 for L.
  // Profile from manual fig 9-11: 20 in wide, 7.61 in walls, 14 in to the peak; 12 in deep along the arm.
  const CELL_PROFILE = [[-10, -1.4], [10, -1.4], [10, 6.2], [0, 12.6], [-10, 6.2]];
  function cellPoints(hx, side, phiDeg) {
    const f = phiDeg * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f);
    const a = [0, side * c, side * sn];          // along the arm, outward
    const n = [0, -sn, c];                       // the hive's "up"
    const at = (d, u, v) => [hx + u, 72 + a[1] * d + n[1] * v, HIVE.pivotZ + a[2] * d + n[2] * v];
    return {
      inner: CELL_PROFILE.map(([u, v]) => at(HIVE.cellNear, u, v)),
      outer: CELL_PROFILE.map(([u, v]) => at(HIVE.cellFar, u, v)),
      armEnd: at(HIVE.cellNear, 0, -1.4),
      target: at(HIVE.cellFar, 0, 5.6),
      at,
    };
  }
  const GARDEN_POLLEN = [[134.2, 141.2], [137, 141.2], [139.8, 141.2], [142.6, 141.2]];
  const FLOWERS = { flowerR: [141, 96], flowerL: [96, 3] };
  const SHOT_FLIGHT = 0.75;

  // one robot's balls, mechanisms and shots from its timeline
  function robotWorld(sim, who) {
    let count = 4;
    const shots = [], ballSteps = [{ t: 0, n: 4 }];
    const gardenTaken = [], flowerTaken = { flowerR: [], flowerL: [] };
    const flowerArm = [{ t: -1, down: false }], flywheel = [{ t: -1, on: false }];
    let intakeOn = Infinity;
    for (const e of sim.timeline) {
      if (e.type === 'flywheel') flywheel.push({ t: e.t0, on: e.on });
      else if (e.type === 'flower') flowerArm.push({ t: e.t0, down: e.down });
      else if (e.type === 'intakeOn') intakeOn = Math.min(intakeOn, e.t0);
      else if (e.type === 'feed') {
        const n = count; let fired = 0;
        for (let i = 0; i < n; i++) {
          const ts = e.t0 + 0.2 + i * ((JAVA.feed_seconds - 0.3) / 4);
          if (ts >= e.t1) break;
          shots.push({ t: ts, arrive: ts + SHOT_FLIGHT, from: e.pose, target: e.target, who });
          count--; fired++;
          ballSteps.push({ t: ts, n: count });
        }
        e.fired = fired; e.loaded = n;
      } else if (e.type === 'drive' && e.collect === 'garden') {
        for (let i = 0; i < 4 && count < 4; i++) {
          const ts = e.t0 + (e.t1 - e.t0) * (0.35 + 0.17 * i);
          gardenTaken.push(ts); count++;
          ballSteps.push({ t: ts, n: count });
        }
      } else if (e.type === 'intake' && FLOWERS[e.src]) {
        for (let i = 0; i < 4 && count < 4; i++) {
          const ts = e.t0 + (e.t1 - e.t0) * (0.15 + 0.2 * i);
          if (ts >= e.t1) break;
          flowerTaken[e.src].push(ts); count++;
          ballSteps.push({ t: ts, n: count });
        }
      }
    }
    sim.drives = sim.timeline.filter((e) => e.type === 'drive');
    sim.waits = sim.timeline.filter((e) => ['wait', 'spin', 'feed', 'intake', 'look'].includes(e.type));
    sim.robot = { shots, ballSteps, gardenTaken, flowerTaken, flowerArm, flywheel, intakeOn };
    return sim.robot;
  }

  // HIVE TIP (manual 9.6, 10.4, 10.5.1): each hive is bi-stable and holds its position until enough POLLEN
  // or NECTAR is LAUNCHED into the upward-facing CELL. At setup each upward-facing CELL already holds
  // 3 NECTAR of its color, so the first TIP only needs a few POLLEN on top (tipAt, default 3).
  // After a tip the cell that comes up is empty; it tips once tipEmpty pollen land in it (default 4,
  // one full volley from either robot). When it tips, the up cell swings down and spills everything.
  // Pollen launched at a downward cell, or at a hive that is still swinging, does not count.
  const START_NECTAR = 3;
  function runHive(allShots, tipAt, tipEmpty) {
    let up = 'R';                                   // blue hiveUpSide starts RIGHT in applySettings()
    let swingUntil = -1;
    const inCell = { R: 0, L: 0 }, nectar = { R: START_NECTAR, L: 0 };
    const cells = [{ t: -1, R: 0, L: 0, nR: START_NECTAR, nL: 0 }];
    const snap = (t) => cells.push({ t, R: inCell.R, L: inCell.L, nR: nectar.R, nL: nectar.L });
    const flips = [{ t: -1, up: 'R' }], tips = [], spills = [];
    const needed = (c) => (nectar[c] > 0 ? nectar[c] + tipAt : tipEmpty);
    const tipNow = (t, why, who) => {
      const old = up;
      up = old === 'R' ? 'L' : 'R';
      flips.push({ t, up });
      tips.push({ t, up, why, who });
      if (inCell[old] + nectar[old] > 0) spills.push({ t: t + 0.35, cell: old, n: inCell[old], nectar: nectar[old] });
      inCell[old] = 0; nectar[old] = 0;
      snap(t + 0.35);
      swingUntil = t + TIP_SECONDS;
    };
    const shots = allShots.slice().sort((a, b) => a.arrive - b.arrive);
    for (const sh of shots) {
      if (sh.target === up && sh.arrive >= swingUntil) {
        inCell[up]++;
        sh.result = 'in';
        snap(sh.arrive);
        if (inCell[up] + nectar[up] >= needed(up)) {
          tipNow(sh.arrive + 0.1, nectar[up] ? `${nectar[up]} nectar + ${inCell[up]} pollen` : `${inCell[up]} pollen`, sh.who);
        }
      } else {
        sh.result = 'bounce';                       // cell facing down, or the hive is still swinging
      }
    }
    return { flips, cells, tips, spills, tipAt, tipEmpty };
  }

  /*
   * Play both robots and the hive together. The robots' choices depend on the hive (Limelight waits),
   * and the hive depends on their shots, so run them a few times until the hive's flips stop changing.
   */
  function simulateMatch(o) {
    const tipAt = Math.max(1, o.tipAt || 3), tipEmpty = Math.max(1, o.tipEmpty || 4);
    const partnerSide = o.side === 'RIGHT' ? 'LEFT' : 'RIGHT';
    const partnerRoutine = partnerSide === 'LEFT' ? 'START_LEFT_TWO_TIP' : 'FLOWER_ONLY_RIGHT';
    let flips = [{ t: -1, up: 'R' }], ours, partner, hiveW;
    const key = (f) => f.map((x) => x.t.toFixed(2) + x.up).join('|');
    for (let iter = 0; iter < 10; iter++) {
      const hive = hiveOracle(flips);
      ours = simulate({ routine: o.routine, side: o.side, startDelay: o.startDelay, tagWait: o.tagWait, hive, extraShoot: o.extraShoot });
      partner = o.partner ? simulate({ routine: partnerRoutine, side: partnerSide, startDelay: o.partnerDelay || 0, tagWait: 8, hive }) : null;
      const rw = robotWorld(ours, 'us');
      const pw = partner ? robotWorld(partner, 'partner') : null;
      hiveW = runHive([...rw.shots, ...(pw ? pw.shots : [])], tipAt, tipEmpty);
      if (key(hiveW.flips) === key(flips)) break;
      flips = hiveW.flips;
    }
    if (partner) partner.partnerRoutine = partnerRoutine;
    // field items are shared: garden + flower pollen taken by either robot
    const gardenTaken = [...ours.robot.gardenTaken, ...(partner ? partner.robot.gardenTaken : [])].sort((a, b) => a - b);
    const flowerTaken = {
      flowerR: [...ours.robot.flowerTaken.flowerR, ...(partner ? partner.robot.flowerTaken.flowerR : [])],
      flowerL: [...ours.robot.flowerTaken.flowerL, ...(partner ? partner.robot.flowerTaken.flowerL : [])],
    };
    const shots = [...ours.robot.shots, ...(partner ? partner.robot.shots : [])];
    ours.world = Object.assign({}, hiveW, { shots, gardenTaken, flowerTaken });
    ours.partner = partner;
    return ours;
  }

  const lastBefore = (arr, t) => { let v = arr[0]; for (const x of arr) { if (x.t <= t) v = x; else break; } return v; };
  const ease = (f) => f * f * (3 - 2 * f);
  function hivePhiAt(flips, t) {
    let prev = flips[0].up, cur = flips[0].up, tf = -99;
    for (const x of flips) { if (x.t <= t) { prev = cur; cur = x.up; tf = x.t; } else break; }
    const to = cur === 'R' ? 30 : -30, from = prev === 'R' ? 30 : -30;
    const k = Math.min(1, Math.max(0, (t - tf) / TIP_SECONDS));
    return from + (to - from) * ease(k);
  }

  // where one robot is and what it is doing at time t
  function robotAt(sim, t) {
    const r = sim.robot;
    let pose = sim.startPose.slice(), moving = false;
    for (const dr of sim.drives) {
      if (t >= dr.t1) pose = dr.b.slice();
      else if (t >= dr.t0) { pose = lerpPose(dr.a, dr.b, ease((t - dr.t0) / Math.max(1e-6, dr.t1 - dr.t0))); moving = true; break; }
      else break;
    }
    let phase = 'Start', stepIndex = -1;
    sim.steps.forEach((s, i) => { if (t >= s.t0 - 1e-9 && (t < s.t1 || i === sim.steps.length - 1)) { phase = s.phase; stepIndex = i; } });
    if (sim.steps.length && t >= sim.steps[sim.steps.length - 1].t1) { phase = 'Done'; stepIndex = sim.steps.length - 1; }
    let action = moving ? 'driving' : 'idle';
    let ll = null;
    for (const wt of sim.waits) if (t >= wt.t0 && t < wt.t1) { action = wt.label || wt.type; }
    for (const lk of sim.looks) {
      // the Limelight window, plus a short beat after the tags show so the "seen" state is visible
      const end = lk.seenAt != null ? Math.max(lk.t1, lk.seenAt + 0.9) : lk.t1;
      if (t >= lk.t0 && t < end) ll = { side: lk.side, seen: lk.seenAt != null && t >= lk.seenAt, seenAt: lk.seenAt, t0: lk.t0, t1: lk.t1 };
    }
    if (phase === 'Done') action = 'parked';
    return {
      pose, moving, phase, stepIndex, action, ll,
      balls: lastBefore(r.ballSteps, t).n,
      flowerDown: lastBefore(r.flowerArm, t).down,
      flywheel: lastBefore(r.flywheel, t).on,
      intake: t >= r.intakeOn && phase !== 'Done',
    };
  }

  function stateAt(sim, t) {
    const w = sim.world;
    const me = robotAt(sim, t);
    const flying = w.shots.filter((s) => t >= s.t && t < s.t + SHOT_FLIGHT).map((s) => ({ ...s, f: (t - s.t) / SHOT_FLIGHT }));
    const scored = w.shots.filter((s) => s.result === 'in' && t >= s.arrive).length;
    const falling = w.shots.filter((s) => s.result === 'bounce' && t >= s.arrive && t < s.arrive + 0.6).map((s) => ({ ...s, f: (t - s.arrive) / 0.6 }));
    const spilling = w.spills.filter((s) => t >= s.t && t < s.t + 0.8).map((s) => ({ ...s, f: (t - s.t) / 0.8 }));
    const cellNow = lastBefore(w.cells, t);
    const tipCount = w.tips.filter((x) => x.t <= t).length;
    const hiveUp = lastBefore(w.flips, t).up;
    const nectarUp = hiveUp === 'R' ? cellNow.nR : cellNow.nL;
    return Object.assign(me, {
      t,
      partner: sim.partner ? robotAt(sim.partner, t) : null,
      hiveUp,
      hivePhi: hivePhiAt(w.flips, t),
      gardenLeft: 4 - w.gardenTaken.filter((x) => x <= t).length,
      flowerLeft: { flowerR: 4 - w.flowerTaken.flowerR.filter((x) => x <= t).length, flowerL: 4 - w.flowerTaken.flowerL.filter((x) => x <= t).length },
      flying, scored, falling, spilling, inCell: { R: cellNow.R, L: cellNow.L }, nectar: { R: cellNow.nR, L: cellNow.nL },
      tipAt: w.tipAt, load: nectarUp > 0 ? nectarUp + w.tipAt : w.tipEmpty, tipCount,
      cut: sim.cut && t >= sim.cut.t,
    });
  }

  window.AutoSim = { START_NECTAR, TIP_SECONDS, simulateMatch, stateAt, CELLS, HIVE, cellPoints, GARDEN_POLLEN, FLOWERS, simulate, toAlliance, P, POSE_LABELS, PH, ROUTINES, PHASE_NAMES, JAVA, SPEED, lerpPose, norm, dTurn, dist };
})();
