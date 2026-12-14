import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Push delivery is not configured' }, 503);
  }

  const authorization = req.headers.get('authorization') ?? '';
  const accessToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!accessToken) return jsonResponse({ error: 'Unauthorized' }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
  const senderId = authData.user?.id;
  if (authError || !senderId) return jsonResponse({ error: 'Unauthorized' }, 401);

  let payload: { kind?: string; referenceId?: string; receiverId?: string };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid request body' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let notification: {
    id: string;
    receiver_id: string;
    sender_id: string | null;
    reference_id: string;
    type: string;
    title?: string | null;
    body?: string | null;
  } | null = null;
  let pushTitle = '';
  let pushBody = '';
  let messageId: string | null = null;

  if (payload.kind === 'message' && payload.referenceId) {
    const { data: message, error: messageError } = await admin.from('messages')
      .select('id, sender_id, receiver_id, content')
      .eq('id', payload.referenceId)
      .maybeSingle();
    if (messageError) return jsonResponse({ error: 'Could not verify message' }, 500);
    if (!message || message.sender_id !== senderId) {
      return jsonResponse({ error: 'Message does not belong to this sender' }, 403);
    }

    const { data, error } = await admin.from('notifications')
      .select('id, receiver_id, sender_id, reference_id, type')
      .eq('reference_id', message.id)
      .eq('sender_id', message.sender_id)
      .eq('receiver_id', message.receiver_id)
      .eq('type', 'message')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return jsonResponse({ error: 'Could not verify notification' }, 500);
    notification = data;
    if (notification) {
      messageId = message.id;
      const { data: senderProfile, error: profileError } = await admin.from('profiles')
        .select('full_name')
        .eq('id', senderId)
        .maybeSingle();
      if (profileError) return jsonResponse({ error: 'Could not load sender profile' }, 500);
      pushTitle = `New message from ${senderProfile?.full_name || 'Someone'}`;
      pushBody = message.content;
    }
  } else if (payload.kind === 'booking_update' && payload.referenceId && payload.receiverId) {
    const { data, error } = await admin.from('notifications')
      .select('id, receiver_id, sender_id, reference_id, title, body, type')
      .eq('reference_id', payload.referenceId)
      .eq('receiver_id', payload.receiverId)
      .eq('sender_id', senderId)
      .eq('type', 'booking_update')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return jsonResponse({ error: 'Could not verify notification' }, 500);
    notification = data;
    if (notification) {
      pushTitle = notification.title ?? 'Booking update';
      pushBody = notification.body ?? 'There is an update to your booking.';
    }
  } else {
    return jsonResponse({ error: 'Invalid notification request' }, 400);
  }

  const verifiedNotification = notification;
  if (!verifiedNotification || verifiedNotification.sender_id !== senderId) {
    return jsonResponse({ error: 'No matching notification exists for this sender' }, 403);
  }

  const { data: recipient, error: recipientError } = await admin.from('profiles')
    .select('expo_push_token')
    .eq('id', verifiedNotification.receiver_id)
    .maybeSingle();
  if (recipientError) return jsonResponse({ error: 'Could not load recipient' }, 500);
  if (!recipient?.expo_push_token) return jsonResponse({ sent: false });

  const claim = messageId
    ? { notification_id: verifiedNotification.id, message_id: messageId }
    : { notification_id: verifiedNotification.id };
  const { error: claimError } = await admin.from('notification_push_attempts').insert(claim);
  if (claimError?.code === '23505') return jsonResponse({ sent: false, duplicate: true });
  if (claimError) {
    console.error('Push delivery claim failed:', claimError);
    return jsonResponse({ error: 'Could not claim push delivery' }, 500);
  }

  const finishAttempt = async (status: 'sent' | 'failed', errorMessage: string | null = null) => {
    const { error } = await admin.from('notification_push_attempts')
      .update({ status, completed_at: new Date().toISOString(), error_message: errorMessage })
      .eq('notification_id', verifiedNotification.id);
    if (error) console.error('Could not update push attempt status:', error);
  };
  const data = verifiedNotification.type === 'message'
    ? { type: 'chat', senderId }
    : { type: 'booking_update', referenceId: verifiedNotification.reference_id };
  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient.expo_push_token,
        sound: 'default',
        title: pushTitle,
        body: pushBody,
        data,
      }),
    });
    if (!response.ok) {
      console.error('Expo push delivery returned status', response.status);
      await finishAttempt('failed', `Expo push returned HTTP ${response.status}`);
      return jsonResponse({ sent: false });
    }
    await finishAttempt('sent');
    return jsonResponse({ sent: true });
  } catch (error) {
    console.error('Expo push delivery failed:', error);
    await finishAttempt('failed', 'Expo push request failed');
    return jsonResponse({ sent: false });
  }
});
