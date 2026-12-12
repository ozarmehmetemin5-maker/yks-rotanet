ALTER TABLE public.questions ADD COLUMN is_official boolean NOT NULL DEFAULT false;
UPDATE public.questions q SET is_official=true WHERE public.has_role(q.user_id,'admin');
CREATE INDEX questions_official_created_idx ON public.questions (status,created_at DESC) WHERE is_official;
CREATE FUNCTION public.tg_official_question() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN NEW.is_official := public.has_role(NEW.user_id,'admin'); RETURN NEW; END $$;
REVOKE EXECUTE ON FUNCTION public.tg_official_question() FROM public,anon,authenticated;
CREATE TRIGGER questions_official_insert BEFORE INSERT ON public.questions FOR EACH ROW EXECUTE FUNCTION public.tg_official_question();
CREATE FUNCTION public.admin_set_official(_question_id uuid,_official boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnızca yöneticiler resmi soru onayı verebilir.' USING ERRCODE='42501'; END IF;
UPDATE public.questions SET is_official=_official WHERE id=_question_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Soru bulunamadı.'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_official(uuid,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_official(uuid,boolean) TO authenticated,service_role;