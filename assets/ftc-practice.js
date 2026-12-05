(() => {
  const cards = [...document.querySelectorAll('.question-card')];
  const buttons = [...document.querySelectorAll('[data-topic]')];
  const count = document.getElementById('question-count');
  const list = document.getElementById('question-list');
  const previous = document.getElementById('previous-page');
  const next = document.getElementById('next-page');
  const pick = document.getElementById('practice-pick');
  const random = document.getElementById('next-question');
  const focus = document.getElementById('award-focus');
  const pageSize = 10;
  let topic = 'all';
  let page = 0;
  let lastId = '';
  const awardFocus = {
    all: 'Choose an award to focus your practice, or use All for a mixed interview.',
    connect: 'Connect: explain learning goals, steps toward them, and what students gain from ongoing STEM relationships.',
    reach: 'Reach: explain your outreach plan and show how it brings new teams, coaches, mentors, or volunteers into FIRST.',
    sustain: 'Sustain: explain long-term plans, how you review progress, and how you develop leaders and manage risks.',
    design: 'Design: connect whole-robot design goals to engineering choices, trade-offs, and consistent performance.',
    innovate: 'Innovate: explain a creative robot design or mechanism and the evidence that it works reliably.',
    control: 'Control: explain how sensors and software improve robot functionality, supported by testing and iteration.',
    think: 'Think: use your portfolio to explain the engineering process, design choices, calculations, and lessons applied.'
  };

  function matching() {
    return cards.filter(card => topic === 'all' || card.dataset.categories.split(' ').includes(topic));
  }

  function render() {
    const matches = matching();
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    page = Math.max(0, Math.min(page, pages - 1));
    const start = page * pageSize;
    const visible = new Set(matches.slice(start, start + pageSize));
    cards.forEach(card => { card.hidden = !visible.has(card); });
    count.textContent = matches.length
      ? `Showing ${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length} questions`
      : '0 questions';
    document.getElementById('page-status').textContent = `Page ${page + 1} of ${pages}`;
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
    random.disabled = matches.length === 0;
    document.getElementById('no-questions').hidden = matches.length !== 0;
  }

  function filter(value) {
    topic = value;
    page = 0;
    pick.hidden = true;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topic === topic)));
    focus.textContent = awardFocus[topic];
    render();
  }

  function changePage(offset) {
    page += offset;
    render();
    list.tabIndex = -1;
    list.focus({ preventScroll: true });
    list.scrollIntoView({ block: 'start' });
  }

  buttons.forEach(button => button.addEventListener('click', () => filter(button.dataset.topic)));
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  document.getElementById('clear-filters').addEventListener('click', () => {
    lastId = '';
    filter('all');
  });
  random.addEventListener('click', () => {
    let pool = matching();
    if (pool.length > 1) pool = pool.filter(card => card.dataset.id !== lastId);
    if (!pool.length) return;
    const card = pool[Math.floor(Math.random() * pool.length)];
    lastId = card.dataset.id;
    const text = document.getElementById('picked-text');
    text.textContent = card.querySelector('h3').textContent;
    document.getElementById('picked-source').textContent = `${card.querySelector('.question-topic').textContent} · Evergreen Practice`;
    pick.hidden = false;
    text.tabIndex = -1;
    text.focus({ preventScroll: true });
    pick.scrollIntoView({ block: 'nearest' });
  });
  document.getElementById('print-questions').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => {
    const matches = new Set(matching());
    cards.forEach(card => { card.hidden = !matches.has(card); });
    count.textContent = `${matches.size} matching questions`;
  });
  window.addEventListener('afterprint', render);
  ['quick-filters', 'bank-actions', 'question-pagination'].forEach(id => {
    document.getElementById(id).hidden = false;
  });
  filter('all');
})();
