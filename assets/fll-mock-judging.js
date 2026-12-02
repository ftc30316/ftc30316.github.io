(() => {
  const cards = [...document.querySelectorAll('.question-card')];
  const areaButtons = [...document.querySelectorAll('[data-topic]')];
  let area = 'all';
  const count = document.getElementById('question-count');
  const pick = document.getElementById('practice-pick');
  const pickButton = document.getElementById('next-question');
  const previousPage = document.getElementById('previous-page');
  const nextPage = document.getElementById('next-page');
  const pageSize = 10;
  let page = 0;
  let lastId = '';

  function matching() { return cards.filter(card => area === 'all' || card.dataset.category === area); }
  function renderPage() {
    const matches = matching();
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    page = Math.min(page, pages - 1);
    const start = page * pageSize;
    const visible = new Set(matches.slice(start, start + pageSize));
    cards.forEach(card => { card.hidden = !visible.has(card); });
    count.textContent = matches.length ? `Showing ${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length} questions` : '0 questions';
    document.getElementById('page-status').textContent = `Page ${page + 1} of ${pages}`;
    previousPage.disabled = page === 0;
    nextPage.disabled = page >= pages - 1;
    document.getElementById('no-questions').hidden = matches.length !== 0;
    pickButton.disabled = matches.length === 0;
  }
  function filter() {
    page = 0;
    renderPage();
    areaButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topic === area)));
    pick.hidden = true;
  }
  function changePage(offset) {
    page += offset;
    renderPage();
    document.getElementById('question-list').scrollIntoView({block: 'start'});
  }
  previousPage.addEventListener('click', () => changePage(-1));
  nextPage.addEventListener('click', () => changePage(1));
  areaButtons.forEach(button => button.addEventListener('click', () => { area = button.dataset.topic; filter(); }));
  document.getElementById('clear-filters').addEventListener('click', () => {
    area = 'all'; lastId = ''; filter();
  });
  pickButton.addEventListener('click', () => {
    let pool = matching();
    if (!pool.length) return;
    if (pool.length > 1) pool = pool.filter(card => card.dataset.id !== lastId);
    const card = pool[Math.floor(Math.random() * pool.length)];
    lastId = card.dataset.id;
    document.getElementById('picked-text').textContent = card.querySelector('h3').textContent;
    document.getElementById('picked-source').textContent = `${card.querySelector('.question-topic').textContent} · ${card.querySelector('.question-source').textContent}`;
    pick.hidden = false;
    document.getElementById('picked-text').tabIndex = -1;
    document.getElementById('picked-text').focus({preventScroll: true});
    pick.scrollIntoView({block: 'nearest'});
  });
  document.getElementById('print-questions').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => {
    const matches = new Set(matching());
    count.textContent = `${matches.size} matching questions`;
    cards.forEach(card => { card.hidden = !matches.has(card); });
  });
  window.addEventListener('afterprint', renderPage);
  document.getElementById('quick-filters').hidden = false;
  document.getElementById('bank-actions').hidden = false;
  document.getElementById('question-pagination').hidden = false;
  filter();

  document.querySelectorAll('.video-slot').forEach(slot => {
    slot.querySelector('button').addEventListener('click', () => {
      const frame = document.createElement('iframe');
      frame.title = slot.dataset.title;
      frame.src = `https://www.youtube-nocookie.com/embed/${slot.dataset.video}?autoplay=1&rel=0`;
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.allowFullscreen = true;
      slot.replaceChildren(frame);
    });
  });
})();
