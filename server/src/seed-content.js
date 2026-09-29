/**
 * Every piece of editable copy on the site, addressed by key.
 * The admin panel renders these as forms; the frontend reads them through /api/content.
 * Claims are limited to what the catalogue states: −50°F coveralls, −25°F Coldshield gloves.
 */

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
    social: [
      { label: 'Facebook', href: '' },
      { label: 'Instagram', href: '' },
      { label: 'X', href: '' },
      { label: 'YouTube', href: '' },
    ],
  },

  announcements: [
    { text: 'CHILL-BLOC® coveralls rated to −50°F.', linkText: 'shop now', href: '/shop' },
    { text: 'Free standard shipping across the continental US.', linkText: 'shop now', href: '/shop' },
    { text: '60-day free returns on every order.', linkText: 'see our policy', href: '/faq' },
  ],

  nav: [
    {
      label: 'Shop', href: '/shop', children: [
        { label: 'Coveralls', href: '/category/coveralls' },
        { label: 'Jackets & Parkas', href: '/category/jackets-parkas' },
        { label: 'Bib Overalls', href: '/category/bib-overalls' },
        { label: 'Gloves', href: '/category/gloves' },
        { label: 'Headwear', href: '/category/headwear' },
        { label: 'Accessories', href: '/category/accessories' },
      ],
    },
    { label: 'About', href: '/about', children: [] },
    { label: 'Journal', href: '/journal', children: [] },
    {
      label: 'Help', href: '/faq', children: [
        { label: 'FAQ', href: '/faq' },
        { label: 'Get In Touch', href: '/contact' },
        { label: 'Order Tracking', href: '/order-tracking' },
        { label: 'Cart', href: '/cart' },
      ],
    },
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

  'home.newArrivals': {
    eyebrow: 'shop new in',
    heading: 'New Arrivals',
    source: 'featured',
  },

  'home.categories': {
    eyebrow: 'Shop by category',
    heading: 'What are you working in?',
  },

  'home.marqueeOne': {
    items: [`Rated to ${MINUS}50°F`, 'Free US shipping'],
  },

  'home.range': {
    eyebrow: 'explore the range',
    heading: 'made for the cold',
  },

  'home.splitOne': {
    heading: 'Coveralls',
    blurb: `One-piece insulation for freezers and cold storage, down to a stated ${MINUS}50°F.`,
    ctaText: 'shop all coveralls',
    ctaHref: '/category/coveralls',
    image: 'art/split-coveralls.jpg',
    categories: ['coveralls', 'bib-overalls'],
  },

  'home.splitTwo': {
    heading: 'jackets & parkas',
    blurb: 'Layer up or wear alone. Built to move on a job site, not just to stand in.',
    ctaText: 'shop all jackets',
    ctaHref: '/category/jackets-parkas',
    image: 'art/split-jackets.jpg',
    categories: ['jackets-parkas'],
  },

  'home.marqueeTwo': {
    items: ['Free standard shipping to the continental US'],
  },

  'home.about': {
    eyebrow: 'About us',
    heading: 'Cold-weather workwear, sold on a stated temperature rating',
    badge: `Rated to ${MINUS}50°F ✦ Rated to ${MINUS}50°F ✦ `,
    body: [
      'Tecbro supplies CHILL-BLOC® insulated workwear to freezer crews, cold-storage warehouses, job sites and anyone whose day does not stop when the temperature does.',
      'The range runs from one-piece coveralls and bib overalls through parkas, jackets, gloves and headwear, in sizes XS to 5XL. Every order ships from our New York warehouse within two business days, with free standard shipping across the continental US and 60 days to return anything unworn.',
    ],
    ctaText: 'learn more about us',
    ctaHref: '/about',
  },

  'home.promises': {
    items: [
      { icon: 'shield', title: `Rated to ${MINUS}50°F`, body: `CHILL-BLOC® coveralls carry a manufacturer-stated ${MINUS}50°F rating; Coldshield gloves are stated to ${MINUS}25°F.` },
      { icon: 'truck', title: 'Free US shipping', body: 'Standard shipping is free on every order to the continental US.' },
      { icon: 'return', title: '60-day free returns', body: 'Return anything unworn and unwashed within 60 days, with a free prepaid label.' },
      { icon: 'package', title: 'Bulk and team orders', body: 'Kitting out a crew of ten or more? Talk to us about volume pricing.' },
    ],
  },

  'home.finishTheKit': {
    eyebrow: 'hands, head and extras',
    heading: 'Finish the kit',
    categories: ['gloves', 'headwear', 'accessories'],
  },

  'home.specs': {
    eyebrow: 'specifications',
    heading: 'What the gear is rated for',
    background: 'art/band-testimonials.jpg',
    items: [
      { quote: `A manufacturer-stated ${MINUS}50°F rating, a hood that clears a hard hat, and a full-length two-way zip for getting in and out over boots.`, source: 'CHILL-BLOC® Coveralls with Hood', note: 'manufacturer-stated rating', product: 'chill-bloc-coveralls-with-hood' },
      { quote: `Stated to ${MINUS}25°F, with a textured grip palm that still works on a pallet jack handle at the end of a shift.`, source: 'CHILL-BLOC® Coldshield Gloves', note: 'manufacturer-stated rating', product: 'chill-bloc-coldshield-gloves' },
      { quote: 'Sizes XS through 5XL across the range, so a whole crew can be kitted from a single order.', source: 'CHILL-BLOC® Parka', note: 'sizing', product: 'chill-bloc-parka' },
      { quote: 'Ships from our New York warehouse within two business days, with free standard shipping to the continental US.', source: 'CHILL-BLOC® Bib Overalls', note: 'every order', product: 'chill-bloc-bib-overalls' },
    ],
  },

  'home.rangeMarquee': {
    items: ['CHILL-BLOC®', 'Coveralls', 'Jackets & Parkas', 'Bib Overalls', 'Gloves', 'Headwear'],
  },

  'home.journal': {
    eyebrow: 'from the cold chain',
    heading: 'Tips and inspiration',
    ctaText: 'see all posts',
    ctaHref: '/journal',
  },

  /* ---------------------------------------------------------------- pages */
  'shop.header': {
    heading: 'Shop',
    blurb: 'Insulated coveralls, parkas, bib overalls, gloves and headwear for freezers, job sites and long days outside. Sizes XS to 5XL, free US shipping.',
    background: 'art/page-banner.jpg',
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
    background: 'art/split-coveralls.jpg',
  },

  'about.marquee': {
    items: [`Rated to ${MINUS}50°F`, 'Free US shipping', '60-day free returns', 'Ships from New York', 'Sizes XS to 5XL', 'Bulk and team orders'],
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
          { q: 'Can I change or cancel an order?', a: 'If the order has not left the warehouse we can change or cancel it. Orders are processed within two business days, so email us as soon as you can and quote the order number.' },
          { q: 'Which payment methods do you accept?', a: 'All major cards, plus the wallet and express checkout options shown at the payment step. You do not need an account to check out.' },
        ],
      },
      {
        title: 'Shipping & returns',
        items: [
          { q: 'How much is shipping?', a: 'Standard shipping is free on every order to the continental US. Expedited delivery is available at checkout for orders that need to arrive sooner.' },
          { q: 'How long will my order take?', a: 'In-stock orders are processed within two business days from our New York warehouse, Monday to Friday. Standard delivery is then five to seven business days via USPS, UPS or FedEx; expedited is three to four business days in total.' },
          { q: 'Do you ship internationally?', a: 'International shipping is available. Rates and transit times are calculated at checkout, and any duties or import taxes are the responsibility of the recipient.' },
          { q: 'What is your returns policy?', a: 'You have 60 days from shipment to return anything unworn and unwashed, with a free prepaid label. Start a return by emailing us with your order number.' },
          { q: 'The size is wrong. What now?', a: 'Return it within 60 days with your free label and order the right size, or contact us and we will arrange the swap for you.' },
        ],
      },
      {
        title: 'Care & product',
        items: [
          { q: 'How do I wash insulated workwear?', a: 'Close every zip and fasten every flap first. Warm wash with a mild detergent, no fabric softener and no bleach, then tumble dry on low until fully dry. Softener coats the fibres and flattens the loft, and a garment left damp will not loft back up.' },
          { q: 'Can I iron over the reflective tape?', a: 'No. Heat damages retroreflective tape. Keep an iron off the bands entirely, and dry hi-vis garments on low heat.' },
          { q: 'Coveralls or bib overalls?', a: 'Coveralls seal the gap at the waist and are quicker to get into, which suits crews that stay cold. Bibs with a separate jacket give you a layer to shed at the dock, which suits crews moving between cold and warm zones.' },
          { q: 'Which gloves should I pick?', a: `Coldshield gloves are stated to ${MINUS}25°F for sustained cold. Softshell insulated gloves trade some warmth for dexterity, and the leather grip and NeoGrip options are for handling, where grip and abrasion matter more than the last few degrees.` },
          { q: 'Is there a warranty?', a: 'Every garment is covered against manufacturing defects. If something fails in normal use, email us with your order number and photographs and we will sort it out.' },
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

  'journal.header': {
    eyebrow: 'from the cold chain',
    heading: 'Journal',
    blurb: 'Buying guides, sizing and what the ratings actually mean.',
    background: 'art/page-banner.jpg',
  },

  /* --------------------------------------------------------------- footer */
  'footer.newsletter': {
    heading: 'stay ahead of the cold',
    blurb: 'New arrivals, restocks and cold-weather guidance. No more than once a month.',
    background: 'art/band-newsletter.jpg',
    buttonText: 'sign up',
  },

  'footer.columns': {
    columns: [
      {
        title: 'about', links: [
          { label: 'about us', href: '/about' },
          { label: 'bulk & team orders', href: '/contact' },
          { label: 'shipping & returns', href: '/faq' },
          { label: 'size guide', href: '/faq' },
          { label: 'order tracking', href: '/order-tracking' },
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
        title: 'help', links: [
          { label: 'contact us', href: '/contact' },
          { label: 'faq', href: '/faq' },
          { label: 'order status', href: '/order-tracking' },
          { label: 'cart', href: '/cart' },
        ],
      },
    ],
  },

  'footer.legal': {
    wordmark: 'tecbro',
    copyright: 'Copyright © 2026 Tecbro. All rights reserved',
    links: [
      { label: 'Terms & Conditions', href: '/faq' },
      { label: 'Shipping & Returns', href: '/faq' },
      { label: 'Privacy Policy', href: '/faq' },
    ],
  },

  /* ------------------------------------------------------------- commerce */
  shipping: {
    freeThreshold: 0,
    standard: 0,
    expedited: 24,
    note: 'Standard shipping is free on every order to the continental US.',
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
