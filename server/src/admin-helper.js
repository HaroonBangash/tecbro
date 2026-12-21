/**
 * The admin helper (Dec 2026): the "Need help?" chat in the corner of every
 * admin page, for the shop owner, who is not technical.
 *
 * It answers "how do I ..." with short numbered steps, using the buttons'
 * exact words and links to the admin page, from the guides below (HOWTOS)
 * and a map of the admin (PAGES). For the things admin › Settings holds --
 * phone, email, address, hours, social links, the announcement bar, delivery
 * prices, the sale popup, the chat, the copyright line -- and for changing
 * some words wherever they appear, it can make the change itself: it shows a
 * card with what will change, from what to what, and an Apply button.
 * Nothing changes until the owner clicks Apply; the card then goes through
 * the same admin API the Settings page uses (routes/settings.js), which
 * checks everything again.
 *
 * The answers come from Google's Gemini, like the shop's own chat
 * (assistant.js: same key, same models, same fallbacks). Without a key, or
 * when every model is resting, the helper still answers from the guides by
 * matching words, so it is never a dead end.
 */
import { MODELS, resting, ModelError, generate, assistantKey } from './assistant.js';
import { FIELDS, GROUPS, currentSettings, previewSettings, findText } from './settings.js';

/* ------------------------------------------------------------ the admin */

export const PAGES = [
  ['/admin', 'Dashboard', 'Sales at a glance, the latest orders and reviews waiting.'],
  ['/admin/settings', 'Settings', 'Phone, email, address, opening hours, social links, announcement bar, delivery prices, sale popup and sale name, chat assistant, copyright line, dark mode, the admin password, and "Find and change words anywhere on the website".'],
  ['/admin/analytics', 'Analytics', 'Visitors and sales reports; Google Analytics and Microsoft Clarity connections.'],
  ['/admin/seo', 'SEO', 'Google and Bing verification codes; "Send all pages now" tells search engines about new pages.'],
  ['/admin/products', 'Products', 'Add, edit or delete products: names, photos, sizes, colours, prices, stock, sale discount, description.'],
  ['/admin/orders', 'Orders', 'Orders, their status, tracking numbers, and the emails to the customer.'],
  ['/admin/returns', 'Returns', 'Return requests from customers.'],
  ['/admin/coupons', 'Coupons', 'Discount codes, including the sign-up offer.'],
  ['/admin/payments', 'Payments', 'The Stripe connection that takes card payments.'],
  ['/admin/veeqo', 'Veeqo shipping', 'The Veeqo connection for shipping labels.'],
  ['/admin/care-qr', 'Care QR codes', 'QR codes for care labels that open a product\'s care page.'],
  ['/admin/signin', 'Customer sign-in', 'Google and Facebook sign-in keys.'],
  ['/admin/content', 'Page content', 'Every block of words on the website, for anything Settings does not cover: policies, FAQ, About page, homepage texts.'],
  ['/admin/homepage', 'Homepage layout', 'The order of the homepage sections; show or hide a section; add your own section.'],
  ['/admin/product-order', 'Product order', 'The order products appear in, on the homepage, the shop, the sale and each category.'],
  ['/admin/banners', 'Homepage banners', 'The big photo banners at the top of the homepage.'],
  ['/admin/home-reviews', 'Homepage reviews', 'The review cards on the homepage.'],
  ['/admin/ring', 'Homepage ring', 'The turning ring of garments on the homepage.'],
  ['/admin/rail', 'Homepage rail', 'The clothes rail on the homepage.'],
  ['/admin/journal', 'Journal', 'Blog articles.'],
  ['/admin/reviews', 'Reviews', 'Customer reviews of products: approve, hide or delete.'],
  ['/admin/notifications', 'Notifications', 'Who gets an email for every new order and review.'],
  ['/admin/translations', 'Spanish', 'The Spanish website\'s wording.'],
  ['/admin/mail', 'Mail', 'Read and write emails from the shop\'s mailboxes.'],
  ['/admin/campaigns', 'Email campaigns', 'Designed emails to customers and newsletter sign-ups.'],
  ['/admin/messages', 'Messages', 'Messages sent through the contact form, and the newsletter list.'],
  ['/admin/outreach', 'Outreach', 'Emails to businesses (B2B sales): businesses, emails, sales kit, settings.'],
];

/* verified steps, in the buttons' own words */
export const HOWTOS = [
  { title: 'Change the phone number, email or address', words: 'phone number call mobile whatsapp email mail address location street hours opening contact',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Contact details**, type the new phone number, email, address or opening hours.\n3. Click **Save contact details**.\nIt changes everywhere at once: the top of every page, the footer, the contact page, the Spanish pages, emails, the chat assistant and the outreach signature. The website shows it within a minute.' },
  { title: 'Show or hide the address in the footer', words: 'address footer hide show remove bottom',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Contact details**, tick or untick **Also show the address in the footer of every page**.\n3. Click **Save contact details**.' },
  { title: 'Change the announcement bar at the top', words: 'announcement bar top strip message banner offer notice holiday',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Announcement bar**, change a message, click **+ Add a message**, or **Remove** one.\n3. Click **Save announcement bar**.' },
  { title: 'Change delivery prices or free delivery', words: 'delivery shipping free postage charge fee urgent express threshold',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Delivery prices**, change the amounts.\n3. Click **Save delivery prices**.\nThe checkout charges the new prices straight away. If other pages still mention the old amount, Settings lists them and offers **Change them too**.' },
  { title: 'Change social media links', words: 'instagram tiktok facebook youtube twitter x social icon link',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Social media links**, paste the whole link to your page (empty = icon hidden).\n3. Click **Save social media links**.' },
  { title: 'Change some words anywhere on the website', words: 'change text words replace everywhere wording typo spelling find',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Find and change words anywhere on the website**, type the words and click **Find**.\n3. It lists every page that has them. Type the new words and click **Change everywhere**.' },
  { title: 'Change the admin password', words: 'password login admin sign in change secure',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Your admin password**, type the current password, then the new one twice (at least 8 characters).\n3. Click **Change password**. Other computers that were signed in are signed out.' },
  { title: 'Add a new product', words: 'add new product create item upload listing',
    steps: '1. Open [Products](/admin/products) and click **+ New product**.\n2. Fill in **Name**, **SKU** and **Category** (the Slug fills itself).\n3. Type the sizes in **Sizes (one per line)** and colours in **Colours (one per line)**.\n4. In the table, type each **Price** (or use **Set all prices**) and **Quantity**.\n5. Add photos with the file picker under **Images**; click **★** on the photo that should be the main one.\n6. Tick **Published** and click **Save product**.' },
  { title: 'Change a product\'s price', words: 'price cost change product dollar',
    steps: '1. Open [Products](/admin/products) and click **Edit** next to the product.\n2. In the sizes table, change the **Price** (or **Set all prices** for every size).\n3. Click **Save product**.' },
  { title: 'Change stock or mark a size sold out', words: 'stock quantity sold out inventory available out of stock',
    steps: '1. Open [Products](/admin/products) and click **Edit** next to the product.\n2. In the sizes table, type the **Quantity** (0 = sold out) or untick **In stock**.\n3. Click **Save product**.' },
  { title: 'Change product photos', words: 'photo picture image product upload replace main',
    steps: '1. Open [Products](/admin/products) and click **Edit**.\n2. Under **Images**, add photos with the file picker; **×** removes one, **★** makes it the main photo, **←** **→** move it.\n3. Click **Save product**.' },
  { title: 'Start, change or end a sale', words: 'sale discount percent off reduce promotion end sale stop sale',
    steps: '1. Open [Products](/admin/products) and click **Edit** on a product.\n2. Tick **Put this product on sale** and type the **Discount** (% off) or the **Sale price**.\n3. Click **Save product**. Do the same for each product in the sale.\nTo end the sale for a product, untick the box and save. The sale popup and sale banners show by themselves while any product is on sale. The sale\'s name is in [Settings](/admin/settings) › **Sale popup and sale name**.' },
  { title: 'Turn the sale popup on or off', words: 'popup pop up window sale popup',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Sale popup and sale name**, tick or untick **Show the sale popup**, or change its words.\n3. Click **Save sale popup and sale name**.' },
  { title: 'Make a discount code (coupon)', words: 'coupon code discount voucher promo',
    steps: '1. Open [Coupons](/admin/coupons) and click **New coupon**.\n2. Type a **Code** (or click **Random**), choose **Takes off** (percentage or fixed amount) and the amount.\n3. If you like, set **Minimum order**, **Usage limit**, **Starts** and **Ends**.\n4. Keep **On (works at checkout)** ticked and click **Create coupon**.\nTo stop a code, click **Turn off** on its row.' },
  { title: 'Ship an order and add tracking', words: 'order ship shipped tracking number dispatch courier fedex ups usps dhl',
    steps: '1. Open [Orders](/admin/orders) and click **Details** on the order.\n2. Pick the carrier and type the **Tracking number**.\n3. Click **Save and mark as shipped**. The customer gets the "on its way" email.' },
  { title: 'Handle a return', words: 'return refund exchange send back',
    steps: '1. Open [Returns](/admin/returns) and click **Update** on the request.\n2. Choose **Approved** (or **Not accepted** with a note) and click **Save**.\n3. When the parcel arrives, choose **Received**.\n4. Refund the money in your Stripe dashboard, then choose **Refunded**, type the **Amount refunded ($)** and save.' },
  { title: 'Approve or delete a customer review', words: 'review approve delete hide star rating feedback',
    steps: '1. Open [Reviews](/admin/reviews) › **Waiting**.\n2. Click **Approve: put it on the shop**, or **Delete**.' },
  { title: 'Change the homepage banners', words: 'banner homepage hero slide big photo top',
    steps: '1. Open [Homepage banners](/admin/banners).\n2. Change the words, or **Upload** / **Replace** the **Computer photo** and **Phone photo**. **+ Add a banner** adds one.\n3. Click **Save banners**.' },
  { title: 'Change the order of products', words: 'order arrange sort reorder position first',
    steps: '1. Open [Product order](/admin/product-order) and choose the tab (homepage, shop, sale or a category).\n2. Drag the products, or type a position number.\n3. Click **Save order**.' },
  { title: 'Show, hide or move a homepage section', words: 'homepage section hide show move layout',
    steps: '1. Open [Homepage layout](/admin/homepage).\n2. Use **▲** **▼** to move a section, or the **Showing** / **Hidden** switch.\n3. Click **Save homepage**.' },
  { title: 'Write a journal article', words: 'journal blog article post write',
    steps: '1. Open [Journal](/admin/journal) and click **+ New article**.\n2. Fill in **Title**, **Excerpt**, and the body with **+ Paragraph** / **+ Heading**.\n3. Tick **Published** and click **Save article**.' },
  { title: 'Edit a policy page or the FAQ', words: 'policy privacy terms shipping policy returns policy faq question answer',
    steps: '1. Open [Page content](/admin/content).\n2. Under **Pages & policies** click the page (e.g. page.returns-policy), or under **FAQ** click **faq.groups**.\n3. Change the text and click **Save**.\nTip: to change one word or number on every page at once, use **Find and change words** in [Settings](/admin/settings).' },
  { title: 'Get an email for every order or review', words: 'notification alert email new order new review notify',
    steps: '1. Open [Notifications](/admin/notifications).\n2. Type the email addresses (one per line) and tick **Every new order** / **Every new review**.\n3. Click **Save**, then **Send a test email**.' },
  { title: 'Fix a Spanish translation', words: 'spanish translation espanol language',
    steps: '1. Open [Spanish](/admin/translations).\n2. Search for the words, change the Spanish box and click **Save**.' },
  { title: 'Send an email campaign to customers', words: 'campaign newsletter email customers marketing send',
    steps: '1. Open [Email campaigns](/admin/campaigns) and pick a starting point.\n2. Fill in the name and subject, add the blocks, choose who gets it.\n3. Click **Send a test** first, then **Send to N people**.' },
  { title: 'Email one business (outreach), with a ready-made email or design', words: 'outreach business businesses b2b email write send pitch template ready-made sales kit design showcase pricing letter spotlight lead company draft',
    steps: '1. Open [Outreach](/admin/outreach), go to **Businesses** and click the business.\n2. Click **✉ Write an email** (top right).\n3. **Step 1:** click an email card. It is filled in for that business already: their name, the products for their trade, your pricing and signature. Or click **✨ Write it for me** (AI) or **Blank email**.\n4. **Step 2:** choose how it looks: **Plain text** (best for a first email), **Personal letter**, **Product showcase**, **Volume pricing sheet** or **Industry spotlight**.\n5. **Step 3:** change any words. The preview beside them is exactly what they will get.\n6. Click **Send to …**. Their reply comes back to the same page and the Inbox.\nNew to it? Click **Show me how** in the email box for a walk-through. To email many businesses at once, use **Start automatic emails** instead.' },
  { title: 'Turn the chat assistant on or off', words: 'chat chatbot assistant bot greeting',
    steps: '1. Open [Settings](/admin/settings).\n2. In **Chat assistant**, tick or untick **Show the chat assistant on the website**, or change the first message.\n3. Click **Save chat assistant**.' },
];

/* ---------------------------------------------------------- what it knows */

const showValue = (f, v) => {
  if (f.kind === 'toggle') return v ? 'on' : 'off';
  if (f.kind === 'messages') return v.length ? v.map((m, i) => `(${i + 1}) "${m.text}"${m.linkText ? ` + link "${m.linkText}" to ${m.href}` : ''}`).join('; ') : '(none)';
  if (f.kind === 'money') return v === '' ? '(empty)' : `$${v}`;
  return v === '' ? '(empty)' : `"${v}"`;
};

function instructions() {
  const now = currentSettings();
  const settingLines = GROUPS.map(g => `${g.title}:\n${FIELDS.filter(f => f.group === g.id)
    .map(f => `  - ${f.id} (${f.kind}) "${f.label}": ${showValue(f, now[f.id])}`).join('\n')}`).join('\n');
  return `You are the helper inside the admin (back office) of the Tecbro online shop. You talk to the shop owner, who is not technical. Your job: tell them how to do things in this admin, in very easy steps, and make simple changes for them when a tool below can.

HOW TO ANSWER
- Short and plain. For "how do I" questions, give numbered steps, one click or one box per step. Name buttons, boxes and tabs exactly as written below, in **bold**. Link the admin page in the first step, like [Settings](/admin/settings). Use only links listed below.
- If a tool can make the change, offer it: call propose_settings_change (or propose_announcements, or propose_text_change) with the exact new values. That shows the owner a card with the change and an **Apply** button; NOTHING changes until they click Apply. Then say in one sentence what the card will do and that they should check it and click Apply. Never say a change is done.
- If they want a change but did not say the new value (e.g. "change my phone number"), ask for it in one short question. Do not guess values.
- To see where some words appear on the website, call find_text.
- Products, prices, stock, photos, the sale itself, orders, coupons, reviews, banners and articles: you cannot change those. Give the steps from the guides.
- Passwords, API keys, card numbers: never ask for them and never repeat them. Say which page and box to paste a key into (the owner does it themselves). If they type a password or key, tell them not to share it in the chat.
- If you are not sure how something works, say so plainly and suggest asking their web developer. Never invent a button or page.
- Reply in the language they write in (English, Urdu, Roman Urdu, Spanish ...), keeping button names in English as they appear.
- Changes show on the website within about a minute.

THE SETTINGS YOU CAN CHANGE (id (kind) "label": value now)
${settingLines}
Kinds: phone, email, text, longtext, url (a whole https:// link, empty hides it), money (dollars, a number), toggle ("on" / "off"), messages (use propose_announcements).
Changing phone, email, address or hours also changes every other copy on the website (contact page, Spanish pages, outreach signature) by itself.

THE ADMIN PAGES (menu on the left, top to bottom)
${PAGES.map(([href, name, what]) => `- [${name}](${href}): ${what}`).join('\n')}

GUIDES (exact steps; use these)
${HOWTOS.map(h => `## ${h.title}\n${h.steps}`).join('\n\n')}

THE WEBSITE'S OWN PAGES YOU MAY LINK (they open the shop, not the admin): /, /shop, /contact, /faq, /shipping-policy, /returns-policy, /about.`;
}

/* -------------------------------------------------------------- tools */

const S = (type, description, extra = {}) => ({ type, description, ...extra });
const SETTING_IDS = FIELDS.filter(f => f.kind !== 'messages').map(f => f.id);

const TOOLS = [
  {
    name: 'propose_settings_change',
    description: 'Shows the owner a card with these setting changes and an Apply button. Nothing changes until they click Apply.',
    parameters: {
      type: 'OBJECT',
      properties: {
        changes: {
          type: 'ARRAY',
          description: 'The settings to change.',
          items: {
            type: 'OBJECT',
            properties: {
              setting: S('STRING', 'The setting id.', { enum: SETTING_IDS }),
              value: S('STRING', 'The new value, as text: e.g. "+1 914 625 2266", "75" for $75, "on" or "off", a whole https:// link, or "" to empty a link.'),
            },
            required: ['setting', 'value'],
          },
        },
      },
      required: ['changes'],
    },
  },
  {
    name: 'propose_announcements',
    description: 'Shows a card that replaces ALL the announcement bar messages with this list (keep the ones that should stay). Nothing changes until Apply.',
    parameters: {
      type: 'OBJECT',
      properties: {
        messages: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              text: S('STRING', 'The message, short.'),
              linkText: S('STRING', 'Optional short link words after it, e.g. "shop now".'),
              href: S('STRING', 'Where the link goes: a page path like /shop, or a whole https:// link.'),
            },
            required: ['text'],
          },
        },
      },
      required: ['messages'],
    },
  },
  {
    name: 'find_text',
    description: 'Lists every place on the website (English pages, and how many Spanish translations) where some words appear.',
    parameters: { type: 'OBJECT', properties: { text: S('STRING', 'The words to look for.') }, required: ['text'] },
  },
  {
    name: 'propose_text_change',
    description: 'Shows a card that changes some words to other words everywhere on the website (or only some places, from find_text). Nothing changes until Apply. For phone, email, address, hours and delivery prices use propose_settings_change instead.',
    parameters: {
      type: 'OBJECT',
      properties: {
        find: S('STRING', 'The exact words now on the website.'),
        replace: S('STRING', 'The new words.'),
        places: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Optional: only these place keys from find_text. Leave out for everywhere.' },
      },
      required: ['find', 'replace'],
    },
  },
];

const KIND = Object.fromEntries(FIELDS.map(f => [f.id, f.kind]));

/** runs one tool: [what the model is told, a card for the owner or null] */
function runTool(name, args = {}) {
  try {
    switch (name) {
      case 'propose_settings_change': {
        const patch = {};
        for (const c of Array.isArray(args.changes) ? args.changes : []) {
          if (!SETTING_IDS.includes(c?.setting)) return [{ error: `Unknown setting ${c?.setting}.` }, null];
          const v = String(c.value ?? '');
          patch[c.setting] = KIND[c.setting] === 'toggle' ? /^(on|true|yes|1|show)$/i.test(v.trim()) : v;
        }
        if (!Object.keys(patch).length) return [{ error: 'No changes given.' }, null];
        const lines = previewSettings(patch);
        if (!lines.length) return [{ note: 'Those are already the values; nothing to change. Tell the owner.' }, null];
        return [{ shown: true, changes: lines.map(l => `${l.label}: ${JSON.stringify(l.from)} -> ${JSON.stringify(l.to)}`) },
          { type: 'settings', patch: Object.fromEntries(lines.map(l => [l.id, l.to])), lines }];
      }
      case 'propose_announcements': {
        const messages = (Array.isArray(args.messages) ? args.messages : []).map(m => ({ text: m?.text || '', linkText: m?.linkText || '', href: m?.href || (m?.linkText ? '/shop' : '') }));
        const lines = previewSettings({ announcements: messages });
        if (!lines.length) return [{ note: 'The announcement bar already says exactly that.' }, null];
        return [{ shown: true, messages: lines[0].to }, { type: 'settings', patch: { announcements: lines[0].to }, lines }];
      }
      case 'find_text': {
        const found = findText(args.text);
        return [{ places: found.places.map(p => ({ key: p.key, place: p.name, times: p.count, example: p.snippet })), spanishTranslations: found.spanish }, null];
      }
      case 'propose_text_change': {
        const find = String(args.find || '').trim();
        const replace = String(args.replace ?? '').trim();
        if (find.length < 2 || find === replace) return [{ error: 'Give the words to find (2 letters or more) and different new words.' }, null];
        const found = findText(find);
        const keys = Array.isArray(args.places) && args.places.length ? args.places.map(String) : null;
        const places = found.places.filter(p => !keys || keys.includes(p.key));
        if (!places.length && !found.spanish) return [{ error: `"${find}" is not on the website's pages. Check the exact words with find_text.` }, null];
        return [{ shown: true, places: places.map(p => p.name) },
          { type: 'replace', find, replace, keys, places: places.map(p => ({ key: p.key, name: p.name, count: p.count, snippet: p.snippet })), spanish: found.spanish }];
      }
      default:
        return [{ error: 'No such tool.' }, null];
    }
  } catch (err) {
    return [{ error: err.message }, null];
  }
}

/* --------------------------------------------------------------- links */

const ADMIN_LINKS = new Set(PAGES.map(p => p[0]));
const SHOP_LINKS = new Set(['/', '/shop', '/contact', '/faq', '/shipping-policy', '/returns-policy', '/about', '/shop?sale=1']);

/** keeps a link only when it goes to a real admin or shop page */
function tidy(text) {
  return text.replace(/\[([^\]\n]{1,120})\]\(\s*<?([^)\s>]{1,200})>?\s*\)/g, (all, label, href) => {
    const path = href.replace(/^https?:\/\/(?:www\.)?tecbro\.co/i, '') || '/';
    const base = path.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    if (ADMIN_LINKS.has(base) || (base.startsWith('/admin/content') && /^\/admin\/content(\?key=[\w.%-]+)?$/.test(path))) return `[${label}](${path})`;
    if (SHOP_LINKS.has(path) || SHOP_LINKS.has(base)) return `[${label}](${path})`;
    return label;
  }).trim();
}

/* ---------------------------------------------- without AI: the guides */

const STOP = new Set('a an the to my our i we how do does can is it in on of for and or me change want what where please kya kaise karna hai'.split(' '));
const tokens = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));

/** the guides that best match a question, best first */
export function matchGuides(question, n = 2) {
  const q = tokens(question);
  if (!q.length) return [];
  return HOWTOS.map(h => {
    const hay = new Set(tokens(`${h.title} ${h.words}`));
    const score = q.reduce((s, w) => s + (hay.has(w) ? 2 : [...hay].some(x => x.startsWith(w.slice(0, 4)) && w.length >= 4) ? 1 : 0), 0);
    return { h, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score)
    .filter((x, i, all) => i === 0 || x.score >= all[0].score * 0.75).slice(0, n).map(x => x.h);
}

function offline(question, why) {
  const found = matchGuides(question);
  const head = why === 'off'
    ? ''
    : 'The AI helper is resting for a moment, so here is the closest guide. ';
  if (!found.length) {
    return `${head}I could not find a guide for that. Try different words (for example "change phone number", "add a product", "discount code"), or open [Settings](/admin/settings) for the things that change most often.`;
  }
  return `${head}${found.map(h => `**${h.title}**\n${h.steps}`).join('\n\n')}`;
}

/* -------------------------------------------------------------- Gemini */

const ROUNDS = 4;
const BUDGET = 40000;

async function turn(model, system, contents, deadline) {
  const convo = [...contents];
  const cards = [];
  for (let round = 0; round < ROUNDS; round++) {
    const data = await generate(model, {
      systemInstruction: { parts: [{ text: system }] },
      contents: convo,
      tools: [{ functionDeclarations: TOOLS }],
      generationConfig: { maxOutputTokens: 2048 },
    }, deadline);
    const cand = data.candidates?.[0];
    const parts = cand?.content?.parts || [];
    if (!cand) return { text: '', cards };
    const calls = parts.filter(p => p.functionCall);
    if (!calls.length) {
      return { text: parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim(), cards };
    }
    convo.push(cand.content);
    convo.push({
      role: 'user',
      parts: calls.map(({ functionCall: fc }) => {
        const [result, card] = runTool(fc.name, fc.args || {});
        if (card) cards.push(card);
        return { functionResponse: { ...(fc.id ? { id: fc.id } : {}), name: fc.name, response: { result } } };
      }),
    });
  }
  return { text: '', cards };
}

export function helperStatus() {
  return {
    ai: !!assistantKey(),
    suggestions: ['Change my phone number', 'Change the announcement bar', 'Add a new product', 'Start or end a sale', 'Make a discount code', 'Change my admin password'],
  };
}

/**
 * Answers the owner. `messages` is [{ role: 'user' | 'model', text }],
 * newest last. Resolves to { text, cards, ai } -- ai false when the answer
 * came from the guides alone.
 */
export async function helperAnswer(messages, { ai = true } = {}) {
  const question = messages[messages.length - 1].text;
  if (!ai || !assistantKey()) return { text: tidy(offline(question, assistantKey() ? 'busy' : 'off')), cards: [], ai: false };
  const contents = messages.map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  const system = instructions();
  const deadline = Date.now() + BUDGET;
  for (const model of MODELS()) {
    if ((resting.get(model) || 0) > Date.now()) continue;
    try {
      const out = await turn(model, system, contents, deadline);
      const text = out.text || (out.cards.length ? 'Here is the change. Check it, then click **Apply**.' : '');
      if (!text) throw new ModelError('empty reply', { retryable: true });
      /* the setting changes in one card (a later value for the same setting wins); the last text change */
      const cards = [];
      const sets = out.cards.filter(c => c.type === 'settings');
      if (sets.length) {
        const byId = new Map(sets.flatMap(c => c.lines).map(l => [l.id, l]));
        const lines = [...byId.values()];
        cards.push({ type: 'settings', patch: Object.fromEntries(lines.map(l => [l.id, l.to])), lines });
      }
      const replace = out.cards.filter(c => c.type === 'replace').pop();
      if (replace) cards.push(replace);
      return { text: tidy(text), cards, ai: true, model };
    } catch (err) {
      if (!(err instanceof ModelError)) throw err;
      console.warn(`helper: ${model} failed (${err.status || '-'}): ${err.message.slice(0, 200)}`);
      if (!err.retryable) break;
      if (err.rest) resting.set(model, Date.now() + err.rest);
    }
  }
  return { text: tidy(offline(question, 'busy')), cards: [], ai: false };
}
