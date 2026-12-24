'use client'
import React from 'react';
import { Copy, Check, Send, CheckCircle2, Loader2 } from 'lucide-react';

const money = (n) => `$${parseFloat(n || 0).toFixed(2)}`;

// One card per payment. Each card is independent: pick who it goes to,
// then "Send by email" or "Copy link". No multi-select, no hidden rules.
export default function PaymentMailGenerator({ booking, onSent, notify, role }) {
  const isCoronado = role === 'coronado';
  const bikeCount  = booking.bike_quantity || 1;
  const authCount  = booking.auth_count || 0;
  const balDone    = booking.balance_status === 'captured';
  const initDone   = booking.webhook_received && booking.payment_status === 'paid';
  const total      = parseFloat(booking.total_price || 0);
  const down       = parseFloat(booking.down_payment || 0);

  // slot 0 = main booker, slot i = rider i+1 (booking_riders.rider_index = i+1)
  const people = [
    { slot: 0, name: `${booking.first_name || ''} ${booking.last_name || ''}`.trim() || 'Main booker', email: booking.email, main: true },
    ...(booking.booking_riders || [])
      .slice().sort((a, b) => a.rider_index - b.rider_index)
      .map(r => ({ slot: r.rider_index - 1, name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || `Rider ${r.rider_index}`, email: r.email })),
  ];

  // Build the list of payments
  const items = [];
  if (!initDone && !balDone) {
    items.push({ id: 'full', type: 'full', index: 0, title: 'Full payment', amount: money(total),
      hint: 'Pays everything in one go (replaces the 50% + balance)', defaultSlot: 0 });
  }
  if (!initDone) {
    items.push({ id: 'initial', type: 'initial', index: 0, title: 'Initial payment (50%)', amount: money(down),
      hint: 'Confirms the booking', defaultSlot: 0 });
  }
  items.push({ id: 'balance', type: 'balance', index: 0, title: 'Remaining balance', amount: money(total - down),
    hint: 'Final payment', done: balDone, defaultSlot: 0 });
  if (!isCoronado) {
    for (let i = 0; i < bikeCount; i++) {
      const hasEmail = people.some(p => p.slot === i && p.email);
      items.push({
        id: `auth_${i}`, type: 'auth', index: i,
        title: bikeCount > 1 ? `Security deposit — Bike ${i + 1}` : 'Security deposit',
        amount: '$1,000', hint: 'Card hold only, not charged unless damage',
        done: authCount > i, defaultSlot: hasEmail ? i : 0,
      });
    }
  }

  const [recipients, setRecipients] = React.useState(() =>
    Object.fromEntries(items.map(it => [it.id, it.defaultSlot])));
  const [busy, setBusy]   = React.useState({});   // id -> 'send' | 'copy'
  const [flash, setFlash] = React.useState({});   // id -> 'sent' | 'copied'

  const [logs, setLogs] = React.useState([]);
  const loadLogs = React.useCallback(async () => {
    try {
      const r = await fetch(`/api/pay/send-payment-mail?bookingId=${booking.id}`);
      if (r.ok) setLogs((await r.json()).logs || []);
    } catch {}
  }, [booking.id]);
  React.useEffect(() => { loadLogs(); }, [loadLogs]);
  const logOf = (it) => logs.find(l => l.link_type === it.type && (l.link_index || 0) === it.index);
  const fmt = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' +
    new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  const [selected, setSelected]   = React.useState([]);
  const [bulkBusy, setBulkBusy]   = React.useState(false);

  // Full payment already covers initial + balance: picking one side unpicks the other.
  const toggle = (id) => setSelected(prev => {
    if (prev.includes(id)) return prev.filter(x => x !== id);
    let next = [...prev, id];
    if (id === 'full') next = next.filter(x => x !== 'initial' && x !== 'balance');
    if (id === 'initial' || id === 'balance') next = next.filter(x => x !== 'full');
    return next;
  });

  const personOf = (it) => people.find(p => p.slot === recipients[it.id]) || people[0];
  const selectedItems = items.filter(it => selected.includes(it.id) && !it.done);
  const byPerson = new Map();
  for (const it of selectedItems) {
    const p = personOf(it);
    if (!byPerson.has(p.slot)) byPerson.set(p.slot, { person: p, items: [] });
    byPerson.get(p.slot).items.push(it);
  }
  const missingEmail = [...byPerson.values()].some(g => !g.person.email);

  const sendSelected = async () => {
    if (!selectedItems.length || missingEmail) return;
    const already = selectedItems.filter(it => logOf(it) && logOf(it).via === 'email');
    if (already.length && !window.confirm(`Already emailed: ${already.map(i => i.title).join(', ')}.\nSend again?`)) return;
    setBulkBusy(true);
    try {
      const res = await fetch('/api/pay/send-payment-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          links: selectedItems.map(it => ({ type: it.type, index: it.index, recipient: recipients[it.id] })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      notify(`${byPerson.size} email${byPerson.size > 1 ? 's' : ''} sent`);
      setSelected([]);
      loadLogs();
      if (onSent) await onSent();
    } catch (e) {
      notify('Error: ' + e.message, 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const call = async (link, sendEmail) => {
    const res = await fetch('/api/pay/send-payment-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: booking.id, links: [link], ...(sendEmail ? {} : { sendEmail: false }) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };

  const act = async (it, mode) => {
    const person = people.find(p => p.slot === recipients[it.id]) || people[0];
    if (mode === 'send' && !person.email) { notify(`${person.name} has no email`, 'error'); return; }
    setBusy(b => ({ ...b, [it.id]: mode }));
    try {
      const link = { type: it.type, index: it.index, recipient: recipients[it.id] };
      const data = await call(link, mode === 'send');
      loadLogs();
      if (mode === 'copy') await navigator.clipboard.writeText(data.links[0].url);
      notify(mode === 'send' ? `Email sent to ${person.name} (${person.email})` : 'Link copied');
      setFlash(f => ({ ...f, [it.id]: mode === 'send' ? 'sent' : 'copied' }));
      setTimeout(() => setFlash(f => ({ ...f, [it.id]: null })), 3000);
      if (onSent) await onSent();
    } catch (e) {
      notify('Error: ' + e.message, 'error');
    } finally {
      setBusy(b => ({ ...b, [it.id]: null }));
    }
  };

  return (
    <div className="border border-gray-200 bg-gray-50 p-3">
      <p className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">Payment links</p>
      <p className="text-[11px] text-gray-500 mb-3">Tick several payments to send them together in one email, or use the buttons on a card to send just that one.</p>

      <div className="space-y-2">
        {items.map(it => {
          const person = people.find(p => p.slot === recipients[it.id]) || people[0];
          const b = busy[it.id];
          return (
            <div key={it.id} className={'bg-white border p-3 ' + (it.done ? 'border-green-200' : 'border-gray-200')}>
              <div className="flex items-start justify-between gap-2">
                <label className={'flex items-start gap-2 min-w-0 ' + (it.done ? '' : 'cursor-pointer')}>
                  {!it.done && (
                    <input
                      type="checkbox"
                      checked={selected.includes(it.id)}
                      onChange={() => toggle(it.id)}
                      aria-label={`Include ${it.title} in the email`}
                      className="w-5 h-5 mt-0.5 shrink-0 accent-yellow-400"
                    />
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{it.title}</span>
                    <span className="block text-[11px] text-gray-500">{it.hint}</span>
                  </span>
                </label>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-gray-900">{it.amount}</p>
                  {it.done && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-700">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Paid
                    </span>
                  )}
                </div>
              </div>

              {!it.done && logOf(it) && (
                <p className="mt-2 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1">
                  {logOf(it).via === 'email' ? '✉ Sent to ' : '🔗 Link copied for '}
                  {logOf(it).recipient_name || logOf(it).recipient_email} · {fmt(logOf(it).sent_at)}
                </p>
              )}

              {!it.done && (
                <div className="mt-3 space-y-2">
                  <div>
                    <label htmlFor={`rcpt-${it.id}`} className="block text-[11px] font-semibold text-gray-600 mb-1">Send to</label>
                    <select
                      id={`rcpt-${it.id}`}
                      value={recipients[it.id]}
                      onChange={e => setRecipients(r => ({ ...r, [it.id]: Number(e.target.value) }))}
                      className="w-full text-sm border border-gray-300 bg-white px-2 py-2 min-h-[40px]"
                    >
                      {people.map(p => (
                        <option key={p.slot} value={p.slot} disabled={!p.email}>
                          {p.name} ({p.main ? 'booker' : `rider ${p.slot + 1}`}){p.email ? '' : ' — no email'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => act(it, 'send')}
                      disabled={!!b || !person.email}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] bg-accent hover:bg-yellow-500 text-black font-bold text-xs uppercase tracking-wide transition disabled:opacity-50"
                    >
                      {b === 'send' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        : flash[it.id] === 'sent' ? <Check className="w-4 h-4" aria-hidden="true" />
                        : <Send className="w-4 h-4" aria-hidden="true" />}
                      {b === 'send' ? 'Sending…' : flash[it.id] === 'sent' ? 'Sent' : 'Send by email'}
                    </button>
                    <button
                      type="button"
                      onClick={() => act(it, 'copy')}
                      disabled={!!b}
                      title="Copy the link without sending an email"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 border border-gray-300 hover:border-yellow-500 text-gray-800 text-xs font-semibold transition disabled:opacity-50"
                    >
                      {b === 'copy' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        : flash[it.id] === 'copied' ? <Check className="w-4 h-4 text-green-600" aria-hidden="true" />
                        : <Copy className="w-4 h-4" aria-hidden="true" />}
                      {flash[it.id] === 'copied' ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {selectedItems.length > 0 && (
        <div className="mt-3 border-t border-gray-200 pt-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Ready to send</p>
          <ul className="space-y-1">
            {[...byPerson.values()].map(g => (
              <li key={g.person.slot} className="text-xs text-gray-800">
                <span className="font-semibold">{g.person.name}</span>
                <span className={g.person.email ? 'text-gray-500' : 'text-red-600'}> · {g.person.email || 'no email'}</span>
                <span className="block text-gray-600">1 email with: {g.items.map(i => i.title).join(', ')}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={sendSelected}
            disabled={bulkBusy || missingEmail}
            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] bg-accent hover:bg-yellow-500 text-black font-bold text-xs uppercase tracking-wide transition disabled:opacity-50"
          >
            {bulkBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
            {bulkBusy ? 'Sending…' : `Send ${byPerson.size} email${byPerson.size > 1 ? 's' : ''} (${selectedItems.length} link${selectedItems.length > 1 ? 's' : ''})`}
          </button>
        </div>
      )}
    </div>
  );
}
