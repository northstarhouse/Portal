-- Assign cash box money to an operational area: a tag on each cash earning (Creative Rentals) and each Cash Log entry.
alter table "Creative Rentals" add column if not exists area text;
alter table "Cash Log" add column if not exists area text;
-- The two private docent tour earnings are now tagged Docents directly (replaces the copies made in Op Earnings).
update "Creative Rentals" set area = 'Docents' where name ilike 'private docent tours%' and area is null;
delete from "Op Earnings" where area = 'Docents' and notes = 'From Office Cash Flow earnings';
