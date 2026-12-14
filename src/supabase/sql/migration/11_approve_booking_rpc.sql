CREATE OR REPLACE FUNCTION approve_booking_and_assign_driver(
  p_booking_id UUID,
  p_driver_id UUID
) RETURNS void AS $$
DECLARE
  v_car_id UUID;
BEGIN
  SELECT car_id INTO v_car_id FROM bookings WHERE id = p_booking_id;
  UPDATE bookings SET status = 'approved', driver_id = p_driver_id, updated_at = NOW() WHERE id = p_booking_id;
END;
$$ LANGUAGE plpgsql;
