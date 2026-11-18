/**
 * Every piece of editable copy on the site, addressed by key.
 * The admin panel renders these as forms; the frontend reads them through /api/content.
 * Claims are limited to what the catalogue states: −50°F coveralls, −25°F Coldshield gloves.
 */

import { seedPages } from './seed-pages.js';
import { seedSize } from './seed-size.js';

const MINUS = '−';

export const seedContent = {
  /* ------------------------------------------------------------- identity */
  site: {
    name: 'Tecbro',
    tagline: 'Safety Supplies & Tactical Gear',
    email: 'info@tecbro.co',
    phone: '+1 718 974 3615',
    phoneHref: 'tel:+17189743615',
    address: '41 Essex St, New York, NY 10002',
    hours: 'Mon – Fri, 09:00 – 17:00 ET',
    // the accounts the old tecbro.co linked to; a label with no href is not shown
    social: [
      { label: 'Instagram', href: 'https://www.instagram.com/tecbroproducts' },
      { label: 'TikTok', href: 'https://www.tiktok.com/@tecbro.products' },
      { label: 'Facebook', href: '' },
      { label: 'X', href: '' },
      { label: 'YouTube', href: '' },
    ],
  },

  announcements: [
    { text: 'CHILL-BLOC® coveralls rated to −50°F.', linkText: 'shop now', href: '/shop' },
    { text: 'Free shipping on orders over $50 across the continental US.', linkText: 'shop now', href: '/shop' },
    { text: '30-day free returns.', linkText: 'see our policy', href: '/returns-policy' },
  ],

  nav: [
    {
      "label": "Shop",
      "href": "/shop",
      "children": [
        {
          "label": "Coveralls",
          "href": "/category/coveralls"
        },
        {
          "label": "Jackets & Parkas",
          "href": "/category/jackets-parkas"
        },
        {
          "label": "Bib Overalls",
          "href": "/category/bib-overalls"
        },
        {
          "label": "Gloves",
          "href": "/category/gloves"
        },
        {
          "label": "Headwear",
          "href": "/category/headwear"
        },
        {
          "label": "Accessories",
          "href": "/category/accessories"
        }
      ]
    },
    {
      "label": "Explore",
      "href": "/explore",
      "children": [
        {
          "label": "About",
          "href": "/about"
        },
        {
          "label": "Journal",
          "href": "/journal"
        },
        {
          "label": "Contact Us",
          "href": "/contact"
        },
        {
          "label": "FAQs",
          "href": "/faq"
        },
        {
          "label": "Size Guide",
          "href": "/size-guide"
        },
        {
          "label": "Order Tracking",
          "href": "/order-tracking"
        },
        {
          "label": "Shipping Policy",
          "href": "/shipping-policy"
        },
        {
          "label": "Returns Policy",
          "href": "/returns-policy"
        },
        {
          "label": "Payment Options",
          "href": "/payment-options"
        }
      ]
    },
    {
      "label": "Sale",
      "href": "/shop",
      "accent": "sale",
      "children": []
    }
  ],

  /* ------------------------------------------------------------- homepage */
  'home.hero': {
    eyebrow: `rated to ${MINUS}50°F`,
    subtitle: 'insulated workwear for freezers, job sites and long days outside',
    wordmark: 'chill-bloc',
    ctaText: 'shop the range',
    ctaHref: '/shop',
    background: 'art/hero-home.jpg',
    foreground: 'art/hero-lineup.png',
  },

  /**
   * The homepage hero campaigns.
   *
   * One object per campaign. Adding, removing or reordering a campaign is an
   * edit to this array and nothing else -- there is no component per slide.
   * The admin panel builds a repeating form from this shape, so campaigns can
   * be run without touching the code at all.
   *
   * `textSide` is chosen per campaign from where the subject actually stands
   * in that photograph: the warehouse worker is hard right, so the copy sits
   * left; the turbine engineer is hard left, so the copy sits right. `overlay`
   * likewise -- a bright studio shot needs a different scrim from a dusk sky,
   * and one blanket dark layer over all five would flatten them.
   */
  'home.heroSlides': {
    autoplayMs: 6500,
    slides: [
      {
        id: 'the-range',
        eyebrow: `rated to ${MINUS}50°F`,
        title: 'made for the cold',
        description: 'Insulated workwear for freezers, job sites and long days outside.',
        ctaText: 'shop the range',
        ctaHref: '/shop',
        desktopImage: 'hero/hero-1-d-c8427a45.webp',
        mobileImage: 'hero/hero-1-m-4fe87814.webp',
        foreground: '',
        variant: 'campaign',
        // The whole range is laid out across this frame with the floor as the
        // only clear band, so the copy sits centred along the bottom under a
        // bottom scrim rather than over a product.
        textSide: 'center',
        textY: 'bottom',
        overlay: 'bottom-strong',
        theme: 'light',
      },
      {
        id: 'cold-storage',
        eyebrow: 'built for extreme cold',
        title: 'insulated coveralls',
        description: 'Full-body protection for long shifts in freezing environments.',
        ctaText: 'shop coveralls',
        ctaHref: '/category/coveralls',
        desktopImage: 'hero/hero-2-d-674fac5f.webp',
        mobileImage: 'hero/hero-2-m-6665ff05.webp',
        foreground: '',
        variant: 'campaign',
        textSide: 'left',
        overlay: 'left',
        theme: 'light',
      },
      {
        id: 'jackets',
        eyebrow: "cold doesn't clock out",
        title: 'insulated jackets',
        description: 'Reliable warmth without sacrificing movement.',
        ctaText: 'shop jackets',
        ctaHref: '/category/jackets-parkas',
        desktopImage: 'hero/hero-3-d-5fac4961.webp',
        mobileImage: 'hero/hero-3-m-3b59540e.webp',
        foreground: '',
        variant: 'campaign',
        textSide: 'right',
        overlay: 'right',
        theme: 'light',
      },
      {
        id: 'bibs',
        eyebrow: 'engineered to work',
        title: 'insulated bibs',
        description: 'Braced, reinforced and built to move with you.',
        ctaText: 'shop bibs',
        ctaHref: '/category/bib-overalls',
        desktopImage: 'hero/hero-4-d-66213b51.webp',
        mobileImage: 'hero/hero-4-m-a2928fb9.webp',
        foreground: '',
        variant: 'campaign',
        textSide: 'left',
        overlay: 'left',
        theme: 'light',
      },
      {
        id: 'gloves',
        eyebrow: 'grip that holds',
        title: 'insulated gloves',
        description: 'Dexterity in the cold, when bare hands are not an option.',
        ctaText: 'shop gloves',
        ctaHref: '/category/gloves',
        desktopImage: 'hero/hero-5-d-7ab65fd9.webp',
        mobileImage: 'hero/hero-5-m-d3086bf6.webp',
        foreground: '',
        variant: 'campaign',
        textSide: 'right',
        overlay: 'right',
        theme: 'light',
      },
    ],
  },

  /**
   * The category discovery strip under the hero.
   *
   * Only the heading and which categories to feature live here. Each card's
   * name, blurb and image come from the category itself, so there is one place
   * to edit them rather than a second copy that can drift.
   */
  'home.categoryShowcase': {
    // Deliberately empty: the cards carry their own names, and a heading here
    // competed with the campaign headline in the hero directly above. Put a
    // string back in either field and the heading block returns.
    eyebrow: '',
    heading: '',
    slugs: ['coveralls', 'jackets-parkas', 'bib-overalls', 'gloves'],
  },

  /**
   * The fast category navigation row.
   *
   * The tile image is stated per entry rather than reusing the category's own
   * image: that one is the lifestyle shot the section above uses, and showing
   * it twice would make the two sections read as a duplicate. These are studio
   * product shots, which is what makes this row scan quickly.
   */
  'home.shopByCategory': {
    heading: 'Shop by category',
    /*
     * These point at img/tiles/, not img/products/. The source photographs are
     * framed at wildly different scales -- the balaclava fills 98% of its
     * frame, the gloves 75% -- and object-fit: contain faithfully preserves
     * that, so the row read as five products shot from five distances.
     *
     * tile-images.mjs trims each source to its own content and re-places it on
     * a common 900px canvas with its longest side at 684px, so every product
     * now occupies an identical envelope. The originals are untouched; the
     * product pages still use them. Re-run it to regenerate (the filenames are
     * content-hashed, so they change when the artwork does).
     */
    items: [
      { slug: 'coveralls',      image: 'tiles/coveralls-54823254.webp' },
      { slug: 'jackets-parkas', image: 'tiles/jackets-parkas-eac02de5.webp', label: 'Parkas & Jackets' },
      { slug: 'bib-overalls',   image: 'tiles/bib-overalls-c80f3fb8.webp' },
      { slug: 'gloves',         image: 'tiles/gloves-d829724a.webp' },
    ],
  },

  /*
   * Customer reviews.
   *
   * !! PLACEHOLDERS -- MUST BE REPLACED BEFORE LAUNCH !!
   *
   * Everything in `items` is SAMPLE CONTENT written for the client pitch, at
   * the owner's request: the names, words and dates are invented, and every
   * one is marked `placeholder: true`. Publishing a review a customer did not
   * leave is illegal in the US under the FTC's rule on fake reviews
   * (16 CFR 465), and the store is in New York. Before this goes live, swap
   * `items` for real reviews -- export them from wherever the store's 138
   * reviews are collected -- and drop the `placeholder` flags with them.
   * A quick check: grep the content for `placeholder` and get no hits.
   *
   * The three reviews that HAVE been verified are kept, untouched, in
   * `verified`. They were transcribed from the live store's review widget,
   * without dates. Nothing renders them; they are here so they are not lost.
   * `product` there is the live store's own name for the item, and
   * `productSlug` the matching garment in this catalogue; Manuela's is about a
   * boot this shop does not sell, so it has no slug.
   *
   * The shape of a review:
   *   `productSlug`  -- which of our products it is about. A review without
   *                     one is not drawn: cards only show real photography of
   *                     the product reviewed.
   *   `image`        -- a cutout of our own product shot, its white background
   *                     lifted by review-cutouts.mjs, so it can float over the
   *                     card's edge; `imageW`/`imageH` are its size, which sets
   *                     how large it is drawn. Without one, the card uses the
   *                     product's own photos, kept inside the card.
   *   `date`         -- YYYY-MM-DD, shown beside the name as "Sep 18, 2026".
   */
  'home.reviews': {
    heading: 'Real work. Real reviews.',
    /* The store's own figures, carried over from the live review widget: what
       the summary under the heading is built from. `count` is a number rather
       than a sentence so the line can be worded in one place. */
    rating: 5,
    count: 138,
    items: [
      { placeholder: true, stars: 5, name: 'Luis G.', date: '2026-09-18',
        quote: 'Our road crew switched to these for night work. The reflective bands are easy to spot, the shell takes a beating, and they stay warm all night.',
        productSlug: 'chill-blochivis-coveralls',
        image: 'reviews/chill-blochivis-coveralls-1c522731.webp', imageW: 401, imageH: 900 },
      { placeholder: true, stars: 5, name: 'Dana R.', date: '2026-08-27',
        quote: 'Warm without feeling bulky, so I can still move freely loading trucks at dawn. The collar blocks the wind and the pockets are deep enough for gloves.',
        productSlug: 'chill-bloc-boreal-jacket',
        image: 'reviews/chill-bloc-boreal-jacket-fec2a200.webp', imageW: 707, imageH: 900 },
      { placeholder: true, stars: 5, name: 'Marcus T.', date: '2026-07-30',
        quote: 'Wore these all week on a cold storage dock. The fit is spot on, the straps stay put, and my legs stayed warm through every single shift.',
        productSlug: 'chill-bloc-bib-overalls',
        image: 'reviews/chill-bloc-bib-overalls-dea2a6ab.webp', imageW: 286, imageH: 900 },
      { placeholder: true, stars: 5, name: 'Kevin O.', date: '2026-06-14',
        quote: 'The fur-lined hood makes a real difference on windy mornings. Plenty of room for layers underneath, solid zipper, and it still looks new after a full winter.',
        productSlug: 'chill-blocparka',
        image: 'reviews/chill-blocparka-3b3ebbcc.webp', imageW: 669, imageH: 900 },
    ],
    verified: [
      { stars: 5, quote: 'Pants perfect fit.', name: 'Eddie', product: 'Reflex Pro Bib Overalls',
        productSlug: 'chill-bloc-bib-overalls',
        image: 'reviews/chill-bloc-bib-overalls-dea2a6ab.webp', imageW: 286, imageH: 900 },
      { stars: 5, quote: 'Perfect fit.', name: 'Eddie', product: 'Valor Jacket',
        productSlug: 'chill-bloc-boreal-jacket',
        image: 'reviews/chill-bloc-boreal-jacket-fec2a200.webp', imageW: 707, imageH: 900 },
      { stars: 5, quote: 'Que son muy comodas para trabajar. Y duras bastante tiempo. Las recomiendo.',
        name: 'Manuela', product: 'Power Safety Boot' },
    ],
  },

  /*
   * The brand film, between New Arrivals and Shop by category.
   *
   * `src` is what decides whether the section exists at all: clear it and
   * VideoBand renders nothing, which is how the band is turned off.
   *
   * The file is 3840x2160 and 26.5MB. It plays, but it is four times the
   * resolution any of these layouts can show and about five times the weight
   * a homepage should carry -- see the note in VideoBand. Replace it with a
   * 1920-wide re-encode at 2-3 Mbps and this block does not change.
   */
  'home.video': {
    label: 'Tecbro: tougher gear for extreme cold',
    src: '/video/tecbro-hero-v1.mp4',
    poster: '/img/art/video-poster-hero-v1.webp',
  },

  /*
   * The sale band, between Shop by job and About.
   *
   * Everything shown is here, so turning the sale off is deleting this block
   * rather than editing the page -- SaleBanner renders nothing without it.
   * The artwork is briefed with its left third left open, which is where the
   * copy sits.
   */
  /*
   * The sale pop-up (SalePopup). The offer itself -- the percentage and the
   * number of products -- comes from `shop.sale`, so it cannot promise more
   * than the basket gives, and it does not appear while no sale runs. Here:
   * the photograph and its `focus`, the wording, `delayMs` after arrival, and
   * `quietMinutes`: it shows on every visit, and a closed one stays closed
   * until the visitor has been away that long. `enabled: false` turns it off.
   */
  'home.salePopup': {
    "enabled": true,
    "image": "art/sale-popup-c0ccc684.webp",
    "focus": "50% 30%",
    "eyebrow": "Winter sale",
    "what": "coveralls, parkas, jackets and gloves",
    "ctaText": "Shop the sale",
    "ctaHref": "/shop?sale=1",
    "note": "Taken off at the basket · Free shipping over $50 · 30-day returns",
    "delayMs": 3500,
    "quietMinutes": 30
  },

  /* the first screen of the sale page (components/SaleShowcase): the sale's
     title and percentage come from shop.sale. A slide's `tone` is its colour. */
  'shop.saleBanner': {
    heading: 'Kit the crew for less',
    blurb: 'Selected coveralls, parkas, jackets and gloves, reduced while stock lasts.',
    note: 'Taken off at the basket',
    ctaText: 'Shop the sale',
    slides: [
      { image: 'art/sale-jacket-hivis-lime.webp', name: 'Hi-vis jacket, lime', tone: '#5f7700' },
      { image: 'art/sale-jacket-grey.webp', name: 'Work jacket, grey', tone: '#2c2e32' },
      { image: 'art/sale-jacket-camo.webp', name: 'Camo jacket', tone: '#4d4a2b' },
      { image: 'art/sale-jacket-hivis-orange.webp', name: 'Hi-vis jacket, orange', tone: '#c4500a' },
    ],
  },
  'home.sale': {
    "badge": "Up to 20% off",
    "eyebrow": "winter sale",
    "heading": "Kit the crew for less",
    "blurb": "Selected coveralls, parkas and gloves reduced while stock lasts. Bundle two or more and the saving stacks.",
    "ctaText": "Shop the sale",
    "ctaHref": "/shop",
    "note": "Free shipping over $50 · 30-day returns",
    "image": "art/sale-band-94d9b26b.webp"
  },

  /*
   * Shop by job, after New Arrivals.
   *
   * The only section on the homepage that cuts the catalogue by where someone
   * works rather than by what a garment is. The slugs are the real `jobs`
   * values on the products, and the public API already filters on them, so
   * each tile goes to a live /shop?job= listing. Adding a job here that no
   * product carries would produce an empty listing, so the slug has to exist
   * in the catalogue first.
   *
   * The artwork is in img/jobs/, separate from img/art/, because these are
   * reportage frames of a workplace rather than the product photography the
   * rest of the site uses. job-images.mjs installs them.
   */
  'home.shopByJob': {
    "eyebrow": "shop by job",
    "heading": "Where do you work?",
    "items": [
      {
        "slug": "cold-storage",
        "name": "Cold storage & freezers",
        "blurb": "Full shifts at freezer temperature, where the cold never lets up.",
        "image": "jobs/job-cold-storage.webp"
      },
      {
        "slug": "construction",
        "name": "Construction & job sites",
        "blurb": "Outdoor work through the winter, with the movement to go with it.",
        "image": "jobs/job-construction.webp"
      },
      {
        "slug": "logistics",
        "name": "Logistics & distribution",
        "blurb": "Dock doors, chilled bays and the cold that comes in with them.",
        "image": "jobs/job-logistics.webp"
      },
      {
        "slug": "outdoor",
        "name": "Outdoor work",
        "blurb": "Exposed sites and long days where the weather does not improve.",
        "image": "jobs/job-outdoor.webp"
      }
    ]
  },

  'home.newArrivals': {
    eyebrow: 'shop new in',
    heading: 'New Arrivals',
    source: 'featured',
    glass: false, // 'ice' icy liquid glass; 'warm', 'orange' or 'blue' liquid glass cards, 'frosted' pale orange glass, false for the plain version
  },

  'home.categories': {
    eyebrow: 'Shop by category',
    heading: 'What are you working in?',
  },

  'home.marqueeOne': {
    items: [`Rated to ${MINUS}50°F`, 'Free shipping over $50'],
  },







  'home.marqueeTwo': {
    items: ['Free shipping on orders over $50'],
  },

  'home.about': {
    eyebrow: 'About us',
    heading: 'Cold-weather workwear, sold on a stated temperature rating',
    badge: `Rated to ${MINUS}50°F ✦ Rated to ${MINUS}50°F ✦ `,
    body: [
      'Tecbro supplies CHILL-BLOC® insulated workwear to freezer crews, cold-storage warehouses, job sites and anyone whose day does not stop when the temperature does.',
      'The range runs from one-piece coveralls and bib overalls through parkas, jackets, gloves and headwear, in sizes XS to 5XL. Every order ships from our New York warehouse within two business days, with free shipping on orders over $50 across the continental US and 30 days to return anything unworn.',
    ],
    ctaText: 'learn more about us',
    ctaHref: '/about',
  },

  'home.promises': {
    items: [
      { icon: 'shield', title: `Rated to ${MINUS}50°F`, body: `CHILL-BLOC® coveralls carry a manufacturer-stated ${MINUS}50°F rating; Coldshield gloves are stated to ${MINUS}25°F.` },
      { icon: 'truck', title: 'Free shipping over $50', body: 'Shipping is free on orders of $50 or more to the continental US. Need it sooner? Urgent delivery arrives within 2 business days.' },
      { icon: 'return', title: '30-day free returns', body: 'Return anything unworn and unwashed within 30 days, with a free prepaid label.' },
      { icon: 'package', title: 'Bulk and team orders', body: 'Kitting out a crew of ten or more? Talk to us about volume pricing.' },
    ],
  },

  /*
   * Bundle offers, in place of the old "Finish the kit" rail.
   *
   * `products` are real catalogue slugs. The discount is NOT stored here as a
   * price -- server/src/bundles.js derives it from the live variant prices in
   * the basket, so a price change in the admin panel flows through to the
   * bundle without anyone remembering to update a number.
   *
   * `tiers` is the ladder by product count. A bundle can override it with its
   * own discountPercent if a particular offer needs one.
   */
  'home.bundles': {
    "eyebrow": "gear up & save",
    "heading": "Shop the bundle",
    "blurb": "Buy the kit together and it costs less than buying the pieces one at a time.",
    "tiers": {
      "2": 5,
      "3": 10,
      "4": 15
    },
    "items": [
      {
        "id": "freezer-essentials",
        "title": "Freezer essentials",
        "badge": "Freezer kit",
        "description": "Everything a shift in cold storage needs, from the hood down to the gloves.",
        "products": [
          "chill-bloc-coveralls-with-hood",
          "chill-bloc-coldshield-gloves",
          "chill-bloc-fleece-balaclava"
        ]
      },
      {
        "id": "winter-jobsite",
        "title": "Winter jobsite",
        "badge": "",
        "description": "Jacket and bibs instead of a one-piece, for work that moves all day.",
        "products": [
          "chill-bloc-boreal-jacket",
          "chill-bloc-bib-overalls",
          "chill-bloc-coldshield-gloves"
        ]
      },
      {
        "id": "hi-vis-cold",
        "title": "Hi-vis cold weather",
        "badge": "",
        "description": "Seen and insulated, for yards and roadsides through the winter.",
        "products": [
          "chill-blochivis-coveralls",
          "chill-bloc-leather-grip-gloves",
          "chill-bloc-fleece-gaiter"
        ]
      },
      {
        "id": "complete-cold",
        "title": "Complete cold protection",
        "badge": "Best value",
        "description": "The full four-piece kit: parka, bibs, gloves and a balaclava.",
        "products": [
          "chill-blocparka",
          "chill-bloc-bib-overalls",
          "chill-bloc-softshell-insulated-gloves",
          "chill-bloc-flex-balaclava"
        ]
      }
    ]
  },

  'home.finishTheKit': {
    eyebrow: 'hands, head and extras',
    heading: 'Finish the kit',
    categories: ['gloves', 'headwear', 'accessories'],
  },



  'home.rangeMarquee': {
    items: ['CHILL-BLOC®', 'Coveralls', 'Jackets & Parkas', 'Bib Overalls', 'Gloves', 'Headwear'],
  },

  /*
   * How cold is your shift? -- the temperature dial after Shop by category.
   *
   * Each zone covers a temperature range (°F, inclusive) and names three of
   * our products. The zones are guidance, not ratings: only the coveralls
   * (−50°F) and the Coldshield gloves (−25°F) carry a stated rating, and the
   * section shows a °F figure only for those -- and says so when the dial goes
   * colder than one. `presetAt` is where each workplace button sets the dial.
   *
   * `background` puts a photograph behind the section (with a dark wash and
   * white writing on the left); remove it and the band is the site orange.
   */
  'home.coldKit': {
    "heading": "How cold is your shift?",
    "background": "art/coldkit-snow-8edf2610.webp",
    "backgroundFocus": "30% 50%",
    "min": -50,
    "max": 40,
    "start": -5,
    "ticks": [
      -50,
      -25,
      0,
      20,
      40
    ],
    "note": "A starting point, not a safety rating. Exposure time, activity and wind all matter.",
    "zones": [
      {
        "id": "blast",
        "name": "Blast freezers",
        "kit": "Blast freezer kit",
        "preset": "Blast freezer",
        "from": -50,
        "to": -21,
        "presetAt": -40,
        "blurb": "The deepest cold there is at work: one-piece coveralls rated to −50°F, our warmest glove and full head cover.",
        "picks": [
          {
            "slot": "Full body",
            "slug": "chill-bloc-coveralls-with-hood",
            "image": "chill-bloc-coveralls-with-hood-1"
          },
          {
            "slot": "Hands",
            "slug": "chill-bloc-coldshield-gloves"
          },
          {
            "slot": "Head",
            "slug": "chill-bloc-fleece-balaclava"
          }
        ]
      },
      {
        "id": "freezer",
        "name": "Freezer warehouses",
        "kit": "Freezer kit",
        "preset": "Freezer",
        "from": -20,
        "to": 9,
        "presetAt": -5,
        "blurb": "Hours below zero call for a hooded parka, insulated bibs and our warmest glove.",
        "picks": [
          {
            "slot": "Upper body",
            "slug": "chill-blocparka"
          },
          {
            "slot": "Lower body",
            "slug": "chill-bloc-bib-overalls",
            "image": "chill-bloc-bib-overalls-1"
          },
          {
            "slot": "Hands",
            "slug": "chill-bloc-coldshield-gloves"
          }
        ]
      },
      {
        "id": "site",
        "name": "Winter job sites",
        "kit": "Winter site kit",
        "preset": "Winter site",
        "from": 10,
        "to": 31,
        "presetAt": 20,
        "blurb": "Cold, wind and a full day of moving: an insulated jacket, bibs over your work trousers and gloves with grip.",
        "picks": [
          {
            "slot": "Upper body",
            "slug": "chill-bloc-boreal-jacket"
          },
          {
            "slot": "Lower body",
            "slug": "chill-bloc-bib-overalls",
            "image": "chill-bloc-bib-overalls-1"
          },
          {
            "slot": "Hands",
            "slug": "chill-bloc-leather-grip-gloves"
          }
        ]
      },
      {
        "id": "cooler",
        "name": "Walk-in coolers",
        "kit": "Cooler kit",
        "preset": "Walk-in cooler",
        "from": 32,
        "to": 40,
        "presetAt": 36,
        "blurb": "In and out of the chill all shift: a light softshell parka, insulated softshell gloves and a headband for the ears.",
        "picks": [
          {
            "slot": "Upper body",
            "slug": "chill-bloc-polarlite-parka"
          },
          {
            "slot": "Hands",
            "slug": "chill-bloc-softshell-insulated-gloves"
          },
          {
            "slot": "Head",
            "slug": "chill-bloc-fleece-headband"
          }
        ]
      }
    ]
  },

  /* Tips and inspiration, a full-width hero. `background` (and
     `backgroundFocus`) is the photograph behind the glass card; `featured`
     is the four thumbnails under it, in order -- the article each opens, its
     `label`, its own `image` and a `focus` that keeps the subject in frame.
     journal-feature.mjs installs the supplied photographs. */
  'home.journal': {
    "eyebrow": "From the cold chain",
    "heading": "Tips and inspiration",
    "ctaText": "see all posts",
    "ctaHref": "/journal",
    "blurb": "Practical guides for working in the cold: how to layer, choose gloves you can work in, size a crew and keep insulated workwear going for years.",
    "featured": [
      {
        "slug": "layering-under-insulated-coveralls",
        "image": "journal/feature/layering-under-insulated-a61df30c.webp",
        "focus": "52% 35%",
        "label": "Layer guide"
      },
      {
        "slug": "washing-insulated-workwear-without-wrecking-it",
        "image": "journal/feature/washing-insulated-workwear-fe9471dd.webp",
        "focus": "62% 40%",
        "label": "Insulation tips"
      },
      {
        "slug": "choosing-gloves-you-can-still-work-in",
        "image": "journal/feature/choosing-gloves-you-68405d9a.webp",
        "focus": "55% 45%",
        "label": "Safety workshop"
      },
      {
        "slug": "high-visibility-in-low-light-and-cold",
        "image": "journal/feature/high-visibility-in-4809eaf9.webp",
        "focus": "63% 40%",
        "label": "Hi-vis insights"
      }
    ],
    "background": "journal/feature/high-visibility-in-4809eaf9.webp",
    "backgroundFocus": "60% 45%"
  },

  /* ---------------------------------------------------------------- pages */
  'shop.header': {
    heading: 'Shop',
    blurb: 'Insulated coveralls, parkas, bib overalls, gloves and headwear for freezers, job sites and long days outside. Sizes XS to 5XL, free US shipping.',
    background: 'art/page-banner.jpg',
    style: 'glow',     // TRIAL: the dark orange-glow banner; remove for the photograph
  },

  'about.hero': {
    heading: 'made for the cold',
    blurb: 'Insulated workwear for freezers, job sites and long days outside.',
    background: 'art/band-testimonials.jpg',
  },

  'about.intro': {
    eyebrow: 'about us',
    heading: 'Stated ratings, straight answers',
    body: [
      'Tecbro supplies CHILL-BLOC® insulated workwear to freezer crews, cold-storage warehouses, job sites and anyone whose day does not stop when the temperature does. The range runs from one-piece coveralls and bib overalls through parkas, jackets, gloves and headwear, in sizes XS to 5XL.',
      `We publish the ratings the manufacturer states and nothing beyond them: CHILL-BLOC® coveralls are stated to ${MINUS}50°F, and the Coldshield gloves to ${MINUS}25°F. Everything ships from our New York warehouse within two business days.`,
    ],
    image: 'art/about-portrait.jpg',
    ctaText: 'shop the range',
    ctaHref: '/shop',
  },

  'about.values': {
    eyebrow: 'how we work',
    items: [
      { icon: 'shield', title: 'Rated, not guessed', body: 'We quote the manufacturer’s stated rating and leave it there. Where a garment has no stated rating, we say so instead of inventing one.' },
      { icon: 'boot', title: 'Built for the job', body: 'Two-way zips you can vent at a dock, hoods that clear a hard hat, grip palms that survive a pallet jack handle. Details that decide whether the gear stays on.' },
      { icon: 'package', title: 'Sized for the whole crew', body: 'XS through 5XL across the range, so a mixed order ships together and nobody is left in the wrong size.' },
    ],
  },

  'about.quote': {
    text: 'If the job does not stop when the temperature drops, the gear should not either.',
    caption: 'Coveralls, parkas, gloves and headwear',
    images: ['art/cat-coveralls.jpg', 'art/cat-jackets.jpg', 'art/cat-gloves.jpg', 'art/cat-headwear.jpg'],
  },

  'about.marquee': {
    items: [`Rated to ${MINUS}50°F`, 'Free shipping over $50', '30-day free returns', 'Ships from New York', 'Sizes XS to 5XL', 'Bulk and team orders'],
  },

  'faq.header': {
    heading: 'Questions about sizing, shipping or a return? Start here',
    blurb: 'If the answer is not below, email info@tecbro.co and we will come back to you, usually the same business day.',
  },

  'faq.groups': {
    groups: [
      {
        title: 'Orders & sizing',
        items: [
          { q: 'How do I choose a size?', a: 'Measure your chest and waist over the layers you will actually wear underneath, not over a t-shirt. The size chart on each product page lists the garment measurements, and the range runs XS to 5XL across coveralls, bibs, jackets and parkas. If you are between sizes and plan to wear a fleece underneath, take the larger one.' },
          { q: 'What does the temperature rating mean?', a: `It is the manufacturer’s stated rating for the garment on its own. CHILL-BLOC® coveralls are stated to ${MINUS}50°F and the Coldshield gloves to ${MINUS}25°F. How cold it actually feels depends on your base layer, how much you are moving and the wind. Use the rating to shortlist, then pick for the job.` },
          { q: 'Can I order for a whole crew?', a: 'Yes. For ten units or more, contact us before ordering and we will quote volume pricing and put together a mixed-size sheet so the order ships together.' },
          { q: 'How do I check the status of my order?', a: 'Use Order tracking, linked in the footer, with your order reference and email address. Once your order has shipped, we will also email you a tracking number so you can follow it to your door.' },
          { q: 'Can I change or cancel an order?', a: 'Orders are sent to our warehouse for processing as soon as they are placed, so they cannot be changed or cancelled thereafter. To obtain a refund, please return the original package once it arrives. Our Returns Policy has the details.' },
          { q: 'Is there a limit on how many units I can order?', a: 'Most products have an order limit of 10 units per item, and we may lower it for a particular item depending on availability. For larger quantities, our bulk and team orders service can quote volume pricing.' },
          { q: 'Which payment methods do you accept?', a: 'Visa, Mastercard, American Express and Discover cards, as well as PayPal, Apple Pay and Google Pay. You do not need an account to check out. Our Payment Options page has the details.' },
          { q: 'How is sales tax calculated?', a: 'Sales and use tax is charged in line with federal, state and local requirements, based on the shipping address. The tax shown when you place your order is an estimate and may not reflect exemptions or tax holidays; the final amount is calculated and charged when the order ships.' },
        ],
      },
      {
        title: 'Shipping & returns',
        items: [
          { q: 'How much is shipping?', a: 'Regular delivery within the United States, excluding Alaska and Hawaii, is free on orders of $50 or more and $10 on smaller orders. Need it sooner? Urgent delivery, within 2 business days, is $20 more per item: choose it on the product page or at checkout. Our Shipping Policy has the details.' },
          { q: 'How long will my order take?', a: 'In-stock orders are processed within two business days from our New York warehouse, Monday to Friday. Regular delivery is then five to seven business days via USPS, UPS or FedEx; urgent delivery arrives within 2 business days. Made-to-measure items take about 3 weeks to make before they ship.' },
          { q: 'Do you ship internationally?', a: 'Yes, we ship to most countries. Shipping charges vary by destination, and any customs duties or import taxes are the responsibility of the recipient.' },
          { q: 'Do you ship to P.O. boxes?', a: 'Yes, we ship to P.O. boxes. We do not currently ship to CFPO addresses.' },
          { q: 'What is your returns policy?', a: 'Returns are free. Any item from an order that shipped within the last 30 days may be returned, provided it has not been altered, washed, misused or neglected. Email us with your order number and we will send a prepaid return label. Custom-size items are made to your measurements and are final sale: they cannot be returned or exchanged.' },
          { q: 'The size is wrong. What now?', a: 'We do not currently offer direct exchanges. Return the item within 30 days using your free prepaid label, and place a new order for the size you need.' },
          { q: 'What if an item arrives damaged or defective?', a: 'Please email us at info@tecbro.co with your order number and photographs of the issue, and we will put it right.' },
        ],
      },
      {
        title: 'Care & product',
        items: [
          { q: 'How do I care for my Tecbro gear?', a: 'Always follow the care label, as instructions vary with the material. As a general rule, close every zip and fasten every flap, wash inside out with a mild detergent and no fabric softener or bleach, and avoid the tumble dryer, which can cause shrinkage. Washing and ironing inside out also protects printed graphics and embroidery. Make sure insulated garments are fully dry before storing them.' },
          { q: 'Can I iron over the reflective tape?', a: 'No. Heat damages retroreflective tape. Keep an iron off the bands entirely, and dry hi-vis garments on low heat.' },
          { q: 'Coveralls or bib overalls?', a: 'Coveralls seal the gap at the waist and are quicker to get into, which suits crews that stay cold. Bibs with a separate jacket give you a layer to shed at the dock, which suits crews moving between cold and warm zones.' },
          { q: 'Which gloves should I pick?', a: `Coldshield gloves are stated to ${MINUS}25°F for sustained cold. Softshell insulated gloves trade some warmth for dexterity, and the leather grip and NeoGrip options are for handling, where grip and abrasion matter more than the last few degrees.` },
        ],
      },
    ],
  },

  'contact.header': {
    heading: 'Get In Touch',
    blurb: 'Sizing, stock, a bulk order or a return — send it here and we will come back to you, usually the same business day.',
  },

  'contact.support': {
    items: [
      { icon: 'email', title: 'email us', line: 'info@tecbro.co', body: 'Send us the order number and we will come back to you, usually the same business day.' },
      { icon: 'package', title: 'bulk & team orders', line: 'Ten units or more', body: 'Volume pricing and mixed-size sheets, handled directly.' },
      { icon: 'phone', title: 'call us', line: 'Mon – Fri, 09:00 – 17:00 ET', body: '+1 718 974 3615' },
    ],
  },

  /* The shop assistant, the chat in the corner (assistant.js). It shows only
     while the server has a Gemini key; set enabled to false to hide it. */
  chat: {
    enabled: true,
    title: 'Tecbro Assistant',
    greeting: 'Hi, I am the Tecbro assistant. Ask me which gear suits your job, what size to order, or about shipping, returns and your order.',
    suggestions: ['What should I wear in a freezer?', 'Help me find my size', 'Where is my order?', 'How do returns work?'],
    note: 'Answers are written by AI and can be wrong. Please do not share card details.',
  },

  'journal.header': {
    eyebrow: 'from the cold chain',
    heading: 'Journal',
    blurb: 'Buying guides, sizing and what the ratings actually mean.',
    background: 'art/page-banner.jpg',
    style: 'glow',     // TRIAL: the dark orange-glow banner; remove for the photograph
  },

  /* --------------------------------------------------------------- footer */
  'footer.newsletter': {
    heading: 'stay ahead of the cold',
    blurb: 'New arrivals, restocks and cold-weather guidance. No more than once a month.',
    background: 'art/band-newsletter-ce8bdf03.webp',
    backgroundFocus: '40% 32%',     // where the photograph is cropped from
    buttonText: 'sign up',
  },

  'footer.columns': {
    columns: [
      {
        title: 'about', links: [
          { label: 'about us', href: '/about' },
          { label: 'our story', href: '/our-story' },
          { label: 'our purpose', href: '/our-purpose' },
          { label: 'our promise', href: '/our-promise' },
          { label: 'what sets us apart', href: '/what-sets-us-apart' },
          { label: 'bulk & team orders', href: '/bulk-orders' },
        ],
      },
      {
        title: 'categories', links: [
          { label: 'coveralls', href: '/category/coveralls' },
          { label: 'jackets & parkas', href: '/category/jackets-parkas' },
          { label: 'bib overalls', href: '/category/bib-overalls' },
          { label: 'gloves', href: '/category/gloves' },
          { label: 'headwear', href: '/category/headwear' },
          { label: 'accessories', href: '/category/accessories' },
        ],
      },
      {
        title: 'customer service', links: [
          { label: 'contact us', href: '/contact' },
          { label: 'faqs', href: '/faq' },
          { label: 'size guide', href: '/size-guide' },
          { label: 'order tracking', href: '/order-tracking' },
          { label: 'shipping policy', href: '/shipping-policy' },
          { label: 'returns policy', href: '/returns-policy' },
          { label: 'payment options', href: '/payment-options' },
        ],
      },
    ],
  },

  'footer.legal': {
    copyright: 'Copyright © 2026 Tecbro. All rights reserved',
    links: [
      { label: 'Terms & Conditions', href: '/terms-conditions' },
      { label: 'Privacy Policy', href: '/privacy-policy' },
      { label: 'Shipping Policy', href: '/shipping-policy' },
      { label: 'Returns Policy', href: '/returns-policy' },
    ],
  },

  /* ------------------------------------------- log in and sign up pages */
  // the panel beside the form: a photograph, a few points, and statements
  // that step through with the arrows (Tecbro's own, not customer quotes)
  'auth.panel': {
    image: 'art/auth-crew-pipe.webp',
    tags: [`Rated to ${MINUS}50°F`, 'Free shipping over $50', '30-day free returns'],
    slides: [
      { quote: 'Your orders in one place, your details ready at checkout, and reordering for the crew in a few clicks.', name: 'Your Tecbro account', role: 'Free to create' },
      { quote: 'If the job does not stop when the temperature drops, the gear should not either.', name: 'Tecbro', role: 'Our promise' },
      { quote: 'CHILL-BLOC® coveralls, parkas, bibs and gloves for freezers, job sites and long days outside.', name: 'Insulated workwear', role: 'Sizes XS to 5XL' },
    ],
  },

  /* ---------------------------------------- about pages and policies */
  ...seedPages,
  ...seedSize,

  /* ------------------------------------------------------------- commerce */
  /* delivery charges (server/src/shipping.js): $10, free from $50 of
     products, urgent delivery $20 per item */
  shipping: {
    standard: 10,
    freeThreshold: 50,
    urgentPerItem: 20,
    note: 'Regular delivery is free on orders of $50 or more to the continental US, and $10 on smaller orders. Urgent delivery, within 2 business days, is $20 more per item.',
  },
};

export const seedCategories = [
  { slug: 'coveralls', name: 'Coveralls', image: 'art/cat-coveralls.jpg', position: 1, blurb: 'One-piece insulation for freezers and sustained cold.' },
  { slug: 'jackets-parkas', name: 'Jackets & Parkas', image: 'art/cat-jackets.jpg', position: 2, blurb: 'Coverage for static work, movement for everything else.' },
  { slug: 'bib-overalls', name: 'Bib Overalls', image: 'art/cat-bibs.jpg', position: 3, blurb: 'The lower half of a coverall, with a layer you can shed.' },
  { slug: 'gloves', name: 'Gloves', image: 'art/cat-gloves.jpg', position: 4, blurb: 'Grip first, then insulation. A glove that stays on is a warm hand.' },
  { slug: 'headwear', name: 'Headwear', image: 'art/cat-headwear.jpg', position: 5, blurb: 'Close the gap at the collar, where the heat leaves.' },
  { slug: 'accessories', name: 'Accessories', image: 'art/cat-coveralls.jpg', position: 6, blurb: 'The small things that finish the kit.' },
];

/** catalogue category slug -> our category slug */
export const CATEGORY_MAP = {
  coveralls: 'coveralls',
  jackets: 'jackets-parkas',
  bibs: 'bib-overalls',
  gloves: 'gloves',
  headwear: 'headwear',
  accessories: 'accessories',
};
