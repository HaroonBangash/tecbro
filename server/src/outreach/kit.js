/**
 * The sales kit's starting text: what Outreach (admin) says about Tecbro to
 * businesses, before anyone has edited it.
 *
 * Everything here is editable in Admin › Outreach › Sales kit and is then
 * kept in the database (outreach_kv, key "kit"); this file only fills the gaps.
 * The claims are the shop's own -- ratings and materials from the catalogue,
 * the bulk-order terms from the Bulk orders page -- so nothing is promised
 * that the shop does not already say. Volume discounts are left empty for
 * the shop to fill in: until they are, emails say "volume pricing on request".
 *
 * Placeholders in the emails ({{first_name}} ...) are listed in FIELDS and
 * filled per business by store.js (render).
 */

export const FIELDS = [
  ['first_name', "The contact's first name, or \"there\""],
  ['company', 'The business name'],
  ['city', 'Its city'],
  ['industry', 'Its trade, e.g. "cold storage"'],
  ['opener', "A first line about the business's work (the trade's, or the AI's)"],
  ['pain', "The trade's main cold-weather problem"],
  ['products', 'The 3-4 products picked for the trade, one per line'],
  ['crew', '"your crew of 40" when the crew size is known, else "your crew"'],
  ['pricing', 'The volume discounts, one per line (or "on request")'],
  ['pricing_short', '" -- up to 15% off at 100+ units", when discounts are set'],
  ['bulk_link', 'The bulk-orders page'],
  ['phone', "The shop's phone number"],
  ['signature', "Your name, title, phone and the website"],
];

/* delayDays: days after the previous email, so 0, 3, 4, 7 go out on days 0, 3, 7 and 14 */
const SEQUENCE = [
  {
    delayDays: 0,
    subject: 'Cold-weather gear for the {{company}} crew',
    body: `Hi {{first_name}},

{{opener}}

I'm with Tecbro, a New York workwear supplier. Our CHILL-BLOC® line is built for exactly that: insulated coveralls rated to −50°F, hi-vis outerwear, bib overalls, and the gloves and balaclavas that finish the kit.

For {{industry}} teams, these are usually the place to start:
{{products}}

For crew orders we quote volume pricing{{pricing_short}}, usually the same business day. Purchase orders are welcome, and one order can be split across several sites.

Would a quick quote for {{crew}} be useful? Just reply and I'll put it together; sizes can come later.

{{signature}}`,
  },
  {
    delayDays: 3,
    subject: '',          // empty: a reply in the same thread ("Re: ...")
    body: `Hi {{first_name}},

Following up on my note about winter gear for {{company}}. One thing that matters for {{industry}} crews: {{pain}}

If it helps, I can send a size sheet for the team to fill in, and we'll come back with one price for the whole order. The range is here: {{bulk_link}}

{{signature}}`,
  },
  {
    delayDays: 4,
    subject: '',
    body: `Hi {{first_name}},

A quick one. Most crews we kit out order one set per person (outer layer, gloves, balaclava), so everyone is covered the same way. Our volume pricing:
{{pricing}}

If winter gear is already sorted for this season, no problem. Is there someone else at {{company}} who looks after workwear I should speak to?

{{signature}}`,
  },
  {
    delayDays: 7,
    subject: '',
    body: `Hi {{first_name}},

I haven't heard back, so I'll leave it here; I don't want to crowd your inbox. If cold-weather gear for the crew comes up later in the season, reply to this email or call {{phone}} and we'll quote it the same day.

Stay warm out there,
{{signature}}`,
  },
];

const INDUSTRIES = [
  {
    key: 'cold-storage', label: 'Cold storage & freezer warehouses', short: 'cold storage',
    opener: 'Teams working shifts in freezers and cold rooms lose time every hour they spend warming up.',
    pain: 'long shifts at −10°F to −20°F, where a coverall that is warm enough for an hour is not warm enough for a shift. Ours are rated to −50°F.',
    products: ['chill-bloc-coveralls-with-hood', 'chill-bloc-bib-overalls', 'chill-bloc-coldshield-gloves', 'chill-bloc-fleece-balaclava'],
  },
  {
    key: 'food-processing', label: 'Food processing & meatpacking', short: 'food processing',
    opener: 'Processing floors and cold rooms are hard on crews: cold, damp and on their feet all shift.',
    pain: 'staying warm without losing the freedom to move on the line. Bib overalls and a parka you can shed between rooms work better than one heavy layer.',
    products: ['chill-bloc-bib-overalls', 'chill-blocparka', 'chill-bloc-softshell-insulated-gloves', 'chill-bloc-fleece-headband'],
  },
  {
    key: 'logistics', label: 'Trucking, distribution & 3PL', short: 'distribution and trucking',
    opener: 'Dock and yard crews spend the day going in and out of trailers and reefers, in the cold and the dark.',
    pain: 'being seen in the yard at 5 a.m. Our hi-vis coveralls and parkas have reflective banding and are still rated for serious cold.',
    products: ['chill-blochivis-coveralls', 'chill-bloc-hivis-parka', 'chill-bloc-neo-grip-gloves', 'chill-bloc-fleece-gaiter'],
  },
  {
    key: 'construction', label: 'Construction & contractors', short: 'construction',
    opener: 'Winter is when job sites slow down, and cold crews are a big part of why.',
    pain: 'gear that works with a hard hat and a harness. Our no-hood coveralls are hard-hat friendly and built with tear-resistant shells and riveted stress points.',
    products: ['chill-bloc-coveralls-without-hood', 'chill-bloc-hivis-bib-overalls', 'chill-bloc-leather-grip-gloves', 'chill-bloc-flex-balaclava'],
  },
  {
    key: 'road-utilities', label: 'Road crews, utilities & public works', short: 'road and utility',
    opener: 'Road, utility and public-works crews need to be seen and stay warm, often through the night.',
    pain: 'hi-vis that is actually warm. Most hi-vis is a vest over whatever people own; ours is the insulated layer itself, with reflective banding.',
    products: ['chill-bloc-hivis-orange-jacket', 'chill-bloc-hivis-orange-coveralls', 'chill-bloc-hivis-bib-overalls', 'chill-bloc-coldshield-gloves'],
  },
  {
    key: 'oil-gas', label: 'Oil, gas & energy', short: 'energy',
    opener: 'Field crews in oil, gas and energy work in some of the coldest, most exposed conditions there are.',
    pain: 'durability as much as warmth. Our coveralls have tear-resistant shells, reinforced seams and brass rivets at stress points, rated to −50°F.',
    products: ['chill-bloc-coveralls-with-hood', 'chill-bloc-reflective-coveralls', 'chill-bloc-leather-grip-gloves', 'chill-bloc-fleece-balaclava'],
  },
  {
    key: 'ports-airports', label: 'Ports, rail yards & airport ground crews', short: 'port and ground-crew',
    opener: 'Ramp, dock and yard crews stand in the wind all shift, with traffic moving around them.',
    pain: 'wind and visibility together. A hi-vis parka with a real insulated layer keeps people warm and seen.',
    products: ['chill-bloc-hivis-parka', 'chill-bloc-reflective-coveralls', 'chill-bloc-neo-grip-gloves', 'chill-bloc-fleece-gaiter'],
  },
  {
    key: 'snow-landscaping', label: 'Snow removal & landscaping', short: 'snow-removal',
    opener: 'Snow-removal crews start before dawn and stay out until the lots are clear.',
    pain: 'long, wet nights. Bib overalls with a jacket on top let crews add or shed a layer as the night goes on.',
    products: ['chill-bloc-bib-overalls', 'chill-bloc-two-tone-work-jacket', 'chill-bloc-softshell-insulated-gloves', 'chill-bloc-fleece-headband'],
  },
  {
    key: 'agriculture', label: 'Farms, dairy & agriculture', short: 'farm',
    opener: 'Farm and dairy work does not stop for the weather, and neither do the crews.',
    pain: 'gear that stands up to daily outdoor work. Our coveralls and bibs are built for it, with tough shells and insulation rated for deep cold.',
    products: ['chill-bloccamo-coveralls', 'chill-bloc-bib-overalls', 'chill-bloc-leather-grip-gloves', 'chill-bloc-fleece-gaiter'],
  },
  {
    key: 'general', label: 'Other businesses', short: 'outdoor',
    opener: 'Crews that work outside or in the cold all winter get through a lot of gear.',
    pain: 'warmth that lasts a full shift. Our coveralls are rated to −50°F and our gloves to −25°F.',
    products: ['chill-bloc-coveralls-without-hood', 'chill-bloc-hivis-parka', 'chill-bloc-coldshield-gloves', 'chill-bloc-fleece-balaclava'],
  },
];

export const DEFAULT_KIT = {
  oneLiner: 'Tecbro supplies cold-weather workwear to crews that work in the cold: freezers, docks, job sites and roads.',
  elevator: 'We are Tecbro, a New York workwear supplier. Our CHILL-BLOC® line is insulated workwear for people who work in the cold: coveralls rated to −50°F, hi-vis jackets and parkas, bib overalls, gloves rated to −25°F and balaclavas. For crews we quote volume pricing, usually the same business day, take purchase orders, and can split one order across several sites.',
  valueProps: [
    'Rated warmth: coveralls rated to −50°F, gloves to −25°F.',
    'Built for daily work: tear-resistant nylon and CORDURA® shells, reinforced seams, brass rivets at stress points.',
    'Hi-vis options with reflective banding for road, yard and dock crews.',
    'A full kit from one supplier: coveralls, bibs, parkas, gloves, balaclavas and gaiters.',
    'Crew orders made simple: one quote, purchase orders welcome, one invoice, delivery split across sites.',
    'Fast answers: quotes usually the same business day.',
  ],
  // emails say "on request" until at least one discount is filled in
  pricing: [
    { min: 10, discount: null },
    { min: 25, discount: null },
    { min: 50, discount: null },
    { min: 100, discount: null },
  ],
  pricingNote: 'Prices are per unit, before tax and delivery. Mixed products count together.',
  industries: INDUSTRIES,
  sequence: SEQUENCE,
  callScript: `Opening (10 seconds)
"Hi, is this {{first_name}}? This is [your name] from Tecbro, we make cold-weather workwear for crews. Have I caught you at a bad time?"

Reason for the call
"I'm calling because {{industry}} crews are the people we build for. Our CHILL-BLOC® coveralls are rated to −50°F, and we do crew pricing. Who looks after workwear for your team?"

Questions (listen more than you talk)
1. How many people are working in the cold this winter?
2. Where is the coldest place they work, and for how long at a time?
3. What are they wearing now, and what do they complain about?
4. Hi-vis needed? Hard hats?
5. How do you usually buy: purchase order, card, one site or several?
6. When do you normally order winter gear?

Close
"Based on that, I'd suggest [2-3 products]. Can I send a quote for [N] people today? What's the best email for it?"

After the call
Log it on the business's page (Log a call), set the follow-up date, and send the quote the same day.`,
  voicemail: `"Hi {{first_name}}, [your name] from Tecbro. We make insulated workwear for {{industry}} crews, coveralls rated to −50°F, with crew pricing. I'll send you a short email as well. My number is {{phone}}. Thanks."`,
  linkedin: `Hi {{first_name}}, I work with {{industry}} teams on cold-weather workwear (Tecbro, CHILL-BLOC® line, rated to −50°F). Would be good to connect, and happy to quote crew gear if it's ever useful.`,
  objections: [
    { q: 'We already have a supplier.',
      a: 'Most crews we work with did too. We can quote one item side by side, the coverall or the gloves, so you can compare price and warmth without changing anything else.' },
    { q: 'It is too expensive.',
      a: 'Look at it per season: a coverall that lasts two winters costs less than two that do not. And at crew volume the price comes down; how many people are we talking about?' },
    { q: 'Just send me some information.',
      a: 'Happy to. So I send the right 3-4 items instead of a catalogue: how big is the crew, and what is the coldest place they work?' },
    { q: 'Not now, the budget is set.',
      a: 'Understood. When do you usually order winter gear? I will check back then. (Set the follow-up date on their page.)' },
    { q: 'Can we try it first?',
      a: 'Yes. Order one or two pieces on tecbro.co to check fit and warmth, then send the crew order when you are happy.' },
    { q: 'Can you put our logo on it?',
      a: 'Tell us the items and the quantity, and we will confirm what we can do and the lead time before anything is agreed.' },
    { q: 'How fast can you deliver?',
      a: 'In-stock items ship quickly; the quote gives a firm lead time for anything that is not in stock, before you commit.' },
  ],
};

/** a saved kit with anything missing (a new field, a whole new trade) taken from the defaults */
export function withDefaults(saved) {
  const kit = { ...DEFAULT_KIT, ...(saved || {}) };
  if (!Array.isArray(kit.industries) || !kit.industries.length) kit.industries = DEFAULT_KIT.industries;
  if (!kit.industries.some(i => i.key === 'general')) kit.industries = [...kit.industries, INDUSTRIES.at(-1)];
  if (!Array.isArray(kit.sequence) || !kit.sequence.length) kit.sequence = DEFAULT_KIT.sequence;
  if (!Array.isArray(kit.pricing)) kit.pricing = DEFAULT_KIT.pricing;
  if (!Array.isArray(kit.valueProps)) kit.valueProps = DEFAULT_KIT.valueProps;
  if (!Array.isArray(kit.objections)) kit.objections = DEFAULT_KIT.objections;
  return kit;
}

/* the designs an email of the sequence can go out in (designs.js); "plain" is text only */
export const DESIGN_KEYS = ['plain', 'letter', 'showcase', 'pricing', 'spotlight'];

/**
 * Ready-made emails (Dec 2026), in the styles US B2B sales teams use, each
 * with the design it suits. Loaded into an email of the sequence from the
 * Sales kit, then edited like any other; only the shop's own claims (the kit's
 * value points and the bulk-order terms) are used. `first`: written to open a
 * conversation; the others follow up in the same thread (no subject).
 */
export const TEMPLATES = [
  {
    key: 'crew-quote', first: true, design: 'letter', name: 'The crew quote',
    style: 'Classic opener: who we are, the 3-4 products for their trade, one easy question.',
    subject: SEQUENCE[0].subject, body: SEQUENCE[0].body,
  },
  {
    key: 'problem-solution', first: true, design: 'letter', name: 'Problem, then solution',
    style: 'Names the cold-weather problem of their trade first, then the gear that solves it (the "PAS" formula).',
    subject: 'Keeping the {{company}} crew warm all shift',
    body: `Hi {{first_name}},

{{opener}}

The usual answer is more layers, which slows people down and still runs out of warmth halfway through a shift. What works better is one layer built for the job: {{pain}}

For {{crew}}, this is what I would suggest:
{{products}}

Want me to price it out? Reply with a rough headcount and I'll send a quote, usually the same business day.

{{signature}}`,
  },
  {
    key: 'quick-question', first: true, design: 'plain', name: 'Quick question',
    style: 'Very short, asks for the right person. Short first emails get the most replies.',
    subject: 'Quick question about winter gear',
    body: `Hi {{first_name}},

Who looks after workwear and PPE for the crew at {{company}}?

We supply insulated workwear rated to −50°F to {{industry}} teams, with volume pricing for crew orders. If that's you, I'd be glad to send a quick quote. If not, a pointer to the right person would be much appreciated.

{{signature}}`,
  },
  {
    key: 'before-the-cold', first: true, design: 'spotlight', name: 'Before the cold hits',
    style: 'Timely: order the winter kit early, while every size is easy to get.',
    subject: 'Winter gear for {{company}}, before the cold hits',
    body: `Hi {{first_name}},

Most {{industry}} teams order their winter gear once a season, and ordering early is the easiest way to get every size the crew needs.

These are the pieces {{industry}} crews order most:
{{products}}

We quote crew orders{{pricing_short}}, take purchase orders, and can split one order across several sites.

Would it help if I put a quote together for {{crew}} now? A rough headcount is enough; sizes can come later.

{{signature}}`,
  },
  {
    key: 'try-one-first', first: true, design: 'showcase', name: 'Try one first',
    style: 'Low commitment: test one or two pieces on a real shift before the crew order.',
    subject: 'Try it on one shift before you kit out the crew',
    body: `Hi {{first_name}},

Changing workwear for a whole crew is a big decision, so here's a small first step: order one or two pieces, try them on a real shift, and send the crew order once you're happy with the fit and the warmth.

For {{industry}} teams, these are the ones to try:
{{products}}

The crew order then gets volume pricing{{pricing_short}}, one invoice, and delivery split across sites if you need it.

{{signature}}`,
  },
  {
    key: 'size-sheet', first: false, design: 'letter', name: 'Follow-up: the size sheet',
    style: 'Brings up the trade\'s main problem and offers to make the order easy.',
    subject: '', body: SEQUENCE[1].body,
  },
  {
    key: 'the-kit', first: false, design: 'showcase', name: 'Follow-up: the full kit',
    style: 'Shows the gear their trade orders most, as photo cards.',
    subject: '',
    body: `Hi {{first_name}},

Here's the kit {{industry}} crews order most from us, in one place:
{{products}}

Every piece is CHILL-BLOC®: insulated, built for daily work, with hi-vis options for crews who need to be seen. Reply with a headcount and I'll quote the whole set.

{{signature}}`,
  },
  {
    key: 'pricing', first: false, design: 'pricing', name: 'Follow-up: crew pricing',
    style: 'The volume discounts as a table, and a question to find the right person.',
    subject: '', body: SEQUENCE[2].body,
  },
  {
    key: 'break-up', first: false, design: 'plain', name: 'Follow-up: the last email',
    style: 'A polite last note that leaves the door open ("break-up" email). Often gets late replies.',
    subject: '', body: SEQUENCE[3].body,
  },
];
