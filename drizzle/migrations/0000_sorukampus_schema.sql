
create type public.app_role as enum ('admin', 'moderator', 'user');

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  bio text check (char_length(bio) <= 300),
  avatar_url text,
  is_blocked boolean not null default false,
  follower_count integer not null default 0,
  following_count integer not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, avatar_url) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Users update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.can_post()
returns boolean language sql stable set search_path = public as $$
  select auth.uid() is not null
    and not exists (select 1 from public.profiles where id = auth.uid() and is_blocked)
$$;

-- signup trigger
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _wanted text;
  _name text;
begin
  _wanted := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '[^a-zA-Z0-9_.]', '', 'g'));
  _wanted := left(_wanted, 24);
  if char_length(_wanted) < 3 or exists (select 1 from public.profiles where username = _wanted) then
    _wanted := 'kullanici_' || left(replace(new.id::text, '-', ''), 10);
  end if;
  _name := left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 60);
  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, _wanted, nullif(_name, ''), new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- TOPICS
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  exam_type text not null check (exam_type in ('TYT', 'AYT')),
  subject text not null check (subject in ('matematik', 'fizik', 'biyoloji', 'geometri', 'kimya')),
  name text not null check (char_length(name) between 2 and 80),
  created_at timestamptz not null default now(),
  unique (exam_type, subject, name)
);
grant select on public.topics to anon, authenticated;
grant insert, update, delete on public.topics to authenticated;
grant all on public.topics to service_role;
alter table public.topics enable row level security;
create policy "Topics are public" on public.topics for select to anon, authenticated using (true);
create policy "Admins insert topics" on public.topics for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins update topics" on public.topics for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete topics" on public.topics for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- QUESTIONS
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exam_type text not null check (exam_type in ('TYT', 'AYT')),
  subject text not null check (subject in ('matematik', 'fizik', 'biyoloji', 'geometri', 'kimya')),
  topic_id uuid references public.topics(id) on delete set null,
  title text not null check (char_length(title) between 3 and 150),
  description text check (char_length(description) <= 2000),
  status text not null default 'published' check (status in ('published', 'draft')),
  like_count integer not null default 0,
  bookmark_count integer not null default 0,
  comment_count integer not null default 0,
  solution_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index questions_user_id_idx on public.questions (user_id);
create index questions_topic_id_idx on public.questions (topic_id);
create index questions_feed_idx on public.questions (status, created_at desc);
create index questions_filter_idx on public.questions (exam_type, subject);
grant select on public.questions to anon, authenticated;
grant insert (user_id, exam_type, subject, topic_id, title, description, status) on public.questions to authenticated;
grant update (exam_type, subject, topic_id, title, description, status, updated_at) on public.questions to authenticated;
grant delete on public.questions to authenticated;
grant all on public.questions to service_role;
alter table public.questions enable row level security;
create policy "Published questions are public" on public.questions for select to anon, authenticated using (status = 'published');
create policy "Owners read own questions" on public.questions for select to authenticated using (user_id = auth.uid());
create policy "Admins read all questions" on public.questions for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Users create own questions" on public.questions for insert to authenticated with check (user_id = auth.uid() and public.can_post());
create policy "Owners update own questions" on public.questions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Owners delete own questions" on public.questions for delete to authenticated using (user_id = auth.uid());
create policy "Admins delete questions" on public.questions for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- QUESTION IMAGES
create table public.question_images (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index question_images_question_id_idx on public.question_images (question_id, position);
create index question_images_user_id_idx on public.question_images (user_id);
grant select on public.question_images to anon, authenticated;
grant insert, update, delete on public.question_images to authenticated;
grant all on public.question_images to service_role;
alter table public.question_images enable row level security;
create policy "Images follow question visibility" on public.question_images for select to anon, authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));
create policy "Owners add images" on public.question_images for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.questions q where q.id = question_id and q.user_id = auth.uid()));
create policy "Owners update images" on public.question_images for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Owners delete images" on public.question_images for delete to authenticated using (user_id = auth.uid());

-- SOLUTIONS
create table public.solutions (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index solutions_question_id_idx on public.solutions (question_id);
create index solutions_user_id_idx on public.solutions (user_id);
grant select on public.solutions to anon, authenticated;
grant insert, delete on public.solutions to authenticated;
grant all on public.solutions to service_role;
alter table public.solutions enable row level security;
create policy "Solutions follow question visibility" on public.solutions for select to anon, authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));
create policy "Users add own solutions" on public.solutions for insert to authenticated
  with check (user_id = auth.uid() and public.can_post() and exists (select 1 from public.questions q where q.id = question_id));
create policy "Owners delete solutions" on public.solutions for delete to authenticated using (user_id = auth.uid());
create policy "Admins delete solutions" on public.solutions for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create table public.solution_steps (
  id uuid primary key default gen_random_uuid(),
  solution_id uuid not null references public.solutions(id) on delete cascade,
  position integer not null default 0,
  content text check (char_length(content) <= 3000),
  image_path text,
  created_at timestamptz not null default now(),
  check (content is not null or image_path is not null)
);
create index solution_steps_solution_id_idx on public.solution_steps (solution_id, position);
grant select on public.solution_steps to anon, authenticated;
grant insert, update, delete on public.solution_steps to authenticated;
grant all on public.solution_steps to service_role;
alter table public.solution_steps enable row level security;
create policy "Steps follow solution visibility" on public.solution_steps for select to anon, authenticated
  using (exists (select 1 from public.solutions s where s.id = solution_id));
create policy "Owners add steps" on public.solution_steps for insert to authenticated
  with check (exists (select 1 from public.solutions s where s.id = solution_id and s.user_id = auth.uid()));
create policy "Owners update steps" on public.solution_steps for update to authenticated
  using (exists (select 1 from public.solutions s where s.id = solution_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.solutions s where s.id = solution_id and s.user_id = auth.uid()));
create policy "Owners delete steps" on public.solution_steps for delete to authenticated
  using (exists (select 1 from public.solutions s where s.id = solution_id and s.user_id = auth.uid()));

-- COMMENTS
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_question_id_idx on public.comments (question_id, created_at);
create index comments_user_id_idx on public.comments (user_id);
create index comments_parent_id_idx on public.comments (parent_id);
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
grant all on public.comments to service_role;
alter table public.comments enable row level security;
create policy "Comments follow question visibility" on public.comments for select to anon, authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));
create policy "Users add own comments" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_post() and exists (select 1 from public.questions q where q.id = question_id));
create policy "Owners delete comments" on public.comments for delete to authenticated using (user_id = auth.uid());
create policy "Admins delete comments" on public.comments for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- LIKES / BOOKMARKS
create table public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index likes_question_id_idx on public.likes (question_id);
grant select, insert, delete on public.likes to authenticated;
grant all on public.likes to service_role;
alter table public.likes enable row level security;
create policy "Users read own likes" on public.likes for select to authenticated using (user_id = auth.uid());
create policy "Users add own likes" on public.likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.questions q where q.id = question_id));
create policy "Users remove own likes" on public.likes for delete to authenticated using (user_id = auth.uid());

create table public.bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index bookmarks_question_id_idx on public.bookmarks (question_id);
grant select, insert, delete on public.bookmarks to authenticated;
grant all on public.bookmarks to service_role;
alter table public.bookmarks enable row level security;
create policy "Users read own bookmarks" on public.bookmarks for select to authenticated using (user_id = auth.uid());
create policy "Users add own bookmarks" on public.bookmarks for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.questions q where q.id = question_id));
create policy "Users remove own bookmarks" on public.bookmarks for delete to authenticated using (user_id = auth.uid());

-- COLLECTIONS (private)
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);
create index collections_user_id_idx on public.collections (user_id);
grant select, insert, update, delete on public.collections to authenticated;
grant all on public.collections to service_role;
alter table public.collections enable row level security;
create policy "Owners read collections" on public.collections for select to authenticated using (user_id = auth.uid());
create policy "Owners create collections" on public.collections for insert to authenticated with check (user_id = auth.uid());
create policy "Owners update collections" on public.collections for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Owners delete collections" on public.collections for delete to authenticated using (user_id = auth.uid());

create table public.collection_questions (
  collection_id uuid not null references public.collections(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, question_id)
);
create index collection_questions_question_id_idx on public.collection_questions (question_id);
grant select, insert, delete on public.collection_questions to authenticated;
grant all on public.collection_questions to service_role;
alter table public.collection_questions enable row level security;
create policy "Owners read collection items" on public.collection_questions for select to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid()));
create policy "Owners add collection items" on public.collection_questions for insert to authenticated
  with check (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid())
    and exists (select 1 from public.questions q where q.id = question_id));
create policy "Owners remove collection items" on public.collection_questions for delete to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid()));

-- FOLLOWS
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_id_idx on public.follows (following_id);
grant select, insert, delete on public.follows to authenticated;
grant all on public.follows to service_role;
alter table public.follows enable row level security;
create policy "Users read own follows" on public.follows for select to authenticated using (follower_id = auth.uid() or following_id = auth.uid());
create policy "Users follow" on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy "Users unfollow" on public.follows for delete to authenticated using (follower_id = auth.uid());

-- REPORTS
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid references public.questions(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  check (question_id is not null or comment_id is not null)
);
create index reports_reporter_id_idx on public.reports (reporter_id);
create index reports_question_id_idx on public.reports (question_id);
create index reports_comment_id_idx on public.reports (comment_id);
create index reports_status_idx on public.reports (status, created_at desc);
grant select, insert, delete on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
create policy "Reporters read own reports" on public.reports for select to authenticated using (reporter_id = auth.uid());
create policy "Admins read reports" on public.reports for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Users create reports" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "Admins update reports" on public.reports for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete reports" on public.reports for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('like', 'comment', 'follow', 'solution')),
  question_id uuid references public.questions(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index notifications_actor_id_idx on public.notifications (actor_id);
create index notifications_question_id_idx on public.notifications (question_id);
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Users read own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Users update own notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users delete own notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- COUNTER + NOTIFICATION TRIGGERS
create or replace function public.tg_question_counter()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _qid uuid;
  _delta integer;
  _actor uuid;
  _owner uuid;
  _type text;
begin
  if tg_op = 'INSERT' then _qid := new.question_id; _delta := 1; _actor := new.user_id;
  else _qid := old.question_id; _delta := -1; end if;

  if tg_table_name = 'likes' then
    update public.questions set like_count = greatest(like_count + _delta, 0) where id = _qid;
    _type := 'like';
  elsif tg_table_name = 'bookmarks' then
    update public.questions set bookmark_count = greatest(bookmark_count + _delta, 0) where id = _qid;
  elsif tg_table_name = 'comments' then
    update public.questions set comment_count = greatest(comment_count + _delta, 0) where id = _qid;
    _type := 'comment';
  elsif tg_table_name = 'solutions' then
    update public.questions set solution_count = greatest(solution_count + _delta, 0) where id = _qid;
    _type := 'solution';
  end if;

  if tg_op = 'INSERT' and _type is not null then
    select user_id into _owner from public.questions where id = _qid;
    if _owner is not null and _owner <> _actor then
      insert into public.notifications (user_id, actor_id, type, question_id) values (_owner, _actor, _type, _qid);
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.tg_question_counter() from public, anon, authenticated;
create trigger likes_counter after insert or delete on public.likes for each row execute function public.tg_question_counter();
create trigger bookmarks_counter after insert or delete on public.bookmarks for each row execute function public.tg_question_counter();
create trigger comments_counter after insert or delete on public.comments for each row execute function public.tg_question_counter();
create trigger solutions_counter after insert or delete on public.solutions for each row execute function public.tg_question_counter();

create or replace function public.tg_follow_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set follower_count = follower_count + 1 where id = new.following_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    insert into public.notifications (user_id, actor_id, type) values (new.following_id, new.follower_id, 'follow');
  else
    update public.profiles set follower_count = greatest(follower_count - 1, 0) where id = old.following_id;
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
  end if;
  return null;
end $$;
revoke execute on function public.tg_follow_counter() from public, anon, authenticated;
create trigger follows_counter after insert or delete on public.follows for each row execute function public.tg_follow_counter();

create or replace function public.tg_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger questions_touch before update on public.questions for each row execute function public.tg_touch_updated_at();

-- ADMIN RPCs
create or replace function public.admin_set_blocked(_user_id uuid, _blocked boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Yetkisiz';
  end if;
  update public.profiles set is_blocked = _blocked where id = _user_id;
end $$;
revoke execute on function public.admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_blocked(uuid, boolean) to authenticated;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Yetkisiz';
  end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'blocked', (select count(*) from public.profiles where is_blocked),
    'questions', (select count(*) from public.questions where status = 'published'),
    'drafts', (select count(*) from public.questions where status = 'draft'),
    'solutions', (select count(*) from public.solutions),
    'comments', (select count(*) from public.comments),
    'likes', (select count(*) from public.likes),
    'open_reports', (select count(*) from public.reports where status = 'open')
  );
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- STORAGE POLICIES (bucket: soru-gorselleri)
create policy "Soru gorselleri upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'soru-gorselleri' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Soru gorselleri update own folder" on storage.objects for update to authenticated
  using (bucket_id = 'soru-gorselleri' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Soru gorselleri delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'soru-gorselleri' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Soru gorselleri read own folder" on storage.objects for select to authenticated
  using (bucket_id = 'soru-gorselleri' and (storage.foldername(name))[1] = auth.uid()::text);

-- SEED TOPICS
insert into public.topics (exam_type, subject, name) values
('TYT','matematik','Temel Kavramlar'),('TYT','matematik','Sayı Basamakları'),('TYT','matematik','Bölme ve Bölünebilme'),('TYT','matematik','EBOB - EKOK'),('TYT','matematik','Rasyonel Sayılar'),('TYT','matematik','Üslü Sayılar'),('TYT','matematik','Köklü Sayılar'),('TYT','matematik','Mutlak Değer'),('TYT','matematik','Oran - Orantı'),('TYT','matematik','Problemler'),('TYT','matematik','Kümeler'),('TYT','matematik','Fonksiyonlar'),('TYT','matematik','Olasılık'),('TYT','matematik','Veri ve İstatistik'),
('TYT','geometri','Doğruda ve Üçgende Açılar'),('TYT','geometri','Üçgenler'),('TYT','geometri','Çokgenler'),('TYT','geometri','Dörtgenler'),('TYT','geometri','Çember ve Daire'),('TYT','geometri','Katı Cisimler'),('TYT','geometri','Analitik Geometri'),
('TYT','fizik','Fizik Bilimine Giriş'),('TYT','fizik','Madde ve Özellikleri'),('TYT','fizik','Hareket ve Kuvvet'),('TYT','fizik','İş, Güç ve Enerji'),('TYT','fizik','Isı ve Sıcaklık'),('TYT','fizik','Basınç ve Kaldırma Kuvveti'),('TYT','fizik','Elektrostatik'),('TYT','fizik','Elektrik ve Manyetizma'),('TYT','fizik','Dalgalar'),('TYT','fizik','Optik'),
('TYT','kimya','Kimya Bilimi'),('TYT','kimya','Atom ve Periyodik Sistem'),('TYT','kimya','Kimyasal Türler Arası Etkileşimler'),('TYT','kimya','Maddenin Halleri'),('TYT','kimya','Kimyasal Hesaplamalar'),('TYT','kimya','Karışımlar'),('TYT','kimya','Asitler, Bazlar ve Tuzlar'),('TYT','kimya','Kimya Her Yerde'),
('TYT','biyoloji','Canlıların Ortak Özellikleri'),('TYT','biyoloji','Canlıların Temel Bileşenleri'),('TYT','biyoloji','Hücre'),('TYT','biyoloji','Canlıların Sınıflandırılması'),('TYT','biyoloji','Hücre Bölünmeleri'),('TYT','biyoloji','Kalıtım'),('TYT','biyoloji','Ekosistem Ekolojisi'),
('AYT','matematik','Polinomlar'),('AYT','matematik','İkinci Dereceden Denklemler'),('AYT','matematik','Eşitsizlikler'),('AYT','matematik','Parabol'),('AYT','matematik','Trigonometri'),('AYT','matematik','Logaritma'),('AYT','matematik','Diziler'),('AYT','matematik','Limit ve Süreklilik'),('AYT','matematik','Türev'),('AYT','matematik','İntegral'),
('AYT','geometri','Üçgenler'),('AYT','geometri','Dörtgenler ve Çokgenler'),('AYT','geometri','Çember ve Daire'),('AYT','geometri','Çemberin Analitiği'),('AYT','geometri','Dönüşüm Geometrisi'),('AYT','geometri','Katı Cisimler'),
('AYT','fizik','Vektörler'),('AYT','fizik','Kuvvet, Tork ve Denge'),('AYT','fizik','Atışlar'),('AYT','fizik','İtme ve Momentum'),('AYT','fizik','Çembersel Hareket'),('AYT','fizik','Basit Harmonik Hareket'),('AYT','fizik','Elektrik ve Manyetizma'),('AYT','fizik','Dalga Mekaniği'),('AYT','fizik','Modern Fizik'),
('AYT','kimya','Modern Atom Teorisi'),('AYT','kimya','Gazlar'),('AYT','kimya','Sıvı Çözeltiler'),('AYT','kimya','Kimyasal Tepkimelerde Enerji'),('AYT','kimya','Tepkime Hızı'),('AYT','kimya','Kimyasal Denge'),('AYT','kimya','Asit - Baz Dengesi'),('AYT','kimya','Elektrokimya'),('AYT','kimya','Organik Kimya'),
('AYT','biyoloji','Sinir Sistemi'),('AYT','biyoloji','Endokrin Sistem'),('AYT','biyoloji','Duyu Organları'),('AYT','biyoloji','Destek ve Hareket Sistemi'),('AYT','biyoloji','Sindirim Sistemi'),('AYT','biyoloji','Dolaşım Sistemi'),('AYT','biyoloji','Solunum Sistemi'),('AYT','biyoloji','Boşaltım Sistemi'),('AYT','biyoloji','Genden Proteine'),('AYT','biyoloji','Fotosentez ve Kemosentez'),('AYT','biyoloji','Bitki Biyolojisi');
