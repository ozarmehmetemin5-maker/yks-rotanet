ALTER TABLE public.solutions
  ADD COLUMN video_path text,
  ADD COLUMN youtube_id text,
  ADD CONSTRAINT solutions_youtube_id_format CHECK (youtube_id IS NULL OR youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  ADD CONSTRAINT solutions_video_path_owner CHECK (video_path IS NULL OR video_path ~ ('^' || user_id::text || '/video/[0-9a-f-]{36}\.(mp4|webm|mov)$'));

CREATE UNIQUE INDEX solutions_video_path_idx ON public.solutions (video_path) WHERE video_path IS NOT NULL;

GRANT SELECT (video_path, youtube_id) ON public.solutions TO anon, authenticated;
GRANT INSERT (video_path, youtube_id) ON public.solutions TO authenticated;

CREATE POLICY "Cozum videolari upload own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'cozum-videolari' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Cozum videolari delete own folder" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'cozum-videolari' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Cozum videolari read own or visible" ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'cozum-videolari'
    AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR (
        coalesce(storage.objects.owner_id, storage.objects.owner::text) = (storage.foldername(storage.objects.name))[1]
        AND EXISTS (
          SELECT 1 FROM public.solutions s
          JOIN public.questions q ON q.id = s.question_id
          WHERE s.video_path = storage.objects.name
            AND s.user_id::text = (storage.foldername(storage.objects.name))[1]
        )
      )
    )
  );