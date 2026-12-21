(() => {
  const root = document.querySelector('#winter');
  const sections = [...root.querySelectorAll('section')];
  const tasks = [...root.querySelectorAll('.task')];
  const next = root.querySelector('#next');
  const bar = root.querySelector('#progress');
  const key = 'evergreen.winter.2026.';
  bar.max = tasks.length;

  function storageError() {
    root.querySelector('#storage').textContent = 'Browser storage unavailable. Changes may be lost when you leave this page.';
  }

  function refresh() {
    const done = tasks.filter(task => task.querySelector('input').checked);
    const locked = !!sections[0].querySelector('input:not(:checked)');
    for (const box of sections[1].querySelectorAll('input')) {
      box.disabled = locked && !box.checked;
    }
    sections[1].querySelector('h2').dataset.locked = String(locked);
    bar.value = done.length;
    root.querySelector('#count').textContent = done.length + ' of ' + tasks.length;
    const pending = tasks.find(task => !done.includes(task));
    next.textContent = pending ? 'Next → ' + pending.querySelector('summary').textContent : 'All tasks complete!';
    if (pending) next.href = '#' + pending.id;
    else next.removeAttribute('href');
  }

  next.addEventListener('click', () => {
    if (next.hash) root.querySelector(next.hash + ' details').open = true;
  });

  for (const task of tasks) {
    const box = task.querySelector('input');
    const note = task.querySelector('textarea');
    const updateNote = () => task.classList.toggle('has-note', !!note.value.trim());
    for (const field of [box, note]) {
      const id = key + task.id + (field === box ? '.done' : '.note');
      try {
        const value = localStorage.getItem(id);
        if (field === box) box.checked = value === '1';
        else note.value = value || '';
      } catch { storageError(); }
      field.addEventListener('input', () => {
        const value = field === box ? (box.checked ? '1' : '') : note.value;
        try {
          if (value) localStorage.setItem(id, value);
          else localStorage.removeItem(id);
        } catch { storageError(); }
        if (field === box) refresh();
        else updateNote();
      });
    }
    updateNote();
  }
  refresh();
})();
