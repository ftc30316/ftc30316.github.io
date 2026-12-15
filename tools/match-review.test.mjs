import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamNumber, teams } from '../assets/match-review/curie-2026.mjs';
import {
  clockTime, createReviewStore, emptyReview, filterMatches, matchUrl, mergeBackup, parseTime, readBackup,
  record, tournaments, writeBackup, youtubeUrl,
} from '../assets/match-review/model.mjs';

const [curie] = tournaments;
const { matches } = curie;
const q3 = matches[0];

test('all ten Curie matches have the expected field, start, driver and red/blue lineups', () => {
  const expected = [
    ['Q3', 1, 2087, 'sami', [23795, 30316], [19589, 36442], 31, 208],
    ['Q10', 2, 8540, 'isaac', [26021, 26165], [30316, 8099], 44, 123],
    ['Q13', 1, 9831, 'sami', [22271, 27059], [30316, 17103], 43, 123],
    ['Q18', 2, 11521, 'isaac', [32498, 20654], [25984, 30316], 67, 87],
    ['Q25', 1, 14329, 'isaac', [30316, 22347], [18215, 11990], 106, 109],
    ['M4', 2, 19756, 'sami', [11990, 30316], [30392, 19589], 78, 48],
    ['M7', 1, 21313, 'isaac', [36442, 7935], [11990, 30316], 143, 149],
    ['M10', 1, 23377, 'isaac', [11990, 30316], [36442, 7935], 75, 204],
    ['M11', 1, 24214, 'isaac', [11990, 30316], [36442, 7935], 111, 111],
    ['M11TB', 1, 25634, 'isaac', [11990, 30316], [36442, 7935], 137, 209],
  ];
  assert.deepEqual(matches.map(({ label, field, start, driver, red, blue, redScore, blueScore }) =>
    [label, field, start, driver, red, blue, redScore, blueScore]), expected);
  assert.equal(new Set(matches.map(match => match.id)).size, 10);
  assert.deepEqual(curie.streams, { 1: 'bT_saacrYdc', 2: 'qbKrCsdIN2U' });
  for (const match of matches) {
    assert.equal(match.video, curie.streams[match.field]);
    assert.ok(match[match.alliance].includes(teamNumber));
    assert.ok([...match.red, ...match.blue].every(id => teams[id]));
  }
});

test('Curie totals use the complete alliance scores including Q3 and the tiebreaker', () => {
  assert.equal(record(matches), '5–4–1');
  assert.equal(record(matches.filter(match => match.phase === 'Qualification')), '3–2–0');
  assert.equal(record(matches.filter(match => match.phase === 'Playoff')), '2–2–1');
  assert.equal(matches.reduce((sum, match) => sum + match.score, 0), 1020);
  assert.equal(Math.max(...matches.map(match => match.score)), 149);
  assert.equal(Object.values(curie.advancementPoints).reduce((sum, points) => sum + points, 0), 112);
  assert.equal(q3.excludeFromDriverComparison, true);
  for (const { score, scoring: { auto, teleop, teleopDetail, penalties } } of matches) {
    assert.equal(score, auto + teleop + penalties);
    assert.ok(teleopDetail <= teleop);
  }
});

test('official hive tips are retained by alliance and phase, including zero counts', () => {
  // FIRST USWACULT scorecards: red Auto, red TeleOp, blue Auto, blue TeleOp.
  const expected = {
    Q3: [1, 0, 1, 8],
    Q10: [0, 1, 1, 4],
    Q13: [0, 1, 1, 4],
    Q18: [0, 2, 1, 2],
    Q25: [0, 4, 1, 3],
    M4: [1, 1, 1, 0],
    M7: [1, 5, 2, 4],
    M10: [1, 2, 1, 8],
    M11: [1, 3, 1, 4],
    M11TB: [1, 4, 1, 8],
  };
  const actual = Object.fromEntries(matches.map(({ label, hiveTips: { red, blue } }) =>
    [label, [red.auto, red.teleop, blue.auto, blue.teleop]]));
  assert.deepEqual(actual, expected);
  assert.equal(q3.scoring.teleopDetail, 0);
  assert.equal(matches[1].scoring.teleopDetail, 80);
});

test('filters can combine driver, phase, result, partner, opponent and review status', () => {
  assert.equal(filterMatches(matches, { driver: 'isaac' }, {}).length, 7);
  assert.equal(filterMatches(matches, { driver: 'sami' }, {}).length, 3);
  const reviews = { '2026-USWACULT-M7': { status: 'Reviewed' } };
  const filters = { driver: 'isaac', phase: 'Playoff', result: 'Win', partner: '11990', opponent: '36442', status: 'Reviewed' };
  assert.deepEqual(filterMatches(matches, filters, reviews).map(match => match.label), ['M7']);
  assert.equal(filterMatches(matches, { status: 'Not reviewed' }, reviews).length, 9);
});

test('match links and bookmarks retain the correct absolute video times', () => {
  assert.equal(matchUrl(q3), '?match=2026-USWACULT-Q3');
  assert.equal(youtubeUrl(matches[3]), 'https://www.youtube.com/live/qbKrCsdIN2U?t=11521');
  assert.equal(youtubeUrl(q3, q3.start + 45), 'https://www.youtube.com/live/bT_saacrYdc?t=2132');
  assert.equal(clockTime(11521), '3:12:01');
  assert.equal(clockTime(-45), '−0:45');
  assert.equal(parseTime(' 3:12:01 '), 11521);
  assert.equal(parseTime('2087'), 2087);
  assert.equal(parseTime('2:63'), null);
  assert.equal(parseTime('999999999'), null);
});

test('backups round-trip notes, bookmarks and actions without replacing existing reviews by default', () => {
  const time = '2026-12-12T18:28:45.000Z';
  const review = emptyReview();
  review.status = 'Reviewed';
  review.notes.practice = 'Try the alternate intake approach.';
  review.bookmarks.push({
    id: 'bookmark-1', timestamp: q3.start + 45, title: 'Watch the approach', detail: 'Example note',
    category: 'Driving', severity: '', reviewer: 'Sami', followUp: '', created: time, modified: time,
  });
  review.actions.push({ id: 'action-1', text: 'Check connectors', kind: 'Engineering', done: false });
  const reviews = { [q3.id]: review };
  assert.deepEqual(readBackup(writeBackup(reviews)), reviews);
  const existing = { [q3.id]: emptyReview() };
  assert.deepEqual(mergeBackup(existing, reviews), existing);
  assert.deepEqual(mergeBackup(existing, reviews, true), reviews);
  assert.throws(() => readBackup(writeBackup({ invalidMatch: review })));
  assert.throws(() => readBackup('{"version":2,"reviews":{}}'));
  review.bookmarks[0].timestamp = -1;
  assert.throws(() => readBackup(writeBackup(reviews)));
});

test('review storage survives refresh and preserves unreadable saved data', () => {
  let raw = null;
  const storage = () => ({
    getItem: () => raw,
    setItem: (_key, value) => { raw = value; },
  });
  const store = createReviewStore(storage);
  const review = emptyReview();
  review.status = 'In progress';
  store.update(() => ({ [q3.id]: review }));
  assert.deepEqual(createReviewStore(storage).reviews[q3.id], review);
  raw = '{"version":2,"reviews":{}}';
  const invalidStore = createReviewStore(storage);
  invalidStore.update(() => ({ [q3.id]: review }));
  assert.equal(invalidStore.sessionOnly, true);
  assert.equal(raw, '{"version":2,"reviews":{}}');
  assert.deepEqual(invalidStore.reviews[q3.id], review);
});
