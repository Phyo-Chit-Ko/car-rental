import { CarListingCard } from '@/components/CarListingCard';
import { DateRangeCalendar } from '@/components/DateRangeCalendar';
import { supabase } from '@/lib/supabase';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

type Car = {
  id: string;
  brand: string;
  model: string;
  car_type: string | null;
  location: string;
  price_per_day: number;
  car_images?: { image_url: string; is_primary: boolean }[];
};
const CATEGORIES = ['All', 'SUV', 'Sedan', 'Van', 'Wagon', 'Hatchback'];
const PRICE_PRESETS = [
  { label: 'Any price', min: '', max: '' },
  { label: 'Under 50k', min: '', max: '50000' },
  { label: '50–100k', min: '50000', max: '100000' },
  { label: '100–200k', min: '100000', max: '200000' },
  { label: '200k+', min: '200000', max: '' },
];

export default function SearchScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [unavailableCarIds, setUnavailableCarIds] = useState<string[]>([]);
  const [brandModel, setBrandModel] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<'recommended' | 'price-low' | 'price-high'>('recommended');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showCalendar, setShowCalendar] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const load = useCallback(async () => {
    const { data, error: result } = await supabase.from('cars').select('*, car_images(id, image_url, is_primary)')
      .eq('status', 'Available').order('created_at', { ascending: false });
    setError(result?.message ?? '');
    setCars((data ?? []) as Car[]);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const requestedCategory = typeof params.category === 'string' ? params.category : '';
    if (!requestedCategory) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCategory('All');
    } else if (CATEGORIES.some((item) => item.toLowerCase() === requestedCategory.toLowerCase())) {
      setCategory(CATEGORIES.find((item) => item.toLowerCase() === requestedCategory.toLowerCase()) ?? 'All');
    }
  }, [params.category]);

  useEffect(() => {
    if (!startDate || !endDate || !cars.length) return;
    let active = true;
    const checkAvailability = async () => {
      setAvailabilityLoading(true);
      setAvailabilityError('');
      const { data, error: result } = await supabase.rpc('get_car_approved_booking_dates', {
        p_car_ids: cars.map((car) => car.id),
        p_start_date: startDate,
        p_end_date: endDate,
      });
      if (!active) return;
      if (result) {
        setAvailabilityError(result.message);
        setUnavailableCarIds(cars.map((car) => car.id));
      } else {
        const rows = (data ?? []) as { car_id: string }[];
        setUnavailableCarIds([...new Set(rows.map((row) => row.car_id))]);
      }
      setAvailabilityLoading(false);
    };
    void checkAvailability();
    return () => { active = false; };
  }, [cars, endDate, startDate]);

  const visibleCars = useMemo(() => cars.filter((car) => {
    const name = `${car.brand} ${car.model}`.toLowerCase();
    const price = Number(car.price_per_day);
    return (!brandModel.trim() || name.includes(brandModel.trim().toLowerCase()))
      && (!location.trim() || car.location.toLowerCase().includes(location.trim().toLowerCase()))
      && (category === 'All' || car.car_type?.toLowerCase() === category.toLowerCase())
      && (!minPrice || price >= Number(minPrice))
      && (!maxPrice || price <= Number(maxPrice))
      && (!startDate || !endDate || !unavailableCarIds.includes(car.id));
  }).sort((a, b) => sort === 'price-low' ? a.price_per_day - b.price_per_day : sort === 'price-high' ? b.price_per_day - a.price_per_day : 0),
  [brandModel, cars, category, endDate, location, maxPrice, minPrice, sort, startDate, unavailableCarIds]);

  const setPreset = (preset: typeof PRICE_PRESETS[number]) => {
    setMinPrice(preset.min);
    setMaxPrice(preset.max);
  };
  const rangeLabel = startDate ? `${startDate}${endDate ? ` — ${endDate}` : ' — choose return date'}` : 'Any dates';
  const checkingDates = Boolean(startDate && endDate && availabilityLoading);

  return (
    <View className="flex-1 bg-slate-50">
      <Stack.Screen options={{ title: 'Explore cars' }} />
      <ScrollView className="flex-1" contentContainerClassName="px-4 pb-8 pt-4"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
        <Text className="text-xs font-extrabold tracking-widest text-sky-600">FIND YOUR RIDE</Text>
        <Text className="mt-1 text-2xl font-extrabold text-slate-900">Explore cars</Text>
        <TextInput className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900"
          placeholder="Brand or model" value={brandModel} onChangeText={setBrandModel} />
        <TextInput className="mt-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900"
          placeholder="Location" value={location} onChangeText={setLocation} />

        <Pressable onPress={() => setShowCalendar((shown) => !shown)} className="mt-3 flex-row items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
          <View>
            <Text className="text-xs font-bold text-slate-500">Rental dates</Text>
            <Text className="mt-1 text-sm font-bold text-slate-800">{rangeLabel}</Text>
          </View>
          <Text className="text-sm font-bold text-sky-700">{showCalendar ? 'Hide' : 'Choose'}</Text>
        </Pressable>
        {showCalendar && (
          <View className="mt-3">
            <DateRangeCalendar startDate={startDate} endDate={endDate} onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
              if (!end) {
                setUnavailableCarIds([]);
                setAvailabilityError('');
                setAvailabilityLoading(false);
              }
            }} />
            {!!startDate && <Pressable onPress={() => {
              setStartDate('');
              setEndDate('');
              setUnavailableCarIds([]);
              setAvailabilityError('');
              setAvailabilityLoading(false);
            }} className="mt-2 self-end p-2"><Text className="text-xs font-bold text-sky-700">Clear dates</Text></Pressable>}
          </View>
        )}

        <Text className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Price per day</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {PRICE_PRESETS.map((preset) => {
            const active = minPrice === preset.min && maxPrice === preset.max;
            return <Pressable key={preset.label} onPress={() => setPreset(preset)} className={`mr-2 rounded-full px-3 py-2 ${active ? 'bg-sky-500' : 'border border-slate-200 bg-white'}`}>
              <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-slate-600'}`}>{preset.label}</Text>
            </Pressable>;
          })}
        </ScrollView>
        <View className="mt-3 flex-row gap-2">
          <TextInput className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900" placeholder="Min MMK/day" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} />
          <TextInput className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900" placeholder="Max MMK/day" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} />
        </View>

        <Text className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Vehicle category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {CATEGORIES.map((item) => <Pressable key={item} onPress={() => setCategory(item)} className={`mr-2 rounded-full px-4 py-2 ${category === item ? 'bg-sky-500' : 'border border-slate-200 bg-white'}`}>
            <Text className={`text-xs font-bold ${category === item ? 'text-white' : 'text-slate-600'}`}>{item}</Text>
          </Pressable>)}
        </ScrollView>
        <View className="mb-3 mt-5 flex-row items-center justify-between">
          <Text className="text-sm font-bold text-slate-800">{visibleCars.length} cars available</Text>
          <View className="flex-row items-center">
            <Pressable onPress={() => setViewMode((mode) => mode === 'grid' ? 'list' : 'grid')} className="mr-3">
              <Text className="text-xs font-bold text-slate-600">{viewMode === 'grid' ? 'List' : 'Grid'}</Text>
            </Pressable>
            <Pressable onPress={() => setSort((current) => current === 'recommended' ? 'price-low' : current === 'price-low' ? 'price-high' : 'recommended')}>
              <Text className="text-xs font-bold text-sky-700">Sort: {sort === 'recommended' ? 'Recommended' : sort === 'price-low' ? 'Price ↑' : 'Price ↓'}</Text>
            </Pressable>
          </View>
        </View>
        {!!error && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
        {!!availabilityError && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">Could not verify car availability: {availabilityError}</Text>}
        {loading || checkingDates ? <ActivityIndicator className="mt-10" color="#16a8e3" /> : visibleCars.length ? (
          <View className={viewMode === 'grid' ? 'flex-row flex-wrap justify-between' : 'flex-col'}>
            {visibleCars.map((car) => <CarListingCard key={car.id} car={car} layout={viewMode} />)}
          </View>
        ) : (
          <View className="rounded-2xl bg-white p-5">
            <Text className="font-bold text-slate-900">{availabilityError ? 'Availability could not be verified' : 'No matching cars'}</Text>
            <Text className="mt-2 text-sm text-slate-500">{availabilityError ? 'Refresh and try your search again.' : 'Try another search or clear some filters.'}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
