-- Starred vendors show first in their category (with a star) in the Portal's vendor list. The client guides are unchanged.
ALTER TABLE public.venue_vendors ADD COLUMN IF NOT EXISTS starred boolean NOT NULL DEFAULT false;
