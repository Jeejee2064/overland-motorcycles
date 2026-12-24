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
  const { data: shares } = await supabase
    .from('booking_payment_shares').select('*').eq('booking_id', bookingId);
  // Tables not created yet -> behave as "nothing logged"
  return NextResponse.json({ logs: error ? [] : (data || []), shares: shares || [] });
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

    // ── Split payments ──
    // When a full / initial / balance payment goes to SEVERAL people, each one gets
    // a link for their own share (amount split equally, stored server-side so the
    // pay page can't be tampered with). One recipient with no split = whole amount.
    const total = parseFloat(booking.total_price || 0);
    const down  = parseFloat(booking.down_payment || 0);
    const BASE  = { full: total, initial: down, balance: total - down };
    const shareAmount = {}; // `${type}|${slot}` -> amount

    for (const type of ['full', 'initial', 'balance']) {
      const slots = [...new Set((links || []).filter(l => l.type === type).map(l => Number(l.recipient ?? 0)))];
      if (slots.length === 0) continue;

      const { data: rows, error: rowsErr } = await supabase
        .from('booking_payment_shares').select('*').eq('booking_id', bookingId).eq('pay_type', type);
      const existing = rowsErr ? [] : (rows || []);

      if (slots.length > 1) {
        if (rowsErr) {
          return NextResponse.json({ error: 'Split payments need the booking_payment_shares table (run supabase/booking_payment_shares.sql)' }, { status: 400 });
        }
        const paidSum = existing.filter(r => r.status === 'paid').reduce((a, r) => a + parseFloat(r.amount), 0);
        const paidSlots = new Set(existing.filter(r => r.status === 'paid').map(r => r.slot));
        const targets = slots.filter(sl => !paidSlots.has(sl));
        if (targets.length === 0) {
          return NextResponse.json({ error: 'All selected people already paid their share' }, { status: 400 });
        }
        const remaining = Math.round((BASE[type] - paidSum) * 100);
        const each = Math.floor(remaining / targets.length);
        const newRows = targets.map((sl, i) => ({
          booking_id: bookingId, pay_type: type, slot: sl, status: 'pending',
          amount: ((i === targets.length - 1 ? remaining - each * (targets.length - 1) : each) / 100).toFixed(2),
        }));
        await supabase.from('booking_payment_shares').delete()
          .eq('booking_id', bookingId).eq('pay_type', type).eq('status', 'pending');
        const { error: insErr } = await supabase.from('booking_payment_shares').insert(newRows);
        if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
        newRows.forEach(r => { shareAmount[`${type}|${r.slot}`] = r.amount; });
      } else {
        const sl = slots[0];
        const mine = existing.find(r => r.slot === sl);
        if (mine) {
          if (mine.status === 'paid') {
            return NextResponse.json({ error: 'This person already paid their share' }, { status: 400 });
          }
          shareAmount[`${type}|${sl}`] = parseFloat(mine.amount).toFixed(2);
        } else if (existing.length > 0) {
          return NextResponse.json({ error: 'This payment is already split between other people — select them, or "Everyone", to resend' }, { status: 400 });
        }
      }
    }

    const urlLinks = (links || []).map(l => {
      const slot  = Number(l.recipient ?? 0);
      const share = shareAmount[`${l.type}|${slot}`];
      const rider = share ? `${l.type === 'balance' ? '?' : '&'}rider=${slot}` : '';
      let url;
      if (l.type === 'auth') {
        url = `${base}/en/pay/${bookingId}/auth?index=${l.index}`;
      } else if (l.type === 'full') {
        url = `${base}/en/pay/${bookingId}/balance?mode=full${rider}`;
      } else if (l.type === 'initial') {
        url = `${base}/en/pay/${bookingId}/balance?mode=initial${rider}`;
      } else {
        url = `${base}/en/pay/${bookingId}/balance${rider}`;
      }
      return { type: l.type, index: l.index, recipient: l.recipient, url, ...(share ? { amount: share, isShare: true } : {}) };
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