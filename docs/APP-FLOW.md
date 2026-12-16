# App flow

How a seller moves through CNTR, screen by screen. Code-level navigation (`openScreen`, back button) is in [ARCHITECTURE.md](ARCHITECTURE.md#navigation); the look is in [DESIGN.md](DESIGN.md).

## First launch

1. Empty app → offered the **tutorial** once (6 steps on practice data: sell with Cash, sell with QRIS, see the totals, open Add product, try Group with variants, then a closing note; real data comes back exactly on Finish, Quit, a crash or a reload). Replay: Settings → Show tutorial.
2. Language follows the phone on a fresh install; theme is resolved from the phone once, then it's the user's choice.
3. No starter products: the Sell tab's empty state leads to **Add product**.

## Tabs (bottom bar on phones; a left rail from 720px wide; same order)

Switching tab from the product editor with changed group rows asks first (Keep editing / Discard), like Back does. A past event's date range runs from its start to its **last sale**, not the day it was ended (a forgotten live event is often ended days later).

| Tab | What it's for |
|---|---|
| **Event** | The one live event: totals, day cards, expenses, Products card (days with sales only), End day / End event |
| **Products** | Every product by category, hidden ones last; groups foldable; tap a row (or a group's pencil) to edit, saving a hidden one puts it back on Sell, + (top right) to add a product or category |
| **Sell** (home) | Title row (+ to add, ⋮ options), revenue hero, then one tile per product or group; tap a payment half to sell, − to undo |
| **History** | Past events (the 3 newest; "Show all" opens them all in a sheet; tap to open, edit or compare) and recent sales |
| **Settings** | Event, Money, Looks, Sound, Sales data, Backup, About |

## Selling (the main loop)

1. Sell tab → tap the payment half (Cash, QRIS, …) of a tile: one sale at that product's current price, a light tap + tone.
2. Wrong tap → − on that half undoes the last sale of that product and payment.
3. Groups: one tile; a payment half opens the variant sheet, and its − takes back the group's latest sale with that payment. Compact tiles (⋮ menu) make every tile shorter.
4. ⋮ menu: Sort by best sellers (today's units) or hold a tile 400 ms and drag to reorder.
5. Sell shows **today only**; the Event tab shows the whole event.

## Products

1. Add / edit opens the product editor: category, name, price, cost, payment methods (1–2), colour.
   - **Category** chips list the existing categories (made on the Category screen, never in the editor). Editing picks the product's own; adding picks Sell's chosen category, else General. General always exists (also on a fresh install), so a first product can be added at once. Should the list ever be empty, the picker is an **Add category** button (leaving with changes asks Keep editing / Discard first) and Save says "Pick a category first".
   - The fields follow the picked category at once and nothing is written until Save: **Price** (and each variant's) is hidden for a One price category and the product saves at that price; **Stock** (and each variant's) shows only for a Stock category; a product saved into a Simple category keeps a stock number it already has (not counted there), and a new one gets none. "Saved as sold out" shows only for a Stock category.
   - Variant order: hold a card (not a text field) and drag; the page scrolls near its edges. Save keeps the order for Sell's variant sheet.
   - Colour: a new product takes its category's colour (the app accent when it has none) and follows a category change until the seller picks another. Changing a category's colour later leaves its products as they are.
   - Names (one rule, `placedName` in `categories.ts`, shared with Delete-moves of a category): every category but General puts its name in front ("Poster Miku", "Sticker Cat"), unless the name already starts with it ("Poster Art" moved into Poster stays "Poster Art"); General adds nothing. Saving without changing the category or the name never changes the name or category, even for a name that doesn't follow the rule ("Mug" in General (stock)). A new product nobody has typed in yet refills when another category is picked (a Stock category with a group copies its rows).
2. **Group with variants** switch: group name, shared colour and payments, one card per variant (picture, name, price, cost, stock; price hidden for One price, stock shown for Stock). Any variant opens the whole group. Removing a row is held (see Delete); leaving with changes asks Keep editing / Discard.
3. Hiding a product keeps its sales; deleting never deletes sales. A sale keeps the price it was sold at.
4. **Delete** (the red "Hold to delete" button under Save) is **held**: press and hold about 0.7 s while it fills red, and the product (or the whole group) is deleted, no dialog. A variant row's ✕ is held the same way, and Save then asks nothing more. A tap only shows "Hold to delete"; letting go early, sliding off or scrolling cancels. From a keyboard or screen reader it asks "Delete product?" / "Delete group?" instead.
5. **Categories** (top of the Products tab, own + in their card header): one row per category with its counting and product count; tap to open the Category screen: colour (optional), name (required, up to 100 characters, unique without case; General cannot be deleted, since products without a category belong to it; it can be renamed, which changes no product name or type: the category is stored with `default: true` and keeps those products), Counting (Simple / Stock chips), Pricing (One price / Per product chips; One price shows the price and the cost, both required, and every product in it takes them: the product editor hides both; a category saved before cost existed keeps each product's own cost until it is saved with one), Bundle (how many items, price for all; Stock only, both empty = none; a category switched to Simple keeps its bundle, hidden). Save that would change product prices asks "Change prices?" with how many, and writes only on Change. Renaming swaps the old name in front of its products for the new one ("Poster Miku" becomes "Print Miku"; the prefix is matched in any case; a name without it, like "Mug" in General (stock), stays as it is, so names that carry the category prefix follow it and no data is lost) and their live sales follow, and Sell stays on it if it was showing it; past events keep the old names; renaming back does not always restore a name (one that already started with the new category name is cut to the old prefix, and the prefix's letter case is not kept); a rename that would repeat a product name (another product's, or two of its own products ending up with one name, even one differing only in case) is refused with the names listed. **Delete category** (under Save): with no products a plain confirm; with products a sheet lists the other categories to move them to (one where a name would repeat is disabled, with the names), then a confirm that says the price change if the target has one price; with no usable target it says "Add another category first". Moving into General drops the category and its name prefix ("Badge Miku" becomes "Miku"); a clash is checked on those names, also between the moved products themselves. Stock numbers stay. Back with unsaved changes asks Keep editing / Discard, as in the product editor. While the category update waits on damaged old data, Save and Delete only say categories are not saved yet (restore a backup first); nothing changes and the screen stays open.

**Search (Sell):** magnifier → type; filters on each letter, any case, by product or group name, across all categories. Closes with the magnifier, Android back, or leaving Sell. Opening it ends a bundle pick.

## Stock and Simple categories on Sell

- There is no Stock mode switch: each category's Counting decides (one product list). Sell shows one chip per category above the tiles (hidden when there is only one); the first is picked until the seller picks another or saves a product into one. Only the picked category's tiles show.
- Sell, a group (owner, 2026-12-10): tap Cash/QRIS on its tile, then the variant in the sheet. A sold-out card opens Restock. Back, × or a tap outside closes the sheet without selling. A variant's picture is added in the product editor, on its card (refused with a message when storage is full).
- Products tab (owner, 2026-12-10): one section per category with its edit button, categories and groups folded (closed again after a restart); a hidden variant stays in its group, marked Hidden. The header `+` asks product or category (Back closes it).
- A Stock category's tiles show only "Sold out", no count or low-stock warning (owner, 2026-12-08); counts are in the Products tab (`N left` / `Sold out`, Stock categories only). A Simple category's tiles never sell out, a sale there leaves any kept stock number alone, and its Products rows show no stock.
- A Stock category can have several bundles, none by default (Category screen → Bundle switch, then Add bundle; × removes one; two of the same size are refused). Sell then shows one switch per bundle, one on at a time, (a bundle kept on a category switched to Simple stays hidden): taps pick items, a sheet over the tab bar lists them with their progress and price (× removes one, Cancel drops all), and Cash or QRIS in the sheet records the bundle and turns the switch off. A product with no stock number can be picked any number of times (it is not counted); a counted one only up to its stock. Changing category drops the picks; the sheet covers the tabs, so Cancel comes before leaving Sell. A minus takes a single sale first; if only a bundle matches, it asks, then removes the whole bundle. At 0 the sell buttons turn dashed; tapping one asks how many to add. Undo stays. Saving a product with no stock says it is saved as sold out. Leaving the editor with unsaved changes asks first, for any product.
- Editor (see Products): a Stock category shows Character and variant rows with Stock, and the stock number is saved (empty = 0, saved as sold out). A new product in a Stock category that has a group starts with that group's variants, prices and costs, stock empty. Editing sets the exact stock.

## Event lifecycle

1. There is always exactly one live event; its name defaults to "Event {date}".
2. **Expenses**: Event tab → +. The amount may be 0 (e.g. stock printed for an earlier event, still linked to its products); empty is not accepted. Optional **For products** switch links the expense to products: those products then count no per-item cost in this event. With two or more categories the list is one folded box per category (ticks all its products); open it to pick single ones. An expense's trash is held to delete, like product Delete (keyboard / screen reader: "Delete expense?").
3. **End day** (confirm): closes the day, writes one replacing day backup. Or automatically with "New day when the date changes" (on by default).
   While one automatic backup is still being written, a second destructive action does nothing and shows "Still saving, try again".
4. **End event** (name it; "No expenses recorded. Are you sure?" when there are none): moves it to History, writes a timestamped automatic backup (newest 20 kept), starts a new live event, and opens the ended event's report (Highlights first); its Back goes to the new live event.
5. "Still at {name}?" asks when the last sale is over 3 days old.

## History

1. Past event → its report (same layout as the Event tab), opening with **Highlights**: up to 5 plain sentences worked out from its numbers (result and break-even gap, best day, top group, top earner when it differs, biggest expense, busiest half-hour). With 2+ days of sales a **By day / Combined** switch sits above the Products: ended events open Combined, the live Event tab By day; the choice isn't saved (it replaced the old Settings → Products per day). Edit → change counts, expenses, name; leaving a changed edit asks Keep editing / Discard. "Delete event" (red, under the report) asks "Delete event?" (a dialog, not a hold: it drops a whole event).
2. Compare: pick 2 events; the older is A, B shows the change. On the page: change either event from its dropdown, switch between Units sold and Expense items.

## Data safety

- Everything stays on the phone (SQLite). Export backup / Restore from backup / Export sales as CSV live in Settings. Restore replaces all data and keeps a safety copy first. Import products (same section) asks ("Add 2 products and 1 category …?" when it brings new categories), then adds only the products of a backup file that are not here yet, and any category they need; sales, events and settings stay.
- After the one-time category update, if two products had the same name (one from each old list), a "Products renamed" message lists the renames (old → new). It is stored with the update and shows at each start until closed (also if the app was killed first or the tour came first); closing it goes on to the stale-event check.
- Nothing needs an account or internet.
- Big actions keep a dialog: End day, End event, Restore. Every delete is held instead (product, group, variant, picture, bundle, expense, category, past event); a keyboard or screen-reader press asks first where something saved would go. A category with products then asks where they move.

**Keep this file current:** a change that adds, removes or reorders a screen, step or confirm belongs here in the same commit.
