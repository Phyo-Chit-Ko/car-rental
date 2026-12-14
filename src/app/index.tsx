import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';

export default function Index() {
  const { isLoading, session } = useAuthStore();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#16a8e3" />
      </View>
    );
  }

  return <Redirect href={session ? '/(protected)/(tabs)' : '/auth/login'} />;
}
