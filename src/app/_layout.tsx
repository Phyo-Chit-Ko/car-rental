import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useAuthStore } from '@/store/useAuthStore';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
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
  const colorScheme = useColorScheme();
  const { initialize, isLoading, session } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const { registerForPushNotificationsAsync } = usePushNotifications();

  useEffect(() => {
    initialize();
  }, []);

  useEffect(() => {
    if (session?.user) {
      registerForPushNotificationsAsync();
    }
  }, [session?.user]);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const segmentNames = segments as readonly string[];
        const isMessagesFeature = segmentNames.includes('messages');
        const activeChatId = segments.length > 1 ? segments[segments.length - 1] : null;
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

      if (!inCompleteProfile && (inAuthGroup || segments[0] === undefined)) {
        router.replace('/(protected)/(tabs)');
      }
    }
  }, [session, isLoading, segments, rootNavigationState?.key]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <GluestackUIProvider mode="light">
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(protected)" options={{ headerShown: false }} />
            <Stack.Screen name="auth" options={{ headerShown: false }} />
          </Stack>
          <StatusBar style="auto" />
        </ThemeProvider>
      </GluestackUIProvider>
    </QueryClientProvider>
  );
}
