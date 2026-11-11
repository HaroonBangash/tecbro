'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { useRouter, useLang, useT } from '../lib/i18n/client';
import { apiUrl } from '../lib/i18n/config';
import Icon from './Icon';
import { imageUrl } from '../lib/format';
import { Money } from '../lib/currency';

/**
 * The header search: a white bar laid over the header row ("Start your search
 * here..." and a close cross), with the matching products listed under it as
 * you type. Enter, or "See all results", opens the shop filtered to the words
 * (/shop?q=...).
 *
 * Closes on Escape, on the cross, on a click anywhere outside it, and when a
 * result is followed.
 */
const MIN = 2;          // characters before it starts looking
const SHOW = 6;         // products listed under the bar

export default function SearchBar({ open, onClose }) {
  const t = useT();
  const router = useRouter();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);         // { term, total, items } | null
  const box = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    const onDown = e => { if (box.current && !box.current.contains(e.target)) onClose(); };
    document.addEventListener('keydown', onKey);
    // pointerdown, captured: parts of the page (the rail's drag) cancel the
    // pointer event, and with it the mousedown that would follow it
    document.addEventListener('pointerdown', onDown, true);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown, true); };
  }, [open, onClose]);

  // look up the products as the words settle, a beat after the last key
  const term = q.trim();
  useEffect(() => {
    if (term.length < MIN) { setFound(null); return; }
    let live = true;
    const t = setTimeout(() => {
      fetch(apiUrl(`/api/products?search=${encodeURIComponent(term)}`, lang))
        .then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => { if (live) setFound({ term, total: d.total ?? d.items.length, items: d.items.slice(0, SHOW) }); })
        .catch(() => { if (live) setFound({ term, total: 0, items: [] }); });
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [term, lang]);

  const all = `/shop?q=${encodeURIComponent(term)}`;
  const submit = e => {
    e.preventDefault();
    if (!term) return;
    onClose();
    router.push(all);
  };

  if (!open) return null;
  return (
    <div className="search" ref={box} role="search">
      <form className="wrap search__bar" onSubmit={submit}>
        <Icon name="search" size={20} />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder={t('Start your search here...')}
          aria-label={t('Search products')}
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="button" className="search__close" onClick={onClose} aria-label={t('Close search')}>
          <Icon name="close" size={24} stroke={1.4} />
        </button>
      </form>

      {found && found.term === term && (
        <div className="search__results" aria-live="polite">
          <div className="wrap">
            {found.items.length ? (
              <>
                <ul className="search__list">
                  {found.items.map(p => {
                    const reduced = p.salePercent > 0 && p.saleMinPrice > 0;
                    return (
                      <li key={p.id}>
                        <Link href={`/product/${p.slug}`} className="search__item" onClick={onClose}>
                          <span className="search__thumb">
                            <Image src={imageUrl(p.images[0])} alt="" width={120} height={120} sizes="64px" />
                          </span>
                          <span className="search__text">
                            <span className="search__cat">{p.categoryName}</span>
                            <span className="search__name">{p.title}</span>
                            <span className="search__price">
                              {reduced ? <><s><Money usd={p.minPrice} /></s> <Money usd={p.saleMinPrice} /></> : <Money usd={p.minPrice} />}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <Link href={all} className="search__all" onClick={onClose}>
                  {found.total === 1 ? t('See all 1 result') : t('See all {n} results', { n: found.total })}<Icon name="arrow" size={14} />
                </Link>
              </>
            ) : (
              <p className="search__none">{t('No products match “{term}”. Try another word, or', { term })} <Link href="/shop" onClick={onClose}>{t('browse the shop')}</Link>.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
