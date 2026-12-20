REVOKE ALL ON public.pomodoro_timers FROM anon, authenticated;
GRANT SELECT ON public.pomodoro_timers TO authenticated;