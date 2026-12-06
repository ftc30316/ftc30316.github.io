(() => {
  const root = document.getElementById('gallery');
  const tabs = document.getElementById('album-tabs');
  const dlg = document.getElementById('lightbox');
  const stage = dlg.querySelector('.lb-stage');
  const strip = dlg.querySelector('.lb-strip');
  const lbCount = dlg.querySelector('.lb-count');
  let album, shown = [], idx = 0, rafId = 0, lastW = 0;

  const gap = () => (innerWidth < 600 ? 4 : 8);
  const targetH = w => (w < 600 ? 130 : w < 1000 ? 190 : 240);

  // Justified layout: fill each row with photos until it reaches the container
  // width at the target height, then scale that row so it ends flush on both edges.
  // The final row keeps the target height (not stretched) so it never balloons.
  function layout(photos, width, target, g) {
    const rows = []; let row = [], sum = 0;
    for (const p of photos) {
      const r = p.w / p.h;
      row.push(p); sum += r;
      if (sum * target + g * (row.length - 1) >= width) {
        const h = (width - g * (row.length - 1)) / sum;
        // if adding this photo made the row too short, give it back for a better fit
        if (row.length > 1 && h < target * 0.72) {
          const last = row.pop(); sum -= last.w / last.h;
          rows.push({ items: row, h: (width - g * (row.length - 1)) / sum });
          row = [last]; sum = last.w / last.h; continue;
        }
        rows.push({ items: row, h }); row = []; sum = 0;
      }
    }
    if (row.length) rows.push({ items: row, h: Math.min(target, (width - g * (row.length - 1)) / sum), last: true });
    return rows;
  }

  // Rows are laid out up front (cheap math) but only added to the page in small
  // batches as the visitor scrolls near the bottom, so photos load on demand.
  let pending = [], built = 0;
  const sentinel = document.createElement('div');
  sentinel.className = 'g-sentinel';
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) more(); }, { rootMargin: '900px 0px' });

  // First visit only: hold the skeleton for a moment, then reveal the photos in a
  // short stagger. The skeleton tiles are the real tiles, so nothing shifts.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN_MS = calm ? 600 : 2000, MAX_MS = 6000, SWEEP_MS = 1900, SWEEP_H = 720;
  const bar = tabs.parentElement;
  let holding = false, firstBatch = null, rowTop = 0, timers = [];
  try { holding = !localStorage.getItem('gallery-seen'); } catch (e) { /* storage blocked: no hold */ }

  function reveal(a, delay) {
    a.style.setProperty('--d', delay + 'ms');
    a.classList.add('is-loaded');
    setTimeout(() => { a.classList.add('is-done'); a.style.removeProperty('--d'); }, delay + 700);
  }

  function release() {
    if (!holding) return;
    holding = false; timers.forEach(clearTimeout);
    try { localStorage.setItem('gallery-seen', '1'); } catch (e) { /* ignore */ }
    bar.classList.remove('is-holding'); root.removeAttribute('aria-busy');
    let n = 0;
    root.querySelectorAll('.g-item[data-ready]').forEach(a => reveal(a, calm ? 0 : Math.min(n++ * 55, 700)));
  }

  function startHold() {
    bar.classList.add('is-holding'); root.setAttribute('aria-busy', 'true');
    const min = new Promise(res => timers.push(setTimeout(res, MIN_MS)));
    const batch = new Promise(res => { firstBatch = res; });
    Promise.all([min, batch]).then(release);
    timers.push(setTimeout(release, MAX_MS));
  }

  function more() {
    const loads = [], g = gap(), sync = -(performance.now() % SWEEP_MS);
    root.style.setProperty('--gw', lastW + 'px');
    const frag = document.createDocumentFragment();
    for (let k = 0; k < 3 && pending.length; k++) {
      const r = pending.shift();
      const div = document.createElement('div');
      div.className = 'g-row';
      let x = 0;
      for (const p of r.items) {
        const a = document.createElement('button');
        a.type = 'button'; a.className = 'g-item';
        a.style.width = (p.w / p.h * r.h) + 'px'; a.style.height = r.h + 'px';
        a.style.setProperty('--x', x + 'px');
        a.style.setProperty('--y', (rowTop % SWEEP_H) + 'px');
        a.style.setProperty('--sync', sync + 'ms');
        a.style.setProperty('--wave', ((x / lastW + (rowTop % SWEEP_H) / SWEEP_H) * 450) + 'ms');
        x += p.w / p.h * r.h + g;
        a.dataset.i = built++;
        a.setAttribute('aria-label', `Open photo ${built} of ${shown.length}`);
        const img = new Image();
        img.src = `assets/gallery/${album.key}/${p.id}-t.webp`;
        img.width = p.w; img.height = p.h; img.alt = ''; img.decoding = 'async';
        loads.push(new Promise(res => {
          const done = () => {
            a.dataset.ready = '';
            if (!holding) reveal(a, 0);
            res();
          };
          if (img.complete) done(); else { img.onload = done; img.onerror = done; }
        }));
        a.append(img); div.append(a);
      }
      rowTop += r.h + g;
      frag.append(div);
    }
    sentinel.before(frag);
    if (firstBatch) { const ready = firstBatch; firstBatch = null; Promise.all(loads).then(ready); }
    if (!pending.length) io.disconnect();
    else { io.disconnect(); io.observe(sentinel); } // re-check if still in view
  }

  function render() {
    const width = root.clientWidth; if (!width) return;
    lastW = width;
    pending = layout(shown, width, targetH(width), gap());
    built = 0; rowTop = 0;
    root.replaceChildren(sentinel);
    io.disconnect(); io.observe(sentinel);
  }

  // Photo viewer. Each photo is its own slide: the (already cached) thumbnail sits
  // blurred underneath until the large file arrives, and slides crossfade.
  const STRIP_SIDE = 12;
  const thumbs = new Map();
  let opener = 0, closeTimer = 0, swiped = false, drag = null;
  const src = (p, size) => `assets/gallery/${album.key}/${p.id}-${size}.webp`;

  function fit(slide) {
    const w = +slide.dataset.w, h = +slide.dataset.h;
    const cs = getComputedStyle(stage);
    const maxW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const maxH = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const k = Math.max(0, Math.min(maxW / w, maxH / h));
    const frame = slide.firstChild;
    frame.style.width = w * k + 'px'; frame.style.height = h * k + 'px';
  }

  function paint(dir) {
    const p = shown[idx];
    const slide = document.createElement('div');
    slide.className = 'lb-slide';
    slide.dataset.w = p.w; slide.dataset.h = p.h;
    slide.style.setProperty('--from', dir * 48 + 'px');
    const frame = document.createElement('div');
    frame.className = 'lb-frame is-loading';
    const low = new Image(); low.className = 'lb-low'; low.alt = ''; low.src = src(p, 't');
    const full = new Image(); full.className = 'lb-full'; full.draggable = false;
    full.alt = `${album.title} photo ${idx + 1} of ${shown.length}`;
    full.onload = () => { frame.classList.remove('is-loading'); frame.classList.add('is-ready'); };
    full.onerror = () => {
      frame.classList.remove('is-loading');
      const msg = document.createElement('p'); msg.textContent = 'This photo could not load.';
      frame.append(msg); full.remove();
    };
    full.src = src(p, 'l');
    frame.append(low, full); slide.append(frame);
    stage.querySelectorAll('.lb-slide').forEach(old => {
      if (old.classList.contains('is-out')) { old.remove(); return; }
      old.style.setProperty('--to', dir * -48 + 'px');
      old.classList.add('is-out'); old.setAttribute('aria-hidden', 'true');
      setTimeout(() => old.remove(), 300);
    });
    stage.append(slide); fit(slide);
  }

  // Only the thumbnails around the current photo exist, so big albums stay light.
  function paintStrip() {
    const keep = new Map(), items = [];
    for (let i = idx - STRIP_SIDE; i <= idx + STRIP_SIDE; i++) {
      if (i < 0 || i >= shown.length) {
        const gapEl = document.createElement('span'); gapEl.className = 'lb-thumb is-empty'; items.push(gapEl); continue;
      }
      let b = thumbs.get(i);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button'; b.className = 'lb-thumb'; b.dataset.i = i;
        b.setAttribute('aria-label', `Photo ${i + 1}`);
        const img = new Image(); img.alt = ''; img.decoding = 'async'; img.src = src(shown[i], 't');
        b.append(img);
      }
      b.tabIndex = i === idx ? 0 : -1;
      if (i === idx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      keep.set(i, b); items.push(b);
    }
    const hadFocus = strip.contains(document.activeElement);
    thumbs.clear(); keep.forEach((v, k) => thumbs.set(k, v));
    strip.replaceChildren(...items);
    if (hadFocus) thumbs.get(idx).focus({ preventScroll: true });
  }

  function show(i, dir = Math.sign(i - idx)) {
    idx = (i + shown.length) % shown.length;
    lbCount.textContent = `${idx + 1} / ${shown.length}`;
    paint(dir); paintStrip();
    for (const step of [1, -1]) new Image().src = src(shown[(idx + step + shown.length) % shown.length], 'l');
  }
  const prev = () => show(idx - 1, -1);
  const next = () => show(idx + 1, 1);

  function openViewer(i) {
    opener = i; idx = i;
    const bar = innerWidth - document.documentElement.clientWidth;
    // keep the page the same width while scrolling is locked, so the grid does not re-flow
    document.body.style.paddingRight = bar ? bar + 'px' : '';
    document.documentElement.classList.add('lb-lock');
    dlg.classList.remove('is-closing');
    thumbs.clear(); strip.replaceChildren(); stage.replaceChildren();
    dlg.showModal(); dlg.focus();
    show(i, 0);
  }

  function closeViewer() {
    if (!dlg.open || closeTimer) return;
    dlg.classList.add('is-closing');
    closeTimer = setTimeout(() => dlg.close(), calm ? 0 : 180);
  }

  dlg.addEventListener('close', () => {
    clearTimeout(closeTimer); closeTimer = 0;
    dlg.classList.remove('is-closing');
    document.documentElement.classList.remove('lb-lock');
    document.body.style.paddingRight = '';
    stage.replaceChildren();
    // the grid may have been rebuilt (rotation, resize) while the viewer was open
    while (built <= opener && pending.length) more();
    const tile = root.querySelector(`.g-item[data-i="${opener}"]`);
    if (tile) tile.focus();
  });
  dlg.addEventListener('cancel', e => { e.preventDefault(); closeViewer(); });

  function setAlbum(a) {
    if (album) release(); // switching albums never waits
    album = a; shown = a.photos;
    tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.key === a.key));
    document.getElementById('album-count').textContent = `${shown.length} photos`;
    history.replaceState(null, '', '#' + a.key);
    render();
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('.g-item'); if (!b || holding) return;
    openViewer(+b.dataset.i);
  });
  dlg.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    const t = e.target;
    const thumb = t.closest('button.lb-thumb');
    if (t.closest('.lb-prev')) prev();
    else if (t.closest('.lb-next')) next();
    else if (t.closest('.lb-close')) closeViewer();
    else if (thumb) { if (+thumb.dataset.i !== idx) show(+thumb.dataset.i); }
    else if (t === dlg || t === stage || t === strip || t.matches('.lb-slide, .lb-thumb.is-empty')) closeViewer();
  });
  dlg.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const act = { ArrowLeft: prev, ArrowRight: next,
      Home: () => show(0), End: () => show(shown.length - 1) }[e.key];
    if (act) { e.preventDefault(); act(); }
  });

  // Swipe on touch: the photo follows the finger, then turns or springs back.
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, slide = drag.slide, moved = drag.moved;
    drag = null;
    slide.classList.remove('is-dragging'); slide.style.translate = '';
    if (!moved) return;
    swiped = true; setTimeout(() => { swiped = false; }, 50);
    if (e.type === 'pointerup' && Math.abs(dx) > 50) (dx < 0 ? next : prev)();
  }
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    if (!e.isPrimary) { // second finger: this is a pinch, not a swipe
      if (drag) { drag.slide.classList.remove('is-dragging'); drag.slide.style.translate = ''; drag = null; }
      return;
    }
    if (window.visualViewport && visualViewport.scale > 1.05) return; // panning a zoomed photo
    const slide = stage.querySelector('.lb-slide:not(.is-out)');
    if (slide) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slide, moved: false };
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true; drag.slide.classList.add('is-dragging');
    }
    if (drag.moved) drag.slide.style.translate = dx + 'px 0';
  });
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  new ResizeObserver(() => stage.querySelectorAll('.lb-slide').forEach(fit)).observe(stage);

  new ResizeObserver(() => {
    if (Math.abs(root.clientWidth - lastW) < 2) return;
    cancelAnimationFrame(rafId); rafId = requestAnimationFrame(render);
  }).observe(root);

  // Loaded as a script, not fetched, so the page also works when opened from disk.
  function start(m) {
    const albums = m.albums.filter(a => a.photos.length);
    root.removeAttribute('aria-busy');
    if (!albums.length) { root.innerHTML = '<p class="g-empty">Photos are coming soon.</p>'; return; }
    tabs.replaceChildren(...albums.map(a => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.key = a.key; b.role = 'tab'; b.textContent = a.title;
      b.addEventListener('click', () => setAlbum(a)); return b;
    }));
    if (holding) startHold();
    setAlbum(albums.find(a => '#' + a.key === location.hash) || albums[0]);
  }
  function fail() {
    root.removeAttribute('aria-busy');
    root.innerHTML = '<p class="g-empty">The gallery could not load. Please refresh the page.</p>';
  }
  const data = document.createElement('script');
  data.src = 'assets/gallery/manifest.js';
  data.onload = () => window.GALLERY_MANIFEST ? start(window.GALLERY_MANIFEST) : fail();
  data.onerror = fail;
  document.head.append(data);
})();
