-- Extra answers collected at ticket checkout. Quiz / trivia night sign-ups store { team_name, captain } here (blank = follow up).
alter table public.ticket_orders add column if not exists answers jsonb;
