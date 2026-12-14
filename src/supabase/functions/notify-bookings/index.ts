import postgres from 'postgres';

const databaseUrl = Deno.env.get('SUPABASE_DB_URL');
const automationSecret = Deno.env.get('AUTOMATION_SECRET');

if (!databaseUrl) throw new Error('SUPABASE_DB_URL is required');
const sql = postgres(databaseUrl);

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!automationSecret || automationSecret.length < 32) {
    return new Response('Automation secret is not configured', { status: 503 });
  }
  if (req.headers.get('authorization') !== `Bearer ${automationSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    // The SQL function updates bookings and creates reports/notifications atomically.
    const changedBookings = await sql`select * from public.auto_update_daily_bookings_status()`;
    for (const booking of changedBookings) {
      if (!booking.customer_id) continue;
      const title = booking.new_status === 'rejected' ? 'Booking request expired' : 'Rental completed';
      const body = booking.new_status === 'rejected'
        ? 'Your request was not approved before the rental start date.'
        : 'Your rental ended yesterday and is now marked complete.';
      const [recipient] = await sql`
        select expo_push_token from public.profiles where id = ${booking.customer_id}::uuid
      `;
      if (!recipient?.expo_push_token) continue;
      try {
        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            to: recipient.expo_push_token,
            sound: 'default',
            title,
            body,
            data: { type: 'booking_update', referenceId: booking.booking_id },
          }),
        });
      } catch (error) {
        console.error(`Push delivery failed for booking ${booking.booking_id}:`, error);
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      updated: changedBookings.length,
      message: `Processed ${changedBookings.length} booking status change(s).`,
    }), { headers: { 'Content-Type': 'application/json' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Daily booking automation failed';
    console.error(message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
