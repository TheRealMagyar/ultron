'use client';
import { useEffect, useRef } from 'react';
import { createGlobe, type Globe, type Horizon, type PlanetName } from './planet';

// The background from the desktop app (src/sky.js): nebula, stars and the planet. Here it is a still picture.
const NEBULAE = [
  [0.78, 0.05, 0.5, 'rgba(118, 58, 190, 0.42)'],
  [0.55, 0, 0.38, 'rgba(28, 110, 190, 0.34)'],
  [0.98, 0.42, 0.36, 'rgba(214, 62, 140, 0.22)'],
  [0.1, 0.95, 0.4, 'rgba(20, 90, 140, 0.3)'],
] as const;

const SURFACES = {
  earth: { rim: '150, 225, 255', glow: '90, 170, 255', body: ['#1d4a86', '#0a1c3e'] },
  mars: { rim: '255, 190, 150', glow: '255, 120, 70', body: ['#9a4526', '#2e130c'] },
} as const;

type Star = { x: number; y: number; size: number; color: string; alpha: number };

function prepare(canvas: HTMLCanvasElement) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  return g;
}

function horizon(width: number, height: number): Horizon {
  const radius = Math.max(height * 0.8, width * 0.46);
  return { x: width * 0.7, y: height * 0.66 + radius, radius };
}

function drawSpace(g: CanvasRenderingContext2D, width: number, height: number, extra: boolean) {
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

function drawSimplePlanet(g: CanvasRenderingContext2D, width: number, height: number, planet: PlanetName) {
  const { x, y, radius } = horizon(width, height);
  const { rim, glow, body } = SURFACES[planet];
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

function createStars(width: number, height: number, extra: boolean): Star[] {
  // A fixed seed keeps the stars in the same places.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const count = Math.min(900, Math.max(60, Math.round((width * height) / (extra ? 7000 : 3200))));
  return Array.from({ length: count }, () => {
    const kind = random();
    const alpha = 0.25 + random() * 0.7;
    const x = random() * width;
    const y = random() * height;
    const size = kind > 0.96 ? 1.5 : 0.35 + random() * 0.6;
    const color = kind > 0.9 ? '#ffd9b0' : kind > 0.75 ? '#a9d8ff' : '#fff';
    return { x, y, size, color, alpha };
  });
}

function drawStars(g: CanvasRenderingContext2D, stars: Star[], width: number, height: number) {
  g.clearRect(0, 0, width, height);
  for (const star of stars) {
    g.globalAlpha = star.alpha * 0.8;
    g.fillStyle = star.color;
    g.beginPath();
    g.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function Sky({ theme, planet }: { theme: 'dark' | 'extra'; planet: PlanetName }) {
  const space = useRef<HTMLCanvasElement>(null);
  const starfield = useRef<HTMLCanvasElement>(null);
  const globeCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const [back, front, ball] = [space.current!, starfield.current!, globeCanvas.current!];
    const extra = theme === 'extra';
    let globe: Globe | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let closed = false;

    const build = () => {
      const { clientWidth: width, clientHeight: height } = back;
      if (!width || !height) return;
      const ground = prepare(back);
      drawSpace(ground, width, height, extra);
      if (!globe) drawSimplePlanet(ground, width, height, planet);
      drawStars(prepare(front), createStars(width, height, extra), width, height);
      globe?.render(horizon(width, height), extra ? 0.62 : 0.8);
    };
    const resized = () => {
      clearTimeout(timer);
      timer = setTimeout(build, 120);
    };
    // If the graphics card loses the pictures, the simple planet remains.
    const lost = () => {
      globe = null;
      if (!closed) build();
    };

    build();
    window.addEventListener('resize', resized);
    ball.addEventListener('webglcontextlost', lost);
    createGlobe(ball, planet)
      .then((created) => {
        if (closed) created?.destroy();
        else if (created) {
          globe = created;
          build();
        }
      })
      .catch((error: unknown) => console.error('The picture of the planet could not be loaded:', error));
    return () => {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener('resize', resized);
      ball.removeEventListener('webglcontextlost', lost);
      globe?.destroy();
    };
  }, [theme, planet]);

  // A new planet or mode needs a new canvas, because a closed WebGL context cannot be restarted.
  const key = `${theme}-${planet}`;
  return (
    <div aria-hidden="true">
      <canvas ref={space} className="sky" />
      <canvas ref={starfield} className="sky" />
      <canvas key={key} ref={globeCanvas} className="sky" />
    </div>
  );
}
