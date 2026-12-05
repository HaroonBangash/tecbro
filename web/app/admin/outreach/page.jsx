'use client';

import { useEffect, useState } from 'react';
import { useFlash } from '../../../components/admin/Flash';
import { api } from '../../../lib/admin';
import Overview from '../../../components/admin/outreach/Overview';
import Inbox from '../../../components/admin/outreach/Inbox';
import Leads from '../../../components/admin/outreach/Leads';
import Emails from '../../../components/admin/outreach/Emails';
import Kit from '../../../components/admin/outreach/Kit';
import OutreachSettings from '../../../components/admin/outreach/OutreachSettings';

/**
 * Outreach: pitching Tecbro to businesses -- the list of businesses, the
 * emails (written from the sales kit, approved here, sent a few a day from
 * the shop's mailbox) and their replies. The server side is server/src/outreach.
 *
 * The tab is kept in the address (#leads ...), so going back from a
 * business's page lands on the same tab.
 */
const TABS = [
  ['overview', 'Overview'],
  ['inbox', 'Inbox'],
  ['leads', 'Businesses'],
  ['emails', 'Emails'],
  ['kit', 'Sales kit'],
  ['settings', 'Settings'],
];

export default function OutreachPage() {
  const [tab, setTab] = useState('overview');
  const [flashNode, say] = useFlash();
  const [unread, setUnread] = useState(0);

  // the Inbox tab shows how many emails are unread
  useEffect(() => { api.outreach.inboxUnread().then(r => setUnread(r.total)).catch(() => {}); }, []);

  useEffect(() => {
    const read = () => {
      const t = window.location.hash.replace('#', '').split('?')[0];
      if (TABS.some(([k]) => k === t)) setTab(t);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const go = t => {
    setTab(t);
    history.replaceState(null, '', `#${t}`);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Outreach</h1>
          <p className="adm-muted">
            Pitch Tecbro to businesses: import them, approve the emails, and the shop&apos;s mailbox sends them a few a
            day, with follow-ups, until each one replies.
          </p>
        </div>
      </div>

      <div className="adm-row adm-tabs" role="tablist" aria-label="Outreach sections">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
                  className={`adm-btn ${tab === key ? '' : 'adm-btn--ghost'}`} onClick={() => go(key)}>
            {label}{key === 'inbox' && unread > 0 && <span className="ib-count">{unread}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && <Overview go={go} say={say} />}
      {tab === 'inbox' && <Inbox go={go} say={say} onUnread={setUnread} />}
      {tab === 'leads' && <Leads go={go} say={say} />}
      {tab === 'emails' && <Emails go={go} say={say} />}
      {tab === 'kit' && <Kit say={say} />}
      {tab === 'settings' && <OutreachSettings say={say} />}
    </>
  );
}
