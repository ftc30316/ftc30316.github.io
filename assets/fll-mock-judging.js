(() => {
  const cards = [...document.querySelectorAll('.question-card')];
  const search = document.getElementById('question-search');
  const topic = document.getElementById('question-topic');
  const source = document.getElementById('question-source');
  const count = document.getElementById('question-count');
  const pick = document.getElementById('practice-pick');
  const pickButton = document.getElementById('next-question');
  let lastId = '';

  function matching() { return cards.filter(card => !card.hidden); }
  function filter() {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    cards.forEach(card => {
      card.hidden = !(topic.value === 'all' || card.dataset.category === topic.value)
        || !(source.value === 'all' || card.dataset.source === source.value)
        || !words.every(word => card.querySelector('h3').textContent.toLocaleLowerCase().includes(word));
    });
    const visible = matching();
    count.textContent = `${visible.length} of ${cards.length} questions`;
    document.getElementById('no-questions').hidden = visible.length !== 0;
    pickButton.disabled = !visible.some(card => card.dataset.category !== 'context' || topic.value === 'context');
    pick.hidden = true;
  }
  search.addEventListener('input', filter);
  topic.addEventListener('change', filter);
  source.addEventListener('change', filter);
  document.getElementById('clear-filters').addEventListener('click', () => {
    search.value = ''; topic.value = 'all'; source.value = 'all'; filter();
  });
  pickButton.addEventListener('click', () => {
    let pool = matching().filter(card => card.dataset.category !== 'context' || topic.value === 'context');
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
  document.getElementById('question-controls').hidden = false;
  document.getElementById('bank-actions').hidden = false;
  filter();

  const form = document.getElementById('request-form');
  document.getElementById('request-builder').hidden = false;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const value = name => String(data.get(name) || '').trim();
    const body = `Hello Evergreen Dynamics,\n\nWe would like to arrange an FLL mock judging session.\n\nCoach: ${value('coach')}\nTeam: ${value('team')}\nPreferred dates, times, and time zone:\n${value('times')}\n\nFormat preference: ${value('format')}\nFocus: ${value('focus')}\nUpcoming event / feedback requests:\n${value('notes') || 'We can discuss this by email.'}\n\nPlease let us know what time and format you can arrange.\n\nThank you,\n${value('coach')}`;
    document.getElementById('draft-text').value = body;
    document.getElementById('open-email').href = `mailto:ftc30316@gmail.com?subject=${encodeURIComponent(`FLL mock judging request — ${value('team')}`)}&body=${encodeURIComponent(body)}`;
    document.getElementById('email-draft').hidden = false;
    document.getElementById('copy-status').textContent = '';
    document.getElementById('draft-text').focus();
  });
  document.getElementById('copy-email').addEventListener('click', async () => {
    const draft = document.getElementById('draft-text');
    try {
      await navigator.clipboard.writeText(draft.value);
      document.getElementById('copy-status').textContent = 'Request copied. Paste it into your email to Evergreen Dynamics.';
    } catch {
      draft.focus(); draft.select();
      document.getElementById('copy-status').textContent = 'Select and copy the highlighted request, then paste it into your email.';
    }
  });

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
