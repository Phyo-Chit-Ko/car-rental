import { supabase } from '@/lib/supabase';
import { notifyBookingPartner } from '@/lib/push';
import { useAuthStore } from '@/store/useAuthStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

type Booking = {
  id: string;
  customer_id: string;
  car_id: string;
  driver_id: string | null;
  start_date: string;
  end_date: string;
  total_price: number;
  pickup_location: string | null;
  dropoff_location: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  created_at: string;
  cars: { brand: string; model: string }[] | null;
  customer?: { full_name: string | null; phone: string | null } | null;
};
const BOOKING_FILTERS = ['all', 'pending', 'approved', 'rejected', 'completed'] as const;

export default function BookingsScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const isOwner = useAuthStore((state) => state.profile?.role === 'car_owner');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<(typeof BOOKING_FILTERS)[number]>('all');

  const load = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    let rows: Booking[] = [];
    if (isOwner) {
      const { data: cars, error: carError } = await supabase.from('cars').select('id').eq('owner_id', userId);
      if (carError) {
        setError(carError.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const ids = (cars ?? []).map((car) => car.id);
      if (ids.length) {
        const { data, error: queryError } = await supabase.from('bookings')
          .select('id, customer_id, car_id, driver_id, start_date, end_date, total_price, pickup_location, dropoff_location, status, created_at, cars(brand, model)')
          .in('car_id', ids).order('created_at', { ascending: false });
        if (queryError) {
          setError(queryError.message);
          setLoading(false);
          setRefreshing(false);
          return;
        }
        rows = (data ?? []) as unknown as Booking[];
        const { data: contacts } = await supabase.from('booking_profiles').select('id, full_name, phone')
          .in('id', [...new Set(rows.map((booking) => booking.customer_id))]);
        const contactMap = new Map((contacts ?? []).map((contact) => [contact.id, contact]));
        rows = rows.map((booking) => ({ ...booking, customer: contactMap.get(booking.customer_id) ?? null }));
      }
    } else {
      const { data, error: queryError } = await supabase.from('bookings')
        .select('id, customer_id, car_id, driver_id, start_date, end_date, total_price, pickup_location, dropoff_location, status, created_at, cars(brand, model)')
        .eq('customer_id', userId).order('created_at', { ascending: false });
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      rows = (data ?? []) as unknown as Booking[];
    }
    setError('');
    setBookings(rows);
    setLoading(false);
    setRefreshing(false);
  }, [isOwner, userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const visibleBookings = statusFilter === 'all'
    ? bookings
    : bookings.filter((booking) => booking.status === statusFilter);

  const performUpdate = async (booking: Booking, status: 'approved' | 'rejected', driverId: string | null = null) => {
    if (!userId) return;
    setUpdatingId(booking.id);
    const result = status === 'approved'
      ? await supabase.rpc('approve_booking_and_assign_driver', { p_booking_id: booking.id, p_driver_id: driverId })
      : await supabase.rpc('reject_booking', { p_booking_id: booking.id });
    setUpdatingId(null);
    if (result.error) {
      Alert.alert('Unable to update booking', result.error.message);
      return;
    }
    await notifyBookingPartner(
      booking.id,
      booking.customer_id,
    );
    await load();
  };

  const updateBooking = async (booking: Booking, status: 'approved' | 'rejected') => {
    const action = status === 'approved' ? 'approve' : 'decline';
    if (status === 'approved' && userId) {
      const { data: drivers } = await supabase.from('drivers').select('id, name')
        .eq('owner_id', userId).eq('status', 'available').order('name').limit(2);
      if (drivers?.length) {
        const options = Platform.OS === 'android' ? drivers.slice(0, 1) : drivers;
        Alert.alert('Assign a driver', `Approve ${booking.cars?.[0]?.brand ?? 'this car'} with a driver?`, [
          ...options.map((driver) => ({ text: driver.name, onPress: () => void performUpdate(booking, status, driver.id) })),
          { text: 'Approve without driver', onPress: () => void performUpdate(booking, status) },
          { text: 'Cancel', style: 'cancel' },
        ]);
        return;
      }
    }
    Alert.alert(`${action[0].toUpperCase()}${action.slice(1)} booking?`, 'This action will notify the renter.', [
      { text: 'Cancel', style: 'cancel' },
      { text: action[0].toUpperCase() + action.slice(1), style: status === 'rejected' ? 'destructive' : 'default', onPress: () => void performUpdate(booking, status) },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="px-4 pt-5 pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#16a8e3" />}>
      <Text className="text-xs font-extrabold tracking-widest text-sky-600">{isOwner ? 'RENTAL REQUESTS' : 'YOUR TRIPS'}</Text>
      <Text className="mt-1 text-2xl font-extrabold text-slate-900">{isOwner ? 'Bookings' : 'My bookings'}</Text>
      <Text className="mb-5 mt-1 text-sm text-slate-500">{isOwner ? 'Review requests and assign available drivers.' : 'Track the status of your car rentals.'}</Text>
      {!!error && <Text className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
        {BOOKING_FILTERS.map((filter) => (
          <Pressable key={filter} onPress={() => setStatusFilter(filter)} className={`mr-2 rounded-full px-4 py-2 ${statusFilter === filter ? 'bg-sky-500' : 'border border-slate-200 bg-white'}`}>
            <Text className={`text-xs font-bold capitalize ${statusFilter === filter ? 'text-white' : 'text-slate-600'}`}>{filter === 'all' ? 'All statuses' : filter}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {loading ? <ActivityIndicator className="mt-10" color="#16a8e3" /> : visibleBookings.length ? visibleBookings.map((booking) => (
        <View key={booking.id} className="mb-3 rounded-2xl bg-white p-4">
          <Pressable onPress={() => router.push(`/(protected)/booking/${booking.id}`)}>
            <View className="flex-row items-start justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-base font-extrabold text-slate-900">{booking.cars?.[0] ? `${booking.cars[0].brand} ${booking.cars[0].model}` : 'Car booking'}</Text>
                <Text className="mt-1 text-xs text-slate-500">{isOwner ? booking.customer?.full_name || 'Customer' : 'Rental request'}{isOwner && booking.customer?.phone ? ` · ${booking.customer.phone}` : ''}</Text>
              </View>
              <Text className={`text-xs font-extrabold capitalize ${booking.status === 'approved' || booking.status === 'completed' ? 'text-green-700' : booking.status === 'rejected' ? 'text-red-600' : 'text-amber-700'}`}>{booking.status}</Text>
            </View>
            <View className="my-3 h-px bg-slate-100" />
            <Line label="Dates" value={`${booking.start_date} — ${booking.end_date}`} />
            <Line label="Total" value={`${Number(booking.total_price).toLocaleString()} MMK`} />
            {!!booking.pickup_location && <Line label="Pickup" value={booking.pickup_location} />}
            {!!booking.dropoff_location && <Line label="Drop-off" value={booking.dropoff_location} />}
          </Pressable>
          {isOwner && booking.status === 'pending' && (
            <View className="mt-3 flex-row gap-2">
              <Pressable disabled={updatingId === booking.id} onPress={() => void updateBooking(booking, 'rejected')} className="rounded-xl border border-red-100 px-4 py-3">
                <Text className="text-xs font-bold text-red-600">Decline</Text>
              </Pressable>
              <Pressable disabled={updatingId === booking.id} onPress={() => void updateBooking(booking, 'approved')} className="flex-1 items-center rounded-xl bg-sky-500 py-3">
                <Text className="text-xs font-bold text-white">{updatingId === booking.id ? 'Updating…' : 'Approve request'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )) : (
        <View className="mt-2 rounded-2xl bg-white p-5">
          <Text className="text-base font-extrabold text-slate-900">{statusFilter === 'all' ? 'No bookings yet' : `No ${statusFilter} bookings`}</Text>
          <Text className="mt-2 text-sm leading-5 text-slate-500">{statusFilter !== 'all' ? 'Choose another status to see more bookings.' : isOwner ? 'Requests for your cars will appear here.' : 'Your rental requests and their latest status will appear here.'}</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return <View className="mb-2 flex-row justify-between gap-3">
    <Text className="text-xs text-slate-500">{label}</Text>
    <Text className="flex-1 text-right text-xs font-semibold text-slate-700">{value}</Text>
  </View>;
}
