import { NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, TOURS_SESSION_COOKIE, createAdminSessionToken, safeCompare } from '@/lib/admin-auth';
import { isLimited, recordHit } from '@/lib/rate-limit';

export async function POST(request) {
  // Only failed attempts count: 10 per 15 minutes per address.
  const rule = { max: 10, windowMs: 15 * 60 * 1000 };
  if (await isLimited('login', request, rule)) {
    return NextResponse.json({ success: false, error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
  }

  const { password } = await request.json();

  let role = null;
  if (password && process.env.PSWD_ADMIN && safeCompare(password, process.env.PSWD_ADMIN)) role = 'admin';
  else if (password && process.env.PSWD_CORONADO && safeCompare(password, process.env.PSWD_CORONADO)) role = 'coronado';
  else if (password && process.env.PSWD_TOURS && safeCompare(password, process.env.PSWD_TOURS)) role = 'tours';

  if (!role) {
    await recordHit('login', request);
    return NextResponse.json({ success: false }, { status: 401 });
  }

  const { token, maxAge } = await createAdminSessionToken(role);

  const res = NextResponse.json({ success: true, role });
  res.cookies.set(role === 'tours' ? TOURS_SESSION_COOKIE : ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  });

  return res;
}
