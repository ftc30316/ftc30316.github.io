// All DOM UI: menu, HUD, pause, results, settings (controls), and the practice log.
import { ACTIONS, ROBOT, MATCH, FLOWER } from './config.js';
import { Store, Settings } from './store.js';
import { keyLabel, padLabel } from './controls.js';
import { renderEvergreenFooter } from '../../assets/evergreen-footer.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const fmtDur = sec => { sec = Math.round(sec || 0); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(sec % 60).padStart(2, '0')}s` : `${sec}s`; };
const PHASE_LABEL = { ready: 'Ready', countdown: 'Get ready', auto: 'Autonomous', transition: 'Transition', teleop: 'Teleop', settle: 'Scoring', ended: 'Final', free: 'Free practice' };

const LOGO = `<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0e7f74"/></linearGradient></defs><path d="M20 3l14 8v18l-14 8-14-8V11z" fill="url(#lg)"/><path d="M20 10l8 4.6v9.2L20 28.4l-8-4.6v-9.2z" fill="#fff" opacity=".92"/><circle cx="20" cy="19.2" r="3.4" fill="#f5a800"/></svg>`;

export function createUI(api) {
  const app = $('#app');
  app.innerHTML = `
  <header class="brand glass" id="brand">
    <div class="mark">${LOGO}</div>
    <div class="brand-text"><b>Evergreen Dynamics</b><span>BIOBUZZ Driver Sim</span></div>
    <div class="brand-actions">
      <button class="btn ghost sm" data-act="pause" id="btn-pause" hidden>Pause</button>
      <a class="btn ghost sm" href="../tools.html">Tools</a>
    </div>
  </header>

  <section id="hud" hidden>
    <div class="board glass3d">
      <div class="score"><span class="num" id="h-score">0</span><span class="cap">points</span></div>
      <div class="clock"><span class="num mono" id="h-time">2:30</span><span class="cap" id="h-phase">Ready</span></div>
      <div class="tipbox"><span class="num" id="h-tips">0</span><span class="cap">hive tips</span></div>
    </div>
    <div class="phasebar"><i id="h-bar"></i></div>
    <aside class="breakdown glass" id="h-break"></aside>
    <aside class="status glass">
      <div class="held" id="h-held"></div>
      <div class="gauge"><div class="gauge-head"><span>Shooter</span><b class="mono" id="h-power">0</b></div><div class="meter"><i id="h-power-bar"></i></div></div>
      <div class="gauge"><div class="gauge-head"><span>Hood angle</span><b class="mono" id="h-hood">0°</b></div><div class="meter"><i id="h-hood-bar"></i></div></div>
      <div class="chips"><span class="chip" id="h-arm">Picker stowed</span><span class="chip" id="h-drive">Robot-centric</span><span class="chip" id="h-aim">Aim —</span></div>
    </aside>
    <aside class="hints glass" id="h-hints"></aside>
  </section>
  <div id="toasts"></div>
  <div id="bigcount"></div>

  <div class="screen" id="scr-menu" hidden></div>
  <div class="screen" id="scr-pause" hidden></div>
  <div class="screen" id="scr-results" hidden></div>
  <div class="screen" id="scr-settings" hidden></div>
  <div class="screen" id="scr-log" hidden></div>
  <div id="rebind" hidden><div class="glass3d"><h3 id="rb-title">Press a key</h3><p>Press the key or controller button to bind. Esc cancels.</p></div></div>
  `;

  const screens = { menu: $('#scr-menu'), pause: $('#scr-pause'), results: $('#scr-results'), settings: $('#scr-settings'), log: $('#scr-log') };
  let current = null, returnTo = 'menu';
  const show = (name) => {
    for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
    current = name; $('#hud').hidden = !(name === null || name === 'pause');
    $('#brand').classList.toggle('compact', name === null);
    $('#btn-pause').hidden = name !== null;
    if (name === 'menu') renderMenu();
    if (name === 'pause') renderPause();
    if (name === 'settings') renderSettings();
    if (name === 'log') renderLog();
  };

  // ------------------------------------------------------------------ menu
  const menuState = { member: Store.last() || '', newName: '' };
  function renderMenu() {
    const s = api.settings, members = Store.members();
    if (menuState.member && !Store.get(menuState.member)) menuState.member = '';
    screens.menu.innerHTML = `
    <div class="menu-panel">
      <div class="hero">
        <h1>Drive like it's match day.</h1>
        <p>Our BIOBUZZ robot on the real field. Run full matches or drill cycles, and every run is logged to your name.</p>
        <div class="hero-stats" id="menu-stats"></div>
      </div>
      <div class="card">
        <h2>Start a session</h2>
        <label class="field"><span>Driver</span>
          <select id="m-member">
            <option value="">Guest (not logged)</option>
            ${members.map(m => `<option value="${m.id}" ${m.id === menuState.member ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
            <option value="__new">+ Add a team member…</option>
          </select>
        </label>
        <div class="field" id="m-new-wrap" hidden><span>Name</span><div class="row"><input id="m-new" maxlength="40" placeholder="First name or nickname" autocomplete="off"><button class="btn sm" id="m-new-add">Add</button></div></div>
        <div class="field"><span>Mode</span>
          <div class="seg" id="m-mode">
            <button data-v="match" class="${s.mode === 'match' ? 'on' : ''}"><b>Full match</b><i>30s auto, 8s, 2:00 teleop</i></button>
            <button data-v="teleop" class="${s.mode === 'teleop' ? 'on' : ''}"><b>Teleop run</b><i>2:00 driver period</i></button>
            <button data-v="free" class="${s.mode === 'free' ? 'on' : ''}"><b>Free practice</b><i>No clock, drill cycles</i></button>
          </div>
        </div>
        <div class="field"><span>Alliance colour</span>
          <div class="seg two" id="m-ally">
            <button data-v="red" class="${s.alliance === 'red' ? 'on' : ''}"><i class="dot red"></i><b>Red</b></button>
            <button data-v="blue" class="${s.alliance === 'blue' ? 'on' : ''}"><i class="dot blue"></i><b>Blue</b></button>
          </div>
        </div>
        <label class="check"><input type="checkbox" id="m-refill" ${s.refill ? 'checked' : ''}><span>Refill loose POLLEN at the loading zone <em>(practice assist)</em></span></label>
        <button class="btn primary lg" id="m-start">Start driving <kbd>Enter</kbd></button>
        <div class="row gap">
          <button class="btn ghost" id="m-settings">Controls &amp; settings</button>
          <button class="btn ghost" id="m-log">Practice log</button>
        </div>
      </div>
      <footer class="evergreen-footer"></footer>
    </div>`;
    renderEvergreenFooter(screens.menu.querySelector('footer'), { backToTop: false });
    const stats = $('#menu-stats');
    const refreshStats = () => {
      const st = menuState.member ? Store.stats(menuState.member) : null;
      stats.innerHTML = st ? `
        <div><b>${fmtDur(st.seconds)}</b><span>time practiced</span></div>
        <div><b>${st.avgScore ? st.avgScore.toFixed(1) : '–'}</b><span>avg match score</span></div>
        <div><b>${st.shots ? Math.round(st.accuracy * 100) + '%' : '–'}</b><span>shot accuracy</span></div>` :
        `<div class="muted wide">Pick or add your name to start building a practice record.</div>`;
    };
    refreshStats();
    $('#m-member').onchange = e => {
      const v = e.target.value;
      $('#m-new-wrap').hidden = v !== '__new';
      if (v === '__new') { $('#m-new').focus(); return; }
      menuState.member = v; if (v) Store.setLast(v); refreshStats();
    };
    $('#m-new-add').onclick = addNew;
    $('#m-new').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } };
    function addNew() { const id = Store.addMember($('#m-new').value); if (id) { menuState.member = id; renderMenu(); } }
    $$('#m-mode button').forEach(b => b.onclick = () => { s.mode = b.dataset.v; api.saveSettings(); $$('#m-mode button').forEach(x => x.classList.toggle('on', x === b)); });
    $$('#m-ally button').forEach(b => b.onclick = () => { s.alliance = b.dataset.v; api.saveSettings(); api.previewAlliance(); $$('#m-ally button').forEach(x => x.classList.toggle('on', x === b)); });
    $('#m-refill').onchange = e => { s.refill = e.target.checked; api.saveSettings(); };
    $('#m-start').onclick = () => api.start({ member: menuState.member });
    $('#m-settings').onclick = () => { returnTo = 'menu'; show('settings'); };
    $('#m-log').onclick = () => { returnTo = 'menu'; show('log'); };
  }

  // ------------------------------------------------------------------ pause
  function renderPause() {
    const free = api.settings.mode === 'free';
    screens.pause.innerHTML = `
    <div class="card narrow glass3d center">
      <h2>Paused</h2>
      <div class="stack">
        <button class="btn primary lg" id="p-resume">Resume <kbd>Esc</kbd></button>
        ${free ? `<button class="btn" id="p-end">End and log session</button>` : `<button class="btn" id="p-restart">Restart run <kbd>R</kbd></button>`}
        <button class="btn ghost" id="p-settings">Controls &amp; settings</button>
        <button class="btn ghost" id="p-menu">Quit to menu</button>
      </div>
    </div>`;
    $('#p-resume').onclick = () => api.resume();
    $('#p-end')?.addEventListener('click', () => api.endFree());
    $('#p-restart')?.addEventListener('click', () => api.restart());
    $('#p-settings').onclick = () => { returnTo = 'pause'; show('settings'); };
    $('#p-menu').onclick = () => api.quit();
  }

  // ------------------------------------------------------------------ results
  function showResults(res, member, logged) {
    const b = res.breakdown;
    const acc = res.shots ? Math.round(res.made / res.shots * 100) : null;
    screens.results.innerHTML = `
    <div class="card results glass3d">
      <div class="res-head">
        <div><h2>${res.kind === 'free' ? 'Session complete' : 'Match complete'}</h2><p class="muted">${member ? esc(member.name) : 'Guest'} · ${fmtDur(res.seconds)} on the field</p></div>
        <div class="bigscore"><b>${res.score}</b><span>points</span></div>
      </div>
      <div class="res-grid">
        <table class="rows">${b.rows.filter(r => res.kind === 'match' && res.mode === 'match' || r.phase !== 'auto').map(r => `<tr class="${r.pts ? '' : 'zero'}"><td>${esc(r.label)}</td><td class="mono">${r.pts}</td></tr>`).join('')}
          <tr class="total"><td>Total</td><td class="mono">${res.score}</td></tr></table>
        <div class="kpis">
          <div><b>${res.tips}</b><span>hive tips</span></div>
          <div><b>${acc === null ? '–' : acc + '%'}</b><span>shot accuracy (${res.made}/${res.shots})</span></div>
          <div><b>${res.cycle ? res.cycle.toFixed(1) + 's' : '–'}</b><span>avg time between scores</span></div>
          <div><b>${res.intaked}</b><span>pieces collected</span></div>
        </div>
      </div>
      <p class="saved ${logged ? 'ok' : ''}">${logged ? `Saved to ${esc(member.name)}'s practice log.` : 'Guest runs are not saved. Pick a driver on the menu to keep a record.'}</p>
      <div class="row gap end">
        <button class="btn ghost" id="r-log">Practice log</button>
        <button class="btn ghost" id="r-menu">Menu</button>
        <button class="btn primary" id="r-again">Run again <kbd>R</kbd></button>
      </div>
    </div>`;
    show('results');
    $('#r-again').onclick = () => api.restart();
    $('#r-menu').onclick = () => api.quit();
    $('#r-log').onclick = () => { returnTo = 'results'; show('log'); };
  }

  // ------------------------------------------------------------------ settings
  let setTab = 'controls';
  function renderSettings() {
    const s = api.settings, c = api.controls;
    const groups = {};
    ACTIONS.forEach(a => (groups[a.group] ||= []).push(a));
    const tabBtn = (id, label) => `<button data-t="${id}" class="${setTab === id ? 'on' : ''}">${label}</button>`;
    let body = '';
    if (setTab === 'controls') {
      body = `<p class="muted">Click a key to remove it, or <b>+ Key</b> / <b>+ Pad</b> to add another. Every action can have several keys and controller buttons.</p>
      <div class="pad-status ${c.padName ? 'ok' : ''}">${c.padName ? 'Controller connected: ' + esc(c.padName) : 'No controller detected. Connect one and press any button.'}</div>
      ${Object.entries(groups).map(([g, list]) => `<h4>${g}</h4><div class="binds">${list.map(a => `
        <div class="bind"><span class="bl">${a.label}</span>
          <span class="bk">${(c.binds[a.id] || []).map(k => `<button class="key" data-rm-key="${a.id}|${k}" title="Remove">${esc(keyLabel(k))}</button>`).join('')}
          ${(c.pad[a.id] || []).map(b => `<button class="key pad" data-rm-btn="${a.id}|${b}" title="Remove">${esc(padLabel(b))}</button>`).join('')}
          <button class="key add" data-add-key="${a.id}">+ Key</button><button class="key add" data-add-btn="${a.id}">+ Pad</button></span></div>`).join('')}</div>`).join('')}
      <p class="muted">Controller sticks: left stick drives and strafes, right stick X turns.</p>
      <button class="btn ghost sm" id="s-reset">Reset all controls to default</button>`;
    } else if (setTab === 'drive') {
      body = `
      ${rowSel('Drive mode', 'driveMode', [['robot', 'Robot-centric (like most FTC drivers)'], ['field', 'Field-centric (up is always the rear wall)']])}
      ${rowRange('Move sensitivity', 'moveSens', 0.4, 1, 0.05, v => Math.round(v * 100) + '%')}
      ${rowRange('Turn sensitivity', 'turnSens', 0.3, 1.5, 0.05, v => Math.round(v * 100) + '%')}
      ${rowRange('Stick deadzone', 'deadzone', 0, 0.3, 0.01, v => Math.round(v * 100) + '%')}
      ${rowCheck('Invert turning', 'invertTurn')}
      <p class="muted">Top speed ${ROBOT.maxSpeed} in/s (${(ROBOT.maxSpeed / 12).toFixed(1)} ft/s). Precision mode scales that to ${Math.round(ROBOT.slowFactor * 100)}%.</p>`;
    } else if (setTab === 'display') {
      body = `
      ${rowSel('Default camera', 'camera', [['driver', 'Full field'], ['top', 'Top down'], ['chase', 'Follow robot'], ['free', 'Free orbit']])}
      ${rowSel('Graphics quality', 'quality', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low (faster)']], 'Applies after a page reload.')}
      ${rowCheck('Show shot preview arc', 'aim')}
      ${rowCheck('Sound effects', 'sound')}`;
    } else {
      body = `
      ${rowCheck('Refill loose POLLEN at the loading zone', 'refill')}
      <p class="muted">Real matches only start with the preloaded POLLEN, the garden POLLEN and whatever the human player feeds in. Refill keeps you drilling when you run out.</p>`;
    }
    screens.settings.innerHTML = `
    <div class="card settings glass3d">
      <div class="set-head"><h2>Controls &amp; settings</h2><button class="btn ghost sm" id="s-back">Back</button></div>
      <div class="tabs">${tabBtn('controls', 'Controls')}${tabBtn('drive', 'Driving')}${tabBtn('display', 'Display')}${tabBtn('practice', 'Practice')}</div>
      <div class="set-body">${body}</div>
    </div>`;
    $('#s-back').onclick = () => { api.saveSettings(); show(returnTo); };
    $$('.tabs button', screens.settings).forEach(b => b.onclick = () => { setTab = b.dataset.t; renderSettings(); });
    $$('[data-rm-key]', screens.settings).forEach(b => b.onclick = () => { const [a, k] = b.dataset.rmKey.split('|'); c.removeKey(a, k); renderSettings(); });
    $$('[data-rm-btn]', screens.settings).forEach(b => b.onclick = () => { const [a, k] = b.dataset.rmBtn.split('|'); c.removeBtn(a, +k); renderSettings(); });
    $$('[data-add-key]', screens.settings).forEach(b => b.onclick = () => startRebind(b.dataset.addKey, 'key'));
    $$('[data-add-btn]', screens.settings).forEach(b => b.onclick = () => startRebind(b.dataset.addBtn, 'btn'));
    $('#s-reset')?.addEventListener('click', () => { c.reset(); renderSettings(); });
    $$('[data-set]', screens.settings).forEach(inp => {
      const k = inp.dataset.set;
      const upd = () => {
        const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? parseFloat(inp.value) : inp.value;
        s[k] = v; api.saveSettings(); api.settingChanged(k);
        const out = inp.parentElement.querySelector('output'); if (out) out.textContent = inp.dataset.fmt ? window.__fmt[inp.dataset.fmt](v) : v;
      };
      inp.oninput = upd; inp.onchange = upd;
    });
    function rowSel(label, key, opts, note) { return `<label class="srow"><span>${label}${note ? `<em>${note}</em>` : ''}</span><select data-set="${key}">${opts.map(([v, t]) => `<option value="${v}" ${s[key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; }
    function rowRange(label, key, min, max, step, fmt) { (window.__fmt ||= {})[key] = fmt; return `<label class="srow"><span>${label}</span><span class="rng"><input type="range" data-set="${key}" data-fmt="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"><output>${fmt(s[key])}</output></span></label>`; }
    function rowCheck(label, key) { return `<label class="srow"><span>${label}</span><input type="checkbox" data-set="${key}" ${s[key] ? 'checked' : ''}></label>`; }
  }
  function startRebind(action, kind) {
    const a = ACTIONS.find(x => x.id === action);
    $('#rb-title').textContent = `${a.label}: press a ${kind === 'key' ? 'key' : 'controller button'}`;
    $('#rebind').hidden = false;
    api.controls.capture(res => {
      $('#rebind').hidden = true;
      if (res) { if (res.key && kind === 'key') api.controls.addKey(action, res.key); else if (res.btn !== undefined && kind === 'btn') api.controls.addBtn(action, res.btn); else if (res.key && kind === 'btn') { /* ignore key while waiting for pad */ } }
      renderSettings();
    });
  }

  // ------------------------------------------------------------------ practice log
  let logMember = null;
  function renderLog() {
    const members = Store.members();
    if (!logMember || !Store.get(logMember)) logMember = menuState.member || Store.last() || members[0]?.id || null;
    const st = logMember ? Store.stats(logMember) : null;
    const m = logMember ? Store.get(logMember) : null;
    const chart = st && st.recent.length ? sparkBars(st.recent, st.avgScore) : '';
    screens.log.innerHTML = `
    <div class="card logcard glass3d">
      <div class="set-head"><h2>Practice log</h2><div class="row gap"><button class="btn ghost sm" id="l-csv">Export CSV</button><button class="btn ghost sm" id="l-json">Export backup</button><label class="btn ghost sm file">Import<input type="file" id="l-imp" accept="application/json" hidden></label><button class="btn ghost sm" id="l-back">Back</button></div></div>
      <div class="loglayout">
        <aside class="members">
          <h4>Team members</h4>
          ${members.length ? members.map(x => { const s2 = Store.stats(x.id); return `<button class="member ${x.id === logMember ? 'on' : ''}" data-m="${x.id}"><b>${esc(x.name)}</b><span>${fmtDur(s2.seconds)} · ${s2.sessions} run${s2.sessions === 1 ? '' : 's'}</span></button>`; }).join('') : '<p class="muted">No members yet. Add one from the menu.</p>'}
          <div class="row"><input id="l-new" placeholder="Add member" maxlength="40"><button class="btn sm" id="l-add">Add</button></div>
          <p class="muted tiny">Logs are stored in this browser. Use Export backup and Import to move or combine them between devices.</p>
        </aside>
        <div class="logmain">
          ${st ? `
          <div class="log-title"><h3>${esc(m.name)}</h3><button class="btn ghost sm danger" id="l-del">Delete member</button></div>
          <div class="statgrid">
            <div><b>${fmtDur(st.seconds)}</b><span>time practiced</span></div>
            <div><b>${st.sessions}</b><span>sessions</span></div>
            <div><b>${st.matches ? st.avgScore.toFixed(1) : '–'}</b><span>avg match score</span></div>
            <div><b>${st.best || '–'}</b><span>best match</span></div>
            <div><b>${st.matches ? st.avgTips.toFixed(1) : '–'}</b><span>avg hive tips</span></div>
            <div><b>${st.shots ? Math.round(st.accuracy * 100) + '%' : '–'}</b><span>shot accuracy</span></div>
            <div><b>${st.avgCycle ? st.avgCycle.toFixed(1) + 's' : '–'}</b><span>avg time between scores</span></div>
            <div><b>${st.matches ? st.avgFlower.toFixed(1) : '–'}</b><span>avg flower pieces</span></div>
          </div>
          ${chart ? `<div class="chartbox"><h4>Last ${st.recent.length} match scores</h4>${chart}</div>` : ''}
          <details class="manual"><summary>Add practice time manually</summary>
            <div class="manual-grid">
              <label>Minutes<input type="number" id="l-min" min="1" max="600" value="30"></label>
              <label>Note<input id="l-note" maxlength="120" placeholder="e.g. practiced on the real robot"></label>
              <button class="btn sm" id="l-addman">Add entry</button>
            </div>
          </details>
          <table class="sessions"><thead><tr><th>Date</th><th>Type</th><th>Time</th><th>Score</th><th>Tips</th><th>Shots</th><th></th></tr></thead><tbody>
          ${st.list.slice(0, 60).map(s => `<tr><td>${new Date(s.ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
            <td>${s.kind === 'match' ? (s.mode === 'teleop' ? 'Teleop run' : 'Full match') : s.kind === 'free' ? 'Free practice' : 'Manual' + (s.note ? ': ' + esc(s.note) : '')}</td>
            <td class="mono">${fmtDur(s.seconds)}</td><td class="mono">${s.kind === 'match' ? s.score : '–'}</td><td class="mono">${s.kind === 'match' ? s.tips : '–'}</td>
            <td class="mono">${s.shots ? s.made + '/' + s.shots : '–'}</td><td><button class="x" data-del="${s.id}" title="Delete entry">✕</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No sessions yet.</td></tr>'}
          </tbody></table>` : '<p class="muted">Add a team member to start logging practice.</p>'}
        </div>
      </div>
    </div>`;
    $('#l-back').onclick = () => show(returnTo);
    $$('[data-m]', screens.log).forEach(b => b.onclick = () => { logMember = b.dataset.m; renderLog(); });
    $('#l-add').onclick = () => { const id = Store.addMember($('#l-new').value); if (id) { logMember = id; menuState.member = id; renderLog(); } };
    $('#l-new').onkeydown = e => { if (e.key === 'Enter') $('#l-add').click(); };
    $('#l-del')?.addEventListener('click', () => { if (confirm(`Delete ${m.name} and all of their practice entries?`)) { Store.removeMember(logMember); logMember = null; menuState.member = ''; renderLog(); } });
    $$('[data-del]', screens.log).forEach(b => b.onclick = () => { Store.removeSession(logMember, b.dataset.del); renderLog(); });
    $('#l-addman')?.addEventListener('click', () => {
      const min = Math.max(1, Math.min(600, parseInt($('#l-min').value) || 0));
      Store.addSession(logMember, { kind: 'manual', seconds: min * 60, note: $('#l-note').value.trim().slice(0, 120) }); renderLog();
    });
    const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('#l-csv').onclick = () => dl('biobuzz-practice-log.csv', Store.exportCSV(), 'text/csv');
    $('#l-json').onclick = () => dl('biobuzz-practice-backup.json', Store.exportJSON(), 'application/json');
    $('#l-imp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const n = Store.importJSON(await f.text()); toast(`Imported ${n} entr${n === 1 ? 'y' : 'ies'}`, 'good'); renderLog(); } catch (err) { toast('That file is not a practice log backup', 'warn'); }
    };
  }
  function sparkBars(vals, avg) {
    const W = 560, Hh = 120, max = Math.max(10, ...vals) * 1.12, bw = Math.min(30, (W - 20) / vals.length - 6);
    const y = v => Hh - 14 - (v / max) * (Hh - 28);
    return `<svg viewBox="0 0 ${W} ${Hh}" class="spark" role="img" aria-label="Recent match scores">
      <line x1="0" x2="${W}" y1="${y(avg)}" y2="${y(avg)}" stroke="#f5a800" stroke-dasharray="4 4" stroke-width="1.5"/>
      ${vals.map((v, i) => { const x = 12 + i * ((W - 24) / vals.length) + 3; return `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Hh - 14 - y(v)}" rx="4" fill="url(#bar)"/><text x="${x + bw / 2}" y="${y(v) - 4}" text-anchor="middle" font-size="9" fill="#5b6478" font-family="Geist Mono, monospace">${v}</text>`; }).join('')}
      <defs><linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0e7f74"/></linearGradient></defs></svg>
      <p class="muted tiny">Dashed line: average (${avg.toFixed(1)})</p>`;
  }

  // ------------------------------------------------------------------ HUD
  const H = { score: $('#h-score'), time: $('#h-time'), phase: $('#h-phase'), tips: $('#h-tips'), bar: $('#h-bar'), held: $('#h-held'), pw: $('#h-power'), pwb: $('#h-power-bar'), hd: $('#h-hood'), hdb: $('#h-hood-bar'), arm: $('#h-arm'), drive: $('#h-drive'), aim: $('#h-aim'), brk: $('#h-break'), hints: $('#h-hints') };
  let lastHints = '', lastBreak = '', lastHeldKey = '';
  function updateHUD(sim, aim) {
    const sc = sim.computeScore();
    H.score.textContent = sc.total; H.tips.textContent = sc.tips;
    const ph = sim.phase;
    H.phase.textContent = PHASE_LABEL[ph] || ph;
    if (sim.mode === 'free') { H.time.textContent = fmtTime(sim.playTime).replace(/^/, ''); H.bar.style.width = '0%'; }
    else {
      const left = sim.timeLeft; H.time.textContent = (ph === 'countdown') ? '–:––' : fmtTime(left);
      const total = ph === 'auto' ? MATCH.auto : ph === 'transition' ? MATCH.transition : ph === 'teleop' ? MATCH.teleop : 1;
      H.bar.style.width = (['auto', 'transition', 'teleop'].includes(ph) ? Math.min(100, sim.t / total * 100) : 0) + '%';
      H.bar.className = ph;
    }
    document.body.dataset.phase = ph;
    const r = sim.robot;
    const hk = r.held.map(p => p.kind[0]).join('');
    if (hk !== lastHeldKey) {
      lastHeldKey = hk;
      H.held.innerHTML = Array.from({ length: ROBOT.carry }, (_, i) => { const p = r.held[i]; return `<i class="slot ${p ? p.kind : ''}"></i>`; }).join('') + `<span class="held-n mono">${r.held.length}/${ROBOT.carry}</span>`;
    }
    const sh = ROBOT.shooter;
    H.pw.textContent = (r.power / 12).toFixed(1) + ' ft/s';
    H.pwb.style.width = ((r.power - sh.minPower) / (sh.maxPower - sh.minPower) * 100) + '%';
    H.hd.textContent = Math.round(r.hood) + '°';
    H.hdb.style.width = ((r.hood - sh.minHood) / (sh.maxHood - sh.minHood) * 100) + '%';
    H.arm.textContent = r.arm > 0.9 ? 'Picker down' : r.arm > 0.05 ? 'Picker moving' : 'Picker stowed';
    H.arm.classList.toggle('on', r.arm > 0.5);
    H.drive.textContent = api.settings.driveMode === 'field' ? 'Field-centric' : 'Robot-centric';
    H.aim.textContent = aim ? ({ cell: 'Aim: HIVE CELL', flower: 'Aim: FLOWER', blocked: 'Aim: blocked', miss: 'Aim: miss' }[aim.result]) : 'Preview off';
    H.aim.dataset.res = aim ? aim.result : '';
    const brk = sc.rows.filter(x => x.pts || ['HIVE', 'CELL', 'FLOW', 'GARD'].some(k => x.label.startsWith(k))).map(x => `<div class="${x.pts ? '' : 'zero'}"><span>${esc(x.label)}</span><b class="mono">${x.pts}</b></div>`).join('');
    if (brk !== lastBreak) { lastBreak = brk; H.brk.innerHTML = `<h4>Score</h4>${brk}`; }
    const hints = hintHTML(api.controls);
    if (hints !== lastHints) { lastHints = hints; H.hints.innerHTML = hints; }
  }
  function hintHTML(c) {
    const k = a => (c.binds[a] || []).slice(0, 2).map(keyLabel).join(' / ') || '—';
    const row = (lab, a) => `<div><kbd>${esc(k(a))}</kbd><span>${lab}</span></div>`;
    const wasd = ['forward', 'left', 'back', 'right'].map(a => (c.binds[a] || [])[0] ? keyLabel(c.binds[a][0]) : '–').join('');
    return `<div><kbd>${esc(wasd)}</kbd><span>Drive</span></div>${row('Turn', 'turnLeft').replace(/<kbd>.*?<\/kbd>/, `<kbd>${esc(keyLabel((c.binds.turnLeft || [])[0]))}/${esc(keyLabel((c.binds.turnRight || [])[0]))}</kbd>`)}
      ${row('Shoot', 'shoot')}${row('Picker', 'arm')}${row('Power', 'powerUp').replace(/<kbd>.*?<\/kbd>/, `<kbd>${esc(keyLabel((c.binds.powerUp || [])[0]))}/${esc(keyLabel((c.binds.powerDown || [])[0]))}</kbd>`)}
      ${row('Camera', 'camera')}${row('Pause', 'pause')}`;
  }

  // ------------------------------------------------------------------ toasts / countdown
  const toastBox = $('#toasts');
  function toast(msg, tone = 'info', pts) {
    const d = document.createElement('div'); d.className = 'toast ' + tone;
    d.innerHTML = `${pts ? `<b class="pts">+${pts}</b>` : ''}<span>${esc(msg)}</span>`;
    toastBox.appendChild(d);
    while (toastBox.children.length > 4) toastBox.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 2200); setTimeout(() => d.remove(), 2700);
  }
  const big = $('#bigcount');
  function bigText(t, cls = '') { big.className = cls; big.textContent = t; big.style.animation = 'none'; void big.offsetWidth; big.style.animation = ''; }

  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.target?.closest?.('evergreen-navbar, .evergreen-footer, input, select, textarea')) return;
    if (current === 'menu' && e.code === 'Enter') { e.preventDefault(); $('#m-start')?.click(); }
    if ((current === 'results') && e.code === 'KeyR') { e.preventDefault(); api.restart(); }
  });

  return { show, updateHUD, toast, bigText, showResults, get current() { return current; }, refreshSettings: () => current === 'settings' && renderSettings(), setReturn: v => { returnTo = v; }, menuMember: () => menuState.member };
}
