create policy "Soru gorselleri read visible" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'soru-gorselleri' and (
      exists (select 1 from public.question_images qi where qi.path = name)
      or exists (select 1 from public.solution_steps ss where ss.image_path = name)
      or exists (select 1 from public.profiles p where p.avatar_url = name)
    )
  );
create index question_images_path_idx on public.question_images (path);
create index solution_steps_image_path_idx on public.solution_steps (image_path);
create index profiles_avatar_url_idx on public.profiles (avatar_url);