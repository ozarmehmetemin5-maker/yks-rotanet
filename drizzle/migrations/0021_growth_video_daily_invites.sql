-- 1. Question video link and short code
alter table public.questions add column youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
alter table public.questions add column instagram_url text check (instagram_url is null or instagram_url ~ '^https://www\.instagram\.com/(reel|p|tv)/[A-Za-z0-9_-]{5,40}/$');
alter table public.questions add column short_code text;
update public.questions set short_code = substr(md5(id::text), 1, 7);
create unique index questions_short_code_key on public.questions (short_code);
grant select (youtube_id, instagram_url, short_code) on public.questions to anon, authenticated;
grant insert (youtube_id, instagram_url), update (youtube_id, instagram_url) on public.questions to authenticated;

create or replace function public.tg_question_short_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.short_code := old.short_code;
    return new;
  end if;
  loop
    new.short_code := substr(md5(gen_random_uuid()::text), 1, 7);
    exit when not exists (select 1 from public.questions where short_code = new.short_code);
  end loop;
  return new;
end $$;
create trigger questions_short_code_insert before insert on public.questions for each row execute function public.tg_question_short_code();
create trigger questions_short_code_update before update of short_code on public.questions for each row execute function public.tg_question_short_code();

-- 2. Profile: onboarding answers and invite code
alter table public.profiles add column target_exam text check (target_exam is null or target_exam = any (array['TYT','AYT','Maarif']));
alter table public.profiles add column target_program text check (target_program is null or char_length(target_program) <= 120);
alter table public.profiles add column onboarded_at timestamptz;
alter table public.profiles add column invite_code text;
update public.profiles set invite_code = upper(substr(md5(id::text || 'davet'), 1, 8));
create unique index profiles_invite_code_key on public.profiles (invite_code);
grant select (target_exam, target_program, onboarded_at, invite_code) on public.profiles to authenticated;
grant update (target_exam, target_program, onboarded_at) on public.profiles to authenticated;

create or replace function public.tg_profile_invite_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.invite_code := old.invite_code;
    return new;
  end if;
  loop
    new.invite_code := upper(substr(md5(gen_random_uuid()::text), 1, 8));
    exit when not exists (select 1 from public.profiles where invite_code = new.invite_code);
  end loop;
  return new;
end $$;
create trigger profiles_invite_code_insert before insert on public.profiles for each row execute function public.tg_profile_invite_code();
create trigger profiles_invite_code_update before update of invite_code on public.profiles for each row execute function public.tg_profile_invite_code();
create trigger profiles_target_profanity before update of target_program on public.profiles for each row execute function public.tg_profanity('target_program');

-- 3. Where a sign-up came from
create table public.signup_sources (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  source text not null check (source ~ '^[a-z0-9_.-]{1,40}$'),
  campaign text not null default '' check (campaign ~ '^[a-z0-9_.-]{0,80}$'),
  created_at timestamptz not null default now()
);
create index signup_sources_source_idx on public.signup_sources (source, campaign);
grant select on public.signup_sources to authenticated;
grant all on public.signup_sources to service_role;
alter table public.signup_sources enable row level security;
create policy "Owners and admins read signup sources" on public.signup_sources for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create or replace function public.record_signup_source(_source text, _campaign text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _s text := left(regexp_replace(lower(btrim(coalesce(_source, ''))), '[^a-z0-9_.-]', '', 'g'), 40);
  _c text := left(regexp_replace(lower(btrim(coalesce(_campaign, ''))), '[^a-z0-9_.-]', '', 'g'), 80);
begin
  if _uid is null or _s = '' then return false; end if;
  -- Only a fresh account can carry a source, and only once.
  if not exists (select 1 from public.profiles where id = _uid and created_at > now() - interval '1 day') then return false; end if;
  insert into public.signup_sources (user_id, source, campaign) values (_uid, _s, _c) on conflict (user_id) do nothing;
  return found;
end $$;
revoke execute on function public.record_signup_source(text, text) from public, anon;
grant execute on function public.record_signup_source(text, text) to authenticated;

create or replace function public.admin_signup_sources()
returns table (source text, campaign text, signups bigint, last_signup timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Bu işlem için yönetici olmalısın.'; end if;
  return query
    select coalesce(s.source, 'dogrudan'), coalesce(s.campaign, ''), count(*), max(p.created_at)
    from public.profiles p left join public.signup_sources s on s.user_id = p.id
    group by 1, 2 order by 3 desc, 1, 2;
end $$;
revoke execute on function public.admin_signup_sources() from public, anon;
grant execute on function public.admin_signup_sources() to authenticated;

-- 4. Invites
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array['like','comment','follow','solution','accepted','badge','message','invite']));

create table public.referrals (
  invitee_id uuid primary key references public.profiles(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (invitee_id <> inviter_id)
);
create index referrals_inviter_id_idx on public.referrals (inviter_id, rewarded_at);
grant select on public.referrals to authenticated;
grant all on public.referrals to service_role;
alter table public.referrals enable row level security;
create policy "Inviter and invitee read referrals" on public.referrals for select to authenticated
  using (inviter_id = (select auth.uid()) or invitee_id = (select auth.uid()));

create or replace function public.norm_email(_e text) returns text
language sql immutable set search_path = public as $$
  select case when d in ('gmail.com', 'googlemail.com') then replace(l, '.', '') else l end || '@' || case when d = 'googlemail.com' then 'gmail.com' else d end
  from (select split_part(split_part(lower(coalesce(_e, '')), '@', 1), '+', 1) as l, split_part(lower(coalesce(_e, '')), '@', 2) as d) x
$$;
revoke execute on function public.norm_email(text) from public, anon, authenticated;

create or replace function public.claim_invite(_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _inviter uuid; _mine text; _theirs text;
begin
  if _uid is null then raise exception 'Giriş yapmalısın.'; end if;
  select id into _inviter from public.profiles where invite_code = upper(btrim(coalesce(_code, '')));
  if _inviter is null then raise exception 'Davet kodu bulunamadı.'; end if;
  if _inviter = _uid then raise exception 'Kendi davet linkini kullanamazsın.'; end if;
  if not exists (select 1 from public.profiles where id = _uid and created_at > now() - interval '7 days') then raise exception 'Davet yalnızca yeni hesaplar için geçerli.'; end if;
  if exists (select 1 from public.referrals where invitee_id = _inviter and inviter_id = _uid) then raise exception 'Bu hesap zaten senin davetinle katıldı.'; end if;
  select public.norm_email(email) into _mine from auth.users where id = _uid;
  select public.norm_email(email) into _theirs from auth.users where id = _inviter;
  if _mine is not null and _mine = _theirs then raise exception 'Kendi hesaplarını davet edemezsin.'; end if;
  insert into public.referrals (invitee_id, inviter_id) values (_uid, _inviter) on conflict (invitee_id) do nothing;
  return found;
end $$;
revoke execute on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;

create or replace function public.reward_referral(_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare _inviter uuid;
begin
  update public.referrals r set rewarded_at = now()
  where r.invitee_id = _uid and r.rewarded_at is null
    and exists (select 1 from auth.users u where u.id = _uid and u.email_confirmed_at is not null)
    and (select count(*) from public.referrals x where x.inviter_id = r.inviter_id and x.rewarded_at is not null) < 20
    and (select count(*) from public.referrals x where x.inviter_id = r.inviter_id and x.rewarded_at > now() - interval '1 day') < 3
  returning r.inviter_id into _inviter;
  if _inviter is null then return; end if;
  insert into public.notifications (user_id, actor_id, type) values (_inviter, _uid, 'invite');
  perform public.award_badges(_inviter);
end $$;
revoke execute on function public.reward_referral(uuid) from public, anon, authenticated;

-- 5. Question of the day
create table public.daily_questions (
  day date primary key,
  question_id uuid not null references public.questions(id) on delete cascade
);
create index daily_questions_question_id_idx on public.daily_questions (question_id);
grant all on public.daily_questions to service_role;
alter table public.daily_questions enable row level security;

create table public.daily_question_solves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index daily_question_solves_question_id_idx on public.daily_question_solves (question_id);
grant select on public.daily_question_solves to authenticated;
grant all on public.daily_question_solves to service_role;
alter table public.daily_question_solves enable row level security;
create policy "Users read own daily solves" on public.daily_question_solves for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.daily_question() returns uuid
language plpgsql security definer set search_path = public as $$
declare _today date := (now() at time zone 'Europe/Istanbul')::date; _id uuid;
begin
  select d.question_id into _id from public.daily_questions d join public.questions q on q.id = d.question_id and q.status = 'published' where d.day = _today;
  if _id is not null then return _id; end if;
  select id into _id from public.questions where status = 'published' order by md5(id::text || _today::text) limit 1;
  if _id is null then return null; end if;
  insert into public.daily_questions (day, question_id) values (_today, _id)
    on conflict (day) do update set question_id = excluded.question_id
    where not exists (select 1 from public.questions q where q.id = public.daily_questions.question_id and q.status = 'published');
  select d.question_id into _id from public.daily_questions d where d.day = _today;
  return _id;
end $$;
revoke execute on function public.daily_question() from public;
grant execute on function public.daily_question() to anon, authenticated;

create or replace function public.solve_daily_question() returns jsonb
language plpgsql security definer set search_path = public as $$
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
    on conflict (user_id, day) do update set count = least(public.daily_solved.count + 1, 200), goal = excluded.goal, updated_at = now();
    perform public.reward_referral(_uid);
    perform public.award_badges(_uid);
  end if;
  return public.progress_of(_uid);
end $$;
revoke execute on function public.solve_daily_question() from public, anon;
grant execute on function public.solve_daily_question() to authenticated;

-- 6. Points now include the daily question and invites
create or replace function public.progress_of(_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  _today date := (now() at time zone 'Europe/Istanbul')::date;
  _week date := date_trunc('week', (now() at time zone 'Europe/Istanbul'))::date;
  _solutions int; _questions int; _trials int; _minutes int; _accepted int;
  _solved int; _solved_today int; _week_solved int; _last_week_solved int;
  _goal int; _streak int; _longest int; _daily int; _invites int; _daily_today boolean;
begin
  select count(*) into _solutions from public.solutions where user_id = _uid;
  select count(*) into _questions from public.questions where user_id = _uid and status = 'published';
  select count(*) into _trials from public.trial_exams where user_id = _uid;
  select coalesce(sum(minutes), 0) into _minutes from public.study_sessions where user_id = _uid;
  select count(*) into _accepted from public.questions q join public.comments c on c.id = q.accepted_comment_id where c.user_id = _uid and q.user_id <> _uid;
  select coalesce(sum(count), 0), coalesce(sum(count) filter (where day = _today), 0),
         coalesce(sum(count) filter (where day >= _week), 0), coalesce(sum(count) filter (where day >= _week - 7 and day < _week), 0)
    into _solved, _solved_today, _week_solved, _last_week_solved
    from public.daily_solved where user_id = _uid;
  select count(*), coalesce(bool_or(day = _today), false) into _daily, _daily_today from public.daily_question_solves where user_id = _uid;
  select count(*) into _invites from public.referrals where rewarded_at is not null and (inviter_id = _uid or invitee_id = _uid);
  select daily_goal_questions into _goal from public.profiles where id = _uid;
  with runs as (
    select max(day) as last, count(*)::int as n from (
      select day, day - (row_number() over (order by day))::int as g from public.daily_solved where user_id = _uid and count >= goal
    ) s group by g
  )
  select coalesce(max(n), 0), coalesce(max(n) filter (where last >= _today - 1), 0) into _longest, _streak from runs;
  return jsonb_build_object(
    'today', _today,
    'counts', jsonb_build_object('solutions', _solutions, 'questions', _questions, 'trials', _trials, 'minutes', _minutes, 'accepted', _accepted, 'solved', _solved, 'daily', _daily, 'invites', _invites),
    'points', _solutions * 10 + _questions * 5 + _trials * 20 + _minutes / 10 + _accepted * 15 + _solved + _daily * 5 + _invites * 25,
    'goal', coalesce(_goal, 20), 'solved_today', _solved_today, 'week_solved', _week_solved, 'last_week_solved', _last_week_solved,
    'streak', _streak, 'longest_streak', _longest, 'daily_done', _daily_today,
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('badge', badge, 'earned_at', earned_at) order by earned_at), '[]'::jsonb) from public.user_badges where user_id = _uid)
  );
end $$;
revoke execute on function public.progress_of(uuid) from public, anon, authenticated;

create or replace function public.award_badges(_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  _p jsonb; _c jsonb; _ids text[] := array[]::text[]; _b text;
  _week date := date_trunc('week', (now() at time zone 'Europe/Istanbul'))::date;
begin
  if _uid is null or not exists (select 1 from public.profiles where id = _uid) then return; end if;
  _p := public.progress_of(_uid);
  _c := _p -> 'counts';
  if (_c ->> 'solutions')::int >= 1 then _ids := array_append(_ids, 'ilk-cozum'); end if;
  if (_c ->> 'solutions')::int >= 50 then _ids := array_append(_ids, 'soru-50'); end if;
  if (_c ->> 'questions')::int >= 1 then _ids := array_append(_ids, 'ilk-paylasim'); end if;
  if (_c ->> 'trials')::int >= 1 then _ids := array_append(_ids, 'ilk-deneme'); end if;
  if (_c ->> 'minutes')::int >= 600 then _ids := array_append(_ids, 'saat-10'); end if;
  if (_c ->> 'accepted')::int >= 1 then _ids := array_append(_ids, 'cozum-secildi'); end if;
  if (_c ->> 'invites')::int >= 1 then _ids := array_append(_ids, 'davet'); end if;
  if (_p ->> 'longest_streak')::int >= 7 then _ids := array_append(_ids, 'seri-7'); end if;
  if exists (
    select 1 from (
      select s.user_id,
             rank() over (partition by date_trunc('week', s.study_date::timestamp) order by sum(s.minutes) desc) as r,
             count(*) over (partition by date_trunc('week', s.study_date::timestamp)) as n
      from public.study_sessions s join public.arena_participants p on p.user_id = s.user_id
      where s.study_date >= _week - 56 and s.study_date < _week
      group by s.user_id, date_trunc('week', s.study_date::timestamp)
    ) x where x.user_id = _uid and x.r <= 3 and x.n >= 3
  ) then _ids := array_append(_ids, 'arena-ilk3'); end if;
  for _b in insert into public.user_badges (user_id, badge) select _uid, unnest(_ids) on conflict do nothing returning badge loop
    insert into public.notifications (user_id, actor_id, type, detail) values (_uid, _uid, 'badge', _b);
  end loop;
end $$;
revoke execute on function public.award_badges(uuid) from public, anon, authenticated;

create or replace function public.log_solved(_delta integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Europe/Istanbul')::date;
  _goal int;
begin
  if _uid is null then raise exception 'Giriş yapmalısın.'; end if;
  if _delta is null or _delta < -200 or _delta > 200 then raise exception 'Geçersiz soru sayısı.'; end if;
  select daily_goal_questions into _goal from public.profiles where id = _uid;
  if _goal is null then raise exception 'Profil bulunamadı.'; end if;
  insert into public.daily_solved (user_id, day, count, goal) values (_uid, _today, greatest(least(_delta, 200), 0), _goal)
  on conflict (user_id, day) do update set count = greatest(least(public.daily_solved.count + _delta, 200), 0), goal = excluded.goal, updated_at = now();
  if _delta > 0 then perform public.reward_referral(_uid); end if;
  perform public.award_badges(_uid);
  return public.progress_of(_uid);
end $$;
revoke execute on function public.log_solved(integer) from public, anon;
grant execute on function public.log_solved(integer) to authenticated;