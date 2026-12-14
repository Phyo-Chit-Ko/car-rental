ALTER TABLE public.notification_push_attempts
  ADD COLUMN IF NOT EXISTS message_id UUID;

UPDATE public.notification_push_attempts a
SET message_id = n.reference_id
FROM public.notifications n
WHERE n.id = a.notification_id
  AND n.type = 'message'
  AND a.message_id IS NULL;

WITH ranked_attempts AS (
  SELECT notification_id,
         ROW_NUMBER() OVER (
           PARTITION BY message_id
           ORDER BY
             CASE status WHEN 'sent' THEN 0 WHEN 'sending' THEN 1 ELSE 2 END,
             attempted_at ASC,
             notification_id
         ) AS attempt_rank
  FROM public.notification_push_attempts
  WHERE message_id IS NOT NULL
)
DELETE FROM public.notification_push_attempts a
USING ranked_attempts r
WHERE a.notification_id = r.notification_id
  AND r.attempt_rank > 1;

CREATE UNIQUE INDEX IF NOT EXISTS notification_push_attempts_message_id_unique
  ON public.notification_push_attempts (message_id)
  WHERE message_id IS NOT NULL;
