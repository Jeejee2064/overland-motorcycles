import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import {
  detectFollowUpLanguage,
  followUpSubject,
  generateFollowUpEmailHTML,
} from '@/lib/emails/followUpEmail';
import { buildRebookUrl } from '@/lib/rebook-token';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const resend = new Resend(process.env.RESEND_API_KEY);

// Panama is UTC-5 with no DST. Returns YYYY-MM-DD for "today - daysAgo".
function panamaDate(daysAgo) {
  const d = new Date(Date.now() - 5 * 3600 * 1000 - daysAgo * 86400000);
  return d.toISOString().slice(0, 10);
}

export async function GET(request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Day after the booking ends = end_date is yesterday. The 3-day window
    // catches a missed run; followup_sent_at prevents any double send.
    const yesterday = panamaDate(1);
    const oldest    = panamaDate(3);

    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('id, first_name, last_name, email, country, end_date')
      .gte('end_date', oldest)
      .lte('end_date', yesterday)
      .in('status', ['confirmed', 'fully paid'])
      .is('followup_sent_at', null);

    if (error) throw error;

    const results = [];

    for (const booking of bookings || []) {
      if (!booking.email) {
        results.push({ id: booking.id, status: 'skipped', reason: 'no email' });
        continue;
      }

      try {
        const lang = detectFollowUpLanguage(booking.country);

        await resend.emails.send({
          from:    process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
          to:      [booking.email],
          subject: followUpSubject(lang),
          html:    generateFollowUpEmailHTML(booking, lang, {
            rebookUrl: buildRebookUrl(booking.id, { locale: lang }),
          }),
        });

        await supabase
          .from('bookings')
          .update({ followup_sent_at: new Date().toISOString() })
          .eq('id', booking.id);

        console.log(`✅ Follow-up (${lang}) sent for booking ${booking.id}`);
        results.push({ id: booking.id, status: 'sent', lang });
      } catch (err) {
        console.error(`❌ Follow-up failed for booking ${booking.id}:`, err);
        results.push({ id: booking.id, status: 'failed', error: err.message });
      }
    }

    return NextResponse.json({
      status: 'ok',
      sent: results.filter((r) => r.status === 'sent').length,
      results,
    });
  } catch (err) {
    console.error('❌ Follow-up cron fatal error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
