CREATE OR REPLACE FUNCTION public.get_car_approved_booking_dates(
  p_car_ids UUID[],
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE(car_id UUID, start_date DATE, end_date DATE)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT b.car_id, b.start_date, b.end_date
  FROM public.bookings b
  JOIN public.cars c ON c.id = b.car_id
  WHERE auth.uid() IS NOT NULL
    AND p_car_ids IS NOT NULL
    AND cardinality(p_car_ids) > 0
    AND p_start_date IS NOT NULL
    AND p_end_date IS NOT NULL
    AND p_start_date <= p_end_date
    AND c.status = 'Available'
    AND b.car_id = ANY(p_car_ids)
    AND b.status = 'approved'
    AND b.start_date <= p_end_date
    AND b.end_date >= p_start_date;
$$;

REVOKE ALL ON FUNCTION public.get_car_approved_booking_dates(UUID[], DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_car_approved_booking_dates(UUID[], DATE, DATE) TO authenticated;
