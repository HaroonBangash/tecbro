import Link from '../../lib/i18n/Link';
import Image from 'next/image';
import Icon from '../Icon';
import { imageUrl } from '../../lib/format';
import { Money } from '../../lib/currency';
import { getT } from '../../lib/i18n/server';

/**
 * One bundle, on the homepage.
 *
 * Deliberately not buyable from here. The card's job is to say what is in the
 * offer and what it saves; choosing sizes for three or four garments is a page's
 * worth of work, and doing it inside a card made the section a wall of swatches
 * rather than an offer anyone could read at a glance.
 *
 * The contents run down the card rather than across it, which is what lets the
 * pictures be big enough to recognise -- four products side by side in a
 * quarter-width card leaves each about 60px. Each row carries its own price, so
 * the sum under the card is visibly the sum of the things above it.
 *
 * A server component: there is nothing to hydrate.
 */
export default async function BundleCard({ bundle }) {
  const broken = bundle.unavailable.length > 0;
  const t = await getT();

  return (
    <article className="bcard" aria-labelledby={`bundle-${bundle.id}`}>
      <div className="bcard__head">
        <h3 className="bcard__title" id={`bundle-${bundle.id}`}>
          <Link href={bundle.href}>{bundle.title}</Link>
        </h3>
        {bundle.badge && <span className="bcard__badge">{bundle.badge}</span>}
      </div>

      {bundle.description && <p className="bcard__desc">{bundle.description}</p>}

      {/* what you get, one per row, with the plus signs doing the adding */}
      <ul className="bstack">
        {bundle.rows.map((row, i) => (
          <li className="bstack__row" key={row.product.id}>
            {i > 0 && <span className="bstack__plus" aria-hidden="true">+</span>}
            <span className="bstack__media">
              <Image
                src={imageUrl(row.product.images[0])}
                alt={row.product.title}
                width={240} height={240}
                loading="lazy"
                sizes="96px"
              />
            </span>
            <span className="bstack__text">
              <span className="bstack__name">{row.product.title}</span>
              {!row.cheapest && <span className="bstack__gone">{t('Out of stock')}</span>}
            </span>
            <span className="bstack__price">
              {row.cheapest ? <Money usd={row.from} /> : '—'}
            </span>
          </li>
        ))}
      </ul>

      <div className="bcard__foot">
        <div className="bcard__prices">
          <s className="bcard__was">
            <span className="sr-only">{t('Bought separately, ')}</span><Money usd={bundle.was} />
          </s>
          <strong className="bcard__now"><Money usd={bundle.now} /></strong>
          <span className="bcard__save">{t('Save')} <Money usd={bundle.saving} /> · {bundle.percent}%</span>
        </div>

        {broken ? (
          <p className="bcard__err">
            {bundle.unavailable.length > 1
              ? t('{names} are out of stock, so this bundle cannot be bought complete.', { names: bundle.unavailable.join(` ${t('and')} `) })
              : t('{names} is out of stock, so this bundle cannot be bought complete.', { names: bundle.unavailable.join(` ${t('and')} `) })}
          </p>
        ) : (
          <Link href={bundle.href} className="btn bcard__cta">
            {t('Choose sizes')}<Icon name="arrow" size={15} />
          </Link>
        )}
      </div>
    </article>
  );
}
