ALTER TABLE public.questions ADD COLUMN difficulty text;
ALTER TABLE public.questions ADD CONSTRAINT questions_difficulty_valid CHECK (difficulty IS NULL OR difficulty IN ('easy','medium','hard'));
GRANT INSERT (difficulty), UPDATE (difficulty) ON public.questions TO authenticated;