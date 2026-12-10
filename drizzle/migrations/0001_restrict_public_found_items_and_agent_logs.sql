CREATE OR REPLACE FUNCTION public.read_public_found_items()
RETURNS TABLE (id uuid, title text, category text, brand text, primary_color text, public_description text, location text, found_at timestamptz, status text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT f.id, f.title, f.category, f.brand, f.primary_color, f.public_description, f.location, f.found_at, f.status, f.created_at
  FROM public.found_items AS f
  WHERE f.status IN ('available', 'claimed')
  ORDER BY f.created_at DESC, f.id
  LIMIT 60;
$$;
REVOKE ALL ON FUNCTION public.read_public_found_items() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_public_found_items() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.read_public_agent_logs()
RETURNS TABLE (id bigint, agent text, message text, status text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT l.id, l.agent, l.message, l.status, l.created_at
  FROM public.agent_logs AS l
  WHERE l.agent IN ('Vision Agent', 'Matcher Agent', 'Verifier Agent', 'Coordinator Agent')
    AND l.status IN ('running', 'success', 'warn', 'error')
  ORDER BY l.id DESC
  LIMIT 80;
$$;
REVOKE ALL ON FUNCTION public.read_public_agent_logs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_public_agent_logs() TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can read found items" ON public.found_items;
DROP POLICY IF EXISTS "Anyone can read agent logs" ON public.agent_logs;
REVOKE ALL PRIVILEGES ON TABLE public.found_items, public.agent_logs FROM anon, authenticated;
GRANT ALL ON TABLE public.found_items, public.agent_logs TO service_role;
ALTER TABLE public.found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;