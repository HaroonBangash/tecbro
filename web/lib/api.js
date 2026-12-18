/**
 * Server-side data access. Every page is a server component, so these run on
 * the Node side and the browser never sees the API origin.
 */
import { getLang } from './i18n/server';

const API = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

/* In the page's language: a Spanish page asks for ?lang=es and gets the
   shop's words translated (server/src/i18n.js), anything untranslated in
   English. English asks for nothing extra, so its answers are as they were. */
async function get(path, { revalidate = 30, fallback = null } = {}) {
  try {
    const lang = await getLang();
    const url = `${API}/api${path}${lang === 'en' ? '' : `${path.includes('?') ? '&' : '?'}lang=${lang}`}`;
    const res = await fetch(url, { next: { revalidate } });
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    // the API being down should degrade the page, not crash the render
    return fallback;
  }
}

export const getContent      = () => get('/content', { fallback: {} });
/* free delivery from, as the page says it ($50): admin › Settings › Delivery prices, so the pages' own descriptions follow it */
export const freeFrom = content => {
  const n = Number(content?.shipping?.freeThreshold);
  const v = Number.isFinite(n) && n > 0 ? n : 50;
  return `$${v % 1 ? v.toFixed(2) : v}`;
};
export const getCategories   = () => get('/categories', { fallback: [] });
export const getArticles     = limit => get(`/journal${limit ? `?limit=${limit}` : ''}`, { fallback: [] });
export const getArticle      = slug => get(`/journal/${encodeURIComponent(slug)}`, { fallback: null });
export const getProduct      = slug => get(`/products/${encodeURIComponent(slug)}`, { fallback: null });
/* approved reviews only: the stars Google may show (lib/seo.js) */
export const getProductReviews = slug => get(`/products/${encodeURIComponent(slug)}/reviews`, { revalidate: 300, fallback: { count: 0, average: 0, items: [] } });
export const getRail         = () => get('/rail', { fallback: { show: false, items: [] } });
/* the shop assistant: on only while the server has a Gemini key and the chat block is on */
export const getChatStatus   = () => get('/chat/status', { fallback: { enabled: false } });
/* Google Analytics and Microsoft Clarity: each tag goes on the storefront only while its ID is set in the admin */
/* Google Search Console / Bing ownership codes for <head> (server/src/seo.js) */
export const getSeoVerification = () => get('/seo/verification', { revalidate: 60, fallback: {} });
export const getAnalyticsTag = () => get('/analytics/tag', { fallback: { measurementId: null, clarityId: null } });
/* which of Google / Facebook / Apple sign-in have their keys (admin, Customer sign-in): only those buttons show */
export const getSignInProviders = () => get('/auth/providers', { revalidate: 15, fallback: {} });

export function getProducts(params = {}) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
  ).toString();
  return get(`/products${q ? `?${q}` : ''}`, { fallback: { total: 0, items: [] } });
}

/** Picks a content block, falling back to an empty object so pages never crash. */
export const block = (content, key) => (content && content[key]) || {};
