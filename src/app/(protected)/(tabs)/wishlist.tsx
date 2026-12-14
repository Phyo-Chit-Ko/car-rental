import { CarListingCard } from '@/components/CarListingCard';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

type SavedCar = Record<string, any> & { id: string };

export default function WishlistScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const [cars, setCars] = useState<SavedCar[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data, error: queryError } = await supabase
      .from('wishlist')
      .select('car_id, cars(*, car_images(id, image_url, is_primary))')
      .eq('customer_id', userId)
      .order('created_at', { ascending: false });
    setError(queryError?.message ?? '');
    setCars((data ?? []).flatMap((item) => item.cars ? [item.cars as unknown as SavedCar] : []));
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerClassName="px-4 pt-5 pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}
    >
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">YOUR COLLECTION</Text>
      <Text className="mt-1 text-2xl font-extrabold text-slate-900">Saved cars</Text>
      <Text className="mt-1 mb-5 text-sm text-slate-500">Listings you bookmarked for later.</Text>
      {!!error && <Text className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      {loading ? <ActivityIndicator className="mt-12" color="#16a8e3" /> : cars.length ? (
        <View className="flex-row flex-wrap justify-between">
          {cars.map((car) => <CarListingCard key={car.id} car={car} />)}
        </View>
      ) : (
        <View className="mt-3 rounded-2xl bg-white p-5">
          <Text className="text-base font-bold text-slate-900">Nothing saved yet</Text>
          <Text className="mt-2 text-sm leading-5 text-slate-500">Explore available cars and tap the bookmark to keep a listing here.</Text>
        </View>
      )}
    </ScrollView>
  );
}
