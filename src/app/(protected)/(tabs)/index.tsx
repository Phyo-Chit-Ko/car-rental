import { CarListingCard } from '@/components/CarListingCard';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

type Booking = {
  id: string;
  customer_id: string;
  status: string;
  total_price: number;
  created_at: string;
  cars: { brand: string; model: string }[] | null;
  profiles?: { full_name: string | null }[] | null;
};

function OwnerDashboard() {
  const userId = useAuthStore((state) => state.user?.id);
  const [cars, setCars] = useState<{ id: string; status: string }[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [pendingBookings, setPendingBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ active: 0, pending: 0, revenue: 0 });

  const load = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data: ownedCars, error: carsError } = await supabase.from('cars').select('id, status').eq('owner_id', userId);
    if (carsError) {
      setError(carsError.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const carRows = ownedCars ?? [];
    setCars(carRows);
    if (!carRows.length) {
      setBookings([]);
      setPendingBookings([]);
      setStats({ active: 0, pending: 0, revenue: 0 });
      setError('');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data, error: bookingsError } = await supabase.from('bookings')
      .select('id, customer_id, status, total_price, created_at, cars(brand, model)')
      .in('car_id', carRows.map((car) => car.id)).order('created_at', { ascending: false });
    if (bookingsError) {
      setError(bookingsError.message);
    } else {
      const rows = (data ?? []) as unknown as Booking[];
      const { data: contacts } = await supabase.from('booking_profiles').select('id, full_name')
        .in('id', [...new Set(rows.map((booking) => booking.customer_id))]);
      const contactMap = new Map((contacts ?? []).map((contact) => [contact.id, contact.full_name]));
      const completedRows = rows.filter((booking) => booking.status === 'completed');
      const activeRows = rows.filter((booking) => booking.status === 'approved');
      const withContacts = rows.map((booking) => ({
        ...booking,
        profiles: contactMap.has(booking.customer_id) ? [{ full_name: contactMap.get(booking.customer_id) ?? null }] : null,
      }));
      setStats({
        active: activeRows.length,
        pending: rows.filter((booking) => booking.status === 'pending').length,
        revenue: completedRows.reduce((total, booking) => total + Number(booking.total_price || 0), 0),
      });
      setPendingBookings(withContacts.filter((booking) => booking.status === 'pending').slice(0, 5));
      setBookings(withContacts.slice(0, 5));
      setError('');
    }
    setLoading(false);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-5 pt-5 pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">OWNER OVERVIEW</Text>
      <Text className="mt-1 text-2xl font-extrabold text-slate-900">Good to see you</Text>
      <Text className="mb-5 mt-1 text-sm text-slate-500">Here’s how your rental business is doing.</Text>
      {!!error && <Text className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      {loading ? <ActivityIndicator className="mt-10" color="#16a8e3" /> : (
        <>
          <View className="flex-row flex-wrap justify-between">
            <Stat label="Your cars" value={cars.length} detail={`${cars.filter((car) => car.status === 'Available').length} available`} />
            <Stat label="Pending requests" value={stats.pending} detail="Need your attention" />
            <Stat label="Active bookings" value={stats.active} detail="Approved rentals" />
            <Stat label="Completed revenue" value={`${stats.revenue.toLocaleString()} MMK`} detail="Completed bookings" />
          </View>
          <View className="mb-3 mt-5 flex-row items-center justify-between">
            <Text className="text-lg font-extrabold text-slate-900">Pending requests</Text>
            <Pressable onPress={() => router.push('/(protected)/(tabs)/bookings')}><Text className="font-bold text-sky-700">Manage</Text></Pressable>
          </View>
          {pendingBookings.length ? pendingBookings.map((booking) => (
            <Pressable key={`pending-${booking.id}`} onPress={() => router.push(`/(protected)/booking/${booking.id}`)} className="mb-2 flex-row items-center justify-between rounded-xl border border-amber-100 bg-amber-50 p-4">
              <View className="flex-1">
                <Text className="font-bold text-slate-900">{booking.cars?.[0] ? `${booking.cars[0].brand} ${booking.cars[0].model}` : 'Car booking'}</Text>
                <Text className="mt-1 text-xs text-slate-500">{booking.profiles?.[0]?.full_name || 'Customer'} · {new Date(booking.created_at).toLocaleDateString()}</Text>
              </View>
              <Text className="text-xs font-bold text-amber-700">Review →</Text>
            </Pressable>
          )) : <Text className="rounded-2xl bg-white p-4 text-sm text-slate-500">No pending requests need your attention.</Text>}
          <View className="mb-3 mt-7 flex-row items-center justify-between">
            <Text className="text-lg font-extrabold text-slate-900">Recent bookings</Text>
            <Pressable onPress={() => router.push('/(protected)/(tabs)/bookings')}><Text className="font-bold text-sky-700">View all</Text></Pressable>
          </View>
          {bookings.length ? bookings.map((booking) => (
            <Pressable key={booking.id} onPress={() => router.push(`/(protected)/booking/${booking.id}`)} className="mb-2 flex-row items-center justify-between rounded-xl bg-white p-4">
              <View className="flex-1">
                <Text className="font-bold text-slate-900">{booking.cars?.[0] ? `${booking.cars[0].brand} ${booking.cars[0].model}` : 'Car booking'}</Text>
                <Text className="mt-1 text-xs text-slate-500">{booking.profiles?.[0]?.full_name || 'Customer'} · {new Date(booking.created_at).toLocaleDateString()}</Text>
              </View>
              <View className="items-end">
                <Text className="text-xs font-bold capitalize text-sky-700">{booking.status}</Text>
                <Text className="mt-1 text-xs font-semibold text-slate-700">{Number(booking.total_price).toLocaleString()} MMK</Text>
              </View>
            </Pressable>
          )) : <Text className="rounded-2xl bg-white p-4 text-sm text-slate-500">No bookings yet. New requests will appear here.</Text>}
          {!cars.length && <Pressable onPress={() => router.push('/(protected)/(tabs)/owner_cars')} className="mt-4 items-center rounded-xl bg-sky-500 py-3">
            <Text className="font-bold text-white">Add your first car</Text>
          </Pressable>}
        </>
      )}
    </ScrollView>
  );
}

function RenterDashboard() {
  const user = useAuthStore((state) => state.user);
  const profileName = useAuthStore((state) => state.profile?.full_name);
  const [cars, setCars] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [nextTrip, setNextTrip] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const [carsResult, bookingResult, nextTripResult] = await Promise.all([
      supabase.from('cars').select('*, car_images(id, image_url, is_primary)')
        .eq('status', 'Available').order('created_at', { ascending: false }).limit(6),
      user?.id ? supabase.from('bookings').select('id, status, start_date, end_date, cars(brand, model)')
        .eq('customer_id', user.id).order('created_at', { ascending: false }).limit(3) : Promise.resolve({ data: [], error: null }),
      user?.id ? supabase.from('bookings').select('id, status, start_date, end_date, total_price, cars(brand, model)')
        .eq('customer_id', user.id).eq('status', 'approved').gte('end_date', today)
        .order('start_date', { ascending: true }).limit(1).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    setError(carsResult.error?.message ?? bookingResult.error?.message ?? nextTripResult.error?.message ?? '');
    setCars(carsResult.data ?? []);
    setBookings(bookingResult.data ?? []);
    setNextTrip(nextTripResult.data ?? null);
    setLoading(false);
    setRefreshing(false);
  }, [user]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-4 pt-5 pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">YOUR NEXT RIDE</Text>
      <Text className="mt-1 text-2xl font-extrabold text-slate-900">Welcome back, {profileName?.trim().split(/\s+/)[0] || 'Renter'}</Text>
      <Pressable onPress={() => router.push('/(protected)/(home)/search')} className="mt-4 rounded-2xl bg-sky-500 p-4">
        <Text className="text-lg font-extrabold text-white">Find a car for your next trip</Text>
        <Text className="mt-1 text-sm text-sky-50">Browse rental listings near you</Text>
      </Pressable>
      <Text className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-slate-500">Browse by category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {['All', 'SUV', 'Sedan', 'Van', 'Wagon', 'Hatchback'].map((category) => (
          <Pressable key={category} onPress={() => router.push(`/(protected)/(home)/search?category=${encodeURIComponent(category)}`)} className="mr-2 rounded-full border border-sky-100 bg-white px-4 py-2">
            <Text className="text-xs font-bold text-sky-700">{category}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {!!error && <Text className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      <View className="mb-3 mt-6 flex-row items-center justify-between">
        <Text className="text-lg font-extrabold text-slate-900">Your next trip</Text>
        <Pressable onPress={() => router.push('/(protected)/(tabs)/bookings')}><Text className="font-bold text-sky-700">All bookings</Text></Pressable>
      </View>
      {loading ? <ActivityIndicator className="mt-3" color="#16a8e3" /> : nextTrip ? (
        <Pressable onPress={() => router.push(`/(protected)/booking/${nextTrip.id}`)} className="rounded-2xl bg-sky-50 p-4">
          <Text className="text-base font-extrabold text-slate-900">{nextTrip.cars?.[0]?.brand ?? 'Rental'} {nextTrip.cars?.[0]?.model ?? ''}</Text>
          <Text className="mt-2 text-sm font-semibold text-sky-800">{nextTrip.start_date} — {nextTrip.end_date}</Text>
          <Text className="mt-1 text-xs capitalize text-slate-600">Approved · {Number(nextTrip.total_price).toLocaleString()} MMK</Text>
        </Pressable>
      ) : <Text className="rounded-2xl bg-white p-4 text-sm text-slate-500">No upcoming approved trip yet. Your confirmed trip will appear here.</Text>}
      <View className="mb-3 mt-6 flex-row items-center justify-between">
        <Text className="text-lg font-extrabold text-slate-900">Featured cars</Text>
        <Pressable onPress={() => router.push('/(protected)/(home)/search')}><Text className="font-bold text-sky-700">See all</Text></Pressable>
      </View>
      {loading ? <ActivityIndicator className="mt-8" color="#16a8e3" /> : cars.length ? (
        <View className="flex-row flex-wrap justify-between">{cars.map((car) => <CarListingCard key={car.id} car={car} />)}</View>
      ) : <Text className="rounded-2xl bg-white p-4 text-sm text-slate-500">No cars are available right now.</Text>}
      <View className="mb-3 mt-4 flex-row items-center justify-between">
        <Text className="text-lg font-extrabold text-slate-900">Recent bookings</Text>
        <Pressable onPress={() => router.push('/(protected)/(tabs)/bookings')}><Text className="font-bold text-sky-700">View all</Text></Pressable>
      </View>
      {bookings.length ? bookings.map((booking) => (
        <Pressable key={booking.id} onPress={() => router.push(`/(protected)/booking/${booking.id}`)} className="mb-2 rounded-xl bg-white p-4">
          <Text className="font-bold text-slate-900">{booking.cars?.[0]?.brand ?? 'Rental'} {booking.cars?.[0]?.model ?? ''}</Text>
          <Text className="mt-1 text-xs capitalize text-slate-500">{booking.start_date} — {booking.end_date} · {booking.status}</Text>
        </Pressable>
      )) : !loading && <Text className="rounded-2xl bg-white p-4 text-sm text-slate-500">Your booking requests will appear here.</Text>}
    </ScrollView>
  );
}

function Stat({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return <View className="mb-3 min-h-28 w-[48%] rounded-2xl bg-white p-4">
    <Text className="text-xs font-semibold text-slate-500">{label}</Text>
    <Text className="mt-3 text-xl font-extrabold text-slate-900">{value}</Text>
    <Text className="mt-1 text-[11px] text-slate-400">{detail}</Text>
  </View>;
}

export default function DashboardScreen() {
  const role = useAuthStore((state) => state.profile?.role ?? state.role);
  return role === 'car_owner' ? <OwnerDashboard /> : <RenterDashboard />;
}
