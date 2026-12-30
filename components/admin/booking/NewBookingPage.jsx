'use client'
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Lock, CheckCircle2, Minus, Plus, Pencil, RotateCcw,
  MapPin, AlertTriangle, Check, Loader2, UserPlus, Users,
} from 'lucide-react';
import { DEFAULT_PRICING, fetchPricingData, tiersForRental, computeRentalPrice } from '@/lib/pricing';
import CustomerPicker, { initials } from '@/components/admin/booking/CustomerPicker';

const BACK_HREF = '/admin/ok?tab=bookings';

const LOCATIONS = [
  { value: 'Panama City',    models: ['Himalayan', 'CFMoto700'] },
  { value: 'Playa Coronado', models: ['Himalayan'] },
];
const MODELS = [
  { value: 'Himalayan', label: 'Royal Enfield Himalayan 450', short: 'Himalayan', maxBikes: 6 },
  { value: 'CFMoto700', label: 'CF Moto 700 CL-X',            short: 'CF Moto 700', maxBikes: 1 },
];

const inputCls =
  'w-full px-3 py-2.5 bg-white border border-gray-300 text-gray-900 text-sm placeholder:text-gray-400 ' +
  'focus:border-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 aria-[invalid=true]:border-red-500';

const money = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const daysBetween = (start, end) => {
  if (!start || !end) return 0;
  const d = Math.round((new Date(end) - new Date(start)) / 86400000) + 1;
  return d > 0 ? d : 0;
};

const fmtDate = (d) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';

function Card({ title, hint, children }) {
  return (
    <section className="bg-white border border-gray-200 border-t-2 border-t-accent p-5">
      <div className="mb-4">
        <h2 className="font-heading text-sm font-bold uppercase tracking-widest text-gray-900">{title}</h2>
        {hint && <p className="text-sm text-gray-500 mt-1">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, htmlFor, required, error, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-xs font-bold text-gray-600 mb-1.5">
        {label}{required && <span className="text-red-500"> *</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-600 mt-1" role="alert">{error}</p>}
    </div>
  );
}

const NO_CUSTOMER = { first_name: '', last_name: '', email: '', phone: '', country: '' };

const EMPTY = {
  type: 'confirmed',           // 'confirmed' | 'hold'
  first_name: '', last_name: '', email: '', phone: '', country: '',
  pickup_location: 'Panama City',
  motorcycle_model: 'Himalayan',
  bike_quantity: 1,
  start_date: '', end_date: '',
  special_requests: '', important_note: false,
  hear_about_us: 'walk-in',
  paid_initial: false, auth_done: false, balance_done: false,
};

export default function NewBookingPage({ role }) {
  const router = useRouter();
  const isCoronado = role === 'coronado';

  const [form, setForm] = useState({ ...EMPTY, pickup_location: isCoronado ? 'Playa Coronado' : 'Panama City' });
  const [riders, setRiders] = useState([]);
  const [customerMode, setCustomerMode] = useState(null); // null | 'new' | 'existing'
  const [selected, setSelected] = useState(null);         // past customer picked from the list
  // Price overrides: null = follow the auto-calculated value.
  const [override, setOverride] = useState({ total: null, down: null, deposit: null });
  const [showPrice, setShowPrice] = useState(false);
  const [pricing, setPricing] = useState({ pricing: DEFAULT_PRICING, periods: [] });
  const [availability, setAvailability] = useState(null); // { available, atLocation, total } | 'loading' | null
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [created, setCreated] = useState(null);
  const dirty = useRef(false);

  const set = (patch) => { dirty.current = true; setForm((f) => ({ ...f, ...patch })); };

  useEffect(() => { fetchPricingData().then(setPricing); }, []);

  // Warn before losing a half-filled form (the old modal vanished on any outside click).
  useEffect(() => {
    const handler = (e) => { if (dirty.current && !created) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [created]);

  const model = MODELS.find((m) => m.value === form.motorcycle_model) || MODELS[0];
  const location = LOCATIONS.find((l) => l.value === form.pickup_location) || LOCATIONS[0];
  const qty = model.value === 'CFMoto700' ? 1 : form.bike_quantity;
  const days = daysBetween(form.start_date, form.end_date);

  // Changing the answer never leaves the previous customer's details behind.
  const chooseMode = (mode) => {
    if (mode === customerMode) return;
    if (selected) set(NO_CUSTOMER);
    setSelected(null);
    setCustomerMode(mode);
  };
  const selectCustomer = (c) => {
    setSelected(c);
    set(Object.fromEntries(Object.keys(NO_CUSTOMER).map((k) => [k, c[k]])));
  };
  const changeCustomer = () => { setSelected(null); set(NO_CUSTOMER); };
  const showFields = customerMode === 'new' || !!selected;

  const handleLocation = (value) => {
    const cfg = LOCATIONS.find((l) => l.value === value);
    set({
      pickup_location: value,
      motorcycle_model: cfg.models.includes(form.motorcycle_model) ? form.motorcycle_model : 'Himalayan',
    });
  };
  const handleModel = (value) => set({ motorcycle_model: value, bike_quantity: value === 'CFMoto700' ? 1 : form.bike_quantity });

  const handleStart = (value) => {
    // Keep the range valid and save a click: end follows start until the user picks one.
    const patch = { start_date: value };
    if (!form.end_date || form.end_date < value) patch.end_date = value;
    set(patch);
  };

  // ── Pricing (derived, no effects) ──
  const perBike = useMemo(
    () => computeRentalPrice(tiersForRental(pricing.pricing, pricing.periods, model.value, form.start_date), days),
    [pricing, model.value, form.start_date, days]
  );
  const auto = {
    total:   perBike * qty,
    down:    Math.round(perBike * qty * 100 / 2) / 100,
    deposit: 1000 * qty,
  };
  const total   = override.total   ?? auto.total;
  const down    = override.down    ?? (override.total != null ? Math.round(total * 100 / 2) / 100 : auto.down);
  const deposit = override.deposit ?? auto.deposit;
  const isOverridden = override.total != null || override.down != null || override.deposit != null;
  const balance = Math.max(0, total - down);

  // ── Live availability ──
  useEffect(() => {
    if (!form.start_date || !form.end_date || form.end_date < form.start_date) { setAvailability(null); return; }
    setAvailability('loading');
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          start_date: form.start_date, end_date: form.end_date,
          model: form.motorcycle_model, location: form.pickup_location,
        });
        const res = await fetch('/api/admin/availability?' + qs, { signal: ctrl.signal });
        if (!res.ok) throw new Error();
        setAvailability(await res.json());
      } catch (e) {
        if (e.name !== 'AbortError') setAvailability(null);
      }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [form.start_date, form.end_date, form.motorcycle_model, form.pickup_location]);

  const availCount = availability && availability !== 'loading' ? availability.available : null;
  const notEnough = availCount != null && availCount < qty;

  // ── Validation (shown only after the first save attempt) ──
  const errors = {};
  if (!form.first_name.trim() && !form.last_name.trim()) {
    errors.name = !customerMode ? 'Choose a new or a returning customer.'
      : customerMode === 'existing' && !selected ? 'Pick a customer from the list.'
      : 'Enter at least a name so you can find this booking later.';
  }
  if (!form.start_date) errors.start = 'Pick a start date.';
  if (!form.end_date) errors.end = 'Pick an end date.';
  else if (form.start_date && form.end_date < form.start_date) errors.end = 'End date must be on or after the start date.';
  if (notEnough) errors.bikes = `Only ${availCount} ${model.short} available for these dates.`;
  const hasErrors = Object.keys(errors).length > 0;
  const show = (k) => (submitted ? errors[k] : undefined);

  const missingContact = [!form.email.trim() && 'email', !form.phone.trim() && 'phone'].filter(Boolean);

  const riderSlots = Array.from({ length: Math.max(0, qty - 1) }, (_, i) => riders[i] || { first_name: '', last_name: '', email: '', phone: '' });
  const setRider = (i, patch) => {
    dirty.current = true;
    setRiders(riderSlots.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };

  const isHold = form.type === 'hold';

  const submit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSubmitted(true);
    setServerError('');
    if (hasErrors) {
      const nameId = showFields ? 'nb-first' : customerMode ? 'nb-customer-search' : 'nb-mode-new';
      const id = errors.name ? nameId : errors.start ? 'nb-start' : errors.end ? 'nb-end' : 'nb-bikes';
      document.getElementById(id)?.focus();
      return;
    }
    setSaving(true);
    try {
      const paid = !isHold && form.balance_done;
      const newBooking = {
        first_name: form.first_name, last_name: form.last_name,
        email: form.email, phone: form.phone, country: form.country,
        start_date: form.start_date, end_date: form.end_date,
        bike_quantity: qty, motorcycle_model: form.motorcycle_model, pickup_location: form.pickup_location,
        total_price: total, down_payment: down, deposit,
        special_requests: form.special_requests, important_note: form.important_note,
        hear_about_us: form.hear_about_us,
        status: isHold ? 'pending' : 'confirmed',
        payment_status: !isHold && form.paid_initial ? 'paid' : isHold ? 'pending' : 'confirmed',
        auth_status: !isHold && form.auth_done ? 'authorized' : null,
        auth_count: !isHold && form.auth_done ? qty : 0,
        balance_status: !isHold && form.balance_done ? 'captured' : null,
        paid,
      };
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newBooking, riders: riderSlots }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the booking.');
      dirty.current = false;
      setCreated(data.booking);
    } catch (err) {
      setServerError(err.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  // Ctrl/Cmd + Enter saves from anywhere in the form.
  // A plain Enter in a text field must not save by accident.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    if (e.ctrlKey || e.metaKey) submit(e);
    else if (e.target.tagName === 'INPUT') e.preventDefault();
  };

  const reset = () => {
    dirty.current = false;
    setForm({ ...EMPTY, pickup_location: isCoronado ? 'Playa Coronado' : 'Panama City' });
    setCustomerMode(null); setSelected(null);
    setRiders([]); setOverride({ total: null, down: null, deposit: null });
    setSubmitted(false); setServerError(''); setCreated(null);
    window.scrollTo({ top: 0 });
  };

  const fullName = [form.first_name, form.last_name].map((s) => s.trim()).filter(Boolean).join(' ');

  // ── Success screen ──
  if (created) {
    const wasHold = created.status === 'pending';
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white border border-gray-200 border-t-2 border-t-accent max-w-md w-full p-8 text-center">
          <div className={'mx-auto w-14 h-14 flex items-center justify-center mb-4 ' + (wasHold ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700')}>
            {wasHold ? <Lock size={26} /> : <CheckCircle2 size={26} />}
          </div>
          <h1 className="font-heading text-xl font-bold uppercase text-gray-900">
            {wasHold ? 'Bikes on hold' : 'Booking created'}
          </h1>
          <p className="text-gray-600 mt-2 text-sm">
            {created.first_name} {created.last_name} · {created.bike_quantity} × {MODELS.find((m) => m.value === created.motorcycle_model)?.short}
            <br />{fmtDate(created.start_date)} → {fmtDate(created.end_date)}
          </p>
          {wasHold && (
            <p className="text-sm text-gray-500 mt-3">
              These bikes are blocked on the website and the calendar. Open the booking to add contact details and confirm it when the customer does.
            </p>
          )}
          <div className="mt-6 grid gap-2">
            <Link href={`/admin/ok/bookings/${created.id}`} className="py-3 bg-accent text-black font-bold uppercase text-sm hover:bg-yellow-500 transition">
              Open booking
            </Link>
            <button onClick={reset} className="py-3 border border-gray-300 text-gray-800 font-bold uppercase text-sm hover:bg-gray-50 transition">
              Add another
            </button>
            <Link href={BACK_HREF} className="py-2 text-sm text-gray-500 hover:text-gray-900">Back to bookings</Link>
          </div>
        </div>
      </div>
    );
  }

  const bikeOptions = Array.from({ length: model.maxBikes }, (_, i) => i + 1);

  return (
    <form onSubmit={submit} onKeyDown={onKeyDown} noValidate className="min-h-screen bg-gray-50 pb-28">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <Link href={BACK_HREF} aria-label="Back to bookings" className="p-2 -ml-2 text-gray-600 hover:text-gray-900">
            <ArrowLeft size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-bold uppercase text-gray-900">New booking</h1>
            <p className="text-xs text-gray-500">Only a name, dates and bikes are needed. Everything else can wait.</p>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {serverError && (
          <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 text-red-800 text-sm flex gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" /> {serverError}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6 min-w-0">

            {/* 1. Customer */}
            <Card title="Who is this booking for?">
              <div className="grid grid-cols-2 gap-3 mb-5" role="radiogroup" aria-label="Customer">
                {[
                  { value: 'new', icon: <UserPlus size={18} />, title: 'New customer', text: 'Enter their details' },
                  { value: 'existing', icon: <Users size={18} />, title: 'Returning customer', text: 'Pick from past bookings' },
                ].map((o) => (
                  <button key={o.value} id={`nb-mode-${o.value}`} type="button" role="radio" aria-checked={customerMode === o.value}
                    onClick={() => chooseMode(o.value)}
                    className={'text-left p-4 border-2 transition-colors focus-visible:ring-2 focus-visible:ring-yellow-400 outline-none ' +
                      (customerMode === o.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-400')}>
                    <div className="flex items-center gap-2 font-bold text-gray-900">{o.icon}{o.title}</div>
                    <p className="text-sm text-gray-600 mt-1">{o.text}</p>
                  </button>
                ))}
              </div>

              {show('name') && !showFields && <p className="text-sm text-red-600 mb-3" role="alert">{show('name')}</p>}

              {customerMode === 'existing' && !selected && <CustomerPicker onSelect={selectCustomer} />}

              {selected && (
                <div className="flex items-center gap-3 p-3 mb-4 bg-yellow-50 border border-yellow-300" role="status">
                  <span aria-hidden="true" className="w-10 h-10 shrink-0 flex items-center justify-center bg-gray-900 text-yellow-400 text-sm font-bold">
                    {initials(selected)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900 truncate">{selected.name}</p>
                    <p className="text-xs text-gray-600">{selected.rentals} past rental{selected.rentals !== 1 ? 's' : ''} · details filled in below</p>
                  </div>
                  <button type="button" onClick={changeCustomer}
                    className="min-h-[44px] px-3 text-sm font-bold text-gray-800 underline underline-offset-4 hover:text-yellow-700 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400">
                    Change
                  </button>
                </div>
              )}

              {showFields && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="First name" htmlFor="nb-first" required error={show('name')}>
                    <input id="nb-first" autoFocus={customerMode === 'new'} type="text" autoComplete="off" value={form.first_name}
                      aria-invalid={!!show('name')} onChange={(e) => set({ first_name: e.target.value })}
                      className={inputCls} placeholder="John" />
                  </Field>
                  <Field label="Last name" htmlFor="nb-last">
                    <input id="nb-last" type="text" autoComplete="off" value={form.last_name}
                      onChange={(e) => set({ last_name: e.target.value })} className={inputCls} placeholder="Doe" />
                  </Field>
                  <Field label="Email" htmlFor="nb-email">
                    <input id="nb-email" type="email" inputMode="email" autoComplete="off" value={form.email}
                      onChange={(e) => set({ email: e.target.value })} className={inputCls} placeholder="Add when known" />
                  </Field>
                  <Field label="Phone" htmlFor="nb-phone">
                    <input id="nb-phone" type="tel" autoComplete="off" value={form.phone}
                      onChange={(e) => set({ phone: e.target.value })} className={inputCls} placeholder="Add when known" />
                  </Field>
                  <Field label="Country" htmlFor="nb-country">
                    <input id="nb-country" type="text" autoComplete="off" value={form.country}
                      onChange={(e) => set({ country: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="How did they find us?" htmlFor="nb-hear">
                    <select id="nb-hear" value={form.hear_about_us} onChange={(e) => set({ hear_about_us: e.target.value })} className={inputCls}>
                      <option value="walk-in">Walk-in</option>
                      <option value="google">Google</option>
                      <option value="social-media">Social media</option>
                      <option value="referral">Referral</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                </div>
              )}
            </Card>

            {/* 2. Type */}
            <Card title="What are you creating?">
              <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Booking type">
                {[
                  { value: 'confirmed', icon: <CheckCircle2 size={18} />, title: 'Confirmed booking',
                    text: 'The customer has confirmed. You can record payments already received.' },
                  { value: 'hold', icon: <Lock size={18} />, title: 'Hold bikes',
                    text: 'Waiting for the customer to confirm. Blocks the bikes, no details required.' },
                ].map((o) => (
                  <button key={o.value} type="button" role="radio" aria-checked={form.type === o.value}
                    onClick={() => set({ type: o.value })}
                    className={'text-left p-4 border-2 transition-colors focus-visible:ring-2 focus-visible:ring-yellow-400 outline-none ' +
                      (form.type === o.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-400')}>
                    <div className="flex items-center gap-2 font-bold text-gray-900">{o.icon}{o.title}
                      {form.type === o.value && <Check size={16} className="ml-auto text-yellow-600" />}
                    </div>
                    <p className="text-sm text-gray-600 mt-1">{o.text}</p>
                  </button>
                ))}
              </div>
            </Card>

            {/* 3. Bikes & dates */}
            <Card title="Bikes and dates">
              {!isCoronado && (
                <div className="mb-5">
                  <p className="text-xs font-bold text-gray-600 mb-1.5">Pickup</p>
                  <div className="grid grid-cols-2 gap-3">
                    {LOCATIONS.map((l) => (
                      <button key={l.value} type="button" aria-pressed={form.pickup_location === l.value}
                        onClick={() => handleLocation(l.value)}
                        className={'flex items-center gap-2 p-3 border-2 text-left font-bold text-gray-900 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ' +
                          (form.pickup_location === l.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-400')}>
                        <MapPin size={16} className="text-yellow-600" /> {l.value}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs font-bold text-gray-600 mb-1.5">Model</p>
              <div className="grid sm:grid-cols-2 gap-3 mb-5">
                {MODELS.filter((m) => location.models.includes(m.value)).map((m) => (
                  <button key={m.value} type="button" aria-pressed={form.motorcycle_model === m.value}
                    onClick={() => handleModel(m.value)}
                    className={'p-3 border-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ' +
                      (form.motorcycle_model === m.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-400')}>
                    <div className="font-bold text-gray-900">{m.label}</div>
                    <div className="text-xs text-gray-500">Up to {m.maxBikes} bike{m.maxBikes > 1 ? 's' : ''} per booking</div>
                  </button>
                ))}
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <Field label="Start" htmlFor="nb-start" required error={show('start')}>
                  <input id="nb-start" type="date" value={form.start_date} aria-invalid={!!show('start')}
                    onChange={(e) => handleStart(e.target.value)} className={inputCls} />
                </Field>
                <Field label="End" htmlFor="nb-end" required error={show('end')}>
                  <input id="nb-end" type="date" value={form.end_date} min={form.start_date || undefined} aria-invalid={!!show('end')}
                    onChange={(e) => set({ end_date: e.target.value })} className={inputCls} />
                </Field>
                <div>
                  <span id="nb-qty-label" className="block text-xs font-bold text-gray-600 mb-1.5">Bikes</span>
                  {model.value === 'CFMoto700' ? (
                    <div className="px-3 py-2.5 bg-gray-50 border border-gray-200 text-sm font-semibold text-gray-700">1 bike</div>
                  ) : (
                    <div className="flex items-stretch border border-gray-300 bg-white" role="group" aria-labelledby="nb-qty-label">
                      <button type="button" aria-label="Fewer bikes" disabled={qty <= 1}
                        onClick={() => set({ bike_quantity: qty - 1 })}
                        className="w-11 flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400">
                        <Minus size={16} />
                      </button>
                      <output id="nb-bikes" tabIndex={-1} className="flex-1 text-center py-2.5 font-bold text-gray-900">{qty}</output>
                      <button type="button" aria-label="More bikes" disabled={qty >= bikeOptions.length}
                        onClick={() => set({ bike_quantity: qty + 1 })}
                        className="w-11 flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400">
                        <Plus size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Availability line */}
              <div className="mt-4 min-h-[2.5rem]" aria-live="polite">
                {availability === 'loading' && (
                  <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Checking availability…</p>
                )}
                {availCount != null && !notEnough && (
                  <p className="text-sm text-green-700 flex items-center gap-2">
                    <Check size={16} /> {days} day{days !== 1 ? 's' : ''} · {availCount} {model.short} free for these dates
                  </p>
                )}
                {notEnough && (
                  <p className="text-sm text-red-700 flex items-start gap-2" role="alert">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                    Only {availCount} {model.short} free for these dates, you asked for {qty}. Change the dates or reduce the number of bikes.
                  </p>
                )}
              </div>
            </Card>

            {/* 4. Payments received (confirmed only) */}
            {!isHold && (
              <Card title="Payments already received" hint="Tick what the customer has already paid. You can update this later.">
                <div className="space-y-2">
                  {[
                    { key: 'paid_initial', title: 'Down payment (50%)', sub: money(down) },
                    { key: 'auth_done',    title: 'Security deposit authorized', sub: money(deposit) + ' hold on card' },
                    { key: 'balance_done', title: 'Remaining balance', sub: money(balance) },
                  ].map((p) => (
                    <label key={p.key} className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                      <input type="checkbox" checked={form[p.key]} onChange={(e) => set({ [p.key]: e.target.checked })}
                        className="w-4 h-4 accent-yellow-400" />
                      <span className="text-sm font-semibold text-gray-900">{p.title}</span>
                      <span className="ml-auto text-sm text-gray-500">{p.sub}</span>
                    </label>
                  ))}
                </div>
              </Card>
            )}

            {/* 5. Additional riders */}
            {riderSlots.length > 0 && (
              <Card title="Other riders" hint="Optional. Names are enough for now.">
                <div className="space-y-3">
                  {riderSlots.map((r, i) => (
                    <div key={i} className="p-3 bg-gray-50 border border-gray-200">
                      <p className="text-xs font-bold text-yellow-700 mb-2">Rider {i + 2}</p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <input aria-label={`Rider ${i + 2} first name`} value={r.first_name} onChange={(e) => setRider(i, { first_name: e.target.value })} className={inputCls} placeholder="First name" />
                        <input aria-label={`Rider ${i + 2} last name`} value={r.last_name} onChange={(e) => setRider(i, { last_name: e.target.value })} className={inputCls} placeholder="Last name" />
                        <input aria-label={`Rider ${i + 2} email`} type="email" value={r.email} onChange={(e) => setRider(i, { email: e.target.value })} className={inputCls} placeholder="Email" />
                        <input aria-label={`Rider ${i + 2} phone`} type="tel" value={r.phone} onChange={(e) => setRider(i, { phone: e.target.value })} className={inputCls} placeholder="Phone" />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* 6. Notes */}
            <Card title="Notes">
              <textarea id="nb-notes" rows={3} value={form.special_requests} aria-label="Notes"
                onChange={(e) => set({ special_requests: e.target.value })}
                className={inputCls + (form.important_note ? ' bg-red-50 border-red-300' : '')}
                placeholder={isHold ? 'Who is this for, what are you waiting for?' : 'Special requests, anything the team should know…'} />
              <label className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-red-700 cursor-pointer select-none">
                <input type="checkbox" checked={form.important_note} onChange={(e) => set({ important_note: e.target.checked })} className="w-4 h-4 accent-red-600" />
                Mark as important
              </label>
            </Card>
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-24 space-y-4">
            <section className="bg-white border border-gray-200 border-t-2 border-t-accent p-5" aria-label="Summary">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-heading text-sm font-bold uppercase tracking-widest text-gray-900">Summary</h2>
                <span className={'text-xs font-bold uppercase px-2.5 py-1 border ' +
                  (isHold ? 'bg-yellow-100 text-yellow-800 border-yellow-300' : 'bg-sky-100 text-sky-800 border-sky-300')}>
                  {isHold ? 'Hold' : 'Confirmed'}
                </span>
              </div>
              <p className="font-bold text-gray-900">{fullName || <span className="text-gray-400 font-normal">No name yet</span>}</p>
              <p className="text-sm text-gray-600 mt-0.5">
                {qty} × {model.short} · {form.pickup_location}
              </p>
              <p className="text-sm text-gray-600">
                {form.start_date ? `${fmtDate(form.start_date)} → ${fmtDate(form.end_date)} (${days} day${days !== 1 ? 's' : ''})` : <span className="text-gray-400">No dates yet</span>}
              </p>

              <dl className="mt-4 pt-4 border-t border-gray-200 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-gray-600">Rental</dt><dd className="font-bold text-gray-900">{money(total)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Down payment</dt><dd className="font-semibold text-gray-900">{money(down)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Balance at pickup</dt><dd className="font-semibold text-gray-900">{money(balance)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Security deposit</dt><dd className="font-semibold text-gray-900">{money(deposit)}</dd></div>
              </dl>

              <button type="button" onClick={() => setShowPrice((v) => !v)} aria-expanded={showPrice}
                className="mt-4 text-xs font-bold text-gray-600 hover:text-gray-900 inline-flex items-center gap-1.5">
                <Pencil size={12} /> {showPrice ? 'Hide price editor' : 'Adjust price'}
                {isOverridden && <span className="text-yellow-700">(edited)</span>}
              </button>
              {showPrice && (
                <div className="mt-3 space-y-3">
                  {[
                    { k: 'total', label: 'Rental', value: total },
                    { k: 'down', label: 'Down payment', value: down },
                    { k: 'deposit', label: 'Security deposit', value: deposit },
                  ].map((f) => (
                    <Field key={f.k} label={f.label} htmlFor={'nb-price-' + f.k}>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                        <input id={'nb-price-' + f.k} type="number" inputMode="decimal" min="0" step="0.01" value={f.value}
                          onChange={(e) => { dirty.current = true; setOverride((o) => ({ ...o, [f.k]: parseFloat(e.target.value) || 0 })); }}
                          className={inputCls + ' pl-7'} />
                      </div>
                    </Field>
                  ))}
                  {isOverridden && (
                    <button type="button" onClick={() => setOverride({ total: null, down: null, deposit: null })}
                      className="text-xs font-bold text-gray-600 hover:text-gray-900 inline-flex items-center gap-1.5">
                      <RotateCcw size={12} /> Back to automatic price
                    </button>
                  )}
                </div>
              )}
              {!form.start_date && <p className="text-xs text-gray-400 mt-3">The price is calculated once you pick dates.</p>}
            </section>

            {submitted && missingContact.length > 0 && (
              <p className="text-xs text-gray-500 px-1">
                No {missingContact.join(' or ')} yet. That is fine, you can add it from the booking page.
              </p>
            )}
            {isHold && (
              <p className="text-xs text-gray-500 px-1">
                Holds do not expire on their own. Confirm or cancel them from the booking page to free the bikes.
              </p>
            )}
          </aside>
        </div>
      </main>

      {/* Sticky action bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <Link href={BACK_HREF} className="px-4 py-2.5 border border-gray-300 text-gray-700 font-bold uppercase text-sm hover:bg-gray-50 transition">
            Cancel
          </Link>
          <p className="hidden sm:block text-xs text-gray-500 ml-auto">Ctrl + Enter to save</p>
          <button type="submit" disabled={saving}
            className="ml-auto sm:ml-0 flex-1 sm:flex-none sm:min-w-[14rem] px-6 py-2.5 bg-accent text-black font-bold uppercase text-sm hover:bg-yellow-500 transition disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-black">
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? 'Saving…' : isHold ? `Hold ${qty} bike${qty > 1 ? 's' : ''}` : 'Create booking'}
          </button>
        </div>
      </div>
    </form>
  );
}
