/**
 * Writes styles/dark-auto.css: the dark theme's half of every fixed colour in
 * styles/globals.css and styles/components.css (Nov 2026).
 *
 *   node scripts/build-dark-css.mjs        (also run before every build)
 *
 * The site's colours are mostly tokens (--bg, --accent, --text...), which
 * styles/dark.css simply redefines. But components.css also names ~600 colours
 * outright -- white panels, grey tints, black text, light borders. Rather than
 * re-type a dark twin for each by hand (and miss some), this reads the
 * stylesheet and, for every rule with such a colour, writes the same rule
 * under html[data-theme="dark"] with the colour mapped by its role:
 *
 *   backgrounds  white / light grey      -> the dark surfaces
 *   text         black / dark grey        -> light ink, light grey
 *                saturated dark (red...)  -> the same hue, lightened
 *   borders      light grey               -> the dark hairline
 *   fills        the ink colour (--accent, --brand-black: black in the
 *                light theme -- always something selected, active or
 *                pressed)                 -> the orange (--dk-fill), its
 *                white words dark; white words on the orange or green
 *                fills dark too
 *
 * Product-photo frames are left alone (their photos have white backgrounds,
 * so they stay light tiles). Anything this gets wrong is corrected by hand in
 * styles/dark.css, which loads after it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const SRC = ['../styles/globals.css', '../styles/components.css'].map(f => new URL(f, import.meta.url));
const OUT = new URL('../styles/dark-auto.css', import.meta.url);
const SCOPE = 'html[data-theme="dark"]';

/* frames that hold a product photo (white backgrounds): keep them light */
const PHOTO = /pcard__media|pcard__img|gallery__(main|swipe|thumbs)|kit__thumb|cart-line__media|cdraw__media|search__thumb|qv__media|qv__stage|xp-cat__img|sg-product__img|sg-custom__img|lcard__media|cmp[a-z_-]*img|compare[a-z_-]*img|wish[a-z_-]*img|bcard__img|bb[a-z_-]*img|pdp__thumbs?\b|zoom|lightbox|hrail__img|acct[a-z_-]*img|ord[a-z_-]*img/;

const NAMED = { white: '#ffffff', black: '#000000' };
const rgbOf = hex => {
  let h = hex.slice(1);
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map(c => c + c).join('');
  h = h.slice(0, 6);
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const hexOf = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const light = rgb => (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114);
const spread = rgb => Math.max(...rgb) - Math.min(...rgb);

function mapBackground(rgb) {
  const L = light(rgb);
  if (L >= 238) return 'var(--dk-surface)';
  if (L >= 196) return spread(rgb) > 30 ? 'var(--dk-tint)' : 'var(--dk-raised)';
  return null;   // dark or coloured: as it is
}
function mapText(rgb) {
  const L = light(rgb), s = spread(rgb);
  if (s >= 60) return L < 140 ? hexOf(rgb.map(c => c + (255 - c) * 0.55)) : null;   // a colour: lighter, same hue
  if (L < 70) return 'var(--dk-ink)';
  if (L < 140) return 'var(--dk-text)';
  if (L < 196) return 'var(--dk-muted)';
  return null;   // white text: on something dark or coloured already
}
function mapBorder(rgb) {
  return light(rgb) >= 170 && spread(rgb) < 40 ? 'var(--dk-border)' : null;
}

const KIND = prop => {
  if (/^(background|background-color|--btn-bg)$/.test(prop)) return 'bg';
  if (/^(color|fill|stroke|caret-color|--btn-fg|-webkit-text-fill-color)$/.test(prop)) return 'text';
  if (/^(border|border-(top|right|bottom|left|block|inline)(-(start|end))?(-color)?|border-color|outline|outline-color|--btn-bd|column-rule|text-decoration-color)$/.test(prop)) return 'border';
  return null;
};

function mapValue(prop, value, sel) {
  const kind = KIND(prop);
  if (!kind) return null;
  if (kind === 'bg' && PHOTO.test(sel)) return null;
  let changed = false;
  /* the ink as a fill (selected, active, pressed): the orange */
  if (kind === 'bg' && /var\(--(accent|brand-black)\)/.test(value)) {
    value = value.replace(/var\(--(accent|brand-black)\)/g, 'var(--dk-fill)');
    changed = true;
  }
  let out = value.replace(/#[0-9a-fA-F]{3,8}\b|\b(white|black)\b/g, m => {
    const hex = NAMED[m] || m;
    const rgb = rgbOf(hex);
    const to = kind === 'bg' ? mapBackground(rgb) : kind === 'text' ? mapText(rgb) : mapBorder(rgb);
    if (to) { changed = true; return to; }
    return m;
  });
  /* white washes in gradients and tints (rgb(255 255 255 / .8)) become dark ones */
  if (kind === 'bg') {
    out = out.replace(/rgba?\(\s*255[ ,]+255[ ,]+255\s*([/,]\s*[\d.]+%?\s*)?\)/g, (m, a) => {
      changed = true;
      return a ? `rgb(12 12 14 ${a.trim().startsWith('/') ? a.trim() : '/ ' + a.replace(',', '').trim()})` : 'var(--dk-surface)';
    });
  }
  return changed ? out : null;
}

const scoped = sel => sel.split(',').map(s => {
  s = s.trim();
  if (/^:root\b/.test(s)) return s.replace(/^:root/, SCOPE);
  if (/^html\b/.test(s)) return s.replace(/^html/, SCOPE);
  return `${SCOPE} ${s}`;
}).join(',\n');

const root = postcss.parse(SRC.map(f => readFileSync(f, 'utf8')).join('\n'));
const out = postcss.root();
let rules = 0, decls = 0;

/* the at-rules a rule sits inside (@media, @supports), rebuilt round its twin */
function wrap(node, rule) {
  let inner = rule;
  for (let p = node.parent; p && p.type !== 'root'; p = p.parent) {
    if (p.type !== 'atrule' || !/^(media|supports|container|layer)$/.test(p.name)) return null;
    const at = postcss.atRule({ name: p.name, params: p.params });
    at.append(inner);
    inner = at;
  }
  return inner;
}

/* a rule that sets its own coloured fill (the orange, the green, a red
   badge...) keeps its words as they are: dark words there are meant to be dark */
const COLOURED = /var\(--(primary|secondary|ck-accent)\)/;
function keepsColouredFill(rule) {
  return rule.nodes?.some(d => d.type === 'decl' && KIND(d.prop) === 'bg' && (
    COLOURED.test(d.value)
    || (d.value.match(/#[0-9a-fA-F]{3,8}\b/g) || []).some(h => { const c = rgbOf(h); return spread(c) >= 60 && light(c) < 235; })));
}

root.walkRules(rule => {
  if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
  const twin = postcss.rule({ selector: scoped(rule.selector) });
  const coloured = keepsColouredFill(rule);
  rule.walkDecls(d => {
    if (coloured && KIND(d.prop) === 'text') return;
    const v = mapValue(d.prop, d.value, rule.selector);
    if (v) { twin.append(postcss.decl({ prop: d.prop, value: v, important: d.important })); decls++; }
  });
  /* a fill in the ink colour with white words on it: dark words now */
  /* white words on a fill that is orange in the dark theme (the ink, the
     primary, the secondary): dark words */
  const onOrange = rule.nodes?.some(d => d.type === 'decl' && KIND(d.prop) === 'bg'
    && /var\(--(accent|brand-black|primary|secondary)\)/.test(d.value));
  if (onOrange) {
    rule.walkDecls(d => {
      if (/^(color|--btn-fg|fill)$/.test(d.prop) && /^(#fff(fff)?|white)$/i.test(d.value.trim())) {
        twin.append(postcss.decl({ prop: d.prop, value: 'var(--dk-on-orange)', important: d.important })); decls++;
      }
    });
  }
  if (!twin.nodes.length) return;
  const placed = wrap(rule, twin);
  if (placed) { out.append(placed); rules++; }
});

const head = `/* GENERATED by scripts/build-dark-css.mjs from globals.css + components.css -- do not edit;
   corrections go in dark.css. ${rules} rules, ${decls} colours. */\n`;
writeFileSync(OUT, head + out.toString() + '\n');
console.log(`dark-auto.css: ${rules} rules, ${decls} colours`);
