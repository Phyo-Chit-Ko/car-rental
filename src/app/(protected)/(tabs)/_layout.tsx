import { Tabs, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View, Pressable, Image, Text } from 'react-native';
import { 
  Home, 
  LayoutDashboard,
  Heart,
  Calendar, 
  MessageSquare, 
  Car, 
  Users, 
  Search, 
  Bell 
} from 'lucide-react-native';
import { useAuthStore } from '@/store/useAuthStore';
import { supabase } from '@/lib/supabase';

export default function TabLayout() {
  const { profile, role, user } = useAuthStore();
  const [unread, setUnread] = useState(0);
  const isOwner = role === 'car_owner' || profile?.role === 'car_owner';

  useEffect(() => {
    if (!user?.id) return;
    const fetchUnread = async () => {
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true })
        .eq('receiver_id', user.id).eq('is_read', false);
      setUnread(count ?? 0);
    };
    void fetchUnread();
    const channel = supabase.channel(`unread-notifications-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `receiver_id=eq.${user.id}` }, () => {
        void fetchUnread();
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id]);

  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: '#16a8e3',
      headerTitle: '',
      headerLeft: () => (
        <Pressable className="ml-4" onPress={() => router.push('/(protected)/(home)/profile')}>
          {profile?.avatar_url
            ? <Image source={{ uri: profile.avatar_url }} className="h-8 w-8 rounded-full bg-slate-200" />
            : <View className="h-8 w-8 items-center justify-center rounded-full bg-sky-100">
                <Text className="font-bold text-sky-700">{profile?.full_name?.slice(0, 1).toUpperCase() || 'U'}</Text>
              </View>}
        </Pressable>
      ),
      headerRight: () => (
        <View className="flex-row mr-4 gap-4">
          <Pressable onPress={() => router.push('/(protected)/(home)/search')}>
            <Search size={22} color="#16a8e3" />
          </Pressable>
          <Pressable onPress={() => router.push('/(protected)/(home)/notifications')}>
            <Bell size={22} color="#16a8e3" />
            {unread > 0 && <View className="absolute -right-2 -top-2 min-w-4 items-center rounded-full bg-red-500 px-1">
              <Text className="text-[9px] font-bold text-white">{unread > 9 ? '9+' : unread}</Text>
            </View>}
          </Pressable>
        </View>
      ),
    }}>
      <Tabs.Screen 
        name="index" 
        options={{ 
          title: 'Dashboard',
          tabBarIcon: ({ color }) => isOwner 
            ? <LayoutDashboard color={color} size={24} /> 
            : <Home color={color} size={24} /> 
        }} 
      />
      <Tabs.Screen 
        name="bookings" 
        options={{ title: 'Bookings', tabBarIcon: ({ color }) => <Calendar color={color} size={24} /> }} 
      />
      <Tabs.Screen 
        name="wishlist" 
        options={{ 
          title: 'Wishlist', 
          href: isOwner ? null : '/wishlist',
          tabBarIcon: ({ color }) => <Heart color={color} size={24} /> 
        }} 
      />
      <Tabs.Screen 
        name="messages" 
        options={{ title: 'Chats', tabBarIcon: ({ color }) => <MessageSquare color={color} size={24} /> }}
      />
      <Tabs.Screen 
        name="owner_cars" 
        options={{ 
          title: 'My Cars', 
          href: isOwner ? '/owner_cars' : null,
          tabBarIcon: ({ color }) => <Car color={color} size={24} /> 
        }} 
      />
      <Tabs.Screen 
        name="drivers" 
        options={{ 
          title: 'Drivers', 
          href: isOwner ? '/drivers' : null,
          tabBarIcon: ({ color }) => <Users color={color} size={24} /> 
        }} 
      />
    </Tabs>
  );
}
