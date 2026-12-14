-- Data access and transactional guards for the renter/owner app workflows.
DELETE FROM public.reviews older USING public.reviews newer
WHERE older.car_id = newer.car_id AND older.user_id = newer.user_id AND older.id < newer.id;
CREATE UNIQUE INDEX IF NOT EXISTS reviews_car_user_unique ON public.reviews(car_id, user_id);
CREATE INDEX IF NOT EXISTS bookings_car_dates_status_idx ON public.bookings(car_id, start_date, end_date, status);
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx ON public.messages(sender_id, receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_receiver_created_idx ON public.notifications(receiver_id, created_at DESC);
DELETE FROM public.car_images older USING public.car_images newer
WHERE older.car_id = newer.car_id AND older.image_url = newer.image_url AND older.id > newer.id;
WITH chosen_cover AS (
  SELECT car_id, min(id::text)::uuid AS image_id FROM public.car_images
  WHERE is_primary GROUP BY car_id
)
UPDATE public.car_images image SET is_primary = (image.id = chosen_cover.image_id)
FROM chosen_cover WHERE image.car_id = chosen_cover.car_id;
CREATE UNIQUE INDEX IF NOT EXISTS car_images_car_url_unique ON public.car_images(car_id, image_url);
CREATE UNIQUE INDEX IF NOT EXISTS car_images_one_cover_unique ON public.car_images(car_id) WHERE is_primary;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;

DROP POLICY IF EXISTS "Authenticated users can upload car images" ON storage.objects;
CREATE POLICY "Owners can upload car images" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'car-images' AND owner = auth.uid() AND EXISTS (
      SELECT 1 FROM public.cars c
      WHERE c.id::text = (storage.foldername(name))[1] AND c.owner_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "Authenticated users can upload profile images" ON storage.objects;
CREATE POLICY "Users can upload own profile images" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'profiles' AND owner = auth.uid()
      AND (storage.foldername(name))[1] = auth.uid()::text
  );
DROP POLICY IF EXISTS "Users can upload their own licenses" ON storage.objects;
CREATE POLICY "Users can upload own license images" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'licenses' AND owner = auth.uid()
      AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Anyone can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_own_or_booking_counterparty" ON public.profiles;
DROP POLICY IF EXISTS "profile_update_own" ON public.profiles;
CREATE POLICY "profile_select_own_or_booking_counterparty" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profile_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.protect_profile_authority_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = OLD.id THEN
    NEW.role := OLD.role;
    NEW.is_active := OLD.is_active;
    NEW.is_blacklist := OLD.is_blacklist;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_profile_authority_fields ON public.profiles;
CREATE TRIGGER protect_profile_authority_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_authority_fields();

-- This view exposes only fields appropriate for names/avatars in listings and chats.
CREATE OR REPLACE VIEW public.public_profiles WITH (security_barrier = true) AS
  SELECT id, full_name, avatar_url, role FROM public.profiles;
GRANT SELECT ON public.public_profiles TO authenticated;

CREATE OR REPLACE VIEW public.booking_profiles WITH (security_barrier = true) AS
  SELECT p.id, p.full_name, p.phone, p.avatar_url
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bookings b JOIN public.cars c ON c.id = b.car_id
    WHERE (b.customer_id = auth.uid() AND c.owner_id = p.id)
       OR (c.owner_id = auth.uid() AND b.customer_id = p.id)
  );
GRANT SELECT ON public.booking_profiles TO authenticated;

CREATE OR REPLACE VIEW public.booking_drivers WITH (security_barrier = true) AS
  SELECT b.id AS booking_id, d.id, d.name, d.phone, d.photo_url
  FROM public.bookings b JOIN public.drivers d ON d.id = b.driver_id
  JOIN public.cars c ON c.id = b.car_id
  WHERE auth.uid() IS NOT NULL AND (b.customer_id = auth.uid() OR c.owner_id = auth.uid());
GRANT SELECT ON public.booking_drivers TO authenticated;

DROP POLICY IF EXISTS "cars_read_available_or_owned" ON public.cars;
DROP POLICY IF EXISTS "cars_owner_insert" ON public.cars;
DROP POLICY IF EXISTS "cars_owner_update" ON public.cars;
DROP POLICY IF EXISTS "cars_owner_delete" ON public.cars;
CREATE POLICY "cars_read_available_or_owned" ON public.cars
  FOR SELECT TO authenticated USING (
    status = 'Available' OR owner_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.car_id = cars.id AND b.customer_id = auth.uid())
  );
CREATE POLICY "cars_owner_insert" ON public.cars
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active
  ));
CREATE POLICY "cars_owner_update" ON public.cars
  FOR UPDATE TO authenticated USING (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active
  )) WITH CHECK (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active
  ));
CREATE POLICY "cars_owner_delete" ON public.cars
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "car_images_read_available_or_owned" ON public.car_images;
DROP POLICY IF EXISTS "car_images_owner_manage" ON public.car_images;
CREATE POLICY "car_images_read_available_or_owned" ON public.car_images
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.cars c WHERE c.id = car_images.car_id
      AND (c.status = 'Available' OR c.owner_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.car_id = c.id AND b.customer_id = auth.uid()))
  ));
CREATE POLICY "car_images_owner_manage" ON public.car_images
  FOR ALL TO authenticated USING (EXISTS (
    SELECT 1 FROM public.cars c WHERE c.id = car_images.car_id AND c.owner_id = auth.uid()
  )) WITH CHECK (EXISTS (
    SELECT 1 FROM public.cars c WHERE c.id = car_images.car_id AND c.owner_id = auth.uid()
  ));

DROP POLICY IF EXISTS "drivers_owner_manage" ON public.drivers;
CREATE POLICY "drivers_owner_manage" ON public.drivers
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active
  )) WITH CHECK (owner_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active
  ));

DROP POLICY IF EXISTS "bookings_participant_read" ON public.bookings;
DROP POLICY IF EXISTS "bookings_customer_create" ON public.bookings;
DROP POLICY IF EXISTS "bookings_participant_update" ON public.bookings;
CREATE POLICY "bookings_participant_read" ON public.bookings
  FOR SELECT TO authenticated USING (
    customer_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.cars c WHERE c.id = bookings.car_id AND c.owner_id = auth.uid()
    )
  );
CREATE POLICY "bookings_customer_create" ON public.bookings
  FOR INSERT TO authenticated WITH CHECK (
    customer_id = auth.uid() AND status = 'pending' AND driver_id IS NULL
    AND NOT COALESCE((SELECT p.is_blacklist FROM public.profiles p WHERE p.id = auth.uid()), false)
    AND COALESCE((SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()), false)
    AND EXISTS (SELECT 1 FROM public.cars c WHERE c.id = bookings.car_id
      AND c.status = 'Available' AND c.owner_id <> auth.uid())
    AND start_date <= end_date
  );
CREATE POLICY "bookings_participant_update" ON public.bookings
  FOR UPDATE TO authenticated USING (customer_id = auth.uid() AND status = 'pending')
  WITH CHECK (customer_id = auth.uid() AND status = 'rejected');

CREATE OR REPLACE FUNCTION public.limit_customer_booking_cancellation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.customer_id AND OLD.status = 'pending' AND NEW.status = 'rejected'
     AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;
  IF auth.uid() = OLD.customer_id THEN
    RAISE EXCEPTION 'Customers may only cancel pending bookings';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS limit_customer_booking_cancellation ON public.bookings;
CREATE TRIGGER limit_customer_booking_cancellation
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.limit_customer_booking_cancellation();

CREATE OR REPLACE FUNCTION public.notify_owner_booking_cancelled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_owner UUID;
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'rejected' AND auth.uid() = OLD.customer_id THEN
    SELECT c.owner_id INTO v_owner FROM public.cars c WHERE c.id = NEW.car_id;
    IF v_owner IS NOT NULL THEN
      INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
      VALUES (v_owner, OLD.customer_id, OLD.id, 'Booking request cancelled',
        'The renter cancelled their pending request.', 'booking_update');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_owner_booking_cancelled ON public.bookings;
CREATE TRIGGER notify_owner_booking_cancelled
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_owner_booking_cancelled();

CREATE OR REPLACE FUNCTION public.notify_owner_new_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_owner UUID;
BEGIN
  SELECT c.owner_id INTO v_owner FROM public.cars c WHERE c.id = NEW.car_id;
  IF v_owner IS NOT NULL THEN
    INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
    VALUES (v_owner, NEW.customer_id, NEW.id, 'New booking request',
      'A renter requested your car. Review the dates and respond.', 'booking_update');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_owner_new_booking ON public.bookings;
CREATE TRIGGER notify_owner_new_booking
  AFTER INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_owner_new_booking();

DROP POLICY IF EXISTS "reviews_read" ON public.reviews;
DROP POLICY IF EXISTS "reviews_customer_write" ON public.reviews;
DROP POLICY IF EXISTS "reviews_customer_update" ON public.reviews;
DROP POLICY IF EXISTS "reviews_customer_delete" ON public.reviews;
CREATE POLICY "reviews_read" ON public.reviews
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "reviews_customer_write" ON public.reviews
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.car_id = reviews.car_id
        AND b.customer_id = auth.uid() AND b.status = 'completed'
    )
  );
CREATE POLICY "reviews_customer_update" ON public.reviews
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "reviews_customer_delete" ON public.reviews
  FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can read their messages" ON public.messages;
DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
DROP POLICY IF EXISTS "Receiver can mark as read" ON public.messages;
CREATE POLICY "Users can read their messages" ON public.messages
  FOR SELECT TO authenticated USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
CREATE POLICY "Users can send messages" ON public.messages
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = sender_id AND sender_id <> receiver_id);
CREATE POLICY "Receiver can mark as read" ON public.messages
  FOR UPDATE TO authenticated USING (auth.uid() = receiver_id) WITH CHECK (auth.uid() = receiver_id);

DROP POLICY IF EXISTS "notifications_receiver_read" ON public.notifications;
DROP POLICY IF EXISTS "notifications_receiver_update" ON public.notifications;
DROP POLICY IF EXISTS "notifications_message_insert" ON public.notifications;
CREATE POLICY "notifications_receiver_read" ON public.notifications
  FOR SELECT TO authenticated USING (receiver_id = auth.uid());
CREATE POLICY "notifications_receiver_update" ON public.notifications
  FOR UPDATE TO authenticated USING (receiver_id = auth.uid()) WITH CHECK (receiver_id = auth.uid());
CREATE POLICY "notifications_message_insert" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (
    sender_id = auth.uid() AND type = 'message'
    AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = notifications.reference_id
      AND m.sender_id = auth.uid() AND m.receiver_id = notifications.receiver_id)
  );

DROP POLICY IF EXISTS "wishlist_owner_manage" ON public.wishlist;
DROP POLICY IF EXISTS "wishlist_owner_read" ON public.wishlist;
DROP POLICY IF EXISTS "wishlist_available_car_add" ON public.wishlist;
DROP POLICY IF EXISTS "wishlist_owner_delete" ON public.wishlist;
CREATE POLICY "wishlist_owner_read" ON public.wishlist
  FOR SELECT TO authenticated USING (customer_id = auth.uid());
CREATE POLICY "wishlist_available_car_add" ON public.wishlist
  FOR INSERT TO authenticated WITH CHECK (
    customer_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.cars c WHERE c.id = wishlist.car_id
        AND c.status = 'Available' AND c.owner_id <> auth.uid()
    )
  );
CREATE POLICY "wishlist_owner_delete" ON public.wishlist
  FOR DELETE TO authenticated USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "daily_reports_owner_read" ON public.daily_reports;
CREATE POLICY "daily_reports_owner_read" ON public.daily_reports
  FOR SELECT TO authenticated USING (owner_id = auth.uid());

-- Enforce booking overlap and owner authorization inside the same transaction.
CREATE OR REPLACE FUNCTION public.approve_booking_and_assign_driver(
  p_booking_id UUID,
  p_driver_id UUID DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_owner UUID;
BEGIN
  SELECT b.* INTO v_booking
  FROM public.bookings b JOIN public.cars c ON c.id = b.car_id
  WHERE b.id = p_booking_id AND c.owner_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active)
  FOR UPDATE OF b;

  IF auth.uid() IS NULL OR NOT FOUND THEN RAISE EXCEPTION 'Booking not found or not owned by current user'; END IF;
  IF v_booking.status <> 'pending' THEN RAISE EXCEPTION 'Only pending bookings can be approved'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.car_id = v_booking.car_id AND b.id <> v_booking.id
      AND b.status = 'approved'
      AND b.start_date <= v_booking.end_date AND b.end_date >= v_booking.start_date
  ) THEN RAISE EXCEPTION 'The car has an overlapping approved booking'; END IF;

  IF p_driver_id IS NOT NULL THEN
    SELECT c.owner_id INTO v_owner FROM public.cars c WHERE c.id = v_booking.car_id;
    PERFORM 1 FROM public.drivers d
    WHERE d.id = p_driver_id AND d.owner_id = v_owner AND d.status = 'available'
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected driver is unavailable';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.driver_id = p_driver_id AND b.id <> v_booking.id
        AND b.status = 'approved' AND b.start_date <= v_booking.end_date AND b.end_date >= v_booking.start_date
    ) THEN RAISE EXCEPTION 'Driver has an overlapping approved booking'; END IF;
  END IF;

  UPDATE public.bookings SET status = 'approved', driver_id = p_driver_id, updated_at = NOW()
  WHERE id = p_booking_id;
  IF p_driver_id IS NOT NULL THEN
    UPDATE public.drivers SET status = 'busy' WHERE id = p_driver_id;
  END IF;
  INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
  VALUES (v_booking.customer_id, auth.uid(), v_booking.id, 'Booking approved',
    'Your booking request has been approved.', 'booking_update');
END;
$$;
REVOKE ALL ON FUNCTION public.approve_booking_and_assign_driver(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_booking_and_assign_driver(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_booking(p_booking_id UUID)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_customer UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  UPDATE public.bookings b SET status = 'rejected', updated_at = NOW()
  FROM public.cars c
  WHERE b.id = p_booking_id AND b.car_id = c.id AND c.owner_id = auth.uid() AND b.status = 'pending'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'car_owner' AND p.is_active)
  RETURNING b.customer_id INTO v_customer;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending booking not found or not owned by current user'; END IF;
  INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
  VALUES (v_customer, auth.uid(), p_booking_id, 'Booking declined',
    'The owner could not accept your booking request.', 'booking_update');
END;
$$;
REVOKE ALL ON FUNCTION public.reject_booking(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_booking(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_chat_push_token(p_receiver_id UUID)
RETURNS TEXT
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT p.expo_push_token
  FROM public.profiles p
  WHERE p.id = p_receiver_id
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.sender_id = auth.uid() AND m.receiver_id = p_receiver_id
    )
$$;
REVOKE ALL ON FUNCTION public.get_chat_push_token(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_chat_push_token(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_booking_push_token(p_booking_id UUID, p_receiver_id UUID)
RETURNS TEXT
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT p.expo_push_token
  FROM public.bookings b JOIN public.cars c ON c.id = b.car_id
  JOIN public.profiles p ON p.id = p_receiver_id
  WHERE b.id = p_booking_id AND auth.uid() IS NOT NULL AND p_receiver_id <> auth.uid()
    AND ((b.customer_id = auth.uid() AND c.owner_id = p_receiver_id)
      OR (c.owner_id = auth.uid() AND b.customer_id = p_receiver_id))
$$;
REVOKE ALL ON FUNCTION public.get_booking_push_token(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_booking_push_token(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_car_available(
  p_car_id UUID,
  p_start_date DATE,
  p_end_date DATE
) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
    RETURN false;
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.cars c WHERE c.id = p_car_id AND c.status = 'Available' AND c.owner_id <> auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.car_id = p_car_id AND b.status = 'approved'
        AND b.start_date <= p_end_date AND b.end_date >= p_start_date
    );
END;
$$;
REVOKE ALL ON FUNCTION public.is_car_available(UUID, DATE, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_car_available(UUID, DATE, DATE) TO authenticated;

CREATE OR REPLACE FUNCTION public.release_driver_when_booking_ends()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'approved' AND NEW.status IN ('completed', 'rejected') AND OLD.driver_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.bookings b WHERE b.driver_id = OLD.driver_id AND b.id <> OLD.id
         AND b.status = 'approved' AND b.end_date >= current_date
     ) THEN
    UPDATE public.drivers SET status = 'available' WHERE id = OLD.driver_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS release_driver_after_booking ON public.bookings;
CREATE TRIGGER release_driver_after_booking
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.release_driver_when_booking_ends();

CREATE OR REPLACE FUNCTION public.prevent_overlapping_car_booking()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'approved' THEN
    PERFORM 1 FROM public.cars WHERE id = NEW.car_id FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.car_id = NEW.car_id AND b.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND b.status = 'approved'
        AND b.start_date <= NEW.end_date AND b.end_date >= NEW.start_date
    ) THEN RAISE EXCEPTION 'Car has an overlapping booking request'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prevent_overlapping_car_booking ON public.bookings;
CREATE TRIGGER prevent_overlapping_car_booking
  BEFORE INSERT OR UPDATE OF car_id, start_date, end_date, status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_overlapping_car_booking();

CREATE OR REPLACE FUNCTION public.validate_customer_booking_price()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_daily_price NUMERIC;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.customer_id THEN
    SELECT c.price_per_day INTO v_daily_price FROM public.cars c WHERE c.id = NEW.car_id;
    IF v_daily_price IS NULL OR NEW.start_date > NEW.end_date
      OR NEW.total_price <> v_daily_price * (NEW.end_date - NEW.start_date + 1) THEN
      RAISE EXCEPTION 'Booking price or dates are invalid';
    END IF;
    IF NEW.driver_id IS NOT NULL THEN
      RAISE EXCEPTION 'Only the car owner can assign a driver';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS validate_customer_booking_price ON public.bookings;
CREATE TRIGGER validate_customer_booking_price
  BEFORE INSERT OR UPDATE OF customer_id, car_id, start_date, end_date, total_price, driver_id ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.validate_customer_booking_price();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role, nrc, gender, postal_code)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    CASE WHEN NEW.raw_user_meta_data->>'role' = 'car_owner' THEN 'car_owner' ELSE 'user' END,
    NULLIF(NEW.raw_user_meta_data->>'nrc', ''),
    NULLIF(NEW.raw_user_meta_data->>'gender', ''),
    NULLIF(NEW.raw_user_meta_data->>'postal_code', '')
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_update_daily_bookings_status()
RETURNS TABLE (
  booking_id UUID,
  customer_id UUID,
  driver_id UUID,
  car_id UUID,
  owner_id UUID,
  start_date DATE,
  end_date DATE,
  old_status TEXT,
  new_status TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking RECORD;
  v_completed_by_owner JSONB := '{}'::jsonb;
  v_owner_key TEXT;
  v_booking_ids JSONB;
  v_status TEXT;
BEGIN
  FOR v_booking IN
    SELECT b.id, b.customer_id, b.driver_id, b.car_id, b.start_date, b.end_date, b.status, c.owner_id
    FROM public.bookings b JOIN public.cars c ON c.id = b.car_id
    WHERE (b.status = 'pending' AND b.start_date = current_date - 1)
       OR (b.status = 'approved' AND b.end_date = current_date - 1)
    FOR UPDATE OF b
  LOOP
    v_status := CASE WHEN v_booking.status = 'pending' THEN 'rejected' ELSE 'completed' END;
    UPDATE public.bookings SET status = v_status, updated_at = NOW() WHERE id = v_booking.id;

    INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
    VALUES (
      v_booking.customer_id,
      v_booking.owner_id,
      v_booking.id,
      CASE WHEN v_status = 'rejected' THEN 'Booking request expired' ELSE 'Rental completed' END,
      CASE WHEN v_status = 'rejected'
        THEN 'Your request was not approved before the rental start date.'
        ELSE 'Your rental ended yesterday and is now marked complete.'
      END,
      'booking_update'
    );

    IF v_status = 'completed' AND v_booking.owner_id IS NOT NULL THEN
      v_completed_by_owner := jsonb_set(
        v_completed_by_owner,
        ARRAY[v_booking.owner_id::text],
        COALESCE(v_completed_by_owner -> v_booking.owner_id::text, '[]'::jsonb) || jsonb_build_array(v_booking.id),
        true
      );
    END IF;

    booking_id := v_booking.id;
    customer_id := v_booking.customer_id;
    driver_id := v_booking.driver_id;
    car_id := v_booking.car_id;
    owner_id := v_booking.owner_id;
    start_date := v_booking.start_date;
    end_date := v_booking.end_date;
    old_status := v_booking.status;
    new_status := v_status;
    RETURN NEXT;
  END LOOP;

  FOR v_owner_key, v_booking_ids IN SELECT key, value FROM jsonb_each(v_completed_by_owner)
  LOOP
    INSERT INTO public.daily_reports (owner_id, total_completed, booking_ids, status, created_at)
    VALUES (v_owner_key::uuid, jsonb_array_length(v_booking_ids), v_booking_ids, 'completed', NOW());

    INSERT INTO public.notifications (receiver_id, sender_id, reference_id, title, body, type)
    VALUES (
      v_owner_key::uuid,
      v_owner_key::uuid,
      (v_booking_ids ->> 0)::uuid,
      'Daily Booking Report',
      jsonb_array_length(v_booking_ids)::text || ' of your bookings ended yesterday and are marked completed.',
      'system'
    );
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.auto_update_daily_bookings_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_update_daily_bookings_status() TO service_role;
