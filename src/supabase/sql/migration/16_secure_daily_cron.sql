-- Migration 14 used placeholders in its URL/token. Remove that job and create the
-- real 00:05 daily call only when operators have installed both Vault secrets.
DO $$
DECLARE
  v_project_url TEXT;
  v_automation_secret TEXT;
  v_command TEXT;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE 'SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = $1'
      USING 'notify-bookings-job';
  END IF;

  IF to_regclass('vault.decrypted_secrets') IS NULL OR to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'Daily booking cron not scheduled: enable Supabase Vault and pg_cron, then rerun this migration.';
    RETURN;
  END IF;

  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1 LIMIT 1'
    INTO v_project_url USING 'supabase_project_url';
  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1 LIMIT 1'
    INTO v_automation_secret USING 'notify_bookings_automation_secret';

  IF COALESCE(v_project_url, '') = '' OR COALESCE(v_automation_secret, '') = '' THEN
    RAISE NOTICE 'Daily booking cron not scheduled: add supabase_project_url and notify_bookings_automation_secret to Vault, then rerun this migration.';
    RETURN;
  END IF;

  v_command := format(
    'SELECT net.http_post(url := %L, headers := jsonb_build_object(''Content-Type'', ''application/json'', ''Authorization'', ''Bearer '' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = %L LIMIT 1)), body := ''{}''::jsonb);',
    rtrim(v_project_url, '/') || '/functions/v1/notify-bookings',
    'notify_bookings_automation_secret'
  );
  PERFORM cron.schedule('notify-bookings-job', '5 0 * * *', v_command);
END;
$$;
