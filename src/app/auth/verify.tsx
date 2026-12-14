import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

export default function VerifyScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const { setIsVerifying } = useAuthStore();
  const router = useRouter();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleVerify = async () => {
    if (!email || !/^\d{6}$/.test(token)) {
      Alert.alert('Enter verification code', 'Please enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    setIsVerifying(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) {
      setIsVerifying(false);
      setLoading(false);
      Alert.alert('Verification failed', error.message);
      return;
    }
    await supabase.auth.signOut();
    setIsVerifying(false);
    setLoading(false);
    Alert.alert('Email verified', 'Your account is ready. Sign in to continue.');
    router.replace('/auth/login');
  };

  const resend = async () => {
    if (!email || cooldown > 0) return;
    setLoading(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    setLoading(false);
    if (error) Alert.alert('Unable to resend code', error.message);
    else {
      setCooldown(60);
      Alert.alert('Code sent', 'A new verification code has been emailed to you.');
    }
  };

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">EMAIL VERIFICATION</Text>
      <Text className="mb-2 mt-2 text-3xl font-extrabold text-slate-900">Check your inbox</Text>
      <Text className="mb-6 text-sm leading-5 text-slate-500">Enter the 6-digit code sent to {email || 'your email address'}.</Text>
      <TextInput className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-center text-3xl font-bold tracking-[10px] text-slate-900"
        placeholder="000000" keyboardType="number-pad" maxLength={6} value={token}
        onChangeText={(value) => setToken(value.replace(/\D/g, '').slice(0, 6))} />
      <Pressable disabled={loading} onPress={() => void handleVerify()} className="mt-5 items-center rounded-xl bg-sky-500 py-4">
        <Text className="font-extrabold text-white">{loading ? 'Verifying…' : 'Verify email'}</Text>
      </Pressable>
      <Pressable disabled={loading || cooldown > 0} onPress={() => void resend()} className="mt-5 items-center p-2">
        <Text className={`text-sm font-bold ${cooldown ? 'text-slate-400' : 'text-sky-700'}`}>
          {cooldown ? `Resend code in ${cooldown}s` : 'Resend code'}
        </Text>
      </Pressable>
    </View>
  );
}
