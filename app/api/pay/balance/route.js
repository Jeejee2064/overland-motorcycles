import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  try {
    const { bookingId, mode = 'balance', rider = null } = await request.json();
    // mode: 'balance' = remaining 50%, 'full' = total, 'initial' = down_payment only

    if (!bookingId) {
      return NextResponse.json({ error: 'Missing bookingId' }, { status: 400 });
    }

    const { data: booking, error } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .single();

    if (error || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    if (booking.balance_status === 'captured' && booking.paid) {
      return NextResponse.json({ error: 'Already paid' }, { status: 400 });
    }

    let amount, desc, paymentType;

    if (mode === 'full') {
      amount      = parseFloat(booking.total_price).toFixed(2);
      desc        = `Full Payment - ${booking.first_name} ${booking.last_name}`;
      paymentType = 'FULL';
    } else if (mode === 'initial') {
      amount      = parseFloat(booking.down_payment).toFixed(2);
      desc        = `Initial Payment (50%) - ${booking.first_name} ${booking.last_name}`;
      paymentType = 'INITIAL';
    } else {
      amount      = (parseFloat(booking.total_price) - parseFloat(booking.down_payment)).toFixed(2);
      desc        = `Remaining Balance - ${booking.first_name} ${booking.last_name}`;
      paymentType = 'BALANCE';
    }

    // Split payment: the amount comes from the stored share, never from the client.
    let shareSlot = null;
    if (rider !== null && rider !== undefined && rider !== '') {
      shareSlot = Number(rider);
      const { data: share } = await supabase
        .from('booking_payment_shares').select('*')
        .eq('booking_id', bookingId).eq('pay_type', mode).eq('slot', shareSlot).single();
      if (!share) return NextResponse.json({ error: 'Share not found' }, { status: 404 });
      if (share.status === 'paid') return NextResponse.json({ error: 'Already paid' }, { status: 400 });
      amount = parseFloat(share.amount).toFixed(2);
      desc   = `${desc} - share`;
    }

    // Every payment-confirmation return trip must carry proof it's really this booking's
    // payment — reuse the token generated at booking creation, or mint one now for
    // bookings that never went through create-paguelofacil-payment (e.g. admin-created).
    let confirmToken = booking.paguelofacil_token;
    if (!confirmToken) {
      confirmToken = crypto.randomBytes(16).toString('hex');
      await supabase.from('bookings').update({ paguelofacil_token: confirmToken }).eq('id', bookingId);
    }

    const returnUrlPlain = `${process.env.NEXT_PUBLIC_BASE_URL}/en/pay/balance-success?bookingId=${bookingId}&mode=${mode}&token=${confirmToken}${shareSlot !== null ? `&rider=${shareSlot}` : ''}`;
    const returnUrlHex   = Buffer.from(returnUrlPlain).toString('hex');

    const customFields = [
      { id: 'bookingId',   nameOrLabel: 'Booking ID',   value: bookingId },
      { id: 'paymentType', nameOrLabel: 'Payment Type', value: paymentType },
      ...(shareSlot !== null ? [{ id: 'rider', nameOrLabel: 'Rider', value: String(shareSlot) }] : []),
    ];
    const customFieldsHex = Buffer.from(JSON.stringify(customFields)).toString('hex');

    const pagueloFacilData = {
      CCLW:       process.env.PAGUELOFACIL_CCLW,
      CMTN:       amount,
      CDSC:       desc,
      RETURN_URL: returnUrlHex,
      PF_CF:      customFieldsHex,
      PARM_1:     bookingId,
      EXPIRES_IN: 3600,
    };

    const linkDeamonUrl = process.env.NODE_ENV === 'production'
      ? 'https://secure.paguelofacil.com/LinkDeamon.cfm'
      : 'https://sandbox.paguelofacil.com/LinkDeamon.cfm';

    const formBody = Object.keys(pagueloFacilData)
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(pagueloFacilData[key])}`)
      .join('&');

    const response = await fetch(linkDeamonUrl, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*' },
      body:    formBody,
    });

    const data = await response.json();

    if (!data.success || !data.data?.url) {
      return NextResponse.json({ error: data.message || 'Failed to create link' }, { status: 400 });
    }

    // ← seul changement : update différent selon le mode
    if (shareSlot !== null) {
      // share link: booking-level status is only touched once every share is paid
    } else if (mode === 'initial') {
      await supabase
        .from('bookings')
        .update({ payment_status: 'pending' })
        .eq('id', bookingId);
    } else {
      await supabase
        .from('bookings')
        .update({ balance_status: 'pending', balance_link_sent_at: new Date().toISOString() })
        .eq('id', bookingId);
    }

    return NextResponse.json({ url: data.data.url });

  } catch (error) {
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}