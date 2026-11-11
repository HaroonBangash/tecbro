'use client';

import { useSearchParams } from 'next/navigation';
import { useRouter, usePath as usePathname, useT } from '../lib/i18n/client';

const OPTIONS = [
  ['', 'Default sorting'],
  ['name', 'Name, A–Z'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['warmth', 'Warmest first'],
];

export default function SortSelect({ value = '' }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function onChange(e) {
    const next = new URLSearchParams(params.toString());
    if (e.target.value) next.set('sort', e.target.value);
    else next.delete('sort');
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <label>
      <span className="sr-only">{t('Sort products')}</span>
      <select value={value} onChange={onChange}>
        {OPTIONS.map(([v, label]) => <option key={v} value={v}>{t(label)}</option>)}
      </select>
    </label>
  );
}
