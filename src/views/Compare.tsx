import { useState } from 'preact/hooks';
import { formatDay, cents } from '../events';
import { fmt } from '../formatters';
import { compareProductCounts, getEventSummary } from '../reports';
import type { EventCost, PastEvent } from '../types';
import { Card, EmptyState } from './ReportParts';
import { t, tn } from '../i18n';

/** B's change from A: ▲/▼ say which way, the colour whether it is good (for a cost, down is). */
function Diff({ a, b, money, cost }: { a: number; b: number; money: boolean; cost: boolean }) {
  const delta = money ? cents(b - a) : b - a;
  if (!delta) return null;
  const amount = money ? fmt(Math.abs(delta)) : String(Math.abs(delta));
  // No percentage from zero or from a loss: it would mislead.
  const percent = a > 0 ? ` · ${delta > 0 ? '+' : '−'}${Math.round((Math.abs(delta) / a) * 100)}%` : '';
  return (
    <>
      <span class="sr-only">{t(delta > 0 ? 'compare.more' : 'compare.less', { amount })}</span>
      <span class={`cmp-diff ${delta > 0 !== cost ? 'is-positive' : 'is-negative'}`} aria-hidden="true">
        {delta > 0 ? '▲' : '▼'} {amount}
        {percent}
      </span>
    </>
  );
}

/** One line: its label, then A and B under their event's column. `null` = the event has none ("—"). `bars` draws both against the larger. */
function Row({ label, a, b, money = true, cost = false, bars = false, metric }: { label: string; a: number | null; b: number | null; money?: boolean; cost?: boolean; bars?: boolean; metric?: string }) {
  const max = Math.max(Math.abs(a ?? 0), Math.abs(b ?? 0));
  const cell = (value: number | null) => (
    <>
      {value === null ? <span class="cmp-value cmp-missing">—</span> : <span class={`cmp-value${money && value < 0 ? ' is-negative' : ''}`}>{money ? fmt(value) : String(value)}</span>}
      {bars && (
        <span class="cmp-track" aria-hidden="true">
          <span class={`cmp-bar${(value ?? 0) < 0 ? ' is-negative' : ''}`} style={{ inlineSize: max ? `${(Math.abs(value ?? 0) / max) * 100}%` : '0' }} />
        </span>
      )}
    </>
  );
  return (
    <div class="cmp-row" data-metric={metric}>
      <span class="cmp-label">{label}</span>
      <span class="cmp-cell">{cell(a)}</span>
      <span class="cmp-cell">
        {cell(b)}
        {a !== null && b !== null && <Diff a={a} b={b} money={money} cost={cost} />}
      </span>
    </div>
  );
}

/** Expense totals by name (two "Parking" lines are one row), so both events line up row by row. */
function expenseTotals(expenses: EventCost[]) {
  const totals = new Map<string, number>();
  for (const cost of expenses) totals.set(cost.name, cents((totals.get(cost.name) ?? 0) + cost.amount));
  return totals;
}

const dayCount = (event: PastEvent) => event.dayBreaks.length + 1;

const clip = (name: string) => (name.length > 30 ? `${name.slice(0, 29)}…` : name);
/** Product rows shown before "Show all". */
const TOP = 5;

/** Two past events side by side: A in the left column, B in the right with its change from A. Either can be swapped here. */
export function CompareView({ events, ids }: { events: PastEvent[]; ids: string[] }) {
  const byDate = (x: PastEvent, y: PastEvent) => new Date(x.startedAt).getTime() - new Date(y.startedAt).getTime();
  // Opens with the older one as A.
  const [picked, setPicked] = useState(() => events.filter((event) => ids.includes(event.id)).sort(byDate).map((event) => event.id));
  const [tab, setTab] = useState<'products' | 'expenses'>('products');
  const [all, setAll] = useState(false);
  const left = events.find((event) => event.id === picked[0]);
  const right = events.find((event) => event.id === picked[1]);
  if (!left || !right) return <EmptyState icon="chart" title={t('compare.nothing')} text={t('compare.nothingText')} />;
  // Picking the other side's event swaps the two.
  const pick = (side: number, id: string) => setPicked(picked[1 - side] === id ? [picked[1]!, picked[0]!] : picked.map((old, i) => (i === side ? id : old)));

  const a = getEventSummary(left);
  const b = getEventSummary(right);
  const products = compareProductCounts(left, right, Infinity);
  const costsA = expenseTotals(left.expenses);
  const costsB = expenseTotals(right.expenses);
  const costNames = [...new Set([...costsA.keys(), ...costsB.keys()])].sort((x, y) => Math.max(costsB.get(y) ?? 0, costsA.get(y) ?? 0) - Math.max(costsB.get(x) ?? 0, costsA.get(x) ?? 0));
  const gap = cents(b.net - a.net);
  const winner = gap > 0 ? { side: 'B', event: right, other: left } : { side: 'A', event: left, other: right };
  const tabs = products.length > 0 && costNames.length > 0;
  const shown = products.length && (tab === 'products' || !costNames.length) ? 'products' : 'expenses';

  return (
    <div class="cmp">
      <div class="cmp-head">
        {[left, right].map((event, side) => (
          <div class="cmp-event" key={side}>
            <span class="cmp-tag">{side ? 'B' : 'A'}</span>
            <select class="input cmp-select" aria-label={t('compare.pick', { side: side ? 'B' : 'A' })} value={event.id} onChange={(e) => pick(side, e.currentTarget.value)}>
              {[...events].sort(byDate).reverse().map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            <span class="cmp-when">
              {formatDay(event.startedAt)} · {tn('count.day', dayCount(event))}
            </span>
          </div>
        ))}
      </div>

      <div class="card cmp-verdict" role="status">
        {gap ? (
          <>
            <p class="cmp-winner">
              <span class="cmp-tag">{winner.side}</span>
              <span>{winner.event.name}</span>
            </p>
            <p class="cmp-gap">+{fmt(Math.abs(gap))}</p>
            <p class="cmp-than">{t('compare.wonBy', { name: clip(winner.other.name) })}</p>
          </>
        ) : (
          <p class="cmp-winner">{t('compare.even')}</p>
        )}
      </div>

      <Card title={t('compare.results')}>
        <div class="cmp-rows">
          <Row bars label={t('net_profit')} a={a.net} b={b.net} metric="net" />
          <Row bars label={t('revenue')} a={a.revenue} b={b.revenue} />
          <Row bars label={t('profit')} a={a.profit} b={b.profit} />
          <Row bars cost label={t('expenses')} a={a.expenses} b={b.expenses} />
          <Row bars label={t('sales')} a={a.salesCount} b={b.salesCount} money={false} />
        </div>
      </Card>

      {(products.length > 0 || costNames.length > 0) && (
        <Card title={tabs ? undefined : t(shown === 'products' ? 'units_sold' : 'compare.expenseItems')}>
          {tabs && (
            <div class="view-switch" role="group" aria-label={t('compare.details')}>
              {(['products', 'expenses'] as const).map((value) => (
                <button key={value} type="button" class="view-switch-btn" aria-pressed={shown === value} onClick={() => setTab(value)}>
                  {t(value === 'products' ? 'units_sold' : 'compare.expenseItems')}
                </button>
              ))}
            </div>
          )}
          <div class="cmp-rows" hidden={shown !== 'products'}>
            {(all ? products : products.slice(0, TOP)).map((row) => (
              <Row key={row.name} label={row.name} a={row.leftCount} b={row.rightCount} money={false} />
            ))}
          </div>
          {shown === 'products' && products.length > TOP && (
            <button type="button" class="btn btn-secondary" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t('compare.showLess') : t('compare.showAll', { n: products.length })}
            </button>
          )}
          <div class="cmp-rows" hidden={shown !== 'expenses'}>
            {costNames.map((name) => (
              <Row cost key={name} label={name} a={costsA.get(name) ?? null} b={costsB.get(name) ?? null} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
