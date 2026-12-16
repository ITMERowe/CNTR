import { inCategory } from '../categories';
import { eventSummary, formatDay, formatDays, lastSaleAt } from '../events';
import { fmt } from '../formatters';
import { groupKey, groupTiles, variantLabel } from '../groups';
import { paymentClass } from '../payments';
import type { Category, PastEvent, Product, SaleRecord } from '../types';
import { Icon } from './Icon';
import { EmptyState, profitClass } from './ReportParts';
import type { ComponentChildren } from 'preact';
import { locale, t, tn } from '../i18n';

/** A compact day/month block in place of a generic icon, so rows are told apart at a glance. */
function DateBlock({ value }: { value: Date | string }) {
  const date = new Date(value);
  return (
    <span class="row-date" aria-hidden="true">
      <strong>{date.toLocaleDateString(locale(), { day: 'numeric' })}</strong>
      <small>{date.toLocaleDateString(locale(), { month: 'short' })}</small>
    </span>
  );
}

const formatTime = (date: Date) => date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

export function RecentSales({ sales, colorFor }: { sales: SaleRecord[]; colorFor: (name: string) => string }) {
  if (!sales.length) return <EmptyState icon="inbox" title={t('sales.none')} text={t('recent.emptyText')} />;
  return (
    <>
      {sales.map((sale, index) => (
        <div class="list-row sale-row" key={`${new Date(sale.timestamp).getTime()}-${index}`} style={{ '--i': index }}>
          <span class="sale-bar" style={{ background: colorFor(sale.product) || 'var(--surface-3)' }} aria-hidden="true" />
          <div class="list-main">
            <strong class="list-title">{sale.product}</strong>
            <span class="list-sub">
              <span class={`pay-chip ${paymentClass(sale.payment)}`}>{sale.payment}</span>
              {sale.bundleId && <span class="pay-chip chip-plain">{t('bundle.title')}</span>}
              {formatTime(new Date(sale.timestamp))}
            </span>
          </div>
          <span class="list-value">{fmt(sale.price)}</span>
        </div>
      ))}
    </>
  );
}

interface ProductListProps {
  products: Product[];
  activeNames: Set<string>;
  onEdit: (name: string) => void;
  onAdd: () => void;
  /** The product's category counts stock (only those show `N left` / `Sold out`). */
  stocked: (product: Product) => boolean;
  /** In the seller's order; each is one section, with or without products. */
  categories: Category[];
  onEditCategory: (name: string) => void;
}

/** One product: tap the row to edit (on or off Sell is set there). A variant leaves its colour and editing to the group header. */
function ProductRow({ product, active, index, variant, groupOn, stocked, onEdit }: { product: Product; active: boolean; index: number; variant: boolean; groupOn: boolean; stocked: boolean; onEdit: (name: string) => void }) {
  const free = product.price === 0;
  const Info = variant ? 'div' : 'button';
  return (
    <div class="product-item" style={{ '--i': index }}>
      <Info class={product.image ? 'product-edit-btn has-pic' : 'product-edit-btn'} data-name={product.name} {...(!variant && { type: 'button', 'aria-label': t('edit.named', { name: product.name }), onClick: () => onEdit(product.name) })}>
        {product.image && <img class="product-pic" src={product.image} alt="" />}
        <strong class="list-title">{variantLabel(product)}</strong>
        <span class="product-item-sub">
          {/* Free (price 0), as on its Sell tile: one Free counter, no payments. */}
          <span>
            {free ? t('price.free') : fmt(product.price)}
            {variant && !active && groupOn && ` · ${t('products.hidden')}`}
            {stocked && product.stock !== undefined && <> · <span class="nowrap">{t(product.stock ? 'stock.left' : 'stock.soldOut', { count: product.stock })}</span></>}
          </span>
        </span>
        {!variant && <Icon name="pencil" />}
      </Info>
    </div>
  );
}

/** A folded group says what is inside: how many, the price when they share one, and the stock left. */
function groupSummary(tile: Product[], stocked: boolean) {
  const parts = [tn('count.variant', tile.length)];
  if (tile.every((product) => product.price === tile[0].price)) parts.push(tile[0].price ? fmt(tile[0].price) : t('price.free'));
  const left = tile.reduce((sum, product) => sum + (product.stock ?? 0), 0);
  if (stocked && tile.some((product) => product.stock !== undefined)) parts.push(t(left ? 'stock.left' : 'stock.soldOut', { count: left }));
  return parts.join(' · ');
}

export function ProductList({ products, activeNames, onEdit, onAdd, stocked, categories, onEditCategory }: ProductListProps) {
  // A hidden variant stays inside its group while another variant is on Sell; the rest go to Hidden.
  const live = new Set(products.filter((product) => product.group && activeNames.has(product.name)).map(groupKey));
  const counter = products.filter((product) => activeNames.has(product.name) || (product.group && live.has(groupKey(product))));
  const hidden = products.filter((product) => !counter.includes(product));
  // A group's variants fold together under its name; a product on its own is a plain row.
  const rows = (items: Product[], withType: boolean) =>
    groupTiles(items).map((tile) => {
      const row = (product: Product, variant: boolean) => (
        <ProductRow key={product.name} product={product} active={activeNames.has(product.name)} index={items.indexOf(product)} variant={variant} groupOn={tile.some((item) => activeNames.has(item.name))} stocked={stocked(product)} onEdit={onEdit} />
      );
      if (!tile[0].group) return row(tile[0], false);
      const pic = tile.find((product) => product.image)?.image;
      return (
        <div class="product-group-wrap" key={`group:${groupKey(tile[0])}`}>
        {/* Folded to start; a tap on the name opens it (re-renders keep what the user chose). */}
        <details class="product-group">
          <summary class="product-group-title">
            {pic && <img class="product-pic" src={pic} alt="" />}
            <span class="product-group-main">
              <span class="product-group-name">
                <strong>{withType ? [tile[0].type, tile[0].group].filter(Boolean).join(' ') : tile[0].group}</strong>
              </span>
              <span class="product-item-sub">{groupSummary(tile, stocked(tile[0]))}</span>
            </span>
            <Icon name="chevron-down" />
          </summary>
          {tile.map((product) => row(product, true))}
        </details>
        {/* Beside the summary, not in it, so editing never folds. */}
        <div class="group-actions">
          <button class="group-edit" type="button" data-name={tile[0].name} aria-label={t('edit.named', { name: tile[0].group! })} onClick={() => onEdit(tile[0].name)}>
            <Icon name="pencil" />
          </button>
        </div>
        </div>
      );
    });
  return (
    <>
      {!products.length && (
        // Same dashed slot as Sell's empty grid: the empty space itself is the add.
        <button class="grid-empty" id="addProductBtn" type="button" onClick={onAdd}>
          <strong>{t('products.noneYet')}</strong>
          <span>{t('products.emptyText')}</span>
        </button>
      )}
      {/* With nothing at all, only the add slot (a seller's own categories stay, to be edited). */}
      {(products.length > 0 || categories.length > 1) && categories.map((category) => {
        const items = counter.filter((product) => inCategory(product, category.name));
        const onSell = items.filter((product) => activeNames.has(product.name)).length;
        const off = products.filter((product) => inCategory(product, category.name)).length - onSell;
        const head = (
          <>
            <span class="category-dot" style={{ background: category.color ?? 'var(--accent)' }} aria-hidden="true" />
            <h2 class="category-name">{category.name}</h2>
            <span class="category-meta">
              {category.counting === 'stock' && `${t('category.stock')} · `}
              {t('products.onSellCount', { n: onSell })}
              {off > 0 && ` · ${off} ${t('products.hidden').toLowerCase()}`}
            </span>
          </>
        );
        return (
          <section class="product-section" data-section="counter" data-category={category.name} key={`category:${category.name}`}>
            {items.length > 0 ? (
              // Folded to start, like the groups: re-renders keep what the seller opened.
              <details class="category-fold">
                <summary class="category-head">
                  {head}
                  <Icon name="chevron-down" />
                </summary>
                <div class="list list-card">{rows(items, false)}</div>
              </details>
            ) : (
              <div class="category-head">{head}</div>
            )}
            {/* Beside the summary, not in it, so editing never folds. */}
            <button class="icon-btn category-edit" type="button" aria-label={t('edit.named', { name: category.name })} onClick={() => onEditCategory(category.name)}>
              <Icon name="pencil" />
            </button>
          </section>
        );
      })}
      {hidden.length > 0 && (
        <section class="product-section" data-section="hidden">
          <h2 class="product-section-title">
            {t('products.hidden')} · {hidden.length}
          </h2>
          <p class="product-section-note">{t('products.hiddenNote')}</p>
          <div class="list list-card">{rows(hidden, true)}</div>
        </section>
      )}
    </>
  );
}

/** Past events, newest first: name, dates and days, net profit. */
// Every tap re-renders History; past events are replaced, never changed in place, so their net profit is worked out once.
const netByEvent = new WeakMap<PastEvent, number>();
const eventNet = (event: PastEvent) => netByEvent.get(event) ?? netByEvent.set(event, eventSummary(event.sales, event.expenses, event.products).net).get(event)!;

const lastByEvent = new WeakMap<PastEvent, string>();
const lastSale = (event: PastEvent) => lastByEvent.get(event) ?? lastByEvent.set(event, lastSaleAt(event)).get(event)!;

const SHOWN_EVENTS = 3;

/** With `onMore` (History) only the newest few, then "Show all"; without it (the sheet) every event. */
export function EventList({ events, onOpen, onMore }: { events: PastEvent[]; onOpen: (id: string) => void; onMore?: () => void }) {
  if (!events.length) return <EmptyState icon="event" title={t('history.none')} text={t('history.noneText')} />;
  return (
    <>
      {[...events].reverse().slice(0, onMore ? SHOWN_EVENTS : events.length).map((event, index) => {
        const net = eventNet(event);
        const first = formatDay(event.startedAt);
        const last = formatDay(lastSale(event));
        const days = event.dayBreaks.length + 1;
        return (
          <div
            class="list-row list-row-link event-row"
            key={event.id}
            data-id={event.id}
            tabIndex={0}
            role="button"
            style={{ '--i': index }}
            onClick={() => onOpen(event.id)}
            onKeyDown={(keyEvent) => {
              if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
                keyEvent.preventDefault();
                onOpen(event.id);
              }
            }}
          >
            <DateBlock value={event.startedAt} />
            <div class="list-main">
              <strong class="list-title">{event.name}</strong>
              <span class="list-sub event-dates">
                <span>{first === last ? first : formatDays(event.startedAt, lastSale(event))}</span>
                {days > 1 && <span>{tn('count.day', days)}</span>}
              </span>
            </div>
            <span class={`list-value ${profitClass(net)}`}>{fmt(net)}</span>
          </div>
        );
      })}
      {onMore && events.length > SHOWN_EVENTS && (
        <button type="button" class="btn btn-secondary btn-block list-more" aria-haspopup="dialog" onClick={onMore}>
          {t('compare.showAll', { n: events.length })}
        </button>
      )}
    </>
  );
}

/** Checkbox list of past events; the compare dialog reads the checked inputs when confirmed. */
export function EventChecklist({ events, checked }: { events: PastEvent[]; checked: string[] }) {
  if (!events.length) return <p class="card-note">{t('history.noneShort')}</p>;
  return (
    <>
      {[...events].reverse().map((event) => (
        <label class="check-row" key={event.id}>
          <input type="checkbox" value={event.id} checked={checked.includes(event.id)} />
          <span class="check-box" aria-hidden="true" />
          <span class="check-text">
            <strong>{event.name}</strong>
            <small>{formatDay(event.startedAt)}</small>
          </span>
        </label>
      ))}
    </>
  );
}

/** Expense sheet: products the expense pays for (values are list indexes; `checked` holds product ids). With two or more categories,
 *  each is one box that ticks all its products, folded; a group inside works the same way. */
export function ProductChecklist({ products, checked, categories }: { products: Product[]; checked: string[]; categories: Category[] }) {
  const isChecked = (product: Product) => !!product.id && checked.includes(product.id);
  // A category's or group's box follows what is inside it: ticked when all of it is.
  const syncBoxes = (event: Event) => {
    const list = (event.currentTarget as HTMLElement).closest('#expenseProducts')!;
    for (const group of list.querySelectorAll('.check-group')) {
      group.querySelector<HTMLInputElement>('input.check-all')!.checked = [...group.querySelectorAll<HTMLInputElement>('input:not(.check-all)')].every((input) => input.checked);
    }
  };
  const tickAll = (event: Event) => {
    const box = event.currentTarget as HTMLInputElement;
    for (const input of box.closest('.check-group')!.querySelectorAll<HTMLInputElement>('input')) input.checked = box.checked;
    syncBoxes(event);
  };
  const fold = (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    document.getElementById(button.getAttribute('aria-controls')!)!.hidden = !open;
  };
  const row = (product: Product, label: string) => (
    <label class="check-row" key={product.id ?? product.name}>
      <input type="checkbox" value={products.indexOf(product)} checked={isChecked(product)} onChange={syncBoxes} />
      <span class="check-box" aria-hidden="true" />
      <span class="check-text">
        <strong>{label}</strong>
      </span>
    </label>
  );
  // Folded unless only some of what is inside is ticked, so the list stays short; the box still ticks it all.
  const box = (key: string, name: string, label: string, items: Product[], children: ComponentChildren) => {
    const ticked = items.filter(isChecked).length;
    const partly = ticked > 0 && ticked < items.length;
    const id = `check-${key}`;
    return (
      <div class="check-group" key={id}>
        <div class="check-group-head">
          <label class="check-row">
            <input class="check-all" type="checkbox" checked={ticked === items.length} onChange={tickAll} />
            <span class="check-box" aria-hidden="true" />
            <span class="check-text">
              <strong>{name}</strong>
            </span>
          </label>
          <button class="check-fold" type="button" aria-expanded={partly} aria-controls={id} aria-label={label} onClick={fold}>
            <Icon name="chevron-down" />
          </button>
        </div>
        <div class="check-variants" id={id} hidden={!partly}>
          {children}
        </div>
      </div>
    );
  };
  const rows = (items: Product[]) =>
    groupTiles(items).map((tile) => {
      const group = tile[0].group;
      if (!group) return row(tile[0], tile[0].name);
      return box(`group-${products.indexOf(tile[0])}`, group, t('expense.variantsOf', { name: group }), tile, tile.map((product) => row(product, variantLabel(product))));
    });
  const used = categories.map((category) => ({ name: category.name, items: products.filter((product) => inCategory(product, category.name)) })).filter((category) => category.items.length);
  if (used.length < 2) return <>{rows(products)}</>;
  return <>{used.map((category, index) => box(`category-${index}`, category.name, t('expense.productsOf', { name: category.name }), category.items, rows(category.items)))}</>;
}
