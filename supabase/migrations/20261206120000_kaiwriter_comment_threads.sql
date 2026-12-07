-- KaiWriter Phase 7: comments anchored to text, with replies.
-- Additive only: existing comments keep working (no parent = a thread's first
-- comment; no quote = a comment made on the whole document).

ALTER TABLE public.kaiwriter_comments
  ADD COLUMN IF NOT EXISTS parent_id text,
  ADD COLUMN IF NOT EXISTS quote text;
