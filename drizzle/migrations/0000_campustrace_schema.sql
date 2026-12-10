CREATE TABLE public.found_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  brand text,
  primary_color text,
  public_description text NOT NULL DEFAULT '',
  location text NOT NULL,
  found_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'available',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX found_items_status_created_idx ON public.found_items (status, created_at DESC);
GRANT SELECT ON public.found_items TO anon, authenticated;
GRANT ALL ON public.found_items TO service_role;
ALTER TABLE public.found_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read found items" ON public.found_items FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.found_item_secrets (
  found_item_id uuid PRIMARY KEY REFERENCES public.found_items(id) ON DELETE CASCADE,
  photo_ref text,
  distinctive_marks text[] NOT NULL DEFAULT '{}',
  private_details text NOT NULL DEFAULT '',
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  finder_name text NOT NULL DEFAULT 'Anonymous finder',
  finder_contact text NOT NULL DEFAULT '',
  finder_client_id text
);
GRANT ALL ON public.found_item_secrets TO service_role;
ALTER TABLE public.found_item_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lost_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL,
  owner_name text NOT NULL DEFAULT 'Anonymous',
  owner_contact text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  location text NOT NULL DEFAULT '',
  lost_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lost_reports_client_idx ON public.lost_reports (client_id, created_at DESC);
CREATE INDEX lost_reports_status_idx ON public.lost_reports (status);
GRANT ALL ON public.lost_reports TO service_role;
ALTER TABLE public.lost_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_report_id uuid NOT NULL REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_item_id uuid NOT NULL REFERENCES public.found_items(id) ON DELETE CASCADE,
  confidence integer NOT NULL DEFAULT 0,
  reasoning text NOT NULL DEFAULT '',
  breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  handover jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lost_report_id, found_item_id)
);
CREATE INDEX matches_found_item_idx ON public.matches (found_item_id);
GRANT ALL ON public.matches TO service_role;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL,
  match_id uuid REFERENCES public.matches(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'in_app',
  recipient text NOT NULL DEFAULT '',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_client_idx ON public.notifications (client_id, created_at DESC);
CREATE INDEX notifications_match_idx ON public.notifications (match_id);
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.agent_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  agent text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'success',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.agent_logs TO anon, authenticated;
GRANT ALL ON public.agent_logs TO service_role;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read agent logs" ON public.agent_logs FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.found_items (id, title, category, brand, primary_color, public_description, location, found_at) VALUES
 ('10000000-0000-0000-0000-000000000001','OnePlus Nord phone','Phone','OnePlus','Blue','A OnePlus Nord smartphone in a protective case, handed in at the library help desk.','Library', now() - interval '3 hours'),
 ('10000000-0000-0000-0000-000000000002','Black boAt earbuds case','Earbuds','boAt','Black','A black boAt wireless earbuds charging case found on a table.','Canteen', now() - interval '5 hours'),
 ('10000000-0000-0000-0000-000000000003','Student ID card','ID Card',NULL,'White','A student identity card on a lanyard, found in the corridor.','Block A', now() - interval '1 day'),
 ('10000000-0000-0000-0000-000000000004','Casio watch','Watch','Casio','Silver','A Casio digital wristwatch left on a bench.','Sports Complex', now() - interval '26 hours'),
 ('10000000-0000-0000-0000-000000000005','Blue backpack','Bag','Wildcraft','Blue','A blue backpack left behind on a seat after an event.','Auditorium', now() - interval '2 days'),
 ('10000000-0000-0000-0000-000000000006','Keys with a Marvel keychain','Keys',NULL,'Silver','A bunch of keys on a ring with a Marvel-themed keychain.','Parking Lot', now() - interval '8 hours');

INSERT INTO public.found_item_secrets (found_item_id, distinctive_marks, private_details, questions, finder_name, finder_contact) VALUES
 ('10000000-0000-0000-0000-000000000001', ARRAY['clear transparent case','metro card tucked inside the case','small yellow smiley sticker on the back'], 'Teal-blue OnePlus Nord in a clear case. A metro travel card is tucked inside the back of the case and there is a small yellow smiley-face sticker on the back.', '[{"question":"Something is tucked inside the back of the phone case. What is it?","expected_answer":"A metro (travel) card"},{"question":"What sticker is on the back of the phone, and what colour is it?","expected_answer":"A yellow smiley-face sticker"}]', 'Priya (Library desk)', 'library.desk@campus.edu'),
 ('10000000-0000-0000-0000-000000000002', ARRAY['red heart sticker on the lid','initials RK scratched near the bottom'], 'Matte black boAt earbuds case with a small red heart sticker on the lid and the initials RK scratched into the plastic.', '[{"question":"What sticker is on the lid of the case?","expected_answer":"A red heart sticker"},{"question":"Which initials are scratched into the case?","expected_answer":"RK"}]', 'Arjun M.', 'arjun.m@campus.edu'),
 ('10000000-0000-0000-0000-000000000003', ARRAY['blue lanyard','name Ananya Sharma','ID number NIT-2023-4721','Computer Science department'], 'Northfield Institute of Technology student ID for Ananya Sharma, Department of Computer Science, ID No NIT-2023-4721, on a blue lanyard.', '[{"question":"What are the last 4 digits of the ID number on the card?","expected_answer":"4721"},{"question":"Which department is printed on the card?","expected_answer":"Computer Science"}]', 'Security Office', 'security@campus.edu'),
 ('10000000-0000-0000-0000-000000000004', ARRAY['olive green nylon strap','CLASS OF 2024 engraved on the back plate'], 'Silver retro Casio digital watch with an olive green nylon strap. The steel back plate is engraved CLASS OF 2024.', '[{"question":"What is engraved on the back of the watch?","expected_answer":"CLASS OF 2024"},{"question":"What colour and material is the strap?","expected_answer":"Olive green nylon (fabric) strap"}]', 'Coach Ravi', 'sports.office@campus.edu'),
 ('10000000-0000-0000-0000-000000000005', ARRAY['NASA patch on the front pocket','yellow carabiner clipped to the main zipper'], 'Royal blue Wildcraft backpack with a round NASA patch sewn on the front pocket and a yellow carabiner clipped to the main zipper.', '[{"question":"What patch is sewn on the front pocket?","expected_answer":"A NASA patch"},{"question":"What is clipped to the main zipper, and what colour is it?","expected_answer":"A yellow carabiner"}]', 'Meera (Events team)', 'events@campus.edu'),
 ('10000000-0000-0000-0000-000000000006', ARRAY['Iron Man helmet keychain','three keys','one key with a red rubber cap'], 'Three keys on a ring with an Iron Man helmet keychain. One key has a red rubber cap.', '[{"question":"Which Marvel character is on the keychain?","expected_answer":"Iron Man"},{"question":"How many keys are on the ring?","expected_answer":"Three (3)"}]', 'Parking attendant', 'parking@campus.edu');