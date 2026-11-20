'use client';

/** Thin wrapper over the admin API. Cookies ride along automatically. */
async function request(path, { method = 'GET', body, raw } = {}) {
  const res = await fetch(`/api/admin${path}`, {
    method,
    credentials: 'include',
    ...(raw
      ? { body: raw }
      : body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
  });

  let data = null;
  try { data = await res.json(); } catch { /* 204, or a non-JSON error page */ }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.fields = data?.errors;
    throw err;
  }
  return data;
}

export const api = {
  me: () => request('/me'),
  login: (email, password) => request('/login', { method: 'POST', body: { email, password } }),
  logout: () => request('/logout', { method: 'POST' }),
  changePassword: (current, next) => request('/password', { method: 'POST', body: { current, next } }),

  summary: () => request('/summary'),

  analytics: (from, to) => request(`/analytics?from=${from}&to=${to}`),
  analyticsLive: () => request('/analytics/live'),
  analyticsSettings: () => request('/analytics/settings'),
  saveAnalyticsSettings: body => request('/analytics/settings', { method: 'PUT', body }),
  clarity: refresh => request(`/analytics/clarity${refresh ? '?refresh=1' : ''}`),
  saveClaritySettings: body => request('/analytics/clarity/settings', { method: 'PUT', body }),

  products: search => request(`/products${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  product: id => request(`/products/${id}`),
  createProduct: body => request('/products', { method: 'POST', body }),
  saveProduct: (id, body) => request(`/products/${id}`, { method: 'PUT', body }),
  deleteProduct: id => request(`/products/${id}`, { method: 'DELETE' }),

  categories: () => request('/categories'),
  saveCategory: (slug, body) => request(`/categories/${slug}`, { method: 'PUT', body }),

  content: () => request('/content'),
  saveContent: (key, value) => request(`/content/${encodeURIComponent(key)}`, { method: 'PUT', body: { value } }),

  journal: () => request('/journal'),
  article: slug => request(`/journal/${slug}`),
  createArticle: body => request('/journal', { method: 'POST', body }),
  saveArticle: (slug, body) => request(`/journal/${slug}`, { method: 'PUT', body }),
  deleteArticle: slug => request(`/journal/${slug}`, { method: 'DELETE' }),

  orders: () => request('/orders'),

  payments: () => request('/payments'),
  savePayments: body => request('/payments', { method: 'PUT', body }),
  disconnectPayments: () => request('/payments', { method: 'DELETE' }),

  coupons: () => request('/coupons'),
  createCoupon: body => request('/coupons', { method: 'POST', body }),
  saveCoupon: (id, body) => request(`/coupons/${id}`, { method: 'PUT', body }),
  deleteCoupon: id => request(`/coupons/${id}`, { method: 'DELETE' }),
  couponOrders: id => request(`/coupons/${id}/orders`),
  setOrderStatus: (reference, status) => request(`/orders/${reference}`, { method: 'PUT', body: { status } }),

  messages: () => request('/messages'),
  setMessageHandled: (id, handled) => request(`/messages/${id}`, { method: 'PUT', body: { handled } }),
  subscribers: () => request('/subscribers'),

  reviews: status => request('/reviews' + (status ? '?status=' + status : '')),
  setReviewStatus: (id, status) => request('/reviews/' + id, { method: 'PUT', body: { status } }),
  deleteReview: id => request('/reviews/' + id, { method: 'DELETE' }),

  /* the shop's words in Spanish (server/src/i18n.js) */
  translations: (lang = 'es') => request('/translations?lang=' + lang),
  saveTranslation: (source, target, lang = 'es') => request('/translations', { method: 'PUT', body: { lang, source, target } }),

  rail: () => request('/rail'),
  saveRailSettings: body => request('/rail/settings', { method: 'PUT', body }),
  addRailItem: (front, side, fields = {}) => {
    const form = new FormData();
    form.append('front', front);
    form.append('side', side);
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null && v !== '') form.append(k, v);
    return request('/rail/items', { method: 'POST', raw: form });
  },
  saveRailItem: (id, body) => request(`/rail/items/${id}`, { method: 'PUT', body }),
  replaceRailPhoto: (id, which, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`/rail/items/${id}/photo/${which}`, { method: 'POST', raw: form });
  },
  reorderRail: ids => request('/rail/order', { method: 'PUT', body: { ids } }),
  deleteRailItem: id => request(`/rail/items/${id}`, { method: 'DELETE' }),

  upload: files => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return request('/uploads', { method: 'POST', raw: form });
  },
};
