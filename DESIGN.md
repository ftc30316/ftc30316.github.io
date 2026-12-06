# Evergreen Dynamics website design

The site should feel like a student engineering team from the Pacific Northwest. Real group and event photography establish the team’s identity. Forest contours, circuit traces, and original SVG illustrations connect the photography to the workshop and competition history.

## Visual language

- **Palette** — pine `#102B22` for strong backgrounds, cream `#F6F3E7` for reading surfaces, sage `#DCE9D8` for secondary surfaces, and mint `#B8DBBB` for accents on dark backgrounds. Use amber `#F6BC67` for Team 30316, selected calls to action, and award details.
- **Typography** — Outfit for the display and body type, with system fallbacks. Headings are bold and tightly spaced. Use uppercase for brief context labels and the team number. Keep body copy comfortably spaced and avoid placing small text over busy photo details.
- **Photography** — the real team photo leads the home page. Keep people recognizable and retain generous framing on small screens. Show robot photography and STEP-derived renders in engineering sections and on their season pages.
- **Surfaces** — use cream for articles and rosters, pine for intro and footer bands, and sage for transitions and grouped content. Keep cards simple, with modest corner radii and clear borders. Use faint SVG contours or circuit lines as background detail.
- **Navigation** — use the sage navigation bar with the single-line wordmark. Team links to About, Members, and Mentors. Robots links to the archive and the season builds. Sponsors contains Our sponsors and Sponsor us. Seasons, Blog, Community, and Toolbox are direct links. The Blog uses a compact cream masthead with small sage SVG line art and a dated Workshop feed. The former Workshop landing page redirects to the Blog.
- **Footer** — use the shared Evergreen Dynamics footer in `assets/evergreen-footer.js` and `assets/evergreen-footer.css`. Keep links grouped and readable, with a soft background change on hover and a visible keyboard focus outline.

## Layout and motion

The home hero uses a wide team photo, the team number and name, two primary actions, two supporting links, and compact season facts. Original SVG fir layers move at different speeds, while mist and amber traces lead into the cream content area. Competition History uses a compact trophy shelf with a dated FTCScout snapshot and direct links to season results. Use amber for Inspire and sage for Connect.

Keep scroll-linked motion optional. Provide a readable static layout without JavaScript and honor the operating system’s reduced-motion setting. On interior pages, use quiet contour art and familiar reading layouts. Tools use the palette and typography while keeping their working controls, contrast, and field colors.

## Files and editing

- `test.html` is the local reference for the forest scene and its transitions.
- `assets/evergreen-ui.css` contains shared palette and surface treatments.
- `assets/evergreen-nav.css` and `assets/evergreen-nav.js` provide the shared header styles and menu behavior. The static header links remain available without JavaScript.
- `assets/forest-preview/hero.css` and `assets/forest-preview/preview.js` provide the forest opening shared by the home and preview pages.
- `members.html` is the student roster. `mentors.html` contains the coach and mentor profiles. Edit individual profiles in those pages and keep the overview in `about.html`.
