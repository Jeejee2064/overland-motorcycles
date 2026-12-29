import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { quoteBooking } from '@/lib/booking-quote';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Human-readable label for emails / payment description
const MODEL_LABELS = {
  Himalayan: 'Royal Enfield Himalayan 450',
  CFMoto700: 'CF Moto 700 CL-X',
};

export async function POST(request) {
  try {
    const body = await request.json();

    const {
      firstName,
      lastName,
      email,
      phone,
      country,
      downPayment: displayedDownPayment, // only compared, never charged
      promoCode,
      startDate,
      endDate,
      bikeQuantity,
      motorcycleModel,   // ← new field from booking page
      pickupLocation,    // ← 'Panama City' | 'Playa Coronado'
      additionalRiders = [],
      analytics = {},
    } = body;

    // Validate required fields
    if (!firstName || !lastName || !email || !startDate || !endDate || !bikeQuantity || !motorcycleModel || !pickupLocation) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Validate model value
    if (!MODEL_LABELS[motorcycleModel]) {
      return NextResponse.json(
        { error: `Invalid motorcycle model: ${motorcycleModel}` },
        { status: 400 }
      );
    }

    // Validate location value
    if (!['Panama City', 'Playa Coronado'].includes(pickupLocation)) {
      return NextResponse.json(
        { error: `Invalid pickup location: ${pickupLocation}` },
        { status: 400 }
      );
    }

    // Playa Coronado only offers the Himalayan
    if (pickupLocation === 'Playa Coronado' && motorcycleModel === 'CFMoto700') {
      return NextResponse.json(
        { error: 'CF Moto 700 is not available for pickup in Playa Coronado' },
        { status: 400 }
      );
    }

    // Price computed here from the database: the browser's amounts are not trusted.
    const priced = await quoteBooking(supabase, {
      model: motorcycleModel, startDate, endDate, bikeQuantity, promoCode,
    });
    if (priced.error) {
      return NextResponse.json({ error: priced.error, code: priced.code }, { status: priced.status });
    }
    const { days, bikes: bikeQty } = priced;
    const { downPayment, totalWithAllFees, totalDeposit } = priced.quote;

    // Never charge an amount other than the one the customer was shown.
    if (Math.abs(Number(displayedDownPayment) - downPayment) > 0.01 || !Number.isFinite(Number(displayedDownPayment))) {
      return NextResponse.json(
        { error: 'The price has changed. Please check the new total.', code: 'PRICE_CHANGED' },
        { status: 409 }
      );
    }

    // Hard server-side capacity gate — Coronado is a strict location match (only
    // Coronado-stationed bikes count), Panama City stays pooled/soft across the whole
    // fleet (matches current behavior). This runs before the booking row is ever
    // created, so a request that can't be fulfilled never reaches payment.
    const locationFilter = pickupLocation === 'Playa Coronado' ? 'Playa Coronado' : null;
    const { data: availableBikes, error: availabilityError } = await supabase.rpc(
      'check_bikes_available_by_model',
      {
        p_start_date: startDate,
        p_end_date:   endDate,
        p_model:      motorcycleModel,
        p_location:   locationFilter,
      }
    );
    if (availabilityError) {
      console.error('❌ Availability check error:', availabilityError);
      return NextResponse.json({ error: 'Failed to verify availability' }, { status: 500 });
    }
    if ((availableBikes ?? 0) < bikeQty) {
      return NextResponse.json(
        { error: `Only ${availableBikes ?? 0} motorcycle(s) available for the selected dates.` },
        { status: 400 }
      );
    }

    const modelLabel  = MODEL_LABELS[motorcycleModel];
    const uniqueToken = crypto.randomBytes(16).toString('hex');

    // 1️⃣ Create pending booking in database
    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .insert([
        {
          first_name:        firstName,
          last_name:         lastName,
          email:             email,
          phone:             phone || '',
          country:           country || '',
          start_date:        startDate,
          end_date:          endDate,
          bike_quantity:     bikeQty,
          motorcycle_model:  motorcycleModel,   // ← saved to DB
          pickup_location:   pickupLocation,    // ← saved to DB
          down_payment:      downPayment,
          total_price:       totalWithAllFees,
          deposit:           totalDeposit,
          status:            'pending',
          payment_status:    'pending',
          paid:              false,
          paguelofacil_token:    uniqueToken,
          pending_verification:  true,
          webhook_received:      false,
        },
      ])
      .select()
      .single();

    if (bookingError) {
      console.error('❌ Database error:', bookingError);
      return NextResponse.json(
        { error: 'Failed to create booking' },
        { status: 500 }
      );
    }

    // 1a. Best-effort funnel event — "checkout initiated". Never blocks the
    // booking flow; a lost analytics row is fine, a broken payment link isn't.
    try {
      await supabase.from('analytics_events').insert({
        event_type: 'funnel',
        event_name: 'checkout_initiated',
        session_id: typeof analytics?.session_id === 'string' ? analytics.session_id.slice(0, 100) : 'server',
        visitor_id: typeof analytics?.visitor_id === 'string' ? analytics.visitor_id.slice(0, 100) : 'server',
        metadata: {
          booking_id:       booking.id,
          motorcycle_model: motorcycleModel,
          pickup_location:  pickupLocation,
          total_price:      totalWithAllFees,
        },
      });
    } catch (err) {
      console.error('Analytics event (checkout_initiated) failed:', err);
    }

    // 1b. Save additional riders
    if (additionalRiders.length > 0) {
      await supabase.from('booking_riders').insert(
        additionalRiders.map((r, i) => ({
          booking_id:  booking.id,
          rider_index: i + 2,
          first_name:  r.first_name,
          last_name:   r.last_name,
          email:       r.email || null,
          phone:       r.phone || null,
        }))
      );
    }

    // 2️⃣ Encode RETURN_URL in hexadecimal
    const returnUrlPlain = `${process.env.NEXT_PUBLIC_BASE_URL}/Booking/success?booking_id=${booking.id}`;
    const returnUrlHex   = Buffer.from(returnUrlPlain).toString('hex');

    // 3️⃣ Custom fields
    const customFields = [
      { id: 'bookingId',      nameOrLabel: 'Booking ID',      value: booking.id },
      { id: 'token',          nameOrLabel: 'Security Token',  value: uniqueToken },
      { id: 'motorcycleModel',nameOrLabel: 'Motorcycle Model',value: motorcycleModel },
      { id: 'pickupLocation', nameOrLabel: 'Pickup Location', value: pickupLocation },
        { id: 'paymentType',   nameOrLabel: 'Payment Type',   value: 'INITIAL' }, // ← ajout

    ];
    const customFieldsHex = Buffer.from(JSON.stringify(customFields)).toString('hex');

    // 4️⃣ Build PaguéloFácil payload
    const pagueloFacilData = {
      CCLW:       process.env.PAGUELOFACIL_CCLW,
      CMTN:       downPayment.toFixed(2),
      CDSC:       `Motorcycle Rental - ${firstName} ${lastName} - ${bikeQty} × ${modelLabel} for ${days} days (Pickup: ${pickupLocation})`,
      RETURN_URL: returnUrlHex,
      PF_CF:      customFieldsHex,
      PARM_1:     booking.id,
      PARM_2:     uniqueToken,
      PARM_3:     String(bikeQty),
      PARM_4:     startDate,
      PARM_5:     endDate,
      PARM_6:     email,
      EXPIRES_IN: 3600,
    };

    const linkDeamonUrl = process.env.NODE_ENV === 'production'
      ? 'https://secure.paguelofacil.com/LinkDeamon.cfm'
      : 'https://sandbox.paguelofacil.com/LinkDeamon.cfm';

    // 5️⃣ POST to PaguéloFácil
    const formBody = Object.keys(pagueloFacilData)
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(pagueloFacilData[key])}`)
      .join('&');

    console.log('📤 Requesting payment link…');
    console.log('Endpoint:', linkDeamonUrl);
    console.log('Model:', motorcycleModel, '|', 'Amount:', pagueloFacilData.CMTN);

    const response     = await fetch(linkDeamonUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*' },
      body: formBody,
    });
    const responseData = await response.json();

    console.log('📥 PaguéloFácil response:', responseData);

    // 6️⃣ Handle failure — clean up orphaned booking
    if (!responseData.success || !responseData.data?.url) {
      console.error('❌ PaguéloFácil error:', responseData);
      await supabase.from('bookings').delete().eq('id', booking.id);
      return NextResponse.json(
        { error: responseData.message || 'Failed to create payment link', details: responseData },
        { status: 400 }
      );
    }

    // 7️⃣ Store PaguéloFácil link code
    await supabase
      .from('bookings')
      .update({ paguelofacil_cclw: responseData.data.code })
      .eq('id', booking.id);

    console.log('✅ Payment link created:', responseData.data.url);

    return NextResponse.json({
      url:         responseData.data.url,
      bookingId:   booking.id,
      paymentCode: responseData.data.code,
    });

  } catch (error) {
    console.error('❌ Payment creation error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create payment' },
      { status: 500 }
    );
  }
}