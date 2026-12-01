(() => {
  const key = 'evergreen-event-volunteer-guide-v1';
  const checks = [...document.querySelectorAll('[data-step]')];
  const roles = [...document.querySelectorAll('[name="volunteer-role"]')];
  const progress = document.getElementById('guide-progress');
  const reset = document.getElementById('reset-progress');
  const preparations = {
    judge: ['Judge', 'Learn the current FTC award criteria and judging process. Complete the assigned Judge training and any event briefing from your Judge Advisor.'],
    referee: ['Referee', 'Study this season’s game rules and updates. Complete the assigned Referee training, then attend any briefing or meeting from the Head Referee.'],
    inspector: ['Robot Inspector', 'Review current FTC robot rules and the inspection checklist. Complete Robot Inspection Certification in FIRST Training and the onsite training from the Lead Robot Inspector.']
  };
  let canSave = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && Array.isArray(saved.done)) {
      checks.forEach(check => { check.checked = saved.done.includes(check.dataset.step); });
      if (Object.hasOwn(preparations, saved.role)) roles.find(role => role.value === saved.role).checked = true;
    }
  } catch { canSave = false; }

  function render(save = false) {
    const selected = roles.find(role => role.checked).value;
    const done = checks.filter(check => check.checked).map(check => check.dataset.step);
    checks.forEach(check => check.closest('.guide-step').classList.toggle('is-done', check.checked));
    progress.value = done.length;
    progress.textContent = `${done.length} of ${checks.length}`;
    document.getElementById('progress-status').textContent = `${done.length} of ${checks.length} steps checked`;
    document.getElementById('completion-note').hidden = done.length !== checks.length;
    document.getElementById('role-prep-title').textContent = `Your focus: ${preparations[selected][0]}`;
    document.getElementById('role-prep-copy').textContent = preparations[selected][1];
    if (save && canSave) {
      try { localStorage.setItem(key, JSON.stringify({role: selected, done})); }
      catch { canSave = false; }
    }
    if (!canSave) document.getElementById('storage-note').textContent = 'Browser storage is unavailable, so progress lasts for this visit. Checks do not submit an application or confirm an assignment.';
  }
  [...checks, ...roles].forEach(input => input.addEventListener('change', () => render(true)));
  reset.hidden = false;
  reset.addEventListener('click', () => {
    checks.forEach(check => { check.checked = false; });
    roles.find(role => role.value === 'judge').checked = true;
    render(true);
  });
  render();

  const copy = document.getElementById('copy-invite');
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const status = document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(document.getElementById('invite-text').textContent.trim());
      status.textContent = 'Invitation copied. You can paste it into a message to a coworker.';
    } catch {
      status.textContent = 'Select and copy the invitation text above to share it.';
    }
  });
})();
