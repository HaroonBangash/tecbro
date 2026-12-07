import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { getContent, block } from '../../../lib/api';
import { imageUrl } from '../../../lib/format';
import Icon from '../../../components/Icon';
import Reveal from '../../../components/Reveal';
import Marquee from '../../../components/Marquee';
import Parallax from '../../../components/motion/Parallax';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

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

export default async function AboutPage() {
  const content = await getContent();
  const hero = block(content, 'about.hero');
  const intro = block(content, 'about.intro');
  const values = block(content, 'about.values');
  const quote = block(content, 'about.quote');
  const promises = block(content, 'home.promises').items || [];

  return (
    <>
      <section className="page-head page-head--tall" data-header-theme="dark">
        {/* The banner drifts against the scroll -- the only large image on
              these pages, and the flattest thing about them. */}
        <Parallax className="page-head__bg" speed={0.14}>
          <Image src={imageUrl(hero.background || 'art/band-testimonials.jpg')} alt="" fill priority sizes="100vw" />
        </Parallax>
        <div className="wrap page-head__inner">
          <h1 className="h-hero">{hero.heading}</h1>
          {hero.blurb && <p className="page-head__blurb">{hero.blurb}</p>}
        </div>
      </section>

      <section className="section">
        <div className="wrap about-split">
          <Reveal>
            <Image
              src={imageUrl(intro.image || 'art/about-portrait.jpg')}
              alt=""
              width={760} height={1080}
              sizes="(max-width: 900px) 92vw, 46vw"
              style={{ borderRadius: 'var(--radius)', width: '100%', height: 'auto' }}
            />
          </Reveal>
          <Reveal delay={80}>
            <p className="eyebrow">{intro.eyebrow}</p>
            <h2 className="h-panel">{intro.heading}</h2>
            <div style={{ marginTop: 24 }}>
              {(intro.body || []).map((para, i) => <p key={i} className="lead">{para}</p>)}
            </div>
            <Link href={intro.ctaHref || '/shop'} className="btn" style={{ marginTop: 24 }}>
              {intro.ctaText}<Icon name="arrow" size={16} />
            </Link>
          </Reveal>
        </div>
      </section>

      <section className="section section--alt">
        <div className="wrap">
          {values.eyebrow && <p className="eyebrow" style={{ textAlign: 'center' }}>{values.eyebrow}</p>}
          <div className="grid grid--3" style={{ marginTop: 34 }}>
            {(values.items || []).map((v, i) => (
              <Reveal key={v.title} delay={i * 70} className="promise" style={{ border: 0, textAlign: 'center' }}>
                <Icon name={v.icon} size={40} stroke={1.3} style={{ margin: '0 auto 20px' }} />
                <h3 className="h-card">{v.title}</h3>
                <p style={{ marginTop: 10 }}>{v.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal>
            <blockquote className="about-quote h-panel" style={{ marginBlock: 0 }}>“{quote.text}”</blockquote>
            <div className="about-cluster">
              {(quote.images || []).map(src => (
                <Image key={src} src={imageUrl(src)} alt="" width={74} height={74} />
              ))}
            </div>
            <p className="fineprint" style={{ textAlign: 'center', marginTop: 16 }}>{quote.caption}</p>
          </Reveal>
        </div>
      </section>

      <Marquee items={block(content, 'about.marquee').items || []} variant="tight" />

      <section className="section">
        <div className="wrap">
          <Reveal className="promises">
            {promises.map(item => (
              <div className="promise" key={item.title}>
                <Icon name={item.icon} size={38} stroke={1.4} />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>
    </>
  );
}
