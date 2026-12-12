ALTER TABLE public.questions DROP CONSTRAINT questions_exam_type_check;
ALTER TABLE public.questions ADD CONSTRAINT questions_exam_type_check CHECK (exam_type = ANY (ARRAY['TYT'::text, 'AYT'::text, 'Maarif'::text]));
ALTER TABLE public.topics DROP CONSTRAINT topics_exam_type_check;
ALTER TABLE public.topics ADD CONSTRAINT topics_exam_type_check CHECK (exam_type = ANY (ARRAY['TYT'::text, 'AYT'::text, 'Maarif'::text]));