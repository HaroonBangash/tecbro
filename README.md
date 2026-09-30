# Tecbro, version 9 — Next.js + Node

The Peakzy design, rebuilt as a Next.js storefront on a Node/Express API, with a
built-in admin panel so the shop is managed in a browser rather than in WordPress.

Versions 1 to 8 are untouched. The WordPress build in `D:\zain-v7` still runs on
its own Docker stack if you want to compare.

## Homepage order

```
hero campaigns -> lifestyle discovery -> shop by category -> new arrivals -> rest
```

Two category sections, deliberately different objects. `CategoryShowcase` is
editorial: full-bleed photography of people at work, with a description under
each card. `ShopByCategory` is the fast route: studio product shots on a tinted
tile, the category name set onto the image, no price, no product name, no
metadata. A check asserts that section contains no prices, so it cannot drift
into being a product listing.

`ShopByCategory` is flat navigation tiles rather than cards: square edges, no
shadow, no border, ~8px gaps, and a white label set onto the image at 61% depth.
The tile is a mid grey (`rgb(191,193,194)`) because the label is white -- on the
page's near-white it would be invisible, and a light tile is what forces a dark
label and a card look.

The images carry `mix-blend-mode: multiply`. These are white-background cutouts,
and on a mid grey that drops the white away entirely, which is what makes five
separate product photographs read as one consistent row.

`CategoryShowcase` sits between the hero and New Arrivals so the first question
a visitor can answer is "what can I shop?" before "what's new?".

It is data-driven without being a second copy of the catalogue: it takes the
categories the page already fetched and picks the featured ones by slug, so
each card's name, blurb and image are the ones the admin panel already edits.
Only the heading and the slug list live in `home.categoryShowcase`.

The section runs without a heading: the cards carry their own names, and one
there competed with the campaign headline in the hero above. The heading block
is conditional rather than removed, so putting a string back into `eyebrow` or
`heading` brings it back. `aria-label` keeps the section named for assistive
technology, which a heading would otherwise have done.

Four columns on desktop, two by two on tablet, and a snapping rail at 78% card
width on phones so the next card peeks -- four portrait cards stacked would put
a 2000px column between the hero and New Arrivals.

It stays a server component. The card is a plain link and every interaction is
CSS, so the section ships no JavaScript.

**Note:** the template's own category strip ("What are you working in?") is
still further down the page and shows the same five categories with the same
images. Two category sections on one homepage is a duplication worth resolving
-- removing the older strip is one line in `app/(store)/page.jsx`.

## The hero: a multi-campaign system

The homepage hero is five art-directed campaigns on a rotation, not one static
poster. It is **data-driven**: one object per campaign in the `home.heroSlides`
content block, which the admin panel already renders as a repeating form.
Adding a campaign is adding an object -- there is no component per slide.

```
HeroSlider    Swiper, autoplay, loop, keyboard, reduced-motion handling
HeroSlide     one campaign; every difference between them is data
HeroControls  one bar per campaign, filling as the active one plays
```

### What is per-campaign

`desktopImage`, `mobileImage`, `eyebrow`, `title`, `description`, `ctaText`,
`ctaHref`, `textSide`, `overlay`, `theme`, `variant`, `foreground`.

`textSide` and `overlay` are chosen from where the subject actually stands in
each photograph: the warehouse worker is hard right so the copy sits left; the
turbine engineer is hard left so it sits right. One blanket dark overlay across
all five would flatten the bright studio shot and still not be enough for the
dusk sky, so each campaign declares its own gradient.

`textY` places copy vertically as well as horizontally: the studio range shot
has the whole catalogue spread across it with the floor as its only clear band,
so that campaign's copy sits centred along the bottom rather than over a
product.

`variant: 'wordmark'` still exists -- oversized type fading into the image with
a foreground lineup in front of it -- but no campaign currently uses it.

### Mobile is a different crop, not a smaller one

Each campaign ships two renditions: 1920x1080 for desktop and a 900x1200
portrait crop centred on **that image's own subject**. Shrinking a 16:9 scene
into a tall frame either loses the subject or crops their head off.
`hero-images.mjs` states the focal point per image rather than guessing.

`<picture>` picks the right one, so a phone downloads only the portrait crop.

### Loading

Campaign one loads eagerly -- it is the homepage LCP element. The rest mount
**as they are reached**, plus one ahead so a transition is never blank.

`loading="lazy"` alone does nothing here: the crossfade stacks every slide in
the viewport, so the browser considers them all visible and fetches the lot on
first paint. Mounting on demand took the homepage from 2.34MB back to 1.80MB.

### Behaviour

| | |
|---|---|
| Autoplay | 6.5s, pauses on hover, resumes on leave |
| Transition | crossfade, 750ms; artwork settles from 1.035 to 1.0; copy staggers in separately at 180/280/400/520ms |
| Loop | continuous, no dead end at the last campaign |
| Controls | a bar per campaign, filling as the active one plays, plus prev/next. No numerals -- they competed with the headline, and the count stays in each button's aria-label |
| Touch | swipe; the arrows are hidden on phones |
| Keyboard | arrow keys move between campaigns; the controls are a tablist |
| Height | one declared height for every campaign, so nothing jumps |
| Reduced motion | no autoplay, no crossfade, no image scale -- campaigns change only on request |

Hidden campaigns have their links set `visibility: hidden`, or a keyboard could
tab into a campaign nobody can see.

### Checked by `v9-hero.mjs` (27 checks)

Autoplay advancing on its own, the loop not dead-ending, controls staying in
sync with the campaign they select, every CTA resolving, height never changing,
artwork covering the stage at every width, aria roles and labels, and the whole
reduced-motion path.

## The motion pass (v9)

v9 is v8 with the frontend made to feel alive. No rebuild, same architecture,
same backend. The work was driven by measurement rather than taste: an audit of
the rendered pages found the homepage running **six consecutive ~900-1050px
white sections with 90px headings**, one blunt fade applied to everything, and
**zero** animated elements on the shop page. That is what "not dynamic enough"
actually meant.

### What changed, and why

| | |
|---|---|
| **Rhythm** | The range heading and both split bands are grouped into one tinted zone; the categories, promises and journal bands are tinted. The page now alternates across five tones instead of running as one white stretch. |
| **Reveals** | `Reveal` gained stagger and direction. A twelve-card grid arriving as one lump was the single biggest reason the page read as a template. |
| **Hero** | Background parallaxes against the scroll; content arrives in sequence at 110ms steps. |
| **Headings** | Rise word by word, with `aria-label` carrying the real string so screen readers hear a sentence, not fragments. |
| **Rails** | Cards stagger in (capped at the 8th) and drag with a mouse; a drag past 4px swallows the click so a card used as a handle does not open the product. |
| **Header** | Slides away while reading down, returns on the first scroll up. Never hides near the top, with the menu open, or while focus is inside it. |
| **Cart** | Opens as a drawer and opens itself on add — the feedback that was missing. Focus is trapped and returned to the opener. |
| **Product page** | Sticky buy bar on phones, swipeable gallery on touch, cross-fading tab panels with a sliding underline. |
| **Cards** | The frame lifts and the text shifts with it, so the tile responds as one object. |
| **Feedback** | Press states, focus rings, a cart count that pops. |

Coverage went from **20.7% to 33%** of elements carrying a transition, and
repeated section signatures dropped from four to two.

### The motion rules

`lib/motion.js` holds the timings, in three bands:

- **feedback** 120-220ms — something you just did
- **interface** 260-420ms — something appearing
- **content** 500-700ms — something arriving

Slower than 700ms reads as sluggish; faster than 120ms is not perceived as
motion at all. The easing matches the existing `--ease` token so JS-driven and
CSS-driven motion agree.

Most of the site animates in **CSS**, not JavaScript. `Reveal` wraps most
sections, and a JS animation per element would mean hundreds of them for what
two properties do. The libraries are reserved for what CSS cannot express.

### Libraries: three kept, two dropped

| Library | Verdict |
|---|---|
| **gsap** + ScrollTrigger | Kept. Scroll-*position*-linked transforms are the one thing CSS cannot do. |
| **lenis** | Kept. Wheel smoothing only — off for touch and reduced motion. |
| **swiper** | Kept, touch only. The gallery was tap-a-thumbnail with no swipe, and touch physics is hard to hand-roll. Desktop keeps hover zoom and loads no Swiper. |
| **motion** | **Dropped.** Added for the quick view's exit, then removed: the dialog is portalled to `<body>`, and `AnimatePresence` will not hold a portalled child alive through its exit however it is keyed. CardActions holds the component for one transition and CSS does the movement. A few lines instead of ~50KB. |
| **lucide-react** | **Dropped.** Never imported. The icon set is drawn to match the template; swapping it would change the design for no gain. |

All three kept libraries are **dynamically imported**, so they load after
first paint.

### Accessibility and performance

Every animation sits inside a `prefers-reduced-motion` guard, and the motion
suite asserts each behaviour **in both directions** — that it moves, and that
content is fully visible with motion switched off. Animation breaks quietly: a
reveal that never fires leaves content invisible and nothing throws.

Measured after the pass:

| | Home | Shop | Product |
|---|---|---|---|
| CLS | 0 | 0 | 0 |
| FCP | 108ms | 84ms | 56ms |
| LCP | 132ms | 84ms | 72ms |

CLS is the one that matters here — entrance animations that move layout rather
than paint are exactly how a motion pass wrecks a page's vitals.

### Checks

```
node v9-e2e.mjs          38  catalogue, cart, checkout, admin, mobile
node v9-features.mjs     38  card actions, quick view, zoom, wishlist, compare
node v9-motion.mjs       23  every animation, and its reduced-motion fallback
node v9-hero.mjs         27  hero campaigns: autoplay, loop, controls, a11y, loading
node v9-responsive.mjs   54  9 pages x 6 widths: overflow, text size, JS errors
node v9-perf.mjs             transfer, JS weight, TTFB/FCP/LCP/CLS
```

Run them with `MSYS_NO_PATHCONV=1` in Git Bash.

## Run it

```
cd D:\zain-v9
npm run install:all     # installs server and web dependencies
npm run seed            # fills the database from the Tecbro catalogue
npm run dev             # starts the API and the site together
```

- Storefront: <http://127.0.0.1:3000>
- Admin: <http://127.0.0.1:3000/admin> — `admin@tecbro.co` / `tecbro123`
- API: <http://127.0.0.1:4000/api/health>

For a production run: `npm run build` then `npm start`.

Requires Node 22 or newer (the database uses Node's built-in `node:sqlite`, so
there is no native module to compile — the usual reason a Node install fails on
Windows).

## How it fits together

```
web/     Next.js 16, App Router, React 19
  app/(store)/     the shop — header, footer, cart
  app/admin/       the admin panel — its own layout, no shop chrome
  components/      shared UI
  lib/             data access, cart state, formatting
  styles/          design tokens + components
server/  Express + SQLite
  src/routes/      public API, orders, admin
  src/payments/    the one file payments live in
  data/tecbro.db   the database (created by the seed)
```

The browser only ever talks to the Next origin: `next.config.mjs` rewrites
`/api/*` and `/uploads/*` to the API, so there is no CORS setup to get wrong and
the API port is never exposed to the page.

## The admin panel

| Screen | What it does |
|---|---|
| Dashboard | Products, stock, orders, revenue, messages at a glance |
| Products | Full editor: copy, images, sizes, colours, per-variant price and stock |
| Orders | Every order with its line items and address; change status |
| Page content | Every block of copy on the site, as forms |
| Journal | Write, edit and unpublish articles |
| Messages | Contact form submissions and newsletter signups, with CSV export |

**Page content** is the part that replaces WordPress. Each block of copy is
stored as JSON and the editor builds the form from the shape of the data, so a
short string becomes a text input, a long one a textarea, and a list of objects
a repeating group with add and remove. Changing the homepage headline is
opening `home.hero`, typing, and saving.

Changes appear on the storefront within 30 seconds (pages revalidate on that
interval). Nothing needs rebuilding.

## Products

17 products, 88 variants, seeded from the same catalogue as every earlier
version — real prices and per-size stock.

In the editor, sizes and colours drive the variant matrix: type the sizes you
stock, one per line, and the price/stock table rebuilds, keeping the values for
combinations that already existed. Sizes always sort XS → 5XL rather than
alphabetically, on the shop and in the admin.

Product images can be uploaded from the editor (jpg, png, webp or avif, 8MB
each). They are stored in `server/data/uploads` and served through the API.

## Checkout and payments

The cart keeps only variant ids and quantities in `localStorage`. **Every price
is recomputed on the server** from the database, so editing the stored basket
cannot change what is charged.

Checkout validates, prices, stores the order and hands it to a payment provider.
The default `demo` provider records the order without taking a card. To switch
to Stripe:

1. `npm install stripe --prefix server`
2. put `STRIPE_SECRET_KEY` and `PAYMENT_PROVIDER=stripe` in `server/.env`
3. uncomment the implementation in `server/src/payments/provider.js`

Nothing else in the codebase changes — `routes/orders.js` only ever calls
`provider.createPayment()`.

## Interaction: card actions, quick view and gallery zoom

The template's product cards are not static, and neither are these. Everything
below was measured off `themes/peakzy/assets/css/woocommerce/woocommerce.css`
rather than eyeballed, so the motion matches rather than merely resembles.

**On a product card**, hovering reveals three things at once:

| | Behaviour | Template rule it matches |
|---|---|---|
| Wishlist + compare rail | 50px white circles at `top:18px / right:14px`, sliding in from `translateX(60px)`, turning olive on hover | `.group-action .shop-action` |
| Quick view | centred pill at `bottom:20px`, fading only, dim grey until hovered then olive | `.product-transition .woosq-btn` |
| Swatches + call to action | colour chips left, black pill right, fading in under the price | `.product-caption-bottom` |

The swatch/CTA row is absolutely positioned and the card reserves 46px for it, so
fading it in moves nothing already on screen — the same trick the template uses.

Two deliberate departures:

- **`.pcard__frame` clips its overflow.** The rail parks at `translateX(60px)`,
  which is 60px past the card's right edge. Invisible, but it still counted
  towards page width and pushed `scrollWidth` to 421 on a 390px window. The
  template gets away with it because its grid has gutters to absorb it.
- **Nothing hides behind `hover` on a touch device.** Every reveal sits inside
  `@media (hover: hover) and (pointer: fine)`, so on a phone all three controls
  are simply present. The template leaves them permanently invisible there,
  which is a bug rather than a style. Quick view is scaled down under 768px to
  fit a two-up card, and takes full contrast under `@media (hover: none)` --
  without that it would sit in its dim resting grey forever, since there is no
  hover to darken it, and read as a disabled control.

  **This is worth testing for specifically.** Quick view was hidden under 768px
  at first and nobody caught it, because `setDeviceMetricsOverride({mobile:true})`
  resizes the viewport but leaves `hover` and `pointer` reporting a mouse. Every
  hover assertion still passed. `v9-features.mjs` now emulates the real media
  features and asserts all three controls are visible at 390px.

**The gallery zooms on hover**, matching WooCommerce's `jquery.zoom`: the image
scales inside its frame and pans under the cursor. Three things make it work:

- The pan is written directly onto the node's `style` in the move handler, not
  through React state. `pointermove` fires per frame, and re-rendering on each
  one visibly stutters.
- Only `transform` is transitioned, never `transform-origin`. So zooming in and
  out eases, while the pan tracks the cursor with no lag.
- The magnification comes from the **declared** `width`, not the loaded image's
  `naturalWidth`. Chrome downscales a decoded bitmap towards its display size to
  save memory: a 1200px source shown at 661px reports `naturalWidth` 810, which
  derated the zoom to the 1.6x floor for no reason. Using the declared width
  gives the honest 1.82x.

The gallery's `sizes` also deliberately overstates the displayed width (90vw for
an image occupying ~46vw). At the honest figure the browser picks a 750px
candidate, and magnifying that 1.8x is soft. It costs bandwidth on exactly one
image per page — the one people zoom.

## Wishlist and compare

Both are the same shape — an ordered list of product ids in `localStorage` — so
one provider in `lib/shortlist.jsx` serves both rather than two near-copies.

Only ids are stored. The products themselves are re-fetched through
`/api/products?ids=…`, so a price or a photo that changed is never served stale
out of someone's browser, and the order follows the order they were added in.

- `/wishlist` — the saved products as normal cards.
- `/compare` — a side-by-side table, capped at four columns because it stops
  being readable past that. The spec rows are the **union** of the chosen
  products' own spec keys, so comparing jackets shows jacket specs; a product
  missing a row gets an em dash, which is information too.
- A tray slides up from the foot of the page while anything is in compare, and
  hides itself on `/compare`.

`ready` is false until `localStorage` has been read, and nothing renders an
"added" state before then — otherwise React hydrates a filled heart over an
empty one and warns, and a full wishlist flashes as empty on every load.

Quick view and the product page share `lib/variants.js`. They have to agree
exactly: a combination the product page refuses must also be refused in the
modal, or someone can buy something that was never manufactured.

## Design: matching the WordPress template

Nothing here is eyeballed. `cmp.mjs` loads the same page on the WordPress build
(`:8090`) and this one (`:3000`), matches elements **by their rendered text** —
the copy is identical on both — and compares font family, size, weight, line
height, letter spacing, transform and colour on every matched element. It also
dumps section heights and writes aligned full-page screenshots.

```
node cmp.mjs /shop/ /shop 1440 shop      # wordpress path, next path, width, label
node typescale.mjs                       # the template's type scale at 10 widths
node heights.mjs                         # section-by-section heights, both sites
```

Run those with `MSYS_NO_PATHCONV=1` in Git Bash, or MSYS rewrites the `/` arguments
into Windows paths and the URLs come out malformed.

### The measured design system

| | |
|---|---|
| Body | Mona Sans 16px / **500** / 24px, tracking **−0.16px**, `#555` |
| Display | Mona Sans **Narrow**, 700, uppercase, tracking −0.02em, line height 0.95 |
| Section heading | **90 / 70 / 60 / 48** at 1200 / 1024 / 767 |
| Mid heading | 40 / 40, and it does **not** step down on mobile |
| Card heading | 28 / 32, tracking **+0.01em** (positive, unlike everything else) |
| Eyebrow | 18 / 500 / 0.9em, uppercase, olive |
| Nav, buttons, links | 18 / 600 / 20px |
| Product price | 24 / 500 / 28px |
| Promise marquee | 40 / 700 / 60px, stepping to 26 / 39 on mobile |
| Range strip | 12 / 700 / 18px in the **body** face, sentence case, and it does not step down |
| Icon box | title 20 / 700 / 24, body 16 / 500 / 24 `#999` |
| Footer | heading 28 / 700, links 18 / 600 uppercase `#999`, phone 40 / 700 orange |
| Container | 1660px |

Two details worth knowing, because getting them wrong shifts everything:

- The template declares `letter-spacing: -0.01em` **once, on `body`**. That resolves
  to −0.16px there and inherits as that absolute value. Re-declaring `-0.01em` per
  component recomputes it against each element's own size and drifts (18px → −0.18).
  So the body carries `-0.16px` and only elements with their own tracking override it.
- Chrome's UA stylesheet does not inherit `letter-spacing` into form controls, so the
  reset adds `letter-spacing: inherit` to `button, input, select, textarea`.

Type is Mona Sans throughout: the body weight self-hosted through
`@fontsource-variable/mona-sans`, and the condensed display face from the
theme's own **Mona Sans Narrow** files, which are SIL OFL 1.1 and free to
redistribute. No Google Fonts request at build or run time, so it builds offline.

### Structure brought over during the parity pass

- Shop and category archives: **3 columns**, paginated at **12**, with the template's
  toolbar (grid/list toggle, "Showing 1–12 of 17 results", sorting, page size) and a
  bottom-aligned banner 600px tall. Default sorting is alphabetical, which is what
  WooCommerce's "default sorting" resolves to when every product shares menu_order 0.
- Product page: 45px title, quantity stacked above a full-width add-to-cart, a Clear
  control, the secure-checkout block, SKU/category meta, and related products as a
  carousel rather than a grid.
- Homepage: the hero's lineup is layered **behind** the wordmark, not stacked below it
  (measured: hero 823px, eyebrow 150px down, image top 275px down and its bottom ends
  the section); category tiles butt together with no gutter at 550px tall; the about row
  is three columns with the badge between them; the journal block is one 45px feature
  card beside a stacked list.
- Journal: banner, category filter chips, list layout with a sidebar (search, recent
  posts, categories), paginated at 10.

### The category strip

The template's category row is not a grid. It is a flex strip where every tile
takes an equal share with a 200px floor, the hovered tile grows to `flex: 1.4`
so the others give way, and below 1025px the strip scrolls sideways instead of
wrapping. That expand is the whole hover effect — the template does not scale
or fade the images.

```css
.cat-grid { display: flex; }
.cat-tile { flex: 1; min-width: 200px; transition: flex .45s cubic-bezier(.23, 1, .32, 1); }
.cat-tile:hover { flex: 1.4; }
@media (max-width: 1024px) { .cat-grid { overflow-x: auto; } .cat-tile { flex: 0 0 200px; } }
```

Tile image heights follow the template's own settings: 550 on desktop, 450 from
768 to 1024, 350 below that. The tiles have to be the **direct** children of the
strip for the expand to work, so the scroll-reveal wrapper goes on the row, not
on each tile.

### Slides per view

Each carousel carries its own slides-per-view, taken from the template's widget
settings rather than shared. Getting this wrong is very visible: the split bands
sit in a half-width column, so showing four cards there crushes the titles onto
five lines.

| Carousel | desktop | ≤1366 | ≤1200 | ≤1024 | ≤880 | ≤767 |
|---|---|---|---|---|---|---|
| New Arrivals | 4 | 4 | 4 | 3.5 | 2.5 | 1.5 |
| Split bands | **1.9** | 2.1 | 2.1 | 1.5 | 1.5 | 1.5 |
| Finish the kit | 3 | 3 | 3 | 3 | 3 | 1.5 |

`Carousel` takes a `perView` object and emits those as custom properties; the
stylesheet decides which one is in force at each breakpoint. The component must
**not** set `--per` inline — an inline custom property outranks every media
query, which pinned every width to the desktop value. It sets `--per-desk` and
the rest, and the base rule reads `--per: var(--per-desk, 4)`.

Verified against the template (rail width ÷ card width):

| Width | New Arrivals | Splits | Finish the kit |
|---|---|---|---|
| 1440 | 4.18 / 4.18 | 1.96 / 1.96 | 3.09 / 3.09 |
| 1100 | 4.24 / 4.24 | 2.20 / 2.21 | 3.12 / 3.12 |
| 900 | 3.72 / 3.72 | 1.53 / 1.54 | 3.11 / 3.15 |
| 390 | 1.53 / 1.54 | 1.53 / 1.55 | 1.53 / 1.54 |

### Where it stands

Measured across 7 pages at 1440px and 390px — 613 matched elements in total:

| Page | 1440px | 768px | 390px |
|---|---|---|---|
| Home | 7 | 3 | 4 |
| Shop | 5 | — | 6 |
| Product | 5 | — | 7 |
| About | 2 | — | 2 |
| FAQ | 3 | — | 4 |
| Contact | 3 | — | 4 |
| Journal | 3 | — | 5 |

About 90% of matched elements are now identical. Most of what remains is the
comparison tool matching *different instances of the same word* — "coveralls"
appears in the nav, a product card and the range strip, and the two sites order
those differently in the DOM — rather than a real difference.

Page heights land within a few percent per page.

### Deliberate differences

- **Product badges.** Cards show the catalogue's own badge ("Best for freezers",
  "Warmest glove"). The WordPress build shows none, because the importer never
  filled the template's label slot — the template supports them. This is a data
  gap on that side, not a design difference, but it is visible.
- **Wishlist, compare and "ask a question"** appear on the WordPress product page.
  They are plugin features that do not exist here, and shipping dead buttons would
  be worse than leaving them out.

## Showing both sites to someone outside this network

```
.\share-sites.ps1
```

Publishes **both** storefronts — this one on `:3000` and the WordPress build on
`:8090` — as temporary public HTTPS URLs via a Cloudflare quick tunnel. Free, no
account at either end, and `winget install Cloudflare.cloudflared` is the only
prerequisite. The URLs are random and live only while the window stays open.

The script refuses to publish a port nothing is listening on, because a dead
tunnel looks like a broken site to whoever was sent the link.

This app needed no changes to work through a tunnel, for two reasons worth
keeping true if the code changes:

- **The browser never sees the API origin.** `next.config.mjs` rewrites `/api/*`
  and `/uploads/*` to the Node server, and every data call happens in a server
  component, so one tunnel on `:3000` covers the whole site including uploads.
  Pointing browser code straight at `:4000` would break this immediately.
- **There are no server actions.** Next.js validates a server action's `Origin`
  against its host, which is the usual thing that breaks behind a proxy.

The WordPress side needed real work to survive a tunnel — see
`D:\zain-v7\README.md`.

**Change both admin passwords before sending a link out.** A public URL makes
`/admin` and `/wp-admin` reachable from anywhere, and both are seeded with
throwaway local credentials. This app has a password-change screen inside
`/admin`; WordPress is `docker compose run --rm cli user update admin
--user_pass='...'`.

## Test images (an experiment — not a committed change)

`test-images.mjs` pulls the coverall photography out of
`D:\Tecbro\Products\coveralls\Coveralls`, converts it, and **adds** it to the
four coverall products. Nothing existing is removed.

```
node test-images.mjs            convert and attach
node test-images.mjs --first    same, but the new photos lead each gallery
node test-images.mjs --status   show what is attached
node test-images.mjs --revert   put the original image lists back
```

Run it with `MSYS_NO_PATHCONV=1` in Git Bash, and **rebuild afterwards** —
`next start` snapshots `public/` at build time, so files added later 404 until
`npx next build` runs again.

If you *replace* an image at a path that has already been served, also delete
`web/.next/cache/images`. `next/image` caches each optimised variant there, and
a rebuild does not clear it, so the old picture keeps being served at some
widths while the file on disk is already correct — which looks exactly like the
conversion having failed.

Why it is safe to leave attached or to undo:

- The converted files live in `web/public/img/test-images/`, a folder that
  exists only for this experiment. Deleting it removes every trace.
- The originals are recorded per product in `test-images-backup.json` before
  anything is written, and `--revert` restores them exactly. That is a
  per-product record rather than a copy of the database, so reverting cannot
  also roll back orders or content edited in the meantime.
- Re-running strips its own previous entries first, so it cannot duplicate.

Folders are matched to products by title, then SKU, then slug, and anything
unmatched is listed rather than silently skipped.

Two things worth knowing about the source photography:

- **It is a different kind of photograph.** These are models on a grey studio
  backdrop; the existing catalogue is the garment alone on white. Mixing them in
  one gallery is visible. That is the thing to judge, not a defect.
- **It is portrait (1122×1402), not square.** Every other product photo is
  1200×1200, so these are padded out to square by **mirroring the photo's own
  edge outwards** — standard "reflect" padding.

  Three approaches were tried and the first two both left a visible strip:

  | Approach | Result |
  |---|---|
  | Fill with white | An obvious bar beside a grey-backdrop photo |
  | Fill with the sampled backdrop colour | Still banded — the backdrop is a *gradient*, darker at the top and lighter towards the floor, so one colour matches at a single height |
  | Stretch the outer columns | Fixed the join (step of 5/255) but not the strip: it reproduces the edge tone as a **flat** band while the photo carries on varying |
  | **Mirror the edge** | No band, because there is no flat region — the tone matches exactly at the join *and* keeps varying outwards |

  Mirroring assumes the outer strip is backdrop rather than subject; a model
  standing near the edge of frame would be duplicated. `edgeIsPlain` checks for
  that and the run reports anything suspect instead of shipping a mirrored arm.
  That check has to be **per row** — the backdrop has a strong vertical gradient
  and a floor line, so measuring the strip as a whole flagged 16 of 21 perfectly
  good images.

- **Filenames carry a hash of their own contents.** Re-converting a photo the
  same way yields the same name; changing *how* it is processed yields a new
  URL. This is the only reliable way to know nobody is still looking at the
  previous version — browsers, the Next image optimiser and any CDN all cache by
  URL, and a rebuild clears none of them. Getting this wrong cost a whole round
  trip: the files on disk were already correct while the old pictures were still
  being served.

## Category tile images

`category-images.mjs` swaps the five "Shop by category" tiles for the
photography in `D:\Tecbro\Products\coveralls\ShopbyCategory`.

```
node category-images.mjs           convert and apply
node category-images.mjs --status  show what each category points at
node category-images.mjs --revert  restore the originals
```

Originals are recorded in `category-images-backup.json` first, files carry a
content hash, and a rebuild is needed afterwards — same reasons as the test
images above.

**The aspect ratio is the whole job.** The tile is 550px tall and its width
flexes from ~282px at rest to ~366px when hovered, under `object-fit: cover`:
a box ratio swinging from **0.51 to 0.67**. Store an image narrower than 0.67
and the hovered state crops it top-and-bottom, taking the top off someone's
head. Everything is written at **4:5 (0.80)** — always wider than the box, so it
only ever crops left and right, centred, which is what these compositions were
framed for.

Accessories still points at the old `art/cat-coveralls.jpg`; no source image was
supplied for it, and it does not appear in the homepage strip (the first five
categories with stock are shown). The old `art/cat-*.jpg` files are left in
place because of it.

## New Arrivals lead images

`new-arrivals-images.mjs` puts the photography in
`D:\Tecbro\Products\New Arrivals` at the front of each matching product's
image list.

```
node new-arrivals-images.mjs           convert and apply
node new-arrivals-images.mjs --status  show which products carry one
node new-arrivals-images.mjs --revert  restore the original image lists
```

**This is not a homepage-only edit.** The New Arrivals carousel has no images of
its own - it renders product cards, and a card shows the product's *lead* image.
So this changes that product's lead photo in the shop grid, on category pages,
on the product page, in related carousels and on cart thumbnails too.

The new photo is prepended rather than swapped in, so nothing is lost. The old
lead becomes second, which is what a card cross-fades to on hover.

### Squaring a portrait photo without leaving a mark

Cards are square with `object-fit: contain` and these sources are portrait, so
each is padded out to square. Three passes were needed:

1. **Mirror the full pad width.** Works when the frame edge is empty backdrop.
   On the camo shot the model stands close to the right edge, so a 200px mirror
   duplicated her boot out into the pad - plainly visible even at card size.
2. **Blur the mirrored strip.** Softened it into a grey smudge. Still visible.
3. **Mirror only as deep as the edge is actually plain, then stretch.**
   `sidePad` steps the mirror depth down until `edgeIsPlain` passes, then fills
   the remainder by stretching that strip's outermost column - plain by
   construction, and stretching a *column* reproduces the backdrop's vertical
   gradient row for row, so nothing bands. On the camo shot the mirror reduced
   from 200px to 98px and the ghost disappeared.

The run reports any image whose mirror had to shrink, so a source with the
subject jammed against the frame edge is never silently shipped.

## Checks run

```
node v9-e2e.mjs        # 37 checks: catalogue, cart, checkout, admin, mobile
node v9-features.mjs   # 35 checks: card actions, quick view, zoom, wishlist, compare
```

Run both with `MSYS_NO_PATHCONV=1` in Git Bash.

39 automated browser checks pass, covering:

- Every page renders with no JavaScript errors.
- The shop paginates at 12 with the full count reported, sorting and category
  filters work, and default sorting is alphabetical as WooCommerce's is.
- The product page shows 9 sizes in wearing order, refuses add-to-cart until a
  size is chosen, and shows the variant's own price once one is.
- Cart, quantity changes and totals re-price through the server.
- A full checkout: form → order → confirmation, with the right total and a
  reference, and the basket emptied afterwards.
- Admin login, dashboard counts, product list, order list, content editor.
- 390px mobile: `scrollWidth` is exactly 390 on all eight main pages, and the
  menu drawer opens.

Run them with `node v9-e2e.mjs` from the scratchpad while both servers are up.

## Two defects this found in the WordPress build

Comparing the two sites turned up two faults in `D:\zain-v7` that would have hit
real visitors. Both are fixed there now:

- **The store was in WooCommerce's "Coming soon" mode.** `/shop/` served
  *"Great things are on the horizon — our store is in the works"* instead of the
  products, to everyone who was not logged in. `woocommerce_coming_soon` was `yes`.
- **The Journal page listed nothing.** WordPress's "posts page" setting
  (`page_for_posts`) was never pointed at the Journal page, so it rendered as an
  empty page between the banner and the footer.

An empty `Uncategorized` blog category left over from the demo import was also removed.

## Caught while building

- **A stale `.next` build served HTML pointing at a CSS chunk that no longer
  existed**, so every page loaded with no component styles and everything
  overflowed on mobile. The cause was a `pkill` that never matched the running
  server, so the old process kept port 3000 and the rebuild landed beside it.
  Worth knowing: if the site suddenly looks unstyled, delete `.next` and rebuild.
- The admin was inheriting the shop header, because everything shared one root
  layout. Split into a `(store)` route group and an `admin` layout.
- `multer` 1.x, which npm installs by default, has known vulnerabilities —
  upgraded to 2.x before building the upload route on it.

## Not done yet

- **Emails.** Orders and contact messages are stored, not emailed. Wiring in
  Resend, Postmark or SES is one function in the API.
- **Customer accounts.** Orders are looked up by reference plus email, which
  covers tracking without anyone needing to register.
- **Real payments**, as above.
- **Search** is a filter on the shop page rather than a search index.
- The palette is the template's, as shipped. Tecbro's logo is blue; if you want
  the site to follow the brand instead of the template, it is three values in
  `web/styles/globals.css`.
