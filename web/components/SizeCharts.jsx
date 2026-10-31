'use client';

import Image from 'next/image';
import { imageUrl } from '../lib/format';
import { parseRows } from '../lib/size-advisor';

/**
 * The size charts, one at a time. A chart with an image of its own (gloves,
 * headwear) shows that, and keeps its table for screen readers: the image is
 * the chart there, and the same figures twice would only be clutter.
 */
export default function SizeCharts({ guide, on, onChange }) {
  const charts = ['men', 'women', 'gloves', 'headwear'].filter(k => guide[k]?.rows?.length);
  const chart = guide[on];
  const hasImage = !!chart.image;
  return (
    <div className="sg-charts">
      <div className="sg-chart-tabs" role="group" aria-label="Size charts">
        {charts.map(k => (
          <button key={k} type="button" aria-pressed={k === on} onClick={() => onChange(k)}>{guide[k].heading}</button>
        ))}
      </div>
      {hasImage && (
        <Image key={on} className="sg-chart-img" src={imageUrl(chart.image)} alt={chart.imageAlt || chart.heading}
               width={on === 'gloves' ? 1254 : 1002} height={on === 'gloves' ? 1254 : 1570} sizes="(max-width: 1024px) 92vw, 640px" />
      )}
      <div className={hasImage ? 'sr-only' : 'sg-table'}>
        <table>
          <caption className="sr-only">{chart.heading}</caption>
          <thead><tr>{chart.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {parseRows(chart).map(r => (
              <tr key={r[0]}>
                <th scope="row">{r[0]}</th>
                {r.slice(1).map((cell, i) => <td key={i}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sg-table__note">{hasImage ? '' : 'All figures in inches. '}{guide.note}</p>
    </div>
  );
}
