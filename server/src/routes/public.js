/** Read-only endpoints the storefront uses. */
import { Router } from 'express';
import {
  db, getProducts, getProduct, getCategories,
  getAllContent, getContent, getArticles, getArticle,
} from '../db.js';

export const publicRouter = Router();

publicRouter.get('/content', (req, res) => {
  res.json(getAllContent());
});

publicRouter.get('/content/:key', (req, res) => {
  const value = getContent(req.params.key);
  if (value === null) return res.status(404).json({ error: 'No such content block' });
  res.json(value);
});

publicRouter.get('/categories', (req, res) => {
  res.json(getCategories());
});

publicRouter.get('/products', (req, res) => {
  const { category, featured, search, job, size, sort, limit, ids } = req.query;
  let items = getProducts({
    category: category || undefined,
    featured: featured === '1' || featured === 'true',
    search: search || undefined,
  });

  // The wishlist and compare tray live in the visitor's browser as bare ids, so
  // they ask for exactly those products rather than pulling the whole catalogue
  // and filtering in the page. Order follows the ids as given, which is the
  // order the visitor added them in.
  if (ids !== undefined) {
    const wanted = String(ids).split(',').map(Number).filter(Number.isFinite).slice(0, 50);
    const byId = new Map(items.map(p => [p.id, p]));
    items = wanted.map(id => byId.get(id)).filter(Boolean);
  }

  if (job) items = items.filter(p => p.jobs.includes(job));
  if (size) items = items.filter(p => p.sizes.includes(size));

  switch (sort) {
    case 'price-asc': items.sort((a, b) => a.minPrice - b.minPrice); break;
    case 'price-desc': items.sort((a, b) => b.maxPrice - a.maxPrice); break;
    case 'name': items.sort((a, b) => a.title.localeCompare(b.title)); break;
    case 'warmth': items.sort((a, b) => b.warmth - a.warmth); break;
    default: break;                                    // catalogue order
  }

  const total = items.length;
  if (limit) items = items.slice(0, Number(limit));
  res.json({ total, items });
});

publicRouter.get('/products/:slug', (req, res) => {
  const product = getProduct(req.params.slug);
  if (!product) return res.status(404).json({ error: 'No such product' });

  const related = getProducts({ category: product.category })
    .filter(p => p.id !== product.id)
    .slice(0, 4);
  res.json({ ...product, related });
});

publicRouter.get('/journal', (req, res) => {
  res.json(getArticles({ limit: req.query.limit }));
});

publicRouter.get('/journal/:slug', (req, res) => {
  const article = getArticle(req.params.slug);
  if (!article) return res.status(404).json({ error: 'No such article' });
  const more = getArticles().filter(a => a.slug !== article.slug).slice(0, 3);
  res.json({ ...article, more });
});

/* contact form and newsletter both land in the admin panel */
publicRouter.post('/messages', (req, res) => {
  const { name, email, subject, body } = req.body || {};
  if (!name || !email || !body) {
    return res.status(400).json({ error: 'Name, email and message are all required.' });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: 'That email address does not look right.' });
  }
  db.prepare('INSERT INTO messages (name, email, subject, body) VALUES (?, ?, ?, ?)')
    .run(String(name).slice(0, 120), String(email).slice(0, 160),
         String(subject || '').slice(0, 200), String(body).slice(0, 5000));
  res.status(201).json({ ok: true });
});

publicRouter.post('/subscribe', (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  db.prepare('INSERT INTO subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING').run(email);
  res.status(201).json({ ok: true });
});
