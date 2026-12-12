CREATE TABLE public.trial_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  track text NOT NULL CHECK (track IN ('ayt-fen', 'tyt-fen', 'tyt-geometri')),
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 15),
  publisher text NOT NULL DEFAULT '' CHECK (char_length(publisher) <= 80),
  exam_date date,
  duration_minutes integer CHECK (duration_minutes BETWEEN 1 AND 600),
  errors jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(errors) = 'object' AND pg_column_size(errors) <= 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, track, position)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trial_exams TO authenticated;
GRANT ALL ON public.trial_exams TO service_role;

ALTER TABLE public.trial_exams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their trial exams" ON public.trial_exams FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their trial exams" ON public.trial_exams FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit their trial exams" ON public.trial_exams FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their trial exams" ON public.trial_exams FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TRIGGER trial_exams_touch_updated_at BEFORE UPDATE ON public.trial_exams FOR EACH ROW EXECUTE FUNCTION public.tg_touch_updated_at();