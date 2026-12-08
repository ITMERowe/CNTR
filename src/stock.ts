// Stock mode rules. Type-only imports plus explicit extensions, so Node can test it directly.
import type { Product } from './types.ts';

export const soldOut = (product: Product) => product.stock !== undefined && product.stock <= 0;

/** The type chip Sell shows; the editor sets it to what was just saved. Not stored. */
export const stockView = { type: '' };

export const productTypes = (products: Product[]) => [...new Set(products.map((product) => product.type ?? ''))];

/** Adds `delta` to the product with this id in every list that holds a copy. False when it has no stock (Simple mode, deleted). */
export function changeStock(lists: Product[][], id: string | undefined, delta: number) {
  let changed = false;
  for (const list of lists) {
    for (const product of list) {
      if (!id || product.id !== id || product.stock === undefined) continue;
      product.stock = Math.max(0, product.stock + delta);
      changed = true;
    }
  }
  return changed;
}

/** Product names after moving the tile holding `name` to place `to` among the tiles of its own type; other types stay put. */
export function tilePlace(tiles: Product[][], name: string, to: number) {
  const moved = tiles.find((tile) => tile.some((product) => product.name === name));
  const next = [...tiles];
  if (moved) {
    const slots = tiles.flatMap((tile, i) => (tile[0].type === moved[0].type ? [i] : []));
    const same = slots.map((i) => tiles[i]).filter((tile) => tile !== moved);
    same.splice(to, 0, moved);
    slots.forEach((slot, i) => (next[slot] = same[i]));
  }
  return next.flat().map((product) => product.name);
}
