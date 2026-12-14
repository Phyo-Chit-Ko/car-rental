import { supabase } from '@/lib/supabase';
import { create } from 'zustand';

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

interface Conversation {
  partner_id: string;
  partner_name: string;
  partner_avatar: string | null;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

interface ChatState {
  conversations: Conversation[];
  messages: Message[];
  activePartnerId: string | null;
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  conversationError: string | null;
  messageError: string | null;
  fetchConversations: (userId: string) => Promise<void>;
  fetchMessages: (userId: string, partnerId: string) => Promise<void>;
  sendMessage: (senderId: string, receiverId: string, content: string) => Promise<boolean>;
  markAsRead: (userId: string, partnerId: string) => Promise<void>;
  subscribeToMessages: (userId: string) => () => void;
  addIncomingMessage: (message: Message) => void;
  setActivePartnerId: (partnerId: string | null) => void;
}

let nextMessagesChannelId = 0;

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  messages: [],
  activePartnerId: null,
  isLoadingConversations: false,
  isLoadingMessages: false,
  conversationError: null,
  messageError: null,

  fetchConversations: async (userId: string) => {
    set({ isLoadingConversations: true, conversationError: null });
    const { data: allMessages, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false });

    if (error || !allMessages) {
      set({ isLoadingConversations: false, conversationError: error?.message ?? 'Could not load messages.' });
      return;
    }

    const conversationMap = new Map<string, { lastMsg: Message; unreadCount: number }>();
    for (const msg of allMessages) {
      const partnerId = msg.sender_id === userId ? msg.receiver_id : msg.sender_id;
      if (!conversationMap.has(partnerId)) {
        conversationMap.set(partnerId, { lastMsg: msg, unreadCount: 0 });
      }
      if (msg.sender_id === partnerId && !msg.is_read) {
        conversationMap.get(partnerId)!.unreadCount++;
      }
    }

    const partnerIds = Array.from(conversationMap.keys());
    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('id, full_name, avatar_url')
      .in('id', partnerIds);

    const profileMap = new Map((profiles || []).map(p => [p.id, p]));
    const conversations: Conversation[] = partnerIds.map(partnerId => {
      const entry = conversationMap.get(partnerId)!;
      const profile = profileMap.get(partnerId);
      return {
        partner_id: partnerId,
        partner_name: profile?.full_name || 'Unknown User',
        partner_avatar: profile?.avatar_url || null,
        last_message: entry.lastMsg.content,
        last_message_at: entry.lastMsg.created_at,
        unread_count: entry.unreadCount,
      };
    });

    set({ conversations, isLoadingConversations: false });
  },

  fetchMessages: async (userId: string, partnerId: string) => {
    set({ isLoadingMessages: true, messageError: null, messages: [] });
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`and(sender_id.eq.${userId},receiver_id.eq.${partnerId}),and(sender_id.eq.${partnerId},receiver_id.eq.${userId})`)
      .order('created_at', { ascending: true });
    set({ messages: data || [], isLoadingMessages: false, messageError: error?.message ?? null });
  },

  sendMessage: async (senderId: string, receiverId: string, content: string) => {
    const { data, error } = await supabase
      .from('messages')
      .insert({ sender_id: senderId, receiver_id: receiverId, content })
      .select()
      .single();

    if (error) {
      set({ messageError: error.message });
      return false;
    }

    if (data) {
      set(state => ({ messages: [...state.messages, data] }));
      set({ messageError: null });
    }

    const { data: senderProfile } = await supabase.from('public_profiles').select('full_name').eq('id', senderId).single();
    const senderName = senderProfile?.full_name || 'Someone';

    if (data) {
      const { error: notificationError } = await supabase.from('notifications').insert({
        receiver_id: receiverId,
        sender_id: senderId,
        reference_id: data.id,
        title: `New message from ${senderName}`,
        body: content,
        type: 'message',
      });
      if (!notificationError) {
        await supabase.functions.invoke('send-user-notification', {
          body: { kind: 'message', referenceId: data.id },
        });
      }
    }
    return true;
  },

  markAsRead: async (userId: string, partnerId: string) => {
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('sender_id', partnerId)
      .eq('receiver_id', userId)
      .eq('is_read', false);
    set(state => ({
      messages: state.messages.map(message =>
        message.sender_id === partnerId && message.receiver_id === userId
          ? { ...message, is_read: true }
          : message
      ),
      conversations: state.conversations.map(conversation =>
        conversation.partner_id === partnerId ? { ...conversation, unread_count: 0 } : conversation
      ),
    }));
  },

  subscribeToMessages: (userId: string) => {
    let isActive = true;
    const channel = supabase
      .channel(`messages-realtime-${userId}-${++nextMessagesChannelId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` },
        (payload) => {
          if (!isActive) return;
          const message = payload.new as Message;
          get().addIncomingMessage(message);
          if (get().activePartnerId === message.sender_id) void get().markAsRead(userId, message.sender_id);
          void get().fetchConversations(userId);
        }
      )
      .subscribe();
    return () => {
      isActive = false;
      void supabase.removeChannel(channel);
    };
  },

  addIncomingMessage: (message: Message) => {
    set(state => {
      const cur = state.messages;
      const inCurrent =
        state.activePartnerId === message.sender_id ||
        (cur.length > 0 && (cur[0].sender_id === message.sender_id || cur[0].receiver_id === message.sender_id));
      return { messages: inCurrent ? [...cur, message] : cur };
    });
  },

  setActivePartnerId: (partnerId: string | null) => set({ activePartnerId: partnerId }),
}));
