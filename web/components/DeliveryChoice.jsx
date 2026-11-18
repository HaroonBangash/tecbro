'use client';

import { useT } from '../lib/i18n/client';
import { useCurrency } from '../lib/currency';

/* "$10" rather than "$10.00" for a whole amount, in any currency */
export function useShortMoney() {
  const { format } = useCurrency();
  return n => format(n).replace(/([.,])00(?!\d)/, '');
}

/**
 * Regular or urgent delivery, as two cards. On the product page it is the
 * choice for that product; at checkout, for the whole order (`urgent` is null
 * there when only some lines are urgent, and neither card is ticked).
 * The amounts come from the shop's rules (lib/shipping.js); the server works
 * out what is actually charged.
 */
export default function DeliveryChoice({ rules, urgent, onChange, name = 'delivery', className = '', regularText, urgentText }) {
  const t = useT();
  const format = useShortMoney();
  const regular = !rules.standard
    ? t('Free')
    : rules.freeThreshold
      ? t('{cost}, free on orders of {amount} or more', { cost: format(rules.standard), amount: format(rules.freeThreshold) })
      : format(rules.standard);

  return (
    <div className={`delivery ${className}`.trim()} role="radiogroup" aria-label={t('Delivery')}>
      <label className="shipping-option">
        <input type="radio" name={name} checked={urgent === false} onChange={() => onChange(false)} />
        <span>
          <b>{t('Regular delivery')}</b>
          <span>{t('5 to 7 business days')} · {regularText ?? regular}</span>
        </span>
      </label>
      <label className="shipping-option">
        <input type="radio" name={name} checked={urgent === true} onChange={() => onChange(true)} />
        <span>
          <b>{t('Urgent delivery')}</b>
          <span>{t('Within 2 business days')} · {urgentText ?? t('+{amount} per item', { amount: format(rules.urgentPerItem) })}</span>
        </span>
      </label>
    </div>
  );
}

/** urgent delivery for one basket line (none for a made-to-measure one) */
export function UrgentToggle({ item, rules, onChange, className = '' }) {
  const t = useT();
  const format = useShortMoney();
  if (item.custom || !rules) return null;
  return (
    <label className={`urgent-toggle ${className}`.trim()}>
      <input type="checkbox" checked={!!item.urgent} onChange={e => onChange(item.key, e.target.checked)} />
      <span>
        {t('Urgent delivery, within 2 business days')}
        {' '}<span className="urgent-toggle__cost">(+{format(rules.urgentPerItem)} {t('each')})</span>
      </span>
    </label>
  );
}
