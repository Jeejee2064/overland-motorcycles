// Builds the "returning customer" list from past bookings (there is no customers table).

// Unfinished online checkouts, holds and cancellations don't make someone a customer.
const IGNORED_STATUSES = ['pending', 'failed', 'cancelled'];
const FIELDS = ['first_name', 'last_name', 'email', 'phone', 'country'];

export const normalizeText = (value) =>
  String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const digits = (value) => String(value ?? '').replace(/\D/g, '');

/**
 * One entry per person, sorted by name. Bookings are matched on email; phone or
 * name are only used when an email is missing on one side.
 */
export function buildCustomers(bookings = []) {
  const customers = [];
  const byEmail = new Map();
  const byPhone = new Map();
  const byName = new Map();

  const newestFirst = bookings
    .filter((b) => !IGNORED_STATUSES.includes(b.status))
    .sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));

  for (const booking of newestFirst) {
    const email = String(booking.email ?? '').trim().toLowerCase();
    const phone = digits(booking.phone).length >= 7 ? digits(booking.phone) : '';
    const name  = normalizeText(`${booking.first_name ?? ''} ${booking.last_name ?? ''}`);
    if (!email && !phone && !name) continue;

    let customer = email ? byEmail.get(email) : undefined;
    if (!customer && phone) {
      const match = byPhone.get(phone);
      if (match && (!email || !match.email)) customer = match;
    }
    if (!customer && !email && !phone) customer = byName.get(name);

    if (!customer) {
      customer = {
        id: booking.id,
        first_name: '', last_name: '', email: '', phone: '', country: '',
        rentals: 0, lastRental: booking.start_date,
      };
      customers.push(customer);
    }

    customer.rentals += 1;
    // Newest booking wins; older ones only fill the gaps.
    for (const field of FIELDS) {
      if (!customer[field]) customer[field] = String(booking[field] ?? '').trim();
    }
    if (email) byEmail.set(email, customer);
    if (phone && !byPhone.has(phone)) byPhone.set(phone, customer);
    if (name && !byName.has(name)) byName.set(name, customer);
  }

  return customers
    .map((c) => ({
      ...c,
      name: `${c.first_name} ${c.last_name}`.trim() || c.email || c.phone,
      search: normalizeText(`${c.first_name} ${c.last_name} ${c.first_name} ${c.email} ${c.country}`),
      phoneDigits: digits(c.phone),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/** Every word typed must appear; a number also matches the phone, spaces ignored. */
export function filterCustomers(customers, query) {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (words.length === 0) return customers;
  const asPhone = /^[+\d\s().-]+$/.test(query) ? digits(query) : '';
  return customers.filter(
    (c) => (asPhone && c.phoneDigits.includes(asPhone)) || words.every((w) => c.search.includes(w))
  );
}
