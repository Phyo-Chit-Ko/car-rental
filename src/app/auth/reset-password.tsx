import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';

const fieldClass = 'mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900';

export default function ResetPasswordScreen() {
  const session = useAuthStore((state) => state.session);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const acceptLink = async (url: string) => {
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        const parameters = new URLSearchParams(parsed.hash.replace(/^#/, '') || parsed.search.replace(/^\?/, ''));
        const accessToken = parameters.get('access_token');
        const refreshToken = parameters.get('refresh_token');
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (sessionError) throw sessionError;
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'The recovery link is invalid or expired.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void Linking.getInitialURL().then((url) => {
      if (url) return acceptLink(url);
      if (active) setLoading(false);
      return undefined;
    });
    const subscription = Linking.addEventListener('url', ({ url }) => { void acceptLink(url); });
    return () => { active = false; subscription.remove(); };
  }, []);

  const save = async () => {
    if (password.length < 8 || password !== confirmation) {
      Alert.alert('Check password', 'Use at least 8 characters and make sure both entries match.');
      return;
    }
    setSaving(true);
    const { error: result } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (result) {
      Alert.alert('Unable to update password', result.message);
      return;
    }
    Alert.alert('Password updated', 'Your password has been changed.');
    router.replace('/(protected)/(tabs)');
  };

  if (loading) return <View className="flex-1 items-center justify-center bg-white"><ActivityIndicator color="#16a8e3" /></View>;
  return (
    <View className="flex-1 justify-center bg-white px-6">
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">ACCOUNT RECOVERY</Text>
      <Text className="mt-2 text-3xl font-extrabold text-slate-900">Set a new password</Text>
      <Text className="mt-2 text-sm leading-5 text-slate-500">Choose a new password with at least 8 characters.</Text>
      {!!error && <Text className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      {!session && <Text className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Open a valid password recovery link from your email to continue.</Text>}
      <TextInput className={fieldClass} placeholder="New password" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} />
      <TextInput className={fieldClass} placeholder="Confirm new password" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} />
      <Pressable disabled={!session || saving} onPress={() => void save()} className="mt-5 items-center rounded-xl bg-sky-500 py-4">
        <Text className="font-extrabold text-white">{saving ? 'Updating…' : 'Update password'}</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/auth/login')} className="mt-4 items-center py-3">
        <Text className="font-bold text-sky-700">Back to sign in</Text>
      </Pressable>
    </View>
  );
}
