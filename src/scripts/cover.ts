// Image de projet tramée en deux couleurs, qui se découvre en couleur
import type { DitheredDetail } from './dither';
import { bayer8, INK } from './dither';

const DOT = 2; // taille d'un point de trame, en pixels CSS
const REVEAL_MS = 350;
const DARK = 0xff0a0a0a; // #0a0a0a (ABGR)

export interface Cover {
  readonly shown: number; // part de l'image en couleur, de 0 à 1
  reveal(on: boolean): void;
}

// - hover : couleur au survol, ou au milieu de l'écran sur un appareil tactile
// - main : couleur dès l'affichage (haut d'une fiche projet)
// - manual : piloté par le code appelant
type Mode = 'hover' | 'main' | 'manual';

const covers = new WeakMap<HTMLElement, Cover>();
export const getCover = (root: HTMLElement) => covers.get(root);

export function setupCover(root: HTMLElement, mode: Mode, shown = 0) {
  const img = root.querySelector('img')!;
  const canvas = root.querySelector('canvas')!;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    img.style.opacity = '1';
    return;
  }

  const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dithered = new Uint32Array(0);
  let target = shown;
  let running = false;

  // Convertit l'image en deux couleurs, à la taille exacte de l'affichage
  function dither() {
    const { width: cssWidth, height: cssHeight } = root.getBoundingClientRect();
    if (!cssWidth || !img.naturalWidth) return;
    // Un nombre entier de pixels physiques par point, sinon la trame paraît irrégulière
    const dot = Math.max(1, Math.round(DOT * devicePixelRatio)) / devicePixelRatio;
    canvas.width = Math.ceil(cssWidth / dot);
    canvas.height = Math.ceil(cssHeight / dot);
    canvas.style.width = `${canvas.width * dot}px`;
    canvas.style.height = `${canvas.height * dot}px`;

    ctx!.imageSmoothingQuality = 'high';
    ctx!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data } = ctx!.getImageData(0, 0, canvas.width, canvas.height);
    dithered = new Uint32Array(canvas.width * canvas.height);
    for (let i = 0; i < dithered.length; i++) {
      const light = (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255;
      dithered[i] = light * 0.88 > bayer(i) ? INK : DARK;
    }
    draw();
    img.style.opacity = '1';
    // La forme de l'accueil se sert de cette trame (voir DitherVisual.astro)
    const detail: DitheredDetail = { pixels: dithered, width: canvas.width };
    root.dataset.ready = '';
    root.dispatchEvent(new CustomEvent('dithered', { bubbles: true, detail }));
  }

  function bayer(i: number) {
    return bayer8(i % canvas.width, Math.floor(i / canvas.width));
  }

  // Les points déjà découverts deviennent transparents et laissent voir l'image en dessous
  function draw() {
    const frame = ctx!.createImageData(canvas.width, canvas.height);
    const pixels = new Uint32Array(frame.data.buffer);
    for (let i = 0; i < pixels.length; i++) pixels[i] = bayer(i) < shown ? 0 : dithered[i];
    ctx!.putImageData(frame, 0, 0);
  }

  function reveal(on: boolean) {
    target = on ? 1 : 0;
    if (!dithered.length) {
      shown = target;
      return;
    }
    if (running) return;
    running = true;
    let last = performance.now();
    requestAnimationFrame(function step(now) {
      const delta = instant ? 1 : Math.max(0, now - last) / REVEAL_MS;
      last = now;
      shown = target > shown ? Math.min(target, shown + delta) : Math.max(target, shown - delta);
      draw();
      running = shown !== target;
      if (running) requestAnimationFrame(step);
    });
  }

  covers.set(root, {
    get shown() {
      return shown;
    },
    reveal,
  });
  img.addEventListener('load', dither);
  img.addEventListener('error', () => (img.style.opacity = '1'));
  new ResizeObserver(() => img.complete && dither()).observe(root);

  if (mode === 'manual') return;
  if (mode === 'main') {
    // Pendant la transition, c'est elle qui lance la couleur (voir DitherTransition.astro)
    if (!root.dataset.landing) root.addEventListener('dithered', () => reveal(true), { once: true });
    return;
  }
  if (window.matchMedia('(hover: hover)').matches) {
    const trigger = root.closest<HTMLElement>('[data-cover-trigger]') ?? root;
    trigger.addEventListener('mouseenter', () => reveal(true));
    trigger.addEventListener('mouseleave', () => reveal(false));
    trigger.addEventListener('focusin', () => reveal(true));
    trigger.addEventListener('focusout', () => reveal(false));
  } else {
    new IntersectionObserver(([entry]) => reveal(entry.isIntersecting), {
      rootMargin: '-45% 0px -45% 0px',
    }).observe(root);
  }
}
