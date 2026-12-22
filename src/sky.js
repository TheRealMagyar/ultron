// Background: nebula, slowly floating stars and the planet. The small samples in the Settings are still pictures.
const sky = (() => {
  const NEBULAE = [
    [0.78, 0.05, 0.5, 'rgba(118, 58, 190, 0.42)'],
    [0.55, 0, 0.38, 'rgba(28, 110, 190, 0.34)'],
    [0.98, 0.42, 0.36, 'rgba(214, 62, 140, 0.22)'],
    [0.1, 0.95, 0.4, 'rgba(20, 90, 140, 0.3)'],
  ];

  const SURFACES = {
    earth: { rim: '150, 225, 255', glow: '90, 170, 255', body: ['#1d4a86', '#0a1c3e'] },
    mars: { rim: '255, 190, 150', glow: '255, 120, 70', body: ['#9a4526', '#2e130c'] },
  };
  const FRAME_MS = 33;

  // With a fixed seed, the stars are always in the same place.
  function randomizer() {
    let seed = 7;
    return () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  function prepare(canvas) {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    return g;
  }

  function horizon(width, height) {
    const radius = Math.max(height * 0.8, width * 0.46);
    return { x: width * 0.7, y: height * 0.66 + radius, radius };
  }

  function drawSpace(g, width, height, extra) {
    g.fillStyle = extra ? '#000' : '#080d22';
    g.fillRect(0, 0, width, height);
    if (extra) return;
    for (const [x, y, size, color] of NEBULAE) {
      const cloud = g.createRadialGradient(x * width, y * height, 0, x * width, y * height, size * width);
      cloud.addColorStop(0, color);
      cloud.addColorStop(1, 'transparent');
      g.fillStyle = cloud;
      g.fillRect(0, 0, width, height);
    }
  }

  function createStars(width, height, extra) {
    const random = randomizer();
    const count = Math.min(900, Math.max(60, Math.round((width * height) / (extra ? 7000 : 3200))));
    return Array.from({ length: count }, () => {
      const kind = random();
      const alpha = 0.25 + random() * 0.7;
      const x = random() * width;
      const y = random() * height;
      const size = kind > 0.96 ? 1.5 : 0.35 + random() * 0.6;
      const color = kind > 0.9 ? '#ffd9b0' : kind > 0.75 ? '#a9d8ff' : '#fff';
      // A larger star looks closer, so it floats faster.
      return { x, y, size, color, alpha, speed: 1.5 + size * 5, phase: random() * Math.PI * 2 };
    });
  }

  function drawStars(g, stars, width, height, seconds) {
    for (const star of stars) {
      const x = (star.x + seconds * star.speed) % width;
      const y = (star.y + seconds * star.speed * 0.22) % height;
      g.globalAlpha = star.alpha * (0.78 + 0.22 * Math.sin(seconds * 1.3 + star.phase));
      g.fillStyle = star.color;
      g.beginPath();
      g.arc(x, y, star.size, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawSimplePlanet(g, width, height) {
    const { x, y, radius } = horizon(width, height);
    const { rim, glow, body } = SURFACES[theme.current.planet];
    const halo = g.createRadialGradient(x, y, radius * 0.97, x, y, radius * 1.13);
    halo.addColorStop(0, `rgba(${glow}, 0.5)`);
    halo.addColorStop(0.25, `rgba(${glow}, 0.18)`);
    halo.addColorStop(1, 'transparent');
    g.fillStyle = halo;
    g.fillRect(0, 0, width, height);
    const surface = g.createLinearGradient(0, y - radius, 0, height);
    surface.addColorStop(0, body[0]);
    surface.addColorStop(1, body[1]);
    g.fillStyle = surface;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(${rim}, 0.8)`;
    g.lineWidth = 1.2;
    g.stroke();
  }

  function draw(canvas, mode) {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const g = prepare(canvas);
    drawSpace(g, width, height, mode === 'extra');
    drawStars(g, createStars(width, height, mode === 'extra'), width, height, 0);
    drawSimplePlanet(g, width, height);
  }

  const space = document.getElementById('sky');
  const starfield = document.getElementById('stars');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scene = null;
  let lastFrame = 0;
  let timer = null;

  function build() {
    const { clientWidth: width, clientHeight: height } = space;
    if (!width || !height) return;
    const extra = theme.current.mode === 'extra';
    drawSpace(prepare(space), width, height, extra);
    scene = { width, height, extra, g: prepare(starfield), stars: createStars(width, height, extra) };
    paint(performance.now());
  }

  function paint(now) {
    if (!scene) return;
    const { width, height, extra, g, stars } = scene;
    const seconds = still.matches ? 0 : now / 1000;
    g.clearRect(0, 0, width, height);
    drawStars(g, stars, width, height, seconds);
    if (!planet.render(seconds, horizon(width, height), extra ? 0.62 : 0.8)) drawSimplePlanet(g, width, height);
  }

  // 30 frames per second are enough for the slow motion, and are easy on the machine.
  function tick(now) {
    // On the home page the black hole covers this picture.
    const covered = document.body.classList.contains('in-space');
    if (!covered && !still.matches && now - lastFrame >= (planet.isSlow() ? 1000 : FRAME_MS - 4)) {
      lastFrame = now;
      paint(now);
    }
    requestAnimationFrame(tick);
  }

  function refresh() {
    build();
    planet
      .show(theme.current.planet)
      .then(() => paint(performance.now()))
      .catch((error) => console.error('The image of the planet could not be loaded:', error));
  }

  window.addEventListener('themechange', refresh);
  still.addEventListener('change', build);
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(build, 120);
  });
  refresh();
  requestAnimationFrame(tick);

  return { draw };
})();
