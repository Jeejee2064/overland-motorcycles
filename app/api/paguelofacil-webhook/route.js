import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { generateCustomerEmailHTML } from '@/lib/emails/customerEmail';
import { generateCompanyEmailHTML } from '@/lib/emails/companyEmail';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const resend = new Resend(process.env.RESEND_API_KEY);

const MODEL_LABELS = {
  Himalayan: 'Royal Enfield Himalayan 450',
  CFMoto700: 'CF Moto 700 CL-X',
};

// Best-effort funnel event, server-side — the only reliable source of truth
// for actual conversions (unlike client beacons, it can't be lost to a closed
// tab or an ad blocker). Re-attaches the visitor/session id recorded at
// checkout so this event lines up with the rest of that visitor's journey.
async function recordFunnelEvent(eventName, bookingId, bookingRow) {
  try {
    const { data: initEvent } = await supabase
      .from('analytics_events')
      .select('session_id, visitor_id')
      .eq('event_name', 'checkout_initiated')
      .eq('metadata->>booking_id', String(bookingId))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    await supabase.from('analytics_events').insert({
      event_type: 'funnel',
      event_name: eventName,
      session_id: initEvent?.session_id || 'server',
      visitor_id: initEvent?.visitor_id || 'server',
      metadata: {
        booking_id:       bookingId,
        motorcycle_model: bookingRow?.motorcycle_model,
        pickup_location:  bookingRow?.pickup_location,
        total_price:      bookingRow?.total_price,
      },
    });
  } catch (err) {
    console.error(`Analytics event (${eventName}) failed:`, err);
  }
}

export async function POST(request) {
  try {
    const data = await request.json();
    console.log('📥 PaguéloFácil webhook received:', JSON.stringify(data, null, 2));

    /* -------------------------------------------------
       1️⃣ Extract fields
    --------------------------------------------------*/
    const {
      status,
      codOper,
      messageSys,
      totalPay,
      email,
      customFields = {},
    } = data;

    const bookingId      = customFields['Booking ID'];
    const securityToken  = customFields['Security Token'];

    if (!bookingId || !securityToken) {
      console.error('❌ Missing booking ID or token', customFields);
      return NextResponse.json({ error: 'Missing booking ID or token' }, { status: 400 });
    }

    /* -------------------------------------------------
       2️⃣ Fetch booking + validate token
    --------------------------------------------------*/
    const { data: booking, error: fetchError } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .eq('paguelofacil_token', securityToken)
      .single();

    if (fetchError || !booking) {
      console.error('❌ Booking not found or token mismatch');
      return NextResponse.json({ error: 'Invalid booking' }, { status: 404 });
    }

    /* -------------------------------------------------
       3️⃣ Idempotency guard
    --------------------------------------------------*/
    if (booking.webhook_received) {
      console.log('⚠️ Webhook already processed:', bookingId);
      return NextResponse.json({ status: 'already_processed' });
    }

    /* -------------------------------------------------
       4️⃣ Declined payment
    --------------------------------------------------*/
    const approved = status === 1 || status === '1';

    if (!approved) {
      await supabase
        .from('bookings')
        .update({
          status:                       'failed',
          payment_status:               'failed',
          webhook_received:             true,
          pending_verification:         false,
          paguelofacil_transaction_id:  codOper,
        })
        .eq('id', bookingId);

      await recordFunnelEvent('checkout_failed', bookingId, booking);

      return NextResponse.json({ status: 'payment_failed', message: messageSys });
    }

    // PaguéloFácil: a hold or reversal is not a payment, and the amount must cover
    // the down payment. The booking stays pending and the shop is told.
    const paidAmount = Number(totalPay);
    const notACapture = ['AUTH', '3DS', 'REVERSE', 'REVERSE_CAPTURE'].includes(data.operationType);
    const underpaid = Number.isFinite(paidAmount) && paidAmount < Number(booking.down_payment) - 0.01;
    if (notACapture || underpaid) {
      console.error('❌ Webhook rejected (amount or operation type):', bookingId, totalPay, data.operationType);
      try {
        await resend.emails.send({
          from:    process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
          to:      ['overlandmotorcycles@gmail.com'],
          subject: `⚠️ Payment to check — booking ${bookingId}`,
          html:    `<p>A payment notification did not match the booking, so it was NOT confirmed.<br/>Expected: $${Number(booking.down_payment).toFixed(2)}<br/>Received: $${Number.isFinite(paidAmount) ? paidAmount.toFixed(2) : '?'}<br/>Check it in the PaguéloFácil panel.</p>`,
        });
      } catch (e) {
        console.error('❌ Mismatch email failed', e);
      }
      return NextResponse.json({ status: 'amount_mismatch' });
    }

    /* -------------------------------------------------
       5️⃣ Confirm booking
    --------------------------------------------------*/
    await supabase
      .from('bookings')
      .update({
        status:                       'confirmed',
        payment_status:               'paid',
        paid:                         false,   // remaining paid at pickup
        webhook_received:             true,
        pending_verification:         false,
        paguelofacil_transaction_id:  codOper,
      })
      .eq('id', bookingId);

    const { data: updatedBooking } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .single();

    await recordFunnelEvent('purchase', bookingId, updatedBooking);

    /* -------------------------------------------------
       6️⃣ Model-aware motorcycle assignment
    --------------------------------------------------*/
    const motorcycleModel = updatedBooking.motorcycle_model || 'Himalayan';
    const startDate       = new Date(updatedBooking.start_date);
    const endDate         = new Date(updatedBooking.end_date);

    // Find all motorcycle IDs already booked for the overlapping period
    // (for ANY model — we don't want to double-assign the same physical bike)
    const { data: overlappingBookings } = await supabase
      .from('bookings')
      .select(`
        id,
        start_date,
        end_date,
        booking_motorcycles ( motorcycle_id )
      `)
      .in('status', ['confirmed', 'paid', 'fully paid']);

    const bookedMotorcycleIds = new Set();

    overlappingBookings?.forEach(b => {
      if (b.id === bookingId) return;

      const bStart = new Date(b.start_date);
      const bEnd   = new Date(b.end_date);

      if (startDate <= bEnd && endDate >= bStart) {
        b.booking_motorcycles?.forEach(m => bookedMotorcycleIds.add(m.motorcycle_id));
      }
    });

    // Fetch only motorcycles matching the booked model
    const { data: modelMotorcycles } = await supabase
      .from('motorcycles')
      .select('*')
      .eq('model', motorcycleModel)
      .eq('is_available', true)
      .order('name');

    const available = (modelMotorcycles || []).filter(
      m => !bookedMotorcycleIds.has(m.id)
    );

    // Coronado: hard location filter, never falls back to a Panama-stationed bike.
    // Panama City: soft priority — tries Panama-stationed bikes first, falls back to
    // Coronado-stationed bikes if needed, never the other way around.
    const pickupLocation = updatedBooking.pickup_location || 'Panama City';
    const isCoronado = pickupLocation === 'Playa Coronado';
    const candidatePool = isCoronado
      ? available.filter(m => m.location === pickupLocation)
      : [...available].sort((a, b) => {
          const aMatch = a.location === pickupLocation ? 0 : 1;
          const bMatch = b.location === pickupLocation ? 0 : 1;
          return aMatch - bMatch;
        });

    const assigned = candidatePool.slice(0, updatedBooking.bike_quantity);
    const hasShortage = assigned.length < updatedBooking.bike_quantity;

    if (hasShortage) {
      // Log the shortage but don't fail the webhook — payment already went through.
      // Flag the booking so it surfaces in the admin dashboard, and admin email will warn too.
      console.error(
        `⚠️ Only ${assigned.length} of ${updatedBooking.bike_quantity} ${motorcycleModel} bikes could be assigned for booking ${bookingId} (location: ${pickupLocation})`
      );
      await supabase
        .from('bookings')
        .update({ assignment_shortage: true })
        .eq('id', bookingId);
    }

    for (const moto of assigned) {
      await supabase.from('booking_motorcycles').insert({
        booking_id:    bookingId,
        motorcycle_id: moto.id,
      });
    }

    /* -------------------------------------------------
       7️⃣ Emails
    --------------------------------------------------*/
    const remainingPayment = Math.round((updatedBooking.total_price - updatedBooking.down_payment) * 100) / 100;
    const modelLabel       = MODEL_LABELS[motorcycleModel] || motorcycleModel;
    const shortageWarning  = hasShortage;

    // Fetch additional riders
    const { data: additionalRiders } = await supabase
      .from('booking_riders')
      .select('*')
      .eq('booking_id', bookingId)
      .order('rider_index');

    try {
      await resend.emails.send({
        from:    process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
        to:      [updatedBooking.email],
        subject: `🏍️ Booking Confirmed — ${modelLabel}`,
        html:    generateCustomerEmailHTML(updatedBooking, assigned, remainingPayment, modelLabel),
      });
    } catch (e) {
      console.error('❌ Customer email failed', e);
    }

    // Send confirmation to each additional rider
    for (const rider of (additionalRiders || [])) {
      if (!rider.email) continue;
      try {
        await resend.emails.send({
          from:    process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
          to:      [rider.email],
          subject: `🏍️ Booking Confirmed — ${modelLabel}`,
          html:    generateCustomerEmailHTML(
            { ...updatedBooking, first_name: rider.first_name, last_name: rider.last_name, email: rider.email },
            assigned,
            remainingPayment,
            modelLabel
          ),
        });
      } catch (e) {
        console.error(`❌ Rider email failed for ${rider.email}`, e);
      }
    }

    try {
      await resend.emails.send({
        from:    process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
        to:      ['overlandmotorcycles@gmail.com'],
        subject: `🚨 NEW BOOKING — ${updatedBooking.first_name} ${updatedBooking.last_name} — ${modelLabel}${shortageWarning ? ' ⚠️ BIKE SHORTAGE' : ''}`,
        html:    generateCompanyEmailHTML(updatedBooking, assigned, remainingPayment, modelLabel, shortageWarning),
      });
    } catch (e) {
      console.error('❌ Admin email failed', e);
    }

    console.log('✅ Webhook processed successfully');
    return NextResponse.json({ status: 'success', bookingId, transactionId: codOper });

  } catch (err) {
    console.error('❌ Webhook fatal error:', err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}



