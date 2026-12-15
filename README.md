# Chantaly

Chantaly is a Lebanese food storefront in English and Arabic with a private order and kitchen dashboard. Customers request a delivery day and time of day. Chantaly confirms the details directly and collects payment on delivery. Website and phone orders use one SQLite database.

![Chantaly storefront showing the chef mark, Lebanese platter and menu](docs/storefront.jpg)

[Arabic storefront on mobile](docs/storefront-ar.jpg) · [Owner dashboard with test orders](docs/orders.jpg)

## Run locally

Use Node.js 24.13 or newer and npm. The project uses Node’s built-in SQLite driver. Node 24.13 may print an experimental SQLite warning.

```sh
npm ci
npm run dev
```

1. Open the [storefront](http://127.0.0.1:4173/) or the [owner dashboard](http://127.0.0.1:4173/owner).
2. On the first local visit to the dashboard, create a password of at least 12 characters. There is one owner account and no default password. This setup screen is available only on the loopback development server and disappears after setup.
3. In **Menu**, edit the product titles, descriptions, photos, selling units, box contents and USD prices. Expand **Arabic translation** to add Arabic text. Missing translations fall back to English.
4. Place a test order and check **Orders → Pending**. Confirm it, then open **Kitchen** for the requested day.

The first development run creates ten editable sample products and zero orders. Example prices, descriptions, photos and box contents need Chantaly’s approval before launch. Changes persist across restarts. **Orders placed in this app are saved**, including local test orders. Automated tests use separate temporary databases.

The dev server watches browser code. Refresh the browser after changes. Restart the server after changing backend files, public assets or environment variables. Stop it with Ctrl+C.

## Brand and theme

The storefront takes its cues from Chantaly’s chef illustration, burgundy lettering, warm cream backgrounds and Lebanese party platters. The dashboard uses the same typography and colors with lighter surfaces, compact controls and clear rows for kitchen work.

### Typography

The browser loads variable WOFF2 files locally. [Font declarations](src/fonts.css) map the internal CSS names to Fontsource packages. [Base styles](src/base.css) define the active font stacks and switch them for right-to-left content.

| Typeface | CSS name | Use |
| --- | --- | --- |
| Fraunces | `Fraunces` | English headings and wordmark. The hero uses weight 580 with an italic second line at 510. The wordmark uses 780 and softer letterforms. |
| DM Sans | `DM` | English body copy, controls, order tables and prices. Most text uses weights 400 to 700. |
| Noto Naskh Arabic | `Naskh` | Arabic display headings, with the hero at weight 700. |
| Noto Sans Arabic | `Arabic` | Arabic product descriptions, controls, form inputs and navigation. |

Use `var(--serif)` for editorial headings and `var(--sans)` for interface copy. Keep the Latin wordmark left to right in both languages. Arabic text uses natural letter spacing and taller lines. Prices, WhatsApp numbers and order references preserve left-to-right ordering. The build collects font and library licenses in `dist/licenses.txt`.

### Color palette

| CSS token | Hex | Role |
| --- | --- | --- |
| `--wine` | `#8C1D28` | Primary buttons, selected categories, logo and prices |
| `--wine-dark` | `#70131E` | Announcement strip and hover state |
| `--ink` | `#341C19` | Dark cocoa body text and headings |
| `--paper` | `#FFFAF1` | Warm cream header and owner sign-in screen |
| `--ivory` | `#FFFDF8` | Menu and drawer surfaces |
| `--gold` | `#BB843B` | Decorative sprigs and small accents |
| `--line` | `#E8DECE` | Dividers and control borders |
| `--muted` | `#736963` | Supporting copy and secondary labels |

### Layout and imagery

- Use one wide food photograph, a quiet text area, a hand-drawn heart and a scalloped edge. The hero mirrors in Arabic. Keep text separate from photography so it remains readable and translatable.
- Desktop content uses 86% of the available width up to 1,392 px. The menu changes from four columns to three at 960 px and two at 680 px. The mobile hero places the platter below the copy.
- [Storefront](src/Storefront.jsx) uses Lucide line icons, rounded buttons and a sticky navigation bar. [Drawers](src/Drawer.jsx) use native dialogs, keyboard dismissal and focus return. Reduced-motion preferences disable transitions.
- [Owner styles](src/owner.css) and [checkout styles](src/checkout.css) contain the working layouts. Preserve written status labels alongside colors and keep delivery notes separate from kitchen notes.
- [Public assets](public/assets) include the chef crop from the supplied Chantaly artwork, a generated sample platter and eight sample menu images. Replace the hero at `public/assets/hero.webp` and the mark at `public/assets/chef.webp`. Use the dashboard to replace individual product photos. The build serves local assets without a third-party font or image service.

## Ordering and management

| Area | Behavior |
| --- | --- |
| Customer details | Guest checkout requires a name, phone number and free-text delivery address. Email, area, directions and individual item requests are optional. No zone selector or automatic coverage restriction. |
| Scheduling | Customers and staff can request today or a future day in Beirut time. Morning, afternoon and evening are preferences. There are no configured working days, advance notice rules, capacity limits or cutoff times. |
| Payment | Prices are USD. The server checks menu prices and computes the food subtotal in cents. Chantaly confirms any delivery charge directly. Totals in the app cover food only. No online payment is collected. |
| Contact | [WhatsApp +961 81 516 967](https://wa.me/96181516967) opens a conversation. Submitting an order does not send a message. The owner can call or open WhatsApp from the order details. |
| Website orders | A request starts as **New** and returns a reference. Repeating the same submission with its original request ID returns the original receipt. |
| Phone orders | Choose **New phone order**, add products and notes, then save as **Confirmed** if agreed or **New** if pending. The dashboard refreshes every 15 seconds while visible and on window focus. |
| Fulfilment | New → Confirmed → Preparing → Out for delivery → Delivered. Payment collection is tracked separately. Cancelled orders stay in history and leave the prep list. |
| Kitchen | Choose a day to total confirmed and preparing orders. A selling unit such as `12 pieces` contributes individual pieces. Party boxes contribute their component quantities. Use consistent component names so matching items combine. The packing list retains customer requests. |
| Catalog | Hide items temporarily or archive and restore them. Each saved order retains its original items, prices and box contents. Concurrent edits are checked by version. |

The customer’s tab keeps the bag, item requests, language and delivery preference in session storage for the current day. The server stores the actual orders. The owner interface is in English and can edit both language versions of products.

## Operations

| Command | Purpose |
| --- | --- |
| `npm run dev` | Build and watch the frontend, then start the local app |
| `npm run build` | Bundle the production React app, CSS, fonts and assets into `dist/` |
| `npm start` | Serve the built app and API on the same port |
| `npm run owner:setup` | Create or replace the owner password in an interactive terminal. A reset asks for explicit confirmation and signs out existing sessions. |
| `npm run backup` | Copy SQLite and uploaded photos to a dated folder in `backups/`, remove sessions from the copy and verify database integrity |
| `npm test` | Run database and HTTP integration tests using temporary data and local ports |
| `npm run test:e2e` | Run two browser sessions against an isolated server. Build first. Screenshots go to `test-results/`. |
| `npm run format` | Format source, server, tests and scripts with Prettier |

Browser tests use Chrome on macOS. Set `CHROME_PATH` to a Chromium executable elsewhere, or install the matching browser with `npx playwright-core install chromium`.

### Data and backups

`DATA_DIR` defaults to `./data`. It contains `chantaly.sqlite`, SQLite journal files and `uploads/`. Uploaded photos are converted to WebP and stored under a content hash. Keep this directory private, writable and on persistent storage. The database contains customer contact details and a salted password hash. Protect backup copies as customer data.

Run backups with the same `DATA_DIR` as the active server. To restore, stop the server, preserve the current directory, copy the backup’s database and uploads into a **fresh** data directory, then point `DATA_DIR` there and restart. Verify sign-in, a historical order and a photo. Backups run on demand.

### Production startup

Use a separate empty data directory for a clean launch. Production mode creates no sample products. Starting production against an existing development directory retains its sample products and test orders.

```sh
npm ci
npm run build
export DATA_DIR=/absolute/path/to/chantaly-live
npm run owner:setup
npm start
```

The server listens on `127.0.0.1` and defaults to port `4173`. Set `PORT` to change it. For public hosting, set `PUBLIC_ORIGIN` to the actual HTTPS origin without a trailing slash and use a reverse proxy on the same host that preserves the original Host header. Use a single Node service with persistent disk. Hosting only `dist/` leaves checkout and owner tools disconnected.

The HTTP server checks the request origin for writes. Owner sessions use HTTP-only cookies, expire after 12 hours and are marked Secure with an HTTPS public origin. Browser-based account creation is disabled in production. Public checkout returns only the order reference, date, window and food subtotal. The app does not send automatic email or WhatsApp notifications.

## Code map

- [Storefront](src/Storefront.jsx), [checkout](src/Checkout.jsx) and [schedule](src/Schedule.jsx) implement the bilingual shopping flow.
- [Owner access and refresh](src/Management.jsx) connects the [dashboard](src/Owner.jsx) to the server.
- [Shared labels and formatting](src/shared.js) define categories, delivery windows, currency and Beirut dates.
- [HTTP server](server/index.js), [owner authentication](server/auth.js) and [SQLite repository](server/store.js) handle requests, saved orders, photos and sessions.
- [Sample catalog](server/menu.js) runs only when a development database is first created. Editing that file will not overwrite a saved menu.
