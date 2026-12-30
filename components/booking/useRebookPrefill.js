'use client'

import { useCallback, useEffect, useState } from 'react';

// Reads a re-booking token from the URL fragment (#r=…), removes it from the
// address bar and hands the customer's saved contact details to `onPrefill`.
export function useRebookPrefill(onPrefill) {
  const [status, setStatus] = useState(null); // null | 'prefilled' | 'invalid'
  const [name, setName]     = useState('');

  useEffect(() => {
    const load = async () => {
      const token = new URLSearchParams(window.location.hash.slice(1)).get('r');
      if (!token) return;
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      try {
        const res = await fetch('/api/rebook/prefill', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ token }),
        });
        if (!res.ok) throw new Error('invalid link');
        const { customer } = await res.json();
        // PhoneInput only accepts E.164; anything else is left for the customer to retype.
        const phone = customer.phone.replace(/[\s().-]/g, '');
        onPrefill({ ...customer, phone: /^\+\d{6,15}$/.test(phone) ? phone : '' });
        setName(customer.firstName);
        setStatus('prefilled');
      } catch {
        setStatus('invalid');
      }
    };

    load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = useCallback(() => { setStatus(null); setName(''); }, []);
  return { status, name, reset };
}
