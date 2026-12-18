/**
 * The Spanish for the storefront's own words -- buttons, labels, messages --
 * keyed by the English as it is written in the components. The shop's content
 * (products, pages, the homepage's words) is translated on the server instead
 * (server/src/i18n.js), where the admin can edit it.
 *
 * Split by area so each file stays readable; a phrase may appear in more than
 * one, the same Spanish either way.
 */
import common from './es/common';
import layout from './es/layout';
import home from './es/home';
import shop from './es/shop';
import product from './es/product';
import cart from './es/cart';
import account from './es/account';
import pages from './es/pages';
import chat from './es/chat';
import server from './es/server';
import seo from './es/seo';
import care from './es/care';

const es = { ...common, ...layout, ...home, ...shop, ...product, ...cart, ...account, ...pages, ...chat, ...server, ...seo, ...care };

export const DICTS = { en: {}, es };
export const dictFor = lang => DICTS[lang] || {};
