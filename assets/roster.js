const studentRoster = document.getElementById('student-roster');
const students = [...studentRoster.querySelectorAll('.person')];
const rosterFilters = [...document.querySelectorAll('.roster-stats button')];
const rosterResult = document.querySelector('.roster-result');

rosterFilters.forEach(filter => {
  filter.addEventListener('click', () => {
    const area = filter.dataset.filter;
    rosterFilters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));

    let shown = 0;
    students.forEach(student => {
      const matches = area === 'all' || student.querySelector(`[data-area="${area}"]`) !== null;
      student.hidden = !matches;
      if (matches) shown += 1;
    });

    const label = filter.querySelector('span').textContent;
    rosterResult.textContent = area === 'all' ? `Showing all ${shown} students` : `Showing ${shown} students · ${label}`;
  });
});
