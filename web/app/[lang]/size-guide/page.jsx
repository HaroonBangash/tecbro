import { getContent, getProduct, block } from '../../../lib/api';
import SizeAdvisor from '../../../components/SizeAdvisor';
import SizeCharts from '../../../components/SizeCharts';
import HowToMeasure from '../../../components/HowToMeasure';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/size-guide', t.lang),
    title: t('Size guide'),
    description: t('Find your size for Tecbro workwear, gloves and headwear: answer a few questions or use the size charts.'),
  };
}

/**
 * The size guide: the advisor and the charts side by side, then how to
 * measure. Charts and copy are the `size.guide` content block. Opened from a
 * product (?product=slug), the advisor is about that product.
 */
export default async function SizeGuidePage({ searchParams }) {
  const { product: slug } = await searchParams;
  const guide = block(await getContent(), 'size.guide');
  const product = typeof slug === 'string' ? await getProduct(slug) : null;
  if (!guide.men) return null;

  const chartFirst = { gloves: 'gloves', headwear: 'headwear' }[product?.category] || 'men';

  return (
    <>
      <section className="textpage-head">
        <div className="wrap">
          <h1 className="h-hero">{guide.heading}</h1>
          {guide.lead && <p className="lead textpage__lead">{guide.lead}</p>}
        </div>
      </section>

      <section className="sg">
        <div className="wrap sg__grid">
          <SizeAdvisor guide={guide} product={product} />
          <SizeCharts guide={guide} start={chartFirst} />
        </div>
      </section>

      <HowToMeasure guide={guide} />
    </>
  );
}
