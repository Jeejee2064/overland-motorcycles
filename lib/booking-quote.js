// Server only: recomputes a booking price from the database. Amounts sent by the
// browser must never be charged or stored.
import { DEFAULT_PRICING, PRICING_MODELS, tiersForRental, computeRentalPrice, promoAmount, computeQuote } from '@/lib/pricing';

const MAX_BIKES = { Himalayan: 6, CFMoto700: 1 };
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD' → UTC timestamp, or null if it isn't a real calendar date.
function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) ? time : null;
}

export async function findActivePromo(supabase, code) {
  if (typeof code !== 'string' || !code.trim()) return null;
  const wanted = code.trim().toLowerCase();
  const { data } = await supabase
    .from('promo_codes')
    .select('*')
    .eq('active', true)
    .ilike('code', code.trim())
    .single();
  // ilike is only used to ignore case. It also reads %, _ and * (PostgREST) as
  // wildcards, so require the very code that was typed.
  return data?.code?.trim().toLowerCase() === wanted ? data : null;
}

// Returns { quote, days, bikes, promo } or { error, status, code? }.
export async function quoteBooking(supabase, { model, startDate, endDate, bikeQuantity, promoCode }) {
  const bikes = Number(bikeQuantity);
  if (!Number.isInteger(bikes) || bikes < 1 || bikes > MAX_BIKES[model]) {
    return { error: 'Invalid number of motorcycles', status: 400 };
  }

  const start = parseDate(startDate);
  const end   = parseDate(endDate);
  if (start === null || end === null) return { error: 'Invalid dates', status: 400 };
  const days = Math.round((end - start) / DAY_MS) + 1;
  if (days < 2) return { error: 'Minimum rental is 2 days', status: 400 };
  // The page asks for 48h notice in the visitor's time zone; one day of slack
  // here (Panama time, UTC-5) so that no legitimate booking is rejected.
  const todayInPanama = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (start < parseDate(todayInPanama) + DAY_MS) return { error: 'Start date is too soon', status: 400 };

  const [tiersRes, periodsRes] = await Promise.all([
    supabase.from('pricing_tiers').select('model, days, price'),
    supabase.from('pricing_periods').select('start_date, end_date, tiers'),
  ]);
  if (tiersRes.error) {
    console.error('Error reading pricing_tiers:', tiersRes.error);
    return { error: 'Failed to load pricing', status: 500 };
  }
  if (periodsRes.error) console.error('Error reading pricing_periods:', periodsRes.error);

  const pricing = { ...DEFAULT_PRICING };
  for (const m of PRICING_MODELS) {
    const rows = tiersRes.data.filter((r) => r.model === m);
    if (rows.length > 0) pricing[m] = rows.map((r) => ({ days: r.days, price: Number(r.price) }));
  }
  const tiers = tiersForRental(pricing, periodsRes.data ?? [], model, startDate);
  const rentalTotal = computeRentalPrice(tiers, days) * bikes;

  let promo = null;
  if (promoCode) {
    promo = await findActivePromo(supabase, promoCode);
    if (!promo) return { error: 'This promo code is no longer valid', status: 409, code: 'PROMO_INVALID' };
  }
  const promoDiscount = promo ? promoAmount(promo.discount_type, promo.discount_value, rentalTotal) : 0;

  return { quote: computeQuote({ rentalTotal, promoDiscount, bikes }), days, bikes, promo };
}
