import { curie, teamNumber } from './curie-2026.mjs';

export const tournaments = [curie].map(tournament => ({
  ...tournament,
  matches: tournament.matches.map(match => {
    const alliance = match.red.includes(teamNumber) ? 'red' : 'blue';
    const opponent = alliance === 'red' ? 'blue' : 'red';
    return {
      ...match,
      id: `${tournament.id}-${match.label}`,
      name: match.name ?? match.label,
      alliance,
      partner: match[alliance].find(team => team !== teamNumber),
      opponents: match[opponent],
      score: match[`${alliance}Score`],
      opponentScore: match[`${opponent}Score`],
      result: resultOf(match[`${alliance}Score`], match[`${opponent}Score`]),
      video: tournament.streams[match.field],
    };
  }),
}));

export const allMatches = new Map(tournaments.flatMap(event => event.matches.map(match => [match.id, match])));
export const statuses = ['Not reviewed', 'In progress', 'Reviewed', 'Follow-up required'];
export const categories = [
  'Highlight', 'Driving', 'Defense', 'Autonomous', 'Strategy', 'Communication', 'Intake',
  'Shooting', 'Reliability', 'Software', 'Penalties', 'Opportunity', 'Engineering',
  'Autonomous start', 'Autonomous completion', 'TeleOp start', 'End-of-match period', 'Match completion',
];
export const severities = ['', 'Low', 'Moderate', 'High'];
export const storageKey = 'evergreen-match-review';
export const noteFields = ['strengths', 'improvements', 'lessons', 'practice'];
export const emptyReview = () => ({
  status: statuses[0], notes: Object.fromEntries(noteFields.map(field => [field, ''])), bookmarks: [], actions: [],
});

function resultOf(score, opponentScore) {
  if (score === opponentScore) return 'Tie';
  return score > opponentScore ? 'Win' : 'Loss';
}

export function record(matches) {
  return ['Win', 'Loss', 'Tie'].map(result => matches.filter(match => match.result === result).length).join('–');
}

export function filterMatches(matches, filters, reviews) {
  return matches.filter(match =>
    (!filters.driver || match.driver === filters.driver) &&
    (!filters.phase || match.phase === filters.phase) &&
    (!filters.result || match.result === filters.result) &&
    (!filters.partner || String(match.partner) === filters.partner) &&
    (!filters.opponent || match.opponents.some(team => String(team) === filters.opponent)) &&
    (!filters.status || (reviews[match.id]?.status ?? statuses[0]) === filters.status)
  );
}

export function clockTime(seconds) {
  const absolute = Math.floor(Math.abs(seconds));
  const minutes = Math.floor(absolute / 60);
  const remainder = String(absolute % 60).padStart(2, '0');
  const clock = minutes < 60 ? `${minutes}:${remainder}` :
    `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`;
  return seconds < 0 ? `−${clock}` : clock;
}

export function parseTime(input) {
  const text = input.trim();
  if (!/^\d+(?::[0-5]\d){0,2}$/.test(text)) return null;
  const seconds = text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
  return seconds <= 86400 ? seconds : null;
}

export function youtubeUrl(match, seconds = match.start) {
  const url = new URL(`https://www.youtube.com/live/${match.video}`);
  url.searchParams.set('t', Math.floor(seconds));
  return url.href;
}

export function matchUrl(match) {
  return `?match=${encodeURIComponent(match.id)}`;
}

function check(condition) {
  if (!condition) throw new Error('This file does not contain a valid Match Review backup.');
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isId = value => isText(value, 80) && /^[\w-]+$/.test(value);
const isDate = value => isText(value, 32) && Number.isFinite(Date.parse(value));

function checkedList(items, validate) {
  check(Array.isArray(items) && items.length <= 1000);
  const result = items.map(validate);
  check(new Set(result.map(item => item.id)).size === result.length);
  return result;
}

export function readBackup(json) {
  const parsed = JSON.parse(json);
  check(isObject(parsed) && parsed.version === 1 && isObject(parsed.reviews));
  return Object.fromEntries(Object.entries(parsed.reviews).map(([id, review]) => {
    check(allMatches.has(id) && isObject(review) && statuses.includes(review.status) && isObject(review.notes));
    const notes = Object.fromEntries(noteFields.map(field => {
      check(isText(review.notes[field], 4000));
      return [field, review.notes[field]];
    }));
    const bookmarks = checkedList(review.bookmarks, item => {
      check(isObject(item));
      const { id: bookmarkId, timestamp, title, detail, category, severity, reviewer, followUp, created, modified } = item;
      check(isId(bookmarkId) && Number.isInteger(timestamp) && timestamp >= 0 && timestamp <= 86400 &&
        isText(title, 120) && title.trim() && isText(detail, 4000) && categories.includes(category) &&
        severities.includes(severity) && isText(reviewer, 80) && isText(followUp, 300) &&
        isDate(created) && isDate(modified));
      return { id: bookmarkId, timestamp, title, detail, category, severity, reviewer, followUp, created, modified };
    });
    const actions = checkedList(review.actions, item => {
      check(isObject(item));
      const { id: actionId, text, done, kind } = item;
      check(isId(actionId) && isText(text, 300) && text.trim() && typeof done === 'boolean' &&
        ['Engineering', 'Driver practice', 'Strategy'].includes(kind));
      return { id: actionId, text, done, kind };
    });
    return [id, { status: review.status, notes, bookmarks, actions }];
  }));
}

export function writeBackup(reviews) {
  return JSON.stringify({ version: 1, reviews }, null, 2);
}

export function mergeBackup(existing, imported, replace = false) {
  return replace ? { ...existing, ...imported } : { ...imported, ...existing };
}

export function createReviewStore(getStorage) {
  let reviews = {};
  let sessionOnly = false;
  const refresh = () => {
    if (sessionOnly) return;
    try {
      const saved = getStorage().getItem(storageKey);
      reviews = saved === null ? {} : readBackup(saved);
    } catch {
      sessionOnly = true;
    }
  };
  refresh();
  return {
    get reviews() { return reviews; },
    get sessionOnly() { return sessionOnly; },
    refresh,
    update(change) {
      refresh();
      const next = change(reviews);
      if (!sessionOnly) {
        try {
          getStorage().setItem(storageKey, writeBackup(next));
        } catch {
          sessionOnly = true;
        }
      }
      reviews = next;
    },
  };
}
