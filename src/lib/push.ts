import { supabase } from '@/lib/supabase';

export async function notifyBookingPartner(
  bookingId: string,
  receiverId: string | null | undefined,
) {
  if (!receiverId) return;
  await supabase.functions.invoke('send-user-notification', {
    body: {
      kind: 'booking_update',
      referenceId: bookingId,
      receiverId,
    },
  });
}
