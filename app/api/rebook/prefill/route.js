import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifyRebookToken } from '@/lib/rebook-token';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Public: the signed token is the authorisation. POST so the token stays out of
// URLs and logs. Returns the five contact fields and nothing else.
export async function POST(request) {
  const { token } = await request.json().catch(() => ({}));
  const bookingId = verifyRebookToken(token);
  if (!bookingId) {
    return NextResponse.json({ error: 'invalid_link' }, { status: 401 });
  }

  const { data: booking, error } = await supabase
    .from('bookings')
    .select('first_name, last_name, email, phone, country')
    .eq('id', bookingId)
    .maybeSingle();

  if (error) {
    console.error('Rebook prefill error:', error);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
  if (!booking) {
    return NextResponse.json({ error: 'invalid_link' }, { status: 404 });
  }

  return NextResponse.json(
    {
      customer: {
        firstName: booking.first_name || '',
        lastName:  booking.last_name || '',
        email:     booking.email || '',
        phone:     booking.phone || '',
        country:   booking.country || '',
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
