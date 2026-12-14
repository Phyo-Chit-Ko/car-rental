import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

type Role = 'user' | 'car_owner';
const inputClass = 'mb-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900';

export default function SignupScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nrc, setNrc] = useState('');
  const [gender, setGender] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [role, setRole] = useState<Role>('user');

  const handleSignup = async () => {
    if (!fullName.trim() || !email.trim() || password.length < 8 || !nrc.trim() || !gender.trim() || !postalCode.trim()) {
      Alert.alert('Check your details', 'Complete all fields. Passwords must be at least 8 characters.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: {
        full_name: fullName.trim(), nrc: nrc.trim(), gender: gender.trim(),
        postal_code: postalCode.trim(), role,
      } },
    });
    setLoading(false);
    if (error) {
      Alert.alert('Signup failed', error.message);
      return;
    }
    router.push({ pathname: '/auth/verify', params: { email: email.trim().toLowerCase() } });
  };

  return (
    <ScrollView className="flex-1 bg-white" contentContainerClassName="justify-center px-6 py-10" keyboardShouldPersistTaps="handled">
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">CAR RENTAL</Text>
      <Text className="mb-2 mt-2 text-3xl font-extrabold text-slate-900">Create account</Text>
      <Text className="mb-6 text-sm text-slate-500">A few details help us keep rentals safe.</Text>
      <Text className="mb-2 text-sm font-bold text-slate-700">I want to</Text>
      <View className="mb-4 flex-row gap-3">
        {([{ value: 'user', label: 'Rent a car' }, { value: 'car_owner', label: 'List my cars' }] as const).map((option) => (
          <Pressable key={option.value} onPress={() => setRole(option.value)} className={`flex-1 items-center rounded-xl border px-3 py-3 ${role === option.value ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'}`}>
            <Text className={`text-sm font-bold ${role === option.value ? 'text-sky-700' : 'text-slate-600'}`}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput className={inputClass} placeholder="Full name" autoComplete="name" value={fullName} onChangeText={setFullName} />
      <TextInput className={inputClass} placeholder="Email address" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
      <TextInput className={inputClass} placeholder="Password (8+ characters)" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} />
      <TextInput className={inputClass} placeholder="NRC number" value={nrc} onChangeText={setNrc} />
      <TextInput className={inputClass} placeholder="Gender" value={gender} onChangeText={setGender} />
      <TextInput className={inputClass} placeholder="Postal code" keyboardType="number-pad" value={postalCode} onChangeText={setPostalCode} />
      <Pressable disabled={loading} onPress={() => void handleSignup()} className="mt-2 items-center rounded-xl bg-sky-500 py-4">
        <Text className="font-extrabold text-white">{loading ? 'Sending code…' : 'Continue with email verification'}</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/auth/login')} className="mt-5 items-center">
        <Text className="text-sm text-slate-600">Already have an account? <Text className="font-bold text-sky-700">Sign in</Text></Text>
      </Pressable>
    </ScrollView>
  );
}
