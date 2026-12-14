REVOKE ALL ON FUNCTION public.get_chat_push_token(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_booking_push_token(UUID, UUID) FROM PUBLIC, anon, authenticated;
DROP FUNCTION IF EXISTS public.get_chat_push_token(UUID);
DROP FUNCTION IF EXISTS public.get_booking_push_token(UUID, UUID);

CREATE OR REPLACE FUNCTION public.guard_recipient_read_only_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR COALESCE(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL
     OR (to_jsonb(OLD) ->> 'receiver_id')::UUID IS DISTINCT FROM auth.uid()
     OR (to_jsonb(NEW) ->> 'receiver_id')::UUID IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the recipient may mark this record as read';
  END IF;

  IF (to_jsonb(NEW) - 'is_read') IS DISTINCT FROM (to_jsonb(OLD) - 'is_read')
     OR (to_jsonb(NEW) ->> 'is_read')::BOOLEAN IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Recipients may only change is_read to true';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS messages_recipient_read_only_update ON public.messages;
CREATE TRIGGER messages_recipient_read_only_update
BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_recipient_read_only_update();

DROP TRIGGER IF EXISTS notifications_recipient_read_only_update ON public.notifications;
CREATE TRIGGER notifications_recipient_read_only_update
BEFORE UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.guard_recipient_read_only_update();
