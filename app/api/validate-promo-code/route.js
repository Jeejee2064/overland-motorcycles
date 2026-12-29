// app/api/validate-promo-code/route.js
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { promoAmount } from '@/lib/pricing';
import { findActivePromo } from '@/lib/booking-quote';
import { overLimit } from '@/lib/rate-limit';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

export async function POST(req) {
  try {
    if (await overLimit('promo', req, { max: 30, windowMs: 60 * 60 * 1000 })) {
      return NextResponse.json({ valid: false, error: 'Too many attempts. Please try again later.' });
    }

    const { code, totalBeforeDiscount } = await req.json();

    if (!code) {
      return NextResponse.json({ valid: false, error: 'No code provided.' });
    }

    const data = await findActivePromo(supabase, code);
    if (!data) {
      return NextResponse.json({ valid: false, error: 'Invalid promo code.' });
    }

    const discountAmount = promoAmount(data.discount_type, data.discount_value, totalBeforeDiscount);

    return NextResponse.json({
      valid: true,
      discountType:  data.discount_type,
      discountValue: data.discount_value,
      discountAmount,
      codeId:        data.id,
    });
  } catch (err) {
    console.error('[validate-promo-code]', err);
    return NextResponse.json({ valid: false, error: 'Server error. Please try again.' });
  }
}