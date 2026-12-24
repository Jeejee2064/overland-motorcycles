-- Split payments: when a payment link (full / initial / balance) is sent to
-- several riders, each rider gets their own share of the amount.
-- Run once in the Supabase SQL editor.
create table if not exists booking_payment_shares (
  booking_id     uuid not null references bookings(id) on delete cascade,
  pay_type       text not null,              -- full | initial | balance
  slot           int  not null,              -- 0 = main booker, i = rider i+1
  amount         numeric(10,2) not null,
  status         text not null default 'pending', -- pending | paid
  transaction_id text,
  paid_at        timestamptz,
  created_at     timestamptz not null default now(),
  primary key (booking_id, pay_type, slot)
);
alter table booking_payment_shares enable row level security; -- service role only
