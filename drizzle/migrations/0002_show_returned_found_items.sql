CREATE OR REPLACE FUNCTION public.read_public_found_items()
 RETURNS TABLE(id uuid, title text, category text, brand text, primary_color text, public_description text, location text, found_at timestamp with time zone, status text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT f.id, f.title, f.category, f.brand, f.primary_color, f.public_description, f.location, f.found_at, f.status, f.created_at
  FROM public.found_items AS f
  WHERE f.status IN ('available', 'claimed', 'returned')
  ORDER BY f.created_at DESC, f.id
  LIMIT 60;
$function$;