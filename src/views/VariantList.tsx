import { fmt } from '../formatters';
import { variantLabel } from '../groups';
import type { Product } from '../types';
import { Icon } from './Icon';
import { t } from '../i18n';

interface Props {
  members: Product[];
  count: (product: Product) => number;
  isOut: (product: Product) => boolean;
  stocked: (product: Product) => boolean;
  /** Picking a bundle: sold out and Free variants can't go in. */
  picking: boolean;
  onChoose: (product: Product) => void;
}

/** The variant sheet: a picture, name, price and what is left per variant. */
export function VariantList({ members, count, isOut, stocked, picking, onChoose }: Props) {
  return (
    <div class="variant-grid">
      {members.map((product) => {
        const n = count(product);
        const out = isOut(product);
        return (
          <button class={`variant-card${out && !picking ? ' is-out' : ''}`} type="button" key={product.name} data-variant={product.name} disabled={picking && (out || product.price === 0)} onClick={() => onChoose(product)}>
            <span class="variant-thumb">{product.image ? <img src={product.image} alt="" /> : <Icon name="package" />}</span>
            <strong>{variantLabel(product)}</strong>
            {/* Two lines: joined, they wrap mid-phrase in a narrow card. */}
            <small>{product.price ? fmt(product.price) : t('price.free')}</small>
            {(out || (stocked(product) && product.stock !== undefined)) && <small>{out ? t('stock.soldOut') : t('stock.left', { count: product.stock! })}</small>}
            {out && !picking && <small class="variant-restock">{t('stock.add')}</small>}
            {n > 0 && <small class="variant-sold">{picking ? `×${n}` : t('sell.groupSold', { count: n })}</small>}
          </button>
        );
      })}
    </div>
  );
}
