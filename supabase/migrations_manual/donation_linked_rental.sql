-- One piece of money that lives in two places (a cash donation that is also an Office Cash Flow earning) is linked, not duplicated:
-- both records stay, and totals count it once. donations.linked_rental_id points at the Creative Rentals row it is the same money as.
alter table donations add column if not exists linked_rental_id uuid;
-- The History Mill, Jul 2 2026, $30 cash ("Book Sales - Cash").
update donations set linked_rental_id = '812799d6-18f0-4266-b783-cfd1abba0eab' where id = '5794c09d-b313-446a-8889-2a5ca16d4ce1';
