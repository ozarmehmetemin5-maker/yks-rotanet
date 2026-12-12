DROP POLICY "Profiles are public" ON public.profiles;
CREATE POLICY "Profiles readable by owner and admins" ON public.profiles
FOR SELECT TO authenticated
USING (id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
COMMENT ON POLICY "Profiles readable by owner and admins" ON public.profiles IS 'Only the profile owner and administrators may read profiles.';