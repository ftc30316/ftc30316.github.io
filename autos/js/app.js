/*
 * app.js — prompter sidebar, playback, step list and Export.
 * The prompter mirrors CompetitionAuto.setupPrompter() (Marrow Prompter 1.2.0):
 *   1 alliance     OptionPrompt("Select Alliance", BLUE, RED)
 *   2 start_side   OptionPrompt("Select Start Side", LEFT, RIGHT)
 *   3 routine      OptionPrompt("Select Routine", AutoRoutine.values())
 *   4 start_delay  ValuePrompt("Start Delay (s)", 0..10, default 0, step 1)
 *   5 tag_wait     ValuePrompt("Tag Wait Before Moving Sides (s)", 0..15, default 8, step 1) showIf start_side == LEFT
 *   6 MessagePrompt("placeholder")
 *   7 summary (showSummary)
 * Marrow controls: OptionPrompt's cursor starts on the first option, DPAD_UP/DOWN move it (and wrap), A picks.
 * ValuePrompt starts on its default, DPAD_UP/RIGHT add a step, DPAD_DOWN/LEFT take one away, A picks. B goes back.
 */
(function () {
  'use strict';
  const S = window.AutoSim;
  const $ = (id) => document.getElementById(id);

  const PROMPTS = [
    { key: 'alliance', label: 'Alliance', header: 'Select Alliance', type: 'option', options: ['BLUE', 'RED'] },
    { key: 'start_side', label: 'Start Side', header: 'Select Start Side', type: 'option', options: ['LEFT', 'RIGHT'] },
    { key: 'routine', label: 'Routine', header: 'Select Routine', type: 'option', options: S.ROUTINES.map((r) => r[0]) },
    { key: 'start_delay', label: 'Start Delay', header: 'Start Delay (s)', type: 'value', min: 0, max: 10, def: 0, step: 1 },
    { key: 'tag_wait', label: 'Tag Wait', header: 'Tag Wait Before Moving Sides (s)', type: 'value', min: 0, max: 15, def: 8, step: 1,
      showIf: (s) => s.start_side === 'LEFT' },
    { key: '_msg', header: 'placeholder', type: 'message' },
    { key: '_summary', header: 'Summary', type: 'summary' },
  ];
  const INTENDED = { THREE_TIP_RIGHT: 'RIGHT', FULL_TWO_TIP: 'RIGHT', START_RIGHT_TWO_TIP: 'RIGHT', START_LEFT_TWO_TIP: 'LEFT',
    GARDEN_ONLY: 'RIGHT', FLOWER_ONLY_RIGHT: 'RIGHT', JUST_PARK_LEFT: 'LEFT', JUST_PARK_RIGHT: 'RIGHT' };
  const SHORT = { ShootRight: 'Shoot R', ShootLeft: 'Shoot L', CollectGardenPollenStraight: 'Garden', CollectGardenPollenFromLeft: 'Garden',
    CollectFlowerPollenRight: 'Flower R', CollectFlowerPollenLeft: 'Flower L', ShootRightWhenTipped: 'Look, pick side',
    ShootRightWhenTipped3: 'Limelight wait', CheckHiveState: 'Check hive', ParkLeft: 'Park L', ParkRight: 'Park R' };
  const STORE = 'robotAutos30316.v2';

  const state = { alliance: 'BLUE', start_side: 'RIGHT', routine: 'THREE_TIP_RIGHT', start_delay: 0, tag_wait: 8,
    partner: true, partnerDelay: 0, extraShoot: true, tipAt: 3, tipEmpty: 6 };
  try { const saved = JSON.parse(localStorage.getItem(STORE) || 'null'); if (saved) Object.assign(state, saved); } catch (e) { /* private mode */ }
  if (!S.ROUTINES.some((r) => r[0] === state.routine)) state.routine = 'THREE_TIP_RIGHT';

  let sim = null, t = 0, playing = false, speed = 1, lastFrame = 0;
  const fmtVal = (v) => Number(v).toFixed(1);       // ValuePrompt<Double> prints round(v, 2): "8.0"

  // ---------- prompter ----------
  function renderPrompter() {
    const box = $('prompter');
    box.innerHTML = '';
    PROMPTS.forEach((p, idx) => {
      const visible = !p.showIf || p.showIf(state);
      const sec = document.createElement('section');
      sec.className = 'panel pstep' + (visible ? '' : ' skipped');
      const val = p.type === 'option' ? state[p.key] : p.type === 'value' ? fmtVal(state[p.key]) + ' s' : '';
      sec.innerHTML = `<div class="panelTitle"><span><span class="num">${idx + 1}</span>${p.header}</span>${visible && val ? `<span class="pv">${val}</span>` : ''}</div>`;
      if (!visible) {
        sec.insertAdjacentHTML('beforeend', '<div class="msgBox">Skipped. Only shows for a LEFT start.</div>');
      } else if (p.type === 'option') {
        const tiles = document.createElement('div');
        tiles.className = 'tiles' + (p.key === 'routine' ? ' one' : '');
        p.options.forEach((o, i) => {
          const b = document.createElement('button');
          b.className = 'tile' + (state[p.key] === o ? ' on' : '');
          b.setAttribute('aria-pressed', state[p.key] === o);
          if (p.key === 'alliance') {
            b.innerHTML = `<span class="tn"><span class="dot" style="background:${o === 'BLUE' ? 'var(--blue-team)' : 'var(--red-team)'}"></span>${o}</span><span class="ts">${o === 'BLUE' ? 'Hive at x 84.75' : 'Hive at x 59.25'}</span>`;
          } else if (p.key === 'start_side') {
            b.innerHTML = `<span class="tn">${o}</span><span class="ts">${o === 'LEFT' ? 'Audience side' : 'Back wall side'}</span>`;
          } else {
            const r = S.ROUTINES.find((x) => x[0] === o);
            const pills = r[1].map((ph) => `<span>${SHORT[ph] || ph}</span>`).join('');
            b.innerHTML = `<span class="tn mono">${o}</span>${state[p.key] === o ? `<span class="ts">${r[2]}</span>` : ''}<span class="phasePills">${pills}</span>`;
          }
          if (i === 0) b.insertAdjacentHTML('beforeend', '<span class="cursorHint">cursor</span>');
          b.addEventListener('click', () => { state[p.key] = o; changed(); });
          tiles.appendChild(b);
        });
        sec.appendChild(tiles);
      } else if (p.type === 'value') {
        const w = document.createElement('div');
        w.className = 'walker';
        w.innerHTML = `<button data-d="-1" aria-label="Less"><svg width="16" height="16" viewBox="0 0 20 20"><path d="M12 5 L7 10 L12 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <div class="wv"><b>&lt; ${fmtVal(state[p.key])} &gt;</b><small>${p.min} to ${p.max} s · starts at ${fmtVal(p.def)}</small></div>
          <button data-d="1" aria-label="More"><svg width="16" height="16" viewBox="0 0 20 20"><path d="M8 5 L13 10 L8 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
        w.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
          state[p.key] = Math.max(p.min, Math.min(p.max, state[p.key] + p.step * +b.dataset.d));
          changed();
        }));
        sec.appendChild(w);
      } else if (p.type === 'message') {
        sec.insertAdjacentHTML('beforeend', '<div class="msgBox">The hub shows <code>placeholder</code>. Press <kbd>A</kbd> to continue.</div>');
      } else {
        const rows = visiblePrompts().map((q) => `<div class="row"><span>${q.label}</span><b>${q.type === 'value' ? fmtVal(state[q.key]) : state[q.key]}</b></div>`).join('');
        sec.insertAdjacentHTML('beforeend', `<div class="rows sumRows">${rows}</div><div class="msgBox" style="margin-top:6px"><kbd>A</kbd> confirms, <kbd>B</kbd> goes back.</div>`);
      }
      box.appendChild(sec);
    });
  }
  const visiblePrompts = () => PROMPTS.filter((q) => (q.type === 'option' || q.type === 'value') && (!q.showIf || q.showIf(state)));

  function renderScenario() {
    const other = state.start_side === 'RIGHT' ? 'left' : 'right';
    const pr = sim.partner ? sim.partner.partnerRoutine : (state.start_side === 'RIGHT' ? 'START_LEFT_TWO_TIP' : 'FLOWER_ONLY_RIGHT');
    $('optPartner').checked = state.partner;
    $('partnerHint').innerHTML = `Starts on the ${other} side and runs <code>${pr}</code> (modelled with our code): wait for its cell to come up, shoot, flower, shoot, park.`;
    $('pdSet').classList.toggle('inactive', !state.partner);
    $('pdVal').textContent = state.partnerDelay;
    const extraUsed = state.routine === 'THREE_TIP_RIGHT';
    $('swExtra').classList.toggle('inactive', !extraUsed);
    $('optExtra').checked = state.extraShoot;
    $('extraHint').textContent = extraUsed
      ? 'What-if, not in the code yet. THREE_TIP_RIGHT in AutoRoutine.java goes from the garden straight to park.'
      : 'Only for THREE_TIP_RIGHT.';
    $('teVal').textContent = state.tipEmpty;
  }

  // ---------- simulation + views ----------
  function changed() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ }
    sim = S.simulateMatch({ routine: state.routine, side: state.start_side, startDelay: state.start_delay, tagWait: state.tag_wait,
      partner: state.partner, partnerDelay: state.partnerDelay, extraShoot: state.extraShoot, tipAt: state.tipAt, tipEmpty: state.tipEmpty });
    $('tipAtVal').textContent = state.tipAt;
    renderPrompter();
    window.Field2D.render(sim, state.alliance);
    window.View3D.render(sim, state.alliance);
    renderScenario();
    renderSteps();
    renderPhaseBar();
    renderChips();
    tick(true);
  }

  function phaseName(st) {
    if (st.afterCut) return '27 s cutoff, then ' + (S.PHASE_NAMES[st.phase] || st.phase).toLowerCase();
    if (st.phase === 'Start' && st.waitTip) return 'Limelight: wait at the start for the tip';
    if (st.phase === 'Start') return 'Start delay';
    return S.PHASE_NAMES[st.phase] || st.phase;
  }

  function stepDetail(st) {
    const bits = [];
    if (st.segs.length) bits.push(`${st.segs.length} path${st.segs.length > 1 ? 's' : ''}`);
    for (const e of st.events) {
      const d = (e.t1 - e.t0).toFixed(1);
      if (e.label === 'spin up') bits.push(`spin-up ${d} s`);
      else if (e.label === 'feed / shoot') bits.push(e.cut ? 'cut off while feeding' : 'launch 4 (' + S.JAVA.feed_seconds + ' s)');
      else if (e.label === 'intake') bits.push(`intake ${d} s`);
      else if (/^Limelight/.test(e.label)) bits.push(e.seenAt != null ? (e.t1 - e.t0 > 0.05 ? `Limelight waits ${d} s, tags at ${e.seenAt.toFixed(1)} s` : `Limelight sees tags right away`) : `Limelight: no tags (${d} s)`);
      else if (e.label === 'let the hive settle') bits.push('wait 1 s');
      else if (e.label === 'settle' || e.label === 'open gate') continue;
      else bits.push(`${e.label} ${d} s`);
    }
    if (st.cut && !st.events.some((e) => e.cut)) bits.push('cut off while driving');
    return bits.join(' · ');
  }

  function renderSteps() {
    const ol = $('stepList');
    ol.innerHTML = '';
    sim.steps.forEach((st, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="n" style="background:${st.color}">${i + 1}</span>
        <div><div class="t">${phaseName(st)}</div><div class="d">${stepDetail(st) || ''}</div></div>
        <span class="tm">${st.t0.toFixed(1)}–${(st.t1 || st.t0).toFixed(1)}</span>`;
      li.addEventListener('click', () => { t = st.t0 + 0.001; pause(); tick(true); });
      ol.appendChild(li);
    });
    const notes = $('notes');
    notes.innerHTML = '';
    const add = (color, html) => notes.insertAdjacentHTML('beforeend', `<div class="note"><span class="dot" style="background:${color}"></span><span>${html}</span></div>`);
    if (sim.cut) add('#c05555', `The 27 s cutoff hits during <b>${S.PHASE_NAMES[sim.cut.phase] || sim.cut.phase}</b>. The robot drops everything and parks (dashed line).`);
    else {
      const park = sim.steps[sim.steps.length - 1];
      if (sim.endTime <= 27) add('#3cb77a', `Parked at about <b>${sim.endTime.toFixed(1)} s</b>, ${(27 - sim.endTime).toFixed(1)} s before the 27 s cutoff.`);
      else add('#c0a050', `Starts parking at ${park.t0.toFixed(1)} s, just before the 27 s cutoff, and is parked at about <b>${sim.endTime.toFixed(1)} s</b>.`);
    }
    if (sim.endTime > 30.05) add('#c05555', `Still driving to park when the match ends: the park would finish at <b>${sim.endTime.toFixed(1)} s</b>.`);
    for (const n of sim.notes) add('#22b8a6', n);
    const tipWords = sim.world.tips.map((x) => `<b>${x.t.toFixed(1)} s</b> by ${x.who === 'partner' ? 'the partner' : 'us'} (${x.why})`);
    add('#4a8fc0', sim.world.tips.length ? `The hive tips ${sim.world.tips.length} time${sim.world.tips.length === 1 ? '' : 's'}: ${tipWords.join(', ')}.` : 'The hive never tips.');
    const mine = sim.world.shots.filter((x) => x.who === 'us');
    const bounced = mine.filter((x) => x.result === 'bounce').length;
    if (bounced) add('#c07a3a', `<b>${bounced}</b> of our ${mine.length} pollen hit a cell that is facing down (or a hive still swinging) and do not count.`);
    if (sim.partner) {
      const pb = sim.world.shots.filter((x) => x.who === 'partner' && x.result === 'bounce').length;
      const ps = sim.partner.steps.filter((x) => x.phase !== 'Start').map((x) => SHORT[x.phase] || x.phase).join(' → ');
      add('#8a6fd1', `Partner (${sim.partner.side.toLowerCase()}): ${sim.partner.needsTip ? 'waits for its cell to come up, then ' : ''}${ps}. Parked by ${sim.partner.endTime.toFixed(1)} s${pb ? `; ${pb} of its pollen bounce` : ''}.`);
    }
    if (sim.extraShoot) {
      const extra = sim.steps.filter((x) => x.phase === 'ShootRight').slice(-1)[0];
      add('#c0a050', `The shoot after the garden is a <b>what-if</b>, not in AutoRoutine.java.${extra && extra.cut ? ' It gets cut off at 27 s here.' : ''}`);
    }
    const intended = INTENDED[state.routine];
    if (intended && intended !== state.start_side) add('#c0a050', `${state.routine} is written for a <b>${intended}</b> start. From ${state.start_side} the code still runs it, the longer way shown.`);
    add('#8a95a0', 'Drive times are estimates (60 in/s, 360°/s, 0.15 s per path). Waits, feed, the Limelight checks and the cutoff are from the Java. The partner is modelled with our own code.');
  }

  function renderPhaseBar() {
    const bar = $('phaseBar');
    bar.innerHTML = '';
    sim.steps.forEach((st) => {
      const d = document.createElement('div');
      d.className = 'seg';
      d.style.left = (st.t0 / 30 * 100) + '%';
      d.style.width = (Math.max(0.25, st.t1 - st.t0) / 30 * 100) + '%';
      d.style.background = st.color;
      d.title = phaseName(st);
      bar.appendChild(d);
    });
    bar.insertAdjacentHTML('beforeend', '<div class="reserve" style="left:90%;width:10%"></div><div class="cutline" style="left:90%" title="27 s park cutoff"></div>');
    const pbar = $('partnerBar');
    pbar.innerHTML = '';
    pbar.style.display = sim.partner ? '' : 'none';
    if (sim.partner) sim.partner.steps.forEach((st, i) => {
      if (st.t1 - st.t0 < 0.01) return;
      const d = document.createElement('div');
      d.className = 'seg';
      d.style.left = (st.t0 / 30 * 100) + '%';
      d.style.width = (Math.max(0.25, st.t1 - st.t0) / 30 * 100) + '%';
      d.style.background = st.waitTip ? '#c9bdf0' : ['#8a6fd1', '#a48ee0', '#6f55bf'][i % 3];
      d.title = 'Partner: ' + phaseName(st);
      pbar.appendChild(d);
    });
    const ticks = $('ticks');
    if (!ticks.childNodes.length) {
      for (let s = 0; s <= 30; s += 5) ticks.insertAdjacentHTML('beforeend', `<span style="left:${s / 30 * 100}%">${s}</span>`);
      ticks.insertAdjacentHTML('beforeend', '<span class="cut" style="left:90%">27</span>');
    }
  }

  function renderChips() {
    const al = state.alliance === 'RED' ? 'red' : 'blue';
    $('stageTitle').innerHTML = state.routine.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace(/(\S+)$/, '<em>$1</em>');
    $('chips').innerHTML = `
      <span class="chip ${al}"><span class="dot" style="background:currentColor"></span>${state.alliance}</span>
      <span class="chip">${state.start_side} start</span>
      ${state.start_delay ? `<span class="chip">delay ${fmtVal(state.start_delay)} s</span>` : ''}
      <span class="chip ${sim.cut ? 'warn' : 'ok'}">${sim.cut ? 'Hits the 27 s cutoff' : 'Parked by ' + sim.endTime.toFixed(1) + ' s'}</span>
      ${sim.partner ? `<span class="chip partner"><span class="dot" style="background:currentColor"></span>Partner ${sim.partner.side.toLowerCase()}</span>` : ''}`;
  }

  function renderHud(st) {
    const name = st.phase === 'Done' ? 'Done, parked' : st.phase === 'Start' ? 'Start' : (S.PHASE_NAMES[st.phase] || st.phase);
    const step = sim.steps[st.stepIndex];
    const pollen = [0, 1, 2, 3].map((i) => `<i class="${i < st.balls ? 'on' : ''}"></i>`).join('');
    const p = S.toAlliance(st.pose, state.alliance);
    $('hud').innerHTML = `
      <div class="phaseNow"><div class="pn">${name}</div><div class="pa">${st.action}</div></div>
      <div class="row"><span>Pose</span><b>${p[0].toFixed(1)}, ${p[1].toFixed(1)}, ${p[2].toFixed(0)}°</b></div>
      <div class="row"><span>Pollen held</span><span class="pollen">${pollen}</span></div>
      <div class="row"><span>Flywheel</span><b><span class="led ${st.flywheel ? 'on' : ''}"></span>${st.flywheel ? 'spinning' : 'off'}</b></div>
      <div class="row"><span>Intake</span><b><span class="led ${st.intake ? 'on' : ''}"></span>${st.intake ? 'running' : 'off'}</b></div>
      <div class="row"><span>Flower arm</span><b>${st.flowerDown ? 'down' : 'up'}</b></div>
      <div class="row"><span>Limelight</span>${llPill(st.ll)}</div>
      <div class="row"><span>Our hive</span><b>${st.hiveUp === 'R' ? 'right' : 'left'} cell up</b></div>
      <div class="row"><span>In the up cell</span><span class="cellRow">${(() => { const nn = st.nectar[st.hiveUp] || 0, np = st.inCell[st.hiveUp] || 0; return Array.from({ length: Math.max(st.load, nn + np) }, (_, i) => `<i class="${i < nn ? 'nec' + (state.alliance === 'RED' ? ' red' : '') : i < nn + np ? 'on' : ''}"></i>`).join(''); })()}</span></div>
      <div class="row"><span>Tips so far</span><b>${st.tipCount}</b></div>
      ${st.partner ? allyCard(st.partner) : ''}`;
  }

  function llPill(ll) {
    if (!ll) return '<span class="llPill"><i></i>idle</span>';
    const cell = ll.side === 'R' ? 'right' : 'left';
    return ll.seen ? `<span class="llPill seen"><i></i>${cell} tags seen</span>` : `<span class="llPill look"><i></i>looking: ${cell} cell</span>`;
  }
  function allyCard(p) {
    const name = p.phase === 'Done' ? 'Parked' : p.phase === 'Start' ? (p.ll ? 'Waiting for its cell to come up' : 'Start') : (S.PHASE_NAMES[p.phase] || p.phase);
    const pollen = [0, 1, 2, 3].map((i) => `<i class="${i < p.balls ? 'on' : ''}"></i>`).join('');
    return `<div class="allyCard"><div class="ah">Alliance partner<span>${sim.partner.side.toLowerCase()} side</span></div>
      <div class="ap">${name}</div><div class="row"><span class="aa">${p.action}</span><span class="pollen">${pollen}</span></div></div>`;
  }

  let lastStep = -2;
  function tick(force) {
    const st = S.stateAt(sim, t);
    window.Field2D.update(st);
    window.View3D.update(st);
    renderHud(st);
    $('scrub').value = t;
    $('timeNow').textContent = t.toFixed(1);
    if (force || st.stepIndex !== lastStep) {
      lastStep = st.stepIndex;
      document.querySelectorAll('#stepList li').forEach((li, i) => li.classList.toggle('now', i === st.stepIndex));
    }
  }

  function loop(ts) {
    if (!playing) return;
    const dt = lastFrame ? (ts - lastFrame) / 1000 : 0;
    lastFrame = ts;
    t += dt * speed;
    if (t >= 30) { t = 30; pause(); }
    tick();
    requestAnimationFrame(loop);
  }
  function play() { if (t >= 29.99) t = 0; playing = true; lastFrame = 0; $('playBtn').classList.add('playing'); $('playBtn').setAttribute('aria-label', 'Pause'); requestAnimationFrame(loop); }
  function pause() { playing = false; $('playBtn').classList.remove('playing'); $('playBtn').setAttribute('aria-label', 'Play'); }

  // ---------- export ----------
  function pressPlan(p) {
    if (p.type === 'option') {
      const idx = p.options.indexOf(state[p.key]);
      const n = p.options.length, down = idx, up = (n - idx) % n;
      let how, short;
      if (idx === 0) { how = `The cursor starts on <code>${state[p.key]}</code>. Press <kbd>A</kbd>.`; short = 'A'; }
      else if (up < down) { how = `Press <kbd>DPAD UP</kbd> × ${up} (it wraps to the bottom) to reach <code>${state[p.key]}</code>, then <kbd>A</kbd>.`; short = `DPAD UP x${up}, A`; }
      else { how = `Press <kbd>DPAD DOWN</kbd> × ${down} to reach <code>${state[p.key]}</code>, then <kbd>A</kbd>.`; short = `DPAD DOWN x${down}, A`; }
      return { title: `${p.header} → <code>${state[p.key]}</code>`, how, text: `${p.header}: ${state[p.key]}  (${short})` };
    }
    const diff = Math.round((state[p.key] - p.def) / p.step);
    const how = diff === 0 ? `It already reads <code>&lt; ${fmtVal(p.def)} &gt;</code>. Press <kbd>A</kbd>.`
      : `It starts at <code>${fmtVal(p.def)}</code>. Press <kbd>DPAD ${diff > 0 ? 'UP' : 'DOWN'}</kbd> × ${Math.abs(diff)} until it reads <code>&lt; ${fmtVal(state[p.key])} &gt;</code>, then <kbd>A</kbd>.`;
    return { title: `${p.header} → <code>${fmtVal(state[p.key])}</code>`, how,
      text: `${p.header}: ${fmtVal(state[p.key])}  (${diff === 0 ? 'A' : `DPAD ${diff > 0 ? 'UP' : 'DOWN'} x${Math.abs(diff)}, A`})` };
  }

  function startWords() {
    const p = S.toAlliance(sim.startPose, state.alliance);
    return `pose (${p[0].toFixed(2)}, ${p[1].toFixed(1)}), intake facing the ${p[1] > 72 ? 'back' : 'audience'} wall`;
  }

  function buildExport() {
    const items = [{ title: 'Pick the OpMode', how: 'On the Driver Hub open the <b>Autonomous</b> list, choose <code>CompetitionAuto</code> and press <kbd>INIT</kbd>. The prompter shows on the telemetry screen. Gamepad 1 or 2 works.',
      text: 'Driver Hub: Autonomous > CompetitionAuto > INIT' }];
    for (const p of PROMPTS) {
      if (p.showIf && !p.showIf(state)) continue;
      if (p.type === 'option' || p.type === 'value') items.push(pressPlan(p));
      else if (p.type === 'message') items.push({ title: 'Screen says <code>placeholder</code>', how: 'Press <kbd>A</kbd> to continue.', text: 'placeholder: A' });
      else items.push({ title: 'Check the SUMMARY', how: 'It should match the screen on the right. Press <kbd>A</kbd> to confirm (<kbd>B</kbd> goes back one prompt). The screen then says <code>Ready.</code>', text: 'SUMMARY: check it, then A (screen says Ready.)' });
    }
    if (sim.extraShoot) items.push({ title: 'Heads up: the what-if shoot', how: 'The planner is showing an extra <b>shoot after the garden</b>. The robot will not do that: THREE_TIP_RIGHT in AutoRoutine.java goes from the garden straight to park. Turn the what-if off to see the real run.', text: 'Note: the extra shoot after the garden is a planner what-if, not in AutoRoutine.java.' });
    items.push({ title: 'Place the robot and wait', how: `${state.alliance} ${state.start_side} start: ${startWords()}. Press <kbd>START</kbd> when the match begins.`, text: `Robot: ${state.alliance} ${state.start_side} start, ${startWords()}. START when the match begins.` });
    $('exportList').innerHTML = items.map((i) => `<li><div><div class="eh">${i.title}</div><div class="ed">${i.how}</div></div></li>`).join('');
    const summary = ['=== SUMMARY ===', '', ...visiblePrompts().map((q) => `${q.label} : ${q.type === 'value' ? fmtVal(state[q.key]) : state[q.key]}`), '', 'Press CROSS/A to confirm', 'Press CIRCLE/B to go back'].join('\n');
    $('hubSummary').textContent = summary;
    $('dlgSub').textContent = `${state.alliance} · ${state.start_side} start · ${state.routine}${state.start_delay ? ` · ${fmtVal(state.start_delay)} s delay` : ''}`;
    return ['Auto Planner 30316 · Driver Hub steps', $('dlgSub').textContent, '', ...items.map((i, k) => `${k + 1}. ${i.text}`), '', summary].join('\n');
  }

  // ---------- wiring ----------
  function setView(mode) {
    $('view2d').setAttribute('aria-selected', mode === '2d');
    $('view3d').setAttribute('aria-selected', mode === '3d');
    $('field2d').classList.toggle('on', mode === '2d');
    $('field3d').classList.toggle('on', mode === '3d');
    window.View3D.setActive(mode === '3d');
    tick(true);
  }

  function boot() {
    window.Field2D.init($('field2d'));
    window.View3D.attach($('field3d'));
    $('view2d').addEventListener('click', () => setView('2d'));
    $('view3d').addEventListener('click', () => setView('3d'));
    $('playBtn').addEventListener('click', () => (playing ? pause() : play()));
    $('restartBtn').addEventListener('click', () => { t = 0; tick(); });
    $('scrub').addEventListener('input', (e) => { t = +e.target.value; pause(); tick(); });
    $('speedRow').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      speed = +b.dataset.speed;
      $('speedRow').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('optPartner').addEventListener('change', (e) => { state.partner = e.target.checked; changed(); });
    $('optExtra').addEventListener('change', (e) => { state.extraShoot = e.target.checked; changed(); });
    $('pdLess').addEventListener('click', () => { state.partnerDelay = Math.max(0, state.partnerDelay - 1); changed(); });
    $('pdMore').addEventListener('click', () => { state.partnerDelay = Math.min(15, state.partnerDelay + 1); changed(); });
    $('teLess').addEventListener('click', () => { state.tipEmpty = Math.max(1, state.tipEmpty - 1); changed(); });
    $('teMore').addEventListener('click', () => { state.tipEmpty = Math.min(8, state.tipEmpty + 1); changed(); });
    $('tipLess').addEventListener('click', () => { state.tipAt = Math.max(1, state.tipAt - 1); changed(); });
    $('tipMore').addEventListener('click', () => { state.tipAt = Math.min(8, state.tipAt + 1); changed(); });
    let exportText = '';
    const openExport = () => { exportText = buildExport(); $('exportDlg').showModal(); };
    $('exportBtn').addEventListener('click', openExport);
    $('exportBtn2').addEventListener('click', openExport);
    $('closeDlg').addEventListener('click', () => $('exportDlg').close());
    $('printBtn').addEventListener('click', () => window.print());
    $('copyBtn').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(exportText); $('copyBtn').textContent = 'Copied'; }
      catch (e) { $('copyBtn').textContent = 'Copy failed'; }
      setTimeout(() => { $('copyBtn').textContent = 'Copy'; }, 1500);
    });
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.target.closest?.('evergreen-navbar')) return;
      if (['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName) && e.code === 'Space') return;
      if ($('exportDlg').open) return;
      if (e.code === 'Space') { e.preventDefault(); playing ? pause() : play(); }
      if (e.key === 'ArrowRight') { t = Math.min(30, t + 0.5); tick(); }
      if (e.key === 'ArrowLeft') { t = Math.max(0, t - 0.5); tick(); }
    });
    changed();
  }

  boot();
})();
