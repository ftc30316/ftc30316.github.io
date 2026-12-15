import { drivers, teams } from './curie-2026.mjs';
import {
  allMatches, categories, clockTime, createReviewStore, emptyReview, filterMatches, matchUrl,
  mergeBackup, noteFields, parseTime, readBackup, statuses, storageKey, tournaments, writeBackup, youtubeUrl,
} from './model.mjs';
import { openPlayer } from './player.mjs';
import { el, fillSelect, identityOptions, matchCard, reviewSubheading, scoreChart, scoreDetails, tournamentStats } from './views.mjs';

const byId = id => document.getElementById(id);
const workspace = byId('workspace');
const filters = byId('match-filters');
const tournamentSelect = byId('tournament-select');
const notesForm = byId('notes-form');
const actionForm = byId('action-form');
const bookmarkDialog = byId('bookmark-dialog');
const bookmarkForm = byId('bookmark-form');
const importDialog = byId('import-dialog');
const importForm = byId('import-form');
const reviewStatus = byId('review-status');
const playerButtons = [...document.querySelectorAll('[data-player]')];
const store = createReviewStore(() => window.localStorage);
let tournament = tournaments[0];
let currentMatch;
let activePlayer;
let editingBookmark;
let pendingImport;
let feedbackTimer;

function announce(message) {
  const feedback = byId('feedback');
  clearTimeout(feedbackTimer);
  feedback.hidden = false;
  feedback.textContent = message;
  feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 5200);
}

function showStorageWarning() {
  const warning = byId('storage-warning');
  warning.hidden = !store.sessionOnly;
  warning.textContent = 'Saved reviews could not be read or written. Changes are available for this session. Export a backup before leaving.';
}

function reviewFor(match = currentMatch) {
  return store.reviews[match.id] ?? emptyReview();
}

function changeReview(change) {
  const id = currentMatch.id;
  store.update(reviews => ({ ...reviews, [id]: change(reviews[id] ?? emptyReview()) }));
  showStorageWarning();
}

function inProgress(review) {
  return review.status === statuses[0] ? statuses[1] : review.status;
}

function refreshSummary() {
  byId('event-stats').replaceChildren(...tournamentStats(tournament, store.reviews));
}

function renderEvent() {
  const date = new Date(`${tournament.date}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  byId('event-season').textContent = tournament.season;
  byId('event-name').textContent = tournament.name;
  byId('event-location').textContent = `${date} · ${tournament.venue}, ${tournament.city}`;
  byId('event-source').href = tournament.officialUrl;
  document.querySelector('.mr-event').hidden = false;
  byId('event-achievements').textContent =
    `${tournament.award} · ${tournament.playoffFinish} · Advanced to the ${tournament.advancedTo}`;
  byId('advancement-points').replaceChildren(...Object.entries(tournament.advancementPoints).map(([category, points]) => {
    const row = el('div');
    row.append(el('dt', null, category), el('dd', null, points));
    return row;
  }));
  refreshSummary();
  tournamentSelect.value = tournament.id;
  const teamOptions = ids => [...new Set(ids)]
    .map(id => [String(id), `${teams[id]} · ${id}`]).sort((left, right) => left[1].localeCompare(right[1]));
  const options = {
    driver: Object.entries(drivers), phase: identityOptions(['Qualification', 'Playoff']),
    result: identityOptions(['Win', 'Loss', 'Tie']),
    partner: teamOptions(tournament.matches.map(match => match.partner)),
    opponent: teamOptions(tournament.matches.flatMap(match => match.opponents)),
    status: identityOptions(statuses),
  };
  for (const [name, choices] of Object.entries(options)) {
    const input = filters.elements[name];
    fillSelect(input, [['', 'All'], ...choices], input.value);
  }
}

function renderBrowser() {
  const matches = filterMatches(tournament.matches, Object.fromEntries(new FormData(filters)), store.reviews);
  const count = byId('match-count');
  count.textContent = matches.length === tournament.matches.length
    ? `${matches.length} matches` : `${matches.length} of ${tournament.matches.length} matches`;
  const list = byId('match-list');
  list.replaceChildren(...matches.map(match => matchCard(match, tournament, store.reviews[match.id])));
  if (!matches.length) list.append(el('li', 'mr-empty', 'No matches fit these filters.'));
  byId('match-chart').replaceChildren(...scoreChart(matches));
  byId('match-chart').closest('section').hidden = !matches.length;
}

function fallbackLink(match, bookmark) {
  const relative = bookmark.timestamp - match.start;
  const link = el('a', null, clockTime(relative));
  link.href = youtubeUrl(match, bookmark.timestamp);
  link.target = '_blank';
  link.rel = 'noopener';
  link.title = bookmark.title;
  link.setAttribute('aria-label', `${bookmark.title}, ${clockTime(relative)} from match start`);
  link.addEventListener('click', event => {
    if (isPlainClick(event) && activePlayer?.seek(bookmark.timestamp)) event.preventDefault();
  });
  return link;
}

function actionButton(label, handler) {
  const button = el('button', 'mr-button mr-secondary', label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function renderBookmarks() {
  const bookmarks = [...reviewFor().bookmarks].sort((left, right) => left.timestamp - right.timestamp);
  const track = byId('timeline-track');
  track.hidden = bookmarks.length === 0;
  track.replaceChildren(...bookmarks.map(bookmark => fallbackLink(currentMatch, bookmark)));
  const list = byId('bookmark-list');
  list.replaceChildren(...bookmarks.map(bookmark => {
    const item = el('li');
    const row = el('div', 'mr-bookmark-row');
    const title = el('div');
    title.append(fallbackLink(currentMatch, bookmark), ' · ', el('strong', null, bookmark.title));
    const tools = el('div', 'mr-actions');
    tools.append(actionButton('Edit', () => openBookmark(bookmark)), actionButton('Delete', () => {
      if (!window.confirm(`Delete the bookmark “${bookmark.title}”?`)) return;
      changeReview(review => ({ ...review, bookmarks: review.bookmarks.filter(entry => entry.id !== bookmark.id) }));
      renderBookmarks();
      byId('mark-moment').focus();
      announce('Bookmark deleted.');
    }));
    row.append(title, tools);
    const meta = [bookmark.category, bookmark.severity, bookmark.reviewer].filter(Boolean).join(' · ');
    item.append(row, el('p', 'mr-help', meta));
    if (bookmark.detail) item.append(el('p', null, bookmark.detail));
    if (bookmark.followUp) item.append(el('p', null, `Follow-up: ${bookmark.followUp}`));
    return item;
  }));
  if (!bookmarks.length) list.append(el('li', 'mr-empty', 'No moments bookmarked yet.'));
}

function renderActions() {
  const list = byId('action-list');
  const { actions } = reviewFor();
  list.replaceChildren(...actions.map(action => {
    const item = el('li', 'mr-followup-row');
    const label = el('label', 'mr-check');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.checked = action.done;
    checkbox.addEventListener('change', () => {
      changeReview(review => ({
        ...review,
        actions: review.actions.map(entry => entry.id === action.id ? { ...entry, done: checkbox.checked } : entry),
      }));
    });
    const text = el('span', null, action.text);
    text.append(el('small', 'mr-team', action.kind));
    label.append(checkbox, text);
    const remove = actionButton('Remove', () => {
      if (!window.confirm(`Remove the action “${action.text}”?`)) return;
      changeReview(review => ({ ...review, actions: review.actions.filter(entry => entry.id !== action.id) }));
      renderActions();
      actionForm.elements.text.focus();
    });
    item.append(label, remove);
    return item;
  }));
  if (!actions.length) list.append(el('li', 'mr-empty', 'No follow-up actions yet.'));
}

function renderReviewData() {
  const review = reviewFor();
  reviewStatus.value = review.status;
  for (const field of noteFields) notesForm.elements[field].value = review.notes[field];
  renderBookmarks();
  renderActions();
}

function updatePlayer({ ready, error, time }) {
  for (const button of playerButtons) button.disabled = !ready;
  const message = byId('player-message');
  message.hidden = !error;
  if (error) message.textContent = 'Embedded video controls are unavailable. Open the match on YouTube and enter bookmark times manually.';
  const elapsed = byId('elapsed');
  elapsed.textContent = ready ? clockTime(time - currentMatch.start) : '—';
  elapsed.setAttribute('aria-label', ready ? `${elapsed.textContent} from match start` : 'Match clock unavailable');
}

function setNeighbor(id, match) {
  const link = byId(id);
  link.hidden = !match;
  if (!match) return;
  link.href = matchUrl(match);
  link.dataset.match = match.id;
}

function renderReview() {
  const match = currentMatch;
  byId('review-title').textContent = match.name;
  byId('review-subtitle').textContent = reviewSubheading(match);
  const index = tournament.matches.indexOf(match);
  setNeighbor('previous-match', tournament.matches[index - 1]);
  setNeighbor('next-match', tournament.matches[index + 1]);
  byId('watch-youtube').href = youtubeUrl(match);
  byId('match-details').replaceChildren(scoreDetails(match, tournament));
  updatePlayer({ ready: false });
  activePlayer = openPlayer(byId('player-frame'), match, updatePlayer);
  actionForm.reset();
  renderReviewData();
}

function renderRoute(focus = false) {
  const query = new URLSearchParams(location.search);
  const id = query.get('match');
  const match = allMatches.get(id);
  const event = tournaments.find(entry => entry.id === query.get('event') || (match && entry.matches.includes(match)));
  const nextTournament = match ? tournaments.find(entry => entry.matches.includes(match)) : event ?? tournaments[0];
  const alreadyOnMatch = Boolean(match && match === currentMatch && activePlayer);
  if (!alreadyOnMatch) {
    activePlayer?.close();
    activePlayer = undefined;
  }
  currentMatch = match;
  tournament = nextTournament;
  const allMatchesPath = tournaments.length > 1 ? `?event=${encodeURIComponent(tournament.id)}` : '?';
  byId('back-to-matches').href = allMatchesPath;
  byId('browser-view').hidden = Boolean(match);
  byId('review-view').hidden = !match;
  byId('delete-review').hidden = !match;
  byId('route-message').hidden = !id || Boolean(match);
  if (id && !match) byId('route-message').textContent = 'That match could not be found. Choose a match below.';
  document.title = match ? `${match.name} | Match Review | Evergreen Dynamics` : 'Match Review | Evergreen Dynamics';
  renderEvent();
  if (match && !alreadyOnMatch) renderReview();
  if (!match) renderBrowser();
  if (focus) {
    const heading = byId(match ? 'review-title' : 'browser-title');
    heading.focus({ preventScroll: true });
    const start = match ? document.querySelector('.mr-review-nav') : heading;
    start.scrollIntoView({ block: 'start' });
  }
}

function navigate(href) {
  const url = new URL(href, location.href);
  if (url.href !== location.href) history.pushState(null, '', url);
  renderRoute(true);
}

function isPlainClick(event) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function openBookmark(bookmark) {
  editingBookmark = bookmark?.id;
  bookmarkForm.reset();
  const proposedTime = activePlayer?.readTime() ?? currentMatch.start;
  bookmarkForm.elements.timestamp.setCustomValidity('');
  bookmarkForm.elements.title.setCustomValidity('');
  bookmarkForm.elements.timestamp.value = clockTime(bookmark?.timestamp ?? proposedTime);
  if (bookmark) {
    for (const field of ['title', 'category', 'detail', 'severity', 'reviewer', 'followUp']) {
      bookmarkForm.elements[field].value = bookmark[field];
    }
  }
  byId('bookmark-title').textContent = bookmark ? 'Edit bookmark' : 'Bookmark a moment';
  bookmarkDialog.showModal();
}

function downloadBackup() {
  store.refresh();
  showStorageWarning();
  const blob = new Blob([writeBackup(store.reviews)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a');
  link.href = url;
  link.download = `evergreen-match-reviews-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function newId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('-');
}

function refreshVisibleData() {
  refreshSummary();
  if (currentMatch) renderReviewData();
  else renderBrowser();
}

fillSelect(tournamentSelect, tournaments.map(event => [event.id, `${event.season} · ${event.name}`]));
byId('tournament-control').hidden = tournaments.length < 2;
fillSelect(reviewStatus, identityOptions(statuses));
fillSelect(bookmarkForm.elements.category, identityOptions(categories));
tournamentSelect.addEventListener('change', () => navigate(`?event=${encodeURIComponent(tournamentSelect.value)}`));
filters.addEventListener('change', renderBrowser);
filters.addEventListener('submit', event => event.preventDefault());
workspace.addEventListener('click', event => {
  const link = event.target.closest('a[data-match], #back-to-matches');
  if (!link || !isPlainClick(event)) return;
  event.preventDefault();
  navigate(link.href);
});
window.addEventListener('popstate', () => renderRoute(true));
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  store.refresh();
  showStorageWarning();
  if (!currentMatch) refreshVisibleData();
});

byId('restart').addEventListener('click', () => activePlayer?.seek(currentMatch.start));
for (const button of document.querySelectorAll('[data-skip]')) {
  button.addEventListener('click', () => {
    const time = activePlayer?.readTime();
    if (time != null) activePlayer.seek(time + Number(button.dataset.skip));
  });
}
byId('copy-match').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(new URL(matchUrl(currentMatch), location.href).href);
    announce('Match link copied.');
  } catch {
    announce('Copy the match link from your browser’s address bar.');
  }
});

reviewStatus.addEventListener('change', () => {
  changeReview(review => ({ ...review, status: reviewStatus.value }));
  announce('Review status updated.');
});
function saveNotes() {
  const notes = Object.fromEntries(new FormData(notesForm));
  changeReview(review => ({ ...review, notes, status: inProgress(review) }));
  reviewStatus.value = reviewFor().status;
}
notesForm.addEventListener('input', event => {
  const { name, value } = event.target;
  if (!noteFields.includes(name)) return;
  changeReview(review => ({
    ...review, notes: { ...review.notes, [name]: value }, status: inProgress(review),
  }));
  reviewStatus.value = reviewFor().status;
});
notesForm.addEventListener('submit', event => {
  event.preventDefault();
  saveNotes();
  announce(store.sessionOnly ? 'Notes updated for this session.' : 'Notes saved.');
});
byId('mark-moment').addEventListener('click', () => openBookmark());
for (const field of [bookmarkForm.elements.timestamp, bookmarkForm.elements.title, actionForm.elements.text]) {
  field.addEventListener('input', () => field.setCustomValidity(''));
}
for (const button of document.querySelectorAll('[data-close-dialog]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
bookmarkForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(bookmarkForm));
  const timestamp = parseTime(fields.timestamp);
  if (timestamp === null || !fields.title.trim()) {
    const invalid = timestamp === null ? bookmarkForm.elements.timestamp : bookmarkForm.elements.title;
    invalid.setCustomValidity(timestamp === null ? 'Enter a video time between 0 and 24 hours.' : 'Enter a title.');
    invalid.reportValidity();
    return;
  }
  const id = editingBookmark ?? newId();
  const now = new Date().toISOString();
  changeReview(review => {
    const original = review.bookmarks.find(entry => entry.id === id);
    const bookmark = { ...fields, timestamp, id, created: original?.created ?? now, modified: now };
    const bookmarks = [...review.bookmarks.filter(entry => entry.id !== id), bookmark];
    return { ...review, status: inProgress(review), bookmarks };
  });
  bookmarkDialog.close();
  renderBookmarks();
  reviewStatus.value = reviewFor().status;
  byId('mark-moment').focus();
  announce(store.sessionOnly ? 'Bookmark updated for this session.' : 'Bookmark saved.');
});
actionForm.addEventListener('submit', event => {
  event.preventDefault();
  const { text, kind } = Object.fromEntries(new FormData(actionForm));
  if (!text.trim()) {
    actionForm.elements.text.setCustomValidity('Enter an action.');
    actionForm.elements.text.reportValidity();
    return;
  }
  const action = { id: newId(), text: text.trim(), kind, done: false };
  changeReview(review => ({ ...review, status: inProgress(review), actions: [...review.actions, action] }));
  actionForm.reset();
  renderActions();
  reviewStatus.value = reviewFor().status;
  announce('Follow-up action added.');
});
byId('delete-review').addEventListener('click', () => {
  if (!window.confirm(`Delete the notes, bookmarks and follow-up actions for ${currentMatch.name}?`)) return;
  store.update(reviews => {
    const next = { ...reviews };
    delete next[currentMatch.id];
    return next;
  });
  showStorageWarning();
  refreshVisibleData();
  announce('Review deleted.');
});

byId('export-reviews').addEventListener('click', downloadBackup);
const backupFile = byId('backup-file');
byId('import-reviews').addEventListener('click', () => backupFile.click());
backupFile.addEventListener('change', async () => {
  const file = backupFile.files[0];
  backupFile.value = '';
  if (!file) return;
  try {
    pendingImport = readBackup(await file.text());
    store.refresh();
    const ids = Object.keys(pendingImport);
    if (!ids.length) {
      announce('This backup has no reviews to import.');
      return;
    }
    const conflicts = ids.filter(id => Object.hasOwn(store.reviews, id));
    const protectedMatches = conflicts.map(id => allMatches.get(id).name).join(', ');
    byId('import-preview').textContent = `Reviews in backup: ${ids.length}. ${conflicts.length
      ? `Existing reviews for ${protectedMatches} will be kept unless you select replacement.`
      : 'No existing reviews overlap.'}`;
    importForm.reset();
    importForm.elements.replace.disabled = conflicts.length === 0;
    importDialog.showModal();
  } catch {
    announce('Import failed. Select a valid Match Review JSON backup.');
  }
});
importForm.addEventListener('submit', event => {
  event.preventDefault();
  store.update(reviews => mergeBackup(reviews, pendingImport, importForm.elements.replace.checked));
  importDialog.close();
  showStorageWarning();
  refreshVisibleData();
  announce(store.sessionOnly ? 'Reviews imported for this session.' : 'Reviews imported.');
});

renderRoute();
showStorageWarning();
workspace.hidden = false;
