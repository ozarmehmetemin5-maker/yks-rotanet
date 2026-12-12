CREATE OR REPLACE FUNCTION public.tg_official_question() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF TG_OP='INSERT' THEN NEW.is_official := public.has_role(NEW.user_id,'admin');
ELSIF NEW.is_official IS DISTINCT FROM OLD.is_official AND NOT public.has_role(auth.uid(),'admin') THEN
RAISE EXCEPTION 'Yalnızca yöneticiler resmi soru onayını değiştirebilir.' USING ERRCODE='42501';
END IF;
RETURN NEW; END $$;
CREATE TRIGGER questions_official_update BEFORE UPDATE OF is_official ON public.questions FOR EACH ROW EXECUTE FUNCTION public.tg_official_question();