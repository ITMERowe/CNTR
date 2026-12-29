// The Gacha wheel: a full-screen sheet with one spin. The sale is recorded by onSpin before anything moves.
import { slices, SPIN_MS, spinPlan, wheelAngle, weightOf } from '../gacha';
import { tones } from '../feedback';
import { variantLabel } from '../groups';
import { needsDarkText } from '../formatters';
import { t } from '../i18n';
import { portrait } from '../orientation';
import type { Product } from '../types';
import { confetti } from './celebrate';
import { closeSheet, openSheet } from './dom';

const RADIUS = 96;
interface Spin {
  pool: Product[];
  title: string;
  /** Records the sale of the winner; called once, when Spin is pressed. */
  onSpin: (winner: Product) => void;
  /** After a spin's result is closed. */
  onDone: () => void;
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The colour picker's presets (index.html), one per variant. */
const COLORS = ['#f76495', '#30c7ff', '#f9b234', '#51c43f', '#b85dff', '#ff4d4d', '#4f6eff'];
const color = (i: number) => COLORS[i % COLORS.length];
const point = (turn: number, radius = RADIUS) => `${Math.sin(turn * 2 * Math.PI) * radius} ${-Math.cos(turn * 2 * Math.PI) * radius}`;

function shape(tag: string, attributes: Record<string, string | number>, text?: string) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text) node.textContent = text;
  return node;
}

/** One wedge of the wheel: `span` of the wheel's equal units, starting `from` the top, for pool[item]. */
interface Wedge {
  item: number;
  from: number;
  span: number;
}

/** Equal slices spread around, or (sized) one wedge per variant. The same units either way, so the same odds. */
function wedgesOf(pool: Product[], sized: boolean): Wedge[] {
  const units = slices(pool.map(weightOf));
  if (!sized) return units.map((item, from) => ({ item, from, span: 1 }));
  let from = 0;
  return pool.map((_, item) => {
    const span = units.filter((unit) => unit === item).length;
    from += span;
    return { item, from: from - span, span };
  });
}

/** The wedges and, on each, its variant's name from the rim inwards. */
function drawWheel(wedges: Wedge[], count: number, pool: Product[]) {
  const arc = (from: number, to: number) => `M0 0L${point(from / count)}A${RADIUS} ${RADIUS} 0 ${(to - from) / count > 0.5 ? 1 : 0} 1 ${point(to / count)}Z`;
  const whole = wedges.length === 1;
  const drawn = wedges.map(({ item, from, span }) => {
    const wedge = whole ? shape('circle', { r: RADIUS }) : shape('path', { d: arc(from, from + span) });
    wedge.setAttribute('style', `fill:${color(item)}`);
    return wedge;
  });
  // A darker sliver along each wedge's trailing edge gives the flat wheel its fold, as in the owner's reference.
  // Three faint widths on top of each other: a soft edge without a blur filter repainting on every frame of the spin.
  const folds = whole ? [] : wedges.flatMap(({ from }) => [0.04, 0.08, 0.12].map((width) => shape('path', { class: 'gacha-fold', d: arc(from, from + width) })));
  const labels = wedges.flatMap(({ item, from, span }) => {
    const product = pool[item];
    const chance = (weightOf(product) / pool.reduce((sum, other) => sum + weightOf(other), 0)) * 100;
    const odds = product.showOdds ? ` ${chance < 10 ? chance.toFixed(1) : Math.round(chance)}%` : '';
    const name = variantLabel(product);
    const star = product.grandPrize ? '★ ' : '';
    // As big as the wedge is wide, and small enough (down to 7) for the whole name along the radius.
    const size = Math.min(12, (Math.PI * 2 * 62 * 0.8 * span) / count, Math.max(7, 74 / (`${star}${name}${odds}`.length * 0.58)));
    // Too thin to letter legibly; the result still names the winner.
    if (size < 4) return [];
    const room = Math.max(3, Math.floor(74 / (size * 0.58) + 0.01) - star.length - odds.length);
    const short = name.length > room ? `${name.slice(0, room - 1)}…` : name;
    const turn = ((from + span / 2) / count) * 360 - 90;
    return [shape('text', { class: 'gacha-label', transform: `rotate(${turn}) translate(${RADIUS - 7} 0)`, 'font-size': size, style: `fill:${needsDarkText(color(item)) ? '#1e1e1e' : '#fff'}` }, `${star}${short}${odds}`)];
  });
  // A peg on every line between wedges, turning with the wheel: they are what flicks the pointer.
  const pegs = wedges.length > 60 ? [] : wedges.map(({ from }) => {
    const [cx, cy] = point(from / count, RADIUS + 4).split(' ');
    return shape('circle', { class: 'gacha-peg', cx, cy, r: 2.4 });
  });
  byId('gachaWheel').replaceChildren(...drawn, ...folds, ...labels, ...pegs);
}

/** The pointer: a peg bends it aside and, once past, it swings back on its spring. */
const flapper = { angle: 0, speed: 0 };

/** Degrees the wheel still has to turn to bring the next peg under the pointer. */
const toPeg = (angle: number, pegs: number[]) => Math.min(...pegs.map((peg) => (((peg - angle) % 360) + 360) % 360));

function swing(distance: number, reach: number, dt: number) {
  const bend = distance < reach ? -26 * (1 - distance / reach) : 0;
  if (bend < flapper.angle) {
    flapper.angle = bend; // the peg holds it
    flapper.speed = 0;
  } else {
    flapper.speed += (-500 * (flapper.angle - bend) - 14 * flapper.speed) * dt;
    flapper.angle += flapper.speed * dt;
  }
  byId('gachaPointer').style.rotate = `${flapper.angle}deg`;
}

let current: (Spin & { wedges: Wedge[]; units: number }) | null = null;
let phase: 'ready' | 'spinning' | 'shown' = 'ready';
let finish: () => void = () => {};

export function openWheel(spin: Spin) {
  const wedges = wedgesOf(spin.pool, Boolean(spin.pool[0].wheelSized));
  current = { ...spin, wedges, units: wedges.reduce((sum, wedge) => sum + wedge.span, 0) };
  phase = 'ready';
  const { units, pool } = current;
  const svg = byId('gachaWheel');
  svg.style.transform = '';
  drawWheel(wedges, units, pool);
  byId('gachaPointer').style.rotate = '0deg';
  flapper.angle = flapper.speed = 0;
  byId('gachaBox').classList.remove('is-spinning', 'is-won');
  byId('gachaTitle').textContent = spin.title;
  byId('gachaResult').replaceChildren(t('gacha.tap'));
  byId('gachaResult').className = 'gacha-result';
  byId('gachaGoBtn').textContent = t('gacha.done');
  byId('gachaGoBtn').style.visibility = 'hidden'; // keeps its place; shown with the result
  byId('gachaBox').setAttribute('aria-label', t('gacha.spin'));
  byId('gachaCloseBtn').style.visibility = '';
  openedAt = performance.now();
  portrait(true);
  openSheet(byId('gachaOverlay'));
  byId('gachaBox').focus({ preventScroll: true });
}

// A second tap of the one that opened the wheel must not spin it.
let openedAt = 0;

/** A fair draw of one unit, so each variant's chance is its share of the wheel. */
function drawSlice(count: number) {
  return Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * count);
}

function start() {
  if (!current) return;
  const { wedges, units, pool } = current;
  const unit = drawSlice(units);
  const wedge = wedges.find(({ from, span }) => unit >= from && unit < from + span)!;
  const winner = pool[wedge.item];
  current.onSpin(winner);
  phase = 'spinning';
  byId('gachaBox').classList.add('is-spinning');
  byId('gachaCloseBtn').style.visibility = 'hidden'; // keeps its place, so the wheel doesn't jump
  byId('gachaResult').replaceChildren();
  const plan = spinPlan(wedge.from, units, Math.random, wedge.span);
  const svg = byId('gachaWheel');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  finish = () => {
    cancelAnimationFrame(frame);
    finish = () => {};
    svg.style.transform = `rotate(${plan.rest}deg)`;
    byId('gachaPointer').style.rotate = '0deg';
    flapper.angle = flapper.speed = 0;
    reveal(winner);
  };
  if (still) return finish();
  const started = performance.now();
  // Each peg's place as a wheel angle: it is under the pointer when the wheel has turned that far.
  const pegs = wedges.map(({ from }) => -(from * 360) / units);
  const reach = Math.min(9, (360 / units) * 0.5);
  let distance = toPeg(0, pegs);
  let last = started;
  let knocked = plan.peak === plan.rest;
  let ticked = 0;
  const step = (now: number) => {
    const { angle, done } = wheelAngle(now - started, plan, !pool[0].wheelSized);
    svg.style.transform = `rotate(${angle}deg)`;
    const next = toPeg(angle, pegs);
    // The distance jumps back up when a peg goes past the pointer (only forwards: rolling back never crosses one).
    if (next > distance + 1 && now - started < SPIN_MS && now - ticked > 45) {
      ticked = now;
      tones([[600, 0]]);
    }
    distance = next;
    swing(next, reach, Math.min(0.032, Math.max(0, now - last) / 1000));
    last = now;
    if (!knocked && now - started >= SPIN_MS) {
      knocked = true;
      tones([[420, 0]]);
    }
    if (done) finish();
    else frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

function reveal(winner: Product) {
  phase = 'shown';
  byId('gachaBox').classList.replace('is-spinning', 'is-won');
  const grand = Boolean(winner.grandPrize);
  const line = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  byId('gachaResult').className = `gacha-result is-shown${grand ? ' is-grand' : ''}`;
  byId('gachaResult').replaceChildren(line('small', t(grand ? 'gacha.grand' : 'gacha.got')), line('strong', variantLabel(winner)));
  byId('gachaGoBtn').style.visibility = '';
  byId('gachaGoBtn').focus({ preventScroll: true });
  tones(grand ? [523, 659, 784, 1047, 784, 1047, 1319].map((hz, i): [number, number] => [hz, i * 0.13]) : [[784, 0], [1047, 0.12]]);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = byId('gachaWheel').getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  confetti(x, y);
  // The grand prize: two more bursts, from either side.
  if (grand) [0.15, 0.85].forEach((side, i) => window.setTimeout(() => confetti(window.innerWidth * side, y), 400 * (i + 1)));
}

/** × or Cancel, Escape and Android back: mid-spin it skips to the result, never drops it. */
export function closeWheel() {
  if (phase === 'spinning') return finish();
  const done = phase === 'shown' ? current?.onDone : undefined;
  current = null;
  phase = 'ready';
  closeSheet(byId('gachaOverlay'));
  portrait(false);
  done?.();
}

export function initGachaWheel() {
  // The wheel is the Spin button; while it turns, a tap anywhere skips to the result.
  const onWheel = (event: Event) => {
    event.stopPropagation();
    if (phase === 'ready' && performance.now() - openedAt > 400) start();
    else if (phase === 'spinning') finish();
  };
  byId('gachaBox').addEventListener('click', onWheel);
  byId('gachaBox').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onWheel(event);
  });
  byId('gachaGoBtn').addEventListener('click', (event) => {
    event.stopPropagation();
    closeWheel();
  });
  byId('gachaCloseBtn').addEventListener('click', closeWheel);
  byId('gachaOverlay').addEventListener('click', () => phase === 'spinning' && finish());
}
