import { notFound } from 'next/navigation';
import { getContent, getProducts, block } from '../../../../lib/api';
import { price } from '../../../../lib/format';
import { resolveBundles } from '../../../../lib/bundles';
import Icon from '../../../../components/Icon';
import BundleBuilder from '../../../../components/bundles/BundleBuilder';
import { getT } from '../../../../lib/i18n/server';
import { alternates } from '../../../../lib/seo';

export const revalidate = 30;

async function load(id) {
  const [content, all] = await Promise.all([getContent(), getProducts({})]);
  const bundles = resolveBundles(block(content, 'home.bundles'), all.items || []);
  return bundles.find(b => b.id === id) || null;
}

export async function generateStaticParams() {
  const [content, all] = await Promise.all([getContent(), getProducts({})]);
  return resolveBundles(block(content, 'home.bundles'), all.items || [])
    .map(b => ({ id: b.id }));
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const bundle = await load(id);
  const t = await getT();
  if (!bundle) return { title: t('Bundle') };
  return {
    title: t('{name} bundle', { name: bundle.title }),
    alternates: alternates(`/bundle/${id}`, t.lang),
    description: t('{description} {count} products for {price}, saving {saving}.', { description: bundle.description, count: bundle.products.length, price: price(bundle.now), saving: price(bundle.saving) }),
  };
}

export default async function BundlePage({ params }) {
  const { id } = await params;
  const bundle = await load(id);
  if (!bundle) notFound();
  const t = await getT();

  return (
    <section className="section section--tight">
      <div className="wrap">

        <header className="bpage__head">
          <p className="eyebrow">{t('Bundle · save {percent}%', { percent: bundle.percent })}</p>
          <h1 className="h-section">{bundle.title}</h1>
          {bundle.description && <p className="bpage__blurb">{bundle.description}</p>}
        </header>

        {/* Every choice lives here rather than on the homepage card: three or
            four size runs is a page's worth of work, and the card's job is to
            say what the offer is, not to collect it. */}
        <BundleBuilder bundle={bundle} />
      </div>
    </section>
  );
}
