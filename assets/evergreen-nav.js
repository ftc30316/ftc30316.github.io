(() => {
  const header = document.querySelector('evergreen-navbar');
  if (!header) return;

  const siteRoot = new URL('../', document.currentScript.src);
  const siteFile = path => new URL(path, siteRoot).href;
  header.innerHTML = `
    <div class="header-row">
      <a class="evergreen-brand" href="${siteFile('index.html')}" aria-label="Evergreen Dynamics home">
        <img src="${siteFile('assets/forest-preview/team-mark.webp')}" alt="" width="44" height="44">
        <span>Evergreen Dynamics</span>
      </a>
      <button class="evergreen-menu-toggle" type="button" aria-expanded="false" aria-controls="evergreen-primary-nav">
        <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
          <path class="menu-open-mark" d="M3 5h14M3 10h14M3 15h14"/>
          <path class="menu-close-mark" d="m5 5 10 10m0-10-10 10"/>
        </svg>
        Menu
      </button>
      <nav class="primary-nav" id="evergreen-primary-nav" aria-label="Main navigation">
        <details class="nav-dropdown" name="evergreen-navigation">
          <summary>Team</summary>
          <ul>
            <li><a href="${siteFile('about.html')}">About</a></li>
            <li><a href="${siteFile('members.html')}">Members</a></li>
            <li><a href="${siteFile('mentors.html')}">Mentors</a></li>
          </ul>
        </details>
        <details class="nav-dropdown" name="evergreen-navigation">
          <summary>Robots</summary>
          <ul>
            <li><a href="${siteFile('robot.html')}">All robots</a></li>
            <li><a href="${siteFile('robot-decode.html')}">2025–26 robot</a></li>
            <li><a href="${siteFile('robot-biobuzz.html')}">2026–27 robot</a></li>
          </ul>
        </details>
        <a href="${siteFile('seasons.html')}">Seasons</a>
        <a href="${siteFile('blog.html')}">Blog</a>
        <a href="${siteFile('gallery.html')}">Gallery</a>
        <a href="${siteFile('community.html')}">Community</a>
        <details class="nav-dropdown" name="evergreen-navigation">
          <summary>Sponsors</summary>
          <ul>
            <li><a href="${siteFile('sponsors.html#our-sponsors')}">Our sponsors</a></li>
            <li><a href="${siteFile('sponsor-us.html')}">Sponsor us</a></li>
          </ul>
        </details>
        <a class="nav-toolbox" href="${siteFile('tools.html')}">Toolbox</a>
      </nav>
    </div>`;
  const navigation = header.querySelector('.primary-nav');
  const toggle = header.querySelector('.evergreen-menu-toggle');
  const compact = window.matchMedia('(max-width: 1024px)');

  const pagePath = url => url.pathname.replace(/\/index\.html$/, '/');
  const currentLink = [...header.querySelectorAll('a')].find(link => pagePath(link) === pagePath(location));
  currentLink?.setAttribute('aria-current', 'page');

  const openDropdown = () => navigation.querySelector('.nav-dropdown[open]');
  const closeDropdown = () => {
    const dropdown = openDropdown();
    if (dropdown) dropdown.open = false;
  };
  const setMenu = open => {
    header.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    navigation.inert = compact.matches && !open;
    if (!open) closeDropdown();
  };

  setMenu(false);
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') === 'false'));
  compact.addEventListener('change', () => setMenu(false));

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const dropdown = openDropdown();
    if (dropdown && (!dropdown.contains(event.target) || event.target.closest('a'))) closeDropdown();
    if (!header.contains(event.target) || navigation.contains(event.target.closest('a'))) setMenu(false);
  });

  header.addEventListener('focusout', event => {
    const dropdown = openDropdown();
    if (!compact.matches && event.relatedTarget && dropdown?.contains(event.target) && !dropdown.contains(event.relatedTarget)) closeDropdown();
    if (event.relatedTarget && !header.contains(event.relatedTarget) && compact.matches) setMenu(false);
  });

  header.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const dropdown = openDropdown();
      if (dropdown) {
        closeDropdown();
        dropdown.querySelector('summary').focus();
        event.preventDefault();
      } else if (compact.matches && header.classList.contains('menu-open')) {
        setMenu(false);
        toggle.focus();
        event.preventDefault();
      }
    }

    const summary = event.target.closest('.nav-dropdown summary');
    if (!summary || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const dropdown = summary.parentElement;
    const links = dropdown.querySelectorAll('a');
    const target = links[event.key === 'ArrowDown' ? 0 : links.length - 1];
    const focusLink = () => {
      if (dropdown.open && document.activeElement === summary) target?.focus();
    };
    if (dropdown.open) {
      focusLink();
    } else {
      dropdown.addEventListener('toggle', focusLink, { once: true });
      dropdown.open = true;
    }
  });
})();
