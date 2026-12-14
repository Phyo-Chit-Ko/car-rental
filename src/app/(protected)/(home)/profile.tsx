import { useAuthStore } from '@/store/useAuthStore';
import { Button, Text, View } from 'react-native';

export default function ProfileScreen() {
  const { signOut } = useAuthStore();

  return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 20 }}>Profile Screen</Text>
      <Button title="Log Out" onPress={signOut} color="#EF4444" />
    </View>
  );
}
