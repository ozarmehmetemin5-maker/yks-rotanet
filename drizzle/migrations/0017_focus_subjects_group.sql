ALTER TABLE public.focus_sessions
  ADD COLUMN subject_name text NOT NULL DEFAULT '' CHECK (char_length(subject_name) <= 40),
  ADD COLUMN subject_color text NOT NULL DEFAULT '' CHECK (char_length(subject_color) <= 20);

CREATE TABLE public.focus_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  subjects jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(subjects) = 'array' AND jsonb_array_length(subjects) <= 20 AND octet_length(subjects::text) <= 4000),
  links jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(links) = 'array' AND jsonb_array_length(links) <= 10 AND octet_length(links::text) <= 6000),
  tools text[] NOT NULL DEFAULT ARRAY['hesap','sozluk','ozet','belge'] CHECK (cardinality(tools) <= 10),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 4000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.focus_settings TO authenticated;
GRANT ALL ON public.focus_settings TO service_role;
ALTER TABLE public.focus_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their focus settings" ON public.focus_settings FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their focus settings" ON public.focus_settings FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their focus settings" ON public.focus_settings FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.focus_status (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('studying', 'break')),
  subject_name text NOT NULL DEFAULT '' CHECK (char_length(subject_name) <= 40),
  live_seconds integer NOT NULL DEFAULT 0 CHECK (live_seconds BETWEEN 0 AND 86400),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.focus_status TO authenticated;
GRANT ALL ON public.focus_status TO service_role;
ALTER TABLE public.focus_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their focus status" ON public.focus_status FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their focus status" ON public.focus_status FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their focus status" ON public.focus_status FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners clear their focus status" ON public.focus_status FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- The clock of a status row is always the server's, so nobody can look active without a recent heartbeat.
CREATE FUNCTION public.tg_focus_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  new.updated_at := now();
  RETURN new;
END $$;
CREATE TRIGGER focus_status_touch BEFORE INSERT OR UPDATE ON public.focus_status FOR EACH ROW EXECUTE FUNCTION public.tg_focus_touch();
CREATE TRIGGER focus_settings_touch BEFORE INSERT OR UPDATE ON public.focus_settings FOR EACH ROW EXECUTE FUNCTION public.tg_focus_touch();

-- Live study group: arena members with today's focus time and what they are doing now.
CREATE FUNCTION public.focus_group() RETURNS TABLE (user_id uuid, display_name text, today_seconds integer, status text, subject_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH d AS (SELECT (now() AT TIME ZONE 'Europe/Istanbul')::date AS today)
  SELECT p.user_id,
         coalesce(nullif(pr.display_name, ''), pr.username),
         (coalesce((SELECT sum(f.focused_seconds) FROM public.focus_sessions f
                    WHERE f.user_id = p.user_id AND (f.started_at AT TIME ZONE 'Europe/Istanbul')::date = d.today), 0)
          + CASE WHEN st.user_id IS NOT NULL THEN st.live_seconds ELSE 0 END)::integer,
         coalesce(st.status, 'offline'),
         coalesce(st.subject_name, '')
  FROM public.arena_participants p
  CROSS JOIN d
  JOIN public.profiles pr ON pr.id = p.user_id
  LEFT JOIN public.focus_status st ON st.user_id = p.user_id AND st.updated_at > now() - interval '90 seconds'
  WHERE auth.uid() IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.focus_group() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.focus_group() TO authenticated, service_role;