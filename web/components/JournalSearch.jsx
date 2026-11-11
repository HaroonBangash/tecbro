'use client';

import { useState } from 'react';
import { useRouter, useT } from '../lib/i18n/client';
import Icon from './Icon';

/** The sidebar search box the template's blog carries. */
export default function JournalSearch({ initial = '' }) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const router = useRouter();

  function onSubmit(e) {
    e.preventDefault();
    const q = value.trim();
    router.push(q ? `/journal?q=${encodeURIComponent(q)}` : '/journal');
  }

  return (
    <form className="jsearch" onSubmit={onSubmit} role="search">
      <label className="sr-only" htmlFor="journal-q">{t('Search the journal')}</label>
      <input
        id="journal-q"
        type="search"
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder={t('Search…')}
      />
      <button type="submit" aria-label={t('Search')}><Icon name="search" size={18} /></button>
    </form>
  );
}
