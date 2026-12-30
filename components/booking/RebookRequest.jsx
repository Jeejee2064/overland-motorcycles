'use client'

import React, { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Loader2, Mail } from 'lucide-react';

// "Already rode with us?" — asks for an email and has a re-booking link sent to it.
// `selection` (location, model, dates, bikes) is carried over into that link.
export default function RebookRequest({ selection, initialEmail = '' }) {
  const t = useTranslations('BookingPage');
  const locale = useLocale();
  const [open, setOpen]     = useState(false);
  const [email, setEmail]   = useState(initialEmail);
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('sending');
    try {
      const res = await fetch('/api/rebook/request', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email, locale, selection }),
      });
      setStatus(res.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-700 bg-gray-800/40 p-4 text-center">
      {!open ? (
        <button type="button" onClick={() => { setEmail(initialEmail); setOpen(true); }}
          className="text-sm font-bold text-yellow-400 hover:text-yellow-300 underline underline-offset-4">
          {t('rebookPrompt')}
        </button>
      ) : status === 'sent' ? (
        <p role="status" className="text-sm text-green-400">{t('rebookSent')}</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor="rebook-email" className="block text-sm text-gray-300 mb-2">{t('rebookHelp')}</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input id="rebook-email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="john@example.com"
              className="flex-1 px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base" />
            <button type="submit" disabled={status === 'sending'}
              className="px-5 py-3 rounded-xl bg-yellow-400 text-gray-900 font-black flex items-center justify-center gap-2 disabled:opacity-60">
              {status === 'sending' ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}
              {t('rebookSend')}
            </button>
          </div>
          {status === 'error' && <p role="alert" className="mt-2 text-sm text-red-400">{t('rebookError')}</p>}
        </form>
      )}
    </div>
  );
}
