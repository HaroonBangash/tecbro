import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { getContent, block } from '../../../lib/api';
import { imageUrl } from '../../../lib/format';
import Icon from '../../../components/Icon';
import Reveal from '../../../components/Reveal';
import Marquee from '../../../components/Marquee';
import StatsCounter from '../../../components/StatsCounter';
import Parallax from '../../../components/motion/Parallax';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

/**
 * About (rebuilt Dec 2026, after the shop called the old page thin: a banner,
 * a portrait and three lines). The order follows what people come to an About
 * page to find out -- who this is, whether they are real, what they stand for
 * and how to reach them:
 *
 *   hero (one plain sentence) -> the shop's numbers -> the story (photo beside
 *   it) -> the purpose, over a full-width photo -> mission and vision -> the
 *   CHILL-BLOC standard -> four numbered values -> who it is made for -> the
 *   promise (dark band) -> the strip of facts -> contact and bulk -> a last
 *   way into the shop.
 *
 * Every word and photo is a content block (admin › Page content › About;
 * server/scripts/about-page.mjs wrote the first version from the shop's own
 * Our Story / Purpose / Promise pages). The numbers are the homepage's
 * (home.stats), the jobs its Shop by job tiles, the address the site's own.
 * A section with nothing in its block is left out.
 */
export const revalidate = 30;

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/about', t.lang),
    title: t('About us'),
    description:
      t('Tecbro supplies CHILL-BLOC® insulated workwear to freezer crews, cold-storage warehouses and job sites. Stated ratings, sizes XS to 5XL, shipped from New York.'),
  };
}

const two = n => String(n + 1).padStart(2, '0');

export default async function AboutPage() {
  const t = await getT();
  const content = await getContent();
  const hero = block(content, 'about.hero');
  const story = block(content, 'about.story');
  const purpose = block(content, 'about.purpose');
  const direction = block(content, 'about.direction').items || [];
  const standard = block(content, 'about.standard');
  const values = block(content, 'about.values');
  const jobsHead = block(content, 'about.jobs');
  const jobs = block(content, 'home.shopByJob').items || [];
  const promise = block(content, 'about.promise');
  const contact = block(content, 'about.contact');
  const cta = block(content, 'about.cta');
  const site = block(content, 'site');
  const stats = (block(content, 'home.stats').items || []).filter(x => x && String(x.figure || '').trim() && x.label);
  const marquee = block(content, 'about.marquee').items || [];

  return (
    <div className="ab">
      {/* ------------------------------------------------------------ hero */}
      <section className="ab-hero" data-header-theme="dark">
        <Parallax className="ab-hero__bg" speed={0.12}>
          <Image src={imageUrl(hero.background || 'about/hero-ac408c22.webp')} alt="" fill priority sizes="100vw"
                 style={{ objectPosition: hero.focus || 'center' }} />
        </Parallax>
        <div className="wrap ab-hero__inner">
          {hero.eyebrow && <p className="ab-eyebrow ab-eyebrow--light">{hero.eyebrow}</p>}
          <h1 className="ab-hero__title">{hero.heading}</h1>
          {hero.blurb && <p className="ab-hero__blurb">{hero.blurb}</p>}
          {hero.ctaText && (
            <a href={hero.ctaHref || '#story'} className="ab-hero__down">
              <span>{hero.ctaText}</span><i aria-hidden="true"><Icon name="chevron" size={16} /></i>
            </a>
          )}
        </div>
      </section>

      {/* --------------------------------------------- the shop's numbers */}
      {stats.length > 0 && (
        <section className="ab-stats" aria-label={t('Tecbro in numbers')}>
          <div className="wrap"><StatsCounter items={stats} /></div>
        </section>
      )}

      {/* ----------------------------------------------------------- story */}
      {story.heading && (
        <section className="section ab-story" id="story">
          <div className="wrap ab-story__grid">
            <Reveal className="ab-story__media">
              <div className="ab-story__photo">
                <Image src={imageUrl(story.image)} alt={story.imageAlt || ''} fill sizes="(max-width: 900px) 92vw, 44vw"
                       style={{ objectPosition: story.imageFocus || 'center' }} />
              </div>
              {story.inset && (
                <div className="ab-story__inset">
                  <Image src={imageUrl(story.inset)} alt={story.insetAlt || ''} fill sizes="(max-width: 900px) 46vw, 20vw" />
                </div>
              )}
              {story.note && <p className="ab-story__note"><Icon name="pin" size={16} />{story.note}</p>}
            </Reveal>
            <Reveal delay={80} className="ab-story__text">
              <p className="ab-eyebrow">{story.eyebrow}</p>
              <h2 className="ab-h2">{story.heading}</h2>
              {story.lead && <p className="ab-lead">{story.lead}</p>}
              {(story.body || []).map((para, i) => <p key={i} className="ab-body">{para}</p>)}
            </Reveal>
          </div>
        </section>
      )}

      {/* --------------------------------------------------------- purpose */}
      {purpose.text && (
        <section className="ab-purpose">
          <Parallax className="ab-purpose__bg" speed={0.1}>
            <Image src={imageUrl(purpose.background)} alt="" fill sizes="100vw" style={{ objectPosition: purpose.focus || 'center' }} />
          </Parallax>
          <div className="wrap ab-purpose__inner">
            <Reveal>
              <p className="ab-eyebrow ab-eyebrow--light">{purpose.eyebrow}</p>
              <blockquote className="ab-purpose__text">{purpose.text}</blockquote>
            </Reveal>
          </div>
        </section>
      )}

      {/* ----------------------------------------------- mission and vision */}
      {direction.length > 0 && (
        <section className="section ab-direction">
          <div className="wrap ab-direction__grid">
            {direction.map((d, i) => (
              <Reveal key={d.label} delay={i * 90} className="ab-direction__card">
                <p className="ab-eyebrow">{d.label}</p>
                <h2 className="ab-h3">{d.heading}</h2>
                <p className="ab-body">{d.body}</p>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------------------------- CHILL-BLOC standard */}
      {standard.heading && (
        <section className="section section--tint ab-standard">
          <div className="wrap ab-standard__grid">
            <Reveal className="ab-standard__text">
              <p className="ab-eyebrow">{standard.eyebrow}</p>
              <h2 className="ab-h2">{standard.heading}</h2>
              <p className="ab-body">{standard.body}</p>
              <ol className="ab-standard__list">
                {(standard.items || []).map((it, i) => (
                  <li key={it.title}>
                    <span className="ab-num" aria-hidden="true">{two(i)}</span>
                    <div>
                      <h3>{it.title}</h3>
                      <p>{it.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {standard.ctaText && (
                <Link href={standard.ctaHref || '/shop'} className="btn">{standard.ctaText}<Icon name="arrow" size={16} /></Link>
              )}
            </Reveal>
            <Reveal delay={90} className="ab-standard__photo">
              <Image src={imageUrl(standard.image)} alt={standard.imageAlt || ''} fill sizes="(max-width: 900px) 92vw, 46vw"
                     style={{ objectPosition: standard.imageFocus || 'center' }} />
            </Reveal>
          </div>
        </section>
      )}

      {/* ----------------------------------------------------------- values */}
      {(values.items || []).length > 0 && (
        <section className="section ab-values">
          <div className="wrap ab-values__grid">
            <Reveal className="ab-values__head">
              <p className="ab-eyebrow">{values.eyebrow}</p>
              {values.heading && <h2 className="ab-h2">{values.heading}</h2>}
              {values.intro && <p className="ab-body">{values.intro}</p>}
            </Reveal>
            <div className="ab-values__list">
              {values.items.map((v, i) => (
                <Reveal key={v.title} delay={i * 60} className="ab-value">
                  <span className="ab-num" aria-hidden="true">{two(i)}</span>
                  <h3>{v.title}</h3>
                  <p>{v.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {marquee.length > 0 && <Marquee items={marquee} variant="tight" />}

      {/* ------------------------------------------------- who it is made for */}
      {jobs.length > 0 && jobsHead.heading && (
        <section className="section ab-jobs">
          <div className="wrap">
            <Reveal className="ab-jobs__head">
              <div>
                <p className="ab-eyebrow">{jobsHead.eyebrow}</p>
                <h2 className="ab-h2">{jobsHead.heading}</h2>
              </div>
              {jobsHead.body && <p className="ab-body">{jobsHead.body}</p>}
            </Reveal>
            <Reveal className="ab-jobs__grid" stagger={70}>
              {jobs.map(job => (
                <Link key={job.slug} href={`/shop?job=${job.slug}`} className="ab-job">
                  <Image src={imageUrl(jobsHead.images?.[job.slug] || job.image)} alt="" fill style={{ objectPosition: jobsHead.focus?.[job.slug] || undefined }} sizes="(max-width: 767px) 46vw, 23vw" />
                  <span className="ab-job__text">
                    <b>{job.name}</b>
                    <small>{job.blurb}</small>
                  </span>
                </Link>
              ))}
            </Reveal>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------- promise */}
      {(promise.items || []).length > 0 && (
        <section className="section ab-promise">
          <div className="wrap">
            <Reveal className="ab-promise__head">
              <p className="ab-eyebrow ab-eyebrow--light">{promise.eyebrow}</p>
              <h2 className="ab-h2">{promise.heading}</h2>
              {promise.body && <p className="ab-body">{promise.body}</p>}
            </Reveal>
            <Reveal className="ab-promise__grid" stagger={60}>
              {promise.items.map(it => (
                <div className="ab-promise__item" key={it.title}>
                  <span className="ab-promise__icon"><Icon name={it.icon} size={24} stroke={1.6} /></span>
                  <h3>{it.title}</h3>
                  <p>{it.body}</p>
                </div>
              ))}
            </Reveal>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------- contact */}
      {contact.heading && (
        <section className="section ab-contact">
          <div className="wrap ab-contact__grid">
            <Reveal className="ab-contact__main">
              <p className="ab-eyebrow">{contact.eyebrow}</p>
              <h2 className="ab-h2">{contact.heading}</h2>
              <p className="ab-body">{contact.body}</p>
              <ul className="ab-contact__list">
                {site.phone && <li><Icon name="phone" size={18} /><a href={site.phoneHref || `tel:${site.phone}`}>{site.phone}</a></li>}
                {site.email && <li><Icon name="email" size={18} /><a href={`mailto:${site.email}`}>{site.email}</a></li>}
                {site.address && <li><Icon name="pin" size={18} /><span>{site.address}</span></li>}
                {site.hours && <li><Icon name="chat" size={18} /><span>{site.hours}</span></li>}
              </ul>
              {contact.ctaText && (
                <Link href={contact.ctaHref || '/contact'} className="btn">{contact.ctaText}<Icon name="arrow" size={16} /></Link>
              )}
            </Reveal>
            {contact.bulkHeading && (
              <Reveal delay={90} className="ab-contact__bulk">
                <Icon name="package" size={34} stroke={1.4} />
                <h3>{contact.bulkHeading}</h3>
                <p>{contact.bulkBody}</p>
                <Link href={contact.bulkCtaHref || '/bulk-orders'} className="btn btn--light">
                  {contact.bulkCtaText}<Icon name="arrow" size={16} />
                </Link>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {/* -------------------------------------------------- into the shop */}
      {cta.heading && (
        <section className="ab-cta">
          <div className="ab-cta__bg">
            <Image src={imageUrl(cta.background)} alt="" fill sizes="100vw" style={{ objectPosition: cta.focus || 'center' }} />
          </div>
          <div className="wrap ab-cta__inner">
            <Reveal>
              <h2 className="ab-cta__title">{cta.heading}</h2>
              {cta.body && <p>{cta.body}</p>}
              <Link href={cta.ctaHref || '/shop'} className="btn btn--light">{cta.ctaText}<Icon name="arrow" size={16} /></Link>
            </Reveal>
          </div>
        </section>
      )}
    </div>
  );
}
