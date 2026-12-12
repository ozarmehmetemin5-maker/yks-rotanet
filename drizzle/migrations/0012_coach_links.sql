CREATE TABLE public.coach_codes (
  coach_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE DEFAULT upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.coach_codes TO authenticated;
GRANT INSERT (coach_id) ON public.coach_codes TO authenticated;
GRANT ALL ON public.coach_codes TO service_role;
ALTER TABLE public.coach_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coaches read their own code" ON public.coach_codes FOR SELECT TO authenticated USING (coach_id = (select auth.uid()));
CREATE POLICY "Coaches create their own code" ON public.coach_codes FOR INSERT TO authenticated WITH CHECK (coach_id = (select auth.uid()));

CREATE TABLE public.coach_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coach_name text NOT NULL,
  student_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coach_id, student_id),
  CHECK (coach_id <> student_id)
);
CREATE INDEX coach_links_student_id_idx ON public.coach_links (student_id);
GRANT SELECT, DELETE ON public.coach_links TO authenticated;
GRANT ALL ON public.coach_links TO service_role;
ALTER TABLE public.coach_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach and student read their link" ON public.coach_links FOR SELECT TO authenticated USING (coach_id = (select auth.uid()) OR student_id = (select auth.uid()));
CREATE POLICY "Coach and student end their link" ON public.coach_links FOR DELETE TO authenticated USING (coach_id = (select auth.uid()) OR student_id = (select auth.uid()));

CREATE FUNCTION public.join_coach(_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _coach uuid;
  _id uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısın.'; END IF;
  SELECT coach_id INTO _coach FROM public.coach_codes WHERE code = upper(trim(_code));
  IF _coach IS NULL THEN RAISE EXCEPTION 'Bu koç kodu bulunamadı.'; END IF;
  IF _coach = _me THEN RAISE EXCEPTION 'Kendi koç kodunu kullanamazsın.'; END IF;
  INSERT INTO public.coach_links (coach_id, student_id, coach_name, student_name)
  VALUES (
    _coach, _me,
    (SELECT coalesce(nullif(display_name, ''), username) FROM public.profiles WHERE id = _coach),
    (SELECT coalesce(nullif(display_name, ''), username) FROM public.profiles WHERE id = _me)
  )
  ON CONFLICT (coach_id, student_id) DO UPDATE SET coach_name = excluded.coach_name, student_name = excluded.student_name
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_coach(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_coach(text) TO authenticated, service_role;

DROP POLICY "Owners read their trial exams" ON public.trial_exams;
CREATE POLICY "Owners and their coaches read trial exams" ON public.trial_exams FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR user_id IN (SELECT student_id FROM public.coach_links WHERE coach_id = (select auth.uid())));