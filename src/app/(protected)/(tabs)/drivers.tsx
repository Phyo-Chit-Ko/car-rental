import { imageExtension, uploadPickedImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View,
} from 'react-native';

type Driver = { id: string; name: string; phone: string; gender: string; status: 'available' | 'busy'; photo_url: string | null; license_img_url: string | null };
type Form = { name: string; phone: string; gender: string };
const EMPTY: Form = { name: '', phone: '', gender: '' };
const input = 'mb-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900';

export default function DriversScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [license, setLicense] = useState<ImagePicker.ImagePickerAsset | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data, error: result } = await supabase.from('drivers')
      .select('id, name, phone, gender, status, photo_url, license_img_url')
      .eq('owner_id', userId).order('updated_at', { ascending: false });
    setError(result?.message ?? '');
    setDrivers((data ?? []) as Driver[]);
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const openNew = () => { setEditing(null); setForm(EMPTY); setPhoto(null); setLicense(null); setVisible(true); };
  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setForm({ name: driver.name, phone: driver.phone, gender: driver.gender });
    setPhoto(null);
    setLicense(null);
    setVisible(true);
  };
  const set = (key: keyof Form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (!userId || !form.name.trim() || !form.phone.trim() || !form.gender.trim()) {
      Alert.alert('Driver details required', 'Enter the driver’s name, phone number, and gender.');
      return;
    }
    setSaving(true);
    const values = { name: form.name.trim(), phone: form.phone.trim(), gender: form.gender.trim() };
    const result = editing
      ? await supabase.from('drivers').update(values).eq('id', editing.id).eq('owner_id', userId).select('id').single()
      : await supabase.from('drivers').insert({ ...values, owner_id: userId, status: 'available' }).select('id').single();
    if (result.error) {
      setSaving(false);
      Alert.alert('Unable to save driver', result.error.message);
      return;
    }
    try {
      const updates: { photo_url?: string; license_img_url?: string } = {};
      if (photo) {
        const path = await uploadPickedImage('profiles', `${userId}/drivers/${result.data.id}_${Date.now()}.${imageExtension(photo)}`, photo);
        updates.photo_url = supabase.storage.from('profiles').getPublicUrl(path).data.publicUrl;
      }
      if (license) {
        updates.license_img_url = await uploadPickedImage('licenses', `${userId}/${result.data.id}/${Date.now()}.${imageExtension(license)}`, license);
      }
      if (Object.keys(updates).length) {
        const { error: imageError } = await supabase.from('drivers').update(updates).eq('id', result.data.id).eq('owner_id', userId);
        if (imageError) throw imageError;
      }
    } catch (uploadError) {
      Alert.alert('Driver saved; image upload failed', uploadError instanceof Error ? uploadError.message : 'Please try again.');
    }
    setSaving(false);
    setVisible(false);
    await load();
  };

  const pick = async (target: 'photo' | 'license') => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: target === 'photo', quality: 0.8 });
    if (!result.canceled) {
      if (target === 'photo') setPhoto(result.assets[0]);
      else setLicense(result.assets[0]);
    }
  };

  const toggle = async (driver: Driver) => {
    if (!userId) return;
    const { error: result } = await supabase.from('drivers')
      .update({ status: driver.status === 'available' ? 'busy' : 'available' })
      .eq('id', driver.id).eq('owner_id', userId);
    if (result) Alert.alert('Unable to update driver', result.message);
    else await load();
  };

  const remove = (driver: Driver) => Alert.alert('Remove driver?', `${driver.name} will be removed from your team.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      if (!userId) return;
      const { error: result } = await supabase.from('drivers').delete().eq('id', driver.id).eq('owner_id', userId);
      if (result) Alert.alert('Unable to remove driver', result.message);
      else await load();
    } },
  ]);

  const viewLicense = async (path: string | null) => {
    if (!path) {
      Alert.alert('No license image', 'Upload a license document for this driver.');
      return;
    }
    const { data, error: result } = await supabase.storage.from('licenses').createSignedUrl(path, 60);
    if (result || !data?.signedUrl) Alert.alert('Unable to open license', result?.message ?? 'No secure link was returned.');
    else await Linking.openURL(data.signedUrl);
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerClassName="px-4 pt-5 pb-10"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
        <View className="mb-5 flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-extrabold tracking-widest text-sky-600">YOUR TEAM</Text>
            <Text className="mt-1 text-2xl font-extrabold text-slate-900">Drivers</Text>
            <Text className="mt-1 text-xs text-slate-500">{drivers.length} {drivers.length === 1 ? 'driver' : 'drivers'}</Text>
          </View>
          <Pressable onPress={openNew} className="rounded-xl bg-sky-500 px-4 py-3"><Text className="text-sm font-bold text-white">+ Add driver</Text></Pressable>
        </View>
        {!!error && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
        {loading ? <ActivityIndicator className="mt-10" color="#16a8e3" /> : drivers.length ? drivers.map((driver) => (
          <View key={driver.id} className="mb-3 flex-row items-center rounded-2xl bg-white p-4">
            {driver.photo_url ? <Image source={{ uri: driver.photo_url }} className="mr-3 h-12 w-12 rounded-full bg-slate-100" /> : (
              <View className="mr-3 h-12 w-12 items-center justify-center rounded-full bg-sky-50"><Text className="text-lg font-extrabold text-sky-700">{driver.name.slice(0, 1).toUpperCase()}</Text></View>
            )}
            <View className="flex-1">
              <Text className="font-extrabold text-slate-900">{driver.name}</Text>
              <Text className="mt-1 text-xs text-slate-500">{driver.phone} · {driver.gender}</Text>
              <Text className={`mt-2 self-start rounded-full px-2 py-1 text-[10px] font-bold capitalize ${driver.status === 'available' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>{driver.status}</Text>
            </View>
            <View className="items-end gap-2">
              <Pressable onPress={() => openEdit(driver)}><Text className="text-xs font-bold text-sky-700">Edit</Text></Pressable>
              <Pressable onPress={() => void toggle(driver)}><Text className="text-xs font-bold text-sky-700">{driver.status === 'available' ? 'Mark busy' : 'Set available'}</Text></Pressable>
              <Pressable onPress={() => void viewLicense(driver.license_img_url)}><Text className="text-xs font-bold text-slate-600">License</Text></Pressable>
              <Pressable onPress={() => remove(driver)}><Text className="text-xs font-bold text-red-600">Remove</Text></Pressable>
            </View>
          </View>
        )) : (
          <View className="mt-2 rounded-2xl bg-white p-5">
            <Text className="text-base font-extrabold text-slate-900">No drivers added</Text>
            <Text className="mt-2 text-sm leading-5 text-slate-500">Manage your drivers’ details and availability here.</Text>
            <Pressable onPress={openNew} className="mt-4 items-center rounded-xl bg-sky-500 py-3"><Text className="font-bold text-white">Add your first driver</Text></Pressable>
          </View>
        )}
      </ScrollView>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => setVisible(false)}>
        <View className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-3xl bg-white p-5">
            <Text className="mb-4 text-xl font-extrabold text-slate-900">{editing ? 'Edit driver' : 'Add a driver'}</Text>
            <TextInput className={input} placeholder="Full name" value={form.name} onChangeText={(value) => set('name', value)} />
            <TextInput className={input} placeholder="Phone number" keyboardType="phone-pad" value={form.phone} onChangeText={(value) => set('phone', value)} />
            <TextInput className={input} placeholder="Gender" value={form.gender} onChangeText={(value) => set('gender', value)} />
            <Pressable onPress={() => void pick('photo')} className="mb-2 rounded-xl bg-sky-50 px-3 py-3"><Text className="text-center text-sm font-bold text-sky-700">{photo ? 'Driver photo selected' : 'Choose driver photo'}</Text></Pressable>
            <Pressable onPress={() => void pick('license')} className="mb-2 rounded-xl bg-slate-100 px-3 py-3"><Text className="text-center text-sm font-bold text-slate-700">{license ? 'License image selected' : 'Upload private license image'}</Text></Pressable>
            <View className="mt-2 flex-row justify-end gap-3">
              <Pressable onPress={() => setVisible(false)} className="rounded-xl px-4 py-3"><Text className="font-bold text-slate-600">Cancel</Text></Pressable>
              <Pressable disabled={saving} onPress={() => void save()} className="rounded-xl bg-sky-500 px-5 py-3"><Text className="font-bold text-white">{saving ? 'Saving…' : editing ? 'Save changes' : 'Save driver'}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
