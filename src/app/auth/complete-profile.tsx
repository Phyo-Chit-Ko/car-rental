import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput } from 'react-native';

const fieldClass = 'mb-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const { user, profile, initialize } = useAuthStore();
  const [nrc, setNrc] = useState(profile?.nrc ?? '');
  const [gender, setGender] = useState(profile?.gender ?? '');
  const [postalCode, setPostalCode] = useState(profile?.postal_code ?? '');
  const [loading, setLoading] = useState(false);

  const handleUpdateProfile = async () => {
    if (!user?.id || !nrc.trim() || !gender.trim() || !postalCode.trim()) {
      Alert.alert('Required information', 'Please fill in your NRC, gender and postal code.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.from('profiles')
      .update({ nrc: nrc.trim(), gender: gender.trim(), postal_code: postalCode.trim() }).eq('id', user.id);
    if (error) {
      Alert.alert('Could not update profile', error.message);
      setLoading(false);
      return;
    }
    await initialize();
    router.replace('/(protected)/(tabs)');
    setLoading(false);
  };

  return (
    <ScrollView className="flex-1 bg-white" contentContainerClassName="justify-center px-6 py-12" keyboardShouldPersistTaps="handled">
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">ONE LAST STEP</Text>
      <Text className="mb-2 mt-2 text-3xl font-extrabold text-slate-900">Complete your profile</Text>
      <Text className="mb-6 text-sm leading-5 text-slate-500">These details are used to verify rental eligibility.</Text>
      <TextInput className={fieldClass} placeholder="NRC number" value={nrc} onChangeText={setNrc} />
      <TextInput className={fieldClass} placeholder="Gender" value={gender} onChangeText={setGender} />
      <TextInput className={fieldClass} placeholder="Postal code" keyboardType="number-pad" value={postalCode} onChangeText={setPostalCode} />
      <Pressable onPress={() => void handleUpdateProfile()} disabled={loading} className="mt-2 items-center rounded-xl bg-sky-500 py-4">
        <Text className="font-extrabold text-white">{loading ? 'Saving…' : 'Save and continue'}</Text>
      </Pressable>
    </ScrollView>
  );
}
