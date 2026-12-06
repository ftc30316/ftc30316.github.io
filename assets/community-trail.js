const monthLinks = [...document.querySelectorAll('.timeline-index a')];
const trailEntries = [...document.querySelectorAll('.timeline-entry')];
const trailSegments = trailEntries.map(entry => entry.querySelector('.timeline-segment'));
const monthStarts = monthLinks.map(link => trailEntries.indexOf(document.querySelector(link.hash)));
let activeMonth = -1;
let updatePending = false;

function updateTrail() {
  updatePending = false;
  const readingLine = Math.min(220, window.innerHeight * .32);
  const segmentRects = trailSegments.map(segment => segment.getBoundingClientRect());
  const currentMonth = monthStarts.findLastIndex(index => segmentRects[index].top <= readingLine);

  if (activeMonth !== currentMonth) {
    monthLinks[activeMonth]?.removeAttribute('aria-current');
    monthLinks[currentMonth]?.setAttribute('aria-current', 'location');
    monthLinks.forEach((link, index) => link.toggleAttribute('data-passed', index < currentMonth));
    activeMonth = currentMonth;
  }

  segmentRects.forEach(({top, height}, index) => {
    const entry = trailEntries[index];
    const remaining = Math.max(0, Math.min(100, (top + height - readingLine) / height * 100));
    entry.style.setProperty('--trail-unfilled', `${remaining}%`);
    entry.toggleAttribute('data-reached', top + 40 <= readingLine);
  });
}

function scheduleTrailUpdate() {
  if (updatePending) return;
  updatePending = true;
  requestAnimationFrame(updateTrail);
}

window.addEventListener('scroll', scheduleTrailUpdate, {passive: true});
window.addEventListener('resize', scheduleTrailUpdate);
window.addEventListener('pageshow', scheduleTrailUpdate);
document.querySelectorAll('.timeline-more').forEach(gallery => gallery.addEventListener('toggle', scheduleTrailUpdate));
scheduleTrailUpdate();
