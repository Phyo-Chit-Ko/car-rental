import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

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
  profiles: { full_name: string | null; phone: string | null }[] | null;
};

export default function BookingsScreen() {
  const userId = useAuthStore((state) => state.user?.id);
  const isOwner = useAuthStore((state) => state.profile?.role === 'car_owner');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ownerCarIds, setOwnerCarIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!userId) {
      setError('Your account could not be identified. Please sign in again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    let query;
    if (isOwner) {
      const { data: cars, error: carsError } = await supabase
        .from('cars')
        .select('id')
        .eq('owner_id', userId);

      if (carsError) {
        setError(`Could not load your cars: ${carsError.message}`);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const carIds = (cars ?? []).map((car) => car.id);
      setOwnerCarIds(carIds);
      if (carIds.length === 0) {
        setBookings([]);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      query = supabase
        .from('bookings')
        .select('id, customer_id, car_id, driver_id, start_date, end_date, total_price, pickup_location, dropoff_location, status, created_at, cars(brand, model), profiles:customer_id(full_name, phone)')
        .in('car_id', carIds);
    } else {
      query = supabase
        .from('bookings')
        .select('id, customer_id, car_id, driver_id, start_date, end_date, total_price, pickup_location, dropoff_location, status, created_at, cars(brand, model), profiles:customer_id(full_name, phone)')
        .eq('customer_id', userId);
      setOwnerCarIds([]);
    }

    const { data, error: queryError } = await query.order('created_at', { ascending: false });
    if (queryError) {
      setError(`Could not load bookings: ${queryError.message}`);
    } else {
      setError(null);
      setBookings((data ?? []) as Booking[]);
    }
    setLoading(false);
    setRefreshing(false);
  }, [isOwner, userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadBookings();
  }, [loadBookings]);

  const updateBooking = (booking: Booking, status: 'approved' | 'rejected') => {
    const action = status === 'approved' ? 'approve' : 'reject';
    const car = booking.cars?.[0];
    Alert.alert(`${action[0].toUpperCase()}${action.slice(1)} booking?`, `This will ${action} the request for ${car ? `${car.brand} ${car.model}` : 'this car'}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: action[0].toUpperCase() + action.slice(1),
        style: status === 'rejected' ? 'destructive' : 'default',
        onPress: async () => {
          if (!userId) return;
          setUpdatingId(booking.id);
          const { error: updateError } = await supabase
            .from('bookings')
            .update({ status })
            .eq('id', booking.id)
            .in('car_id', ownerCarIds)
            .select('id')
            .single();
          setUpdatingId(null);
          if (updateError) {
            Alert.alert('Unable to update booking', updateError.message);
            return;
          }
          await loadBookings();
        },
      },
    ]);
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadBookings();
  };

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#16a8e3" />}
    >
      <Text style={styles.eyebrow}>{isOwner ? 'RENTAL REQUESTS' : 'YOUR TRIPS'}</Text>
      <Text style={styles.title}>{isOwner ? 'Bookings' : 'My bookings'}</Text>
      <Text style={styles.subtitle}>{isOwner ? 'Review and manage requests for your cars.' : 'Track the status of your car rentals.'}</Text>

      {error && <Text style={styles.error}>{error}</Text>}
      {loading ? (
        <ActivityIndicator size="large" color="#16a8e3" style={styles.loader} />
      ) : bookings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No bookings yet</Text>
          <Text style={styles.emptyText}>
            {isOwner
              ? 'When someone requests one of your cars, the booking will appear here.'
              : 'Your rental requests and their latest status will appear here.'}
          </Text>
        </View>
      ) : (
        bookings.map((booking) => {
          const car = booking.cars?.[0];
          const customer = booking.profiles?.[0];
          return (
            <View key={booking.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.mainText}>
                  <Text style={styles.carName}>
                    {car ? `${car.brand} ${car.model}` : 'Car booking'}
                  </Text>
                  <Text style={styles.customer}>
                    {isOwner ? customer?.full_name || 'Customer' : 'Rental request'}
                    {isOwner && customer?.phone ? ` · ${customer.phone}` : ''}
                  </Text>
                </View>
                <Text style={[styles.status, statusStyle(booking.status)]}>{booking.status}</Text>
              </View>

              <View style={styles.divider} />
              <DetailLine label="Dates" value={`${booking.start_date} — ${booking.end_date}`} />
              <DetailLine label="Total" value={`${Number(booking.total_price).toLocaleString()} MMK`} />
              {!!booking.pickup_location && <DetailLine label="Pickup" value={booking.pickup_location} />}
              {!!booking.dropoff_location && <DetailLine label="Drop-off" value={booking.dropoff_location} />}

              {isOwner && booking.status === 'pending' && (
                <View style={styles.actions}>
                  <Pressable
                    style={[styles.rejectButton, updatingId === booking.id && styles.disabled]}
                    disabled={updatingId === booking.id}
                    onPress={() => updateBooking(booking, 'rejected')}
                  >
                    <Text style={styles.rejectText}>Decline</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.approveButton, updatingId === booking.id && styles.disabled]}
                    disabled={updatingId === booking.id}
                    onPress={() => updateBooking(booking, 'approved')}
                  >
                    <Text style={styles.approveText}>{updatingId === booking.id ? 'Updating…' : 'Approve request'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function statusStyle(status: string) {
  if (status === 'approved' || status === 'completed') return styles.statusGood;
  if (status === 'rejected') return styles.statusBad;
  return styles.statusPending;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f5f8fb' },
  content: { padding: 18, paddingBottom: 36 },
  eyebrow: { color: '#16a8e3', fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginTop: 8 },
  title: { color: '#13212b', fontSize: 26, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#71808a', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 18 },
  error: { color: '#b42318', backgroundColor: '#feeceb', padding: 12, borderRadius: 10, marginBottom: 12 },
  loader: { marginTop: 48 },
  empty: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginTop: 12 },
  emptyTitle: { fontSize: 17, color: '#13212b', fontWeight: '800' },
  emptyText: { color: '#71808a', fontSize: 13, lineHeight: 19, marginTop: 8 },
  card: { backgroundColor: '#fff', padding: 15, borderRadius: 16, marginBottom: 12, elevation: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  mainText: { flex: 1, marginRight: 8 },
  carName: { color: '#13212b', fontSize: 15, fontWeight: '800' },
  customer: { color: '#71808a', fontSize: 12, marginTop: 5 },
  status: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  statusGood: { color: '#147a48' },
  statusBad: { color: '#b42318' },
  statusPending: { color: '#b7791f' },
  divider: { height: 1, backgroundColor: '#edf1f4', marginVertical: 12 },
  detailLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, gap: 12 },
  detailLabel: { color: '#82919a', fontSize: 11 },
  detailValue: { color: '#33444f', fontSize: 11, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 9, marginTop: 10 },
  rejectButton: { borderWidth: 1, borderColor: '#f1d3d1', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 15 },
  rejectText: { color: '#b42318', fontSize: 12, fontWeight: '800' },
  approveButton: { flex: 1, alignItems: 'center', backgroundColor: '#16a8e3', borderRadius: 10, paddingVertical: 11 },
  approveText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  disabled: { opacity: 0.6 },
});
