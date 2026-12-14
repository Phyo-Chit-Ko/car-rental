import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

type AppNotification = {
  id: string;
  title: string;
  body: string;
  type: string;
  reference_id: string;
  sender_id: string | null;
  is_read: boolean;
  created_at: string;
};

export default function NotificationsScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error: result } = await supabase.from('notifications').select('*')
      .eq('receiver_id', userId).order('created_at', { ascending: false }).limit(100);
    setError(result?.message ?? '');
    setItems((data ?? []) as AppNotification[]);
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    if (!userId) return;
    const channel = supabase.channel(`notification-list-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `receiver_id=eq.${userId}` }, () => {
        void load();
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load, userId]);

  const markAllRead = async () => {
    if (!userId || !items.some((item) => !item.is_read)) return;
    const { error: updateError } = await supabase.from('notifications').update({ is_read: true })
      .eq('receiver_id', userId).eq('is_read', false);
    if (updateError) setError(updateError.message);
    else setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  };

  const open = async (item: AppNotification) => {
    if (!item.is_read) {
      await supabase.from('notifications').update({ is_read: true }).eq('id', item.id).eq('receiver_id', userId);
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, is_read: true } : row));
    }
    if (item.type === 'message' && item.sender_id) router.push(`/messages/${item.sender_id}`);
    else if (item.type === 'booking_update' && item.reference_id) router.push(`/(protected)/booking/${item.reference_id}`);
    else if (item.type === 'system') {
      if (item.reference_id) router.push(`/(protected)/booking/${item.reference_id}`);
      else router.push('/(protected)/(tabs)/bookings');
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-4 pt-5 pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
      <View className="mb-4 flex-row items-center justify-between">
        <View>
          <Text className="text-xs font-extrabold tracking-widest text-sky-600">UPDATES</Text>
          <Text className="mt-1 text-2xl font-extrabold text-slate-900">Notifications</Text>
        </View>
        <Pressable onPress={() => void markAllRead()} className="rounded-full bg-sky-50 px-3 py-2">
          <Text className="text-xs font-bold text-sky-700">Mark all read</Text>
        </Pressable>
      </View>
      {!!error && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      {loading ? <ActivityIndicator className="mt-12" color="#16a8e3" /> : items.length ? items.map((item) => (
        <Pressable key={item.id} onPress={() => void open(item)} className={`mb-3 rounded-2xl p-4 ${item.is_read ? 'bg-white' : 'border border-sky-100 bg-sky-50'}`}>
          <View className="flex-row items-start justify-between">
            <Text className="flex-1 text-sm font-bold text-slate-900">{item.title}</Text>
            {!item.is_read && <View className="ml-3 mt-1 h-2 w-2 rounded-full bg-sky-500" />}
          </View>
          <Text className="mt-2 text-sm leading-5 text-slate-600">{item.body}</Text>
          <Text className="mt-3 text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</Text>
        </Pressable>
      )) : (
        <View className="mt-3 rounded-2xl bg-white p-5">
          <Text className="text-base font-bold text-slate-900">You’re all caught up</Text>
          <Text className="mt-2 text-sm leading-5 text-slate-500">Booking updates and new messages will appear here.</Text>
        </View>
      )}
    </ScrollView>
  );
}
