// Server only. Per-visitor limits for public endpoints, stored in Supabase so
// that they hold across serverless instances. Fails open: a limiter problem must
// never take the site's forms or the admin login down.
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const DAY_MS = 24 * 60 * 60 * 1000;

function keyFor(bucket, request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(`${bucket}|${ip}`).digest('hex');
}

export async function isLimited(bucket, request, { max, windowMs }) {
  const { count, error } = await supabase
    .from('rate_limits')
    .select('id', { count: 'exact', head: true })
    .eq('key_hash', keyFor(bucket, request))
    .gte('created_at', new Date(Date.now() - windowMs).toISOString());
  if (error) console.error('Rate limit check failed:', error);
  return !error && count >= max;
}

export async function recordHit(bucket, request) {
  await supabase.from('rate_limits').delete().lt('created_at', new Date(Date.now() - DAY_MS).toISOString());
  const { error } = await supabase.from('rate_limits').insert({ key_hash: keyFor(bucket, request) });
  if (error) console.error('Rate limit record failed:', error);
}

// Check and count in one call, for public forms.
export async function overLimit(bucket, request, rule) {
  if (await isLimited(bucket, request, rule)) return true;
  await recordHit(bucket, request);
  return false;
}
