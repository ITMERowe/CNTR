// Product groups: variants (Poster A3, Poster A4) are ordinary products with a `group`; the group only gathers them into one Sell tile.
import { MAX_NAME } from './backup.ts';
import { generateUUID } from './data.ts';
import { GENERAL, groupedName, placedName, shortName } from './categories.ts';
import type { Product } from './types.ts';

export { groupedName, shortName };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** What a variant's Sell row shows: its name without the "Group " the editor added. */
export function variantLabel(product: Product) {
  const rest = shortName(product);
  return product.group && rest.startsWith(`${product.group} `) ? rest.slice(product.group.length + 1) : rest;
}

/** A group's identity: its name, within its category. '' for an ungrouped product. */
export const groupKey = (product: Product) => (product.group ? `${product.type ? `${product.type}\u0000` : ''}${product.group}`.toLowerCase() : '');

/** Sell tiles in order: an ungrouped product alone, a group's variants together where its first variant is. */
/** Tiles with the typed letters in a product's name or group name, any case; a group stays whole. */
export function searchTiles(products: Product[], query: string): Product[] {
  const wanted = query.trim().toLowerCase();
  const has = (text?: string) => !!text && text.toLowerCase().includes(wanted);
  return groupTiles(products).filter((tile) => tile.some((product) => has(product.name) || has(product.group))).flat();
}

export function groupTiles(products: Product[]) {
  const tiles: Product[][] = [];
  const byGroup = new Map<string, Product[]>();
  for (const product of products) {
    const key = groupKey(product);
    const tile = key ? byGroup.get(key) : undefined;
    if (tile) {
      tile.push(product);
      continue;
    }
    tiles.push([product]);
    if (key) byGroup.set(key, tiles[tiles.length - 1]);
  }
  return tiles;
}

/** The products in the same group as `source`. */
export function groupMembers(products: Product[], source: Product) {
  return source.group ? products.filter((product) => groupKey(product) === groupKey(source)) : [];
}

/** One row of the editor's group form; `id` is set for a variant that already exists. */
export interface VariantRow {
  id?: string;
  variant: string;
  price: number;
  cost: number;
  stock?: number;
  image?: string;
  weight?: number;
  grandPrize?: boolean;
}

const filled = (rows: VariantRow[]) => rows.filter((row) => row.id || row.variant.trim() || row.price || row.cost || row.stock || row.image);
const realName = (group: string, row: VariantRow) => groupedName(group, row.variant.trim()).slice(0, MAX_NAME);

export type GroupPlan = { ok: true; save: Product[]; remove: Product[] } | { ok: false; error: 'groupName' | 'noVariant' | 'twice' | 'nameTaken' | 'groupTaken'; name?: string };

/**
 * What saving the group form changes, or why it can't (then nothing is saved). `members` are the group's products before
 * the edit; `others` every other product, active or hidden. Existing variants keep their ids, so sales and expense links follow.
 */
export function planGroup(groupName: string, rows: VariantRow[], shared: { color: string; payments: string[]; type?: string; stock?: boolean; gacha?: boolean; wheelSized?: boolean; showOdds?: boolean }, members: Product[], others: Product[]): GroupPlan {
  const group = groupName.trim();
  if (!group) return { ok: false, error: 'groupName' };
  const kept = filled(rows);
  if (!kept.length) return { ok: false, error: 'noVariant' };
  const key = groupKey({ group, type: shared.type } as Product);
  if (others.some((product) => groupKey(product) === key)) return { ok: false, error: 'groupTaken', name: group };
  const save: Product[] = [];
  for (const row of kept) {
    const before = members.find((product) => product.id === row.id);
    const placed = placedName(before, shared.type || GENERAL, groupedName(group, row.variant.trim()), MAX_NAME);
    const name = placed.name;
    if (save.some((product) => same(product.name, name))) return { ok: false, error: 'twice', name };
    // Only a changed name is checked: older data may hold names differing only in case, and those must stay editable.
    if (name !== before?.name && nameTaken(name, others)) return { ok: false, error: 'nameTaken', name };
    // `type` undefined (not left out) so a variant moved to General drops it; in a Simple category an existing variant keeps its stock number, a new one gets none.
    const item: Product = { ...before, id: before?.id ?? generateUUID(), name, price: row.price, cost: row.cost, color: shared.color, payments: [...shared.payments], group, type: placed.type, image: row.image, stock: shared.stock ? (row.stock ?? 0) : before?.stock };
    delete item.prizes;
    delete item.gacha;
    delete item.wheelSized;
    delete item.showOdds;
    delete item.weight;
    delete item.grandPrize;
    save.push({ ...item, ...(shared.gacha && { gacha: true, ...(shared.wheelSized && { wheelSized: true }), ...(shared.showOdds && { showOdds: true }), weight: row.weight ?? 1, ...(row.grandPrize && { grandPrize: true }) }) });
  }
  return { ok: true, save, remove: members.filter((product) => !save.some((saved) => saved.id === product.id)) };
}

/** Puts the items with these ids in the order of `ids`, in the places they already take; the rest don't move. */
export function reorderByIds(list: Product[], ids: string[]) {
  const places = list.flatMap((item, i) => (ids.includes(item.id!) ? [i] : []));
  const sorted = places.map((i) => list[i]).sort((a, b) => ids.indexOf(a.id!) - ids.indexOf(b.id!));
  places.forEach((place, i) => (list[place] = sorted[i]));
}

/** Switching Group off: possible with exactly one variant, which becomes a normal product keeping its full real name. */
export function ungroup(group: string, rows: VariantRow[]) {
  const kept = filled(rows);
  return kept.length === 1 ? { id: kept[0].id, name: realName(group.trim(), kept[0]), price: kept[0].price, cost: kept[0].cost, ...(kept[0].stock !== undefined && { stock: kept[0].stock }), ...(kept[0].image && { image: kept[0].image }) } : null;
}

/** Names are identity, so two that differ only in case would look like one product: refused. `originalName` is the product being renamed. */
export function nameTaken(name: string, products: Product[], originalName: string | null = null) {
  return products.some((product) => same(product.name, name) && product.name !== originalName);
}
