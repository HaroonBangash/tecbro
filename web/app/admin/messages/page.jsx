'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { formatDate } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

export default function AdminMessages() {
  const [messages, setMessages] = useState(null);
  const [subscribers, setSubscribers] = useState([]);
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  useEffect(() => {
    api.messages().then(setMessages).catch(err => setError(err.message));
    api.subscribers().then(setSubscribers).catch(() => {});
  }, []);

  async function toggle(message) {
    try {
      await api.setMessageHandled(message.id, !message.handled);
      setMessages(list => list.map(m => (m.id === message.id ? { ...m, handled: m.handled ? 0 : 1 } : m)));
    } catch (err) {
      say(err.message, true);
    }
  }

  function exportSubscribers() {
    const csv = ['email,signed_up', ...subscribers.map(s => `${s.email},${s.created_at}`)].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'tecbro-subscribers.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <div className="notice notice--error">{error}</div>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Messages</h1>
          <p className="adm-muted">
            {messages ? `${messages.filter(m => !m.handled).length} unread of ${messages.length}` : 'Loading…'}
          </p>
        </div>
      </div>

      <div className="adm-panel">
        <h2>Contact form</h2>
        {!messages ? <p className="adm-muted">Loading…</p> : !messages.length ? (
          <p className="adm-empty">Nothing yet. Messages sent from the contact page land here.</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>From</th><th>Subject</th><th>Message</th><th>Received</th><th></th></tr></thead>
              <tbody>
                {messages.map(m => (
                  <tr key={m.id} style={{ opacity: m.handled ? 0.55 : 1 }}>
                    <td>
                      <strong>{m.name}</strong>
                      <div className="adm-muted"><a href={`mailto:${m.email}`}>{m.email}</a></div>
                    </td>
                    <td>{m.subject || '—'}</td>
                    <td style={{ maxWidth: 420, whiteSpace: 'pre-wrap' }}>
                      {m.body}
                      {/* a bulk enquiry's file: downloads, signed-in only */}
                      {m.attachment && (
                        <div style={{ marginTop: 10, whiteSpace: 'normal' }}>
                          <a className="adm-btn adm-btn--ghost" href={`/api/admin/messages/${m.id}/attachment`} download>
                            Download attachment: {m.attachment_name || m.attachment}
                          </a>
                        </div>
                      )}
                    </td>
                    <td className="adm-muted">{formatDate(m.created_at)}</td>
                    <td>
                      <button type="button" className="adm-btn adm-btn--ghost" onClick={() => toggle(m)}>
                        {m.handled ? 'Mark unread' : 'Mark done'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="adm-panel">
        <div className="adm-row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Newsletter ({subscribers.length})</h2>
          {!!subscribers.length && (
            <button type="button" className="adm-btn adm-btn--ghost" onClick={exportSubscribers}>Export CSV</button>
          )}
        </div>
        {!subscribers.length ? (
          <p className="adm-empty">No signups yet.</p>
        ) : (
          <div className="adm-scroll" style={{ marginTop: 14 }}>
            <table className="adm-table">
              <thead><tr><th>Email</th><th>Signed up</th></tr></thead>
              <tbody>
                {subscribers.map(s => (
                  <tr key={s.email}>
                    <td>{s.email}</td>
                    <td className="adm-muted">{formatDate(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
