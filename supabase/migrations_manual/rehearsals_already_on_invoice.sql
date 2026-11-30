-- Three 2027 weddings already have a "Rehearsal Package" on their HoneyBook invoice (the invoice totals are correct). Record each rehearsal
-- as confirmed for the day before the wedding, so: no automatic rehearsal offer is emailed to them, the date is claimed (no other couple is
-- offered it), their client page shows the rehearsal, and it counts as a rehearsal. No charge is added: it is already in the invoice.
insert into public.venue_rehearsals (inquiry_id, wedding_date, rehearsal_date, status, price_cents, duration, confirmed_at, charge_ref, reason)
select v.inquiry_id, v.wedding_date, v.rehearsal_date, 'confirmed', v.price_cents, '5 hours', now(), 'included in the HoneyBook invoice (Rehearsal Package)', 'Booked with the wedding; already on the invoice'
from (values
  (33, date '2027-04-23', date '2027-04-22', 100000),
  (41, date '2027-05-28', date '2027-05-27',  90000),
  (39, date '2027-06-11', date '2027-06-10',  90000)
) as v(inquiry_id, wedding_date, rehearsal_date, price_cents)
where not exists (select 1 from public.venue_rehearsals r where r.inquiry_id = v.inquiry_id);
