import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin-auth';
import { routing } from '@/routing';
import NewBookingPage from '@/components/admin/booking/NewBookingPage';

export const metadata = {
  title: 'New booking',
  robots: { index: false, follow: false },
};

export default async function AdminNewBookingPage({ params }) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const { valid, role } = await verifyAdminSessionToken(token);

  if (!valid) {
    const prefix = locale === routing.defaultLocale ? '' : `/${locale}`;
    redirect(`${prefix}/admin`);
  }

  return <NewBookingPage role={role} />;
}
