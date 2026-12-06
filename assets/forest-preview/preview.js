(() => {
  const hero = document.querySelector('.forest-hero');
  const journey = document.querySelector('.hero-journey');
  const history = document.querySelector('.competition-shelf');
  const readLayers = section => Array.from(section.querySelectorAll('[data-depth]'), element => ({
    element,
    depth: Number(element.dataset.depth),
  }));
  const forestLayers = readLayers(hero);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const smallScreen = window.matchMedia('(max-width: 680px)');
  const clamp = value => Math.min(Math.max(value, 0), 1);
  let frame = 0;
  document.documentElement.classList.add('has-forest-motion');

  function moveLayers(layers, progress, scale) {
    for (const {element, depth} of layers) {
      element.style.setProperty('--drift', (depth * progress * scale).toFixed(1) + 'px');
    }
  }

  function draw() {
    frame = 0;
    if (reduceMotion.matches) return;

    const heroBounds = hero.getBoundingClientRect();
    const journeyBounds = journey.getBoundingClientRect();
    const historyBounds = history?.getBoundingClientRect();
    const viewport = window.innerHeight;
    const travel = journeyBounds.height - heroBounds.height;
    const forestProgress = clamp(-journeyBounds.top / (travel + heroBounds.height * .24));
    const depthProgress = forestProgress * (2 - forestProgress);
    const scale = smallScreen.matches ? .52 : 1;

    moveLayers(forestLayers, depthProgress, scale);
    hero.style.setProperty('--photo-zoom', (1 + depthProgress * (smallScreen.matches ? .065 : .12)).toFixed(3));
    hero.style.setProperty('--copy-drift', (-forestProgress * 54 * scale).toFixed(1) + 'px');
    hero.style.setProperty('--copy-opacity', (1 - clamp((forestProgress - .22) / .78) * .55).toFixed(3));
    hero.style.setProperty('--mist-opacity', (.22 + depthProgress * .54).toFixed(3));
    hero.style.setProperty('--foreground-opacity', clamp((forestProgress - .08) * 1.35).toFixed(3));
    hero.style.setProperty('--dust-opacity', (.45 + depthProgress * .35).toFixed(3));
    hero.style.setProperty('--forest-current-offset', (-forestProgress * .84).toFixed(3));
    if (historyBounds) {
      const historyProgress = clamp((viewport - historyBounds.top) / (historyBounds.height + viewport));
      history.style.setProperty('--shelf-current', (-historyProgress * 1.3).toFixed(3));
    }
  }

  function queueDraw() {
    if (!frame && !reduceMotion.matches) frame = window.requestAnimationFrame(draw);
  }

  window.addEventListener('scroll', queueDraw, {passive: true});
  window.addEventListener('resize', queueDraw);
  window.addEventListener('pageshow', queueDraw);
  reduceMotion.addEventListener('change', queueDraw);
  queueDraw();
})();
