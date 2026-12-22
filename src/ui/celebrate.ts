// The break-even burst: the revenue figure pops, a ring and confetti leave it. Never takes a tap; gone in under 2.5s.
const COLORS = ['--accent', '--cash', '--positive', '--qris', '--card', '--ewallet'];
/** Air drag (1/s) and the speed the paper settles to when falling (px/s). */
const DRAG = 3;
const FALL = 170;
const PIECES = 70;

/** Paper strips, dots, triangles and curled streamers, each drawn around 0,0. */
const SHAPES: ((ctx: CanvasRenderingContext2D) => void)[] = [
  (ctx) => ctx.rect(-3.5, -6.5, 7, 13),
  (ctx) => ctx.arc(0, 0, 4, 0, Math.PI * 2),
  (ctx) => {
    ctx.moveTo(0, -5);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
  },
  (ctx) => {
    // A curl: a wavy ribbon, 3px wide and 24px long.
    ctx.moveTo(-1.5, -12);
    for (let y = -12; y <= 12; y += 3) ctx.lineTo(Math.sin(y / 3) * 3 + 1.5, y);
    for (let y = 12; y >= -12; y -= 3) ctx.lineTo(Math.sin(y / 3) * 3 - 1.5, y);
  },
  (ctx) => ctx.rect(-4.5, -3, 9, 6),
];

/** All the paper on one canvas: one layer, however many pieces. */
export function confetti(x: number, y: number) {
  const canvas = document.createElement('canvas');
  canvas.className = 'burst-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();

  const styles = getComputedStyle(document.documentElement);
  const random = (from: number, to: number) => from + Math.random() * (to - from);
  const pieces = Array.from({ length: PIECES }, (_, i) => ({
    color: styles.getPropertyValue(COLORS[i % COLORS.length]),
    shape: SHAPES[i % SHAPES.length],
    vx: random(-430, 430),
    vy: random(-520, 120),
    spin: random(-6, 6),
    flip: random(6, 14),
    swing: random(6, 20),
    rate: random(5, 9),
    phase: random(0, Math.PI * 2),
    life: random(1.6, 2.3),
  }));

  const started = performance.now();
  const frame = (now: number) => {
    const t = Math.max(0, now - started) / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const slowed = (1 - Math.exp(-DRAG * t)) / DRAG;
    let alive = false;
    for (const piece of pieces) {
      const part = t / piece.life;
      if (part >= 1) continue;
      alive = true;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.translate(x + piece.vx * slowed + piece.swing * part * Math.sin(piece.rate * t + piece.phase), y + FALL * t + (piece.vy - FALL) * slowed);
      ctx.rotate(piece.spin * t);
      // Tumbling: the paper shows its face, then its edge.
      ctx.scale(Math.cos(piece.flip * t + piece.phase), 1);
      ctx.globalAlpha = Math.min(1, (1 - part) * 4);
      ctx.fillStyle = piece.color;
      ctx.beginPath();
      piece.shape(ctx);
      ctx.fill();
    }
    if (alive) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export function celebrateBreakEven() {
  // Reduced motion: the toast says it on its own.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const figure = document.querySelector<HTMLElement>('.hero .hero-figure');
  if (!figure) return;
  // The text, not the element: the element spans the whole header.
  const text = document.createRange();
  text.selectNodeContents(figure);
  const box = text.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  // Grows rightwards from its left edge, and only as far as the screen has room.
  const grow = Math.max(1, Math.min(1.2, (window.innerWidth - box.left - 8) / box.width));
  const transformOrigin = 'left center';
  figure.animate([{ scale: 1, transformOrigin }, { scale: grow, color: 'var(--positive)', transformOrigin, offset: 0.3 }, { scale: 1, transformOrigin }], 900);

  const ring = document.createElement('div');
  ring.className = 'burst-ring';
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  document.body.append(ring);
  ring.animate([{ scale: 1 }, { scale: 3.4, opacity: 0 }], { duration: 800, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }).onfinish = () => ring.remove();

  confetti(x, y);
}
