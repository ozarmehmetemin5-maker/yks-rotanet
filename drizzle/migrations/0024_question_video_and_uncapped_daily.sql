ALTER TABLE public.questions ADD COLUMN video_url text, ADD COLUMN video_poster text;
ALTER TABLE public.questions ADD CONSTRAINT questions_video_url_format CHECK (
  video_url IS NULL
  OR video_url ~ '^[0-9a-f-]{36}/video/[0-9a-f-]{36}\.(mp4|webm)$'
  OR video_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$'
  OR video_url ~ '^https://vimeo\.com/[0-9]{6,12}(/[0-9a-f]{6,16})?$');
ALTER TABLE public.questions ADD CONSTRAINT questions_video_poster_format CHECK (
  video_poster IS NULL OR video_poster ~ '^[0-9a-f-]{36}/poster/[0-9a-f-]{36}\.(jpg|png|webp)$');
ALTER TABLE public.questions ADD CONSTRAINT questions_video_poster_needs_video CHECK (video_poster IS NULL OR video_url IS NOT NULL);
CREATE UNIQUE INDEX questions_video_url_file_idx ON public.questions (video_url) WHERE video_url IS NOT NULL AND video_url !~ '^https://';
CREATE INDEX questions_video_poster_idx ON public.questions (video_poster) WHERE video_poster IS NOT NULL;
GRANT SELECT (video_url, video_poster) ON public.questions TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.tg_question_video() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND (NEW.video_url IS NOT NULL OR NEW.video_poster IS NOT NULL))
     OR (TG_OP = 'UPDATE' AND (NEW.video_url IS DISTINCT FROM OLD.video_url OR NEW.video_poster IS DISTINCT FROM OLD.video_poster)) THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Çözüm videosunu yalnızca yönetici ekleyebilir.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER question_video_guard BEFORE INSERT OR UPDATE ON public.questions
FOR EACH ROW EXECUTE FUNCTION public.tg_question_video();

CREATE OR REPLACE FUNCTION public.admin_set_question_video(_question_id uuid, _video_url text, _video_poster text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Bu işlem için yönetici olmalısın.' USING ERRCODE = '42501';
  END IF;
  IF _video_url IS NULL AND _video_poster IS NOT NULL THEN
    RAISE EXCEPTION 'Kapak görseli için önce video ekle.';
  END IF;
  -- An uploaded file must really sit in an administrator's own folder.
  IF _video_url IS NOT NULL AND _video_url !~ '^https://' AND NOT EXISTS (
    SELECT 1 FROM storage.objects o
    JOIN public.user_roles r ON r.user_id::text = split_part(o.name, '/', 1) AND r.role = 'admin'
    WHERE o.bucket_id = 'cozum-videolari' AND o.name = _video_url
      AND coalesce(o.owner_id, o.owner::text) = split_part(o.name, '/', 1)) THEN
    RAISE EXCEPTION 'Video dosyası bulunamadı.';
  END IF;
  IF _video_poster IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM storage.objects o
    JOIN public.user_roles r ON r.user_id::text = split_part(o.name, '/', 1) AND r.role = 'admin'
    WHERE o.bucket_id = 'soru-gorselleri' AND o.name = _video_poster
      AND coalesce(o.owner_id, o.owner::text) = split_part(o.name, '/', 1)) THEN
    RAISE EXCEPTION 'Kapak görseli bulunamadı.';
  END IF;
  UPDATE public.questions SET video_url = _video_url, video_poster = _video_poster WHERE id = _question_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Soru bulunamadı.'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_question_video(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_question_video(uuid, text, text) TO authenticated;

CREATE POLICY "Soru videosu read visible" ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'cozum-videolari' AND coalesce(owner_id, owner::text) = (storage.foldername(name))[1]
  AND EXISTS (SELECT 1 FROM public.questions q WHERE q.video_url = objects.name));
CREATE POLICY "Soru video kapagi read visible" ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'soru-gorselleri' AND coalesce(owner_id, owner::text) = (storage.foldername(name))[1]
  AND EXISTS (SELECT 1 FROM public.questions q WHERE q.video_poster = objects.name));

ALTER TABLE public.daily_solved DROP CONSTRAINT daily_solved_count_check;
ALTER TABLE public.daily_solved ADD CONSTRAINT daily_solved_count_check CHECK (count >= 0);

CREATE OR REPLACE FUNCTION public.log_solved(_delta integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Europe/Istanbul')::date;
  _goal int;
begin
  if _uid is null then raise exception 'Giriş yapmalısın.'; end if;
  -- No daily ceiling; the bound only keeps one request inside the integer range.
  if _delta is null or _delta < -100000 or _delta > 100000 then raise exception 'Geçersiz soru sayısı.'; end if;
  select daily_goal_questions into _goal from public.profiles where id = _uid;
  if _goal is null then raise exception 'Profil bulunamadı.'; end if;
  insert into public.daily_solved (user_id, day, count, goal) values (_uid, _today, greatest(_delta, 0), _goal)
  on conflict (user_id, day) do update set count = least(greatest(public.daily_solved.count::bigint + _delta, 0), 2000000000)::int, goal = excluded.goal, updated_at = now();
  if _delta > 0 then perform public.reward_referral(_uid); end if;
  perform public.award_badges(_uid);
  return public.progress_of(_uid);
end $function$;

CREATE OR REPLACE FUNCTION public.solve_daily_question() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Europe/Istanbul')::date;
  _qid uuid; _goal int;
begin
  if _uid is null then raise exception 'Giriş yapmalısın.'; end if;
  _qid := public.daily_question();
  if _qid is null then raise exception 'Bugün için soru yok.'; end if;
  insert into public.daily_question_solves (user_id, day, question_id) values (_uid, _today, _qid) on conflict (user_id, day) do nothing;
  if found then
    select daily_goal_questions into _goal from public.profiles where id = _uid;
    insert into public.daily_solved (user_id, day, count, goal) values (_uid, _today, 1, coalesce(_goal, 20))
    on conflict (user_id, day) do update set count = public.daily_solved.count + 1, goal = excluded.goal, updated_at = now();
    perform public.reward_referral(_uid);
    perform public.award_badges(_uid);
  end if;
  return public.progress_of(_uid);
end $function$;