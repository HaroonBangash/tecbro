/** Tecbro API. Express + SQLite, serving the Next.js storefront and the admin panel. */
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { resolve } from 'node:path';
import { DATA_DIR, UPLOAD_DIR, getProducts } from './db.js';
import { warmPhotoFits } from './photo-fit.js';
import { pruneSessions } from './auth.js';
import { publicRouter } from './routes/public.js';
import { orderRouter } from './routes/orders.js';
import { accountRouter } from './routes/account.js';
import { profileRouter } from './routes/profile.js';
import { adminRouter } from './routes/admin.js';
import { analyticsPublicRouter, analyticsAdminRouter } from './routes/analytics.js';
import { clickPublicRouter } from './clickmap.js';
import { seoPublicRouter, seoAdminRouter } from './seo.js';
import { railPublicRouter, railAdminRouter } from './routes/rail.js';
import { bannersAdminRouter } from './routes/banners.js';
import { homeReviewsAdminRouter } from './routes/home-reviews.js';
import { chatRouter } from './routes/chat.js';
import { reviewsPublicRouter, reviewsAdminRouter } from './routes/reviews.js';
import { customSizeRouter, consentAdminRouter } from './routes/custom-size.js';
import { provider } from './payments/provider.js';
import { stripeWebhookRouter, paymentsAdminRouter } from './payments/stripe.js';
import { signinAdminRouter } from './signin.js';
import { localize, translationsAdminRouter } from './i18n.js';
import { couponsAdminRouter } from './coupons.js';
import { welcomeRouter } from './welcome.js';
import { returnsRouter, returnsAdminRouter } from './returns.js';
import { outreachAdminRouter, outreachPublicRouter } from './routes/outreach.js';
import { startOutreach } from './outreach/mail.js';
import { startCampaigns } from './campaigns.js';
import { campaignsAdminRouter, campaignsPublicRouter } from './routes/campaigns.js';
import { settingsAdminRouter, helperAdminRouter } from './routes/settings.js';
import { startAi as startOutreachAi } from './outreach/ai.js';

/* Keys that belong neither in git nor in the process list: the Gemini key
   for the shop assistant (GEMINI_API_KEY). One NAME=value a line, in
   server/data/secrets.env, readable by the site's user only. Optional. */
try { process.loadEnvFile(resolve(DATA_DIR, 'secrets.env')); } catch { /* none */ }

const PORT = Number(process.env.PORT) || 4000;
const WEB_ORIGIN = process.env.WEB_ORIGIN || 'http://127.0.0.1:3000';

const app = express();
app.disable('x-powered-by');

// the browser only talks to this API from the storefront, and it must send the
// admin session cookie, so the origin is pinned rather than wide open
app.use(cors({
  origin: [WEB_ORIGIN, WEB_ORIGIN.replace('127.0.0.1', 'localhost')],
  credentials: true,
}));
/* Stripe's notices first: their signature is over the raw body, which
   express.json would consume (payments/stripe.js) */
app.use(stripeWebhookRouter);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

/* a year: an upload never changes under its name (each one is saved under a
   new time-stamped name), and the speed audits flag anything shorter */
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '365d', immutable: true, index: false }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, payments: provider.name, uptime: Math.round(process.uptime()) });
});

/* a Spanish page's data in Spanish (?lang=es; i18n.js) */
app.use('/api', localize);
app.use('/api', publicRouter);
app.use('/api', railPublicRouter);
app.use('/api', chatRouter);         // the shop assistant (assistant.js)
app.use('/api/admin/rail', railAdminRouter);   // before the admin router, which answers everything under /api/admin
app.use('/api/admin/banners', bannersAdminRouter);   // likewise: homepage banner photos
app.use('/api/admin/home-reviews', homeReviewsAdminRouter);   // likewise: homepage review pictures
app.use('/api/admin/analytics', analyticsAdminRouter);   // likewise
app.use('/api/admin/reviews', reviewsAdminRouter);       // likewise
app.use('/api/admin/translations', translationsAdminRouter);   // likewise
app.use('/api/admin/consents', consentAdminRouter);            // likewise: custom-size consent forms
app.use('/api/admin/coupons', couponsAdminRouter);
app.use('/api/admin/returns', returnsAdminRouter);             // likewise: return requests (returns.js)
app.use('/api/admin/outreach', outreachAdminRouter);           // likewise: business outreach (outreach/)
app.use('/api/admin/payments', paymentsAdminRouter);           // likewise: Stripe (payments/stripe.js)
app.use('/api/admin/seo', seoAdminRouter);                     // likewise: search engines (seo.js)
app.use('/api/admin/signin', signinAdminRouter);               // likewise: the Google / Facebook / Apple keys (signin.js)
app.use('/api/admin/campaigns', campaignsAdminRouter);
app.use('/api/admin/settings', settingsAdminRouter);         // likewise: admin › Settings (settings.js)
app.use('/api/admin/helper', helperAdminRouter);             // likewise: the admin's Need help? chat (admin-helper.js)         // likewise: designed emails to customers (campaigns.js)
app.use('/api', campaignsPublicRouter);  // an email's pictures as JPEG, and its unsubscribe link
app.use('/api', outreachPublicRouter);   // the unsubscribe link in outreach emails
app.use('/api', reviewsPublicRouter);   // customer reviews: approved ones, writing one, "Helpful"
app.use('/api', analyticsPublicRouter);
app.use('/api', clickPublicRouter);   // clicks for the admin's heatmap (clickmap.js)
app.use('/api', seoPublicRouter);     // site-ownership codes and the IndexNow key (seo.js)
app.use('/api', customSizeRouter);   // a custom size's signature and photo
app.use('/api', welcomeRouter);   // the sign-up offer the gift button shows (welcome.js)
app.use('/api', returnsRouter);   // a shopper's return requests (returns.js)
app.use('/api', orderRouter);
app.use('/api', accountRouter);   // shoppers' accounts and Google / Facebook / Apple sign-in
app.use('/api', profileRouter);   // their addresses, sizes, saved wishlist and basket, cards, details
app.use('/api/admin', adminRouter);

app.use((req, res) => res.status(404).json({ error: 'Unknown endpoint' }));

// multer and JSON parse failures arrive here; anything else is a real bug
app.use((err, req, res, next) => {
  const known = /Only jpg|File too large|Unexpected field|Attach a PDF|Too many files|Rail photos must/.test(err.message || '');
  if (!known) console.error(err);
  res.status(known || err.type === 'entity.parse.failed' ? 400 : 500)
    .json({ error: known || err.type === 'entity.parse.failed' ? err.message : 'Something went wrong.' });
});

pruneSessions();
startOutreach();       // sends the approved outreach emails and reads the replies
startCampaigns();      // sends the email campaigns the owner started, a few at a time
startOutreachAi();     // first emails the AI had not finished before a restart
// look at every product photo now, so the first visitors' cards and galleries fit them (photo-fit.js)
warmPhotoFits(getProducts({ includeUnpublished: true }).flatMap(p => p.images));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Tecbro API   http://127.0.0.1:${PORT}`);
  console.log(`payments     ${provider.name}`);
  console.log(`web origin   ${WEB_ORIGIN}`);
  console.log(`assistant    ${process.env.GEMINI_API_KEY ? 'on' : 'off (no GEMINI_API_KEY)'}`);
});
