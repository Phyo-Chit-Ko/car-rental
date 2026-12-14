CREATE TABLE public.notification_push_attempts (
  notification_id UUID PRIMARY KEY REFERENCES public.notifications(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'failed')),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  error_message TEXT
);

ALTER TABLE public.notification_push_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_push_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_push_attempts TO service_role;

DROP POLICY IF EXISTS "bookings_customer_create" ON public.bookings;
CREATE POLICY "bookings_customer_create" ON public.bookings
  FOR INSERT TO authenticated WITH CHECK (
    customer_id = auth.uid() AND status = 'pending' AND driver_id IS NULL
    AND NOT COALESCE((SELECT p.is_blacklist FROM public.profiles p WHERE p.id = auth.uid()), false)
    AND COALESCE((SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()), false)
    AND EXISTS (SELECT 1 FROM public.cars c WHERE c.id = bookings.car_id
      AND c.status = 'Available' AND c.owner_id <> auth.uid())
    AND start_date >= CURRENT_DATE
    AND start_date <= end_date
  );

CREATE OR REPLACE FUNCTION public.is_car_available(
  p_car_id UUID,
  p_start_date DATE,
  p_end_date DATE
) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_start_date IS NULL OR p_end_date IS NULL
     OR p_start_date < CURRENT_DATE OR p_start_date > p_end_date THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.cars c
    WHERE c.id = p_car_id AND c.status = 'Available' AND c.owner_id <> auth.uid()
  )
    AND NOT EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.car_id = p_car_id AND b.status = 'approved'
        AND b.start_date <= p_end_date AND b.end_date >= p_start_date
    );
END;
$$;

REVOKE ALL ON FUNCTION public.is_car_available(UUID, DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_car_available(UUID, DATE, DATE) TO authenticated;
