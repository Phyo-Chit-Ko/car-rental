import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatStore } from '@/store/useChatStore';
import { useHeaderHeight } from '@react-navigation/elements';
import { Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { Send } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View,
} from 'react-native';

export default function ChatScreen() {
  const { id: partnerId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuthStore();
  const { messages, fetchMessages, sendMessage, markAsRead, setActivePartnerId, isLoadingMessages, messageError } = useChatStore();
  const navigation = useNavigation();
  const [text, setText] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const headerHeight = useHeaderHeight();

  useEffect(() => {
    if (!partnerId) return;
    const fetchPartnerName = async () => {
      const { data } = await supabase.from('public_profiles').select('full_name').eq('id', partnerId).maybeSingle();
      if (data?.full_name) navigation.setOptions({ title: data.full_name });
    };
    void fetchPartnerName();
  }, [navigation, partnerId]);

  useEffect(() => {
    if (!user?.id || !partnerId) return;
    setActivePartnerId(partnerId);
    void fetchMessages(user.id, partnerId);
    void markAsRead(user.id, partnerId);
    return () => setActivePartnerId(null);
  }, [user?.id, partnerId, fetchMessages, markAsRead, setActivePartnerId]);

  useEffect(() => {
    if (messages.length) setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  }, [messages.length]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });
    return () => show.remove();
  }, []);

  const send = async () => {
    const content = text.trim();
    if (!content || !user?.id || !partnerId) return;
    if (await sendMessage(user.id, partnerId, content)) setText('');
  };

  const renderMessage = ({ item }: { item: (typeof messages)[number] }) => {
    const mine = item.sender_id === user?.id;
    return (
      <View className={`mx-3 my-1 max-w-[78%] ${mine ? 'self-end' : 'self-start'}`}>
        <View className={`rounded-2xl px-3 py-2 ${mine ? 'rounded-br-sm bg-sky-500' : 'rounded-bl-sm bg-slate-200'}`}>
          <Text className={mine ? 'text-white' : 'text-slate-900'}>{item.content}</Text>
        </View>
        <Text className={`mt-1 text-[10px] text-slate-400 ${mine ? 'text-right' : 'text-left'}`}>
          {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-white" behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={headerHeight}>
      <Stack.Screen options={{ headerShown: true, title: 'Conversation', headerTintColor: '#16a8e3' }} />
      {isLoadingMessages && !messages.length ? <View className="flex-1 items-center justify-center"><ActivityIndicator color="#16a8e3" /></View> : (
        <FlatList
          ref={flatListRef}
          className="flex-1"
          contentContainerClassName="py-2"
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          ListEmptyComponent={<View className="flex-1 items-center justify-center px-6 py-20"><Text className="text-sm text-slate-500">Say hello to start the conversation.</Text></View>}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
        />
      )}
      {!!messageError && <Text className="bg-red-50 px-3 py-2 text-xs text-red-700">{messageError}</Text>}
      <View className="flex-row items-center border-t border-slate-200 bg-white px-3 py-2 pb-4">
        <TextInput className="mr-2 max-h-28 flex-1 rounded-full bg-slate-100 px-4 py-2 text-base text-slate-900"
          placeholder="Type a message..." value={text} onChangeText={setText} multiline maxLength={1000} />
        <Pressable onPress={() => void send()} disabled={!text.trim()} className={`h-10 w-10 items-center justify-center rounded-full ${text.trim() ? 'bg-sky-500' : 'bg-sky-200'}`}>
          <Send size={18} color="white" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
