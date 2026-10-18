ALTER TABLE public.snippets ADD COLUMN folder_name text NOT NULL DEFAULT 'General';

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own support insert" ON public.support_messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND length(message) BETWEEN 1 AND 5000);
CREATE POLICY "own support select" ON public.support_messages FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, status, signup_at, trial_end_date)
  VALUES (NEW.id, NEW.email,
    CASE WHEN lower(NEW.email) = 'jamaladeoye075@gmail.com' THEN 'lifetime' ELSE 'trialing' END,
    now(), now() + interval '3 days');
  RETURN NEW;
END; $$;
UPDATE public.profiles SET status = 'lifetime' WHERE lower(email) = 'jamaladeoye075@gmail.com';