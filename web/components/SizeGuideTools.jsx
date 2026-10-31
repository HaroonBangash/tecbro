'use client';

import { useState } from 'react';
import SizeAdvisor from './SizeAdvisor';
import SizeCharts from './SizeCharts';

/** The advisor beside the charts, so choosing gloves or headwear in the one brings up its chart in the other. */
export default function SizeGuideTools({ guide, product }) {
  const own = { gloves: 'gloves', headwear: 'headwear' }[product?.category];
  const [chart, setChart] = useState(own || 'men');
  return (
    <div className="wrap sg__grid">
      <SizeAdvisor guide={guide} product={product} onKind={k => setChart(k === 'garments' ? 'men' : k)} />
      <SizeCharts guide={guide} on={chart} onChange={setChart} />
    </div>
  );
}
