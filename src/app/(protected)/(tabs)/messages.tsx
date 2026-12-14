import { Avatar, AvatarFallbackText, AvatarImage } from '@/components/ui/avatar';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { Center } from '@/components/ui/center';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { ScrollView } from '@/components/ui/scroll-view';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { useAuthStore } from '@/store/useAuthStore';
import { useChatStore } from '@/store/useChatStore';
import { useRouter } from 'expo-router';
import { MessageSquareOff } from 'lucide-react-native';
import React, { useCallback, useEffect } from 'react';
import { Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function MessagesScreen() {
  const router = useRouter();
  const { session } = useAuthStore();
  const { conversations, isLoadingConversations, conversationError, fetchConversations } = useChatStore();
  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    void fetchConversations(userId);
  }, [userId, fetchConversations]);

  const onRefresh = useCallback(() => {
    if (userId) void fetchConversations(userId);
  }, [userId, fetchConversations]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <Box className="flex-1">
        <VStack space="md" className="flex-1 p-4">
          <Heading size="xl">Messages</Heading>
          {!!conversationError && <Text className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{conversationError}</Text>}
          {isLoadingConversations && conversations.length === 0 ? (
            <Center className="flex-1"><Spinner size="large" /></Center>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              refreshControl={<RefreshControl refreshing={isLoadingConversations} onRefresh={onRefresh} />}
            >
              <VStack space="md">
                {conversations.map((chat) => (
                  <Pressable key={chat.partner_id} onPress={() => router.push(`/messages/${chat.partner_id}`)}>
                    <Card className="bg-white p-4 shadow-soft-1 dark:bg-background-900" variant="elevated">
                      <HStack space="md" className="items-center">
                        <Avatar size="md">
                          <AvatarFallbackText>{chat.partner_name}</AvatarFallbackText>
                          {chat.partner_avatar && <AvatarImage source={{ uri: chat.partner_avatar }} />}
                        </Avatar>
                        <VStack className="flex-1">
                          <HStack className="justify-between">
                            <Heading size="sm">{chat.partner_name}</Heading>
                            <Text size="xs" className="text-typography-500">{formatTime(chat.last_message_at)}</Text>
                          </HStack>
                          <HStack className="items-center justify-between">
                            <Text
                              size="xs"
                              className={`${chat.unread_count > 0 ? 'font-bold text-typography-900' : 'text-typography-500'} flex-1`}
                              numberOfLines={1}
                            >
                              {chat.last_message}
                            </Text>
                            {chat.unread_count > 0 && (
                              <Box className="ml-2 rounded-full bg-primary-600 px-2 py-0.5">
                                <Text size="xs" className="font-bold text-white">{chat.unread_count}</Text>
                              </Box>
                            )}
                          </HStack>
                        </VStack>
                      </HStack>
                    </Card>
                  </Pressable>
                ))}
                {conversations.length === 0 && !conversationError && (
                  <Center className="mt-20">
                    <MessageSquareOff size={48} color="#d1d5db" />
                    <Text className="mt-4 text-typography-500">No messages yet</Text>
                  </Center>
                )}
              </VStack>
            </ScrollView>
          )}
        </VStack>
      </Box>
    </SafeAreaView>
  );
}
