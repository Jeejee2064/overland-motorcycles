import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin-auth';
import { buildRebookUrl } from '@/lib/rebook-token';
import { detectFollowUpLanguage } from '@/lib/emails/followUpEmail';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function GET(request, { params }) {
  const { id } = await params;
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const { valid, role } = await verifyAdminSessionToken(token);
  if (!valid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, country, pickup_location')
    .eq('id', id)
    .maybeSingle();

  if (!booking || (role === 'coronado' && booking.pickup_location !== 'Playa Coronado')) {
    return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  }

  const url = buildRebookUrl(booking.id, { locale: detectFollowUpLanguage(booking.country) });
  if (!url) {
    return NextResponse.json({ error: 'Re-booking links are not configured (REBOOK_SECRET)' }, { status: 503 });
  }
  return NextResponse.json({ url });
}
