// Megjelenés: sötét vagy extra sötét mód, kiemelőszín és bolygó, a választás a gépen marad meg.
const theme = (() => {
  const KEY = 'home-server-appearance';
  const MODES = ['dark', 'extra'];
  const PLANETS = ['earth', 'mars'];
  const ACCENTS = { ice: '#74e4ff', violet: '#b69cff', pink: '#ff86b8', amber: '#ffb27a' };
  const current = { mode: 'dark', accent: 'ice', planet: 'earth' };

  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    if (MODES.includes(saved.mode)) current.mode = saved.mode;
    if (Object.hasOwn(ACCENTS, saved.accent)) current.accent = saved.accent;
    if (PLANETS.includes(saved.planet)) current.planet = saved.planet;
  } catch {
    // Sérült beállításnál marad az alapértelmezés.
  }

  function apply() {
    document.documentElement.dataset.theme = current.mode;
    document.documentElement.style.setProperty('--accent', ACCENTS[current.accent]);
  }

  function set(change) {
    Object.assign(current, change);
    localStorage.setItem(KEY, JSON.stringify(current));
    apply();
    window.dispatchEvent(new Event('themechange'));
  }

  apply();
  return { current, set };
})();
