'use client'
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Search, X, Loader2, AlertTriangle, UserRound } from 'lucide-react';
import { buildCustomers, filterCustomers } from '@/lib/customers';

const fmtMonth = (d) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';

export const initials = (c) =>
  ((c.first_name?.[0] || '') + (c.last_name?.[0] || '')).toUpperCase() || <UserRound size={16} />;

// Searchable list of past customers. Arrow keys move, Enter picks.
export default function CustomerPicker({ onSelect }) {
  const [customers, setCustomers] = useState(null);
  const [failed, setFailed]       = useState(false);
  const [query, setQuery]         = useState('');
  const [active, setActive]       = useState(0);
  const listRef  = useRef(null);
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch('/api/admin/bookings');
      if (!res.ok) throw new Error();
      const data = await res.json();
      setCustomers(buildCustomers(data.bookings));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const results = useMemo(() => filterCustomers(customers || [], query), [customers, query]);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e) => {
    // Ctrl/Cmd + Enter is the form's save shortcut: let it through.
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (results[active]) onSelect(results[active]);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => Math.min(Math.max(i + step, 0), Math.max(results.length - 1, 0)));
    } else if (e.key === 'Escape') {
      setQuery(''); setActive(0);
    }
  };

  if (failed) {
    return (
      <div role="alert" className="p-4 bg-red-50 border border-red-200 text-sm text-red-800 flex flex-wrap items-center gap-3">
        <AlertTriangle size={18} className="shrink-0" /> Could not load the customer list.
        <button type="button" onClick={load} className="ml-auto min-h-[44px] px-4 border border-red-300 font-bold uppercase hover:bg-red-100">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor="nb-customer-search" className="block text-xs font-bold text-gray-600 mb-1.5">
        Search by name, email or phone
      </label>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input ref={inputRef} id="nb-customer-search" autoFocus type="text" autoComplete="off" value={query}
          role="combobox" aria-expanded="true" aria-controls="nb-customer-list" aria-autocomplete="list"
          aria-activedescendant={results[active] ? `nb-customer-${results[active].id}` : undefined}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKeyDown}
          placeholder="Start typing…"
          className="w-full pl-10 pr-12 py-3 bg-white border border-gray-300 text-gray-900 text-base sm:text-sm placeholder:text-gray-400 focus:border-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60" />
        {query && (
          <button type="button" aria-label="Clear search"
            onClick={() => { setQuery(''); setActive(0); inputRef.current?.focus(); }}
            className="absolute right-0 top-0 h-full w-11 flex items-center justify-center text-gray-500 hover:text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400">
            <X size={16} />
          </button>
        )}
      </div>

      <p className="text-xs text-gray-500 mt-2 mb-1.5" aria-live="polite">
        {customers ? `${results.length} customer${results.length !== 1 ? 's' : ''}` : 'Loading customers…'}
      </p>

      {!customers ? (
        <div className="h-72 border border-gray-200 flex items-center justify-center">
          <Loader2 size={22} className="animate-spin text-gray-400" aria-hidden="true" />
        </div>
      ) : (
        <>
          <ul ref={listRef} id="nb-customer-list" role="listbox" aria-label="Past customers"
            className={'overflow-y-auto border border-gray-200 divide-y divide-gray-100 ' + (results.length ? 'h-72' : 'hidden')}>
            {results.map((c, i) => (
              <li key={c.id} id={`nb-customer-${c.id}`} role="option" aria-selected={i === active}
                onClick={() => onSelect(c)} onMouseMove={() => setActive(i)}
                className={'flex items-center gap-3 px-3 py-2.5 min-h-[56px] cursor-pointer border-l-4 ' +
                  (i === active ? 'border-yellow-400 bg-yellow-50' : 'border-transparent')}>
                <span aria-hidden="true" className="w-9 h-9 shrink-0 flex items-center justify-center bg-gray-900 text-yellow-400 text-xs font-bold">
                  {initials(c)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-900 truncate">{c.name}</span>
                  <span className="block text-xs text-gray-500 truncate">{[c.email, c.phone].filter(Boolean).join(' · ') || 'No contact details'}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-gray-500">
                  <span className="block font-semibold text-gray-700">{c.rentals} rental{c.rentals !== 1 ? 's' : ''}</span>
                  <span className="block">{fmtMonth(c.lastRental)}</span>
                </span>
              </li>
            ))}
          </ul>
          {results.length === 0 && (
            <div className="h-72 border border-gray-200 flex flex-col items-center justify-center text-center px-6">
              <p className="text-sm font-bold text-gray-900">
                {customers.length === 0 ? 'No past customers yet' : `Nobody matches “${query}”`}
              </p>
              <p className="text-sm text-gray-500 mt-1">Check the spelling, or choose “New customer” above.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
