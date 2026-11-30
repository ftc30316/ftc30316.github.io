(() => {
  const home = document.querySelector('.hive-home');
  const pause = document.querySelector('.bee-motion');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (home && pause) {
    home.classList.add('bee-ready');
    const syncPreference = () => { pause.hidden = preference.matches; };
    syncPreference();
    preference.addEventListener('change', syncPreference);
    pause.addEventListener('click', () => {
      const paused = home.classList.toggle('bee-paused');
      pause.setAttribute('aria-pressed', String(paused));
      pause.setAttribute('aria-label', paused ? 'Resume decorative bee animation' : 'Pause decorative bee animation');
      pause.textContent = paused ? 'Let it buzz' : 'Pause bee';
    });
  }

  // Keep a time-sensitive homepage feature useful after the listed event date.
  const buzz = document.querySelector('[data-buzz-review-after]');
  if (buzz && Date.now() >= Date.parse(buzz.dataset.buzzReviewAfter)) {
    buzz.querySelector('[data-buzz-title]').textContent = 'Follow our BIOBUZZ journey.';
    buzz.querySelector('[data-buzz-copy]').textContent = 'Meet the robot, explore our competition results, and follow the next chapter of our season. There’s always something new taking shape in the hive.';
    buzz.querySelector('.buzz-date').innerHTML = '<span>Our season</span><strong>2026–27</strong><span>BIOBUZZ</span>';
    buzz.querySelector('.buzz-date').classList.add('buzz-season');
  }
})();
