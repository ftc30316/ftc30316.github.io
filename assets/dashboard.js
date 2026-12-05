(() => {
  const root = document.getElementById('dashboard');
  const error = document.getElementById('error');
  const text = (id, value) => { document.getElementById(id).textContent = value; };
  const money = value => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0
  }).format(Number(value || 0));

  function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    const result = new Date(year, month - 1, day);
    return result.getFullYear() === year && result.getMonth() === month - 1 && result.getDate() === day ? result : null;
  }
  function daysUntil(value) {
    const event = date(value);
    if (!event) return null;
    const now = new Date();
    return Math.round((Date.UTC(event.getFullYear(), event.getMonth(), event.getDate()) -
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  }
  const formatDate = value => {
    const parsed = date(value);
    return parsed ? new Intl.DateTimeFormat('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
    }).format(parsed) : 'Date to be confirmed';
  };
  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function role(label, names) {
    const node = element('div', 'role');
    node.append(element('div', 'role-label', label), element('div', names ? 'names' : 'names empty', names || 'Not assigned'));
    return node;
  }
  function render(data) {
    if (!data.team || !data.practice || !Array.isArray(data.competitions)) throw new Error('Incomplete snapshot');
    text('teamName', data.team.name);
    text('teamMeta', `FTC #${data.team.number} · ${data.team.season} · ${data.team.game}`);
    const updated = date(data.updatedAt);
    text('lastUpdated', updated ? `Last updated ${formatDate(data.updatedAt)}` : 'Snapshot update date not recorded');
    const practices = Number(data.practice.practiceCount || 0);
    const hours = Number(data.practice.totalHours || 0);
    text('practiceCount', practices);
    text('practiceHours', hours);
    text('practiceAvg', `${practices ? (hours / practices).toFixed(1) : '0.0'} hours per practice`);
    const future = data.competitions.map(item => ({...item, days: daysUntil(item.date)}))
      .filter(item => item.days !== null && item.days >= 0).sort((a, b) => a.days - b.days);
    const next = future[0];
    text('nextName', next ? next.name : 'Next competition date to be confirmed');
    text('nextDate', next ? formatDate(next.date) : 'Check Seasons for competition information.');
    text('nextVenue', next?.venue || '');
    text('nextDays', next ? (next.days === 0 ? 'Today' : next.days) : '—');
    text('nextLabel', next ? (next.days === 0 ? 'Competition day' : next.days === 1 ? 'day remaining' : 'days remaining') : 'Awaiting schedule');
    const path = document.getElementById('competitionPath');
    path.replaceChildren();
    data.competitions.forEach((item, index) => {
      const days = daysUntil(item.date);
      const state = days !== null && days < 0 ? 'complete' : next && item.id === next.id ? 'next' : 'future';
      const label = state === 'complete' ? 'Past event' : state === 'next' ? 'Next' : days === null ? 'Date pending' : 'Upcoming';
      const step = element('div', `step ${state}`);
      const node = element('div', 'node', state === 'complete' ? '✓' : String(index + 1));
      node.setAttribute('aria-hidden', 'true');
      step.append(node, element('div', 'step-name', item.shortName || item.name),
        element('div', 'step-date', formatDate(item.date)), element('div', 'status', label));
      if (item.venue) step.append(element('div', 'step-date', item.venue));
      path.append(step);
    });
    ['stemConnections','stemEngagements','skillGoals','skillGoalsAchieved'].forEach(key => text(key, data.connect?.[key] ?? 0));
    ['peopleReached','outreachEvents','firstRecruits','teamsSupported'].forEach(key => text(key, data.reach?.[key] ?? 0));
    const financials = data.sustain?.financials || {};
    ['sponsorCount','fundraiserCount'].forEach(key => text(key, financials[key] ?? 0));
    ['sponsorFunds','fundraisingRevenue','fundsRaised','fundsSpent'].forEach(key => text(key, money(financials[key])));
    text('balanceRemaining', money(Number(financials.fundsRaised || 0) - Number(financials.fundsSpent || 0)));
    const subteams = document.getElementById('subteams');
    subteams.replaceChildren();
    (data.sustain?.subteams || []).forEach(team => {
      const card = element('div', 'subteam-card');
      card.append(element('h3', '', team.name), role('Lead', team.lead),
        role('Students', (team.students || []).join(' · ')), role('Mentors', (team.mentors || []).join(' · ')));
      subteams.append(card);
    });
    const pairs = data.sustain?.rookieDevelopment?.pairings || [];
    const paired = pairs.filter(pair => pair.rookie && pair.veteran).length;
    text('rookieCount', `${pairs.length} Rookies`);
    text('pairedRate', `${pairs.length ? Math.round(paired / pairs.length * 100) : 0}% Paired`);
    const pairings = document.getElementById('pairings');
    pairings.replaceChildren();
    pairs.forEach(pair => {
      const row = element('div', 'pair');
      const rookie = element('div');
      rookie.append(element('strong', '', pair.rookie || 'Not recorded'), element('span', '', 'Rookie'));
      const veteran = element('div');
      veteran.append(element('strong', '', pair.veteran || 'Not assigned'), element('span', '', 'Veteran mentor'));
      row.append(rookie, veteran);
      pairings.append(row);
    });
    const riskList = document.getElementById('riskList');
    riskList.replaceChildren();
    const risks = data.sustain?.risks || [];
    if (!risks.length) {
      const row = element('div', 'risk');
      row.append(element('div', 'risk-title', 'No active risks recorded'),
        element('div', 'risk-meta', 'This snapshot has no listed risks or mitigations.'));
      riskList.append(row);
    }
    risks.forEach(risk => {
      const row = element('div', 'risk');
      row.append(element('div', 'risk-title', risk.name), element('div', 'risk-meta', risk.mitigation || ''),
        element('div', 'risk-status', risk.status || 'Tracking'));
      riskList.append(row);
    });
  }

  async function load() {
    error.hidden = true;
    root.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('dashboard-state.json', {cache: 'no-store'});
      if (!response.ok) throw new Error('Snapshot unavailable');
      render(await response.json());
    } catch {
      error.replaceChildren(element('strong', '', 'The dashboard snapshot could not be loaded.'),
        element('p', '', 'Please try again, or return to the team toolbox.'));
      const retry = element('button', '', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', load);
      error.append(retry);
      error.hidden = false;
      text('lastUpdated', 'Snapshot unavailable');
      text('nextName', 'Competition information unavailable');
    } finally {
      root.setAttribute('aria-busy', 'false');
    }
  }
  load();
})();
