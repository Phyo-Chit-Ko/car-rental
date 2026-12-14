import postgres from "postgres";

const DB_URL = Deno.env.get("SUPABASE_DB_URL")!;
const sql = postgres(DB_URL);

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const changedBookings = await sql`select * from public.auto_update_daily_bookings_status()`;

    if (changedBookings.length < 1) {
      return new Response(
        JSON.stringify({ ok: true, message: "No bookings from yesterday needed updates." }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    const rejectedBookings = changedBookings.filter((b: any) => b.new_status === 'rejected');
    const completedBookings = changedBookings.filter((b: any) => b.new_status === 'completed');

    if (completedBookings.length > 0) {
      const bookingsByOwner: Record<string, string[]> = {};
      
      for (const booking of completedBookings) {
        if (!booking.owner_id) {
          console.error(`Missing owner_id for booking ${booking.booking_id}`);
          continue;
        }
        if (!bookingsByOwner[booking.owner_id]) {
          bookingsByOwner[booking.owner_id] = [];
        }
        bookingsByOwner[booking.owner_id].push(booking.booking_id);
      }

      for (const [ownerId, bookingIds] of Object.entries(bookingsByOwner)) {
        const totalCompleted = bookingIds.length;
        const messageBody = `${totalCompleted} of your bookings ended yesterday and are marked completed.`;
        const idsJson = JSON.stringify(bookingIds);

        await sql`
          insert into public.daily_reports (owner_id, total_completed, booking_ids, status, created_at)
          values (
            ${ownerId}::uuid, 
            ${totalCompleted}::int,
            ${idsJson}::jsonb,
            'completed',
            NOW()
          )
        `;

        await sql`
          insert into public.notifications (receiver_id, sender_id, reference_id, title, body, type)
          values (
            ${ownerId}::uuid,
            ${ownerId}::uuid,
            ${bookingIds[0]}::uuid,
            'Daily Booking Report',
            ${messageBody},
            'system'
          )
        `;
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message: `Successfully updated ${rejectedBookings.length} to rejected, ${completedBookings.length} to completed.`,
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error(error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
});
