-- Empire Club events (inquiries 53 Spring Party, 54 Christmas Party, 63 Party): $1,200 rental with an $800 non-refundable booking down payment
-- (subtracted from the rental), the $400 remainder in two installments (5 and 3 months before), and an $800 refundable security deposit
-- (1 month before). Dates that have already passed are due now. Skips an event that already has a schedule. Safe to re-run.
insert into public.venue_payment_schedule (inquiry_id, kind, sequence, label, amount_cents, non_refundable, applies_to_rental, due_date, status)
select i.id, x.kind, x.seq, x.label, x.cents, x.nonref, x.rental,
       case when i.event_date is null or x.months = 0 then current_date else greatest(current_date, (i.event_date - x.months * interval '1 month')::date) end, 'due'
from public.venue_inquiries i
cross join (values
  ('initial', 0, 'Booking Down Payment', 80000, true, true, 0),
  ('installment', 1, '1st Installment', 20000, true, true, 5),
  ('installment', 2, '2nd Installment', 20000, true, true, 3),
  ('security_deposit', 3, 'Refundable Security Deposit', 80000, false, false, 1)
) as x(kind, seq, label, cents, nonref, rental, months)
where i.id in (53, 54, 63)
  and not exists (select 1 from public.venue_payment_schedule s where s.inquiry_id = i.id);
