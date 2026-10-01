import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getProducts, block } from '../../../../lib/api';
import { price } from '../../../../lib/format';
import { resolveBundles } from '../../../../lib/bundles';
import Icon from '../../../../components/Icon';
import BundleBuilder from '../../../../components/bundles/BundleBuilder';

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
  if (!bundle) return { title: 'Bundle' };
  return {
    title: `${bundle.title} bundle`,
    description: `${bundle.description} ${bundle.products.length} products for ${price(bundle.now)}, saving ${price(bundle.saving)}.`,
  };
}

export default async function BundlePage({ params }) {
  const { id } = await params;
  const bundle = await load(id);
  if (!bundle) notFound();

  return (
    <section className="section section--tight">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <Icon name="chevron" size={13} />
          <span>{bundle.title}</span>
        </nav>

        <header className="bpage__head">
          <p className="eyebrow">Bundle · save {bundle.percent}%</p>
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
