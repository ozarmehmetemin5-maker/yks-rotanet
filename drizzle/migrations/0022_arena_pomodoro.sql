CREATE TABLE public.pomodoro_timers (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 session_id uuid NOT NULL DEFAULT gen_random_uuid(),
 phase text NOT NULL DEFAULT 'work' CHECK (phase IN ('work','break')),
 status text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','running','paused','done')),
 duration_seconds integer NOT NULL DEFAULT 1500 CHECK (duration_seconds IN (300,600,1500,3000)),
 elapsed_seconds integer NOT NULL DEFAULT 0 CHECK (elapsed_seconds >= 0 AND elapsed_seconds <= duration_seconds),
 running_since timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pomodoro_timers TO authenticated;
GRANT ALL ON public.pomodoro_timers TO service_role;
ALTER TABLE public.pomodoro_timers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads Pomodoro timer" ON public.pomodoro_timers FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE FUNCTION public.pomodoro_action(p_action text DEFAULT 'sync', p_minutes integer DEFAULT 25, p_phase text DEFAULT 'work') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); t public.pomodoro_timers%rowtype; stamp timestamptz := clock_timestamp(); elapsed integer;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısın.'; END IF;
 IF p_action NOT IN ('sync','start','pause','resume','reset') OR p_action IS NULL THEN RAISE EXCEPTION 'Geçersiz işlem.'; END IF;
 INSERT INTO public.pomodoro_timers(user_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT * INTO t FROM public.pomodoro_timers WHERE user_id=u FOR UPDATE;
 elapsed := t.elapsed_seconds;
 IF t.status='running' THEN
  elapsed := least(t.duration_seconds, elapsed + greatest(0,floor(extract(epoch FROM stamp-t.running_since)))::integer);
  IF elapsed >= t.duration_seconds THEN
   IF t.phase='work' THEN
    INSERT INTO public.study_sessions(id,user_id,study_date,minutes,note) VALUES(t.session_id,u,((t.running_since + (t.duration_seconds-t.elapsed_seconds)*interval '1 second') AT TIME ZONE 'Europe/Istanbul')::date,t.duration_seconds/60,'Pomodoro') ON CONFLICT(id) DO NOTHING;
   END IF;
   t.status := 'done'; t.elapsed_seconds := t.duration_seconds; t.running_since := NULL;
  END IF;
 END IF;
 IF p_action='start' THEN
  IF t.status NOT IN ('idle','done') THEN RAISE EXCEPTION 'Önce mevcut sayacı bitir veya sıfırla.'; END IF;
  IF p_phase IS NULL OR p_minutes IS NULL OR NOT ((p_phase='work' AND p_minutes IN (25,50)) OR (p_phase='break' AND p_minutes IN (5,10))) THEN RAISE EXCEPTION 'Geçersiz süre.'; END IF;
  t.session_id:=gen_random_uuid(); t.phase:=p_phase; t.duration_seconds:=p_minutes*60; t.elapsed_seconds:=0; t.running_since:=stamp; t.status:='running';
 ELSIF p_action='pause' AND t.status='running' THEN
  t.elapsed_seconds:=elapsed; t.running_since:=NULL; t.status:='paused';
 ELSIF p_action='resume' AND t.status='paused' THEN
  t.running_since:=stamp; t.status:='running';
 ELSIF p_action='reset' THEN
  t.status:='idle'; t.running_since:=NULL; t.elapsed_seconds:=0; t.phase:='work';
 END IF;
 UPDATE public.pomodoro_timers SET session_id=t.session_id,phase=t.phase,status=t.status,duration_seconds=t.duration_seconds,elapsed_seconds=t.elapsed_seconds,running_since=t.running_since,updated_at=stamp WHERE user_id=u;
 RETURN to_jsonb(t) || jsonb_build_object('server_now',stamp);
END $$;
REVOKE ALL ON FUNCTION public.pomodoro_action(text,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pomodoro_action(text,integer,text) TO authenticated;