-- 1. Profanity filter
create or replace function public.has_profanity(_t text) returns boolean
language sql immutable set search_path = public as $$
  select _t is not null and lower(translate(_t, 'İIŞĞÜÖÇ', 'iışğüöç')) ~
    '(^|[^a-zçğıöşü0-9])((amk|aq|amq|sg|oç|piç|göt|sik|yarak)($|[^a-zçğıöşü0-9])|(orospu|siktir|sikerim|sikeyim|sikiş|sikti|sikik|sikim|yarra|amcı[kğ]|amına|amını|pezevenk|kahpe|ibne|puşt|yavşa[kğ]|gavat|şerefsiz|götveren|piçlik|taşşa))'
$$;

create or replace function public.tg_profanity() returns trigger
language plpgsql set search_path = public as $$
declare _c text;
begin
  foreach _c in array tg_argv loop
    if public.has_profanity(to_jsonb(new) ->> _c) then
      raise exception 'Metinde uygunsuz kelime var. Lütfen düzeltip yeniden dene.';
    end if;
  end loop;
  return new;
end $$;

create trigger questions_profanity before insert or update of title, description on public.questions for each row execute function public.tg_profanity('title', 'description');
create trigger comments_profanity before insert on public.comments for each row execute function public.tg_profanity('content');
create trigger discussion_messages_profanity before insert on public.discussion_messages for each row execute function public.tg_profanity('content', 'topic');
create trigger solution_steps_profanity before insert or update of content on public.solution_steps for each row execute function public.tg_profanity('content');
create trigger profiles_profanity before update of display_name, bio on public.profiles for each row execute function public.tg_profanity('display_name', 'bio');

-- 2. Subjects and subtopics
alter table public.questions drop constraint questions_subject_check;
alter table public.questions add constraint questions_subject_check check (subject = any (array['matematik','fizik','biyoloji','geometri','kimya','turkce','edebiyat','tarih','cografya','felsefe']));
alter table public.topics drop constraint topics_subject_check;
alter table public.topics add constraint topics_subject_check check (subject = any (array['matematik','fizik','biyoloji','geometri','kimya','turkce','edebiyat','tarih','cografya','felsefe']));

create table public.subtopics (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  created_at timestamptz not null default now(),
  unique (topic_id, name)
);
grant select on public.subtopics to anon, authenticated;
grant insert, update, delete on public.subtopics to authenticated;
grant all on public.subtopics to service_role;
alter table public.subtopics enable row level security;
create policy "Subtopics are public" on public.subtopics for select to anon, authenticated using (true);
create policy "Admins insert subtopics" on public.subtopics for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update subtopics" on public.subtopics for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete subtopics" on public.subtopics for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

insert into public.subtopics (topic_id, name)
select t.id, v.name from public.topics t
join (values
  ('Türev','Türev alma kuralları'),('Türev','Zincir kuralı'),('Türev','Türevin geometrik yorumu'),('Türev','Artan ve azalan fonksiyonlar'),('Türev','Maksimum-minimum problemleri'),
  ('Limit ve Süreklilik','Limit kuralları'),('Limit ve Süreklilik','Belirsizlikler'),('Limit ve Süreklilik','Süreklilik'),
  ('İntegral','Belirsiz integral'),('İntegral','Değişken değiştirme'),('İntegral','Belirli integral'),('İntegral','Alan hesabı'),
  ('Trigonometri','Trigonometrik fonksiyonlar'),('Trigonometri','Toplam-fark formülleri'),('Trigonometri','Trigonometrik denklemler')
) as v(unit, name) on v.unit = t.name
where t.exam_type = 'AYT' and t.subject = 'matematik';

alter table public.questions add column subtopic_id uuid references public.subtopics(id) on delete set null;
alter table public.questions add column accepted_comment_id uuid references public.comments(id) on delete set null;
create index questions_subtopic_id_idx on public.questions (subtopic_id);
create index questions_accepted_comment_id_idx on public.questions (accepted_comment_id);
grant select (subtopic_id, accepted_comment_id) on public.questions to anon, authenticated;
grant insert (subtopic_id) on public.questions to authenticated;
grant update (subtopic_id, accepted_comment_id) on public.questions to authenticated;

create or replace function public.tg_question_subtopic() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.subtopic_id is not null and not exists (select 1 from public.subtopics s where s.id = new.subtopic_id and s.topic_id = new.topic_id) then
    new.subtopic_id := null;
  end if;
  return new;
end $$;
create trigger questions_subtopic before insert or update of subtopic_id, topic_id on public.questions for each row execute function public.tg_question_subtopic();

-- 3. Notifications: new kinds
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array['like','comment','follow','solution','accepted','badge','message']));
alter table public.notifications add column detail text;
grant select (detail) on public.notifications to authenticated;

-- 4. Daily question goal, badges
alter table public.profiles add column daily_goal_questions integer not null default 20 check (daily_goal_questions between 1 and 200);
grant select (daily_goal_questions), update (daily_goal_questions) on public.profiles to authenticated;

create table public.daily_solved (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  count integer not null check (count between 0 and 200),
  goal integer not null check (goal >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
grant select on public.daily_solved to authenticated;
grant all on public.daily_solved to service_role;
alter table public.daily_solved enable row level security;
create policy "Users read own solved counts" on public.daily_solved for select to authenticated using (user_id = (select auth.uid()));

create table public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
grant select on public.user_badges to authenticated;
grant all on public.user_badges to service_role;
alter table public.user_badges enable row level security;
create policy "Users read own badges" on public.user_badges for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.progress_of(_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  _today date := (now() at time zone 'Europe/Istanbul')::date;
  _week date := date_trunc('week', (now() at time zone 'Europe/Istanbul'))::date;
  _solutions int; _questions int; _trials int; _minutes int; _accepted int;
  _solved int; _solved_today int; _week_solved int; _last_week_solved int;
  _goal int; _streak int; _longest int;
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
  select daily_goal_questions into _goal from public.profiles where id = _uid;
  with runs as (
    select max(day) as last, count(*)::int as n from (
      select day, day - (row_number() over (order by day))::int as g from public.daily_solved where user_id = _uid and count >= goal
    ) s group by g
  )
  select coalesce(max(n), 0), coalesce(max(n) filter (where last >= _today - 1), 0) into _longest, _streak from runs;
  return jsonb_build_object(
    'today', _today,
    'counts', jsonb_build_object('solutions', _solutions, 'questions', _questions, 'trials', _trials, 'minutes', _minutes, 'accepted', _accepted, 'solved', _solved),
    'points', _solutions * 10 + _questions * 5 + _trials * 20 + _minutes / 10 + _accepted * 15 + _solved,
    'goal', coalesce(_goal, 20), 'solved_today', _solved_today, 'week_solved', _week_solved, 'last_week_solved', _last_week_solved,
    'streak', _streak, 'longest_streak', _longest,
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('badge', badge, 'earned_at', earned_at) order by earned_at), '[]'::jsonb) from public.user_badges where user_id = _uid)
  );
end $$;

create or replace function public.award_badges(_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  _p jsonb; _c jsonb; _ids text[] := '{}'; _b text;
  _week date := date_trunc('week', (now() at time zone 'Europe/Istanbul'))::date;
begin
  if _uid is null or not exists (select 1 from public.profiles where id = _uid) then return; end if;
  _p := public.progress_of(_uid);
  _c := _p -> 'counts';
  if (_c ->> 'solutions')::int >= 1 then _ids := _ids || 'ilk-cozum'; end if;
  if (_c ->> 'solutions')::int >= 50 then _ids := _ids || 'soru-50'; end if;
  if (_c ->> 'questions')::int >= 1 then _ids := _ids || 'ilk-paylasim'; end if;
  if (_c ->> 'trials')::int >= 1 then _ids := _ids || 'ilk-deneme'; end if;
  if (_c ->> 'minutes')::int >= 600 then _ids := _ids || 'saat-10'; end if;
  if (_c ->> 'accepted')::int >= 1 then _ids := _ids || 'cozum-secildi'; end if;
  if (_p ->> 'longest_streak')::int >= 7 then _ids := _ids || 'seri-7'; end if;
  if exists (
    select 1 from (
      select s.user_id,
             rank() over (partition by date_trunc('week', s.study_date::timestamp) order by sum(s.minutes) desc) as r,
             count(*) over (partition by date_trunc('week', s.study_date::timestamp)) as n
      from public.study_sessions s join public.arena_participants p on p.user_id = s.user_id
      where s.study_date >= _week - 56 and s.study_date < _week
      group by s.user_id, date_trunc('week', s.study_date::timestamp)
    ) x where x.user_id = _uid and x.r <= 3 and x.n >= 3
  ) then _ids := _ids || 'arena-ilk3'; end if;
  for _b in insert into public.user_badges (user_id, badge) select _uid, unnest(_ids) on conflict do nothing returning badge loop
    insert into public.notifications (user_id, actor_id, type, detail) values (_uid, _uid, 'badge', _b);
  end loop;
end $$;

revoke execute on function public.progress_of(uuid) from public, anon, authenticated;
revoke execute on function public.award_badges(uuid) from public, anon, authenticated;

create or replace function public.my_progress() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public.award_badges(auth.uid());
  return public.progress_of(auth.uid());
end $$;
revoke execute on function public.my_progress() from public, anon;
grant execute on function public.my_progress() to authenticated;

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
  perform public.award_badges(_uid);
  return public.progress_of(_uid);
end $$;
revoke execute on function public.log_solved(integer) from public, anon;
grant execute on function public.log_solved(integer) to authenticated;

create or replace function public.tg_award_badges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.award_badges(new.user_id);
  return null;
end $$;
create trigger solutions_award after insert on public.solutions for each row execute function public.tg_award_badges();
create trigger questions_award after insert or update of status on public.questions for each row execute function public.tg_award_badges();
create trigger trial_exams_award after insert on public.trial_exams for each row execute function public.tg_award_badges();
create trigger study_sessions_award after insert or update of minutes on public.study_sessions for each row execute function public.tg_award_badges();

-- 5. Best answer
create or replace function public.tg_accept_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare _author uuid; _qid uuid;
begin
  if new.accepted_comment_id is null or new.accepted_comment_id is not distinct from old.accepted_comment_id then return null; end if;
  select user_id, question_id into _author, _qid from public.comments where id = new.accepted_comment_id;
  if _qid is null or _qid <> new.id then raise exception 'Bu yorum bu soruya ait değil.'; end if;
  if _author = new.user_id then raise exception 'Kendi yorumunu çözüm olarak seçemezsin.'; end if;
  insert into public.notifications (user_id, actor_id, type, question_id) values (_author, new.user_id, 'accepted', new.id);
  perform public.award_badges(_author);
  return null;
end $$;
create trigger questions_accept_comment after update of accepted_comment_id on public.questions for each row execute function public.tg_accept_comment();

-- 6. Chat reply notification
create or replace function public.tg_discussion_reply_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare _owner uuid;
begin
  if new.parent_id is null then return null; end if;
  select user_id into _owner from public.discussion_messages where id = new.parent_id;
  if _owner is not null and _owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, detail) values (_owner, new.user_id, 'message', left(new.topic, 80));
  end if;
  return null;
end $$;
create trigger discussion_messages_reply_notify after insert on public.discussion_messages for each row execute function public.tg_discussion_reply_notify();

-- 7. Arena friend groups (reached only through the functions below)
create table public.arena_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 40),
  code text not null unique,
  created_at timestamptz not null default now()
);
create table public.arena_group_members (
  group_id uuid not null references public.arena_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index arena_groups_owner_id_idx on public.arena_groups (owner_id);
create index arena_group_members_user_id_idx on public.arena_group_members (user_id, group_id);
grant all on public.arena_groups, public.arena_group_members to service_role;
alter table public.arena_groups enable row level security;
alter table public.arena_group_members enable row level security;

create or replace function public.create_arena_group(_name text) returns text
language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _code text; _id uuid;
begin
  if _uid is null or not public.can_post() then raise exception 'Bu işlem için giriş yapmalısın.'; end if;
  if char_length(btrim(coalesce(_name, ''))) not between 2 and 40 then raise exception 'Grup adı 2 ile 40 karakter arasında olmalı.'; end if;
  if public.has_profanity(_name) then raise exception 'Grup adında uygunsuz kelime var.'; end if;
  if (select count(*) from public.arena_group_members where user_id = _uid) >= 5 then raise exception 'En fazla 5 gruba üye olabilirsin.'; end if;
  loop
    _code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.arena_groups where code = _code);
  end loop;
  insert into public.arena_groups (owner_id, name, code) values (_uid, btrim(_name), _code) returning id into _id;
  insert into public.arena_group_members (group_id, user_id) values (_id, _uid);
  return _code;
end $$;

create or replace function public.join_arena_group(_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _id uuid;
begin
  if _uid is null then raise exception 'Bu işlem için giriş yapmalısın.'; end if;
  select id into _id from public.arena_groups where code = upper(btrim(coalesce(_code, '')));
  if _id is null then raise exception 'Bu kodla bir grup bulunamadı.'; end if;
  if exists (select 1 from public.arena_group_members where group_id = _id and user_id = _uid) then return _id; end if;
  if (select count(*) from public.arena_group_members where group_id = _id) >= 20 then raise exception 'Bu grup dolu (en fazla 20 kişi).'; end if;
  if (select count(*) from public.arena_group_members where user_id = _uid) >= 5 then raise exception 'En fazla 5 gruba üye olabilirsin.'; end if;
  insert into public.arena_group_members (group_id, user_id) values (_id, _uid);
  return _id;
end $$;

create or replace function public.leave_arena_group(_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _next uuid;
begin
  if _uid is null then raise exception 'Bu işlem için giriş yapmalısın.'; end if;
  delete from public.arena_group_members where group_id = _group_id and user_id = _uid;
  if not found then return; end if;
  select user_id into _next from public.arena_group_members where group_id = _group_id order by joined_at limit 1;
  if _next is null then
    delete from public.arena_groups where id = _group_id;
  else
    update public.arena_groups set owner_id = _next where id = _group_id and owner_id = _uid;
  end if;
end $$;

create or replace function public.arena_groups_board()
returns table (group_id uuid, name text, code text, is_owner boolean, user_id uuid, display_name text, today_minutes integer, week_minutes integer, total_minutes integer)
language sql stable security definer set search_path = public as $$
  with d as (select (now() at time zone 'Europe/Istanbul')::date as today)
  select g.id, g.name, g.code, g.owner_id = auth.uid(), m.user_id, coalesce(nullif(pr.display_name, ''), pr.username),
         coalesce(sum(s.minutes) filter (where s.study_date = d.today), 0)::integer,
         coalesce(sum(s.minutes) filter (where s.study_date >= date_trunc('week', d.today::timestamp)::date), 0)::integer,
         coalesce(sum(s.minutes), 0)::integer
  from public.arena_group_members me
  join public.arena_groups g on g.id = me.group_id
  join public.arena_group_members m on m.group_id = g.id
  join public.profiles pr on pr.id = m.user_id
  cross join d
  left join public.study_sessions s on s.user_id = m.user_id
  where me.user_id = auth.uid()
  group by g.id, g.name, g.code, g.owner_id, m.user_id, pr.display_name, pr.username
$$;

revoke execute on function public.create_arena_group(text), public.join_arena_group(text), public.leave_arena_group(uuid), public.arena_groups_board() from public, anon;
grant execute on function public.create_arena_group(text), public.join_arena_group(text), public.leave_arena_group(uuid), public.arena_groups_board() to authenticated;

-- 8. Trial targets
create table public.trial_targets (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track text not null check (track = any (array['ayt-fen','tyt-fen','tyt-geometri','tyt-genel','ayt-genel'])),
  program text not null default '' check (char_length(program) <= 120),
  target_net numeric(5,2) not null check (target_net >= 0 and target_net <= 120),
  updated_at timestamptz not null default now(),
  primary key (user_id, track)
);
grant select, insert, update, delete on public.trial_targets to authenticated;
grant all on public.trial_targets to service_role;
alter table public.trial_targets enable row level security;
create policy "Owners and linked coaches read targets" on public.trial_targets for select to authenticated
  using (user_id = (select auth.uid()) or user_id in (select student_id from public.coach_links where coach_id = (select auth.uid())));
create policy "Owners add targets" on public.trial_targets for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Owners update targets" on public.trial_targets for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owners delete targets" on public.trial_targets for delete to authenticated using (user_id = (select auth.uid()));