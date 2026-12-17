import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin-auth';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Live availability for the "New booking" page.
//   ?start_date=&end_date=&model=&location=  →  { available, atLocation, total }
// Uses the same rule as POST /api/admin/bookings: a bike is taken if it is assigned to an
// overlapping booking in a capacity-occupying status (pending holds included).
export async function GET(request) {
  try {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    const { valid, role } = await verifyAdminSessionToken(token);
    if (!valid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('start_date');
    const endDate   = searchParams.get('end_date');
    const model     = searchParams.get('model');
    if (!startDate || !endDate || !model) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }
    const location = role === 'coronado' ? 'Playa Coronado' : (searchParams.get('location') || 'Panama City');

    const { data: motos, error: motoError } = await supabase
      .from('motorcycles').select('id, location').eq('model', model).eq('is_available', true);
    if (motoError) throw motoError;

    const { data: overlapping, error: overlapError } = await supabase
      .from('bookings')
      .select('booking_motorcycles ( motorcycle_id )')
      .in('status', ['confirmed', 'paid', 'pending', 'fully paid'])
      .lte('start_date', endDate)
      .gte('end_date', startDate);
    if (overlapError) throw overlapError;

    const taken = new Set(
      (overlapping || []).flatMap(b => b.booking_motorcycles?.map(bm => bm.motorcycle_id) ?? [])
    );
    let free = (motos || []).filter(m => !taken.has(m.id));
    if (role === 'coronado') free = free.filter(m => m.location === 'Playa Coronado');

    return NextResponse.json({
      available:  free.length,
      atLocation: free.filter(m => m.location === location).length,
      total:      (motos || []).length,
    });
  } catch (err) {
    console.error('Error in GET /api/admin/availability:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
