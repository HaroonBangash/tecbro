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
  clickPages: (from, to) => request(`/analytics/clicks/pages?from=${from}&to=${to}`),
  clicks: (path, device, from, to) => request(`/analytics/clicks?path=${encodeURIComponent(path)}&device=${device}&from=${from}&to=${to}`),
  clarity: refresh => request(`/analytics/clarity${refresh ? '?refresh=1' : ''}`),
  saveClaritySettings: body => request('/analytics/clarity/settings', { method: 'PUT', body }),

  products: search => request(`/products${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  product: id => request(`/products/${id}`),
  createProduct: body => request('/products', { method: 'POST', body }),
  saveProduct: (id, body) => request(`/products/${id}`, { method: 'PUT', body }),
  deleteProduct: id => request(`/products/${id}`, { method: 'DELETE' }),

  categories: () => request('/categories'),
  saveCategory: (slug, body) => request(`/categories/${slug}`, { method: 'PUT', body }),

  /* admin › Settings and the Need help? chat (server/src/settings.js, admin-helper.js) */
  settings: () => request('/settings'),
  saveSettings: patch => request('/settings', { method: 'PUT', body: { patch } }),
  findText: q => request(`/settings/find?q=${encodeURIComponent(q)}`),
  replaceText: (find, replace, keys) => request('/settings/replace', { method: 'POST', body: { find, replace, keys } }),
  helperStatus: () => request('/helper'),
  askHelper: messages => request('/helper', { method: 'POST', body: { messages } }),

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

  seo: () => request('/seo'),
  saveSeo: body => request('/seo', { method: 'PUT', body }),
  seoIndexNow: () => request('/seo/indexnow', { method: 'POST' }),
  signin: () => request('/signin'),
  saveSignin: (p, body) => request(`/signin/${p}`, { method: 'PUT', body }),
  forgetSignin: p => request(`/signin/${p}`, { method: 'DELETE' }),

  coupons: () => request('/coupons'),
  createCoupon: body => request('/coupons', { method: 'POST', body }),
  saveCoupon: (id, body) => request(`/coupons/${id}`, { method: 'PUT', body }),
  deleteCoupon: id => request(`/coupons/${id}`, { method: 'DELETE' }),
  couponOrders: id => request(`/coupons/${id}/orders`),
  returns: () => request('/returns'),
  saveReturn: (id, body) => request(`/returns/${id}`, { method: 'PUT', body }),
  setOrderStatus: (reference, status) => request(`/orders/${reference}`, { method: 'PUT', body: { status } }),
  sendOrderEmail: (reference, kind) => request(`/orders/${reference}/email`, { method: 'POST', body: { kind } }),
  saveShipment: (reference, body) => request(`/orders/${reference}/shipment`, { method: 'PUT', body }),

  messages: () => request('/messages'),
  setMessageHandled: (id, handled) => request(`/messages/${id}`, { method: 'PUT', body: { handled } }),
  subscribers: () => request('/subscribers'),

  reviews: status => request('/reviews' + (status ? '?status=' + status : '')),
  setReviewStatus: (id, status) => request('/reviews/' + id, { method: 'PUT', body: { status } }),
  deleteReview: id => request('/reviews/' + id, { method: 'DELETE' }),
  removeReviewPhoto: (id, name) => request(`/reviews/${id}/photos/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  /* who is emailed about new orders and reviews (server/src/alerts.js) */
  alerts: () => request('/alerts'),
  saveAlerts: body => request('/alerts', { method: 'PUT', body }),
  testAlert: () => request('/alerts/test', { method: 'POST' }),
  badges: () => request('/badges'),

  /* Veeqo, where the shipping labels are bought (server/src/veeqo.js) */
  veeqo: () => request('/veeqo'),
  saveVeeqo: body => request('/veeqo', { method: 'PUT', body }),
  disconnectVeeqo: () => request('/veeqo', { method: 'DELETE' }),

  /* care-label QR codes (server/src/care-qr.js): the link a product's code opens */
  careQrLink: slug => request(`/care-qr/${encodeURIComponent(slug)}?format=link`),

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

  /* Email campaigns: designed emails to customers and subscribers (server/src/campaigns.js) */
  campaigns: {
    list: () => request('/campaigns'),
    create: template => request('/campaigns', { method: 'POST', body: { template } }),
    get: id => request(`/campaigns/${id}`),
    save: (id, body) => request(`/campaigns/${id}`, { method: 'PUT', body }),
    remove: id => request(`/campaigns/${id}`, { method: 'DELETE' }),
    copy: id => request(`/campaigns/${id}/copy`, { method: 'POST' }),
    preview: (campaign, base) => request('/campaigns/preview', { method: 'POST', body: { campaign, base } }),
    audience: audience => request('/campaigns/audience', { method: 'POST', body: { audience } }),
    test: (id, to) => request(`/campaigns/${id}/test`, { method: 'POST', body: { to } }),
    send: id => request(`/campaigns/${id}/send`, { method: 'POST' }),
    pause: id => request(`/campaigns/${id}/pause`, { method: 'POST' }),
    resume: id => request(`/campaigns/${id}/resume`, { method: 'POST' }),
  },

  /* Outreach: businesses, the sales kit and the emails (server/src/outreach) */
  outreach: {
    overview: () => request('/outreach/overview'),
    leads: q => request('/outreach/leads?' + new URLSearchParams(q || {})),
    leadIds: q => request('/outreach/leads/ids?' + new URLSearchParams(q || {})),
    lead: id => request(`/outreach/leads/${id}`),
    createLead: body => request('/outreach/leads', { method: 'POST', body }),
    saveLead: (id, body) => request(`/outreach/leads/${id}`, { method: 'PUT', body }),
    deleteLead: id => request(`/outreach/leads/${id}`, { method: 'DELETE' }),
    importLeads: body => request('/outreach/leads/import', { method: 'POST', body }),
    bulk: (ids, action, value) => request('/outreach/leads/bulk', { method: 'POST', body: { ids, action, value } }),
    note: (id, text) => request(`/outreach/leads/${id}/note`, { method: 'POST', body: { text } }),
    call: (id, body) => request(`/outreach/leads/${id}/call`, { method: 'POST', body }),
    email: (id, subject, body, design = 'plain') => request(`/outreach/leads/${id}/email`, { method: 'POST', body: { subject, body, design } }),
    previewFor: (id, b) => request(`/outreach/leads/${id}/preview`, { method: 'POST', body: b }),
    writeFor: id => request(`/outreach/leads/${id}/write`, { method: 'POST', body: {} }),
    emails: q => request('/outreach/emails?' + new URLSearchParams(q || {})),
    saveEmail: (id, body) => request(`/outreach/emails/${id}`, { method: 'PUT', body }),
    approve: body => request('/outreach/emails/approve', { method: 'POST', body }),
    redraft: id => request(`/outreach/emails/${id}/redraft`, { method: 'POST' }),
    template: id => request(`/outreach/emails/${id}/template`, { method: 'POST' }),
    cancelEmail: id => request(`/outreach/emails/${id}/cancel`, { method: 'POST' }),
    cancelAll: status => request('/outreach/emails/cancel-all', { method: 'POST', body: { status } }),
    retry: id => request(`/outreach/emails/${id}/retry`, { method: 'POST' }),
    kit: () => request('/outreach/kit'),
    saveKit: kit => request('/outreach/kit', { method: 'PUT', body: { kit } }),
    resetKit: () => request('/outreach/kit/reset', { method: 'POST' }),
    preview: body => request('/outreach/preview', { method: 'POST', body }),
    library: () => request('/outreach/library'),
    settings: () => request('/outreach/settings'),
    saveSettings: body => request('/outreach/settings', { method: 'PUT', body }),
    testEmail: (from, to) => request('/outreach/settings/test', { method: 'POST', body: { from, to } }),
    connectMailbox: (address, pass, outreach) => request('/outreach/mailboxes', { method: 'POST', body: { address, pass, outreach } }),
    updateMailbox: (address, body) => request(`/outreach/mailboxes/${encodeURIComponent(address)}`, { method: 'PUT', body }),
    checkInbox: () => request('/outreach/settings/inbox', { method: 'POST' }),
    compose: id => request(`/outreach/leads/${id}/compose`),
    inbox: q => request('/outreach/inbox?' + new URLSearchParams(q || {})),
    inboxUnread: () => request('/outreach/inbox/unread'),
    message: q => request('/outreach/inbox/message?' + new URLSearchParams(q || {})),
    markUnread: body => request('/outreach/inbox/unread', { method: 'POST', body }),
    reply: body => request('/outreach/inbox/reply', { method: 'POST', body }),
    mailBoxes: () => request('/outreach/mail/boxes'),
    sendMail: body => request('/outreach/mail/send', { method: 'POST', body }),
  },

  upload: files => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return request('/uploads', { method: 'POST', raw: form });
  },
};
