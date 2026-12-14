import { useAuthStore } from '@/store/useAuthStore';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function ProtectedLayout() {
  const { session, isLoading, profile, getIsProfileIncomplete } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || (session && profile === null)) return;

    if (!session) {
      router.replace('/auth/login');
    } else if (getIsProfileIncomplete()) {
      router.replace('/auth/complete-profile');
    }
  }, [session, isLoading, profile]);

  if (isLoading || (session && profile === null)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#16a8e3" />
      </View>
    );
  }

  if (!session || getIsProfileIncomplete()) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(home)" />
      <Stack.Screen
        name="booking/[id]"
        options={{ headerShown: true, title: 'Booking Details', headerTintColor: '#16a8e3' }}
      />
      <Stack.Screen
        name="car/[id]"
        options={{ headerShown: false }}
      />
    </Stack>
  );
}
