'use client'
import React from 'react';
import { Copy, Check, Send, CheckCircle2, Loader2 } from 'lucide-react';

const money = (n) => `$${parseFloat(n || 0).toFixed(2)}`;

// One card per payment. Each card is independent: pick who it goes to,
// (one or several people), then "Send by email" or "Copy link".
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
    Object.fromEntries(items.map(it => [it.id, [it.defaultSlot]])));  // id -> array of slots
  const [busy, setBusy]   = React.useState({});   // id -> 'send' | 'copy'
  const [flash, setFlash] = React.useState({});   // id -> 'sent' | 'copied'

  const [logs, setLogs] = React.useState([]);
  const [shares, setShares] = React.useState([]);   // split payments: one row per person
  const sharesOf = (it) => shares.filter(sh => sh.pay_type === it.type).sort((a, b) => a.slot - b.slot);
  const nameOfSlot = (slot) => (people.find(p => p.slot === slot) || {}).name || `Rider ${slot + 1}`;
  const loadLogs = React.useCallback(async () => {
    try {
      const r = await fetch(`/api/pay/send-payment-mail?bookingId=${booking.id}`);
      if (r.ok) {
        const d = await r.json();
        setLogs(d.logs || []);
        setShares(d.shares || []);
      }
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

  const peopleOf = (it) => people.filter(p => (recipients[it.id] || []).includes(p.slot));
  const toggleRecipient = (id, slot) => setRecipients(r => {
    const cur = r[id] || [];
    return { ...r, [id]: cur.includes(slot) ? cur.filter(x => x !== slot) : [...cur, slot] };
  });
  const everyone = people.filter(p => p.email).map(p => p.slot);
  const setAll = (id) => setRecipients(r => ({ ...r, [id]: everyone }));
  const setOnlyBooker = (id) => setRecipients(r => ({ ...r, [id]: [0] }));
  const toLinks = (it) => (recipients[it.id] || []).map(slot => ({ type: it.type, index: it.index, recipient: slot }));

  const selectedItems = items.filter(it => selected.includes(it.id) && !it.done);
  const byPerson = new Map();
  for (const it of selectedItems) {
    for (const p of peopleOf(it)) {
      if (!byPerson.has(p.slot)) byPerson.set(p.slot, { person: p, items: [] });
      byPerson.get(p.slot).items.push(it);
    }
  }
  const missingEmail = [...byPerson.values()].some(g => !g.person.email);
  const noRecipient  = selectedItems.some(it => (recipients[it.id] || []).length === 0);

  const sendSelected = async () => {
    if (!selectedItems.length || missingEmail || noRecipient) return;
    const already = selectedItems.filter(it => logOf(it) && logOf(it).via === 'email');
    if (already.length && !window.confirm(`Already emailed: ${already.map(i => i.title).join(', ')}.\nSend again?`)) return;
    setBulkBusy(true);
    try {
      const res = await fetch('/api/pay/send-payment-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          links: selectedItems.flatMap(toLinks),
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

  const call = async (links, sendEmail) => {
    const res = await fetch('/api/pay/send-payment-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: booking.id, links, ...(sendEmail ? {} : { sendEmail: false }) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };

  const act = async (it, mode) => {
    const targets = peopleOf(it);
    if (targets.length === 0) { notify('Pick at least one person', 'error'); return; }
    const noMail = targets.find(p => !p.email);
    if (mode === 'send' && noMail) { notify(`${noMail.name} has no email`, 'error'); return; }
    setBusy(b => ({ ...b, [it.id]: mode }));
    try {
      const data = await call(mode === 'send' ? toLinks(it) : [toLinks(it)[0]], mode === 'send');
      loadLogs();
      if (mode === 'copy') await navigator.clipboard.writeText(data.links[0].url);
      notify(mode === 'send' ? `Email sent to ${targets.map(p => p.name).join(', ')}` : 'Link copied');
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
          const targets = peopleOf(it);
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

              {!it.done && sharesOf(it).length > 0 && (
                <ul className="mt-2 border border-gray-200 divide-y divide-gray-100 text-xs">
                  {sharesOf(it).map(sh => (
                    <li key={sh.slot} className="flex items-center justify-between px-2 py-1">
                      <span className="text-gray-800">{nameOfSlot(sh.slot)}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900">${parseFloat(sh.amount).toFixed(2)}</span>
                        {sh.status === 'paid'
                          ? <span className="text-green-700 font-semibold">✓ Paid</span>
                          : <span className="text-amber-700">Waiting</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {!it.done && targets.length > 1 && it.type !== 'auth' && (
                <p className="mt-2 text-[11px] text-gray-600">
                  Split equally: about ${(parseFloat(String(it.amount).replace(/[$,]/g, '')) / targets.length).toFixed(2)} each for {targets.length} people.
                </p>
              )}

              {!it.done && logOf(it) && (
                <p className="mt-2 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1">
                  {logOf(it).via === 'email' ? '✉ Sent to ' : '🔗 Link copied for '}
                  {logOf(it).recipient_name || logOf(it).recipient_email} · {fmt(logOf(it).sent_at)}
                </p>
              )}

              {!it.done && (
                <div className="mt-3 space-y-2">
                  <fieldset>
                    <legend className="flex items-center justify-between w-full text-[11px] font-semibold text-gray-600 mb-1">
                      <span>Send to</span>
                      {people.length > 1 && (
                        <span className="flex gap-3 font-medium">
                          <button type="button" onClick={() => setAll(it.id)} className="text-blue-700 hover:underline">Everyone</button>
                          <button type="button" onClick={() => setOnlyBooker(it.id)} className="text-gray-500 hover:underline">Booker only</button>
                        </span>
                      )}
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {people.map(p => {
                        const on = (recipients[it.id] || []).includes(p.slot);
                        return (
                          <label
                            key={p.slot}
                            title={p.email || 'No email on file'}
                            className={'inline-flex items-center gap-1.5 min-h-[36px] px-2.5 border text-xs select-none transition ' +
                              (!p.email ? 'opacity-40 cursor-not-allowed border-gray-200 text-gray-500'
                                : on ? 'cursor-pointer bg-yellow-100 border-yellow-500 text-gray-900 font-semibold'
                                : 'cursor-pointer border-gray-300 text-gray-700 hover:border-yellow-500')}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={on}
                              disabled={!p.email}
                              onChange={() => toggleRecipient(it.id, p.slot)}
                            />
                            {on ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <span className="w-3.5" />}
                            <span>{p.name}</span>
                            <span className="text-[10px] text-gray-500">{p.main ? 'booker' : `rider ${p.slot + 1}`}{p.email ? '' : ' · no email'}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => act(it, 'send')}
                      disabled={!!b || targets.length === 0}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] bg-accent hover:bg-yellow-500 text-black font-bold text-xs uppercase tracking-wide transition disabled:opacity-50"
                    >
                      {b === 'send' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        : flash[it.id] === 'sent' ? <Check className="w-4 h-4" aria-hidden="true" />
                        : <Send className="w-4 h-4" aria-hidden="true" />}
                      {b === 'send' ? 'Sending…' : flash[it.id] === 'sent' ? 'Sent' : targets.length > 1 ? `Send by email to ${targets.length}` : 'Send by email'}
                    </button>
                    <button
                      type="button"
                      onClick={() => act(it, 'copy')}
                      disabled={!!b || targets.length !== 1}
                      title={targets.length !== 1 ? 'Select exactly one person to copy their link' : 'Copy the link without sending an email'}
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
            disabled={bulkBusy || missingEmail || noRecipient}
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
