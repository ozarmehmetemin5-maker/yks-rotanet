ALTER POLICY "Soru gorselleri read visible" ON storage.objects USING (
 bucket_id = 'soru-gorselleri' AND (
 EXISTS (
  SELECT 1 FROM public.question_images qi
  JOIN public.questions q ON q.id = qi.question_id
  WHERE qi.path = storage.objects.name
    AND qi.user_id::text = (storage.foldername(storage.objects.name))[1]
    AND q.user_id = qi.user_id
 ) OR EXISTS (
  SELECT 1 FROM public.solution_steps ss
  JOIN public.solutions s ON s.id = ss.solution_id
  JOIN public.questions q ON q.id = s.question_id
  WHERE ss.image_path = storage.objects.name
    AND s.user_id::text = (storage.foldername(storage.objects.name))[1]
 ) OR EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.avatar_url = storage.objects.name
    AND p.id::text = (storage.foldername(storage.objects.name))[1]
 )
 )
);
COMMENT ON POLICY "Soru gorselleri read visible" ON storage.objects IS 'Shared reads require a reference belonging to the file namespace owner. Question and solution joins run under caller RLS, preserving published, owner and administrator visibility. Foreign references cannot publish private files.';