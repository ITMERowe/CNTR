import { fmt, needsDarkText } from '../formatters';
import { FREE_PAYMENT, productPayments } from '../payments';
import { groupKey, groupTiles, shortName } from '../groups';
import type { Product } from '../types';
import type { IconName } from '../ui/icons';
import { Icon } from './Icon';
import { t, tn } from '../i18n';

const PAYMENT_ICONS: Record<string, IconName> = { Cash: 'banknote', QRIS: 'qr', Transfer: 'landmark', Card: 'credit-card', 'E-wallet': 'wallet', [FREE_PAYMENT]: 'gift' };

/** A long name shrinks first; a very long one also wraps to 2 lines, so it never grows the tile past the screen. */
function nameClass(name: string) {
  if (name.length > 14) return 'product-name is-wrap';
  return 'product-name';
}

/** The last counter change, so only that counter animates and in the right direction. */
export interface TapPulse {
  product: string;
  payment: string;
  direction: 'up' | 'down';
  id: number;
}

interface Props {
  products: Product[];
  /** Sales count per `${payment}\u0000${product}`. */
  counts: Map<string, number>;
  pulse: TapPulse | null;
  onAdd: (product: Product, payment: string) => void;
  onUndo: (product: Product, payment: string) => void;
  onEdit: (product: Product) => void;
  /** A group's half or minus: pick which variant in the sheet. */
  onChoose: (members: Product[], payment: string, mode: 'add' | 'undo') => void;
  onAddProduct: () => void;
  /** Asks how many to add to a sold-out product. */
  onRestock: (product: Product) => void;
  /** Sold out: a Stock category's product at 0 (Simple categories never are). */
  isOut: (product: Product) => boolean;
  /** The product's category counts stock; a number kept from before is not shown otherwise. */
  stocked: (product: Product) => boolean;
  /** Set while a bundle is being picked: each product is one pick tile (counts by name) instead of selling. */
  picking?: Picking;
  /** Searching mixes categories, so each tile says its own ("Poster Miku"). */
  withType?: boolean;
}

interface Picking {
  counts: Map<string, number>;
  onPick: (product: Product) => void;
  /** The minus: takes one pick of the product back out. */
  onUnpick: (product: Product) => void;
}

export function SalesGrid({ products, counts, pulse, onAdd, onUndo, onEdit, onChoose, onAddProduct, onRestock, isOut, stocked: counted, picking, withType }: Props) {
  const title = (product: Product) => (withType ? product.name : shortName(product));
  const groupTitle = (product: Product) => (withType ? [product.type, product.group].filter(Boolean).join(' ') : product.group!);
  if (!products.length) {
    return (
      <button class="grid-empty" type="button" onClick={onAddProduct}>
        <strong>{t('sell.empty')}</strong>
        <span>{t('sell.emptyText')}</span>
      </button>
    );
  }

  // While picking, a product is one small tile: the whole of it picks, and minus shows once it has a pick.
  const pickTile = (product: Product, name: string, members: Product[] | undefined, index: number) => {
    const names = (members ?? [product]).map((item) => item.name);
    const count = names.reduce((sum, item) => sum + (picking!.counts.get(item) ?? 0), 0);
    const out = (members ?? [product]).every((item) => isOut(item) || item.price === 0);
    const soldOutAll = (members ?? [product]).every(isOut);
    const stocked = (members ?? [product]).filter((item) => counted(item) && item.stock !== undefined);
    const sub = soldOutAll ? t('stock.soldOut') : stocked.length ? t('stock.left', { count: stocked.reduce((sum, item) => sum + item.stock!, 0) }) : members ? tn('count.variant', members.length) : product.price ? fmt(product.price) : t('price.free');
    const payment = payMethods(product)[0];
    return (
      <article class={`${needsDarkText(product.color) ? 'tile on-light' : 'tile'} tile-pick${out ? ' is-out' : ''}`} key={`pick:${members ? groupKey(product) : product.name}`} data-product={product.name} data-group={members && product.group} style={{ '--tile': product.color, '--i': index }}>
        <div class="tile-pay tile-pay-single">
          <div class="pay" data-payment={payment}>
            <button class="pay-add" type="button" data-payment={payment} data-action="plus" disabled={out} aria-label={t('bundle.pickLabel', { name, count })} onClick={() => (members ? onChoose(members, payment, 'add') : picking!.onPick(product))}>
              <span class={nameClass(name)}>{name}</span>
              <span class="pick-sub">{sub}</span>
              {!out && <Icon name="plus" />}
            </button>
            {count > 0 && <span class="pick-badge" aria-hidden="true">{count}</span>}
            <button class="pay-undo" type="button" data-payment={payment} data-action="minus" disabled={count === 0} aria-label={t('bundle.drop', { name })} onClick={() => (members ? onChoose(members, payment, 'undo') : picking!.onUnpick(product))}>
              <Icon name="minus" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  // Tapping a gacha tile opens a machine or a wheel, so it says so before the tap.
  const cue = (product: Product) => (product.prizes || product.gacha) && <span class="tile-gacha" role="img" aria-label={t('gacha.title')}><Icon name="gacha" /></span>;
  // A group says its halves open a variant sheet; a gacha group already has its dice.
  const groupCue = (product: Product) => cue(product) || <span class="tile-gacha" role="img" aria-label={t('product.variant')}><Icon name="variants" /></span>;
  const row = (product: Product) => <TilePay product={product} counts={counts} pulse={pulse} onAdd={onAdd} onUndo={onUndo} onRestock={onRestock} out={isOut(product)} />;
  const head = (product: Product) => (
    <div class="tile-head">
      <div class="tile-meta">
        <h2 class={nameClass(title(product))}>{cue(product)}{title(product)}</h2>
        <Price stocked={counted(product)} product={product} out={isOut(product)} />
      </div>
      <button class="tile-edit settings-btn" type="button" aria-label={t('edit.named', { name: product.name })} onClick={() => onEdit(product)}>
        <Icon name="pencil" />
      </button>
    </div>
  );

  return (
    <>
      {groupTiles(products).map((tile, index) => {
        const [first] = tile;
        if (picking) return pickTile(first, first.group || shortName(first), first.group ? tile : undefined, index);
        const base = needsDarkText(first.color) ? 'tile on-light' : 'tile';
        const className = tile.every(isOut) ? `${base} is-out` : base;
        const style = { '--tile': first.color, '--i': index };
        if (!first.group) {
          return (
            <article class={className} key={first.name} data-product={first.name} style={style}>
              {head(first)}
              {row(first)}
            </article>
          );
        }
        // A group is one tile: its halves open the variant sheet. A Free variant is picked there, not a half of its own.
        const all = [...new Set(tile.flatMap(payMethods))];
        const paid = all.filter((method) => method !== FREE_PAYMENT);
        // Once a Free one has gone, its half shows so it can be seen and taken back.
        const freeSold = tile.some((product) => counts.get(`${FREE_PAYMENT}\u0000${product.name}`));
        const methods = !paid.length ? all : freeSold ? [...paid, FREE_PAYMENT] : paid;
        const out = tile.every(isOut);
        const price = tile.every((product) => product.price === first.price) ? (first.price ? fmt(first.price) : t('price.free')) : '';
        return (
          <article class={`${className} tile-group`} key={`group:${groupKey(first)}`} data-product={first.name} data-group={first.group} style={style}>
            <div class="tile-head">
              <div class="tile-meta">
                <h2 class={nameClass(groupTitle(first))}>{groupCue(first)}{groupTitle(first)}</h2>
                {out ? <span class="tile-stock">{t('stock.soldOut')}</span> : <span class="product-price">{price || tn('count.variant', tile.length)}</span>}
              </div>
              <button class="tile-edit settings-btn" type="button" aria-label={t('edit.named', { name: first.group })} onClick={() => onEdit(first)}>
                <Icon name="pencil" />
              </button>
            </div>
            <TilePay product={{ ...first, name: first.group }} members={tile} methods={methods} counts={counts} pulse={pulse} onAdd={(_, payment) => onChoose(tile, payment, 'add')} onUndo={(_, payment) => onChoose(tile, payment, 'undo')} onRestock={() => onChoose(tile, methods[0], 'add')} out={out} />
          </article>
        );
      })}
    </>
  );
}

/** "Sold out" takes the price's place (compact tiles keep it), so selling the last one never grows the tile. */
function Price({ product, out, stocked }: { product: Product; out: boolean; stocked: boolean }) {
  if (out) return <span class="tile-stock">{t('stock.soldOut')}</span>;
  // A Stock category shows what is left, not the price.
  if (stocked && product.stock !== undefined) return <span class="product-price">{t('stock.left', { count: product.stock })}</span>;
  return <span class="product-price">{product.price === 0 ? t('price.free') : fmt(product.price)}</span>;
}

/** A free product has nothing to pay with: one plain counter instead of per-payment-method buttons. */
const payMethods = (product: Product) => (product.price === 0 ? [FREE_PAYMENT] : productPayments(product));

/** A product's payment buttons: one per method (or one Free counter), each with its count and undo. */
function TilePay({ product, members, methods, counts, pulse, onAdd, onUndo, onRestock, out }: { members?: Product[]; methods?: string[]; product: Product; counts: Props['counts']; pulse: TapPulse | null; onAdd: Props['onAdd']; onUndo: Props['onUndo']; onRestock: Props['onRestock']; out: boolean }) {
  const payments = methods ?? payMethods(product);
  // A group's half counts all its variants.
  const names = members ? members.map((member) => member.name) : [product.name];
  return (
    <div class={payments.length === 1 ? 'tile-pay tile-pay-single' : 'tile-pay'}>
      {payments.map((payment) => {
        const count = names.reduce((sum, name) => sum + (counts.get(`${payment}\u0000${name}`) ?? 0), 0);
        const pulsed = pulse && names.includes(pulse.product) && pulse.payment === payment ? pulse : null;
        return (
          <div class={`pay${count ? ' is-sold' : ''}${out ? ' is-out' : ''}`} data-payment={payment} key={payment}>
            <button
              class="pay-add"
              type="button"
              data-payment={payment}
              data-action="plus"
              aria-label={members && !out ? t('sell.chooseLabel', { name: product.name, payment }) : out ? (product.prizes ? `${product.name}: ${t('stock.soldOut')}` : t('stock.restockTitle', { name: product.name })) : t('sell.addLabel', { payment, name: product.name, count })}
              onClick={() => (out ? onRestock(product) : onAdd(product, payment))}
            >
              <span class="pay-label">
                {/* A half with sales keeps its method, so its undo stays readable. */}
                <Icon name={out && !count && !product.prizes ? 'plus' : (PAYMENT_ICONS[payment] ?? 'banknote')} />
                <span class="pay-name">{out && !count ? t(product.prizes ? 'stock.soldOut' : 'stock.restockShort') : payment}</span>
              </span>
              <span class="pay-count" aria-hidden="true">
                {/* Re-keying on each change restarts the roll animation. */}
                <span key={`${count}-${pulsed?.id ?? 0}`} class={`payment-value roll-${pulsed?.direction ?? 'none'}`} data-counter-for={payment}>
                  {count}
                </span>
              </span>
              <span class="pay-plus" aria-hidden="true">
                <Icon name="plus" />
              </span>
            </button>
            <button
              class="pay-undo"
              type="button"
              data-payment={payment}
              data-action="minus"
              aria-label={t('sell.undoLabel', { payment, name: product.name })}
              disabled={count === 0}
              onClick={() => onUndo(product, payment)}
            >
              <Icon name="minus" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
