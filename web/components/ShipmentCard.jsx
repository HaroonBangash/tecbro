'use client';

import { useState } from 'react';
import Icon from './Icon';
import { formatDate } from '../lib/format';
import { useT, useLocale } from '../lib/i18n/client';

/**
 * An order's shipment, as the customer sees it (Track your order, the order
 * page): the carrier, the tracking number with a Copy button, and a button to
 * the carrier's own tracking page, which has the live details. The shop types
 * these in (admin › Orders › Shipment; server/src/carriers.js).
 *
 * `compact` is the chat's smaller version.
 */
export default function ShipmentCard({ shipment, status, compact = false }) {
  const t = useT();
  const locale = useLocale();
  const [copied, setCopied] = useState(false);
  if (!shipment) return null;
  const { carrierName, number, url, shippedAt } = shipment;
  const delivered = status === 'delivered';
  const copy = async () => {
    try { await navigator.clipboard.writeText(number); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ }
  };
  return (
    <div className={`shipcard${compact ? ' shipcard--compact' : ''}`}>
      <p className="shipcard__head">
        <Icon name="truck" size={compact ? 16 : 20} />
        <span>
          {delivered ? t('Delivered by {carrier}', { carrier: carrierName }) : t('Shipped with {carrier}', { carrier: carrierName })}
          {shippedAt && !compact && <small>{t('Left our warehouse {date}', { date: formatDate(shippedAt, locale) })}</small>}
        </span>
      </p>
      {number && (
        <div className="shipcard__number">
          <span>{t('Tracking number')}</span>
          <code>{number}</code>
          <button type="button" className="shipcard__copy" onClick={copy} aria-live="polite">
            <Icon name={copied ? 'check' : 'copy'} size={14} />{copied ? t('Copied') : t('Copy')}
          </button>
        </div>
      )}
      {url && (
        <a className="btn shipcard__track" href={url} target="_blank" rel="noopener noreferrer">
          {t('Track on {carrier}', { carrier: carrierName })}<Icon name="arrow" size={16} />
        </a>
      )}
      {url && !delivered && !compact && (
        <p className="shipcard__note">{t('Opens the {carrier} website, which has the latest updates. A new tracking number can take up to 24 hours to show there.', { carrier: carrierName })}</p>
      )}
      {!url && !number && !delivered && (
        <p className="shipcard__note">{t('This courier has no online tracking. Reply to your shipping email if you need an update.')}</p>
      )}
    </div>
  );
}
