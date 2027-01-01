-- Applied: money_ledger_base no longer counts a website brick order twice. Each brick order is mirrored into donations (source_ticket_order_id),
-- so the ticket_orders part of the view now skips any order that already has a donation row. (5 brick orders, $1,467.70, were double counted in Money In.)
create or replace view public.money_ledger_base as SELECT 'op_budget'::text AS src,
    (b.id)::text AS src_id,
    b.date,
    'out'::text AS direction,
    COALESCE(( SELECT cl.amount
           FROM "Cash Log" cl
          WHERE (cl.linked_budget_id = b.id)
         LIMIT 1), b.amount, (0)::numeric) AS amount,
    COALESCE(NULLIF(btrim(b.area), ''::text), 'Unassigned'::text) AS area,
    NULL::text AS type,
        CASE
            WHEN (b.type = 'In-Kind'::text) THEN 'in_kind'::text
            WHEN (EXISTS ( SELECT 1
               FROM "Cash Log" cl
              WHERE (cl.linked_budget_id = b.id))) THEN 'cash_box'::text
            WHEN COALESCE(b.needs_reimbursement, false) THEN 'reimbursement'::text
            ELSE 'nsh_direct'::text
        END AS paid_from,
    NULL::text AS received_into,
    NULL::text AS who,
    b.description,
    b.event_name AS event,
    ( SELECT ('Cash log: '::text || cl.description)
           FROM "Cash Log" cl
          WHERE (cl.linked_budget_id = b.id)
         LIMIT 1) AS linked_to
   FROM "Op Budget" b
  WHERE (NOT (EXISTS ( SELECT 1
           FROM op_budget_held h
          WHERE (h.id = b.id))))
UNION ALL
 SELECT 'cash_log'::text AS src,
    (c.id)::text AS src_id,
    c.date,
        CASE
            WHEN (c.direction = 'In'::text) THEN 'in'::text
            ELSE 'out'::text
        END AS direction,
    COALESCE(c.amount, (0)::numeric) AS amount,
    COALESCE(NULLIF(btrim(c.area), ''::text),
        CASE
            WHEN (c.direction = 'In'::text) THEN NULL::text
            ELSE 'Unassigned'::text
        END) AS area,
        CASE
            WHEN (c.direction = 'In'::text) THEN 'other'::text
            ELSE NULL::text
        END AS type,
        CASE
            WHEN (c.direction = 'In'::text) THEN NULL::text
            ELSE 'cash_box'::text
        END AS paid_from,
        CASE
            WHEN (c.direction = 'In'::text) THEN 'cash_box'::text
            ELSE NULL::text
        END AS received_into,
    NULL::text AS who,
    c.description,
    NULL::text AS event,
    NULL::text AS linked_to
   FROM "Cash Log" c
  WHERE ((c.linked_budget_id IS NULL) OR (EXISTS ( SELECT 1
           FROM op_budget_held h
          WHERE (h.id = c.linked_budget_id))))
UNION ALL
 SELECT 'donations'::text AS src,
    (d.id)::text AS src_id,
    d.date,
    'in'::text AS direction,
    COALESCE(lr.amount, d.amount) AS amount,
    NULL::text AS area,
        CASE
            WHEN (d.type = 'Brick Purchase'::text) THEN 'brick'::text
            WHEN (d.type = 'Sponsorship'::text) THEN 'sponsorship'::text
            WHEN (d.type ~~* 'Membership%'::text) THEN 'membership'::text
            ELSE 'donation'::text
        END AS type,
    NULL::text AS paid_from,
        CASE
            WHEN (d.linked_rental_id IS NOT NULL) THEN 'cash_box'::text
            ELSE
            CASE d.payment_type
                WHEN 'Website'::text THEN 'paypal'::text
                WHEN 'Cash'::text THEN 'cash_box'::text
                WHEN 'Check'::text THEN 'check'::text
                WHEN 'Credit Card'::text THEN 'bank'::text
                WHEN 'ACH'::text THEN 'bank'::text
                ELSE 'other'::text
            END
        END AS received_into,
    dn.formal_name AS who,
    d.donation_notes AS description,
    d.event_name AS event,
        CASE
            WHEN (d.linked_rental_id IS NOT NULL) THEN ('Cash flow: '::text || COALESCE(lr.name, 'earning'::text))
            ELSE NULL::text
        END AS linked_to
   FROM ((donations d
     LEFT JOIN donors dn ON ((dn.id = d.donor_id)))
     LEFT JOIN "Creative Rentals" lr ON ((lr.id = d.linked_rental_id)))
  WHERE (COALESCE(d.amount, (0)::numeric) > (0)::numeric)
UNION ALL
 SELECT 'ticket_orders'::text AS src,
    (o.id)::text AS src_id,
    ((o.created_at AT TIME ZONE 'America/Los_Angeles'::text))::date AS date,
    'in'::text AS direction,
    (COALESCE(o.net_amount, o.amount))::numeric AS amount,
    NULL::text AS area,
        CASE
            WHEN (o.event_title ~~* '%brick%'::text) THEN 'brick'::text
            ELSE 'events'::text
        END AS type,
    NULL::text AS paid_from,
    'paypal'::text AS received_into,
    o.buyer_name AS who,
    (
        CASE
            WHEN (o.event_title ~~* '%brick%'::text) THEN 'Brick x'::text
            ELSE 'Tickets x'::text
        END || COALESCE(o.quantity, 1)) AS description,
    o.event_title AS event,
    NULL::text AS linked_to
   FROM ticket_orders o
  WHERE ((o.kind = 'paid'::text) AND (o.status = 'completed'::text) AND (NOT (EXISTS ( SELECT 1 FROM donations dd WHERE (dd.source_ticket_order_id = o.id)))))
UNION ALL
 SELECT 'op_earnings'::text AS src,
    (e.id)::text AS src_id,
    e.date,
    'in'::text AS direction,
    COALESCE(e.amount, (0)::numeric) AS amount,
    NULL::text AS area,
    'events'::text AS type,
    NULL::text AS paid_from,
    'other'::text AS received_into,
    NULL::text AS who,
    e.earning_source AS description,
    e.event,
    NULL::text AS linked_to
   FROM "Op Earnings" e
  WHERE (COALESCE(e.earning_source, ''::text) <> 'Website tickets'::text)
UNION ALL
 SELECT 'creative_rentals'::text AS src,
    (r.id)::text AS src_id,
    r.date,
    'in'::text AS direction,
    COALESCE(r.amount, (0)::numeric) AS amount,
    NULLIF(btrim(r.area), ''::text) AS area,
    'class_fees'::text AS type,
    NULL::text AS paid_from,
        CASE r.payment_type
            WHEN 'Cash'::text THEN 'cash_box'::text
            WHEN 'Check'::text THEN 'check'::text
            WHEN 'Credit Card'::text THEN 'bank'::text
            WHEN 'PayPal'::text THEN 'paypal'::text
            ELSE 'other'::text
        END AS received_into,
    NULL::text AS who,
    r.name AS description,
    NULL::text AS event,
    NULL::text AS linked_to
   FROM "Creative Rentals" r
  WHERE (NOT (EXISTS ( SELECT 1
           FROM donations d
          WHERE (d.linked_rental_id = r.id))))
UNION ALL
 SELECT 'venue_payments'::text AS src,
    (p.id)::text AS src_id,
    ((p.created_at AT TIME ZONE 'America/Los_Angeles'::text))::date AS date,
    'in'::text AS direction,
    (COALESCE(p.amount_cents, (0)::numeric) / 100.0) AS amount,
    NULL::text AS area,
    'venue'::text AS type,
    NULL::text AS paid_from,
    'paypal'::text AS received_into,
    p.payer_name AS who,
    'Venue rental payment'::text AS description,
    NULL::text AS event,
    NULL::text AS linked_to
   FROM ledger_venue_payments() p(id, created_at, amount_cents, payer_name)
UNION ALL
 SELECT 'venue_manual'::text AS src,
    (((f.id)::text || ':'::text) || COALESCE((m.value ->> 'id'::text), (m.ordinality)::text)) AS src_id,
    ((m.value ->> 'date'::text))::date AS date,
    'in'::text AS direction,
    (((m.value ->> 'cents'::text))::numeric / 100.0) AS amount,
    NULL::text AS area,
    'venue'::text AS type,
    NULL::text AS paid_from,
        CASE
            WHEN (COALESCE((m.value ->> 'note'::text), ''::text) ~~* '%paypal%'::text) THEN 'paypal'::text
            ELSE 'other'::text
        END AS received_into,
    NULLIF(btrim(vi.name), ''::text) AS who,
    COALESCE(NULLIF((m.value ->> 'note'::text), ''::text), 'Venue rental payment (logged by hand)'::text) AS description,
    NULL::text AS event,
    NULL::text AS linked_to
   FROM ((nsh_form_responses f
     LEFT JOIN venue_inquiries vi ON ((vi.prebooking_form_response_id = f.id)))
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN (jsonb_typeof((f.answers #> '{__venue_checklist,manual_payments}'::text[])) = 'array'::text) THEN (f.answers #> '{__venue_checklist,manual_payments}'::text[])
            ELSE '[]'::jsonb
        END) WITH ORDINALITY m(value, ordinality))
  WHERE ((COALESCE(((m.value ->> 'cents'::text))::numeric, (0)::numeric) > (0)::numeric) AND ((m.value ->> 'date'::text) ~ '^\d{4}-\d{2}-\d{2}'::text) AND (NOT (EXISTS ( SELECT 1
           FROM ledger_venue_pp_ids() k(pp)
          WHERE (k.pp = (m.value ->> 'id'::text))))))
UNION ALL
 SELECT 'sponsor_cash'::text AS src,
    (k.id)::text AS src_id,
    k.date,
    'in'::text AS direction,
    COALESCE(k.value, (0)::numeric) AS amount,
    NULL::text AS area,
    'sponsorship'::text AS type,
    NULL::text AS paid_from,
    'other'::text AS received_into,
    s."Business Name" AS who,
    k.description,
    NULL::text AS event,
    NULL::text AS linked_to
   FROM ("Sponsor In-Kind" k
     JOIN "Sponsors" s ON ((s.id = k.sponsor_id)))
  WHERE ((k.contribution_type = 'Monetary Value'::text) AND (COALESCE(k.value, (0)::numeric) > (0)::numeric) AND (NOT (EXISTS ( SELECT 1
           FROM donations d
          WHERE (d.sponsor_inkind_id = k.id)))));
alter view public.money_ledger_base set (security_invoker = true);
