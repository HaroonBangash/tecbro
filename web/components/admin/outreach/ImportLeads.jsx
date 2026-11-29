'use client';

import { useMemo, useState } from 'react';
import { api } from '../../../lib/admin';

/**
 * Bringing in a list of businesses: a CSV file (Excel and Google Sheets both
 * save one: File › Save as / Download › CSV), or rows pasted straight from a
 * spreadsheet. The columns are matched to the fields by their headings, and
 * can be changed before anything is saved.
 */

const FIELDS = [
  ['', '— leave out —'],
  ['company', 'Business name'],
  ['contact', 'Contact name'],
  ['first', 'First name'],
  ['last', 'Last name'],
  ['title', 'Job title'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['website', 'Website'],
  ['industry', 'Trade / industry'],
  ['city', 'City'],
  ['state', 'State'],
  ['crew_size', 'Crew size / employees'],
  ['tags', 'Tags'],
  ['notes', 'Notes'],
  ['source', 'Source'],
];

const GUESS = [
  ['email', /e-?mail/i],
  ['first', /^first|given/i],
  ['last', /^last|surname|family/i],
  ['company', /company|business|organi[sz]ation|account|firm|employer/i],
  ['contact', /contact|full ?name|^name$|person|owner|manager/i],
  ['title', /title|position|role|job/i],
  ['phone', /phone|tel|mobile|cell/i],
  ['website', /web|site|url|domain/i],
  ['industry', /industry|trade|sector|category|type|niche|vertical/i],
  ['city', /city|town/i],
  ['state', /state|province|region/i],
  ['crew_size', /employees|staff|crew|size|headcount|workers/i],
  ['tags', /tag|label|list/i],
  ['notes', /note|comment|remark|description/i],
  ['source', /source|origin/i],
];

/** CSV / TSV text to rows of cells; quotes, commas inside quotes and line breaks inside quotes handled */
export function parseTable(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const first = src.split(/\r?\n/)[0] || '';
  const delim = [['\t', (first.match(/\t/g) || []).length], [';', (first.match(/;/g) || []).length], [',', (first.match(/,/g) || []).length]]
    .sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim())) rows.push(row.map(c => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c.trim())) rows.push(row.map(c => c.trim()));
  return rows;
}

function guessMap(headers) {
  const used = new Set();
  return headers.map(h => {
    const hit = GUESS.find(([key, re]) => !used.has(key) && re.test(h));
    if (hit) used.add(hit[0]);
    return hit ? hit[0] : '';
  });
}

export default function ImportLeads({ onDone, onClose, say }) {
  const [table, setTable] = useState(null);    // rows of cells, the first being the headings
  const [map, setMap] = useState([]);
  const [paste, setPaste] = useState('');
  const [tags, setTags] = useState('');
  const [source, setSource] = useState('');
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  function load(text, name = '') {
    const rows = parseTable(text);
    if (rows.length < 2) { say('That has no rows under the headings.', true); return; }
    setTable(rows);
    setMap(guessMap(rows[0]));
    if (name && !source) setSource(name.replace(/\.[a-z]+$/i, ''));
    setResult(null);
  }

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) { say('Save the spreadsheet as CSV first (File › Save as › CSV), then choose that file.', true); return; }
    load(await f.text(), f.name);
  }

  const records = useMemo(() => {
    if (!table) return [];
    return table.slice(1).map(cells => {
      const r = {};
      map.forEach((key, i) => {
        if (!key || !cells[i]) return;
        r[key] = r[key] ? `${r[key]}, ${cells[i]}` : cells[i];
      });
      if (!r.contact && (r.first || r.last)) r.contact = [r.first, r.last].filter(Boolean).join(' ');
      delete r.first; delete r.last;
      if (tags.trim()) r.tags = [r.tags, tags].filter(Boolean).join(', ');
      return r;
    });
  }, [table, map, tags]);

  const hasCompany = map.includes('company');
  const withEmail = records.filter(r => r.email).length;

  async function run() {
    setBusy(true);
    const total = { added: 0, updated: 0, duplicates: 0, suppressed: 0, invalid: [] };
    try {
      for (let i = 0; i < records.length; i += 400) {
        const r = await api.outreach.importLeads({ rows: records.slice(i, i + 400), update, source });
        total.added += r.added; total.updated += r.updated; total.duplicates += r.duplicates; total.suppressed += r.suppressed;
        total.invalid.push(...r.invalid.map(x => ({ ...x, row: x.row + i })));
      }
      setResult(total);
      say(`${total.added} businesses added`);
      onDone?.();
    } catch (err) {
      say(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-panel">
      <div className="adm-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Import businesses</h2>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>Close</button>
      </div>

      {!table && (
        <>
          <p className="adm-muted" style={{ margin: '12px 0 16px' }}>
            A spreadsheet with one business per row and headings in the first row: business name, contact name, email,
            phone, trade, city, state, number of employees. Only the business name is needed; without an email address a
            business can still be phoned and tracked here. In Excel use <b>File › Save as › CSV</b>; in Google Sheets
            <b> File › Download › CSV</b>. Or copy the rows (headings included) and paste them below.
          </p>
          <div className="adm-grid">
            <div className="adm-field">
              <label className="adm-label" htmlFor="imp-file">CSV file</label>
              <input id="imp-file" type="file" accept=".csv,.tsv,.txt,text/csv" onChange={onFile} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="imp-paste">Or paste rows</label>
              <textarea id="imp-paste" className="adm-textarea" value={paste} onChange={e => setPaste(e.target.value)}
                placeholder={'Company\tContact\tEmail\tCity\nPolar Cold Storage\tMaria Lopez\tmaria@polar.com\tNewark'} />
              <button type="button" className="adm-btn adm-btn--ghost" style={{ marginTop: 8 }} disabled={!paste.trim()} onClick={() => load(paste)}>Read the rows</button>
            </div>
          </div>
        </>
      )}

      {table && !result && (
        <>
          <p className="adm-muted" style={{ margin: '12px 0' }}>
            {records.length} rows, {withEmail} with an email address. Check that each column goes to the right field.
          </p>
          <div className="adm-scroll">
            <table className="adm-table or-map">
              <thead>
                <tr>{table[0].map((h, i) => <th key={i}>{h || `Column ${i + 1}`}</th>)}</tr>
                <tr>
                  {table[0].map((h, i) => (
                    <th key={i}>
                      <select className="adm-select" value={map[i] || ''} aria-label={`Field for ${h || `column ${i + 1}`}`}
                        onChange={e => setMap(m => m.map((v, j) => (j === i ? e.target.value : v)))}>
                        {FIELDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.slice(1, 6).map((r, i) => <tr key={i}>{table[0].map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {table.length > 6 && <p className="adm-muted" style={{ marginTop: 6 }}>…and {table.length - 6} more rows.</p>}

          <div className="adm-grid" style={{ marginTop: 16 }}>
            <div className="adm-field">
              <label className="adm-label" htmlFor="imp-tags">Tag every row with</label>
              <input id="imp-tags" className="adm-input" value={tags} onChange={e => setTags(e.target.value)} placeholder="e.g. nj-cold-storage, list-1" />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="imp-src">Where the list came from</label>
              <input id="imp-src" className="adm-input" value={source} onChange={e => setSource(e.target.value)} placeholder="e.g. trade show, Google Maps" />
            </div>
          </div>
          <label className="adm-row" style={{ gap: 8, marginBottom: 16 }}>
            <input type="checkbox" checked={update} onChange={e => setUpdate(e.target.checked)} />
            A business already in the list: fill in its empty fields from this file (otherwise it is skipped)
          </label>
          {!hasCompany && <p className="adm-error">Pick which column is the business name.</p>}
          <div className="adm-row">
            <button type="button" className="adm-btn" disabled={!hasCompany || busy || !records.length} onClick={run}>
              {busy ? 'Importing…' : `Import ${records.length} businesses`}
            </button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => { setTable(null); setPaste(''); }}>Choose another file</button>
          </div>
        </>
      )}

      {result && (
        <div style={{ marginTop: 12 }}>
          <p><b>{result.added}</b> added{result.updated ? `, ${result.updated} updated` : ''}, {result.duplicates} already in the list
            {result.suppressed ? `, ${result.suppressed} had unsubscribed or bounced before (added, but never emailed)` : ''}.</p>
          {result.invalid.length > 0 && (
            <>
              <p className="adm-error">{result.invalid.length === 1 ? '1 row was' : `${result.invalid.length} rows were`} left out:</p>
              <ul className="adm-muted">
                {result.invalid.slice(0, 20).map(x => <li key={x.row}>Row {x.row}{x.company ? ` (${x.company})` : ''}: {x.error}</li>)}
              </ul>
            </>
          )}
          <div className="adm-row" style={{ marginTop: 12 }}>
            <button type="button" className="adm-btn" onClick={onClose}>Done</button>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => { setTable(null); setResult(null); setPaste(''); }}>Import another</button>
          </div>
        </div>
      )}
    </div>
  );
}
