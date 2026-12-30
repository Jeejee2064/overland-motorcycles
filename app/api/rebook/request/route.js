import { NextResponse, after } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { buildRebookUrl, rebookHmac, REBOOK_SHORT_TTL_MS } from '@/lib/rebook-token';
import { rebookLinkEmail } from '@/lib/emails/rebookLinkEmail';
import { routing } from '@/routing';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const HOUR_MS = 60 * 60 * 1000;
const MAX_PER_EMAIL_PER_DAY = 3;
const MAX_PER_IP_PER_HOUR = 10;

// Keeps the customer's current selection (location, bike, dates) across the
// email round-trip. Anything that doesn't match is dropped.
const SELECTION_RULES = {
  location: (v) => v === 'Panama City' || v === 'Playa Coronado',
  model:    (v) => v === 'Himalayan' || v === 'CFMoto700',
  start:    (v) => /^\d{4}-\d{2}-\d{2}$/.test(v),
  end:      (v) => /^\d{4}-\d{2}-\d{2}$/.test(v),
  bikes:    (v) => /^[1-6]$/.test(v),
};

function selectionQuery(selection) {
  const params = new URLSearchParams();
  for (const [key, isValid] of Object.entries(SELECTION_RULES)) {
    const value = String(selection?.[key] ?? '');
    if (isValid(value)) params.set(key, value);
  }
  return params.toString();
}

// Records this request, then counts — so parallel calls can't slip under the limit.
async function withinLimits(email, ip) {
  const row = { email_hash: rebookHmac(`email.${email}`), ip_hash: rebookHmac(`ip.${ip}`) };
  const since = (ms) => new Date(Date.now() - ms).toISOString();

  await supabase.from('rebook_requests').delete().lt('created_at', since(24 * HOUR_MS));
  const { error } = await supabase.from('rebook_requests').insert(row);
  if (error) throw error;

  const count = async (column, windowMs) => {
    const { count, error } = await supabase
      .from('rebook_requests')
      .select('id', { count: 'exact', head: true })
      .eq(column, row[column])
      .gte('created_at', since(windowMs));
    if (error) throw error;
    return count;
  };

  return (
    (await count('email_hash', 24 * HOUR_MS)) <= MAX_PER_EMAIL_PER_DAY &&
    (await count('ip_hash', HOUR_MS)) <= MAX_PER_IP_PER_HOUR
  );
}

async function sendLink({ email, ip, locale, query }) {
  if (!(await withinLimits(email, ip))) return;

  const { data, error } = await supabase
    .from('bookings')
    .select('id, first_name, email')
    .ilike('email', email.replace(/[\\%_]/g, '\\$&'))
    .in('status', ['confirmed', 'fully paid', 'paid'])
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;

  const booking = data?.[0];
  // PostgREST also reads `*` as a wildcard: only send on an exact address match.
  if (booking?.email.trim().toLowerCase() !== email) return;

  const url = buildRebookUrl(booking.id, { locale, query, ttlMs: REBOOK_SHORT_TTL_MS });
  if (!url) return;

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error: sendError } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
    to: [booking.email],
    ...rebookLinkEmail({ firstName: booking.first_name, url, locale }),
  });
  if (sendError) throw sendError;
}

// "Already rode with us?" — emails a link to the address on file. The answer is
// identical whether or not the address is known, and the lookup runs after the
// response so timing doesn't give it away either.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
  }
  if (!process.env.REBOOK_SECRET) {
    console.error('REBOOK_SECRET is not set — re-booking links are disabled');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }

  const locale = routing.locales.includes(body.locale) ? body.locale : routing.defaultLocale;
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const query = selectionQuery(body.selection);

  after(async () => {
    try {
      await sendLink({ email, ip, locale, query });
    } catch (err) {
      console.error('Rebook link request failed:', err);
    }
  });

  return NextResponse.json({ ok: true });
}
