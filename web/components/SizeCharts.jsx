'use client';

import { useState } from 'react';
import { parseRows } from '../lib/size-advisor';

/** The size charts, one at a time. Figures are in inches. */
export default function SizeCharts({ guide, start = 'men' }) {
  const charts = ['men', 'women', 'gloves', 'headwear'].filter(k => guide[k]?.rows?.length);
  const [on, setOn] = useState(start);
  const chart = guide[on];
  return (
    <div className="sg-charts">
      <div className="sg-chart-tabs" role="group" aria-label="Size charts">
        {charts.map(k => (
          <button key={k} type="button" aria-pressed={k === on} onClick={() => setOn(k)}>{guide[k].heading}</button>
        ))}
      </div>
      <div className="sg-table">
        <table>
          <caption className="sr-only">{chart.heading}, in inches</caption>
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
      <p className="sg-table__note">All figures in inches. {guide.note}</p>
    </div>
  );
}
