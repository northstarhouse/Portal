-- Money that lives in two places is linked, not duplicated. Both records stay; totals count it once.
--   donations.linked_rental_id : a donation / sponsor payment that is the same money as an Office Cash Flow earning (e.g. The History Mill's book sales)
--   "Cash Log".linked_budget_id: a cash box payment that is the same money as an Operational Budget expense (e.g. Midsummer volunteer vouchers)
alter table donations add column if not exists linked_rental_id uuid;
alter table "Cash Log" add column if not exists linked_budget_id bigint;
-- The History Mill book sales (donation record = the sponsor's side, cash earning = the cash box side)
update donations set linked_rental_id = '44966641-428b-4535-9bcc-25afb7b51a29' where id = '215d34a9-f2e8-4c0d-8195-f6696c84bc29'; -- Mar 19 $20
update donations set linked_rental_id = 'cfe15b4d-ec65-4fea-ad19-ca82f0ecf221' where id = '2f20b13c-803e-49dd-bace-2dab03adf4df'; -- Oct 12 $6
-- (Jul 2 $30 was linked earlier.)
-- Event spending paid from the cash box (cash log row = the cash side, Op Budget row = the Events budget side)
update "Cash Log" set linked_budget_id = 47 where id = 13; -- Cocos $112, Midsummer Festival
update "Cash Log" set linked_budget_id = 48 where id = 12; -- Sweeney Weenies $140, Midsummer Festival
update "Cash Log" set linked_budget_id = 65 where id = 17; -- ABC License $50, Creatives Meetup

-- Second batch (matched by date). The cash side is the money that physically moved, so linked entries use the cash amount.
update "Cash Log" set linked_budget_id = 44 where id = 10; -- Walgreens print order $30 (budget "Prints" $30.46), Midsummer Festival
update "Cash Log" set linked_budget_id = 66 where id = 18; -- Sheriff Signature $35 (budget $33), Creatives Meetup
update "Cash Log" set linked_budget_id = 85 where id = 39; -- Money Order / ABC License $52 (budget $50), Rita Hosking February
update donations set linked_rental_id = '96f42103-1521-4235-ae17-2a74f02a191e' where id = '8d6d8ec8-7913-4145-990d-834b7d2d7333'; -- The History Mill book sales Mar 24 $190 = Mar 23 cash earning $191
