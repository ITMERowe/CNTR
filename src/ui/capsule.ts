// The capsule machine: capsule.html in a full-screen frame. The app draws the winner and records the sale; the frame shows it.
import { capsuleTier, drawCapsule, type CapsuleWin } from '../gacha';
import { t } from '../i18n';
import { portrait } from '../orientation';
import type { Product } from '../types';
import { closeSheet, openSheet, showToast } from './dom';

interface Pull {
  name: string;
  price: string;
  pool: () => CapsuleWin[];
  /** Records the sale of what was won; before anything moves. */
  onWin: (won: Product) => void;
  /** The screen is closed; `sold` when a capsule was paid for. */
  onDone: (sold: boolean) => void;
}

/** What capsule.html puts on its window (src/capsule/machine.js). */
interface Machine {
  show(options: object): void;
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let current: Pull | null = null;
let sold = false;
let ready: Promise<Machine> | null = null;
/** A pull is running and × is off; cleared when the result shows, or by the watchdog. */
let locked = false;
let watchdog = 0;
/** A second tap of the one that opened the screen must not buy a pull. */
const TAP_GUARD = 400;
const LOAD_LIMIT = 15000;
const PULL_LIMIT = 20000;

/** Loaded on the first pull (Three.js is big) and kept: the next one opens at once. */
function machine() {
  return (ready ??= new Promise((resolve) => {
    const frame = byId<HTMLIFrameElement>('capsuleFrame');
    window.addEventListener('capsule-ready', () => resolve((frame.contentWindow as unknown as { capsule: Machine }).capsule), { once: true });
    frame.src = 'capsule.html';
  }));
}

export async function openCapsule(pull: Pull) {
  current = pull;
  sold = false;
  locked = false;
  portrait(true);
  openSheet(byId('capsuleOverlay'));
  byId('capsuleCloseBtn').hidden = false;
  let limit = 0;
  const shown = await Promise.race([machine(), new Promise<null>((resolve) => (limit = window.setTimeout(resolve, LOAD_LIMIT, null)))]);
  clearTimeout(limit);
  if (current !== pull) return;
  if (!shown) {
    ready = null; // the next tap loads it again
    showToast(t('gacha.failed'));
    return finish();
  }
  const openedAt = performance.now();
  shown.show({
    name: pull.name,
    price: pull.price,
    labels: { tap: 'TAP!', done: t('gacha.done'), got: t('gacha.got'), grand: t('gacha.grand') },
    draw() {
      const pool = pull.pool();
      if (sold || !pool.length || performance.now() - openedAt < TAP_GUARD) return null;
      const win = drawCapsule(pool, crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
      sold = true;
      locked = true;
      // The sale is saved: if the show never finishes, name the prize and let the screen close.
      watchdog = window.setTimeout(() => {
        locked = false;
        byId('capsuleCloseBtn').hidden = false;
        showToast(`${t('gacha.got')}: ${win.product.name}`);
      }, PULL_LIMIT);
      byId('capsuleCloseBtn').hidden = true; // paid for: it closes from the result's Done
      pull.onWin(win.product);
      return { name: win.product.name, grand: win.grand, tier: capsuleTier(pool, win), color: win.product.color, image: win.product.image };
    },
    revealed: () => clearTimeout(watchdog),
    done: finish,
  });
}

function finish() {
  const pull = current;
  if (!pull) return;
  current = null;
  clearTimeout(watchdog);
  closeSheet(byId('capsuleOverlay'));
  portrait(false);
  pull.onDone(sold);
}

/** ×, Escape and Android back: not while a paid capsule is still on its way. */
export function closeCapsule() {
  if (!locked) finish();
}

export function initCapsule() {
  byId('capsuleCloseBtn').addEventListener('click', closeCapsule);
}
