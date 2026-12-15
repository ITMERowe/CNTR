// The hands-on tour: practice data to play with, the steps, and the hint bubble that walks through them.
import { GENERAL } from './categories';
import { feedback } from './feedback';
import { t, type Key } from './i18n';
import { todayLiveSales } from './state';
import type { Currency, Product } from './types';
import { activeScreenId } from './ui/dom';

/** Set in sessionStorage just before the reload that starts the tour; a launch without it ends the tutorial. */
export const TOUR_SESSION_KEY = 'cntrTourRunning';

/** Two products priced for `currency`. `settings` (the stored JSON) carries over as is. */
export function practiceData(currency: Currency, settings?: string) {
  const unit = currency === 'IDR' ? 5000 : currency === 'JPY' ? 100 : 1;
  const products: Product[] = [
    { name: 'Sticker', price: 2 * unit, cost: unit, color: '#f76495', payments: ['Cash', 'QRIS'] },
    { name: 'Keychain', price: 5 * unit, cost: 2 * unit, color: '#4f6eff', payments: ['Cash', 'QRIS'] },
  ];
  // No type: both are in General, a Simple category.
  const values = new Map([
    ['cntrProducts', JSON.stringify(products)],
    ['cntrProductHistory', JSON.stringify(products)],
    ['cntrCategories', JSON.stringify([{ name: GENERAL, counting: 'simple', pricing: 'product' }])],
  ]);
  if (settings) values.set('cntrSettings', settings);
  return values;
}

// ---- Steps ----

export interface TourStep {
  id: string;
  /** What to point at; the first visible match. */
  target: string;
  /** "Do" step: moves on once this is true. Without it the step has a Next button. */
  done?: () => boolean;
}

const tile = (product: string, payment: string) => `.tile[data-product="${product}"] [data-payment="${payment}"][data-action="plus"]`;
const sold = (payment: string) => todayLiveSales().some((sale) => sale.product === 'Sticker' && sale.payment === payment);

export const TOUR_STEPS: TourStep[] = [
  { id: 'sell-cash', target: tile('Sticker', 'Cash'), done: () => sold('Cash') },
  { id: 'sell-qris', target: tile('Sticker', 'QRIS'), done: () => sold('QRIS') },
  { id: 'totals', target: '#stats' },
  { id: 'add-open', target: '#openProductEdit', done: () => activeScreenId() === 'productEditScreen' },
  { id: 'group', target: '.group:has(#editGroupToggle)' },
  // No target: the bubble sits mid-screen, so it never covers the Group switch above.
  { id: 'end', target: '#tourNoTarget' },
];

// ---- The hint bubble, on rails ----

const visible = (element: Element) => element.getClientRects().length > 0;
const GUARDED = ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu'];
let running = false;

/** True while the tour is on screen (Android back does nothing then). */
export const tourRunning = () => running;

/**
 * Walks through `steps`; `onEnd(true)` after the last one, `onEnd(false)` on Quit. Like a game tutorial it is on
 * rails: only the bubble and the step's target take taps, and the rest of the screen is dimmed.
 */
export function runTour(steps: TourStep[], onEnd: (finished: boolean) => void) {
  const dim = Object.assign(document.createElement('div'), { className: 'tour-dim' });
  const ring = Object.assign(document.createElement('div'), { className: 'tour-ring' });
  const bubble = Object.assign(document.createElement('div'), { className: 'tour-bubble' });
  bubble.setAttribute('role', 'dialog');
  bubble.setAttribute('aria-label', t('tutorial.label'));
  bubble.innerHTML =
    '<p class="tour-count"></p><p class="tour-text" aria-live="polite"></p>' +
    '<div class="tour-actions"><button type="button" class="btn btn-secondary" id="tourQuitBtn"></button><button type="button" class="btn btn-primary" id="tourNextBtn"></button></div>';
  const count = bubble.querySelector<HTMLElement>('.tour-count')!;
  const text = bubble.querySelector<HTMLElement>('.tour-text')!;
  const next = bubble.querySelector<HTMLButtonElement>('#tourNextBtn')!;
  const quit = bubble.querySelector<HTMLButtonElement>('#tourQuitBtn')!;
  quit.textContent = t('tutorial.quit');
  document.body.append(dim, ring, bubble);
  running = true;

  let index = 0;
  let missingSince = 0;
  const step = () => steps[index];
  const isDo = () => Boolean(step().done);
  const target = () => [...document.querySelectorAll(step().target)].find(visible);

  const tappable = (node: Element) => bubble.contains(node) || Boolean(node.closest(step().target));
  /** Swallows any tap that is not on the bubble or the step's target, before the app sees it. */
  function guard(event: Event) {
    if (event.target instanceof Element && tappable(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  let placed = '';
  /** Runs every frame, so the hole follows a scroll; it only writes styles when something moved.
   * No transition on the ring or the hole: a step's highlight appears in place. */
  function place() {
    const found = target();
    const rect = found?.getBoundingClientRect();
    const where = rect ? `${rect.top},${rect.left},${rect.width},${rect.height},${bubble.offsetHeight},${innerHeight},${innerWidth}` : 'full';
    if (where === placed) return;
    placed = where;
    ring.classList.toggle('tour-ring-full', !rect);
    if (!rect) {
      // Nothing to point at (the target is missing): dim+blur everything (no clip-path hole) and show the bubble mid-screen.
      dim.style.clipPath = '';
      Object.assign(bubble.style, { top: '50%', transform: 'translateY(-50%)' });
      return;
    }
    // 4px around the target, but kept on screen.
    const [l, t] = [Math.max(2, rect.left - 4), Math.max(2, rect.top - 4)];
    const [r, b] = [Math.min(innerWidth - 2, rect.right + 4), Math.min(innerHeight - 2, rect.bottom + 4)];
    // The ring and the hole follow the target's own rounded corners (plus the 4px gap).
    // A square corner still gets the smallest radius: the ring never shows a sharp box.
    const css = getComputedStyle(found!);
    const max = Math.min(r - l, b - t) / 2;
    const min = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--r-sm'));
    const [tl, tr, br, bl] = [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius].map(
      (v) => Math.min(max, (parseFloat(v) || min) + 4),
    );
    dim.style.clipPath =
      `path(evenodd, 'M0 0H${innerWidth}V${innerHeight}H0Z M${l + tl} ${t}H${r - tr}A${tr} ${tr} 0 0 1 ${r} ${t + tr}V${b - br}` +
      `A${br} ${br} 0 0 1 ${r - br} ${b}H${l + bl}A${bl} ${bl} 0 0 1 ${l} ${b - bl}V${t + tl}A${tl} ${tl} 0 0 1 ${l + tl} ${t}Z')`;
    Object.assign(ring.style, {
      transform: `translate(${l}px, ${t}px)`,
      width: `${r - l}px`,
      height: `${b - t}px`,
      borderRadius: `${tl}px ${tr}px ${br}px ${bl}px`,
    });
    bubble.style.transform = '';
    // The bubble goes on whichever side of the target has more room, but never under the status bar, a camera
    // cutout or the gesture bar (the safe-area insets): a target taller than the room left makes it overlap instead.
    const height = bubble.offsetHeight;
    const y = rect.top > innerHeight - rect.bottom ? rect.top - 12 - height : rect.bottom + 12;
    bubble.style.top = `max(calc(env(safe-area-inset-top) + 12px), min(${y}px, calc(${innerHeight - height - 12}px - env(safe-area-inset-bottom))))`;
  }

  function updateNext() {
    // "Do" steps have no Skip: only if their target cannot be found for 2 s (something unexpected is in the way).
    const stuck = isDo() && missingSince > 0 && Date.now() - missingSince > 2000;
    next.hidden = isDo() && !stuck;
    next.textContent = index === steps.length - 1 ? t('tutorial.finish') : stuck ? t('skip') : t('next');
  }

  function show(i: number) {
    index = i;
    missingSince = 0;
    bubble.dataset.step = step().id;
    count.textContent = t('tutorial.count', { n: i + 1, total: steps.length });
    text.textContent = t(`tutorial.${step().id}` as Key);
    quit.hidden = i === steps.length - 1; // the last step only has Finish
    updateNext();
    target()?.scrollIntoView({ block: 'center' });
    place();
    // The new hint fades in (opacity only: smooth on any phone).
    bubble.classList.remove('tour-in');
    void bubble.offsetWidth;
    bubble.classList.add('tour-in');
  }

  function end(finished: boolean) {
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
    for (const type of GUARDED) window.removeEventListener(type, guard, true);
    dim.remove();
    ring.remove();
    bubble.remove();
    running = false;
    onEnd(finished);
  }

  const advance = () => (index === steps.length - 1 ? end(true) : show(index + 1));

  // Polling keeps the steps simple: the step moves on however its state comes about.
  const timer = window.setInterval(() => {
    if (step().done?.()) {
      feedback('step');
      advance();
      return;
    }
    if (target()) missingSince = 0;
    else missingSince ||= Date.now();
    updateNext();
  }, 250);
  let frame = 0;
  const follow = () => {
    place();
    frame = requestAnimationFrame(follow);
  };
  frame = requestAnimationFrame(follow);
  for (const type of GUARDED) window.addEventListener(type, guard, true);
  next.addEventListener('click', advance);
  quit.addEventListener('click', () => end(false));
  show(0);
}
