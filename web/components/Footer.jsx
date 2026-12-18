import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import NewsletterForm from './NewsletterForm';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/* the platforms the icon set has a mark for; any other shows its name */
const SOCIAL_ICONS = new Set(['instagram', 'tiktok']);

export default async function Footer({ newsletter = {}, columns = [], legal = {}, site = {} }) {
  const t = await getT();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <Reveal
          className="newsletter"
          style={{
            backgroundImage: `url(${imageUrl(newsletter.background || 'art/band-newsletter.jpg')})`,
            ...(newsletter.backgroundFocus ? { backgroundPosition: newsletter.backgroundFocus } : {}),
          }}
        >
          <div className="newsletter__inner">
            <h2 className="h-section on-dark">{newsletter.heading || t('stay ahead of the cold')}</h2>
            {newsletter.blurb && <p className="lead on-dark newsletter__blurb">{newsletter.blurb}</p>}
            <NewsletterForm buttonText={newsletter.buttonText} />
          </div>
        </Reveal>

        <div className="footer-grid">
          {columns.map(col => (
            <div key={col.title} className="footer-col">
              <h3 className="h-small">{col.title}</h3>
              <ul>
                {(col.links || []).map(link => (
                  <li key={`${col.title}-${link.href}-${link.label}`}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="footer-col">
            <h3 className="h-small">{t('get in touch')}</h3>
            {site.email && <a className="footer-col__email" href={`mailto:${site.email}`}>{site.email}</a>}
            {site.phone && (
              <a className="footer-col__phone" href={site.phoneHref || `tel:${site.phone}`}>{site.phone}</a>
            )}
            {/* off unless admin › Settings ticks it (the address left the footer in Dec 2026) */}
            {site.footerAddress === true && site.address && <p className="footer-col__address">{site.address}</p>}
            {!!(site.social || []).filter(s => s.href).length && (
              <ul className="socials">
                {site.social.filter(s => s.href).map(s => (
                  <li key={s.label}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={t('Tecbro on {network}', { network: s.label })}>
                      {SOCIAL_ICONS.has(s.label.toLowerCase())
                        ? <Icon name={s.label.toLowerCase()} size={18} stroke={1.7} />
                        : s.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* The real brand logo, not the name set in the display face. alt is
          empty on purpose: the masthead already carries the logo with a proper
          label, and announcing the brand twice tells a screen reader nothing it
          does not have. */}
      <Image
        className="footer-logo"
        src="/img/brand/tecbro-logo-v2.png"
        alt=""
        width={1974}
        height={518}
        sizes="(max-width: 767px) 86vw, 820px"
      />
      {/* the same logo for a dark background (its black made white), shown
          instead where the footer is dark (the bulk orders page); lazy, so
          it is only fetched there */}
      <Image
        className="footer-logo footer-logo--light"
        src="/img/brand/tecbro-logo-v2-night.png"
        alt=""
        width={1974}
        height={518}
        sizes="(max-width: 767px) 86vw, 820px"
      />

      <div className="wrap footer-bottom">
        <p>{legal.copyright}</p>
        {/* the light / dark switch was here; it is in the menu only now (the
            shop's request, 9 Dec 2026), and only while the admin allows it */}
        <ul>
          {(legal.links || []).map(link => (
            <li key={link.label}><Link href={link.href}>{link.label}</Link></li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
