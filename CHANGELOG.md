# Changelog

Each version starts with **Highlights**: a short list for users, shown first on the GitHub Release and as Google Play's "What's new" (keep it under 500 characters). The sections after it are the full list; put the biggest changes first in each, since a release page shows only the first 5 of each section.

## 0.2.4 (2026-12-16)

### Highlights
- New Compare page: pick events in place, see who netted more, bars and green or red changes
- Cleaner Products list: tap to edit, pencils and arrows line up
- Photos are saved smaller, as WebP
- A new date starts a new day by default

### Added
- Compare: a dropdown per event, a winner card, bars, percentage changes, Units sold / Expense items tabs.
- Old JPEG photos are converted to WebP at launch when that is smaller.

### Changed
- History shows the 3 newest past events; "Show all" opens the rest in a sheet. Dates fit one line, with the day count below only when over 1.
- The currency symbol takes the figure's color, so a deficit is red throughout.
- Products rows have no on/off switches and no payment methods; a group's pencil edits it, and its variants are plain lines.
- There is no switch to take a product off Sell; saving a hidden product puts it back.
- "New day when the date changes" is on by default, also for existing users who never saved a setting.
- Compare no longer shows net profit per day.
- Hold to delete: a deeper red in dark mode; a card stays readable while it fills.
- Variant cards: tighter fields, pictures keep their shape (square in compact mode).
- Backups with WebP photos cannot be restored on 0.2.3 or older.

### Fixed
- Price and stock no longer wrap mid-phrase on variant cards.

## 0.2.3 (2026-12-16)

### Highlights
- Smoother category switching, bundle picking and category folds
- Category chips in the editor show their colors
- Fixed: the tutorial's last tip no longer covers the Group switch

### Fixed
- The tutorial's closing note has its own step, so the bubble never covers the Group switch.

### Changed
- Switching category, picking a bundle and folding a category are animated.
- Category chips in the editor use the category's color.

## 0.2.2 (2026-12-15)

### Highlights
- Fixed: compact amounts showed 1.490.000 as "Rp 1M"
- Fixed: editing an expense of an old event no longer drops its product links
- Fixed: product pictures survive a damaged product list
- Bundle prices split in cents for USD, EUR and other cents currencies
- Sold-out tiles say Restock; Cash and QRIS buttons on a bundle have their own colors
- Clearer Indonesian copy, and a privacy note about backup files

### Fixed
- Compact amounts keep their decimals in IDR and JPY (1,49M, not 1M).
- Editing an expense in an older event keeps the products it was linked to, even if a category was renamed or deleted since.
- Pictures are never deleted at launch because a product list could not be read.
- The newest automatic backup is never the one that gets cleaned up, even if the phone clock was set back.
- Rounding dust no longer shows "-$ 0" on Sell or in Compare; a minus never shows on an amount that rounds to 0.
- A bundle in a cents currency splits to the cent ($10 for 3 is 3.34, 3.33, 3.33).
- A bundle of 3 counts as 3 sales on the Products card, like everywhere else.
- Exact break-even reads "Broke even", and an event of only free items names no top product.
- Compare's per-day figure rounds like the currency.
- Backups with oversized ids, colors or payment names are refused.

### Changed
- Sold-out tile halves say "Restock" instead of "Add".
- Cash and QRIS buttons on the bundle bar use the method's own color.
- Add expense and other sheets keep their buttons in view on a landscape phone.
- Privacy text: backup files in Documents/CNTR stay after uninstall.
- Indonesian: "pendapatan" and "laba" used consistently.

## 0.2.1 (2026-12-14)

Includes everything planned as 0.2.0, which was not released on its own.

### Highlights
- Categories: count stock, one price for all, and bundles
- Search on Sell, variant pictures, category colors
- Import products from a backup file
- Tablets: two and three columns
- Every delete is now hold-to-delete
- Fixed: cents on the Sell total, layouts on small phones, undo and stock

### Added
- **Categories** with their own color, simple or stock counting, one shared price and cost, and several optional bundles. Old data moves over once, with an automatic backup first.
- **Stock:** what is left shows on tiles, sold-out products can be restocked, and "Sold out last" moves them down.
- **Bundles:** pick the items on the grid and pay one price.
- **Search** on Sell, **variant pictures**, drag to reorder variants, and **Import products** from a backup.
- Expense "For products" is grouped by category.
- Highlights names the product that earned the most, when it is not the top seller by revenue.

### Changed
- Products folds into category, product and variant.
- Every delete is hold-to-delete.
- Tablets and landscape use the width: two-column edit pages and up to 3 Sell columns.
- The Sell line under the total reads "before costs" instead of "profit".
- Sold-out tiles show a light tint and a dashed edge instead of fading, so they stay readable.
- Compare's per-day figure counts only days with sales.

### Fixed
- An expense can be 0, e.g. stock already paid for at an earlier event.
- Cents: the Sell total and Compare no longer round them off; IDR and JPY never show decimals; an exact break-even no longer reads as a deficit.
- Undo gives back stock only when the sale took it.
- Launch reads the data once, and a sale no longer rebuilds product pictures.
- Small phones: the tab bar, day cards, expense rows and long names no longer run off or wrap badly, in English and Bahasa Indonesia.

## 0.1.2 (2026-12-02)

### Highlights
- Highlights: a short summary at the top of every ended event
- Reports: payment donut, By day / Combined switch, less scrolling
- Tablets: a sidebar instead of the bottom bar, tiles stack without gaps
- New app icon and a coral accent
- Smoother motion: liquid tab pill and switches
- Shorter tutorial: 5 steps
- Fixed: amounts with cents were saved 100x too big

### Added
- **Highlights** on ended events: up to 5 lines worked out from the event's own numbers (the result, the top product's share, the biggest cost and the sales it took to cover it, the busiest half-hour), in English and Bahasa Indonesia.
- **By day / Combined** switch on reports with 2+ selling days: ended events open on Combined, the live Event tab on By day.
- **End event** opens the ended event's report; Back goes to the new live event.
- **Payment-mix donut** next to a labelled legend (method, share, amount, sales).
- **Tablet sidebar**: from 720px wide the five tabs move to a left rail; the pill travels down and up.
- **New app icon** ("+1"): adaptive, themed (monochrome) and legacy launcher icons; `play-store-512.png` for the Play listing.

### Changed
- Coral orange accent (`#FD6E6E`) on primary buttons, switches, checkboxes and the tab pill.
- The tab pill moves like liquid (its edges spring separately) and covers the whole tab, icon and label; switches, the By day / Combined pill, folds and the Dark theme circle move the same way. Switching tabs only fades the screen in.
- Denser report: one KPI card, shorter expense rows, 2-line product rows; profit shown on every product row.
- Sell: tiles go into the shortest column on 2-3 column screens (now from 808px / 1168px); the header has no Revenue label; compact tiles are roomier.
- Tutorial cut from 30 steps to 5: sell with Cash, sell with QRIS, see today's totals, open Add product, make a group.
- Day cards say "before costs"; a past event's dates end on its last sale.
- Toasts stay 3 seconds; each sale is announced once to screen readers; the active tab is announced as current.

### Fixed
- Amounts with cents (USD, EUR, SGD, AUD, GBP, MYR) were saved 100x too big; those currencies now take cents.
- Ending an event twice in a row, or with unreadable stored data, could overwrite data; unreadable data is now kept aside.
- Switching tabs from the product editor dropped unsaved group edits; it now asks first.
- Turning a tablet to portrait left a tile column off screen; an empty Sell tab filled only half the row on tablets.
- Report rows overflowed at 320px with long names; Highlights said "+Infinity%" and "1 sales".
- Tile prices were too faint; the bottoms of letters like g and y were cut off in titles.
- The colour field works from the keyboard; small presets are 44px.

## 0.1.1 (2026-11-03)

### Highlights
- Product groups: one tile for a poster and its sizes, made on one page, foldable
- Link an expense to products so their cost isn't counted twice
- Tablets and landscape get 2 or 3 columns of tiles
- Hold to delete products, variants and expenses: the button fills red
- Tidier screens: one header row everywhere, denser product list
- Taps vibrate on more phones

### Added
- **Product groups**: turn on *Group with variants* in the product editor to make a group (e.g. Poster) and its variants (A3, A4, A5), each with its own price and cost, on one page. Sell shows one tile per group with a row per variant, compact by default; tap the group's name to fold it. Reports, History, Compare and CSV count the variants like any product.
- **Expenses for products**: an expense can be linked to products (*For products* switch). In that event those products count no per-item cost, so a print run isn't subtracted twice.
- **Tablets and wide screens**: 2 tile columns from 720px wide, 3 from 1080px; other pages keep a comfortable width. Drag works across columns.
- **Hold to delete**: products, groups, variants and expenses delete with a 0.7-second hold that fills the button red, instead of a dialog; big actions (End day, End event, Restore, delete an event) still ask.

### Changed
- One header row on every tab, with the title and its buttons on the same line; the Products list is denser (one line of price, profit and payment methods per product; a group's shared payments shown once).
- Delete is a labelled red button at the bottom of the product editor and of a past event, instead of a trash icon in the header.
- The group editor's variants read like a price list: one rounded row each, with a dashed *Add variant* line.
- An empty Products list is one dashed slot to tap, like the empty Sell tab.
- New type scale with clearer sizes and two weights; fewer sublabels; specific dialog titles ("Delete event?") and verb buttons.
- Sell buttons press in slightly when tapped; long sheets fade at the edges that scroll.
- Backups are smaller and big backups restore; CSV times are the phone's local time.
- The Event tab's Products cards show only days with sales.

### Fixed
- Taps didn't vibrate on some phones (the system accepted the haptic but played nothing).
- A field could stay hidden behind the keyboard.
- Very large data could stop the app from starting on Android (it's now read in pieces).
- The Sell tab could lag on every tap once History grew large.



### Highlights
- First release: tap-to-sell tiles, net profit after expenses, multi-day events, history and compare
- Hold a tile to drag it into your own order, or sort by today's best sellers
- Compact tiles fit more products on screen
- Bahasa Indonesia and a light theme
- Free items get their own counter
- A hands-on tutorial with practice data

### Added
- **Arrange the Sell counter**: hold a tile, then drag it up or down to move it (the order is saved; a hold never records a sale). The new ⋮ menu on Sell has *Sort by best sellers* (most sold today first; the order only changes when you come back to Sell, so tiles never move mid-rush) and *Compact tiles* (no price, one row per payment, so more tiles fit).
- **Bahasa Indonesia**: the whole app (screens, messages, the tutorial, backup errors) in English and Indonesian. A fresh install on an Indonesian phone starts in Indonesian; people updating stay in English until they choose it in Settings → Looks → Language. Month names follow the app language. Payment method names and CSV headers stay English.
- **Light mode**: Settings → Looks → Theme, a Light/Dark toggle. The phone's own setting only resolves the very first choice (then saved); it is not followed afterwards. Light uses VS Code Light+ colours; all text keeps ≥ 4.5:1 contrast.
- **Hands-on tutorial**: a 30-step tour on rails (like a game tutorial: only the highlighted button responds, the rest is dimmed) with practice products and events (sell, undo, add a product, expenses, End day, End event, edit a past event, Compare). Offered once on an empty first launch; replay from Settings → About → Show tutorial. The real data is put aside and comes back exactly as it was on Finish, Quit, or the next launch after a crash. No backup files are written during the tour, and Export/Restore wait until it ends.
- **Haptics and sound effects**: a tap on every sale, undo, stepper, switch and payment pick; a success buzz and soft chime on End day, End event, saved edits and exports; a warning buzz on refusals and failures. Settings → Sound → *Sound effects* turns the tones off (vibration stays).
- **Free items**: a price of 0 shows as "Free" and gets a plain counter instead of Cash/QRIS buttons, for tracking giveaways.
- Settings → Event → **New day when the date changes** (off by default): the first sale on a new date starts the next day by itself.
- If the live event's last sale is over 3 days old, CNTR asks whether to end it before the next con's sales land in it.
- Ending a day also makes a safety backup (replacing the previous one, unlike End event's), like ending an event already did.
- A past event's detail screen shows its date range and day count.

### Fixed
- Deleting a product no longer deletes any of its sales: they stay in every report under its name.
- A product's new price applies only to sales made after the change; earlier sales keep the price they were sold at.
- Leaving an edited past event with unsaved changes (another tab, Android back) asks first: Keep editing or Discard.
- A damaged saved event can no longer stop the app from starting.
- With *Compact money* on, amounts from 999,500 to 999,999 now show "1M" instead of "1.000K".
- Deleting an expense asks first.
- Escape closes every confirm sheet.
- Every page opens at its top (it kept the previous page's scroll position).
- The tile counters no longer risk being cut off with large system text.
- Saving an edited past event shows "Saving…" and locks Save, Cancel and Android back until the save is done (Cancel used to look like it cancelled while the save still went through).
- An empty day card says "No sales yet" instead of a misleading date.
- Leaving an edit with unsaved changes, and every other sheet, now blocks the page behind it and returns focus to Cancel on open, and to what opened it on close.
- Expense edit/delete buttons are a real 48px tap target, with more room between them.
- A genuinely empty event (no sales, no expenses, no products) shows one empty state with a "Go to Sell" button, instead of three stacked ones.
- Long product names no longer push a tile wider than the screen.
- Compare's button is hidden until there are 2 events to compare; comparing happens as soon as a 2nd is picked.
- The product editor's Price/Cost fields show the current currency's own symbol, not always "Rp".
- "Products · Day 1" only shows once there's more than one day.
- Renaming a product while *Sort by best sellers* is on no longer moves its tile to the end.
- Compact tiles: payment names no longer overlap their counts on small phones.
- Screens without header buttons no longer have an empty strip above their title; landscape keeps clear of side camera cutouts.
- Tutorial: the highlight follows rounded corners and stays on screen around full-width sheets; the name, price and cost steps wait for Next instead of moving on after one character; the background is dimmed less and only slightly blurred, so it stays readable.

### Security
- No INTERNET permission any more; a Content-Security-Policy; CSV cells that start like a formula are neutralised; file sharing limited to CNTR's own folders; the privacy text mentions Android's own Google account backup.
- Backup files with absurdly long names are rejected; name fields stop at 1,000 characters.
- Build tools: Vite 6 and a patched dependency, so no known vulnerabilities; the development server only listens on the computer it runs on.
- CI: read-only token, pinned third-party actions, guaranteed keystore cleanup.

### Changed
- **Products is now its own tab** (between Event and Sell), not a Settings submenu.
- **Compare events** rebuilt: the older event on the left, rows lined up across both events, the change from A under each B value, expense items with the same name added up, "—" for a missing expense, no green "better" colouring.
- "Profit" renamed to "Product profit" everywhere, so it is not confused with "Net profit" beside it.
- Sales by hour removed from the event report.
- Tab bar: solid background (no blur), a thin line marks the active tab instead of a pill; Sell, the middle tab, has its own always-filled, larger icon.
- Recent sales and Products: the colour bar runs the full height of the row.
- Version names come from `package.json`: releases are `0.1.0` (`CNTR_0.1.0.apk`, tag `v0.1.0`); other builds add their branch and CI run (`0.1.0-dev.36`). The internal `versionCode` (the CI run number) keeps rising, so every build still installs as an update over earlier ones (including the older `0.1.<build>` and `1.0.<build>` builds).
- The two explanation notes under Settings → Backup were removed (the About → Privacy text stays).
- Disabled buttons and unpicked payment chips are readable, not washed-out or untappable.
- The event name is now the Event screen's own title; the "CNTR" wordmark only shows on Sell.
- Cut the type scale (15 font sizes to 6, 7 weights to 3) and corner radii (4 sizes to 3).

## Earlier builds, named 1.0.x (branch `feature/signing-tests-about`)

### Changed (events)
- **Reports and Event are one always-live Event screen.** Every sale counts at once; no Save report, Save event report, Import sales or Clear buttons. 4 tabs: Event, Sell, History, Settings.
- **Multi-day events**: End day freezes the day (day cards on the Event screen; the Sell counters and revenue restart for the new day); End event names the event and moves it to History.
- **History** lists past events. Open one to view it, edit it (rename, fix Cash/QRIS counts per product per day, change expenses; saved after an automatic backup), delete it, or compare two.
- Net profit everywhere (including Compare) is product profit − expenses; it used to be revenue − expenses on the Event and Compare screens.
- Old saved reports are no longer shown (dropped, not deleted); the first launch saves one automatic backup that still contains them. Restoring an older backup restores its live sales and expenses.
- Changing a product's price no longer reprices sales from ended days.
- CSV export: one row per sale with the event name and day number.
- **Payment methods per product**: pick 1 or 2 of Cash, QRIS, Transfer, Card, E-wallet in the product editor. One method gives one full-width button on the tile. The payment mix, History edit and backups follow each product's methods. Existing products keep Cash + QRIS. Colours for the new methods are dataviz-validated (adjacent pairs) and always shown with the method's name.
- Tile text stays white down to 2.6:1 contrast (pink, green, orange tiles are white again); only lighter colours (yellow, beige, pastels) get dark text.
- **Settings reworked**: Products first (with a live "3 on the counter · 1 hidden" summary), then Event, Money, Sales data (CSV, labelled "Not a backup"), Backup (a plain "Last backup" row, Export, Restore, two short notes) and About.
- **Products screen**: "On the counter" and "Hidden" sections with counts; rows show price, profit per item and payment methods; tap a row to edit; the switch moves a product between sections; an Add product button at the end. The delete button left the rows: deleting is done in the product editor (works for hidden products too), always with a confirm.
- **No starter products**: a fresh install starts with an empty counter. Existing products are untouched.
- Settings → Event → *Products per day* (on by default): the Event screen's Products card is one collapsible card per day (the latest open); turn it off for one card for the whole event.
- A multi-key change (End event) is saved in one all-or-nothing write.

### Added
- **About screen** (Settings → About): version, license, a privacy statement (no account, server or internet; data stays on the phone) and the open-source licenses.
- **Automatic backups**: before ending an event, saving an edit to a past event or deleting one, CNTR writes a backup to `Documents/CNTR/auto` (newest 20 kept). If that backup fails, it asks before going ahead.
- **Release signing in CI**: with the release key in GitHub secrets, CI builds a release APK signed with one permanent key (installs as an update, keeping the data) and a Play `.aab`; without it, a debug APK as before.
- Browser tests in the repo (`tests/e2e`, `npm run test:e2e`), run in CI with the unit tests.

### Changed
- Product tiles use dark text on light colours (yellow, pink, green, orange, beige) so names and counts are readable; dark colours keep white text. The product editor preview follows the same rule.
- The Sell screen's revenue figure is 3/4 of its previous size, leaving more room for tiles.

### Fixed
- On narrow phones (320–360px) the Event screen's cards were wider than the screen when an expense had a long amount, cutting off the add and delete buttons.

## Previously unreleased (merged to `main` via PR #2)

### Changed
- **Data is now stored in SQLite on the phone** instead of WebView `localStorage`, which the OS may clear. The first launch after updating copies the existing data into the database, checks the copy, and leaves the old copy untouched; it runs once and cannot duplicate records.
- Saving no longer fails silently: if a write fails (e.g. the phone is out of storage), the change is kept, retried, and a warning stays on screen until it is saved.

### Added
- **Settings → Backup**: export all data as a JSON file (saved to `Documents/CNTR`, then the share sheet to keep a copy elsewhere), export sales as CSV, and restore from a backup. A restore checks the whole file first, saves a copy of the current data, then replaces everything in one step; a damaged or cut-off file is rejected with the reason and nothing changes.
- A clear note in Settings that uninstalling, clearing app data or losing the phone deletes the data.
- Unit tests (`npm test`, also run in CI) for migration, backup validation and CSV.

## 2026-10-26 (merged to `main` from `ui/revamp`)

### Changed
- New visual system: VS Code-dark surfaces, white ink accent, product colours as the hero, 4/8px spacing, one set of motion tokens. Designed with the ui-ux-pro-max (POS: Swiss minimal, high contrast, large targets) and dataviz skills.
- Sell tab: big revenue figure that counts up; tiles where each Cash/QRIS half is one large tap target with a separate undo; rolling counters; haptic feedback on the phone; tiles keep the original product colours with white text and icons.
- Reports: hero revenue, profit and average-sale tiles, a Cash/QRIS split bar with a labelled legend, a sales-by-hour chart (busiest hour highlighted, tap a column to read it), product rows with unsold products collapsed into one line.
- Event: net profit/deficit as the hero figure, revenue/profit/expenses tiles, empty state with an Import button.
- Dialogs are bottom sheets; the tab bar has labels and an animated active indicator; Settings is grouped; History shows product colours and payment chips; the product editor's colour field is a live preview of the tile.
- Subtle motion throughout (screen fade, staggered card/row entrance, bar growth, sheet slide, toast pop), all off with the system reduce-motion setting.
- Android back (button or gesture) now steps back inside the app: it closes the colour picker, options menu or sheet first, then follows the screen's back arrow, then returns to Sell; on Sell it puts the app in the background. Before, it closed the app. Adds `@capacitor/app`.
- Compact Sell tiles (4 fit on a 412×892 screen) and 2-column Event tiles.
- Small buttons (undo, Import sales, currency picker) have 44px tap areas; Products shows price and cost on separate lines so neither is cut off.

### Fixed
- The colour picker kept following the finger after Android cancelled a drag (e.g. a system back swipe).
- Very long amounts no longer push the page wider than the screen.
- Icons and the font no longer depend on the internet (they were loaded from Google Fonts, so offline the icons showed as words like "add" and "delete").

### Project
- Added an MIT `LICENSE`; rewrote the README (features, setup, Android builds, data and backup limits, testing, license) with screenshots in `docs/screenshots/`.
- Added `HANDOFF.md` for session-to-session context, and a rule in `CLAUDE.md`/`AGENTS.md` to read it first.
- Removed the unused `@types/node` dev dependency, the unused `escapeHtml` helper and an unused CSS class.

## 2026-10-26 (merged to `main`)

### Fixed
- Closing or opening the expense dialog no longer jumps the page to the top, and its handlers no longer pile up on every sale (they were re-attached on each render).
- Saving an inactive product edited from **Products** now works even if it is the first product opened.
- **Add product** no longer overwrites a product whose edit was abandoned earlier.
- Adding, editing or deleting an expense while viewing a saved event report now changes that report, not the live event.
- **Save event report** saves exactly what the event screen shows.
- Sales and event comparisons keep separate selections instead of clearing each other.
- Sales of deactivated products still appear in report breakdowns (they were counted in revenue but missing from the list).
- Product, report and expense names containing `<`, `&` or quotes are displayed as text instead of breaking the page.
- Renaming a product to an existing name is refused instead of silently merging the two.
- Corrupt saved data no longer prevents the app from starting.
- On a fresh install, **Products** now lists the default products.
- Compare screens no longer overflow off the right edge of the screen.
- The colour presets in the product editor no longer overflow the picker on phones (swatches had a 44px minimum width).
- Product names are no longer shrunk to 12px on phones narrower than 381px.
- Header buttons, the stats bar and the highlighted tab are now correct on every screen (e.g. no "add product" button inside the product editor, no "clear sales" on Compare).
- Changing the currency now updates the prices on the sales tiles immediately.
- The tap "bounce" on a sales counter plays fully (it was cut off halfway).
- The options menu closes when you tap elsewhere; Escape also closes the compare dialog.

### Changed
- **Capacitor 8** with Android target API 36 (required by Google Play since Aug 31, 2026). Minimum Android version is now 7.0 (API 24).
- Screens that show data are now **Preact** components (`src/views/`); state, report maths, navigation, product editor and colour picker moved out of `main.ts` into their own modules. `main.ts` went from ~2,250 to ~620 lines.
- Clearing sales, clearing the event, deleting a saved report and removing a product now ask for confirmation.
- Sales and event reports use the same product row layout: profit and revenue on the left, sales count and share on the right. Profit is green, zero is grey, losses are red.
- Consistent wording: "expense" everywhere, plural-aware counts, "Import sales" dialog, "Saved sales/event reports" in Settings.
- Negative amounts read `-Rp 410.000`.
- Consistent dialog buttons, form fields, row buttons and colour tokens; removed unused CSS.
- Faster rendering: settings are cached, saved reports are read once per render, and tile counts are computed in one pass.

### Build
- The APK workflow now runs on every branch, not only `main`; it uses `setup-android@v4` (v3 broke when Google removed the legacy SDK `tools` package) and is pinned to Ubuntu 24.04.
- Gradle 8.14.3, Android Gradle Plugin 8.13.0.
- Workflow actions moved to their Node 24 versions (`checkout`, `setup-node`, `upload-artifact` v7) ahead of GitHub retiring Node 20; the APK is now uploaded as a plain `.apk` instead of a zip.
- APKs are named `CNTR_<version>.apk` (e.g. `CNTR_1.0.42.apk`); `versionCode` and `versionName` come from the CI run number, so every build is a newer version.
- `dist/` and `node_modules/` are no longer tracked in git (CI builds them); `.gitignore` also covers signing keystores, env files, editor files and graphify caches.
- TypeScript now fails the build on unused code.
- Removed the obsolete `.graphify/` folder, the template Android example tests and an always-hidden button.
