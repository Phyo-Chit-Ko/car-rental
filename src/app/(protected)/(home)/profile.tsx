import { supabase } from '@/lib/supabase';
import { imageExtension, uploadPickedImage } from '@/lib/storage';
import { useAuthStore } from '@/store/useAuthStore';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

type ProfileForm = {
  full_name: string;
  phone: string;
  nrc: string;
  gender: string;
  postal_code: string;
  location: string;
  avatar_url: string;
};

const fieldClass = 'mb-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900';

export default function ProfileScreen() {
  const { profile, user, initialize, signOut } = useAuthStore();
  const [form, setForm] = useState<ProfileForm>({
    full_name: '', phone: '', nrc: '', gender: '', postal_code: '', location: '', avatar_url: '',
  });
  const [saving, setSaving] = useState(false);
  const [loadingLicense, setLoadingLicense] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm({
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      nrc: profile?.nrc ?? '',
      gender: profile?.gender ?? '',
      postal_code: profile?.postal_code ?? '',
      location: profile?.location ?? '',
      avatar_url: profile?.avatar_url ?? '',
    });
  }, [profile]);

  const save = async () => {
    if (!user?.id || !form.full_name.trim() || !form.nrc.trim() || !form.gender.trim() || !form.postal_code.trim()) {
      Alert.alert('Required details', 'Name, NRC, gender and postal code are required.');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('profiles').update({
      full_name: form.full_name.trim(),
      phone: form.phone.trim() || null,
      nrc: form.nrc.trim(),
      gender: form.gender.trim() || null,
      postal_code: form.postal_code.trim(),
      location: form.location.trim() || null,
      avatar_url: form.avatar_url.trim() || null,
    }).eq('id', user.id);
    setSaving(false);
    if (error) Alert.alert('Could not save profile', error.message);
    else {
      await initialize();
      Alert.alert('Profile updated', 'Your changes have been saved.');
    }
  };

  const openLicense = async () => {
    const value = profile?.license_url;
    if (!value) {
      Alert.alert('No license uploaded', 'A driver license has not been added to this profile.');
      return;
    }
    setLoadingLicense(true);
    let path = value;
    const marker = '/licenses/';
    if (value.includes(marker)) path = decodeURIComponent(value.split(marker).pop()?.split('?')[0] ?? value);
    const { data, error } = await supabase.storage.from('licenses').createSignedUrl(path, 60);
    setLoadingLicense(false);
    if (error || !data?.signedUrl) {
      Alert.alert('Unable to open license', error?.message ?? 'No secure link was returned.');
      return;
    }
    await Linking.openURL(data.signedUrl);
  };

  const chooseAvatar = async () => {
    if (!user?.id) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    const image = result.canceled ? null : result.assets[0];
    if (!image) return;
    setUploadingAvatar(true);
    try {
      const path = await uploadPickedImage('profiles', `${user.id}/${Date.now()}.${imageExtension(image)}`, image);
      const { data } = supabase.storage.from('profiles').getPublicUrl(path);
      const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id);
      if (error) throw error;
      setForm((current) => ({ ...current, avatar_url: data.publicUrl }));
      await initialize();
    } catch (error) {
      Alert.alert('Unable to upload photo', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const uploadLicense = async () => {
    if (!user?.id) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    const image = result.canceled ? null : result.assets[0];
    if (!image) return;
    setLoadingLicense(true);
    try {
      const path = await uploadPickedImage('licenses', `${user.id}/${Date.now()}.${imageExtension(image)}`, image);
      const { error } = await supabase.from('profiles').update({ license_url: path }).eq('id', user.id);
      if (error) throw error;
      await initialize();
      Alert.alert('License uploaded', 'Your document is stored privately and can be accessed with a temporary secure link.');
    } catch (error) {
      Alert.alert('Unable to upload license', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setLoadingLicense(false);
    }
  };

  const update = (key: keyof ProfileForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-5 pt-6 pb-12">
      <View className="items-center">
        {form.avatar_url ? (
          <Image source={{ uri: form.avatar_url }} className="h-24 w-24 rounded-full bg-slate-200" />
        ) : (
          <View className="h-24 w-24 items-center justify-center rounded-full bg-sky-100">
            <Text className="text-3xl font-extrabold text-sky-700">{form.full_name.slice(0, 1).toUpperCase() || 'U'}</Text>
          </View>
        )}
        <Pressable onPress={() => void chooseAvatar()} disabled={uploadingAvatar} className="mt-3 rounded-full bg-sky-50 px-4 py-2">
          <Text className="text-xs font-bold text-sky-700">{uploadingAvatar ? 'Uploading…' : 'Change profile photo'}</Text>
        </Pressable>
        <Text className="mt-4 text-2xl font-extrabold text-slate-900">{form.full_name || 'Your profile'}</Text>
        <Text className="mt-1 text-sm text-slate-500">{user?.email}</Text>
        <Text className="mt-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold capitalize text-sky-700">
          {profile?.role === 'car_owner' ? 'Car owner' : 'Renter'}
        </Text>
      </View>
      <View className="mt-7 rounded-2xl bg-white p-4">
        <Text className="mb-4 text-lg font-extrabold text-slate-900">Personal details</Text>
        <TextInput className={fieldClass} placeholder="Full name" value={form.full_name} onChangeText={(value) => update('full_name', value)} />
        <TextInput className={fieldClass} placeholder="Phone number" keyboardType="phone-pad" value={form.phone} onChangeText={(value) => update('phone', value)} />
        <TextInput className={fieldClass} placeholder="NRC number" value={form.nrc} onChangeText={(value) => update('nrc', value)} />
        <TextInput className={fieldClass} placeholder="Gender" value={form.gender} onChangeText={(value) => update('gender', value)} />
        <TextInput className={fieldClass} placeholder="Postal code" value={form.postal_code} onChangeText={(value) => update('postal_code', value)} />
        <TextInput className={fieldClass} placeholder="Location" value={form.location} onChangeText={(value) => update('location', value)} />
        <TextInput className={fieldClass} placeholder="Avatar image URL" autoCapitalize="none" value={form.avatar_url} onChangeText={(value) => update('avatar_url', value)} />
        <Pressable disabled={saving} onPress={() => void save()} className="items-center rounded-xl bg-sky-500 py-3">
          <Text className="font-bold text-white">{saving ? 'Saving…' : 'Save changes'}</Text>
        </Pressable>
      </View>
      <View className="mt-4 flex-row items-center justify-between rounded-2xl bg-white p-4">
        <View>
          <Text className="font-bold text-slate-900">Driver license</Text>
          <Text className="mt-1 text-xs text-slate-500">{profile?.license_url ? 'Open secure document link' : 'No document uploaded'}</Text>
        </View>
        <View className="flex-row gap-3">
          <Pressable onPress={() => void openLicense()} disabled={loadingLicense}><Text className="font-bold text-sky-600">View</Text></Pressable>
          <Pressable onPress={() => void uploadLicense()} disabled={loadingLicense}><Text className="font-bold text-sky-600">{loadingLicense ? '…' : 'Upload'}</Text></Pressable>
        </View>
      </View>
      <Pressable onPress={() => router.push('/(protected)/(home)/search')} className="mt-4 rounded-2xl bg-white p-4">
        <Text className="font-bold text-slate-800">Explore cars</Text>
      </Pressable>
      <Pressable onPress={() => Alert.alert('Sign out?', 'You will need to sign in again to continue.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(); router.replace('/auth/login'); } },
      ])} className="mt-4 items-center rounded-xl border border-red-100 bg-white py-3">
        <Text className="font-bold text-red-600">Log out</Text>
      </Pressable>
    </ScrollView>
  );
}
