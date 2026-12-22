export type Currency = 'IDR' | 'USD' | 'EUR' | 'SGD' | 'AUD' | 'GBP' | 'JPY' | 'MYR';

/** One entry of a capsule gacha's prize pool: a product, or every product of a category. */
export interface Prize {
  productId?: string;
  category?: string;
  /** How likely against the other entries (a category is drawn first, then an item in it: gacha.ts). */
  weight: number;
  grand?: boolean;
}

export interface Product {
  /** A capsule gacha: a pull at this product's price wins one of these. */
  prizes?: Prize[];
  /** Links sales to the product (a new product reusing a deleted one's name gets a new id). Given at load to older data. */
  id?: string;
  name: string;
  price: number;
  cost: number;
  color: string;
  /** 1 or 2 of PAYMENT_METHODS (payments.ts); missing on older data, which means Cash + QRIS. */
  payments?: string[];
  /** Group name (e.g. "Poster"): products sharing it are one tile on Sell, with the group's colour and payments. Reports ignore it. */
  group?: string;
  /** A variant's picture (small WebP or JPEG data URL), shown in Sell's variant sheet. Past events don't keep it. */
  image?: string;
  /** The product's category name (e.g. "Poster"); none means General. A named category starts the full name. */
  type?: string;
  /** How many are left, used in Stock categories. A new product in a Simple category has none; one moved there keeps its number. */
  stock?: number;
  /** A Gacha group: a sale is a wheel spin that picks the variant. Set on every variant, like the shared payments. */
  gacha?: boolean;
  /** Gacha: one slice per variant, sized by its weight, instead of equal slices repeated. Same odds. */
  wheelSized?: boolean;
  /** Gacha: the wheel prints each variant's chance. */
  showOdds?: boolean;
  /** Gacha: the variant's number of slices (0 = off the wheel); none means 1. */
  weight?: number;
  /** Gacha: winning it gets the bigger celebration. */
  grandPrize?: boolean;
}

export interface SaleRecord {
  product: string;
  /** The product's id; missing on sales from before ids, which match by name. */
  productId?: string;
  price: number;
  cost: number;
  payment: string;
  timestamp: Date;
  /** Shared by the sales of one bundle; `price` is then the item's part of the bundle price. */
  bundleId?: string;
  /** Whether the sale took 1 from stock, so undo gives back only what was taken; missing on older sales. */
  stockTaken?: boolean;
  /** A capsule pull: the capsule product's id. `product` is what was won, at the pull's price. */
  gachaId?: string;
}

/** Old Stock mode bundle: `size` items of one type for `price`. Categories hold bundles now; read only by the update. */
export interface Bundle {
  type: string;
  size: number;
  price: number;
}

export interface HSV {
  h: number;
  s: number;
  v: number;
}

export interface EventCost {
  id: string;
  name: string;
  amount: number;
  /** Products this expense pays for (e.g. a print run): in its event they subtract no item cost (see withLinkedCosts). Optional; older data has none. */
  productIds?: string[];
}

/** The live event's name and day breaks; its sales and expenses are the live `cntrSales` and `cntrEventCosts`. */
export interface LiveEventMeta {
  id: string;
  /** null: show the default name ("Event <date of the first sale>"). */
  name: string | null;
  startedAt: string;
  /** ISO times End day was pressed. */
  dayBreaks: string[];
  /** The break-even celebration has played for this event. */
  brokeEven?: boolean;
}

/** A finished event in History. `products` is a snapshot of what it sold (colours and prices for edits). */
export interface PastEvent {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string;
  dayBreaks: string[];
  products: Product[];
  sales: SaleRecord[];
  expenses: EventCost[];
}

export interface AppSettings {
  currency: Currency;
  compactMoney: boolean;
  /** The first sale on a new calendar date starts a new day by itself (as if End day had been pressed). */
  newDayOnDateChange: boolean;
  /** Sell: best sellers today first (re-sorted only when Sell is opened, so a tile never moves mid-tap). */
  autoSort: boolean;
  /** Sell: sold-out tiles go after the rest (frozen like the best-seller order). */
  soldOutLast: boolean;
  /** Sell: shorter tiles (no price, smaller counters), so more fit on screen. */
  compactTiles: boolean;
  /** Soft tones on sales, undo and finished actions (vibration is separate and always on). */
  sound: boolean;
  /** The update notice asks GitHub for the newest version number, at most once a day. */
  updateCheck: boolean;
  /** Colour theme. Resolved from the phone's own setting once, the first time there is no stored choice yet; after that it is just Light/Dark, chosen in Settings. */
  theme: 'light' | 'dark';
  /** App language; chosen once on first launch (see initialLanguage), then only by the user. */
  language: 'en' | 'id';
}

/** The top level above products. `counting` decides if its products have stock; `pricing` if one price covers them all. */
export interface Category {
  name: string;
  counting: 'simple' | 'stock';
  pricing: 'category' | 'product';
  /** The seller's colour for its chip and headers (#RRGGBB); none = the app's own. Products keep their own colours. */
  color?: string;
  /** Pricing 'category': the one price, and the one cost. A category saved before cost existed has no cost: its products keep their own. */
  price?: number;
  cost?: number;
  /** Stock categories only: `size` items for `price`. */
  bundles?: { size: number; price: number }[];
  /** The one bundle of older data and backups: read through `bundlesOf`, never written again. */
  bundle?: { size: number; price: number };
  /** The category that holds products with no type; it may be renamed, never deleted. Missing everywhere = the one named General. */
  default?: true;
}
