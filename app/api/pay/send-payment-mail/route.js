// app/api/send-payment-link/route.js
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { generatePaymentLinkEmailHTML } from '@/lib/emails/paymentLinkEmail';
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin-auth';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);
const resend = new Resend(process.env.RESEND_API_KEY);

// Log of links already sent/copied for a booking
export async function GET(request) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const { valid } = await verifyAdminSessionToken(token);
  if (!valid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const bookingId = new URL(request.url).searchParams.get('bookingId');
  const { data, error } = await supabase
    .from('booking_payment_links').select('*').eq('booking_id', bookingId);
  // Table not created yet -> behave as "nothing logged"
  return NextResponse.json({ logs: error ? [] : (data || []) });
}

export async function POST(request) {
  try {
    const { bookingId, links, sendEmail = true } = await request.json();

    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    const { valid, role } = await verifyAdminSessionToken(token);
    if (!valid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: booking, error } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .single();

    if (error || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    if (role === 'coronado') {
      if ((booking.pickup_location || 'Panama City') !== 'Playa Coronado') {
        return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
      }
      if ((links || []).some(l => l.type === 'auth')) {
        return NextResponse.json({ error: 'Not authorized to send security deposit links' }, { status: 403 });
      }
    }

    const base = process.env.NEXT_PUBLIC_BASE_URL;
    const now  = new Date().toISOString();

    const urlLinks = (links || []).map(l => {
      let url;
      if (l.type === 'auth') {
        url = `${base}/en/pay/${bookingId}/auth?index=${l.index}`;
      } else if (l.type === 'full') {
        url = `${base}/en/pay/${bookingId}/balance?mode=full`;
      } else if (l.type === 'initial') {
        url = `${base}/en/pay/${bookingId}/balance?mode=initial`;
      } else {
        url = `${base}/en/pay/${bookingId}/balance`;
      }
      return { type: l.type, index: l.index, recipient: l.recipient, url };
    });

    // ── Build status update based on which link types are in this email ──
    const linkTypes = new Set((links || []).map(l => l.type));

    const statusUpdate = {
      payment_mail_sent_at: now,
    };

    if (linkTypes.has('initial')) {
      // Initial 50% down payment
      statusUpdate.payment_status = 'pending';
    }

    if (linkTypes.has('balance')) {
      // Remaining 50% balance
      statusUpdate.balance_status       = 'pending';
      statusUpdate.balance_link_sent_at = now;
    }

    if (linkTypes.has('full')) {
      // Full payment in one shot (initial + balance together)
      statusUpdate.payment_status       = 'pending';
      statusUpdate.balance_status       = 'pending';
      statusUpdate.balance_link_sent_at = now;
    }

    if (linkTypes.has('auth')) {
      // Security deposit authorization
      statusUpdate.auth_status       = 'pending';
      statusUpdate.auth_link_sent_at = now;
    }

    // Send email first — only persist to DB if it succeeds. When sendEmail
    // is false (admin just wants to copy the link), skip straight to
    // persisting the same status update the email flow would have made.
    if (sendEmail) {
      // Riders (index 0 = main booker, i = booking_riders.rider_index i+1)
      const { data: riderRows } = await supabase
        .from('booking_riders')
        .select('rider_index, first_name, last_name, email')
        .eq('booking_id', bookingId);
      const riderByIdx = {};
      for (const r of (riderRows || [])) riderByIdx[r.rider_index - 1] = r;

      // Group links per recipient: auth links go to the chosen rider
      // (recipient = rider slot), everything else to the main booker.
      const groups = new Map();
      for (const l of urlLinks) {
        const slot = Number(l.recipient ?? 0);
        const rider = slot > 0 ? riderByIdx[slot] : null;
        if (slot > 0 && !rider?.email) {
          return NextResponse.json({ error: `Rider ${slot + 1} has no email` }, { status: 400 });
        }
        const key = rider ? rider.email : booking.email;
        if (!groups.has(key)) {
          groups.set(key, {
            to: key,
            person: rider ? { ...booking, first_name: rider.first_name, last_name: rider.last_name, email: rider.email } : booking,
            links: [],
          });
        }
        groups.get(key).links.push(l);
      }

      for (const g of groups.values()) {
        await resend.emails.send({
          from:    process.env.RESEND_FROM_EMAIL,
          to:      [g.to],
          subject: '🏍️ Action Required — Complete Your Booking',
          html:    generatePaymentLinkEmailHTML(g.person, g.links),
        });
      }
    }

    // Remember who got which link (ignored if the log table doesn't exist yet)
    try {
      const { data: rr } = await supabase
        .from('booking_riders').select('rider_index, first_name, last_name, email').eq('booking_id', bookingId);
      const byIdx = {};
      for (const r of (rr || [])) byIdx[r.rider_index - 1] = r;
      // One row per (type, index): several recipients are joined in that row.
      const rows = new Map();
      for (const l of urlLinks) {
        const slot = Number(l.recipient ?? 0);
        const r = slot > 0 ? byIdx[slot] : null;
        const name  = r ? `${r.first_name || ''} ${r.last_name || ''}`.trim() : `${booking.first_name || ''} ${booking.last_name || ''}`.trim();
        const email = r ? r.email : booking.email;
        const key = `${l.type}|${l.index || 0}`;
        if (!rows.has(key)) {
          rows.set(key, { booking_id: bookingId, link_type: l.type, link_index: l.index || 0,
            recipient_name: name, recipient_email: email, via: sendEmail ? 'email' : 'copy', sent_at: now });
        } else {
          const row = rows.get(key);
          row.recipient_name  += `, ${name}`;
          row.recipient_email += `, ${email}`;
        }
      }
      await supabase.from('booking_payment_links').upsert([...rows.values()], { onConflict: 'booking_id,link_type,link_index' });
    } catch (e) { console.error('[payment-link-log]', e); }

    await supabase
      .from('bookings')
      .update(statusUpdate)
      .eq('id', bookingId);

    return NextResponse.json({ success: true, links: urlLinks });

  } catch (error) {
    console.error('[send-payment-link]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}