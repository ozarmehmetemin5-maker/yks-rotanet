-- Profiles: package and study goals
ALTER TABLE public.profiles
  ADD COLUMN package text CHECK (package IN ('soru', 'soru_koc', 'koc')),
  ADD COLUMN daily_goal_minutes integer NOT NULL DEFAULT 120 CHECK (daily_goal_minutes BETWEEN 10 AND 900),
  ADD COLUMN weekly_goal_minutes integer NOT NULL DEFAULT 600 CHECK (weekly_goal_minutes BETWEEN 30 AND 6000);
GRANT UPDATE (package, daily_goal_minutes, weekly_goal_minutes) ON public.profiles TO authenticated;

-- 20 trials per area
ALTER TABLE public.trial_exams DROP CONSTRAINT trial_exams_position_check;
ALTER TABLE public.trial_exams ADD CONSTRAINT trial_exams_position_check CHECK (position BETWEEN 1 AND 20);

-- Focus sessions
CREATE TABLE public.focus_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('stopwatch', 'countdown')),
  target_minutes integer CHECK (target_minutes BETWEEN 1 AND 600),
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  elapsed_seconds integer NOT NULL CHECK (elapsed_seconds BETWEEN 0 AND 86400),
  focused_seconds integer NOT NULL CHECK (focused_seconds >= 0),
  distraction_count integer NOT NULL DEFAULT 0 CHECK (distraction_count BETWEEN 0 AND 10000),
  events jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(events) = 'array' AND pg_column_size(events) <= 30000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (focused_seconds <= elapsed_seconds),
  CHECK (ended_at >= started_at)
);
CREATE INDEX focus_sessions_user_idx ON public.focus_sessions (user_id, started_at DESC);
GRANT SELECT, INSERT, DELETE ON public.focus_sessions TO authenticated;
GRANT ALL ON public.focus_sessions TO service_role;
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their focus sessions" ON public.focus_sessions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their focus sessions" ON public.focus_sessions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their focus sessions" ON public.focus_sessions FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- Study sessions (minutes that count in the arena)
CREATE TABLE public.study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  study_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Europe/Istanbul')::date),
  minutes integer NOT NULL CHECK (minutes BETWEEN 1 AND 720),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'focus')),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 120),
  focus_session_id uuid UNIQUE REFERENCES public.focus_sessions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_sessions_user_date_idx ON public.study_sessions (user_id, study_date DESC);
GRANT SELECT, INSERT, DELETE ON public.study_sessions TO authenticated;
GRANT UPDATE (minutes, note, study_date) ON public.study_sessions TO authenticated;
GRANT ALL ON public.study_sessions TO service_role;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and their coaches read study sessions" ON public.study_sessions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR user_id IN (SELECT student_id FROM public.coach_links WHERE coach_id = (select auth.uid())));
CREATE POLICY "Owners add their study sessions" ON public.study_sessions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit their study sessions" ON public.study_sessions FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their study sessions" ON public.study_sessions FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.tg_study_session_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
  _sum integer;
BEGIN
  IF new.study_date > _today THEN RAISE EXCEPTION 'Gelecek bir güne çalışma eklenemez.'; END IF;
  SELECT coalesce(sum(minutes), 0) INTO _sum FROM public.study_sessions WHERE user_id = new.user_id AND study_date = new.study_date AND id <> new.id;
  IF _sum + new.minutes > 960 THEN RAISE EXCEPTION 'Bir güne en fazla 16 saat çalışma eklenebilir.'; END IF;
  IF new.focus_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.focus_sessions WHERE id = new.focus_session_id AND user_id = new.user_id) THEN
    RAISE EXCEPTION 'Odak oturumu bulunamadı.';
  END IF;
  RETURN new;
END $$;
REVOKE EXECUTE ON FUNCTION public.tg_study_session_check() FROM public, anon, authenticated;
CREATE TRIGGER study_sessions_check BEFORE INSERT OR UPDATE ON public.study_sessions FOR EACH ROW EXECUTE FUNCTION public.tg_study_session_check();

-- Arena: at most 50 participants
CREATE TABLE public.arena_participants (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.arena_participants TO authenticated;
GRANT ALL ON public.arena_participants TO service_role;
ALTER TABLE public.arena_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read their own arena seat" ON public.arena_participants FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students take their own arena seat" ON public.arena_participants FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students leave the arena" ON public.arena_participants FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.tg_arena_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Serialises concurrent joins so the 51st can never slip in.
  PERFORM pg_advisory_xact_lock(hashtext('public.arena_participants'));
  IF (SELECT count(*) FROM public.arena_participants) >= 50 THEN
    RAISE EXCEPTION 'Çalışma Arenası dolu: en fazla 50 öğrenci katılabilir.';
  END IF;
  RETURN new;
END $$;
REVOKE EXECUTE ON FUNCTION public.tg_arena_limit() FROM public, anon, authenticated;
CREATE TRIGGER arena_participants_limit BEFORE INSERT ON public.arena_participants FOR EACH ROW EXECUTE FUNCTION public.tg_arena_limit();

-- Sample leaderboard rows, kept apart from real students
CREATE TABLE public.arena_samples (
  id smallint PRIMARY KEY,
  display_name text NOT NULL,
  today_minutes integer NOT NULL,
  week_minutes integer NOT NULL,
  total_minutes integer NOT NULL
);
GRANT SELECT ON public.arena_samples TO authenticated;
GRANT ALL ON public.arena_samples TO service_role;
ALTER TABLE public.arena_samples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read sample rows" ON public.arena_samples FOR SELECT TO authenticated USING (true);
INSERT INTO public.arena_samples (id, display_name, today_minutes, week_minutes, total_minutes)
SELECT g, 'Örnek Öğrenci ' || lpad(g::text, 2, '0'),
       20 + (g * 37 % 281),
       20 + (g * 37 % 281) + 120 + (g * 53 % 900),
       20 + (g * 37 % 281) + 120 + (g * 53 % 900) + 800 + (g * 97 % 6000)
FROM generate_series(1, 50) g;

CREATE FUNCTION public.arena_leaderboard() RETURNS TABLE (user_id uuid, display_name text, is_sample boolean, today_minutes integer, week_minutes integer, total_minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH d AS (SELECT (now() AT TIME ZONE 'Europe/Istanbul')::date AS today)
  SELECT p.user_id, coalesce(nullif(pr.display_name, ''), pr.username), false,
         coalesce(sum(s.minutes) FILTER (WHERE s.study_date = d.today), 0)::integer,
         coalesce(sum(s.minutes) FILTER (WHERE s.study_date >= date_trunc('week', d.today::timestamp)::date), 0)::integer,
         coalesce(sum(s.minutes), 0)::integer
  FROM public.arena_participants p
  CROSS JOIN d
  JOIN public.profiles pr ON pr.id = p.user_id
  LEFT JOIN public.study_sessions s ON s.user_id = p.user_id
  WHERE auth.uid() IS NOT NULL
  GROUP BY p.user_id, pr.display_name, pr.username
  UNION ALL
  SELECT NULL::uuid, a.display_name, true, a.today_minutes, a.week_minutes, a.total_minutes
  FROM public.arena_samples a WHERE auth.uid() IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.arena_leaderboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.arena_leaderboard() TO authenticated, service_role;

-- Campus chat
CREATE TABLE public.discussion_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  parent_id uuid REFERENCES public.discussion_messages(id) ON DELETE CASCADE,
  exam_type text NOT NULL CHECK (exam_type IN ('TYT', 'AYT')),
  subject text NOT NULL CHECK (subject IN ('matematik', 'geometri', 'fizik', 'kimya', 'biyoloji', 'turkce', 'tarih', 'cografya', 'felsefe', 'din')),
  topic text NOT NULL DEFAULT '' CHECK (char_length(topic) <= 80),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX discussion_messages_created_idx ON public.discussion_messages (created_at DESC);
CREATE INDEX discussion_messages_parent_idx ON public.discussion_messages (parent_id);
CREATE INDEX discussion_messages_user_idx ON public.discussion_messages (user_id);
GRANT SELECT, DELETE ON public.discussion_messages TO authenticated;
GRANT INSERT (user_id, parent_id, exam_type, subject, topic, content) ON public.discussion_messages TO authenticated;
GRANT ALL ON public.discussion_messages TO service_role;
ALTER TABLE public.discussion_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read campus chat" ON public.discussion_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Unblocked users post as themselves" ON public.discussion_messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND (select public.can_post()));
CREATE POLICY "Authors and admins remove messages" ON public.discussion_messages FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

CREATE FUNCTION public.tg_discussion_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _parent public.discussion_messages%ROWTYPE;
BEGIN
  SELECT coalesce(nullif(display_name, ''), username) INTO new.author_name FROM public.profiles WHERE id = new.user_id;
  IF new.author_name IS NULL THEN RAISE EXCEPTION 'Profil bulunamadı.'; END IF;
  IF new.parent_id IS NOT NULL THEN
    SELECT * INTO _parent FROM public.discussion_messages WHERE id = new.parent_id;
    IF _parent.id IS NULL THEN RAISE EXCEPTION 'Cevaplanan mesaj bulunamadı.'; END IF;
    IF _parent.parent_id IS NOT NULL THEN RAISE EXCEPTION 'Cevaplara cevap yazılamaz.'; END IF;
    new.exam_type := _parent.exam_type;
    new.subject := _parent.subject;
    new.topic := _parent.topic;
  END IF;
  RETURN new;
END $$;
REVOKE EXECUTE ON FUNCTION public.tg_discussion_message() FROM public, anon, authenticated;
CREATE TRIGGER discussion_messages_prepare BEFORE INSERT ON public.discussion_messages FOR EACH ROW EXECUTE FUNCTION public.tg_discussion_message();
ALTER PUBLICATION supabase_realtime ADD TABLE public.discussion_messages;

-- Reports can point at a chat message
ALTER TABLE public.reports ADD COLUMN message_id uuid REFERENCES public.discussion_messages(id) ON DELETE CASCADE;
CREATE INDEX reports_message_id_idx ON public.reports (message_id);
ALTER TABLE public.reports DROP CONSTRAINT reports_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_check CHECK (question_id IS NOT NULL OR comment_id IS NOT NULL OR message_id IS NOT NULL);

-- Coach authorisation: only the administrator's coaches may hand out a code
DROP POLICY "Coaches create their own code" ON public.coach_codes;
CREATE POLICY "Authorised coaches create their own code" ON public.coach_codes FOR INSERT TO authenticated
  WITH CHECK (coach_id = (select auth.uid()) AND ((select public.has_role((select auth.uid()), 'coach')) OR (select public.has_role((select auth.uid()), 'admin'))));

CREATE OR REPLACE FUNCTION public.join_coach(_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _coach uuid;
  _id uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısın.'; END IF;
  SELECT coach_id INTO _coach FROM public.coach_codes WHERE code = upper(trim(_code));
  IF _coach IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _coach AND role IN ('coach', 'admin')) THEN
    RAISE EXCEPTION 'Bu koç kodu bulunamadı.';
  END IF;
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

CREATE FUNCTION public.admin_set_coach(_user_id uuid, _coach boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Kullanıcı bulunamadı.'; END IF;
  IF _coach THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'coach') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'coach';
    IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin') THEN
      DELETE FROM public.coach_links WHERE coach_id = _user_id;
      DELETE FROM public.coach_codes WHERE coach_id = _user_id;
    END IF;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_coach(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_coach(uuid, boolean) TO authenticated, service_role;

CREATE FUNCTION public.admin_assign_student(_coach_id uuid, _student_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
  IF _coach_id = _student_id THEN RAISE EXCEPTION 'Koç kendi öğrencisi olamaz.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _coach_id AND role IN ('coach', 'admin')) THEN RAISE EXCEPTION 'Bu kullanıcı yetkili koç değil.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _student_id) THEN RAISE EXCEPTION 'Öğrenci bulunamadı.'; END IF;
  INSERT INTO public.coach_links (coach_id, student_id, coach_name, student_name)
  VALUES (
    _coach_id, _student_id,
    (SELECT coalesce(nullif(display_name, ''), username) FROM public.profiles WHERE id = _coach_id),
    (SELECT coalesce(nullif(display_name, ''), username) FROM public.profiles WHERE id = _student_id)
  )
  ON CONFLICT (coach_id, student_id) DO UPDATE SET coach_name = excluded.coach_name, student_name = excluded.student_name
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_assign_student(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_student(uuid, uuid) TO authenticated, service_role;

CREATE FUNCTION public.admin_list_coaches() RETURNS TABLE (user_id uuid, username text, display_name text, student_names text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
  RETURN QUERY
    SELECT r.user_id, p.username, p.display_name,
           coalesce((SELECT array_agg(l.student_name ORDER BY l.created_at) FROM public.coach_links l WHERE l.coach_id = r.user_id), '{}')
    FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id
    WHERE r.role = 'coach' ORDER BY p.username;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_list_coaches() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_coaches() TO authenticated, service_role;

-- Coach notes / study plan for a student
CREATE TABLE public.coach_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coach_notes_student_idx ON public.coach_notes (student_id, created_at DESC);
CREATE INDEX coach_notes_coach_idx ON public.coach_notes (coach_id);
GRANT SELECT, INSERT, DELETE ON public.coach_notes TO authenticated;
GRANT ALL ON public.coach_notes TO service_role;
ALTER TABLE public.coach_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach and student read notes" ON public.coach_notes FOR SELECT TO authenticated USING (coach_id = (select auth.uid()) OR student_id = (select auth.uid()));
CREATE POLICY "Coaches write notes for their students" ON public.coach_notes FOR INSERT TO authenticated
  WITH CHECK (coach_id = (select auth.uid()) AND student_id IN (SELECT l.student_id FROM public.coach_links l WHERE l.coach_id = (select auth.uid())));
CREATE POLICY "Coaches delete their notes" ON public.coach_notes FOR DELETE TO authenticated USING (coach_id = (select auth.uid()));