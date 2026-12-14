import { imageExtension, uploadPickedImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View,
} from 'react-native';

type Car = {
  id: string;
  brand: string;
  model: string;
  price_per_day: number;
  status: 'Available' | 'Unavailable';
  location: string;
  postal_code: string | null;
  description: string | null;
  seats: number | null;
  car_type: string | null;
  car_images: { id: string; image_url: string; is_primary: boolean }[] | null;
};
type Form = { brand: string; model: string; price_per_day: string; location: string; postal_code: string; description: string; seats: string; car_type: string };
const EMPTY: Form = { brand: '', model: '', price_per_day: '', location: '', postal_code: '', description: '', seats: '', car_type: '' };
const input = 'mb-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900';

export default function OwnerCarsScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState<Car | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [coverSelection, setCoverSelection] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data, error: result } = await supabase.from('cars')
      .select('id, brand, model, price_per_day, status, location, postal_code, description, seats, car_type, car_images(id, image_url, is_primary)')
      .eq('owner_id', userId).order('created_at', { ascending: false });
    setError(result?.message ?? '');
    setCars((data ?? []) as Car[]);
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setImages([]);
    setCoverSelection(null);
    setVisible(true);
  };
  const openEdit = (car: Car) => {
    setEditing(car);
    setImages([]);
    const cover = car.car_images?.find((image) => image.is_primary) ?? car.car_images?.[0];
    setCoverSelection(cover ? `existing:${cover.id}` : null);
    setForm({
      brand: car.brand, model: car.model, price_per_day: String(car.price_per_day), location: car.location,
      postal_code: car.postal_code ?? '', description: car.description ?? '',
      seats: car.seats ? String(car.seats) : '', car_type: car.car_type ?? '',
    });
    setVisible(true);
  };
  const set = (key: keyof Form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    const price = Number(form.price_per_day);
    const seats = form.seats.trim() ? Number(form.seats) : null;
    if (!userId || !form.brand.trim() || !form.model.trim() || !form.location.trim() || !Number.isFinite(price) || price <= 0) {
      Alert.alert('Check car details', 'Brand, model, location, and a valid daily price are required.');
      return;
    }
    if (seats !== null && (!Number.isInteger(seats) || seats <= 0)) {
      Alert.alert('Check car details', 'Seat count must be a positive whole number.');
      return;
    }
    setSaving(true);
    const payload = {
      brand: form.brand.trim(), model: form.model.trim(), price_per_day: price,
      location: form.location.trim(), postal_code: form.postal_code.trim() || null,
      description: form.description.trim() || null, seats, car_type: form.car_type.trim() || null,
    };
    const result = editing
      ? await supabase.from('cars').update(payload).eq('id', editing.id).eq('owner_id', userId).select('id').single()
      : await supabase.from('cars').insert({ ...payload, owner_id: userId, status: 'Available' }).select('id').single();
    if (result.error) {
      setSaving(false);
      Alert.alert('Unable to save car', result.error.message);
      return;
    }
    setVisible(false);
    try {
      const carId = result.data.id;
      const uploaded = await Promise.all(images.map(async (image, index) => {
        const path = await uploadPickedImage('car-images', `${carId}/${Date.now()}_${index}.${imageExtension(image)}`, image);
        const { data } = supabase.storage.from('car-images').getPublicUrl(path);
        return { car_id: carId, image_url: data.publicUrl, is_primary: false };
      }));
      let newImageIds: string[] = [];
      if (uploaded.length) {
        const { data: inserted, error: imageError } = await supabase.from('car_images')
          .insert(uploaded).select('id');
        if (imageError) throw imageError;
        newImageIds = (inserted ?? []).map((image) => image.id);
      }

      let coverId: string | null = null;
      if (coverSelection?.startsWith('existing:')) {
        coverId = coverSelection.slice('existing:'.length);
      } else if (coverSelection?.startsWith('new:')) {
        const coverIndex = Number(coverSelection.slice('new:'.length));
        coverId = Number.isInteger(coverIndex) ? newImageIds[coverIndex] ?? null : null;
      }

      if (coverId) {
        const { error: clearError } = await supabase.from('car_images')
          .update({ is_primary: false }).eq('car_id', carId);
        if (clearError) throw clearError;
        const { error: coverError } = await supabase.from('car_images')
          .update({ is_primary: true }).eq('car_id', carId).eq('id', coverId);
        if (coverError) throw coverError;
      }
    } catch (uploadError) {
      Alert.alert('Listing saved; image upload failed', uploadError instanceof Error ? uploadError.message : 'Please try again.');
    }
    setSaving(false);
    setImages([]);
    setCoverSelection(null);
    await load();
  };

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 8, quality: 0.8 });
    if (!result.canceled) {
      const selected = result.assets.slice(0, 8);
      setImages(selected);
      setCoverSelection((current) => {
        if (current?.startsWith('existing:')) return current;
        const index = current?.startsWith('new:') ? Number(current.slice('new:'.length)) : -1;
        return selected.length ? `new:${Number.isInteger(index) && index >= 0 && index < selected.length ? index : 0}` : null;
      });
    }
  };

  const toggleStatus = async (car: Car) => {
    if (!userId) return;
    const { error: result } = await supabase.from('cars').update({ status: car.status === 'Available' ? 'Unavailable' : 'Available' })
      .eq('id', car.id).eq('owner_id', userId);
    if (result) Alert.alert('Unable to update car', result.message);
    else await load();
  };

  const deleteCar = (car: Car) => Alert.alert('Delete car listing?', `${car.brand} ${car.model} will be removed.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      if (!userId) return;
      const { error: result } = await supabase.from('cars').delete().eq('id', car.id).eq('owner_id', userId);
      if (result) Alert.alert('Unable to delete car', result.message);
      else await load();
    } },
  ]);

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerClassName="px-4 pt-5 pb-10"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
        <View className="mb-5 flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-extrabold tracking-widest text-sky-600">YOUR FLEET</Text>
            <Text className="mt-1 text-2xl font-extrabold text-slate-900">My cars</Text>
            <Text className="mt-1 text-xs text-slate-500">{cars.length} {cars.length === 1 ? 'listing' : 'listings'}</Text>
          </View>
          <Pressable onPress={openNew} className="rounded-xl bg-sky-500 px-4 py-3"><Text className="text-sm font-bold text-white">+ Add car</Text></Pressable>
        </View>
        {!!error && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
        {loading ? <ActivityIndicator className="mt-10" color="#16a8e3" /> : cars.length ? cars.map((car) => (
          <View key={car.id} className="mb-3 rounded-2xl bg-white p-4">
            <Pressable onPress={() => router.push(`/(protected)/car/${car.id}`)}>
              {car.car_images?.[0]?.image_url && <Image source={{ uri: car.car_images.find((image) => image.is_primary)?.image_url ?? car.car_images[0].image_url }} className="mb-3 h-40 w-full rounded-xl bg-slate-100" resizeMode="cover" />}
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-base font-extrabold text-slate-900">{car.brand} {car.model}</Text>
                  <Text className="mt-1 text-xs text-slate-500">{car.location}</Text>
                </View>
                <Text className={`rounded-full px-3 py-1 text-xs font-bold ${car.status === 'Available' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>{car.status}</Text>
              </View>
              <Text className="mt-3 text-base font-extrabold text-slate-900">{Number(car.price_per_day).toLocaleString()} MMK <Text className="text-xs font-medium text-slate-500">/ day</Text></Text>
              {!!car.description && <Text numberOfLines={2} className="mt-2 text-xs leading-5 text-slate-500">{car.description}</Text>}
            </Pressable>
            <View className="mt-4 flex-row flex-wrap gap-2">
              <Action label="Edit" onPress={() => openEdit(car)} />
              <Action label={car.status === 'Available' ? 'Pause listing' : 'Make available'} onPress={() => void toggleStatus(car)} />
              <Action label="Delete" destructive onPress={() => deleteCar(car)} />
            </View>
          </View>
        )) : (
          <View className="mt-2 rounded-2xl bg-white p-5">
            <Text className="text-base font-extrabold text-slate-900">No cars listed yet</Text>
            <Text className="mt-2 text-sm leading-5 text-slate-500">Add a listing to start receiving rental requests.</Text>
            <Pressable onPress={openNew} className="mt-4 items-center rounded-xl bg-sky-500 py-3"><Text className="font-bold text-white">Create first listing</Text></Pressable>
          </View>
        )}
      </ScrollView>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => setVisible(false)}>
        <View className="flex-1 justify-end bg-black/40">
          <View className="max-h-[92%] rounded-t-3xl bg-white p-5">
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text className="mb-4 text-xl font-extrabold text-slate-900">{editing ? 'Edit listing' : 'Add a car'}</Text>
              <TextInput className={input} placeholder="Brand" value={form.brand} onChangeText={(value) => set('brand', value)} />
              <TextInput className={input} placeholder="Model" value={form.model} onChangeText={(value) => set('model', value)} />
              <TextInput className={input} placeholder="Daily price (MMK)" keyboardType="numeric" value={form.price_per_day} onChangeText={(value) => set('price_per_day', value)} />
              <TextInput className={input} placeholder="Location" value={form.location} onChangeText={(value) => set('location', value)} />
              <TextInput className={input} placeholder="Postal code" value={form.postal_code} onChangeText={(value) => set('postal_code', value)} />
              <TextInput className={input} placeholder="Seats" keyboardType="numeric" value={form.seats} onChangeText={(value) => set('seats', value)} />
              <TextInput className={input} placeholder="Vehicle type" value={form.car_type} onChangeText={(value) => set('car_type', value)} />
              <TextInput className={`${input} min-h-20`} placeholder="Description" multiline value={form.description} onChangeText={(value) => set('description', value)} />
              {!!editing?.car_images?.length && (
                <View className="mb-3">
                  <Text className="mb-2 text-sm font-bold text-slate-700">Existing photos</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {editing.car_images.map((image) => {
                      const selected = coverSelection === `existing:${image.id}`;
                      return (
                        <Pressable key={image.id} onPress={() => setCoverSelection(`existing:${image.id}`)} className={`rounded-xl border p-1 ${selected ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'}`}>
                          <Image source={{ uri: image.image_url }} className="h-20 w-24 rounded-lg bg-slate-100" resizeMode="cover" />
                          <Text className={`mt-1 text-center text-[10px] font-bold ${selected ? 'text-sky-700' : 'text-slate-500'}`}>{selected ? 'Cover photo' : 'Set as cover'}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
              <Pressable onPress={() => void pickImages()} className="mb-3 rounded-xl bg-sky-50 px-3 py-3">
                <Text className="text-center text-sm font-bold text-sky-700">{images.length ? `${images.length} new photos selected` : 'Add car photos (up to 8)'}</Text>
              </Pressable>
              {!!images.length && (
                <View className="mb-3">
                  <Text className="mb-2 text-sm font-bold text-slate-700">New photos</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {images.map((image, index) => {
                      const selected = coverSelection === `new:${index}`;
                      return (
                        <Pressable key={`${image.uri}-${index}`} onPress={() => setCoverSelection(`new:${index}`)} className={`mr-2 rounded-xl border p-1 ${selected ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'}`}>
                          <Image source={{ uri: image.uri }} className="h-20 w-24 rounded-lg bg-slate-100" resizeMode="cover" />
                          <Text className={`mt-1 text-center text-[10px] font-bold ${selected ? 'text-sky-700' : 'text-slate-500'}`}>{selected ? 'Cover photo' : 'Set as cover'}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
              <View className="mb-3 flex-row justify-end gap-3">
                <Pressable onPress={() => setVisible(false)} className="rounded-xl px-4 py-3"><Text className="font-bold text-slate-600">Cancel</Text></Pressable>
                <Pressable disabled={saving} onPress={() => void save()} className="rounded-xl bg-sky-500 px-5 py-3"><Text className="font-bold text-white">{saving ? 'Saving…' : 'Save listing'}</Text></Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Action({ label, onPress, destructive = false }: { label: string; onPress: () => void; destructive?: boolean }) {
  return <Pressable onPress={onPress} className={`rounded-lg border px-3 py-2 ${destructive ? 'border-red-100' : 'border-slate-200'}`}>
    <Text className={`text-xs font-bold ${destructive ? 'text-red-600' : 'text-sky-700'}`}>{label}</Text>
  </Pressable>;
}
