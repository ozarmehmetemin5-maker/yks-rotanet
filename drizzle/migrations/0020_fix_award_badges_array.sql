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