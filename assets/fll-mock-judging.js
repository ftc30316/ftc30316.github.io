(() => {
  const cards = [...document.querySelectorAll('.question-card')];
  const search = document.getElementById('question-search');
  const areaButtons = [...document.querySelectorAll('[data-topic]')];
  const includeContext = document.getElementById('include-context');
  let area = 'all';
  const source = document.getElementById('question-source');
  const count = document.getElementById('question-count');
  const pick = document.getElementById('practice-pick');
  const pickButton = document.getElementById('next-question');
  let lastId = '';

  function matching() { return cards.filter(card => !card.hidden); }
  function filter() {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    cards.forEach(card => {
      card.hidden = !(area === 'all' || card.dataset.category === area)
        || !(source.value === 'all' || card.dataset.source === source.value)
        || (card.dataset.contextual === 'true' && !includeContext.checked)
        || !words.every(word => card.querySelector('h3').textContent.toLocaleLowerCase().includes(word));
    });
    const visible = matching();
    count.textContent = `${visible.length} of ${cards.length} questions`;
    document.getElementById('no-questions').hidden = visible.length !== 0;
    pickButton.disabled = visible.length === 0;
    areaButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topic === area)));
    pick.hidden = true;
  }
  search.addEventListener('input', filter);
  areaButtons.forEach(button => button.addEventListener('click', () => { area = button.dataset.topic; filter(); }));
  includeContext.addEventListener('change', filter);
  source.addEventListener('change', filter);
  document.getElementById('clear-filters').addEventListener('click', () => {
    search.value = ''; area = 'all'; source.value = 'all'; includeContext.checked = false; filter();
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
  document.getElementById('quick-filters').hidden = false;
  document.getElementById('context-toggle').hidden = false;
  document.getElementById('question-controls').hidden = false;
  document.getElementById('bank-actions').hidden = false;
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
