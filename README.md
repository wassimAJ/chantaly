# Chantaly

Chantaly is a Next.js 16 App Router storefront for Lebanese food in English and Arabic with a private order and kitchen dashboard. Customers request a delivery day and time of day. Chantaly confirms the details directly and collects payment on delivery. Website and phone orders share PostgreSQL through Prisma. The production site uses Neon through the Vercel Marketplace and one Vercel Blob store for product photos.

![Chantaly storefront showing the chef mark, Lebanese platter and menu](docs/storefront.jpg)

[Arabic storefront on mobile](docs/storefront-ar.jpg) · [Mobile dashboard](docs/dashboard-mobile.jpg) · [Menu by category](docs/menu-mobile.jpg) · [Sample orders](docs/orders.jpg)

## Run locally

Use Node.js 26 and npm from the repository root. With nvm, run `nvm install` once and `nvm use` in new shells to select the version in [`.nvmrc`](.nvmrc). Use a local PostgreSQL server with a role that can create databases. The app and tests have been checked with PostgreSQL 16. For a new checkout, start PostgreSQL, then run the following once. If the database and `.env.local` already exist, keep them and skip those two steps.

```sh
npm ci
createdb -h 127.0.0.1 chantaly
cp .env.example .env.local
# Adjust DATABASE_URL to match your local PostgreSQL user and port.
npm run db:migrate
npm run dev
```

1. Open the storefront in [English](http://127.0.0.1:4173/) or [Arabic](http://127.0.0.1:4173/ar), or open the [owner dashboard](http://127.0.0.1:4173/owner).
2. On the first local visit to the dashboard, create a password of at least 12 characters. There is one owner account and no default password. This setup screen is available only on the loopback development server and disappears after setup.
3. In **Menu**, edit the product titles, descriptions, photos, selling units, box contents and USD prices. Expand **Arabic translation** to add Arabic text. Missing translations fall back to English.
4. Place a test order and check **Orders → Pending**. Confirm it, then open **Kitchen** for the requested day.

A fresh loopback development database creates ten editable sample products and zero orders. Example prices, descriptions, photos and box contents need Chantaly’s approval before launch. Changes persist across restarts. **Orders placed in this app are saved**, including local test orders. Automated tests use separate temporary databases.

The dev server watches the React code for both browser and server rendering. Refresh the browser after changes. Restart the server after changing backend files, public assets or environment variables. Stop it with Ctrl+C.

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

Use `var(--serif)` for editorial headings and `var(--sans)` for interface copy. Keep the Latin wordmark left to right in both languages. Arabic text uses natural letter spacing and taller lines. Prices, WhatsApp numbers and order references preserve left-to-right ordering. The build collects font and library licenses in `public/licenses.txt`.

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
- [Public assets](public/assets) include the chef crop from the supplied Chantaly artwork, a generated sample platter and eight sample menu images. Replace the hero at `public/assets/hero.webp` and the mark at `public/assets/chef.webp`. Use the dashboard to replace individual product photos. Brand assets and fonts are local. Uploaded production menu photos use Vercel Blob.
- The [favicon](public/favicon.svg) uses a cream C and a gold heart on burgundy. Run `npm run icons` after editing the SVG, then rebuild. Commit the generated ICO, PNG and Apple touch icons alongside the SVG. The [web manifest](public/site.webmanifest) uses the 192 px and 512 px versions.

## Search and link previews

The server sends a complete menu at `/` and `/ar`. Each dish has a permanent link at `/menu/{id}` and `/ar/menu/{id}`. Editing a name or price keeps the link intact. The language switch opens the same dish in the other language. Visitors can browse without JavaScript and use WhatsApp to order. Checkout and dashboard controls need JavaScript.

[Page metadata](server/metadata.js) provides localized titles, descriptions, canonical links, reciprocal English and Arabic alternatives, and English as the default. The menu lists public dishes in JSON-LD. Each dish page describes one product and its current USD offer. Add both translations and an accurate photo to each dish before launch. Link previews use the dish photo when available. The build generates a 1200 × 630 JPEG from the hero for other previews.

[Next.js metadata routes](app/sitemap.js) generate [robots.txt](http://127.0.0.1:4173/robots.txt) and the [XML sitemap](http://127.0.0.1:4173/sitemap.xml) from the current catalog. Hiding or archiving a dish removes both URLs from the sitemap and makes them return HTTP 404. The owner dashboard and API send `noindex` and stay out of the sitemap. The dashboard remains accessible to crawlers so they can read that directive.

Canonical URLs use `PUBLIC_ORIGIN`, then Vercel’s production hostname, then its deployment hostname. Local links use the loopback server address. Check that the deployed sitemap, canonical links and share images use that domain. Submit `/sitemap.xml` in Google Search Console and check a live dish in the [Rich Results Test](https://search.google.com/test/rich-results).

## Owner dashboard

Open [the dashboard](https://chantaly.vercel.app/owner) to see orders by requested delivery date in Beirut. On phones, the bottom bar keeps Dashboard, Orders, Kitchen, Menu and Contact within reach. The same tools appear in the sidebar on larger screens.

- Choose **Today**, **Next 7 days**, **Last 7 days**, **This month** or **All dates**. Both seven-day periods include today. A single day shows morning, afternoon and evening. Longer periods group consecutive days into up to seven bars. Select a number or bar to open the corresponding orders.
- **Total orders** includes cancellations. **Pending** means New. **Ongoing** includes Confirmed, Preparing and Out for delivery. Open a request under **Awaiting confirmation** to review it or confirm the delivery.
- **Revenue** counts food payments marked collected. **To collect** includes unpaid food totals, including pending requests. Both exclude cancelled orders and delivery fees. All charts use the requested delivery date. The database does not record a separate payment date. Demo orders count toward these totals while present.
- Under **Menu**, select a category to filter the product list. **Show all** restores all groups. Each category’s **Add** button preselects it in the editor. Search recognizes English and Arabic names. Use **Archived** to restore or permanently delete an archived product.

## Ordering and management

| Area | Behavior |
| --- | --- |
| Customer details | Guest checkout requires a name, phone number and free-text delivery address. Email, area, directions and individual item requests are optional. No zone selector or automatic coverage restriction. |
| Scheduling | Customers and staff can request today or a future day in Beirut time. Morning, afternoon and evening are preferences. There are no configured working days, advance notice rules, capacity limits or cutoff times. |
| Payment | Prices are USD. The server checks menu prices and computes the food subtotal in cents. Chantaly confirms any delivery charge directly. Totals in the app cover food only. No online payment is collected. |
| Contact | [WhatsApp +961 81 516 967](https://wa.me/96181516967) opens a conversation. Submitting an order does not send a message. The owner can call or open WhatsApp from the order details. |
| Website orders | A request starts as **New** and returns a reference. Repeating the same submission with its original request ID returns the original receipt. |
| Phone orders | Choose **Phone order** on mobile or **New phone order** on desktop, add products and notes, then save as **Confirmed** if agreed or **New** if pending. The dashboard refreshes every 15 seconds while visible and on window focus. |
| Fulfilment | New → Confirmed → Preparing → Out for delivery → Delivered. Payment collection is tracked separately. Cancelled orders stay in history and leave the prep list. |
| Kitchen | Choose a day to total confirmed and preparing orders. A selling unit such as `12 pieces` contributes individual pieces. Party boxes contribute their component quantities. Use consistent component names so matching items combine. The packing list retains customer requests. |
| Catalog | Hide items temporarily, archive and restore them, or permanently delete archived products. Each saved order retains its original items, prices and box contents. Concurrent edits are checked by version. |

The URL sets the language. The customer’s tab keeps the bag, item requests and delivery preference in session storage for the current day. The server stores the actual orders. The owner interface is in English and can edit both language versions of products.

## Product photos

1. Open **Menu → Photo library** to upload one or several JPG, PNG or WebP files. Only upload public food photos. Anyone with a Blob URL can view it, even when the product is hidden.
2. In **Menu**, open a product, select **Browse library** or upload directly. Each product can have up to ten photos. Reorder them or select **Make primary** to choose the card, share image and first gallery photo. The product page shows the gallery in both languages.
3. Search the library by file, product or category. The same photo can belong to multiple products. Its category filters follow those products automatically. Moving a product between categories leaves the URL intact.
4. Replace or detach a photo without changing any other product. A replacement gets a new URL. Use the **Unused** filter to remove photos permanently. Archived products and historical order lines protect referenced photos from deletion. Removing an archived product preserves order snapshots.

The browser stages product photos until Save. Each upload goes through an authenticated API route. Sharp validates, resizes and re-encodes the photo to WebP up to 1200 pixels on the longest edge. PostgreSQL keeps the file name, Blob path, URL and ordered product links. The public store uses a single `products/<uuid>.webp` prefix. Order details and passwords never go into Blob.

## Operations

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js with hot reload at 127.0.0.1 on port 4173 |
| `npm run db:generate` | Regenerate Prisma Client after schema changes. Development and production builds do this automatically. |
| `npm run db:migrate` | Apply committed migrations using the direct PostgreSQL URL when available |
| `npm run build` | Generate Prisma Client and share assets and compile the Next.js app into `.next/` |
| `npm run icons` | Regenerate the favicon and mobile icons from the SVG |
| `npm start` | Serve the built app and API on the same port |
| `npm run owner:setup` | Create or replace the owner password in an interactive terminal. A reset asks for explicit confirmation and signs out existing sessions. |
| `npm run backup` | Use pg_dump for the local database, exclude active sessions, check the archive and copy local uploads into a dated directory under `backups/` |
| `npm test` | Build the app and test the database, HTTP API, server-rendered pages, metadata and icons using temporary data and local ports |
| `npm run test:e2e` | Test shopping, owner workflows and browsing without JavaScript against an isolated server. Build first. Screenshots go to `test-results/`. |
| `npm run format` | Format source, server, tests and scripts with Prettier |

Tests create and drop unique databases on a loopback PostgreSQL server. They ignore `DATABASE_URL`. Configure `TEST_DATABASE_URL` in `.env.test.local` if the default `postgresql://127.0.0.1:5432/postgres` does not fit your installation. Tests use temporary upload directories and clear Blob credentials.

Browser tests use Chrome on macOS. Set `CHROME_PATH` to a Chromium executable elsewhere, or install the matching browser with `npx playwright-core install chromium`.

### Vercel deployment

Use the repository root (`./`) with the **Next.js** framework preset. [Vercel configuration](vercel.json) sets `npm run build` and the Next.js output folder. The storefront, API and dashboard require the Next.js runtime.

Vercel controls the production Node.js version through **Settings → Build and Deployment → Node.js Version**. Keep it at `26.x` to match local development. The project omits `engines.node` from `package.json` so the Vercel setting takes effect.

Development uses Turbopack. The production command uses `next build --webpack` because the Next.js 16.5.1 Turbopack deployment omitted `next/dist/server/node-environment` from the Vercel function. Check a dynamic page and the API on the live domain after any bundler change.

### Database and storage on Vercel

Connect a dedicated Neon Postgres resource through the Vercel Marketplace and a **public** Vercel Blob store. The current project uses production-only connections in the US East region. Keep preview and development credentials isolated. Never expose these values through a NEXT_PUBLIC variable, source control, build logs or browser code.

| Server setting | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection for Prisma and the Next.js server |
| `DATABASE_URL_UNPOOLED` | Direct connection for Prisma migrations. A standalone local database can use DATABASE_URL for both operations. |
| `BLOB_READ_WRITE_TOKEN` | Server-side Blob credentials for uploads and permanent deletion |
| `PUBLIC_ORIGIN` | Optional canonical HTTPS origin without a trailing slash |

Use a trusted terminal with the target environment securely injected. Check the displayed host before making changes. Use a dedicated database and a backup before changing a live schema.

1. Run `npm ci`, then `npm run db:generate`. The [Prisma schema](prisma/schema.prisma) and [versioned migrations](prisma/migrations) live in this repository. Use `npm run db:migrate` to apply pending migrations to the target before deploying compatible code. Builds generate the client and leave the database schema unchanged.
2. For a fresh database, run `npm run owner:setup` once in an interactive terminal with that database selected. Use the same command for a deliberate reset. The CLI reads the password privately and asks for confirmation before replacing an account. Browser setup is disabled in production.
3. Deploy the tested revision to Vercel and sign in at [the owner dashboard](https://chantaly.vercel.app/owner). Enter approved prices and translations. Production starts with an empty catalog. Customers see WhatsApp ordering until the first visible product is saved.
4. Check the English and Arabic sites, product link previews, image loading, dashboard sign-in and sitemap. Run checkout and upload tests on a separate test database and store.

A deployment without a database shows contact information and returns HTTP 503 for checkout. A missing Blob token prevents uploads on hosted deployments. Neither configuration uses ephemeral Vercel disk storage. The server checks write origins. Owner cookies are HTTP-only, expire after 12 hours and use Secure on HTTPS. Public checkout returns only a reference, date, time window and food subtotal. The app sends no automatic email or WhatsApp messages.

### Local data and backups

The app uses PostgreSQL locally as well. Without a Blob token, a loopback database uses `DATA_DIR/uploads/` for photos. The default data directory is `./data`. Previously created SQLite files remain separate and are never opened by the application. Keep the database, environment files, credentials and backups private.

For an existing project-local PostgreSQL 16 cluster initialized in `data/postgres` on port 55432, restart it after a reboot with the following macOS command. Other installations should start their usual PostgreSQL service.

```sh
pg_ctl -D "$PWD/data/postgres" -l "$PWD/data/postgres.log" -o "-p 55432 -h 127.0.0.1 -k /private/tmp" -w start
```

For a local restore, pause writes, retain the existing database and restore the archive into a new, empty PostgreSQL database with `pg_restore --no-owner -d NEW_DATABASE backups/TIMESTAMP/chantaly.dump`. Copy the matching uploads directory into a fresh data directory. Point DATABASE_URL and DATA_DIR at the restored copies, restart and verify owner access, a historical order and a photo. For production, protect Neon and Blob separately. A PostgreSQL backup contains image references only. Retain a separate copy of the original product photos.

## Code map

- [Storefront](src/Storefront.jsx), [checkout](src/Checkout.jsx) and [schedule](src/Schedule.jsx) implement the bilingual shopping flow.
- [Owner access and refresh](src/Management.jsx) connects the [dashboard](src/Owner.jsx) to the server.
- [Shared labels and formatting](src/shared.js) define categories, delivery windows, currency and Beirut dates.
- [App Router pages](app) use [the shared shop renderer](app/shop.jsx) for both languages and all dish links. [Proxy](proxy.js) sets the language and a per-request script nonce.
- [API handlers](server/api.js), [owner authentication](server/auth.js), [photo storage](server/photos.js) and [the repository](server/store.js) handle requests, orders, uploads and sessions.
- [Sample catalog](server/menu.js) runs only when a development database is first created. Editing that file will not overwrite a saved menu.
