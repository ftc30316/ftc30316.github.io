import { drivers, teamNumber, teams } from './curie-2026.mjs';
import { clockTime, matchUrl, record, statuses } from './model.mjs';

export function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function matchLink(match, className, label) {
  const link = el('a', className, label);
  link.href = matchUrl(match);
  link.dataset.match = match.id;
  return link;
}

export function fillSelect(select, options, selected = '') {
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
  if (options.some(([value]) => value === selected)) select.value = selected;
}

export const identityOptions = labels => labels.map(label => [label, label]);
const phaseText = match => `${match.phase} · Field ${match.field}`;
export const reviewSubheading = match => `${phaseText(match)} · Driver ${drivers[match.driver]}`;

function alliances(match) {
  const list = el('div', 'mr-alliances');
  for (const color of ['red', 'blue']) {
    const side = el('div', 'mr-alliance');
    side.dataset.color = color;
    const label = color === 'red' ? 'Red alliance' : 'Blue alliance';
    const names = el('div');
    names.append(el('div', 'mr-side-label', label));
    for (const id of match[color]) {
      const name = el('span', 'mr-team');
      const text = `${id} ${teams[id]}`;
      name.append(id === teamNumber ? el('strong', null, text) : text);
      names.append(name);
    }
    const score = el('span', 'mr-score', match[`${color}Score`]);
    score.setAttribute('aria-label', `${label} score ${match[`${color}Score`]}`);
    side.append(names, score);
    list.append(side);
  }
  return list;
}

function resultBadge(match) {
  const badge = el('span', 'mr-result', match.result);
  badge.dataset.result = match.result;
  return badge;
}

export function matchCard(match, tournament, review) {
  const card = el('li', 'mr-card');
  const header = el('div', 'mr-card-header');
  const title = el('div');
  title.append(el('p', null, phaseText(match)), el('h3', null, match.name));
  header.append(title, resultBadge(match));
  const meta = el('p', 'mr-help', `${drivers[match.driver]} · ${match.scheduled ? `Scheduled ${match.scheduled} · ` : ''}Video ${clockTime(match.start)}`);
  const breakdown = el('p', 'mr-breakdown');
  breakdown.append(
    el('span', null, `Auto ${match.scoring.auto}`),
    el('span', null, `TeleOp ${match.scoring.teleop}`),
  );
  if (match.scoring.teleopDetail !== undefined) {
    breakdown.append(el('span', null, `${tournament.teleopDetailLabel} ${match.scoring.teleopDetail} pts`));
  }
  const footer = el('div', 'mr-card-footer');
  const link = matchLink(match, 'mr-button mr-primary', 'Watch / review');
  link.setAttribute('aria-label', `Watch or review ${match.name}`);
  footer.append(link, el('p', null, review?.status ?? statuses[0]));
  card.append(header, meta, alliances(match), breakdown);
  if (match.hiveTips) card.append(hiveTipTable(match));
  card.append(footer);
  return card;
}

export function scoreDetails(match, tournament) {
  const view = document.createDocumentFragment();
  const heading = el('div', 'mr-card-header');
  heading.append(el('h3', null, 'Final score'), resultBadge(match));
  const stats = el('dl');
  const rows = [
    ['Autonomous', match.scoring.auto],
    ['TeleOp', match.scoring.teleop],
    [`${tournament.teleopDetailLabel} points (included in TeleOp)`, match.scoring.teleopDetail],
    ['Points from opponent penalties', match.scoring.penalties],
  ];
  for (const [label, value] of rows) {
    if (value === undefined) continue;
    const row = el('div');
    row.append(el('dt', null, label), el('dd', null, value));
    stats.append(row);
  }
  view.append(heading, alliances(match), el('p', 'mr-help', 'Evergreen alliance breakdown'), stats);
  if (match.hiveTips) view.append(hiveTipTable(match));
  if (match.context) view.append(el('p', 'mr-message', match.context));
  return view;
}

function hiveTipTable(match) {
  const table = el('table', 'mr-hive-tips');
  table.createCaption().textContent = 'Hive-tip counts';
  const heading = table.createTHead().insertRow();
  for (const label of ['Alliance', 'Auto', 'TeleOp']) {
    const cell = el('th', null, label);
    cell.scope = 'col';
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const [color, label] of [['red', 'Red'], ['blue', 'Blue']]) {
    const row = body.insertRow();
    const alliance = el('th', null, label);
    alliance.scope = 'row';
    if (color === match.alliance) {
      alliance.append(' ', el('span', 'mr-hive-tip-team', String(teamNumber)));
    }
    row.append(alliance);
    for (const phase of ['auto', 'teleop']) {
      row.insertCell().textContent = match.hiveTips[color]?.[phase] ?? '—';
    }
  }
  return table;
}

export function tournamentStats(tournament, reviews) {
  const { matches, advancementPoints, qualificationRank, participants } = tournament;
  const average = matches.reduce((sum, match) => sum + match.score, 0) / matches.length;
  const reviewed = matches.filter(match => reviews[match.id]?.status === 'Reviewed').length;
  const openIssues = matches.reduce((sum, match) => sum +
    (reviews[match.id]?.actions.filter(action => action.kind === 'Engineering' && !action.done).length ?? 0), 0);
  const participation = Object.entries(drivers)
    .map(([id, name]) => `${name} ${matches.filter(match => match.driver === id).length}`).join(' · ');
  return [
    [record(matches), 'Overall record'],
    [record(matches.filter(match => match.phase === 'Qualification')), 'Qualification record'],
    [record(matches.filter(match => match.phase === 'Playoff')), 'Playoff record'],
    [`${qualificationRank} of ${participants}`, 'Qualification rank'],
    [Object.values(advancementPoints).reduce((sum, points) => sum + points, 0), 'Advancement points'],
    [matches.length, 'Matches played'],
    [Number(average.toFixed(1)), 'Average alliance score'],
    [Math.max(...matches.map(match => match.score)), 'High alliance score'],
    [`${reviewed} of ${matches.length}`, 'Reviewed on this browser'],
    [openIssues, 'Open engineering actions'],
    [participation, 'Driver participation'],
    [`#${tournament.advancementRank}`, 'Advancement rank'],
  ].map(([value, label]) => {
    const stat = el('div', 'mr-stat');
    stat.append(el('strong', null, value), el('span', null, label));
    return stat;
  });
}

export function scoreChart(matches) {
  const maximum = Math.max(1, ...matches.flatMap(match => [match.score, match.opponentScore]));
  return matches.map(match => {
    const row = el('li');
    const link = matchLink(match);
    link.setAttribute('aria-label', `${match.name}, Evergreen alliance ${match.score}, opposing alliance ${match.opponentScore}. Open review.`);
    const bars = el('span', 'mr-bars');
    bars.setAttribute('aria-hidden', 'true');
    for (const score of [match.score, match.opponentScore]) {
      const bar = el('span', 'mr-bar');
      const fill = el('i');
      fill.style.width = `${100 * score / maximum}%`;
      bar.append(fill, el('span', null, score));
      bars.append(bar);
    }
    link.append(el('strong', null, match.label), bars);
    row.append(link);
    return row;
  });
}
