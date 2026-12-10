CREATE TABLE public.feedback_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  topic text NOT NULL,
  message text NOT NULL,
  contact text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feedback_submissions_client_created_idx ON public.feedback_submissions (client_id, created_at DESC);
GRANT ALL ON public.feedback_submissions TO service_role;
ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;