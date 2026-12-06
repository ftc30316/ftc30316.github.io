const siteFile = path => new URL('../' + path, import.meta.url).href;

const linkGroups = [
  ['Team', [
    ['About', siteFile('about.html')],
    ['Members', siteFile('members.html')],
    ['Coaches &amp; mentors', siteFile('mentors.html')],
    ['Community', siteFile('community.html')],
    ['FLL roots', siteFile('history.html')],
  ]],
  ['Robotics', [
    ['Robots', siteFile('robot.html')],
    ['Seasons', siteFile('seasons.html')],
    ['Blog', siteFile('blog.html')],
    ['Toolbox', siteFile('tools.html')],
  ]],
  ['Connect', [
    ['Our sponsors', siteFile('sponsors.html#our-sponsors')],
    ['Sponsor us', siteFile('sponsor-us.html')],
    ['Instagram', 'https://www.instagram.com/evergreendynamics/'],
    ['FTCScout', 'https://ftcscout.org/teams/30316'],
    ['Agnesi League Hub', siteFile('agnesi_hub.html')],
  ]],
];

const navigation = linkGroups.map(([label, links]) => `
  <div class="ef-group">
    <p class="ef-label">${label}</p>
    <ul role="list">
      ${links.map(([text, url]) => `<li><a href="${url}">${text}</a></li>`).join('')}
    </ul>
  </div>`).join('');

export function renderEvergreenFooter(footer, { backToTop = true } = {}) {
  const note = footer.querySelector('[data-footer-note]');
  footer.innerHTML = `
    <div class="ef-wrap">
      <div class="ef-main">
        <div class="ef-identity">
          <a href="${siteFile('index.html')}" class="ef-brand">
            <img src="${siteFile('assets/forest-preview/team-mark.webp')}" width="42" height="42" loading="lazy" alt="">
            <span>Evergreen Dynamics</span>
          </a>
          <p>FTC Team 30316<br>Richland, Washington</p>
        </div>
        <nav class="ef-nav" aria-label="Footer navigation">${navigation}</nav>
      </div>
      <div class="ef-meta">
        <span>© ${new Date().getFullYear()} Evergreen Dynamics</span>
        ${backToTop ? `<a href="#top">Back to top <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 13V3m-4 4 4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : ''}
      </div>
    </div>`;
  if (note) footer.querySelector('.ef-identity').append(note);
}

document.querySelectorAll('footer[data-evergreen-footer]').forEach(footer => renderEvergreenFooter(footer));
