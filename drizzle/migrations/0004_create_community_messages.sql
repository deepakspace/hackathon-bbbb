CREATE TABLE public.community_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  author_name text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_messages_created_idx ON public.community_messages (created_at DESC);
CREATE INDEX community_messages_client_created_idx ON public.community_messages (client_id, created_at DESC);
GRANT ALL ON public.community_messages TO service_role;
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.read_community_messages(p_client uuid)
RETURNS TABLE (id uuid, author_name text, body text, created_at timestamptz, mine boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT m.id, m.author_name, m.body, m.created_at, (m.client_id = p_client) AS mine
  FROM public.community_messages AS m
  ORDER BY m.created_at DESC, m.id
  LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.read_community_messages(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_community_messages(uuid) TO anon, authenticated, service_role;