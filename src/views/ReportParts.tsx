import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { fmt, splitFigure } from '../formatters';
import { FREE_PAYMENT, paymentClass, paymentsInUse } from '../payments';
import { roundedShares, type ProductTotals } from '../reports';
import type { eventHighlights } from '../summary';
import type { SaleRecord } from '../types';
import type { IconName } from '../ui/icons';
import { Icon } from './Icon';
import { locale, t, tn } from '../i18n';

const signed = (pct: number) => `${pct > 0 ? '+' : ''}${pct}%`;
/** Names can be 1000 characters: one must not fill the card. */
const clip = (name: string) => (name.length > 40 ? `${name.slice(0, 39)}…` : name);
/** A template with "one|other" forms (English), picked by n like tn(). */
const plural = (text: string, n: number) => text.split('|')[n === 1 ? 0 : text.split('|').length - 1];

/** An ended event's report opens with a few plain sentences: arithmetic on its own numbers, no advice (owner, 0.1.2). */
export function Highlights({ h }: { h: ReturnType<typeof eventHighlights> }) {
  const lines: string[] = [];
  if (h.net < 0 && h.breakEvenSales) lines.push(plural(t('hl.short', { amount: fmt(-h.net), n: h.breakEvenSales }), h.breakEvenSales));
  else if (h.net === 0) lines.push(t('hl.even'));
  else if (h.net > 0) lines.push(t('hl.made', { amount: fmt(h.net) }));
  // Nothing sold above cost, so no number of sales would have covered it: still state the result.
  else lines.push(t('hl.shortOnly', { amount: fmt(-h.net) }));
  const best = h.bestDayChange;
  if (best) {
    const values = { day: best.day, vs: best.vsDay, sales: signed(best.salesPct ?? 0) };
    lines.push(best.revenuePct === null ? t('hl.bestDaySales', values) : t('hl.bestDay', { ...values, revenue: signed(best.revenuePct) }));
  }
  if (h.topGroup && h.topGroup.share < 100) lines.push(t('hl.topGroup', { name: clip(h.topGroup.name), share: Math.round(h.topGroup.share) }));
  if (h.topEarner) lines.push(t('hl.topEarner', { name: clip(h.topEarner.name), amount: fmt(h.topEarner.profit) }));
  const cost = h.biggestExpense;
  if (cost) {
    // The only expense is 100% of costs: say what it cost instead. Past tense only when the sales made really covered it.
    const what = cost.shareOfExpenses >= 100 ? t('hl.expenseSingle', { name: clip(cost.name), amount: fmt(cost.amount) }) : t('hl.expenseOnly', { name: clip(cost.name), share: Math.min(99, Math.round(cost.shareOfExpenses)) });
    const n = cost.salesToCover;
    const cover = !n ? '' : n <= h.salesCount ? plural(t('hl.covered', { n }), n) : t('hl.notCovered', { n, made: h.salesCount });
    lines.push(cover ? `${what} ${cover}` : what);
  }
  const busy = h.busiestWindow;
  // At most 5 lines: the busiest half-hour is the weakest, so it gives way.
  if (busy && lines.length < 5) {
    const time = (date: Date) => date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    const end = new Date(busy.start.getTime() + 30 * 60000);
    const values = { day: busy.day, from: time(busy.start), to: time(end), n: busy.count, amount: fmt(busy.revenue) };
    lines.push(t(h.days.filter((day) => day.count).length > 1 ? 'hl.busyDay' : 'hl.busy', values));
  }
  return (
    <ul class="highlights">
      {lines.map((line, index) => <li key={line} style={{ '--i': index }}>{line}</li>)}
    </ul>
  );
}

export function profitClass(value: number) {
  return value < 0 ? 'is-negative' : value === 0 ? 'is-zero' : 'is-positive';
}

export function Card({ title, action, children, class: className }: { title?: string; action?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <section class={className ? `card ${className}` : 'card'}>
      {(title || action) && (
        <div class="card-head">
          {title && <h2 class="card-title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** The one headline number of a view. */
export function Hero({ label, value, tone }: { label: string; value: string; tone?: 'negative' }) {
  const { sign, symbol, number } = splitFigure(value);
  return (
    <section class="report-hero">
      <span class="eyebrow">{label}</span>
      <span class={tone === 'negative' ? 'hero-figure is-negative' : 'hero-figure'} style={{ '--chars': value.length }}>
        {sign}
        <span class="hero-figure-symbol">{symbol}</span> {number}
      </span>
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div class="kpi">
      <span class="kpi-text">
        <span class="kpi-label">{label}</span>
        {hint && <span class="kpi-hint">{hint}</span>}
      </span>
      <span class={tone ? `kpi-value ${tone}` : 'kpi-value'}>{value}</span>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ComponentChildren }) {
  return (
    <div class="empty">
      <span class="empty-icon">
        <Icon name={icon} />
      </span>
      <strong class="empty-title">{title}</strong>
      {text && <p class="empty-text">{text}</p>}
      {action}
    </div>
  );
}

/** Donut ring geometry: r = 100 / 2π, so the circumference is 100 and dash lengths are percentages. */
const RING_R = 15.9155;
/** Surface gap between segments, in circumference units (about 2px at the drawn size). */
const RING_GAP = 1;
/** Shortest visible arc, gap included, so a tiny share still shows on the ring. */
const RING_MIN = 2;

/** The payment methods used, as a part-to-whole donut with a labelled legend beside it (never colour alone). */
export function PaymentSplit({ sales }: { sales: SaleRecord[] }) {
  // Free is not a way of paying: it only shows when nothing else was sold.
  const methods = paymentsInUse(sales);
  const paid = methods.filter((payment) => payment !== FREE_PAYMENT);
  const parts = (paid.length ? paid : methods).map((payment) => {
    const matching = sales.filter((sale) => sale.payment === payment);
    return { payment, count: matching.length, amount: matching.reduce((sum, sale) => sum + sale.price, 0) };
  });
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  const drawn = parts.filter((part) => part.amount > 0);
  // One method (or no money yet) is a full ring with no gap.
  const gap = drawn.length > 1 ? RING_GAP : 0;
  const shares = roundedShares(parts.map((part) => part.amount));
  const raised = drawn.map((part) => Math.max((part.amount / total) * 100, drawn.length > 1 ? RING_MIN : 0));
  const scale = 100 / raised.reduce((sum, length) => sum + length, 0);
  let start = 0;

  return (
    <div class="split">
      <svg class="donut" viewBox="0 0 42 42" role="img" aria-label={parts.map((part, i) => `${part.payment} ${shares[i]}% ${fmt(part.amount)}`).join(', ')}>
        {total > 0 ? (
          drawn.map((part, i) => {
            const length = raised[i] * scale;
            const seg = (
              <circle
                key={part.payment}
                class={`donut-seg ${paymentClass(part.payment)}`}
                cx="21"
                cy="21"
                r={RING_R}
                stroke-dasharray={`${Math.max(length - gap, 0.01)} ${100 - Math.max(length - gap, 0.01)}`}
                stroke-dashoffset={-start}
              />
            );
            start += length;
            return seg;
          })
        ) : (
          <circle class="donut-seg seg-empty" cx="21" cy="21" r={RING_R} />
        )}
      </svg>
      <div class="split-legend">
        {parts.map((part, i) => (
          <div class="split-item" key={part.payment}>
            <span class={`swatch ${paymentClass(part.payment)}`} aria-hidden="true" />
            <span class="split-name">{part.payment}</span>
            <span class="split-share">{shares[i]}%</span>
            <span class="split-amount">
              {fmt(part.amount)}
              <small>{tn('count.sale', part.count)}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

let rowIds = 0;

/** One ranked row: swatch + name + revenue; then units and profit beside a bar for the revenue above it. A category row opens onto its variants. */
function ProductRow({ item, index, share, sub }: { item: ProductTotals; index: number; share: number; sub?: boolean }) {
  const [open, setOpen] = useState(false);
  const [listId] = useState(() => `rank-variants-${++rowIds}`);
  const color = item.color || 'var(--text-3)';
  return (
    <div class={`product-row${sub ? ' rank-sub' : ''}`} style={{ '--i': index }}>
      <div class="rank-main">
        <span class="swatch" style={{ background: color }} aria-hidden="true" />
        <span class="rank-name">{item.name}</span>
        <span class="rank-revenue">{fmt(item.revenue)}</span>
        {item.items && (
          <button type="button" class={`icon-btn rank-toggle${open ? ' open' : ''}`} aria-expanded={open} aria-controls={listId} aria-label={`${t('report.variants')}: ${item.name}`} onClick={() => setOpen(!open)}>
            <Icon name="chevron-down" />
          </button>
        )}
      </div>
      <div class="rank-meta">
        <span class="rank-count">
          {tn('count.sale', item.count)}
          {/* Always shown, even when it equals revenue (no item cost, e.g. paid by a linked expense): owner, 0.1.2. */}
          <span class="rank-profit-part">
            {' · '}
            <span class={`rank-profit ${profitClass(item.profit)}`}>{t('profit.amount', { amount: fmt(item.profit) })}</span>
          </span>
        </span>
        <span class="rank-track" aria-hidden="true">
          <span class="rank-fill" style={{ width: `${share > 0 ? Math.max(2, share) : 0}%`, background: color }} />
        </span>
      </div>
      {open && item.items && (
        <div class="rank-variants" id={listId}>
          {item.items.map((variant, i) => (
            <ProductRow key={variant.name} item={variant} index={i} share={item.revenue ? (variant.revenue / item.revenue) * 100 : 0} sub />
          ))}
        </div>
      )}
    </div>
  );
}

/** Ranked product rows (a Stock category is one row with its variants inside). */
export function ProductRows({ rows }: { rows: ProductTotals[] }) {
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  return (
    <div class="rank">
      {rows.map((item, index) => (
        <ProductRow key={item.name} item={item} index={index} share={totalRevenue ? (item.revenue / totalRevenue) * 100 : 0} />
      ))}
    </div>
  );
}
