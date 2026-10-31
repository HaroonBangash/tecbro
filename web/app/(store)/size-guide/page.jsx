import { getContent, getProduct, block } from '../../../lib/api';
import SizeAdvisor from '../../../components/SizeAdvisor';
import SizeCharts from '../../../components/SizeCharts';

export const metadata = {
  title: 'Size guide',
  description: 'Find your size for Tecbro workwear, gloves and headwear: answer a few questions or use the size charts.',
};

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

      <section className="section section--alt sg-howto">
        <div className="wrap sg-howto__grid">
          <svg className="sg-diagram" viewBox="0 0 100 220" role="img" aria-label="Where to measure your chest, waist, sleeve and inseam">
            <circle cx="50" cy="22" r="14" />
            <path d="M36 42Q50 38 64 42L82 50Q88 54 89 64L94 118 86 120 78 72 74 72 72 118 76 210H58L52 130H48L42 210H24L28 118 26 72 22 72 14 120 6 118 11 64Q12 54 18 50Z" />
            <g className="sg-diagram__marks">
              <path d="M27 68H73M29 104H71M50 46 90 112M48 134 34 204" />
            </g>
            <g className="sg-diagram__labels">
              <text x="50" y="64">CHEST</text>
              <text x="50" y="100">WAIST</text>
              <text x="72" y="72" transform="rotate(58 72 72)">SLEEVE</text>
              <text x="37" y="172" transform="rotate(-78 37 172)">INSEAM</text>
            </g>
          </svg>
          <div>
            <h2 className="h-section">How to measure</h2>
            <ul className="sg-tips">{(guide.tips || []).map(t => <li key={t}>{t}</li>)}</ul>
            <div className="sg-measurelist">
              {(guide.measures || []).map(m => (
                <div key={m.title}><h3>{m.title}</h3><p>{m.body}</p></div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
