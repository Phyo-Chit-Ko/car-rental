import { Tabs, router } from 'expo-router';
import React from 'react';
import { View, Pressable, Image } from 'react-native';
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

export default function TabLayout() {
  const { profile, role } = useAuthStore();
  const isOwner = role === 'car_owner' || profile?.role === 'car_owner';

  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: '#16a8e3',
      headerTitle: '',
      headerLeft: () => (
        <Pressable className="ml-4" onPress={() => router.push('/(protected)/(home)/profile')}>
          <Image 
            source={{ uri: profile?.avatar_url || 'https://via.placeholder.com/32' }} 
            className="w-8 h-8 rounded-full bg-gray-200" 
          />
        </Pressable>
      ),
      headerRight: () => (
        <View className="flex-row mr-4 gap-4">
          <Pressable onPress={() => router.push('/(protected)/(home)/search')}>
            <Search size={22} color="#16a8e3" />
          </Pressable>
          <Pressable onPress={() => router.push('/(protected)/(home)/notifications')}>
            <Bell size={22} color="#16a8e3" />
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
        options={{ title: 'Chat history', tabBarIcon: ({ color }) => <MessageSquare color={color} size={24} /> }} 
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
