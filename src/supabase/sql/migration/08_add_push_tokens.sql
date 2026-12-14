ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS expo_push_token TEXT;

CREATE POLICY "Anyone can view profiles"
  ON public.profiles FOR SELECT
  USING (auth.role() = 'authenticated');
