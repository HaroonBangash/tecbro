import Link from '../../lib/i18n/Link';
import Reveal from '../Reveal';
import ProductCard from '../ProductCard';
import { imageUrl } from '../../lib/format';
import {
  ASPECTS_DESKTOP, ASPECTS_PHONE, ASPECTS_SPLIT, colour, pick, spot, isLight,
} from '../../lib/homeLayout';

/**
 * A homepage section the shop added itself (admin › Homepage layout, Dec 2026):
 *   banner    a photo, full width or inside the page margins, the shape the
 *             shop picked for computers and for phones, with words and buttons
 *             placed on a 3 x 3 grid (separately for phones)
 *   text      words and buttons on a colour
 *   split     a photo beside the words
 *   products  products the shop picked, in its order
 * The settings are checked here, so a half-filled section still draws.
 *
 * Spacing: a section on a colour, or a full-width photo, is a band
 * (hb--band) and keeps the page's gap rule with the other bands
 * (components.css, BANDS NEVER TOUCH); the rest are ordinary white sections.
 */

const SIZES = ['s', 'm', 'l', 'xl'];
const SHADE = { none: 0, soft: 0.25, medium: 0.45, strong: 0.65 };
const showClass = v => (v === 'desktop' ? ' hb--only-desktop' : v === 'phone' ? ' hb--only-phone' : '');

function Buttons({ buttons, className = '' }) {
  const list = (Array.isArray(buttons) ? buttons : []).filter(b => b && String(b.text || '').trim() && b.href);
  if (!list.length) return null;
  return (
    <div className={`hb__btns ${className}`}>
      {list.slice(0, 2).map((b, i) => {
        const bg = colour(b.bg, '#fe7c1a'), fg = colour(b.color, '#ffffff');
        const outline = b.style === 'outline';
        const style = { '--btn-bg': outline ? 'transparent' : bg, '--btn-fg': fg, '--btn-bd': bg };
        const cls = `btn hb-btn hb-btn--${pick(b.shape, [['pill'], ['rounded'], ['square']], 'pill')}${outline ? ' hb-btn--outline' : ''}`;
        const href = String(b.href);
        return /^https?:\/\//.test(href)
          ? <a key={i} className={cls} style={style} href={href} target="_blank" rel="noopener">{b.text}</a>
          : <Link key={i} className={cls} style={style} href={href}>{b.text}</Link>;
      })}
    </div>
  );
}

function Words({ s, buttons = true, btnClass = '' }) {
  const body = String(s.body || '').split(/\n+/).map(p => p.trim()).filter(Boolean);
  return (
    <>
      {s.eyebrow && <p className="eyebrow hb__eyebrow">{s.eyebrow}</p>}
      {s.heading && <h2 className={`hb__heading hb__heading--${SIZES.includes(s.size) ? s.size : 'l'}`}>{s.heading}</h2>}
      {body.map((p, i) => <p key={i} className="hb__body">{p}</p>)}
      {buttons && <Buttons buttons={s.buttons} className={btnClass} />}
    </>
  );
}

function Banner({ s }) {
  if (!s.image) return null;
  const full = s.width !== 'contained';
  const pos = spot(s.textPos, 'center-left'), posM = spot(s.textPosMobile, 'bottom-center');
  const bWith = s.buttonPos === 'with' || !s.buttonPos, bWithM = s.buttonPosMobile === 'with' || !s.buttonPosMobile;
  const bPos = bWith ? pos : spot(s.buttonPos), bPosM = bWithM ? posM : spot(s.buttonPosMobile);
  const vars = {
    '--hb-ar': pick(s.aspect, ASPECTS_DESKTOP, '3/1'),
    '--hb-ar-m': pick(s.aspectMobile, ASPECTS_PHONE, '4/5'),
    '--hb-fg': colour(s.textColor, '#ffffff'),
    '--hb-shade': colour(s.shadeColor, '#000000'),
    '--hb-shade-o': SHADE[s.shade] ?? SHADE.medium,
    '--hb-focus': s.focus || '50% 50%',
    '--hb-focus-m': s.focusMobile || s.focus || '50% 50%',
  };
  return (
    <section className={`section hb hb--banner${full ? ' hb--full hb--band' : ' hb--contained'}${showClass(s.show)}`}
             style={vars} aria-label={s.heading || 'Banner'}>
      <div className={full ? 'hb__bleed' : 'wrap'}>
        <div className="hb__frame">
          <picture>
            {s.imageMobile && <source media="(max-width: 767px)" srcSet={imageUrl(s.imageMobile)} />}
            <img className={s.imageMobile ? 'hb__img hb__img--own-m' : 'hb__img'} src={imageUrl(s.image)} alt="" loading="lazy" decoding="async" />
          </picture>
          <span className="hb__shade" aria-hidden="true" />
          <div className={`hb__layer hb-at-${pos} hb-atm-${posM}`}>
            <Reveal className="hb__copy">
              <Words s={s} btnClass={`${bWith ? '' : 'hb-off-d'} ${bWithM ? '' : 'hb-off-m'}`} />
            </Reveal>
          </div>
          {(!bWith || !bWithM) && (
            <div className={`hb__layer hb__layer--btns hb-at-${bPos} hb-atm-${bPosM}${bWith ? ' hb-off-d' : ''}${bWithM ? ' hb-off-m' : ''}`}>
              <Buttons buttons={s.buttons} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function TextBand({ s }) {
  const bg = colour(s.bg, '#ffffff');
  const band = bg.toLowerCase() !== '#ffffff';
  return (
    <section className={`section hb hb--text${band ? ' hb--band' : ''}${showClass(s.show)}`}
             style={{ '--hb-bg': bg, '--hb-fg': colour(s.textColor, isLight(bg) ? '#232323' : '#ffffff') }}
             aria-label={s.heading || undefined}>
      <div className="wrap">
        <Reveal className={`hb__copy hb__copy--${s.align === 'left' ? 'left' : 'center'}`}>
          <Words s={s} />
        </Reveal>
      </div>
    </section>
  );
}

function Split({ s }) {
  const bg = colour(s.bg, '#ffffff');
  const band = bg.toLowerCase() !== '#ffffff';
  return (
    <section className={`section hb hb--split${band ? ' hb--band' : ''}${showClass(s.show)}`}
             style={{ '--hb-bg': bg, '--hb-fg': colour(s.textColor, isLight(bg) ? '#232323' : '#ffffff'),
                      '--hb-ar': pick(s.aspect, ASPECTS_SPLIT, '4/5'), '--hb-focus': s.focus || '50% 50%' }}
             aria-label={s.heading || undefined}>
      <div className={`wrap hb__split hb__split--${s.imageSide === 'right' ? 'right' : 'left'} hb__split--${['top', 'bottom'].includes(s.valign) ? s.valign : 'center'}`}>
        {s.image && (
          <div className="hb__frame hb__frame--split">
            <img className="hb__img" src={imageUrl(s.image)} alt="" loading="lazy" decoding="async" />
          </div>
        )}
        <Reveal className="hb__copy hb__copy--left">
          <Words s={s} />
        </Reveal>
      </div>
    </section>
  );
}

function Products({ s, catalogue }) {
  const bySlug = new Map((catalogue || []).map(p => [p.slug, p]));
  const items = (Array.isArray(s.products) ? s.products : []).map(slug => bySlug.get(slug)).filter(Boolean);
  if (!items.length) return null;
  const per = [3, 4, 5].includes(s.perRow) ? s.perRow : 4;
  return (
    <section className={`section hb hb--products${showClass(s.show)}`} aria-label={s.heading || undefined}>
      <div className="wrap">
        {(s.eyebrow || s.heading || s.body) && (
          <Reveal className="hb__copy hb__copy--left hb__copy--head" direction="none">
            <Words s={s} buttons={false} />
          </Reveal>
        )}
        <Reveal className="hb__grid" stagger={60} style={{ '--hb-cols': per }}>
          {items.map(p => (
            <ProductCard key={p.id} product={p} showPrice={s.showPrice !== false}
                         sizes={`(max-width: 767px) 48vw, ${Math.round(100 / per)}vw`} />
          ))}
        </Reveal>
        <Buttons buttons={s.buttons} className="hb__btns--foot" />
      </div>
    </section>
  );
}

export default function HomeSection({ section, catalogue }) {
  switch (section?.type) {
    case 'banner': return <Banner s={section} />;
    case 'text': return <TextBand s={section} />;
    case 'split': return <Split s={section} />;
    case 'products': return <Products s={section} catalogue={catalogue} />;
    default: return null;
  }
}
