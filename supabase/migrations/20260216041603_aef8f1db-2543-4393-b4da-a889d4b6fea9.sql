-- Attach trigger for auto-creating profiles on user signup (only if a
-- fresh replay of the migration history hasn't already created it).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created') THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END;
$$;

-- Attach trigger for auto-creating subscriptions on user signup (same guard)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created_subscription') THEN
    CREATE TRIGGER on_auth_user_created_subscription
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_subscription();
  END IF;
END;
$$;

-- Backfill: create profiles for existing users who don't have one
INSERT INTO public.profiles (user_id, full_name, email)
SELECT id, raw_user_meta_data->>'full_name', email
FROM auth.users
WHERE id NOT IN (SELECT user_id FROM public.profiles)
ON CONFLICT DO NOTHING;

-- Backfill: create subscriptions for existing users who don't have one
INSERT INTO public.subscriptions (user_id, plan, resume_limit, resumes_used)
SELECT id, 'free', 10, 0
FROM auth.users
WHERE id NOT IN (SELECT user_id FROM public.subscriptions)
ON CONFLICT DO NOTHING;