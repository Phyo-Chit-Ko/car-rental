-- DEVELOPMENT ONLY. Run with the Supabase SQL editor/service role.
-- All four accounts use the demo password RentalDemo2026!; never run in production.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'owner1@carrental.test', extensions.crypt('RentalDemo2026!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Aung Ko Ko","role":"car_owner","nrc":"12/DEF(N)234567","gender":"Male","postal_code":"11051"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'owner2@carrental.test', extensions.crypt('RentalDemo2026!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Mya Mya Win","role":"car_owner","nrc":"12/GHI(N)345678","gender":"Female","postal_code":"05011"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', 'renter1@carrental.test', extensions.crypt('RentalDemo2026!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Kyaw Zin Htet","role":"user","nrc":"12/JKL(N)456789","gender":"Male","postal_code":"11041"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', 'renter2@carrental.test', extensions.crypt('RentalDemo2026!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Su Su Htwe","role":"user","nrc":"12/MNO(N)567890","gender":"Female","postal_code":"11051"}', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, created_at, updated_at)
VALUES
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '{"sub":"11111111-1111-4111-8111-111111111111","email":"owner1@carrental.test"}', 'email', 'owner1@carrental.test', now(), now()),
  (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', '{"sub":"22222222-2222-4222-8222-222222222222","email":"owner2@carrental.test"}', 'email', 'owner2@carrental.test', now(), now()),
  (gen_random_uuid(), '33333333-3333-4333-8333-333333333333', '{"sub":"33333333-3333-4333-8333-333333333333","email":"renter1@carrental.test"}', 'email', 'renter1@carrental.test', now(), now()),
  (gen_random_uuid(), '44444444-4444-4444-8444-444444444444', '{"sub":"44444444-4444-4444-8444-444444444444","email":"renter2@carrental.test"}', 'email', 'renter2@carrental.test', now(), now())
ON CONFLICT (provider_id, provider) DO NOTHING;

UPDATE public.profiles SET
  full_name = 'Aung Ko Ko', phone = '09-222-222-222', nrc = '12/DEF(N)234567',
  gender = 'Male', postal_code = '11051', role = 'car_owner'
WHERE id = '11111111-1111-4111-8111-111111111111';
UPDATE public.profiles SET
  full_name = 'Mya Mya Win', phone = '09-333-333-333', nrc = '12/GHI(N)345678',
  gender = 'Female', postal_code = '05011', role = 'car_owner'
WHERE id = '22222222-2222-4222-8222-222222222222';
UPDATE public.profiles SET
  full_name = 'Kyaw Zin Htet', phone = '09-444-444-444', nrc = '12/JKL(N)456789',
  gender = 'Male', postal_code = '11041', role = 'user'
WHERE id = '33333333-3333-4333-8333-333333333333';
UPDATE public.profiles SET
  full_name = 'Su Su Htwe', phone = '09-555-555-555', nrc = '12/MNO(N)567890',
  gender = 'Female', postal_code = '11051', role = 'user'
WHERE id = '44444444-4444-4444-8444-444444444444';

INSERT INTO public.cars (id, owner_id, brand, model, price_per_day, seats, car_type, status, postal_code, location, description)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'Toyota', 'Vios 2022', 45000, 5, 'Sedan', 'Available', '11051', 'Yangon, Hlaing Township', 'Reliable city sedan with air conditioning and Bluetooth.'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '11111111-1111-4111-8111-111111111111', 'Honda', 'Fit 2021', 40000, 5, 'Hatchback', 'Available', '11041', 'Yangon, Kamaryut Township', 'Compact, fuel-efficient car for daily trips.'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '22222222-2222-4222-8222-222222222222', 'Toyota', 'Alphard 2023', 120000, 7, 'Van', 'Available', '05021', 'Mandalay, Maha Aung Myay', 'Comfortable seven-seat premium van.')
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, price_per_day = EXCLUDED.price_per_day;

INSERT INTO public.car_images (car_id, image_url, is_primary)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=80', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1200&q=80', true)
ON CONFLICT DO NOTHING;

INSERT INTO public.drivers (id, owner_id, name, phone, gender, status)
VALUES
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '11111111-1111-4111-8111-111111111111', 'Min Thu', '09-666-666-666', 'Male', 'available'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2', '11111111-1111-4111-8111-111111111111', 'Zaw Win', '09-777-777-777', 'Male', 'available')
ON CONFLICT (id) DO NOTHING;

UPDATE public.drivers SET status = 'busy' WHERE id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

INSERT INTO public.bookings (id, customer_id, car_id, driver_id, start_date, end_date, total_price, pickup_location, dropoff_location, status)
VALUES
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', '33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', NULL, current_date + 5, current_date + 6, 90000, 'Yangon Airport', 'Yangon Airport', 'pending'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', '44444444-4444-4444-8444-444444444444', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', current_date + 1, current_date + 3, 120000, 'Kamaryut', 'Kamaryut', 'approved'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3', '33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', NULL, current_date - 4, current_date - 3, 80000, 'Downtown Yangon', 'Downtown Yangon', 'completed')
ON CONFLICT (id) DO NOTHING;
