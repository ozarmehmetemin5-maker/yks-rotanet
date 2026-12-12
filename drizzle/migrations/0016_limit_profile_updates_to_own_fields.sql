REVOKE UPDATE ON public.profiles FROM authenticated, anon;
GRANT UPDATE (username, display_name, bio, avatar_url, package, daily_goal_minutes, weekly_goal_minutes) ON public.profiles TO authenticated;