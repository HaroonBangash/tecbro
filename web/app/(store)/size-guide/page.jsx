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
          {/* A front view: chest and waist straight across the body, sleeve from
              the neck over the shoulder to the wrist, inseam from the crotch to
              the ankle. Labels sit flat, outside the lines they name. */}
          <svg className="sg-diagram" viewBox="0 0 240 310" role="img" aria-label="Where to measure your chest, waist, sleeve and inseam">
            <defs>
              <marker id="sg-tip" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0 0L10 5 0 10Z" />
              </marker>
            </defs>
            <circle cx="120" cy="28" r="17" />
            <path d="M113 45V56C100 58 88 59 82 66C76 72 74 80 73 92L66 176C65 187 77 189 79 178L89 100 94 150 91 178 95 300H116L120 198 124 300H145L149 178 146 150 151 100 161 178C163 189 175 187 174 176L167 92C166 80 164 72 158 66C152 59 140 58 127 56V45Z" />
            <g className="sg-diagram__marks">
              <path d="M93 112H147" />
              <path d="M97 150H143" />
              <path d="M128 56C142 57 154 59 162 66L180 176" />
              <path d="M114 205 110 293" />
            </g>
            <g className="sg-diagram__leaders">
              <path d="M176 128H199M58 250H109" />
            </g>
            <g className="sg-diagram__labels">
              <text x="120" y="106">CHEST</text>
              <text x="120" y="144">WAIST</text>
              <text x="203" y="132" textAnchor="start">SLEEVE</text>
              <text x="54" y="254" textAnchor="end">INSEAM</text>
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
