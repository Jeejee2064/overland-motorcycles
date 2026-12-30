'use client'

import { Analytics } from '@vercel/analytics/next';

// Never report URL fragments: re-booking links carry a personal token there.
export default function VercelAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split('#')[0] })} />;
}
