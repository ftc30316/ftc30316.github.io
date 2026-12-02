(() => {
  const cards = [...document.querySelectorAll('.question-card')];
  const areaButtons = [...document.querySelectorAll('[data-topic]')];
  let area = 'all';
  const count = document.getElementById('question-count');
  const pick = document.getElementById('practice-pick');
  const pickButton = document.getElementById('next-question');
  let lastId = '';

  function matching() { return cards.filter(card => !card.hidden); }
  function filter() {
    cards.forEach(card => {
      card.hidden = !(area === 'all' || card.dataset.category === area);
    });
    const visible = matching();
    count.textContent = `${visible.length} of ${cards.length} questions`;
    document.getElementById('no-questions').hidden = visible.length !== 0;
    pickButton.disabled = visible.length === 0;
    areaButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topic === area)));
    pick.hidden = true;
  }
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
  document.getElementById('quick-filters').hidden = false;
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
