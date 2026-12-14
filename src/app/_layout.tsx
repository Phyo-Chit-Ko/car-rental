import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatStore } from '@/store/useChatStore';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import 'react-native-reanimated';
import '../global.css';

const queryClient = new QueryClient();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  const { initialize, isLoading, session } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const { registerForPushNotificationsAsync } = usePushNotifications();

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (session?.user) {
      registerForPushNotificationsAsync();
    }
  }, [registerForPushNotificationsAsync, session?.user]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.type === 'chat' && typeof data.senderId === 'string') {
        router.push(`/messages/${data.senderId}`);
      } else if (typeof data?.referenceId === 'string' && data.type === 'booking_update') {
        router.push(`/(protected)/booking/${data.referenceId}`);
      } else if (data?.type === 'message') {
        router.push('/(protected)/(home)/notifications');
      }
    });
    return () => subscription.remove();
  }, [router]);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const segmentNames = segments as readonly string[];
        const isMessagesFeature = segmentNames.includes('messages');
        const activeChatId = useChatStore.getState().activePartnerId;
        const senderId = notification.request.content.data?.senderId;
        const isChattingWithSender = isMessagesFeature && activeChatId === senderId;

        return {
          shouldShowAlert: !isChattingWithSender,
          shouldShowBanner: !isChattingWithSender,
          shouldShowList: !isChattingWithSender,
          shouldPlaySound: !isChattingWithSender,
          shouldSetBadge: true,
        };
      },
    });
  }, [segments]);

  useEffect(() => {
    if (isLoading || !rootNavigationState?.key) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!session && !inAuthGroup) {
      router.replace('/auth/login');
    } else if (session) {
      const inCompleteProfile = segments.join('/') === 'auth/complete-profile';
      const inPasswordRecovery = segments.join('/') === 'auth/reset-password';

      if (!inCompleteProfile && !inPasswordRecovery && (inAuthGroup || segments[0] === undefined)) {
        router.replace('/(protected)/(tabs)');
      }
    }
  }, [session, isLoading, segments, rootNavigationState?.key, router]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <GluestackUIProvider mode="light">
        <ThemeProvider value={DefaultTheme}>
          <Stack>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(protected)" options={{ headerShown: false }} />
            <Stack.Screen name="auth" options={{ headerShown: false }} />
          </Stack>
          <StatusBar style="dark" />
        </ThemeProvider>
      </GluestackUIProvider>
    </QueryClientProvider>
  );
}
